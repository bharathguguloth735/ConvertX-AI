"""
ConvertXAI — Centralized FastAPI Service Dependency Injection (DI) Providers
Replaces direct module-level service coupling in API routers with FastAPI Depends(),
enabling clean unit testing via `app.dependency_overrides[get_*]`.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from app.core.event_bus import EventBus
    from app.services.ai.ab_testing import AIExperimentManager
    from app.services.ai.ai_provider import AIProvider
    from app.services.ai.provider_manager import AIProviderManager
    from app.services.ai.stt_service import SpeechToTextService
    from app.services.audio.audio_service import AudioService
    from app.services.email.email_service import EmailService
    from app.services.image.image_service import ImageService
    from app.services.pdf.pdf_service import PDFService
    from app.services.pdf.pdf_service import PDFService as PdfService
    from app.services.pdf.pii_redaction_service import PIIRedactionService
    from app.services.social.social_service import SocialMediaService
    from app.services.storage.storage_service import StorageProvider
    from app.services.student.student_verification_service import StudentVerificationService
    from app.services.video.video_service import VideoService


def __getattr__(name: str) -> Any:
    """Provide lazy attribute resolution for canonical service aliases (e.g., PdfService)."""
    if name == "PdfService":
        from app.services.pdf.pdf_service import PDFService

        return PDFService
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


async def get_pdf_service() -> "PDFService":
    """Provide the PDF processing service instance."""
    from app.services.pdf.pdf_service import PDFService

    return PDFService()


async def get_pii_redaction_service() -> "PIIRedactionService":
    """Provide the PII redaction engine instance."""
    from app.services.pdf.pii_redaction_service import PIIRedactionService

    return PIIRedactionService()


async def get_storage_service() -> "StorageProvider":
    """Provide the configured storage backend (Local or S3)."""
    from app.services.storage.storage_service import storage

    return storage


async def get_ai_provider() -> "AIProvider":
    """Provide the active cascading AI provider."""
    from app.services.ai.ai_provider import ai_provider

    return ai_provider


async def get_ai_manager() -> "AIProviderManager":
    """Provide the AI circuit-breaker & fallback manager."""
    from app.services.ai.provider_manager import ai_manager

    return ai_manager


async def get_ai_experiment_manager() -> "AIExperimentManager":
    """Provide the AI A/B experiment routing manager."""
    from app.services.ai.ab_testing import ai_experiment_manager

    return ai_experiment_manager


async def get_stt_service() -> "SpeechToTextService":
    """Provide the speech-to-text transcription service."""
    from app.services.ai.stt_service import stt_service

    return stt_service


async def get_image_service() -> "ImageService":
    """Provide the image manipulation service."""
    from app.services.image.image_service import ImageService

    return ImageService()


async def get_audio_service() -> "AudioService":
    """Provide the audio processing service."""
    from app.services.audio.audio_service import AudioService

    return AudioService()


async def get_video_service() -> "VideoService":
    """Provide the video processing service."""
    from app.services.video.video_service import VideoService

    return VideoService()


async def get_email_service() -> "EmailService":
    """Provide the transactional email dispatch service."""
    from app.services.email.email_service import email_service

    return email_service


async def get_social_service() -> "SocialMediaService":
    """Provide the social media analyzer and downloader service."""
    from app.services.social.social_service import social_service

    return social_service


async def get_student_verification_service() -> "StudentVerificationService":
    """Provide the student ID verification service."""
    from app.services.student.student_verification_service import StudentVerificationService

    return StudentVerificationService()


async def get_tool_registry() -> Any:
    """Provide the global ConvertXAI tool catalog registry."""
    from app.services.tool_registry import tool_registry

    return tool_registry


async def get_event_bus() -> "EventBus":
    """Provide the CloudEvents Pub/Sub event bus."""
    from app.core.event_bus import event_bus

    return event_bus


__all__ = [
    "PdfService",
    "get_ai_experiment_manager",
    "get_ai_manager",
    "get_ai_provider",
    "get_audio_service",
    "get_email_service",
    "get_event_bus",
    "get_image_service",
    "get_pdf_service",
    "get_pii_redaction_service",
    "get_social_service",
    "get_storage_service",
    "get_stt_service",
    "get_student_verification_service",
    "get_tool_registry",
    "get_video_service",
]
