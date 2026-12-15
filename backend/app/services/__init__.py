"""ConvertXAI — Business & Domain Services Package."""

from importlib import import_module
from typing import Any

_EXPORTS = {
    "PdfService": ("app.services.dependencies", "PdfService"),
    "get_ai_experiment_manager": ("app.services.dependencies", "get_ai_experiment_manager"),
    "get_ai_manager": ("app.services.dependencies", "get_ai_manager"),
    "get_ai_provider": ("app.services.dependencies", "get_ai_provider"),
    "get_audio_service": ("app.services.dependencies", "get_audio_service"),
    "get_email_service": ("app.services.dependencies", "get_email_service"),
    "get_event_bus": ("app.services.dependencies", "get_event_bus"),
    "get_image_service": ("app.services.dependencies", "get_image_service"),
    "get_pdf_service": ("app.services.dependencies", "get_pdf_service"),
    "get_pii_redaction_service": ("app.services.dependencies", "get_pii_redaction_service"),
    "get_social_service": ("app.services.dependencies", "get_social_service"),
    "get_storage_service": ("app.services.dependencies", "get_storage_service"),
    "get_stt_service": ("app.services.dependencies", "get_stt_service"),
    "get_student_verification_service": ("app.services.dependencies", "get_student_verification_service"),
    "get_tool_registry": ("app.services.dependencies", "get_tool_registry"),
    "get_video_service": ("app.services.dependencies", "get_video_service"),
    "job_progress_manager": ("app.services.websocket_manager", "job_progress_manager"),
    "publish_job_progress": ("app.services.websocket_manager", "publish_job_progress"),
    "register_default_event_subscribers": ("app.services.event_subscribers", "register_default_event_subscribers"),
    "tool_registry": ("app.services.tool_registry", "tool_registry"),
}


def __getattr__(name: str) -> Any:
    if name in _EXPORTS:
        mod_path, attr = _EXPORTS[name]
        return getattr(import_module(mod_path), attr)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = sorted(_EXPORTS.keys())
