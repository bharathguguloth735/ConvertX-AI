"""
ConvertXAI — Application Configuration
Centralized settings management using Pydantic Settings.
"""

import secrets
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Optional

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_ENV_PLACEHOLDER_PREFIXES = (
    "change_me",
    "change-this",
    "replace_with",
    "your-",
    "your_",
    "staging-admin-secret",
)
_ENV_PLACEHOLDER_SUBSTRINGS = ("change-in-prod", "replace_me", "change-me")


def is_placeholder_value(value: Optional[str]) -> bool:
    """Return True when an environment setting is empty or still uses a template placeholder."""
    lowered = (value or "").strip().lower()
    return (
        not lowered
        or lowered.startswith(_ENV_PLACEHOLDER_PREFIXES)
        or any(marker in lowered for marker in _ENV_PLACEHOLDER_SUBSTRINGS)
    )


def _read_env_file_map(path: Path) -> Dict[str, str]:
    """Parse key=value pairs from a dotenv file using stdlib only."""
    parsed: Dict[str, str] = {}
    if not path.is_file():
        return parsed
    try:
        for raw_line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip()
            if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
                val = val[1:-1]
            if key:
                parsed[key.upper()] = val
    except Exception:
        pass
    return parsed


def load_non_placeholder_env_overrides() -> Dict[str, str]:
    """Merge ../.env and .env so template placeholders in one file never hide real credentials in the other."""
    backend_dir = Path(__file__).resolve().parent.parent
    merged: Dict[str, str] = {}
    for candidate in (backend_dir.parent / ".env", backend_dir / ".env"):
        for k, v in _read_env_file_map(candidate).items():
            if not is_placeholder_value(v):
                merged[k] = v
    return merged


_BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(_BACKEND_DIR.parent / ".env"), str(_BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_env: str = "development"
    testing: bool = False
    app_secret_key: str = "dev-secret-key-change-in-prod"
    previous_secret_keys: str = ""  # Comma-separated previous keys for zero-downtime secret rotation
    app_name: str = "ConvertXAI"
    app_version: str = "1.0.0"
    frontend_url: str = "http://localhost:5175"

    # Database (Relational - SQLite / PostgreSQL)
    database_url: str = "sqlite+aiosqlite:///./convertxai.db"
    sync_database_url: str = "sqlite:///./convertxai.db"

    # Database (NoSQL / Document Store: Cloudflare D1 + KV or MongoDB Atlas)
    nosql_provider: str = "cloudflare"  # "cloudflare", "mongodb", or "auto"
    mongodb_url: str = ""
    mongodb_db_name: str = "convertxai"
    mongo_file_ttl_seconds: int = 7200  # 2 hours automatic MongoDB tool-file expiry
    mongo_max_file_bytes: int = 16 * 1024 * 1024  # 16 MB max per file in MongoDB GridFS (larger stay local-only)
    mongo_max_total_bytes: int = 350 * 1024 * 1024  # 350 MB soft GridFS quota on M0 512 MB cluster
    mongo_op_timeout_seconds: float = 6.0  # Strict timeout so MongoDB never stalls conversions
    mongo_cleanup_interval_seconds: int = 300  # Run expired GridFS + local cleanup every 5 minutes

    # Cloudflare Edge Database (D1 SQL + Workers KV Document Cache)
    cloudflare_account_id: str = ""
    cloudflare_api_token: str = ""
    cloudflare_d1_database_id: str = ""
    cloudflare_kv_namespace_id: str = ""

    # Redis
    redis_url: str = "redis://localhost:6379/0"
    celery_broker_url: str = "redis://localhost:6379/1"
    celery_result_backend: str = "redis://localhost:6379/2"

    # JWT
    jwt_secret: str = "jwt-secret-change-in-prod"
    jwt_algorithm: str = "HS256"
    jwt_private_key: Optional[str] = None
    jwt_public_key: Optional[str] = None
    jwt_access_token_expire_minutes: int = 30
    jwt_refresh_token_expire_days: int = 30
    email_verification_token_expire_hours: int = 24

    # Storage
    storage_provider: str = "local"
    storage_local_path: str = "./uploads"
    storage_bucket: str = "convertxai-files"
    storage_cdn_url: str = ""
    min_disk_free_bytes: int = 524288000  # 500 MB safety headroom

    # Database Connection Pool (PostgreSQL only, ignored for SQLite)
    db_pool_size: int = 10
    db_max_overflow: int = 20

    # AWS S3
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""
    aws_region: str = "ap-south-1"
    aws_s3_bucket: str = ""

    # AI Provider
    ai_provider: str = "mock"
    ai_api_key: str = ""
    groq_api_key: str = ""
    cohere_api_key: str = ""
    ai_model: str = "qwen/qwen3.8-27b"
    ai_base_url: str = ""

    # Speech-to-Text
    stt_provider: str = "whisper"
    whisper_model: str = "base"

    # File Size Limits (bytes)
    max_pdf_size: int = 52428800  # 50 MB
    max_image_size: int = 20971520  # 20 MB
    max_audio_size: int = 104857600  # 100 MB
    max_video_size: int = 524288000  # 500 MB
    max_doc_size: int = 20971520  # 20 MB

    # CORS
    cors_origins: str = "http://localhost:5175,http://localhost:3000"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",")]

    # Razorpay
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""

    # Stripe (Global Multi-Currency Billing)
    stripe_secret_key: str = ""
    stripe_publishable_key: str = ""
    stripe_webhook_secret: str = ""

    # Email
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    email_from: str = "noreply@ConvertXAI.com"

    # Admin
    first_admin_email: str = "admin@ConvertXAI.com"
    first_admin_password: str = Field(
        default_factory=lambda: secrets.token_urlsafe(16),
        description="Bootstrap password for first admin user. If not supplied in environment, a secure random token is generated.",
    )

    # Rate Limiting & Abuse Protection
    rate_limit_per_minute: int = 60
    abuse_detection_enabled: bool = True
    abuse_threshold_4xx_per_minute: int = 30
    abuse_ban_duration_seconds: int = 900

    # Geo-blocking Protection
    geo_blocking_enabled: bool = False
    blocked_countries: List[str] = Field(default_factory=list)
    allowed_countries: List[str] = Field(default_factory=list)

    # JWT Multi-worker Blacklist Sync
    jwt_blacklist_require_redis: bool = False

    # API Audit Trail Logging
    audit_log_payloads: bool = True
    audit_log_max_payload_bytes: int = 8192

    # Antivirus Scanning (ClamAV + In-Memory Signature Engine)
    clamav_enabled: bool = True
    clamav_host: str = "localhost"
    clamav_port: int = 3310
    clamav_timeout: float = 5.0

    # OAuth2 (Google)
    google_client_id: str = ""
    google_client_secret: str = ""

    # OAuth2 (Facebook)
    facebook_client_id: str = ""
    facebook_client_secret: str = ""

    # CAPTCHA — Cloudflare Turnstile (Security Essential #19)
    turnstile_site_key: str = ""  # Public site key (for frontend widget)
    turnstile_secret_key: str = ""  # Server-side secret (for token verification)
    turnstile_enabled: bool = True  # Set to false to disable CAPTCHA in dev

    # HTTPS Enforcement (Security Essential #9)
    enforce_https: bool = False  # Set to true in production behind TLS termination

    # Observability, APM & Logging
    sentry_dsn: str = ""
    sentry_traces_sample_rate: float = 0.1
    sentry_profiles_sample_rate: float = 0.1
    enable_metrics: bool = True
    log_level: str = "INFO"
    log_format: str = "auto"  # "auto", "json", "console"

    # OpenTelemetry Distributed Tracing
    otel_enabled: bool = True
    otel_service_name: str = "convertxai-backend"
    otel_exporter_otlp_endpoint: str = "http://localhost:4318"
    otel_sample_rate: float = 1.0

    @model_validator(mode="after")
    def validate_secrets(self) -> "Settings":
        """Fail fast in staging/production if default, placeholder, or weak secrets remain."""
        _insecure_keys = {"dev-secret-key-change-in-prod", "jwt-secret-change-in-prod", ""}
        _insecure_passwords = {
            "admin@123456",
            "admin",
            "password",
            "changeme",
            "admin123",
            "12345678",
            "123456789",
            "",
        }

        # Prevent template placeholders in backend/.env from clobbering real keys in ../.env
        env_overrides = load_non_placeholder_env_overrides()
        for field_name in (
            "smtp_host",
            "smtp_user",
            "smtp_password",
            "email_from",
            "ai_api_key",
            "groq_api_key",
            "ai_base_url",
            "mongodb_url",
            "google_client_id",
            "google_client_secret",
            "facebook_client_id",
            "facebook_client_secret",
            "razorpay_key_id",
            "razorpay_key_secret",
            "razorpay_webhook_secret",
        ):
            env_key = field_name.upper()
            current_val = getattr(self, field_name, "")
            if is_placeholder_value(current_val) and env_key in env_overrides:
                setattr(self, field_name, env_overrides[env_key])

        # Sync AI_API_KEY, GROQ_API_KEY, and Groq base URL cleanly
        if (
            is_placeholder_value(self.groq_api_key)
            and ((self.ai_api_key or "").startswith("gsk_") or "groq" in (self.ai_base_url or "").lower())
            and not is_placeholder_value(self.ai_api_key)
        ):
            self.groq_api_key = self.ai_api_key
        elif is_placeholder_value(self.ai_api_key) and not is_placeholder_value(self.groq_api_key):
            self.ai_api_key = self.groq_api_key
        if (self.ai_api_key or "").startswith("gsk_") and not (self.ai_base_url or "").strip():
            self.ai_base_url = "https://api.groq.com/openai/v1"

        def _is_placeholder(value: str) -> bool:
            return is_placeholder_value(value)

        def _is_weak_secret(value: str) -> bool:
            stripped = value.strip()
            return stripped in _insecure_keys or _is_placeholder(stripped) or len(stripped) < 32

        # Normalize PostgreSQL URLs injected by PaaS providers (e.g. Railway's postgres:// / postgresql://)
        db_url = (self.database_url or "").strip()
        if db_url.startswith("postgres://"):
            db_url = "postgresql+asyncpg://" + db_url[len("postgres://") :]
        elif db_url.startswith("postgresql://"):
            db_url = "postgresql+asyncpg://" + db_url[len("postgresql://") :]
        if db_url != self.database_url:
            self.database_url = db_url
        if (
            self.database_url.startswith("postgresql+asyncpg://")
            and self.sync_database_url == "sqlite:///./convertxai.db"
        ):
            self.sync_database_url = self.database_url.replace("postgresql+asyncpg://", "postgresql://", 1)

        if self.app_env in ("production", "staging"):
            if _is_weak_secret(self.app_secret_key):
                raise ValueError(
                    f"SECURITY ERROR: 'APP_SECRET_KEY' must be a strong random value (min 32 chars) in {self.app_env}. "
                    'Generate: python -c "import secrets; print(secrets.token_hex(32))"'
                )
            if _is_weak_secret(self.jwt_secret):
                raise ValueError(
                    f"SECURITY ERROR: 'JWT_SECRET' must be a strong random value (min 32 chars) in {self.app_env}."
                )
            admin_pw = self.first_admin_password.strip()
            if admin_pw.lower() in _insecure_passwords or _is_placeholder(admin_pw) or len(admin_pw) < 12:
                raise ValueError(
                    f"SECURITY ERROR: 'FIRST_ADMIN_PASSWORD' must be at least 12 characters and not use a common/placeholder password in {self.app_env}."
                )
            if _is_placeholder(self.ai_api_key):
                raise ValueError(
                    "SECURITY ERROR: 'AI_API_KEY' must be configured with a non-placeholder key in production."
                )
            if _is_placeholder(self.mongodb_url):
                raise ValueError(
                    "SECURITY ERROR: 'MONGODB_URL' must be configured with a non-placeholder URI in production."
                )
            # CORS wildcard + credentials is a known security misconfiguration
            origins = [o.strip() for o in self.cors_origins.split(",")]
            if "*" in origins:
                raise ValueError(
                    "SECURITY ERROR: 'CORS_ORIGINS' must not contain '*' in production "
                    "when allow_credentials=True. Set explicit origins instead."
                )
        return self

    @property
    def is_development(self) -> bool:
        return self.app_env == "development"

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def previous_secret_keys_list(self) -> List[str]:
        if not self.previous_secret_keys:
            return []
        return [k.strip() for k in self.previous_secret_keys.split(",") if k.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()


def is_celery_broker_active() -> bool:
    """Check if the Celery/Redis broker is actively reachable without blocking."""
    import socket
    from urllib.parse import urlparse

    broker = getattr(settings, "celery_broker_url", "")
    if not broker or broker.startswith("memory://"):
        return False
    try:
        parsed = urlparse(broker)
        host = parsed.hostname or "127.0.0.1"
        port = parsed.port or 6379
        s = socket.create_connection((host, port), timeout=0.3)
        s.close()
        return True
    except Exception:
        return False
