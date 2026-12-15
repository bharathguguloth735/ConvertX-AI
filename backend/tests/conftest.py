"""
ConvertXAI — Global Test Configuration & Advanced Test Fixtures
Configures in-memory Celery, SQLite test databases, and fast mock environments.
"""

import io
import os
import uuid

import fitz
import pytest
from app.config import settings
from app.main import app
from app.models.core import SubscriptionPlan, User, UserRole
from app.security.auth import create_access_token, hash_password
from app.workers.celery_app import celery_app
from app.workers.pdf_tasks import _get_sync_db
from httpx import ASGITransport, AsyncClient

# Force testing flags
settings.testing = True
os.environ["convertxai_TESTING"] = "true"

# Configure Celery for in-memory synchronous execution in tests
celery_app.conf.update(
    task_always_eager=True,
    task_eager_propagates=False,
    broker_url="memory://",
    result_backend="cache+memory://",
)


@pytest.fixture(autouse=True)
def setup_test_environment():
    """Ensure every test runs with eager tasks and mock environment."""
    celery_app.conf.task_always_eager = True
    celery_app.conf.task_eager_propagates = False
    yield


_INITIALIZED_TEST_DBS: set[str] = set()


def _ensure_test_schema(db) -> None:
    from app.database import Base, ensure_sqlite_schema_guard
    from sqlalchemy import text

    try:
        bind_key = str(db.get_bind().url)
        if bind_key in _INITIALIZED_TEST_DBS:
            return
        conn = db.connection()
        Base.metadata.create_all(bind=conn)
        ensure_sqlite_schema_guard(conn)
        db.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ix_payment_transactions_idempotency_key ON payment_transactions (idempotency_key)"
            )
        )
        db.commit()
        _INITIALIZED_TEST_DBS.add(bind_key)
    except Exception:
        pass


@pytest.fixture
def sync_db():
    """Provide a sync database session with auto-cleanup."""
    db = _get_sync_db()
    _ensure_test_schema(db)
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def mock_user(sync_db):
    """Create or retrieve a standard active user for tests."""
    uid = uuid.uuid4().hex[:10]
    user = User(
        id=f"usr_{uid}",
        email=f"usr_{uid}@example.com",
        username=f"user_{uid}",
        hashed_password=hash_password("StrongPassword123!"),
        full_name="Standard Test User",
        role=UserRole.USER.value,
        plan=SubscriptionPlan.PRO.value,
        is_active=True,
        is_email_verified=True,
    )
    sync_db.add(user)
    sync_db.commit()
    sync_db.refresh(user)
    yield user


@pytest.fixture
def mock_admin(sync_db):
    """Create or retrieve an admin user for tests."""
    uid = uuid.uuid4().hex[:10]
    admin = User(
        id=f"adm_{uid}",
        email=f"adm_{uid}@example.com",
        username=f"admin_{uid}",
        hashed_password=hash_password("AdminSecurePassword123!"),
        full_name="Enterprise Admin",
        role=UserRole.ADMIN.value,
        plan=SubscriptionPlan.ENTERPRISE.value,
        is_active=True,
        is_email_verified=True,
    )
    sync_db.add(admin)
    sync_db.commit()
    sync_db.refresh(admin)
    yield admin


@pytest.fixture
def user_token(mock_user):
    """Generate valid JWT access token for standard test user."""
    return create_access_token({"sub": mock_user.id, "email": mock_user.email, "role": mock_user.role})


@pytest.fixture
def admin_token(mock_admin):
    """Generate valid JWT access token for admin test user."""
    return create_access_token({"sub": mock_admin.id, "email": mock_admin.email, "role": mock_admin.role})


@pytest.fixture
def auth_headers(user_token):
    """Standard user Authorization header."""
    return {"Authorization": f"Bearer {user_token}"}


@pytest.fixture
def admin_auth_headers(admin_token):
    """Admin Authorization header."""
    return {"Authorization": f"Bearer {admin_token}"}


@pytest.fixture
async def async_client():
    """AsyncClient connected to the FastAPI ASGI application."""
    db = _get_sync_db()
    try:
        _ensure_test_schema(db)
    finally:
        db.close()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


@pytest.fixture
def sample_pdf_bytes():
    """Create a minimal valid 1-page PDF document in memory."""
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text(fitz.Point(50, 72), "ConvertX AI Advanced Test Document", fontsize=14)
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    return buf.getvalue()


@pytest.fixture
def sample_png_bytes():
    """Create a minimal valid 1x1 PNG image in memory."""
    return b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
