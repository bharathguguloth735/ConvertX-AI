"""ConvertXAI — Shared Platform Utilities Package."""

from importlib import import_module
from typing import Any

_EXPORTS = {
    "ObservabilityMiddleware": ("app.utils.observability", "ObservabilityMiddleware"),
    "cached": ("app.utils.cache", "cached"),
    "detect_file_type": ("app.utils.file_validator", "detect_file_type"),
    "dispatch_background_job": ("app.utils.task_dispatcher", "dispatch_background_job"),
    "log_event": ("app.utils.observability", "log_event"),
    "render_email_template": ("app.utils.template_renderer", "render_email_template"),
    "validate_file_magic": ("app.utils.file_validator", "validate_file_magic"),
}


def __getattr__(name: str) -> Any:
    if name in _EXPORTS:
        mod_path, attr = _EXPORTS[name]
        return getattr(import_module(mod_path), attr)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = sorted(_EXPORTS.keys())
