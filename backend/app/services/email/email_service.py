"""
ConvertXAI — Real-time Email Notification Service
Supports Gmail SMTP (port 587 STARTTLS / port 465 SSL) and standard SMTP servers.
"""

import asyncio
import html as html_lib
import logging
import os
import re
import smtplib
import ssl
from datetime import datetime, timezone
from email.header import Header
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr
from typing import Any, Dict, Optional

from app.config import is_placeholder_value, load_non_placeholder_env_overrides, settings

try:
    from app.utils.template_renderer import render_email_template
except ImportError:
    render_email_template = None

logger = logging.getLogger("convertxai.email")

SAFE_EMAIL_FAILURE_MESSAGE = "Email sending failed. We regret the inconvenience caused."

_SENSITIVE_ERROR_MARKERS = (
    ".env",
    "smtp_user",
    "smtp_password",
    "app password",
    "badcredentials",
    "535",
    "smtpauthenticationerror",
    "smtpserverdisconnected",
    "gmail smtp is not configured",
    "traceback",
    "errno",
    "winerror",
    "gaierror",
    "connection refused",
    "timed out",
    "authentication failed",
    "authentication rejected",
)


def sanitize_public_email_error(raw_error: Optional[str]) -> Optional[str]:
    """Scrub internal config, file paths, or SMTP exception details before surfacing to API clients/UI."""
    if raw_error is None:
        return None
    text = str(raw_error).strip()
    if not text:
        return SAFE_EMAIL_FAILURE_MESSAGE
    lowered = text.lower()
    if any(marker in lowered for marker in _SENSITIVE_ERROR_MARKERS):
        return SAFE_EMAIL_FAILURE_MESSAGE
    return text


class EmailService:
    """Service to handle real-time email sending via SMTP (e.g. Gmail)."""

    def __init__(self):
        pass

    def _refresh_smtp_from_env_if_unset(self) -> None:
        """Pick up newly updated non-placeholder SMTP credentials from .env in live runtime."""
        if getattr(settings, "testing", False) or os.environ.get("PYTEST_CURRENT_TEST"):
            return
        overrides = load_non_placeholder_env_overrides()
        if "SMTP_HOST" in overrides and overrides["SMTP_HOST"] != settings.smtp_host:
            settings.smtp_host = overrides["SMTP_HOST"]
        if "SMTP_PORT" in overrides:
            try:
                parsed_port = int(overrides["SMTP_PORT"])
                if parsed_port > 0:
                    settings.smtp_port = parsed_port
            except (TypeError, ValueError):
                pass
        if "SMTP_USER" in overrides and overrides["SMTP_USER"] != settings.smtp_user:
            settings.smtp_user = overrides["SMTP_USER"]
        if "SMTP_PASSWORD" in overrides and overrides["SMTP_PASSWORD"] != settings.smtp_password:
            settings.smtp_password = overrides["SMTP_PASSWORD"]
        if "EMAIL_FROM" in overrides and overrides["EMAIL_FROM"] != settings.email_from:
            settings.email_from = overrides["EMAIL_FROM"]

    def _normalized_smtp_password(self) -> str:
        """Strip whitespace/spaces cleanly (Google App Passwords are often copied as 4x4 groups)."""
        host = (settings.smtp_host or "").strip().lower()
        pwd = (settings.smtp_password or "").strip()
        if "gmail.com" in host or "googlemail.com" in host:
            return re.sub(r"\s+", "", pwd)
        return pwd

    def _resolve_admin_recipient(self) -> str:
        """Resolve a real deliverable admin inbox instead of non-routable .local defaults."""
        candidate = (settings.first_admin_email or "").strip()
        lowered = candidate.lower()
        non_routable = (
            not candidate
            or lowered.endswith(".local")
            or lowered.endswith(".example")
            or "@example." in lowered
            or "@localhost" in lowered
            or "@docuflow.ai" in lowered
        )
        if not non_routable:
            return candidate
        if not is_placeholder_value(settings.smtp_user):
            return settings.smtp_user.strip()
        return candidate or (settings.email_from or "").strip()

    @property
    def is_configured(self) -> bool:
        """Check if real SMTP credentials are provided (ignoring placeholder values)."""
        self._refresh_smtp_from_env_if_unset()
        user = (settings.smtp_user or "").strip()
        pwd = self._normalized_smtp_password()
        host = (settings.smtp_host or "").strip()
        if not user or not pwd or not host:
            return False
        if is_placeholder_value(user) or is_placeholder_value(pwd):
            return False
        return True

    def _get_smtp_connection(self):
        """Create and authenticate an SMTP connection synchronously."""
        host = (settings.smtp_host or "").strip()
        port = settings.smtp_port
        tls_ctx = ssl.create_default_context()

        if port == 465:
            server = smtplib.SMTP_SSL(host, port, timeout=10, context=tls_ctx)
        else:
            server = smtplib.SMTP(host, port, timeout=10)
            server.ehlo()
            server.starttls(context=tls_ctx)
            server.ehlo()

        smtp_user = (settings.smtp_user or "").strip()
        smtp_password = self._normalized_smtp_password()
        if smtp_user and smtp_password:
            server.login(smtp_user, smtp_password)

        return server

    def _send_sync(
        self,
        to_email: str,
        subject: str,
        html_content: str,
        text_content: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Synchronous SMTP email delivery."""
        if getattr(settings, "testing", False) or os.environ.get("convertxai_TESTING") == "true":
            logger.info(f"[TEST MODE] Suppressed real SMTP delivery to {to_email}")
            return {"success": True, "message": f"[TEST MODE] Suppressed email to {to_email}"}

        # Prevent delivery to RFC reserved dummy/mock test domains to avoid Mail Delivery Subsystem bounce backs
        dummy_domains = (
            "example.com",
            "example.org",
            "example.net",
            "test.com",
            "fake.com",
            "sample.com",
            "localhost",
            "docuflow.ai",
            "convertxai.local",
        )
        domain = to_email.split("@")[-1].lower().strip() if "@" in to_email else ""
        if domain in dummy_domains or domain.endswith(".local") or domain.endswith(".example"):
            logger.info(f"[MOCK SUPPRESSED] Skipped real SMTP delivery to non-routable recipient {to_email}")
            return {"success": True, "message": f"Simulated delivery to mock recipient {to_email}"}

        if not self.is_configured:
            logger.warning("SMTP delivery skipped: valid SMTP credentials are not configured.")
            return {
                "success": False,
                "error_code": "smtp_not_configured",
                "error": SAFE_EMAIL_FAILURE_MESSAGE,
            }

        smtp_user = (settings.smtp_user or "").strip()
        sender_email = (
            smtp_user
            if "gmail.com" in settings.smtp_host.lower()
            else ((settings.email_from or "").strip() or smtp_user)
        )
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
            return {"success": True, "message": f"Email sent successfully to {to_email}"}
        except smtplib.SMTPAuthenticationError as auth_err:
            logger.error(f"SMTP Authentication failed for {to_email}: {auth_err}")
            return {
                "success": False,
                "error_code": "smtp_auth_failed",
                "error": SAFE_EMAIL_FAILURE_MESSAGE,
            }
        except smtplib.SMTPServerDisconnected as disc_err:
            logger.error(f"SMTP server disconnected while emailing {to_email}: {disc_err}")
            return {
                "success": False,
                "error_code": "smtp_disconnected",
                "error": SAFE_EMAIL_FAILURE_MESSAGE,
            }
        except Exception as e:
            logger.error(f"Failed to send email to {to_email}: {e}")
            return {
                "success": False,
                "error_code": "smtp_delivery_failed",
                "error": SAFE_EMAIL_FAILURE_MESSAGE,
            }

    async def send_email(
        self,
        to_email: str,
        subject: str,
        html_content: str,
        text_content: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send an email asynchronously without blocking the event loop."""
        try:
            return await asyncio.wait_for(
                asyncio.to_thread(
                    self._send_sync,
                    to_email=to_email,
                    subject=subject,
                    html_content=html_content,
                    text_content=text_content,
                ),
                timeout=15.0,
            )
        except TimeoutError:
            logger.warning(f"SMTP delivery timed out after 15s for {to_email}")
            return {
                "success": False,
                "error_code": "smtp_timeout",
                "error": SAFE_EMAIL_FAILURE_MESSAGE,
            }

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
                "message": "SMTP credentials missing. Configure valid mail credentials on the server.",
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
            logger.error(f"Admin SMTP verify auth failure: {e}")
            host_low = (settings.smtp_host or "").strip().lower()
            norm_pwd = self._normalized_smtp_password()
            gmail_hint = (
                " Gmail requires a 16-character Google App Password (with 2-Step Verification enabled), not a regular account password."
                if ("gmail.com" in host_low and not re.fullmatch(r"[A-Za-z]{16}", norm_pwd))
                else " Verify the configured App Password and 2-Step Verification."
            )
            return {
                "configured": True,
                "connected": False,
                "host": settings.smtp_host,
                "port": settings.smtp_port,
                "user": settings.smtp_user,
                "message": f"Mail authentication failed.{gmail_hint}",
            }
        except smtplib.SMTPServerDisconnected as e:
            logger.error(f"Admin SMTP verify disconnected during auth: {e}")
            return {
                "configured": True,
                "connected": False,
                "host": settings.smtp_host,
                "port": settings.smtp_port,
                "user": settings.smtp_user,
                "message": "Mail server rejected credentials. Gmail requires a 16-character App Password (with 2-Step Verification), not a regular Google Account password.",
            }
        except Exception as e:
            logger.error(f"Admin SMTP verify connection failure: {e}")
            return {
                "configured": True,
                "connected": False,
                "host": settings.smtp_host,
                "port": settings.smtp_port,
                "user": settings.smtp_user,
                "message": "Mail server connection failed.",
            }

    async def verify_smtp_connection(self) -> Dict[str, Any]:
        """Verify SMTP settings asynchronously."""
        return await asyncio.to_thread(self._verify_connection_sync)

    async def send_workspace_invitation(
        self,
        *,
        to_email: str,
        workspace_name: str,
        inviter_name: str,
        role: str,
        invite_token: str,
        accept_url: str,
        decline_url: str,
    ) -> Dict[str, Any]:
        """Send a workspace collaboration invite email with Accept and Not Interested buttons."""
        subject = f"{inviter_name} invited you to join {workspace_name} on {settings.app_name}"
        role_label = role.capitalize()
        html = f"""
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 28px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px;">
          <h2 style="color: #0f172a; margin: 0 0 10px 0; font-size: 22px;">Workspace Collaboration Invitation</h2>
          <p style="color: #475569; font-size: 15px; line-height: 1.6; margin: 0 0 18px 0;">
            <strong>{inviter_name}</strong> has invited you to join the <strong>{workspace_name}</strong> workspace on
            <strong>{settings.app_name}</strong> as a <strong>{role_label}</strong>.
          </p>
          <div style="margin: 24px 0;">
            <a href="{accept_url}" style="background-color: #4f46e5; color: #ffffff; padding: 12px 22px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 14px; display: inline-block; margin-right: 10px;">
              Accept Invitation
            </a>
            <a href="{decline_url}" style="background-color: #f8fafc; color: #475569; border: 1px solid #cbd5e1; padding: 12px 20px; border-radius: 10px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
              Not Interested
            </a>
          </div>
          <p style="color: #64748b; font-size: 13px; line-height: 1.5; margin: 16px 0 0 0;">
            Or copy and paste this invitation token inside ConvertXAI &rarr; Team Workspaces:<br />
            <code style="background: #f1f5f9; color: #1e293b; padding: 6px 10px; border-radius: 6px; display: inline-block; margin-top: 6px; font-size: 12px;">{invite_token}</code>
          </p>
        </div>
        """
        text = (
            f"{inviter_name} invited you to join {workspace_name} on {settings.app_name} as {role_label}.\n\n"
            f"Accept Invitation: {accept_url}\n"
            f"Not Interested: {decline_url}\n\n"
            f"Invite Token: {invite_token}"
        )
        return await self.send_email(
            to_email=to_email,
            subject=subject,
            html_content=html,
            text_content=text,
        )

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
                html = render_email_template(
                    "email/welcome.html",
                    {
                        "app_name": settings.app_name,
                        "display_name": display_name,
                        "frontend_url": settings.frontend_url,
                    },
                )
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

    async def send_verification_email(
        self, to_email: str, verify_url: str, name: Optional[str] = None
    ) -> Dict[str, Any]:
        """Send an email verification link to newly registered users."""
        display_name = name or to_email.split("@")[0]
        subject = f"Verify your email address for {settings.app_name}"
        html = None
        if render_email_template:
            try:
                html = render_email_template(
                    "email/verify_email.html",
                    {
                        "app_name": settings.app_name,
                        "display_name": display_name,
                        "verify_url": verify_url,
                        "expire_hours": settings.email_verification_token_expire_hours,
                    },
                )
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

    async def send_password_reset_email(
        self, to_email: str, reset_url: str, name: Optional[str] = None
    ) -> Dict[str, Any]:
        """Send a password reset link to a user."""
        display_name = name or to_email.split("@")[0]
        subject = f"Reset your password for {settings.app_name}"
        html = None
        if render_email_template:
            try:
                html = render_email_template(
                    "email/password_reset.html",
                    {
                        "app_name": settings.app_name,
                        "display_name": display_name,
                        "reset_url": reset_url,
                    },
                )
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

    @staticmethod
    def _render_dark_card_shell(
        *,
        badge_text: str,
        badge_bg: str,
        badge_border: str,
        badge_color: str,
        title: str,
        body_html: str,
        footer_text: str,
    ) -> str:
        """Build a Gmail/Outlook-safe table-based dark email layout with 100% inline CSS."""
        app_name_esc = html_lib.escape(str(settings.app_name))
        title_esc = html_lib.escape(title)
        badge_esc = html_lib.escape(badge_text)
        footer_esc = html_lib.escape(footer_text)
        return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0; padding:0; background-color:#0b0f19; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#f1f5f9;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; background-color:#0b0f19; padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="620" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:620px; background-color:#131b2e; border:1px solid #1e293b; border-radius:16px; overflow:hidden;">
          <tr>
            <td style="padding:28px 32px 20px 32px; border-bottom:1px solid #1e293b; background-color:#162038;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" style="vertical-align:middle;">
                    <span style="display:inline-block; background-color:{badge_bg}; border:1px solid {badge_border}; color:{badge_color}; padding:5px 12px; border-radius:9999px; font-size:11px; font-weight:700; letter-spacing:0.06em; text-transform:uppercase;">{badge_esc}</span>
                  </td>
                  <td align="right" style="vertical-align:middle; font-size:12px; font-weight:700; color:#94a3b8; letter-spacing:0.04em;">
                    {app_name_esc}
                  </td>
                </tr>
              </table>
              <h1 style="margin:14px 0 0 0; font-size:22px; line-height:1.3; font-weight:800; color:#ffffff;">{title_esc}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 32px;">
              {body_html}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px; background-color:#0f172a; border-top:1px solid #1e293b; text-align:center; font-size:12px; line-height:1.5; color:#64748b;">
              {footer_esc}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""

    async def send_developer_early_access_email(
        self,
        to_email: str,
        developer_name: Optional[str] = None,
        use_case: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send a detailed, mobile-safe early access confirmation email to a developer."""
        display_name = html_lib.escape((developer_name or to_email.split("@")[0]).strip())
        email_esc = html_lib.escape(to_email.strip())
        docs_url = f"{settings.frontend_url.rstrip('/')}/docs"
        subject = f"[{settings.app_name}] Developer API Early Access Confirmed"

        use_case_row = ""
        if use_case and use_case.strip():
            use_case_esc = html_lib.escape(use_case.strip())
            use_case_row = f"""
              <tr>
                <td style="padding:10px 14px; font-size:13px; color:#94a3b8; border-top:1px solid #1e293b; width:150px;">Use Case</td>
                <td style="padding:10px 14px; font-size:13px; color:#e2e8f0; border-top:1px solid #1e293b;">{use_case_esc}</td>
              </tr>"""

        body_html = f"""
          <p style="margin:0 0 14px 0; font-size:15px; line-height:1.65; color:#cbd5e1;">
            Hello <strong style="color:#ffffff;">{display_name}</strong>,
          </p>
          <p style="margin:0 0 20px 0; font-size:15px; line-height:1.65; color:#cbd5e1;">
            Thank you for registering for early access to the <strong style="color:#ffffff;">{html_lib.escape(settings.app_name)} Developer API &amp; SDKs</strong>. Your address (<span style="color:#38bdf8; font-weight:600;">{email_esc}</span>) is now confirmed on our priority developer waitlist.
          </p>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; background-color:#0f172a; border:1px solid #1e293b; border-radius:12px; margin:0 0 20px 0;">
            <tr>
              <td colspan="2" style="padding:14px 16px 10px 16px; font-size:13px; font-weight:700; color:#ffffff; letter-spacing:0.02em;">
                What Your Early Access Account Includes
              </td>
            </tr>
            <tr>
              <td style="padding:10px 16px; border-top:1px solid #1e293b; font-size:14px; color:#cbd5e1; line-height:1.55;">
                <strong style="color:#60a5fa;">Dedicated Sandbox API Key:</strong> 10,000 complimentary requests for testing PDF, Image, Audio, Video, OCR, and AI document pipelines.
              </td>
            </tr>
            <tr>
              <td style="padding:10px 16px; border-top:1px solid #1e293b; font-size:14px; color:#cbd5e1; line-height:1.55;">
                <strong style="color:#34d399;">Unified Processing Endpoints:</strong> Single REST interface with async webhook callbacks, status streaming, and automatic cleanup.
              </td>
            </tr>
            <tr>
              <td style="padding:10px 16px; border-top:1px solid #1e293b; font-size:14px; color:#cbd5e1; line-height:1.55;">
                <strong style="color:#a78bfa;">Official SDKs &amp; Security:</strong> Idiomatic client libraries for Python, Node.js, and Go with TLS encryption and scoped API keys.
              </td>
            </tr>
          </table>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; background-color:#0f172a; border:1px solid #1e293b; border-radius:12px; margin:0 0 22px 0;">
            <tr>
              <td style="padding:10px 14px; font-size:13px; color:#94a3b8; width:150px;">Waitlist Status</td>
              <td style="padding:10px 14px; font-size:13px; color:#34d399; font-weight:700;">Confirmed &bull; Priority Queue</td>
            </tr>
            <tr>
              <td style="padding:10px 14px; font-size:13px; color:#94a3b8; border-top:1px solid #1e293b; width:150px;">Registered Email</td>
              <td style="padding:10px 14px; font-size:13px; color:#38bdf8; border-top:1px solid #1e293b; font-weight:600;">{email_esc}</td>
            </tr>{use_case_row}
          </table>

          <p style="margin:0 0 20px 0; font-size:14px; line-height:1.65; color:#94a3b8;">
            <strong style="color:#e2e8f0;">What happens next?</strong> Our team is finalizing sandbox key provisioning and interactive API docs. As soon as your cohort opens, we will email your onboarding guide and API dashboard link directly to <strong style="color:#cbd5e1;">{email_esc}</strong>.
          </p>

          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px 0;">
            <tr>
              <td style="border-radius:10px; background-color:#4f46e5;">
                <a href="{html_lib.escape(docs_url)}" style="display:inline-block; padding:12px 22px; font-size:14px; font-weight:700; color:#ffffff; text-decoration:none;">Explore Platform &amp; API Preview &rarr;</a>
              </td>
            </tr>
          </table>
          <p style="margin:0; font-size:14px; line-height:1.6; color:#cbd5e1;">
            Happy building,<br><strong style="color:#ffffff;">The {html_lib.escape(settings.app_name)} Engineering Team</strong>
          </p>
        """

        html = self._render_dark_card_shell(
            badge_text="Developer API • Early Access",
            badge_bg="#172554",
            badge_border="#1d4ed8",
            badge_color="#93c5fd",
            title="Welcome to Developer API Early Access",
            body_html=body_html,
            footer_text=f"{settings.app_name} — Unified Document, Media & AI Processing Platform. You received this confirmation after joining the Developer Waitlist ({docs_url}).",
        )
        text = (
            f"Hello {developer_name or to_email.split('@')[0]},\n\n"
            f"Your email ({to_email}) is confirmed on the {settings.app_name} Developer API & SDKs priority waitlist.\n\n"
            f"What your Early Access account includes:\n"
            f"- Dedicated Sandbox API Key (10,000 complimentary requests)\n"
            f"- Unified REST endpoints for PDF, Image, Audio, Video, OCR & AI\n"
            f"- Official SDKs for Python, Node.js & Go with scoped key security\n\n"
            f"What happens next:\n"
            f"We will email your sandbox credentials and onboarding guide as soon as provisioning opens.\n"
            f"Developer Portal: {docs_url}\n\n"
            f"Best regards,\nThe {settings.app_name} Engineering Team"
        )
        return await self.send_email(to_email, subject, html, text)

    async def send_admin_developer_waitlist_alert(
        self,
        developer_email: str,
        developer_name: Optional[str] = None,
        use_case: Optional[str] = None,
        dev_email_sent: Optional[bool] = None,
        submitted_at: Optional[str] = None,
        source_page: str = "/docs",
    ) -> Dict[str, Any]:
        """Notify the admin with a structured, detailed waitlist alert when a developer registers."""
        admin_email = self._resolve_admin_recipient()
        clean_email = developer_email.strip()
        resolved_name = (developer_name or clean_email.split("@")[0]).strip()
        resolved_time = submitted_at or datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        resolved_use_case = (use_case or "").strip() or "Not specified on signup form"
        source_esc = html_lib.escape(f"API Documentation Portal ({source_page})")
        email_esc = html_lib.escape(clean_email)
        name_esc = html_lib.escape(resolved_name)
        time_esc = html_lib.escape(resolved_time)
        use_case_esc = html_lib.escape(resolved_use_case)

        if dev_email_sent is False:
            delivery_color = "#fbbf24"
            delivery_label = "Delivery failed — manual follow-up recommended"
        else:
            delivery_color = "#34d399"
            delivery_label = "Confirmation email dispatched successfully to developer"

        admin_url = f"{settings.frontend_url.rstrip('/')}/admin"
        subject = f"[{settings.app_name}] New Developer API Signup: {clean_email}"

        body_html = f"""
          <p style="margin:0 0 18px 0; font-size:15px; line-height:1.65; color:#cbd5e1;">
            A developer just joined the <strong style="color:#ffffff;">{html_lib.escape(settings.app_name)} Developer API Early Access</strong> waitlist from the documentation portal. Their registration has been saved under <code style="background-color:#0f172a; color:#93c5fd; padding:2px 6px; border-radius:4px; font-size:12px;">developer_waitlist</code> with status <strong style="color:#ffffff;">pending_early_access</strong>.
          </p>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; background-color:#0f172a; border:1px solid #1e293b; border-radius:12px; margin:0 0 20px 0;">
            <tr>
              <td colspan="2" style="padding:12px 16px; background-color:#162038; font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#94a3b8; border-bottom:1px solid #1e293b;">
                Registration Details
              </td>
            </tr>
            <tr>
              <td style="padding:12px 16px; font-size:13px; font-weight:600; color:#94a3b8; width:175px; vertical-align:top;">Developer Email</td>
              <td style="padding:12px 16px; font-size:14px; vertical-align:top;">
                <a href="mailto:{email_esc}" style="display:inline-block; background-color:#172554; border:1px solid #1d4ed8; color:#93c5fd; padding:4px 10px; border-radius:6px; font-weight:700; text-decoration:none;">{email_esc}</a>
              </td>
            </tr>
            <tr>
              <td style="padding:12px 16px; font-size:13px; font-weight:600; color:#94a3b8; border-top:1px solid #1e293b; width:175px; vertical-align:top;">Developer Name</td>
              <td style="padding:12px 16px; font-size:14px; color:#f8fafc; font-weight:600; border-top:1px solid #1e293b;">{name_esc}</td>
            </tr>
            <tr>
              <td style="padding:12px 16px; font-size:13px; font-weight:600; color:#94a3b8; border-top:1px solid #1e293b; width:175px; vertical-align:top;">Source</td>
              <td style="padding:12px 16px; font-size:14px; color:#e2e8f0; border-top:1px solid #1e293b;">{source_esc}</td>
            </tr>
            <tr>
              <td style="padding:12px 16px; font-size:13px; font-weight:600; color:#94a3b8; border-top:1px solid #1e293b; width:175px; vertical-align:top;">Confirmation Status</td>
              <td style="padding:12px 16px; font-size:14px; color:{delivery_color}; font-weight:700; border-top:1px solid #1e293b;">{delivery_label}</td>
            </tr>
            <tr>
              <td style="padding:12px 16px; font-size:13px; font-weight:600; color:#94a3b8; border-top:1px solid #1e293b; width:175px; vertical-align:top;">Waitlist State</td>
              <td style="padding:12px 16px; font-size:13px; color:#cbd5e1; border-top:1px solid #1e293b;">Pending Early Access Review</td>
            </tr>
            <tr>
              <td style="padding:12px 16px; font-size:13px; font-weight:600; color:#94a3b8; border-top:1px solid #1e293b; width:175px; vertical-align:top;">Submitted At</td>
              <td style="padding:12px 16px; font-size:13px; color:#cbd5e1; border-top:1px solid #1e293b;">{time_esc}</td>
            </tr>
            <tr>
              <td style="padding:12px 16px; font-size:13px; font-weight:600; color:#94a3b8; border-top:1px solid #1e293b; width:175px; vertical-align:top;">Intended Use Case</td>
              <td style="padding:12px 16px; font-size:13px; color:#cbd5e1; border-top:1px solid #1e293b; line-height:1.5;">{use_case_esc}</td>
            </tr>
          </table>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; background-color:#0f172a; border-left:4px solid #38bdf8; border-radius:8px; margin:0 0 22px 0;">
            <tr>
              <td style="padding:14px 18px;">
                <p style="margin:0 0 6px 0; font-size:13px; font-weight:700; color:#38bdf8;">Recommended Admin Actions</p>
                <p style="margin:0; font-size:13px; line-height:1.6; color:#cbd5e1;">
                  1. Verify developer details and intended integration volume in the waitlist records.<br>
                  2. Reply directly to <strong style="color:#ffffff;">{email_esc}</strong> if inviting them to the private sandbox cohort (10,000 free requests).<br>
                  3. Confirm SMTP &amp; system readiness in Admin Dashboard &rarr; Email Status if needed.
                </p>
              </td>
            </tr>
          </table>

          <table role="presentation" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td style="border-radius:10px; background-color:#4f46e5;">
                <a href="mailto:{email_esc}?subject={html_lib.escape(settings.app_name + " Developer API Early Access")}" style="display:inline-block; padding:11px 20px; font-size:13px; font-weight:700; color:#ffffff; text-decoration:none;">Reply to Developer</a>
              </td>
              <td style="width:12px;"></td>
              <td style="border-radius:10px; background-color:#1e293b; border:1px solid #334155;">
                <a href="{html_lib.escape(admin_url)}" style="display:inline-block; padding:11px 20px; font-size:13px; font-weight:700; color:#e2e8f0; text-decoration:none;">Open Admin Console</a>
              </td>
            </tr>
          </table>
        """

        html = self._render_dark_card_shell(
            badge_text="Admin Alert • Developer Waitlist",
            badge_bg="#0c4a6e",
            badge_border="#0284c7",
            badge_color="#bae6fd",
            title="New Developer API Signup",
            body_html=body_html,
            footer_text=f"Sent automatically by {settings.app_name} Admin Notification Service • {resolved_time}",
        )
        text = (
            f"[{settings.app_name}] New Developer API Waitlist Signup\n\n"
            f"A developer registered for Developer API Early Access via {source_page}.\n\n"
            f"Registration Details:\n"
            f"- Developer Email: {clean_email}\n"
            f"- Developer Name: {resolved_name}\n"
            f"- Source: API Documentation Portal ({source_page})\n"
            f"- Confirmation Email Status: {delivery_label}\n"
            f"- Waitlist Status: pending_early_access\n"
            f"- Submitted At: {resolved_time}\n"
            f"- Intended Use Case: {resolved_use_case}\n\n"
            f"Recommended Next Steps:\n"
            f"1. Review the waitlist entry in MongoDB (developer_waitlist).\n"
            f"2. Reply to {clean_email} to onboard or provision sandbox credentials.\n"
            f"3. Admin Console: {admin_url}"
        )
        return await self.send_email(admin_email, subject, html, text)

    async def send_contact_confirmation_email(
        self,
        to_email: str,
        name: str,
        subject: str,
        ticket_id: Optional[str] = None,
        track_url: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send an acknowledgment email to the user who contacted support with their tracking token."""
        t_id_str = f"#{ticket_id}" if ticket_id else ""
        email_subject = f"[{settings.app_name}] Inquiry Received – Your Ticket Token is {t_id_str}".strip()
        effective_track_url = track_url or (
            f"{settings.frontend_url.rstrip('/')}/contact?ticket_id={ticket_id}"
            if ticket_id
            else f"{settings.frontend_url.rstrip('/')}/contact"
        )

        html = None
        if render_email_template:
            try:
                html = render_email_template(
                    "email/contact_confirmation.html",
                    {
                        "app_name": settings.app_name,
                        "name": name,
                        "subject": subject,
                        "ticket_id": ticket_id,
                        "to_email": to_email,
                        "track_url": effective_track_url,
                    },
                )
            except Exception as e:
                logger.warning(f"Jinja2 template render failed for contact confirmation email: {e}")

        if not html:
            ticket_badge_html = (
                f"""
                <div style="background: #0f172a; border-left: 4px solid #ef4444; border-radius: 8px; padding: 20px; margin: 20px 0;">
                    <div style="font-size: 11px; text-transform: uppercase; color: #94a3b8; font-weight: 700; letter-spacing: 0.05em; margin-bottom: 6px;">
                        Your Official Ticket Token
                    </div>
                    <div style="font-family: monospace; font-size: 26px; font-weight: 900; color: #f87171; letter-spacing: 1px; margin-bottom: 8px;">
                        #{ticket_id}
                    </div>
                    <p style="margin: 0; font-size: 13px; color: #cbd5e1; line-height: 1.5;">
                        This is your unique tracking token. Please retain it for your reference to verify and monitor the progress of your submitted query.
                    </p>
                </div>
            """
                if ticket_id
                else ""
            )

            html = f"""
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <style>
                    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; padding: 24px 12px; margin: 0; }}
                    .box {{ max-width: 580px; margin: 0 auto; background: #1e293b; border-radius: 14px; padding: 32px; border: 1px solid #334155; box-shadow: 0 10px 30px rgba(0,0,0,0.3); }}
                    h1 {{ font-size: 22px; color: #ffffff; margin-top: 0; margin-bottom: 12px; font-weight: 800; }}
                    p {{ font-size: 14px; color: #cbd5e1; line-height: 1.6; }}
                    .badge {{ display: inline-block; background: rgba(99, 102, 241, 0.15); color: #818cf8; padding: 6px 14px; border-radius: 9999px; font-size: 12px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; margin-bottom: 16px; border: 1px solid rgba(99, 102, 241, 0.3); }}
                    .btn {{ display: inline-block; background: #dc2626; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 700; margin: 20px 0; }}
                    .footer {{ font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; border-top: 1px solid #334155; padding-top: 20px; }}
                </style>
            </head>
            <body>
                <div class="box">
                    <div class="badge">Support &amp; Feedback Inquiry</div>
                    <h1>Thank You for Contacting {settings.app_name}</h1>
                    <p>Dear <strong>{name}</strong>,</p>
                    <p>Thank you for reaching out to us and sharing your valuable feedback. Your inquiry has been successfully received and registered in our support queue.</p>
                    {ticket_badge_html}
                    <div style="margin: 20px 0; padding: 16px; background: rgba(59, 130, 246, 0.08); border: 1px solid rgba(59, 130, 246, 0.25); border-radius: 8px;">
                        <p style="margin: 0 0 6px 0; font-size: 14px; font-weight: 700; color: #60a5fa;">✔ Verification by the Team</p>
                        <p style="margin: 0; font-size: 13px; color: #cbd5e1; line-height: 1.6;">Our dedicated engineering and support team is actively reviewing and verifying the details of your submitted inquiry. We aim to provide a comprehensive response within <strong>2 business days</strong>.</p>
                    </div>
                    <p>You can check and track the live status of your submitted query at any time using our online tracking portal:</p>
                    <div style="text-align: center;">
                        <a href="{effective_track_url}" class="btn">Track Query Status Now &rarr;</a>
                    </div>
                    <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #334155; font-size: 13px; color: #94a3b8; line-height: 1.6;">
                        <p style="margin: 0 0 6px 0;"><strong>Inquiry Subject:</strong> {subject}</p>
                        <p style="margin: 0 0 6px 0;"><strong>Registered Email:</strong> {to_email}</p>
                        <p style="margin: 0 0 16px 0;"><strong>Current Status:</strong> <span style="color: #60a5fa; font-weight: 700;">Received &amp; Under Verification</span></p>
                        <p style="margin: 0; font-size: 12px; color: #64748b;">If you have urgent updates, screenshots, or additional details to share, simply reply directly to this email with your Ticket Token <strong>#{ticket_id}</strong> quoted in the subject.</p>
                    </div>
                    <p style="margin-top: 24px; font-size: 14px; color: #cbd5e1;">Thank you once again for your feedback, patience, and support.</p>
                    <p style="margin: 4px 0 0 0; font-size: 14px; color: #f8fafc; font-weight: 600;">Warm regards,<br>The {settings.app_name} Support &amp; Engineering Team</p>
                    <div class="footer">Sent automatically by {settings.app_name} Support Desk</div>
                </div>
            </body>
            </html>
            """

        text = (
            f"Dear {name},\n\n"
            f"Thank you for contacting {settings.app_name} and sharing your valuable feedback.\n\n"
            f"Your inquiry has been successfully received and registered in our support queue.\n\n"
            f"THIS IS YOUR OFFICIAL TICKET TOKEN: #{ticket_id or 'N/A'}\n\n"
            f"WHAT HAPPENS NEXT?\n"
            f"Our dedicated support and engineering team is actively reviewing and verifying the details of your submitted query. "
            f"We aim to provide a comprehensive response within 2 business days.\n\n"
            f"CHECKING YOUR QUERY STATUS:\n"
            f"You can check and track the live verification status of your query at any time using your Ticket Token #{ticket_id} at:\n"
            f"{effective_track_url}\n\n"
            f"INQUIRY SUMMARY:\n"
            f"- Ticket Token: #{ticket_id}\n"
            f"- Subject: {subject}\n"
            f"- Registered Email: {to_email}\n"
            f"- Status: Received & Under Verification\n\n"
            f"If you have urgent details or additional information to share, simply reply to this email or quote your Ticket Token #{ticket_id}.\n\n"
            f"Thank you once again for your feedback and support.\n\n"
            f"Warm regards,\n"
            f"The {settings.app_name} Support & Engineering Team"
        )
        return await self.send_email(to_email, email_subject, html, text)

    async def send_admin_contact_alert(
        self, sender_name: str, sender_email: str, subject: str, message: str, ticket_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """Send structured notification to admin when someone submits a contact or legal inquiry."""
        admin_email = self._resolve_admin_recipient()
        t_id_str = f"[{ticket_id}] " if ticket_id else ""
        email_subject = f"{t_id_str}[{settings.app_name} Support Inquiry] {subject} - From: {sender_name}"
        ticket_esc = html_lib.escape(str(ticket_id or "N/A"))
        sender_name_esc = html_lib.escape(sender_name)
        sender_email_esc = html_lib.escape(sender_email.strip())
        subject_esc = html_lib.escape(subject)
        msg_esc = html_lib.escape(message)

        body_html = f"""
          <p style="margin:0 0 18px 0; font-size:14px; line-height:1.6; color:#cbd5e1;">
            A new support or policy inquiry has been submitted and logged under Ticket Token <strong style="color:#ffffff;">#{ticket_esc}</strong>.
          </p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; background-color:#0f172a; border:1px solid #1e293b; border-radius:12px; margin:0 0 18px 0;">
            <tr>
              <td style="padding:11px 16px; font-size:13px; color:#94a3b8; font-weight:600; width:145px;">Ticket ID</td>
              <td style="padding:11px 16px; font-size:14px; font-family:monospace; color:#38bdf8; font-weight:700;">#{ticket_esc}</td>
            </tr>
            <tr>
              <td style="padding:11px 16px; font-size:13px; color:#94a3b8; font-weight:600; border-top:1px solid #1e293b;">Sender Name</td>
              <td style="padding:11px 16px; font-size:14px; color:#f8fafc; font-weight:600; border-top:1px solid #1e293b;">{sender_name_esc}</td>
            </tr>
            <tr>
              <td style="padding:11px 16px; font-size:13px; color:#94a3b8; font-weight:600; border-top:1px solid #1e293b;">Sender Email</td>
              <td style="padding:11px 16px; font-size:14px; border-top:1px solid #1e293b;">
                <a href="mailto:{sender_email_esc}" style="display:inline-block; background-color:#172554; border:1px solid #1d4ed8; color:#93c5fd; padding:3px 9px; border-radius:6px; font-weight:700; text-decoration:none;">{sender_email_esc}</a>
              </td>
            </tr>
            <tr>
              <td style="padding:11px 16px; font-size:13px; color:#94a3b8; font-weight:600; border-top:1px solid #1e293b;">Subject</td>
              <td style="padding:11px 16px; font-size:14px; color:#e2e8f0; border-top:1px solid #1e293b;">{subject_esc}</td>
            </tr>
          </table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; background-color:#0f172a; border:1px solid #1e293b; border-radius:10px;">
            <tr>
              <td style="padding:12px 16px; border-bottom:1px solid #1e293b; font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:#94a3b8;">Message Content</td>
            </tr>
            <tr>
              <td style="padding:16px; font-size:14px; line-height:1.65; color:#e2e8f0; white-space:pre-wrap;">{msg_esc}</td>
            </tr>
          </table>
        """

        html = self._render_dark_card_shell(
            badge_text="Support Desk • Admin Alert",
            badge_bg="#0c4a6e",
            badge_border="#0284c7",
            badge_color="#bae6fd",
            title="New Support / Policy Inquiry",
            body_html=body_html,
            footer_text=f"Sent automatically by {settings.app_name} Support Notification Service",
        )
        text = f"New Support Inquiry:\nTicket ID: {ticket_id or 'N/A'}\nFrom: {sender_name} ({sender_email})\nSubject: {subject}\n\nMessage:\n{message}"
        return await self.send_email(admin_email, email_subject, html, text)

    async def send_ticket_reply_notification(
        self, to_email: str, name: str, ticket_id: str, subject: str, reply_text: str, status: str
    ) -> Dict[str, Any]:
        """Notify user that support team has replied to their ticket."""
        track_url = f"{settings.frontend_url.rstrip('/')}/contact?ticket_id={ticket_id}"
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
                .btn {{ display: inline-block; background: #dc2626; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 700; margin: 12px 0; }}
                .footer {{ font-size: 12px; color: #64748b; text-align: center; margin-top: 24px; }}
            </style>
        </head>
        <body>
            <div class="box">
                <h1>Official Update: Ticket #{ticket_id}</h1>
                <p>Hello <strong>{name}</strong>,</p>
                <p>Our support &amp; compliance team has provided an update on your ticket (<strong>{subject}</strong>). Current Status: <span style="font-weight: bold; color: #38bdf8; text-transform: uppercase;">{status}</span>.</p>
                <div class="reply-box">{reply_text}</div>
                <div style="text-align: center;">
                    <a href="{track_url}" class="btn">View Ticket #{ticket_id}</a>
                </div>
                <p>You can review this anytime at our Support Center using Ticket ID: <strong>{ticket_id}</strong>.</p>
                <div class="footer">
                    Sent by {settings.app_name} Customer Care
                </div>
            </div>
        </body>
        </html>
        """
        text = f"Hello {name},\n\nUpdate on Ticket #{ticket_id} [{status}]:\n\n{reply_text}\n\nTrack your ticket: {track_url}\n\nBest regards,\n{settings.app_name} Support"
        return await self.send_email(to_email, email_subject, html, text)

    async def send_student_verification_result_email(
        self,
        *,
        to_email: str,
        student_name: str,
        college_name: str,
        status: str,
        reason: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Notify the student applicant via email when their Student ID verification is approved or rejected."""
        is_approved = status == "approved"
        sub_url = f"{settings.frontend_url.rstrip('/')}/dashboard/subscription?openStudent=true"
        name_esc = html_lib.escape(student_name or "Student")
        college_esc = html_lib.escape(college_name or "your institution")
        resolved_reason = reason or "Unclear ID document or unverified credentials."
        reason_esc = html_lib.escape(resolved_reason)
        cta_url_esc = html_lib.escape(sub_url, quote=True)

        if is_approved:
            subject = f"[{settings.app_name}] Student ID Approved — ₹99/mo Plan Unlocked"
            badge_text = "Student Program • Approved"
            badge_bg, badge_border, badge_color = "#064e3b", "#10b981", "#6ee7b7"
            title = "Your Student ID Has Been Approved"
            decision_html = (
                f'<p style="margin:0 0 16px 0; font-size:14px; line-height:1.65; color:#cbd5e1;">'
                f'Great news, <strong style="color:#ffffff;">{name_esc}</strong>! Your Student ID from '
                f'<strong style="color:#ffffff;">{college_esc}</strong> has been verified. '
                f'You can now activate the <strong style="color:#fbbf24;">&#8377;99/month Student Plan</strong>.'
                f"</p>"
            )
            cta_label = "Claim Student Plan"
            text = (
                f"Hello {student_name},\n\n"
                f"Your Student ID verification for {college_name} has been APPROVED.\n"
                f"Activate your ₹99/month Student Plan here: {sub_url}\n\n"
                f"Best regards,\n{settings.app_name} Team"
            )
        else:
            subject = f"[{settings.app_name}] Student ID Verification Rejected"
            badge_text = "Student Program • Action Needed"
            badge_bg, badge_border, badge_color = "#7f1d1d", "#ef4444", "#fecaca"
            title = "Student ID Verification Rejected"
            decision_html = (
                f'<p style="margin:0 0 14px 0; font-size:14px; line-height:1.65; color:#cbd5e1;">'
                f'Hello <strong style="color:#ffffff;">{name_esc}</strong>, your Student ID submission for '
                f'<strong style="color:#ffffff;">{college_esc}</strong> was not approved.'
                f"</p>"
                f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
                f'style="width:100%; background-color:#0f172a; border:1px solid #ef4444; border-radius:10px; margin:0 0 18px 0;">'
                f'<tr><td style="padding:14px 16px; font-size:13px; line-height:1.6; color:#fecaca;">'
                f'<strong style="color:#ffffff;">Rejection Message:</strong> {reason_esc}'
                f"</td></tr></table>"
                f'<p style="margin:0 0 16px 0; font-size:13px; line-height:1.6; color:#94a3b8;">'
                f"Please upload a clearer front photo or PDF of your valid Student ID card to apply again."
                f"</p>"
            )
            cta_label = "Upload Clearer Student ID"
            text = (
                f"Hello {student_name},\n\n"
                f"Your Student ID verification for {college_name} was REJECTED.\n"
                f"Message: {resolved_reason}\n\n"
                f"Re-upload a clearer Student ID here: {sub_url}\n\n"
                f"Best regards,\n{settings.app_name} Team"
            )

        body_html = (
            decision_html
            + f'<div style="text-align:center; padding-top:6px;">'
            + f'<a href="{cta_url_esc}" style="display:inline-block; background-color:#dc2626; color:#ffffff; '
            + f'padding:12px 24px; border-radius:10px; font-size:14px; font-weight:700; text-decoration:none;">'
            + f"{cta_label}</a></div>"
        )
        html = self._render_dark_card_shell(
            badge_text=badge_text,
            badge_bg=badge_bg,
            badge_border=badge_border,
            badge_color=badge_color,
            title=title,
            body_html=body_html,
            footer_text=f"Sent automatically by {settings.app_name} Student Verification Team",
        )
        return await self.send_email(to_email, subject, html, text)


email_service = EmailService()
