import pytest

from app.limits import (
    DAILY_LIMIT,
    DAY_SECONDS,
    SHORT_LIMIT,
    SHORT_WINDOW_SECONDS,
    RateLimiter,
)

CLIENT = "198.51.100.7"
OTHER_CLIENT = "203.0.113.9"


class Clock:
    def __init__(self) -> None:
        self.now = 0.0

    def __call__(self) -> float:
        return self.now


def allowed(limiter: RateLimiter, clock: Clock, times: list[float], key: str = CLIENT) -> int:
    granted = 0
    for moment in times:
        clock.now = moment
        granted += limiter.allow(key)
    return granted


@pytest.mark.parametrize(
    ("times", "expected"),
    [
        ([0.0] * (SHORT_LIMIT + 1), SHORT_LIMIT),
        ([0.0] * SHORT_LIMIT + [SHORT_WINDOW_SECONDS], SHORT_LIMIT + 1),
        ([n * SHORT_WINDOW_SECONDS for n in range(DAILY_LIMIT + 1)], DAILY_LIMIT),
        ([n * SHORT_WINDOW_SECONDS for n in range(DAILY_LIMIT)] + [DAY_SECONDS], DAILY_LIMIT + 1),
    ],
    ids=["burst", "short-window-passes", "daily-cap", "next-day"],
)
def test_a_client_gets_a_limited_number_of_requests_per_window(
    times: list[float], expected: int
) -> None:
    clock = Clock()

    assert allowed(RateLimiter(clock=clock), clock, times) == expected


def test_clients_are_limited_separately() -> None:
    clock = Clock()
    limiter = RateLimiter(clock=clock)
    allowed(limiter, clock, [0.0] * SHORT_LIMIT)

    assert limiter.allow(OTHER_CLIENT)
