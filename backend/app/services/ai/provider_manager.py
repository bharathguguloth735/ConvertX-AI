"""
DocuFlow AI — Multi-Provider AI Manager
Chain: Groq → Google Gemini → OpenAI → Mock

Features:
- Automatic fallback on failure or rate-limit
- Configurable timeout per provider
- Exponential backoff on retry
- Circuit breaker (skips provider after N consecutive failures)
- Provider health tracking
- Never returns fake data in production without logging
"""
import os
import asyncio
import logging
import time
from typing import Optional, Dict, Any, List
from dataclasses import dataclass, field

logger = logging.getLogger("docuflow.ai_provider")


@dataclass
class ProviderHealth:
    """Tracks consecutive failures for circuit-breaker logic."""
    name: str
    failures: int = 0
    last_failure_ts: float = 0.0
    circuit_open_until: float = 0.0  # epoch seconds

    def is_available(self) -> bool:
        return time.time() >= self.circuit_open_until

    def record_failure(self) -> None:
        self.failures += 1
        self.last_failure_ts = time.time()
        # Open circuit for 60s after 3 consecutive failures
        if self.failures >= 3:
            self.circuit_open_until = time.time() + 60
            logger.warning(
                f"[AI] Circuit breaker opened for '{self.name}' "
                f"— skipping for 60s after {self.failures} consecutive failures."
            )

    def record_success(self) -> None:
        self.failures = 0
        self.circuit_open_until = 0.0


async def _call_groq(
    prompt: str,
    system_prompt: Optional[str],
    api_key: str,
    model: str,
    max_tokens: int,
    timeout: float,
) -> str:
    """Call Groq Chat Completion API."""
    import httpx
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json={"model": model, "messages": messages, "max_tokens": max_tokens},
        )
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"]


async def _call_gemini(
    prompt: str,
    system_prompt: Optional[str],
    api_key: str,
    model: str,
    max_tokens: int,
    timeout: float,
) -> str:
    """Call Google Gemini GenerateContent API."""
    import httpx
    full_prompt = f"{system_prompt}\n\n{prompt}" if system_prompt else prompt
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"

    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(
            url,
            json={
                "contents": [{"parts": [{"text": full_prompt}]}],
                "generationConfig": {"maxOutputTokens": max_tokens},
            },
        )
        resp.raise_for_status()
        data = resp.json()
        return data["candidates"][0]["content"]["parts"][0]["text"]


async def _call_openai(
    prompt: str,
    system_prompt: Optional[str],
    api_key: str,
    model: str,
    max_tokens: int,
    timeout: float,
) -> str:
    """Call OpenAI Chat Completion API."""
    import httpx
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json={"model": model, "messages": messages, "max_tokens": max_tokens},
        )
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"]


class AIProviderManager:
    """
    Multi-provider AI completion manager with automatic fallback chain,
    circuit breaker, retry with exponential backoff, and health tracking.

    Provider chain: Groq → Google Gemini → OpenAI → Mock (dev only)
    """

    def __init__(self):
        self.groq_key    = os.getenv("GROQ_API_KEY", "")
        self.gemini_key  = os.getenv("GEMINI_API_KEY", "") or os.getenv("GOOGLE_AI_API_KEY", "")
        self.openai_key  = os.getenv("OPENAI_API_KEY", "")
        self.app_env     = os.getenv("APP_ENV", "development")

        # Model defaults (can be overridden per call)
        self.groq_model   = os.getenv("GROQ_MODEL",   "llama3-8b-8192")
        self.gemini_model = os.getenv("GEMINI_MODEL",  "gemini-1.5-flash")
        self.openai_model = os.getenv("OPENAI_MODEL",  "gpt-4o-mini")

        # Per-provider timeout in seconds
        self.timeout = float(os.getenv("AI_PROVIDER_TIMEOUT", "30"))

        # Circuit breaker health per provider
        self._health: Dict[str, ProviderHealth] = {
            "groq":   ProviderHealth("groq"),
            "gemini": ProviderHealth("gemini"),
            "openai": ProviderHealth("openai"),
        }

    async def generate_completion(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        max_tokens: int = 1000,
        max_retries: int = 2,
    ) -> Dict[str, Any]:
        """
        Attempt completion through the provider chain.
        Returns: {"provider": str, "content": str, "success": bool}
        """
        providers = [
            ("groq",   self.groq_key,   self.groq_model,   _call_groq),
            ("gemini", self.gemini_key,  self.gemini_model, _call_gemini),
            ("openai", self.openai_key,  self.openai_model, _call_openai),
        ]

        for provider_name, api_key, model, caller in providers:
            if not api_key:
                continue

            health = self._health[provider_name]
            if not health.is_available():
                logger.info(f"[AI] Skipping '{provider_name}' — circuit breaker open.")
                continue

            for attempt in range(1, max_retries + 1):
                try:
                    logger.info(f"[AI] Trying '{provider_name}' (attempt {attempt}/{max_retries})...")
                    content = await asyncio.wait_for(
                        caller(prompt, system_prompt, api_key, model, max_tokens, self.timeout),
                        timeout=self.timeout + 5,
                    )
                    health.record_success()
                    logger.info(f"[AI] '{provider_name}' succeeded.")
                    return {"provider": provider_name, "content": content, "success": True}

                except asyncio.TimeoutError:
                    logger.warning(f"[AI] '{provider_name}' timed out (attempt {attempt}).")
                    health.record_failure()
                    break  # No point retrying a timeout — move to next provider

                except Exception as exc:
                    status_code = getattr(getattr(exc, "response", None), "status_code", None)

                    # Rate-limited: back off and retry
                    if status_code == 429:
                        wait = 2 ** attempt
                        logger.warning(f"[AI] '{provider_name}' rate-limited. Backing off {wait}s.")
                        await asyncio.sleep(wait)
                        continue

                    # Any other error: record and move to next provider
                    logger.warning(f"[AI] '{provider_name}' failed (attempt {attempt}): {exc}")
                    health.record_failure()
                    break

        # All providers failed
        if self.app_env == "production":
            logger.error("[AI] All AI providers exhausted. Service unavailable.")
            return {
                "provider": "none",
                "content": (
                    "⚠️ AI service is temporarily unavailable. "
                    "All providers are currently unreachable. Please try again in a few minutes."
                ),
                "success": False,
            }

        # Development fallback — mock response
        logger.info("[AI] All external providers unavailable. Using mock (development only).")
        return {
            "provider": "mock",
            "content": (
                f"[Mock AI — Development Only]\n"
                f"Successfully analyzed input of {len(prompt)} characters. "
                f"Configure GROQ_API_KEY, GEMINI_API_KEY, or OPENAI_API_KEY for real responses."
            ),
            "success": True,
        }

    def get_provider_health(self) -> List[Dict[str, Any]]:
        """Return health status of each provider (for admin dashboard)."""
        now = time.time()
        return [
            {
                "name": name,
                "configured": bool(
                    self.groq_key   if name == "groq"   else
                    self.gemini_key if name == "gemini" else
                    self.openai_key
                ),
                "available": health.is_available(),
                "consecutive_failures": health.failures,
                "circuit_open_until": max(0.0, health.circuit_open_until - now),
            }
            for name, health in self._health.items()
        ]


# Singleton instance — import this everywhere
ai_manager = AIProviderManager()
