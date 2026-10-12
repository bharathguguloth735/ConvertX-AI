"""
DocuFlow AI — Application Configuration
Centralized settings management using Pydantic Settings.
"""
from functools import lru_cache
from typing import List, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field, model_validator


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_env: str = "development"
    testing: bool = False
    app_secret_key: str = "dev-secret-key-change-in-prod"
    app_name: str = "DocuFlow AI"
    app_version: str = "1.0.0"
    frontend_url: str = "http://localhost:5175"

    # Database (Relational - SQLite / PostgreSQL)
    database_url: str = "sqlite+aiosqlite:///./docuflow.db"
    sync_database_url: str = "sqlite:///./docuflow.db"

    # Database (NoSQL / Document Store: Cloudflare D1 + KV or MongoDB Atlas)
    nosql_provider: str = "cloudflare"  # "cloudflare", "mongodb", or "auto"
    mongodb_url: str = ""
    mongodb_db_name: str = "docuflow"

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
    jwt_access_token_expire_minutes: int = 30
    jwt_refresh_token_expire_days: int = 30
    email_verification_token_expire_hours: int = 24

    # Storage
    storage_provider: str = "local"
    storage_local_path: str = "./uploads"
    storage_bucket: str = "docuflow-files"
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
    max_pdf_size: int = 52428800       # 50 MB
    max_image_size: int = 20971520     # 20 MB
    max_audio_size: int = 104857600    # 100 MB
    max_video_size: int = 524288000    # 500 MB
    max_doc_size: int = 20971520       # 20 MB

    # CORS
    cors_origins: str = "http://localhost:5175,http://localhost:3000"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",")]

    # Razorpay
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""

    # Email
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    email_from: str = "noreply@docuflowai.com"

    # Admin
    first_admin_email: str = "admin@docuflowai.com"
    first_admin_password: str = "Admin@123456"

    # Rate Limiting
    rate_limit_per_minute: int = 60

    # OAuth2 (Google)
    google_client_id: str = ""
    google_client_secret: str = ""
    
    # OAuth2 (Facebook)
    facebook_client_id: str = ""
    facebook_client_secret: str = ""

    # Observability & APM
    sentry_dsn: str = ""
    sentry_traces_sample_rate: float = 0.1
    sentry_profiles_sample_rate: float = 0.1
    enable_metrics: bool = True

    @model_validator(mode="after")
    def validate_secrets(self) -> "Settings":
        """Fail fast in production if default dev secrets are still in use."""
        _insecure_keys = {"dev-secret-key-change-in-prod", "jwt-secret-change-in-prod", ""}
        _insecure_passwords = {"Admin@123456", "admin", "password", "changeme", "admin123", "12345678", "123456789", ""}
        if self.app_env == "production":
            if self.app_secret_key in _insecure_keys:
                raise ValueError(
                    "SECURITY ERROR: 'APP_SECRET_KEY' must be a strong random value in production. "
                    "Generate: python -c \"import secrets; print(secrets.token_hex(32))\""
                )
            if self.jwt_secret in _insecure_keys:
                raise ValueError(
                    "SECURITY ERROR: 'JWT_SECRET' must be a strong random value in production."
                )
            if self.first_admin_password in _insecure_passwords:
                raise ValueError(
                    "SECURITY ERROR: 'FIRST_ADMIN_PASSWORD' must not use a common/default password in production."
                )
            if not self.ai_api_key:
                raise ValueError(
                    "SECURITY ERROR: 'AI_API_KEY' must be configured in production."
                )
            if not self.mongodb_url:
                raise ValueError(
                    "SECURITY ERROR: 'MONGODB_URL' must be configured in production."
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


@lru_cache()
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

