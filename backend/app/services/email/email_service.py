"""
DocuFlow AI — Real-time Email Notification Service
Supports Gmail SMTP (port 587 STARTTLS / port 465 SSL) and standard SMTP servers.
"""
import os
import asyncio
import logging
import smtplib
from email.header import Header
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr
from typing import Dict, Optional, Any

from app.config import settings
try:
    from app.utils.template_renderer import render_email_template
except ImportError:
    render_email_template = None

logger = logging.getLogger("docuflow.email")


class EmailService:
    """Service to handle real-time email sending via SMTP (e.g. Gmail)."""

    def __init__(self):
        pass

    @property
    def is_configured(self) -> bool:
        """Check if SMTP credentials are provided."""
        return bool(settings.smtp_user and settings.smtp_password and settings.smtp_host)

    def _get_smtp_connection(self):
        """Create and authenticate an SMTP connection synchronously."""
        host = settings.smtp_host
        port = settings.smtp_port

        if port == 465:
            server = smtplib.SMTP_SSL(host, port, timeout=15)
        else:
            server = smtplib.SMTP(host, port, timeout=15)
            server.ehlo()
            server.starttls()
            server.ehlo()

        if settings.smtp_user and settings.smtp_password:
            server.login(settings.smtp_user.strip(), settings.smtp_password.strip())

        return server

    def _send_sync(
        self,
        to_email: str,
        subject: str,
        html_content: str,
        text_content: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Synchronous SMTP email delivery."""
        if getattr(settings, "testing", False) or os.environ.get("DOCUFLOW_TESTING") == "true":
            logger.info(f"[TEST MODE] Suppressed real SMTP delivery to {to_email}")
            return {"success": True, "message": f"[TEST MODE] Suppressed email to {to_email}"}

        # Prevent delivery to RFC reserved dummy/mock test domains to avoid Mail Delivery Subsystem bounce backs
        dummy_domains = ("example.com", "example.org", "example.net", "test.com", "fake.com", "sample.com", "localhost")
        domain = to_email.split("@")[-1].lower() if "@" in to_email else ""
        if domain in dummy_domains:
            logger.info(f"[MOCK SUPPRESSED] Skipped real SMTP delivery to mock recipient {to_email}")
            return {"success": True, "message": f"Simulated delivery to mock recipient {to_email}"}

        if not self.is_configured:
            msg = "SMTP is not configured. Set SMTP_USER and SMTP_PASSWORD in .env"
            logger.warning(msg)
            return {"success": False, "error": msg}

        sender_email = settings.smtp_user if "gmail.com" in settings.smtp_host.lower() else (settings.email_from or settings.smtp_user)
        sender_display_name = settings.app_name

        message = MIMEMultipart("alternative")
        message["Subject"] = str(Header(subject, "utf-8"))
        message["From"] = formataddr((sender_display_name, sender_email))
        message["To"] = to_email

        # Attach text and html versions
        if text_content:
            part1 = MIMEText(text_content, "plain", "utf-8")
            message.attach(part1)

        part2 = MIMEText(html_content, "html", "utf-8")
        message.attach(part2)

        try:
            with self._get_smtp_connection() as server:
                server.sendmail(sender_email, [to_email], message.as_string())
            logger.info(f"Email sent successfully to {to_email} with subject: {subject}")
            return {"success": True, "message": f"Email delivered to {to_email}"}
        except smtplib.SMTPAuthenticationError as auth_err:
            err_msg = (
                "SMTP Authentication failed. For Gmail, you MUST use a 16-character Google App Password "
                "(with 2-Step Verification enabled), not your regular Gmail password. "
                f"Details: {auth_err}"
            )
            logger.error(err_msg)
            return {"success": False, "error": err_msg}
        except Exception as e:
            logger.error(f"Failed to send email to {to_email}: {e}")
            return {"success": False, "error": str(e)}

    async def send_email(
        self,
        to_email: str,
        subject: str,
        html_content: str,
        text_content: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send an email asynchronously without blocking the event loop."""
        return await asyncio.to_thread(
            self._send_sync,
            to_email=to_email,
            subject=subject,
            html_content=html_content,
            text_content=text_content,
        )

    async def send_email_via_queue(
        self,
        to_email: str,
        subject: str,
        html_content: str,
        text_content: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Dispatch email delivery to Celery worker queue; fallback to async thread if broker is offline."""
        try:
            from app.workers.email_tasks import send_email_task
            task = send_email_task.delay(
                to_email=to_email,
                subject=subject,
                html_content=html_content,
                text_content=text_content,
            )
            return {"success": True, "queued": True, "task_id": task.id}
        except Exception as e:
            logger.warning(f"Could not enqueue email to Celery, falling back to thread pool: {e}")
            return await self.send_email(to_email, subject, html_content, text_content)

    def _verify_connection_sync(self) -> Dict[str, Any]:
        """Synchronously verify the SMTP connection and credentials."""
        if not self.is_configured:
            return {
                "configured": False,
                "connected": False,
                "message": "SMTP credentials missing. Please set SMTP_USER and SMTP_PASSWORD in .env.",
            }
        try:
            with self._get_smtp_connection():
                pass
            return {
                "configured": True,
                "connected": True,
                "host": settings.smtp_host,
                "port": settings.smtp_port,
                "user": settings.smtp_user,
                "message": "SMTP connection & authentication successful!",
            }
        except smtplib.SMTPAuthenticationError as e:
            return {
                "configured": True,
                "connected": False,
                "host": settings.smtp_host,
                "port": settings.smtp_port,
                "user": settings.smtp_user,
                "message": (
                    "Authentication failed! If using Gmail, make sure you use a 16-character Google App Password "
                    "with 2-Step Verification enabled. Your standard Gmail password will be rejected."
                ),
                "details": str(e),
            }
        except Exception as e:
            return {
                "configured": True,
                "connected": False,
                "host": settings.smtp_host,
                "port": settings.smtp_port,
                "user": settings.smtp_user,
                "message": f"Connection error: {str(e)}",
            }

    async def verify_smtp_connection(self) -> Dict[str, Any]:
        """Verify SMTP settings asynchronously."""
        return await asyncio.to_thread(self._verify_connection_sync)

    async def send_test_email(self, to_email: str) -> Dict[str, Any]:
        """Send a real-time verification email to verify the setup."""
        subject = f"[{settings.app_name}] Real-Time Notification Test Successful"
        html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #0f172a; color: #f8fafc; padding: 20px; }}
                .container {{ max-width: 580px; margin: 0 auto; background: #1e293b; border-radius: 12px; padding: 32px; border: 1px solid #334155; }}
                .badge {{ display: inline-block; background: #6366f1; color: #ffffff; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; text-transform: uppercase; margin-bottom: 16px; }}
                h1 {{ font-size: 22px; color: #ffffff; margin-top: 0; }}
                p {{ font-size: 15px; color: #cbd5e1; line-height: 1.6; }}
                .card {{ background: #0f172a; border-radius: 8px; padding: 16px; margin: 20px 0; border-left: 4px solid #10b981; }}
                .footer {{ font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="badge">System Notification</div>
                <h1>🎉 Gmail Real-Time SMTP is Working!</h1>
                <p>Hello,</p>
                <p>This email confirms that your real-time notification engine in <strong>{settings.app_name}</strong> is properly configured with Gmail SMTP.</p>
                <div class="card">
                    <p style="margin: 0; font-weight: 600; color: #10b981;">✔ SMTP Connection Verified</p>
                    <p style="margin: 4px 0 0 0; font-size: 13px; color: #94a3b8;">Host: {settings.smtp_host} | Port: {settings.smtp_port}</p>
                </div>
                <p>Your platform can now dispatch instant notifications, password resets, and file processing alerts in real time.</p>
                <div class="footer">
                    Sent automatically by {settings.app_name}
                </div>
            </div>
        </body>
        </html>
        """
        text = f"Hello,\n\nThis is a test notification from {settings.app_name}.\nYour real-time Gmail SMTP integration is working successfully!\n\nHost: {settings.smtp_host}:{settings.smtp_port}"
        return await self.send_email(to_email, subject, html, text)

    async def send_welcome_email(self, to_email: str, name: Optional[str] = None) -> Dict[str, Any]:
        """Send a welcome email to newly registered users."""
        display_name = name or to_email.split("@")[0]
        subject = f"Welcome to {settings.app_name}!"
        html = None
        if render_email_template:
            try:
                html = render_email_template("email/welcome.html", {
                    "app_name": settings.app_name,
                    "display_name": display_name,
                    "frontend_url": settings.frontend_url,
                })
            except Exception as e:
                logger.warning(f"Jinja2 template render failed for welcome email: {e}")

        if not html:
            html = f"""
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <style>
                    body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #0f172a; color: #f8fafc; padding: 20px; }}
                    .container {{ max-width: 580px; margin: 0 auto; background: #1e293b; border-radius: 12px; padding: 32px; border: 1px solid #334155; }}
                    h1 {{ font-size: 24px; color: #ffffff; margin-top: 0; }}
                    p {{ font-size: 15px; color: #cbd5e1; line-height: 1.6; }}
                    .btn {{ display: inline-block; background: #6366f1; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; margin-top: 16px; }}
                </style>
            </head>
            <body>
                <div class="container">
                    <h1>Welcome to {settings.app_name}, {display_name}!</h1>
                    <p>We're thrilled to have you on board. You can now start converting, editing, compressing, and analyzing your documents with our AI-powered suite.</p>
                    <a href="{settings.frontend_url}/dashboard" class="btn">Go to Dashboard</a>
                </div>
            </body>
            </html>
            """
        text = f"Welcome to {settings.app_name}, {display_name}!\n\nLog in at {settings.frontend_url}/dashboard to start using your AI document tools."
        return await self.send_email(to_email, subject, html, text)

    async def send_verification_email(self, to_email: str, verify_url: str, name: Optional[str] = None) -> Dict[str, Any]:
        """Send an email verification link to newly registered users."""
        display_name = name or to_email.split("@")[0]
        subject = f"Verify your email address for {settings.app_name}"
        html = None
        if render_email_template:
            try:
                html = render_email_template("email/verify_email.html", {
                    "app_name": settings.app_name,
                    "display_name": display_name,
                    "verify_url": verify_url,
                    "expire_hours": settings.email_verification_token_expire_hours,
                })
            except Exception as e:
                logger.warning(f"Jinja2 template render failed for verification email: {e}")

        if not html:
            html = f"""
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <style>
                    body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #0f172a; color: #f8fafc; padding: 20px; }}
                    .container {{ max-width: 580px; margin: 0 auto; background: #1e293b; border-radius: 12px; padding: 32px; border: 1px solid #334155; }}
                    h1 {{ font-size: 22px; color: #ffffff; margin-top: 0; }}
                    p {{ font-size: 15px; color: #cbd5e1; line-height: 1.6; }}
                    .btn {{ display: inline-block; background: #6366f1; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; margin-top: 16px; }}
                    .muted {{ font-size: 13px; color: #94a3b8; margin-top: 20px; word-break: break-all; }}
                </style>
            </head>
            <body>
                <div class="container">
                    <h1>Verify your email address</h1>
                    <p>Hello {display_name},</p>
                    <p>Thank you for joining {settings.app_name}! Please click the button below to verify your email address and activate all features.</p>
                    <a href="{verify_url}" class="btn">Verify Email Address</a>
                    <p class="muted">Or copy and paste this link into your browser:<br>{verify_url}</p>
                    <p class="muted">This verification link will expire in {settings.email_verification_token_expire_hours} hours.</p>
                </div>
            </body>
            </html>
            """
        text = f"Hello {display_name},\n\nPlease verify your email address for {settings.app_name} by visiting:\n{verify_url}\n\nThis link will expire in {settings.email_verification_token_expire_hours} hours."
        return await self.send_email(to_email, subject, html, text)

    async def send_password_reset_email(self, to_email: str, reset_url: str, name: Optional[str] = None) -> Dict[str, Any]:
        """Send a password reset link to a user."""
        display_name = name or to_email.split("@")[0]
        subject = f"Reset your password for {settings.app_name}"
        html = None
        if render_email_template:
            try:
                html = render_email_template("email/password_reset.html", {
                    "app_name": settings.app_name,
                    "display_name": display_name,
                    "reset_url": reset_url,
                })
            except Exception as e:
                logger.warning(f"Jinja2 template render failed for password reset email: {e}")

        if not html:
            html = f"""
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <style>
                    body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #0f172a; color: #f8fafc; padding: 20px; }}
                    .container {{ max-width: 580px; margin: 0 auto; background: #1e293b; border-radius: 12px; padding: 32px; border: 1px solid #334155; }}
                    h1 {{ font-size: 22px; color: #ffffff; margin-top: 0; }}
                    p {{ font-size: 15px; color: #cbd5e1; line-height: 1.6; }}
                    .btn {{ display: inline-block; background: #6366f1; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; margin-top: 16px; }}
                    .muted {{ font-size: 13px; color: #94a3b8; margin-top: 20px; word-break: break-all; }}
                </style>
            </head>
            <body>
                <div class="container">
                    <h1>Reset Your Password</h1>
                    <p>Hello {display_name},</p>
                    <p>We received a request to reset the password for your {settings.app_name} account. Click the button below to choose a new password.</p>
                    <a href="{reset_url}" class="btn">Reset Password</a>
                    <p class="muted">Or copy and paste this link into your browser:<br>{reset_url}</p>
                    <p class="muted">This password reset link will expire in 30 minutes. If you did not request this, you can safely ignore this email.</p>
                </div>
            </body>
            </html>
            """
        text = f"Hello {display_name},\n\nPlease reset your password for {settings.app_name} by visiting:\n{reset_url}\n\nThis link will expire in 30 minutes. If you did not request this, you can safely ignore this email."
        return await self.send_email(to_email, subject, html, text)

    async def send_developer_early_access_email(self, to_email: str) -> Dict[str, Any]:
        """Send an early access confirmation email to a developer."""
        display_name = to_email.split("@")[0]
        subject = f"🚀 You're on the DocuFlow AI Developer Early Access List!"
        html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <style>
                body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0b0f19; color: #f1f5f9; padding: 24px 12px; margin: 0; }}
                .container {{ max-width: 600px; margin: 0 auto; background: #131b2e; border-radius: 16px; padding: 36px; border: 1px solid #1e293b; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }}
                .badge {{ display: inline-flex; align-items: center; background: rgba(59, 130, 246, 0.15); color: #60a5fa; padding: 6px 14px; border-radius: 9999px; font-size: 12px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; margin-bottom: 20px; border: 1px solid rgba(59, 130, 246, 0.3); }}
                h1 {{ font-size: 24px; color: #ffffff; margin-top: 0; margin-bottom: 12px; font-weight: 800; }}
                p {{ font-size: 15px; color: #94a3b8; line-height: 1.6; margin-bottom: 16px; }}
                .highlight-box {{ background: rgba(15, 23, 42, 0.7); border: 1px solid #1e293b; border-radius: 12px; padding: 20px; margin: 24px 0; }}
                .perk-item {{ display: flex; align-items: flex-start; margin-bottom: 12px; font-size: 14px; color: #cbd5e1; }}
                .perk-item:last-child {{ margin-bottom: 0; }}
                .footer {{ font-size: 12px; color: #64748b; text-align: center; margin-top: 32px; border-top: 1px solid #1e293b; padding-top: 20px; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="badge">Developer API • Early Access</div>
                <h1>Welcome to the Future of File Processing</h1>
                <p>Hello <strong>{display_name}</strong>,</p>
                <p>Thank you for requesting early access to the <strong>DocuFlow AI Developer API & SDKs</strong>. You are officially confirmed on our priority developer waitlist!</p>
                
                <div class="highlight-box">
                    <p style="margin: 0 0 14px 0; font-weight: 700; color: #f8fafc; font-size: 14px;">What you will get upon release:</p>
                    <div class="perk-item">🔑 <strong>Dedicated Sandbox API Key</strong> — with 10,000 complimentary requests</div>
                    <div class="perk-item">⚡ <strong>Sub-100ms Ingestion</strong> — for universal PDF, Image, Audio & Video operations</div>
                    <div class="perk-item">📦 <strong>Idiomatic SDKs</strong> — production-ready client libraries for Python, Node.js & Go</div>
                    <div class="perk-item">🛡️ <strong>Zero Retention Security</strong> — ephemeral in-memory processing with AES-256 encryption</div>
                </div>

                <p>We are putting the finishing touches on our sandbox environment and API documentation. We'll send your credentials and onboarding guide directly to this email address the moment provisioning opens.</p>
                <p style="margin-top: 24px; color: #cbd5e1;">Happy building,<br><strong>The DocuFlow AI Engineering Team</strong></p>
                <div class="footer">
                    DocuFlow AI — All-in-One AI Document & Media Platform<br>
                    You received this email because you signed up for API early access at docuflowai.com.
                </div>
            </div>
        </body>
        </html>
        """
        text = (
            f"Hello {display_name},\n\n"
            f"Thank you for requesting early access to the DocuFlow AI Developer API & SDKs! "
            f"You are officially confirmed on our priority developer waitlist.\n\n"
            f"What you will get upon release:\n"
            f"- Dedicated Sandbox API Key with 10,000 complimentary requests\n"
            f"- Sub-100ms Ingestion for PDF, Image, Audio & Video\n"
            f"- Official client libraries for Python, Node.js & Go\n"
            f"- Zero Retention ephemeral processing with AES-256 encryption\n\n"
            f"We will email your credentials the moment provisioning opens.\n\n"
            f"Best regards,\nThe DocuFlow AI Engineering Team"
        )
        return await self.send_email(to_email, subject, html, text)

    async def send_admin_developer_waitlist_alert(self, developer_email: str) -> Dict[str, Any]:
        """Notify the admin when a new developer signs up for early access."""
        admin_email = settings.first_admin_email or settings.smtp_user or settings.email_from
        subject = f"🔔 [DocuFlow AI] New Developer API Early Access: {developer_email}"
        html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; padding: 20px; }}
                .box {{ max-width: 500px; margin: 0 auto; background: #1e293b; border-radius: 12px; padding: 24px; border: 1px solid #334155; }}
                h2 {{ color: #38bdf8; margin-top: 0; }}
                .item {{ margin: 8px 0; font-size: 14px; color: #cbd5e1; }}
                .tag {{ background: #0284c7; color: white; padding: 2px 8px; border-radius: 4px; font-weight: bold; }}
            </style>
        </head>
        <body>
            <div class="box">
                <h2>New Developer API Signup</h2>
                <div class="item"><strong>Email:</strong> <span class="tag">{developer_email}</span></div>
                <div class="item"><strong>Source:</strong> API Documentation Coming Soon Page (/docs)</div>
                <div class="item"><strong>Status:</strong> Confirmation email dispatched to developer</div>
            </div>
        </body>
        </html>
        """
        text = f"New Developer API Signup:\nEmail: {developer_email}\nSource: /docs Coming Soon page\nStatus: Confirmation email sent"
        return await self.send_email(admin_email, subject, html, text)

    async def send_contact_confirmation_email(self, to_email: str, name: str, subject: str, ticket_id: Optional[str] = None) -> Dict[str, Any]:
        """Send an acknowledgment email to the user who contacted support."""
        t_id_str = f"#{ticket_id}" if ticket_id else ""
        email_subject = f"[{settings.app_name}] We received your inquiry {t_id_str}: {subject}".strip()
        html = None
        if render_email_template:
            try:
                html = render_email_template("email/contact_confirmation.html", {
                    "app_name": settings.app_name,
                    "name": name,
                    "subject": subject,
                    "ticket_id": ticket_id,
                })
            except Exception as e:
                logger.warning(f"Jinja2 template render failed for contact confirmation email: {e}")

        if not html:
            ticket_badge_html = f"""
                <div style="margin-bottom: 12px; padding: 8px 12px; background: rgba(59, 130, 246, 0.15); border-radius: 6px; border: 1px solid #3b82f6; display: inline-block;">
                    <span style="font-size: 11px; text-transform: uppercase; color: #93c5fd; font-weight: bold; letter-spacing: 0.5px;">Ticket ID:</span>
                    <span style="font-family: monospace; font-size: 15px; font-weight: bold; color: #60a5fa; margin-left: 6px;">{ticket_id}</span>
                </div>
            """ if ticket_id else ""
            html = f"""
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <style>
                    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; padding: 24px 12px; }}
                    .box {{ max-width: 580px; margin: 0 auto; background: #1e293b; border-radius: 14px; padding: 32px; border: 1px solid #334155; }}
                    h1 {{ font-size: 20px; color: #ffffff; margin-top: 0; }}
                    p {{ font-size: 14px; color: #cbd5e1; line-height: 1.6; }}
                    .card {{ background: #0f172a; border-radius: 8px; padding: 16px; margin: 20px 0; border-left: 4px solid #3b82f6; }}
                    .footer {{ font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; }}
                </style>
            </head>
            <body>
                <div class="box">
                    <h1>Thank You for Contacting {settings.app_name}</h1>
                    <p>Hello <strong>{name}</strong>,</p>
                    <p>We have received your message regarding <strong>{subject}</strong>. Our support and engineering team will review your inquiry and respond within <strong>2 business days</strong>.</p>
                    <div class="card">
                        {ticket_badge_html}
                        <p style="margin: 0; font-size: 13px; color: #94a3b8;"><strong>Inquiry Subject:</strong> {subject}</p>
                        <p style="margin: 6px 0 0 0; font-size: 12px; color: #64748b;">Save your Ticket ID to check real-time resolution status at any time.</p>
                    </div>
                    <p>If you have urgent details to add, simply reply to this email or quote Ticket Reference <strong>{ticket_id or ''}</strong>.</p>
                    <div class="footer">
                        Sent automatically by {settings.app_name} Support Desk
                    </div>
                </div>
            </body>
            </html>
            """
        text = f"Hello {name},\n\nWe received your message regarding '{subject}'. Ticket Reference: {ticket_id or 'Auto-generated'}.\nOur team will respond within 2 business days.\n\nBest regards,\n{settings.app_name} Support"
        return await self.send_email(to_email, email_subject, html, text)

    async def send_admin_contact_alert(self, sender_name: str, sender_email: str, subject: str, message: str, ticket_id: Optional[str] = None) -> Dict[str, Any]:
        """Send notification to admin when someone submits a contact or legal inquiry."""
        admin_email = settings.first_admin_email or settings.smtp_user or settings.email_from
        t_id_str = f"[{ticket_id}] " if ticket_id else ""
        email_subject = f"📨 {t_id_str}[DocuFlow Support Inquiry] {subject} - From: {sender_name}"
        html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; padding: 20px; }}
                .box {{ max-width: 600px; margin: 0 auto; background: #1e293b; border-radius: 12px; padding: 24px; border: 1px solid #334155; }}
                h2 {{ color: #60a5fa; margin-top: 0; font-size: 18px; }}
                .item {{ margin: 8px 0; font-size: 14px; color: #cbd5e1; }}
                .badge {{ font-family: monospace; font-size: 14px; color: #38bdf8; font-weight: bold; }}
                .msg {{ background: #0b0f19; border: 1px solid #1e293b; border-radius: 8px; padding: 16px; margin-top: 16px; font-size: 14px; color: #e2e8f0; white-space: pre-wrap; }}
            </style>
        </head>
        <body>
            <div class="box">
                <h2>New Support / Policy Inquiry</h2>
                <div class="item"><strong>Ticket ID:</strong> <span class="badge">#{ticket_id or 'N/A'}</span></div>
                <div class="item"><strong>Sender Name:</strong> {sender_name}</div>
                <div class="item"><strong>Sender Email:</strong> <a href="mailto:{sender_email}" style="color: #38bdf8;">{sender_email}</a></div>
                <div class="item"><strong>Subject:</strong> {subject}</div>
                <div class="msg">{message}</div>
            </div>
        </body>
        </html>
        """
        text = f"New Support Inquiry:\nTicket ID: {ticket_id or 'N/A'}\nFrom: {sender_name} ({sender_email})\nSubject: {subject}\n\nMessage:\n{message}"
        return await self.send_email(admin_email, email_subject, html, text)

    async def send_ticket_reply_notification(self, to_email: str, name: str, ticket_id: str, subject: str, reply_text: str, status: str) -> Dict[str, Any]:
        """Notify user that support team has replied to their ticket."""
        email_subject = f"[{settings.app_name}] Update on Support Ticket #{ticket_id}: {subject}"
        html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <style>
                body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; padding: 24px 12px; }}
                .box {{ max-width: 580px; margin: 0 auto; background: #1e293b; border-radius: 14px; padding: 32px; border: 1px solid #334155; }}
                h1 {{ font-size: 20px; color: #ffffff; margin-top: 0; }}
                p {{ font-size: 14px; color: #cbd5e1; line-height: 1.6; }}
                .reply-box {{ background: #0b0f19; border: 1px solid #3b82f6; border-radius: 8px; padding: 18px; margin: 20px 0; color: #f1f5f9; font-size: 14px; white-space: pre-wrap; }}
                .footer {{ font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; }}
            </style>
        </head>
        <body>
            <div class="box">
                <h1>Official Update: Ticket #{ticket_id}</h1>
                <p>Hello <strong>{name}</strong>,</p>
                <p>Our support team has provided an update on your ticket (<strong>{subject}</strong>). Current Status: <span style="font-weight: bold; color: #38bdf8; text-transform: uppercase;">{status}</span>.</p>
                <div class="reply-box">{reply_text}</div>
                <p>You can review this anytime at our Support Center using Ticket ID: <strong>{ticket_id}</strong>.</p>
                <div class="footer">
                    Sent by {settings.app_name} Customer Care
                </div>
            </div>
        </body>
        </html>
        """
        text = f"Hello {name},\n\nUpdate on Ticket #{ticket_id} [{status}]:\n\n{reply_text}\n\nBest regards,\n{settings.app_name} Support"
        return await self.send_email(to_email, email_subject, html, text)


email_service = EmailService()


