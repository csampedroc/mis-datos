"""In-memory abuse and cost guards: requests per client and the daily neuron budget."""

import threading
import time
from collections import deque
from collections.abc import Callable
from datetime import UTC, date, datetime

from app.llm.base import Usage


class RateLimiter:
    """Sliding windows per client key; only request times are kept, never content."""

    SHORT_LIMIT = 5
    SHORT_WINDOW_SECONDS = 10 * 60
    DAILY_LIMIT = 20
    DAY_SECONDS = 24 * 60 * 60
    LIMITS = ((SHORT_LIMIT, SHORT_WINDOW_SECONDS), (DAILY_LIMIT, DAY_SECONDS))

    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self._clock = clock
        self._seen: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        with self._lock:
            now = self._clock()
            self._forget(now)
            seen = self._seen.setdefault(key, deque())
            if any(sum(now - t < window for t in seen) >= n for n, window in self.LIMITS):
                return False
            seen.append(now)
            return True

    def _forget(self, now: float) -> None:
        for key in list(self._seen):
            seen = self._seen[key]
            while seen and now - seen[0] >= self.DAY_SECONDS:
                seen.popleft()
            if not seen:
                del self._seen[key]


class NeuronBudget:
    """Neurons spent today; it resets at 00:00 UTC like the Workers AI free allocation."""

    TOKENS_PER_MILLION = 1_000_000

    @staticmethod
    def utc_today() -> date:
        return datetime.now(UTC).date()

    def __init__(
        self,
        daily: int,
        per_m_input: float,
        per_m_output: float,
        today: Callable[[], date] = utc_today,
    ) -> None:
        self._daily = daily
        self._per_m_input = per_m_input
        self._per_m_output = per_m_output
        self._today = today
        self._day = today()
        self._spent = 0.0
        self._lock = threading.Lock()

    def neurons(self, usage: Usage) -> float:
        """What the provider reported, else the model's conversion table."""
        if usage.neurons is not None:
            return usage.neurons
        return (
            usage.input_tokens * self._per_m_input + usage.output_tokens * self._per_m_output
        ) / self.TOKENS_PER_MILLION

    def remaining(self) -> float:
        with self._lock:
            self._roll()
            return max(self._daily - self._spent, 0.0)

    def exhausted(self) -> bool:
        return self.remaining() <= 0

    def spend(self, usage: Usage) -> None:
        with self._lock:
            self._roll()
            self._spent += self.neurons(usage)

    def _roll(self) -> None:
        today = self._today()
        if today != self._day:
            self._day, self._spent = today, 0.0
