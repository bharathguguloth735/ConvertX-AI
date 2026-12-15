"""ConvertXAI — AI Services Package."""

from importlib import import_module
from typing import Any

_EXPORTS = {
    "AIExperimentManager": ("app.services.ai.ab_testing", "AIExperimentManager"),
    "AIProvider": ("app.services.ai.ai_provider", "AIProvider"),
    "AIProviderManager": ("app.services.ai.provider_manager", "AIProviderManager"),
    "SpeechToTextService": ("app.services.ai.stt_service", "SpeechToTextService"),
    "ai_experiment_manager": ("app.services.ai.ab_testing", "ai_experiment_manager"),
    "ai_manager": ("app.services.ai.provider_manager", "ai_manager"),
    "ai_provider": ("app.services.ai.ai_provider", "ai_provider"),
    "get_ai_provider": ("app.services.ai.ai_provider", "get_ai_provider"),
    "stt_service": ("app.services.ai.stt_service", "stt_service"),
}


def __getattr__(name: str) -> Any:
    if name in _EXPORTS:
        mod_path, attr = _EXPORTS[name]
        return getattr(import_module(mod_path), attr)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = sorted(_EXPORTS.keys())
