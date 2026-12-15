"""
ConvertXAI — Circuit Breaker Pattern Engine
Provides distributed resilience for external distributed service dependencies
(AI providers, email delivery gateways, and payment processors).

States:
- CLOSED: Normal operation. Requests pass through.
- OPEN: Failure threshold exceeded. Fail-fast immediately without invoking external dependency.
- HALF_OPEN: Cooldown recovery elapsed. Allows limited test probes to verify upstream recovery.
"""

import asyncio
import functools
import inspect
import logging
import time
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Callable, Dict, Optional, Tuple, Type

logger = logging.getLogger("convertxai.circuit_breaker")


class CircuitState(str, Enum):
    CLOSED = "CLOSED"
    OPEN = "OPEN"
    HALF_OPEN = "HALF_OPEN"


class CircuitBreakerOpenException(Exception):
    """Raised when an external call is rejected because the circuit breaker is OPEN."""

    def __init__(self, service_name: str, retry_after: float):
        super().__init__(
            f"Service '{service_name}' is temporarily unavailable (Circuit Breaker OPEN). "
            f"Please retry after {retry_after:.1f} seconds."
        )
        self.service_name = service_name
        self.retry_after = retry_after


class CircuitBreaker:
    """
    Thread-safe and async-safe Circuit Breaker instance.
    """

    def __init__(
        self,
        name: str,
        failure_threshold: int = 5,
        recovery_timeout: float = 30.0,
        half_open_max_calls: int = 2,
        expected_exceptions: Tuple[Type[BaseException], ...] = (Exception,),
    ):
        self.name = name
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout
        self.half_open_max_calls = half_open_max_calls
        self.expected_exceptions = expected_exceptions

        self._state: CircuitState = CircuitState.CLOSED
        self._failure_count: int = 0
        self._success_count: int = 0
        self._last_failure_time: Optional[float] = None
        self._half_open_calls: int = 0
        self._lock = asyncio.Lock()

    @property
    def state(self) -> CircuitState:
        # Check if OPEN cooldown has elapsed to transition to HALF_OPEN
        if self._state == CircuitState.OPEN and self._last_failure_time:
            if time.time() - self._last_failure_time >= self.recovery_timeout:
                self._state = CircuitState.HALF_OPEN
                self._half_open_calls = 0
                logger.info("Circuit Breaker '%s' transitioned from OPEN to HALF_OPEN", self.name)
        return self._state

    def get_status(self) -> Dict[str, Any]:
        """Returns diagnostic metrics for monitoring and health endpoints."""
        current_state = self.state
        remaining_cooldown = 0.0
        if current_state == CircuitState.OPEN and self._last_failure_time:
            remaining_cooldown = max(0.0, self.recovery_timeout - (time.time() - self._last_failure_time))

        return {
            "name": self.name,
            "state": current_state.value,
            "failure_count": self._failure_count,
            "failure_threshold": self.failure_threshold,
            "recovery_timeout_sec": self.recovery_timeout,
            "remaining_cooldown_sec": round(remaining_cooldown, 2),
            "last_failure_timestamp": datetime.fromtimestamp(self._last_failure_time, tz=timezone.utc).isoformat()
            if self._last_failure_time
            else None,
        }

    def _before_call(self) -> None:
        state = self.state
        if state == CircuitState.OPEN:
            cooldown_left = self.recovery_timeout - (time.time() - (self._last_failure_time or time.time()))
            logger.warning("CircuitBreaker '%s' is OPEN. Rejecting call. Cooldown: %.1fs", self.name, cooldown_left)
            raise CircuitBreakerOpenException(self.name, max(0.0, cooldown_left))

        if state == CircuitState.HALF_OPEN:
            if self._half_open_calls >= self.half_open_max_calls:
                logger.warning("CircuitBreaker '%s' in HALF_OPEN rate limit probe reached", self.name)
                raise CircuitBreakerOpenException(self.name, 1.0)
            self._half_open_calls += 1

    def _on_success(self) -> None:
        if self.state == CircuitState.HALF_OPEN:
            self._success_count += 1
            if self._success_count >= self.half_open_max_calls:
                self._state = CircuitState.CLOSED
                self._failure_count = 0
                self._success_count = 0
                self._last_failure_time = None
                logger.info("Circuit Breaker '%s' recovered and is now CLOSED", self.name)
        else:
            self._failure_count = 0

    def _on_failure(self, exc: Exception) -> None:
        if not isinstance(exc, self.expected_exceptions):
            return

        self._failure_count += 1
        self._last_failure_time = time.time()
        logger.error(
            "Circuit Breaker '%s' recorded failure (%d/%d): %s",
            self.name,
            self._failure_count,
            self.failure_threshold,
            str(exc),
        )

        if self._state in (CircuitState.CLOSED, CircuitState.HALF_OPEN):
            if self._failure_count >= self.failure_threshold or self._state == CircuitState.HALF_OPEN:
                self._state = CircuitState.OPEN
                logger.error("🚨 Circuit Breaker '%s' TRIPPED to OPEN state!", self.name)

    async def call_async(self, func: Callable, *args, **kwargs) -> Any:
        """Executes an async function wrapped with circuit breaker monitoring."""
        async with self._lock:
            self._before_call()

        try:
            result = await func(*args, **kwargs)
            async with self._lock:
                self._on_success()
            return result
        except Exception as exc:
            async with self._lock:
                self._on_failure(exc)
            raise

    def call_sync(self, func: Callable, *args, **kwargs) -> Any:
        """Executes a synchronous function wrapped with circuit breaker monitoring."""
        self._before_call()
        try:
            result = func(*args, **kwargs)
            self._on_success()
            return result
        except Exception as exc:
            self._on_failure(exc)
            raise

    def reset(self) -> None:
        """Manually resets circuit breaker back to CLOSED state."""
        self._state = CircuitState.CLOSED
        self._failure_count = 0
        self._success_count = 0
        self._last_failure_time = None
        self._half_open_calls = 0
        logger.info("Circuit Breaker '%s' manually reset to CLOSED", self.name)


class CircuitBreakerRegistry:
    """Singleton registry managing named circuit breakers across the platform."""

    _instances: Dict[str, CircuitBreaker] = {}

    @classmethod
    def get_or_create(
        cls,
        name: str,
        failure_threshold: int = 5,
        recovery_timeout: float = 30.0,
        half_open_max_calls: int = 2,
        expected_exceptions: Tuple[Type[BaseException], ...] = (Exception,),
    ) -> CircuitBreaker:
        if name not in cls._instances:
            cls._instances[name] = CircuitBreaker(
                name=name,
                failure_threshold=failure_threshold,
                recovery_timeout=recovery_timeout,
                half_open_max_calls=half_open_max_calls,
                expected_exceptions=expected_exceptions,
            )
        return cls._instances[name]

    @classmethod
    def get_all_statuses(cls) -> Dict[str, Dict[str, Any]]:
        return {name: cb.get_status() for name, cb in cls._instances.items()}

    @classmethod
    def clear(cls) -> None:
        cls._instances.clear()


def circuit_breaker(
    name: str,
    failure_threshold: int = 5,
    recovery_timeout: float = 30.0,
    half_open_max_calls: int = 2,
    expected_exceptions: Tuple[Type[BaseException], ...] = (Exception,),
):
    """
    Decorator to protect external service functions (AI, Email, Payments) with a circuit breaker.
    Works transparently on both synchronous and asynchronous functions.
    """
    cb = CircuitBreakerRegistry.get_or_create(
        name=name,
        failure_threshold=failure_threshold,
        recovery_timeout=recovery_timeout,
        half_open_max_calls=half_open_max_calls,
        expected_exceptions=expected_exceptions,
    )

    def decorator(func: Callable):
        if inspect.iscoroutinefunction(func):

            @functools.wraps(func)
            async def async_wrapper(*args, **kwargs):
                return await cb.call_async(func, *args, **kwargs)

            return async_wrapper
        else:

            @functools.wraps(func)
            def sync_wrapper(*args, **kwargs):
                return cb.call_sync(func, *args, **kwargs)

            return sync_wrapper

    return decorator
