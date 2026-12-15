"""ConvertXAI — Unified Celery Background Workers Package."""

from importlib import import_module
from typing import Any

_EXPORTS = {
    "celery_app": ("app.workers.celery_app", "celery_app"),
    "dispatch_webhook_task": ("app.workers.webhook_tasks", "dispatch_webhook_task"),
    "pdf_convert_task": ("app.workers.pdf_tasks", "pdf_convert_task"),
}


def __getattr__(name: str) -> Any:
    if name in _EXPORTS:
        mod_path, attr = _EXPORTS[name]
        return getattr(import_module(mod_path), attr)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = sorted(_EXPORTS.keys())
