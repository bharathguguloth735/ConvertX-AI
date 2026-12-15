"""
ConvertXAI — Retry Logic with Exponential Backoff and Jitter
Provides resilient retry handling for transient external network failures,
rate-limiting, and distributed upstream timeouts.
"""

import asyncio
import functools
import inspect
import logging
import random
import time
from typing import Callable, Optional, Tuple, Type

logger = logging.getLogger("convertxai.retry")

DEFAULT_RETRY_EXCEPTIONS: Tuple[Type[BaseException], ...] = (
    ConnectionError,
    TimeoutError,
    asyncio.TimeoutError,
)

# Conditionally import httpx exceptions if available
try:
    import httpx

    DEFAULT_RETRY_EXCEPTIONS += (
        httpx.ConnectTimeout,
        httpx.ReadTimeout,
        httpx.ConnectError,
        httpx.NetworkError,
    )
except ImportError:
    pass


def calculate_backoff(
    attempt: int,
    base_delay: float = 0.5,
    max_delay: float = 10.0,
    backoff_factor: float = 2.0,
    jitter: bool = True,
) -> float:
    """
    Computes exponential backoff delay with full decorrelated jitter.
    Formula: min(max_delay, base_delay * (backoff_factor ** attempt)) +/- jitter
    """
    delay = min(max_delay, base_delay * (backoff_factor**attempt))
    if jitter:
        # Full jitter between 0 and computed delay
        delay = random.uniform(delay * 0.5, delay * 1.5)
    return max(0.01, min(max_delay, delay))


def with_retry(
    max_retries: int = 3,
    base_delay: float = 0.5,
    max_delay: float = 10.0,
    backoff_factor: float = 2.0,
    jitter: bool = True,
    retry_on: Tuple[Type[BaseException], ...] = DEFAULT_RETRY_EXCEPTIONS,
    on_retry: Optional[Callable[[Exception, int, float], None]] = None,
):
    """
    Decorator for retrying functions on transient exceptions using exponential backoff.
    Transparently supports both asynchronous and synchronous functions.
    """

    def decorator(func: Callable):
        if inspect.iscoroutinefunction(func):

            @functools.wraps(func)
            async def async_wrapper(*args, **kwargs):
                attempt = 0
                while True:
                    try:
                        return await func(*args, **kwargs)
                    except retry_on as exc:
                        attempt += 1
                        if attempt > max_retries:
                            logger.error(
                                "Function '%s' failed after %d retries. Raising: %s",
                                func.__name__,
                                max_retries,
                                str(exc),
                            )
                            raise

                        delay = calculate_backoff(
                            attempt=attempt - 1,
                            base_delay=base_delay,
                            max_delay=max_delay,
                            backoff_factor=backoff_factor,
                            jitter=jitter,
                        )
                        logger.warning(
                            "Transient error in '%s' (Attempt %d/%d): %s. Retrying in %.2fs...",
                            func.__name__,
                            attempt,
                            max_retries,
                            str(exc),
                            delay,
                        )
                        if on_retry:
                            on_retry(exc, attempt, delay)

                        await asyncio.sleep(delay)

            return async_wrapper

        else:

            @functools.wraps(func)
            def sync_wrapper(*args, **kwargs):
                attempt = 0
                while True:
                    try:
                        return func(*args, **kwargs)
                    except retry_on as exc:
                        attempt += 1
                        if attempt > max_retries:
                            logger.error(
                                "Function '%s' failed after %d retries. Raising: %s",
                                func.__name__,
                                max_retries,
                                str(exc),
                            )
                            raise

                        delay = calculate_backoff(
                            attempt=attempt - 1,
                            base_delay=base_delay,
                            max_delay=max_delay,
                            backoff_factor=backoff_factor,
                            jitter=jitter,
                        )
                        logger.warning(
                            "Transient error in '%s' (Attempt %d/%d): %s. Retrying in %.2fs...",
                            func.__name__,
                            attempt,
                            max_retries,
                            str(exc),
                            delay,
                        )
                        if on_retry:
                            on_retry(exc, attempt, delay)

                        time.sleep(delay)

            return sync_wrapper

    return decorator
