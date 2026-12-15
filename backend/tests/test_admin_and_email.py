import pytest
from app.config import settings
from app.database import AsyncSessionLocal, create_tables, seed_initial_data
from app.models.core import User, UserRole
from app.security.auth import verify_password
from app.services.email import email_service
from sqlalchemy import select


@pytest.mark.asyncio
async def test_admin_seeding_and_verification():
    """Verify that first admin user is seeded and can verify password."""
    await create_tables()
    await seed_initial_data()

    async with AsyncSessionLocal() as session:
        result = await session.execute(select(User).where(User.email == settings.first_admin_email.lower()))
        admin = result.scalar_one_or_none()
        assert admin is not None
        assert admin.role == UserRole.ADMIN.value
        assert verify_password(settings.first_admin_password, admin.hashed_password) is True


@pytest.mark.asyncio
async def test_email_service_unconfigured():
    """Verify email service returns informative response when unconfigured."""
    status = await email_service.verify_smtp_connection()
    assert isinstance(status, dict)
    assert "configured" in status


@pytest.mark.asyncio
async def test_email_service_gmail_auth_error_diagnostics(monkeypatch):
    """Verify Gmail non-App-Password auth errors return actionable App Password guidance to admin checks."""
    import smtplib

    monkeypatch.setattr(settings, "smtp_host", "smtp.gmail.com")
    monkeypatch.setattr(settings, "smtp_port", 587)
    monkeypatch.setattr(settings, "smtp_user", "demo@gmail.com")
    monkeypatch.setattr(settings, "smtp_password", "RegularPassword123#")

    def _fail_auth():
        raise smtplib.SMTPAuthenticationError(535, b"5.7.8 Username and Password not accepted")

    monkeypatch.setattr(email_service, "_get_smtp_connection", _fail_auth)
    res = await email_service.verify_smtp_connection()
    assert res["configured"] is True
    assert res["connected"] is False
    assert "16-character google app password" in res["message"].lower()


@pytest.mark.asyncio
async def test_developer_waitlist_emails_use_inline_table_layout_and_escaping(monkeypatch):
    """Verify developer waitlist & admin alert emails use inline table layout, high-contrast links, and HTML escaping."""
    captured = []

    async def _capture_send(to_email: str, subject: str, html_content: str, text_content: str = None):
        captured.append({"to": to_email, "subject": subject, "html": html_content, "text": text_content or ""})
        return {"success": True}

    monkeypatch.setattr(email_service, "send_email", _capture_send)

    await email_service.send_developer_early_access_email(
        "dev@acme.com",
        developer_name="<script>alert(1)</script>",
        use_case="Automate PDF & OCR batch workflows",
    )
    await email_service.send_admin_developer_waitlist_alert(
        "dev@acme.com",
        developer_name="<script>alert(1)</script>",
        use_case="Automate PDF & OCR batch workflows",
        dev_email_sent=False,
        submitted_at="2026-11-29T03:50:00+00:00",
    )

    assert len(captured) == 2
    dev_mail, admin_mail = captured

    assert "display: flex" not in dev_mail["html"]
    assert 'role="presentation"' in dev_mail["html"]
    assert "<script>" not in dev_mail["html"]
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in dev_mail["html"]
    assert "Dedicated Sandbox API Key" in dev_mail["html"]

    assert 'role="presentation"' in admin_mail["html"]
    assert "background: #0284c7" not in admin_mail["html"]  # No unreadable blue link on solid blue tag
    assert "color:#93c5fd" in admin_mail["html"]
    assert "Recommended Admin Actions" in admin_mail["html"]
    assert "manual follow-up recommended" in admin_mail["html"].lower()
    assert "Automate PDF &amp; OCR batch workflows" in admin_mail["html"]
