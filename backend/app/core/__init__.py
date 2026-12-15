"""ConvertXAI — Core Infrastructure Package (EventBus, Lifecycle, Logging, Telemetry)."""

from importlib import import_module
from typing import Any

_EXPORTS = {
    "CloudEvent": ("app.core.event_bus", "CloudEvent"),
    "EventBus": ("app.core.event_bus", "EventBus"),
    "EventTypes": ("app.core.event_bus", "EventTypes"),
    "event_bus": ("app.core.event_bus", "event_bus"),
    "configure_logging": ("app.core.logging", "configure_logging"),
    "get_logger": ("app.core.logging", "get_logger"),
    "lifespan": ("app.core.lifecycle", "lifespan"),
}


def __getattr__(name: str) -> Any:
    if name in _EXPORTS:
        mod_path, attr = _EXPORTS[name]
        return getattr(import_module(mod_path), attr)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = sorted(_EXPORTS.keys())
