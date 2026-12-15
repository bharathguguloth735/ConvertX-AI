"""ConvertXAI — Social Media Downloader Services Package."""

from importlib import import_module
from typing import Any

_EXPORTS = {
    "MediaOption": ("app.services.social.provider_base", "MediaOption"),
    "SocialMediaMetadata": ("app.services.social.provider_base", "SocialMediaMetadata"),
    "SocialMediaProvider": ("app.services.social.provider_base", "SocialMediaProvider"),
    "SocialMediaService": ("app.services.social.social_service", "SocialMediaService"),
    "social_service": ("app.services.social.social_service", "social_service"),
}


def __getattr__(name: str) -> Any:
    if name in _EXPORTS:
        mod_path, attr = _EXPORTS[name]
        return getattr(import_module(mod_path), attr)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = sorted(_EXPORTS.keys())
