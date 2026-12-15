"""ConvertXAI — API Routers Package."""

from importlib import import_module
from typing import Any

_ROUTER_MODULES = {
    "admin_router": ("app.api.admin", "router"),
    "ai_router": ("app.api.ai", "router"),
    "auth_router": ("app.api.auth", "router"),
    "batch_router": ("app.api.batch", "router"),
    "contact_router": ("app.api.contact", "router"),
    "developer_router": ("app.api.developer", "router"),
    "files_router": ("app.api.files", "router"),
    "gateway_router": ("app.api.gateway", "router"),
    "gdpr_router": ("app.api.gdpr", "router"),
    "invoice_router": ("app.api.invoice", "router"),
    "jobs_router": ("app.api.jobs", "router"),
    "maintenance_router": ("app.api.maintenance", "router"),
    "oauth_router": ("app.api.oauth", "router"),
    "ocr_router": ("app.api.ocr", "router"),
    "payments_router": ("app.api.payments", "router"),
    "pdf_router": ("app.api.pdf", "router"),
    "rating_router": ("app.api.rating", "router"),
    "social_router": ("app.api.social", "router"),
    "stats_router": ("app.api.stats", "router"),
    "student_router": ("app.api.student", "router"),
    "v2_router": ("app.api.v2", "router"),
    "workspaces_router": ("app.api.workspaces", "router"),
    "ws_router": ("app.api.ws", "router"),
}


def __getattr__(name: str) -> Any:
    if name in _ROUTER_MODULES:
        mod_path, attr = _ROUTER_MODULES[name]
        return getattr(import_module(mod_path), attr)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = sorted(_ROUTER_MODULES.keys())
