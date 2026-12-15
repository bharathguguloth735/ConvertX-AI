"""ConvertXAI — Audio Processing Services Package."""

from importlib import import_module
from typing import Any

_EXPORTS = {
    "AudioService": ("app.services.audio.audio_service", "AudioService"),
    "prepare_audio_chunks": ("app.services.audio.audio_transcriber", "prepare_audio_chunks"),
}


def __getattr__(name: str) -> Any:
    if name in _EXPORTS:
        mod_path, attr = _EXPORTS[name]
        return getattr(import_module(mod_path), attr)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = sorted(_EXPORTS.keys())
