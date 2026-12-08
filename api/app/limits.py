"""In-memory abuse guard: requests per client."""

import threading
import time
from collections import deque
from collections.abc import Callable

SHORT_LIMIT = 5
SHORT_WINDOW_SECONDS = 10 * 60
DAILY_LIMIT = 20
DAY_SECONDS = 24 * 60 * 60
LIMITS = ((SHORT_LIMIT, SHORT_WINDOW_SECONDS), (DAILY_LIMIT, DAY_SECONDS))


class RateLimiter:
    """Sliding windows per client key; only request times are kept, never content."""

    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self._clock = clock
        self._seen: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        with self._lock:
            now = self._clock()
            self._forget(now)
            seen = self._seen.setdefault(key, deque())
            if any(sum(now - t < window for t in seen) >= n for n, window in LIMITS):
                return False
            seen.append(now)
            return True

    def _forget(self, now: float) -> None:
        for key in list(self._seen):
            seen = self._seen[key]
            while seen and now - seen[0] >= DAY_SECONDS:
                seen.popleft()
            if not seen:
                del self._seen[key]
