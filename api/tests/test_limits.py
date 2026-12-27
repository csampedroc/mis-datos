from dataclasses import replace
from datetime import date

import pytest

from app.config import Settings
from app.limits import NeuronBudget, RateLimiter
from app.llm.base import Usage

CLIENT = "198.51.100.7"
OTHER_CLIENT = "203.0.113.9"
REFERENCE_NEURONS_PER_M_INPUT = 4625
REFERENCE_NEURONS_PER_M_OUTPUT = 30475
REFERENCE_QUERY = Usage(input_tokens=3000, output_tokens=400)
REFERENCE_QUERY_NEURONS = 26
REPORTED_NEURONS = 41
ONE_AND_A_HALF_QUERIES = REFERENCE_QUERY_NEURONS + REFERENCE_QUERY_NEURONS // 2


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
        ([0.0] * (RateLimiter.SHORT_LIMIT + 1), RateLimiter.SHORT_LIMIT),
        (
            [0.0] * RateLimiter.SHORT_LIMIT + [RateLimiter.SHORT_WINDOW_SECONDS],
            RateLimiter.SHORT_LIMIT + 1,
        ),
        (
            [n * RateLimiter.SHORT_WINDOW_SECONDS for n in range(RateLimiter.DAILY_LIMIT + 1)],
            RateLimiter.DAILY_LIMIT,
        ),
        (
            [n * RateLimiter.SHORT_WINDOW_SECONDS for n in range(RateLimiter.DAILY_LIMIT)]
            + [RateLimiter.DAY_SECONDS],
            RateLimiter.DAILY_LIMIT + 1,
        ),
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
    allowed(limiter, clock, [0.0] * RateLimiter.SHORT_LIMIT)

    assert limiter.allow(OTHER_CLIENT)


@pytest.mark.parametrize(
    ("usage", "expected"),
    [
        (REFERENCE_QUERY, REFERENCE_QUERY_NEURONS),
        (replace(REFERENCE_QUERY, neurons=REPORTED_NEURONS), REPORTED_NEURONS),
    ],
    ids=["conversion-table", "reported-by-the-provider"],
)
def test_neurons_prefer_what_the_provider_reports(usage: Usage, expected: float) -> None:
    budget = NeuronBudget(0, REFERENCE_NEURONS_PER_M_INPUT, REFERENCE_NEURONS_PER_M_OUTPUT)

    assert round(budget.neurons(usage)) == expected


@pytest.mark.parametrize(
    ("queries", "day", "exhausted"),
    [
        (1, date(2026, 12, 8), False),
        (2, date(2026, 12, 8), True),
        (2, date(2026, 12, 9), False),
    ],
    ids=["under", "reached", "reset-at-utc-midnight"],
)
def test_the_daily_budget_runs_out_and_resets_each_utc_day(
    queries: int, day: date, exhausted: bool
) -> None:
    today = date(2026, 12, 8)
    days = iter([today] * (queries + 1) + [day])
    budget = NeuronBudget(
        ONE_AND_A_HALF_QUERIES,
        REFERENCE_NEURONS_PER_M_INPUT,
        REFERENCE_NEURONS_PER_M_OUTPUT,
        today=lambda: next(days),
    )
    for _ in range(queries):
        budget.spend(REFERENCE_QUERY)

    assert budget.exhausted() is exhausted


@pytest.mark.parametrize(
    ("model", "prices"),
    [
        (Settings.GEMMA_4, Settings.MODEL_NEURON_PRICES[Settings.GEMMA_4]),
        (
            Settings.model_fields["llm_model"].default,
            (Settings().neurons_per_m_input, Settings().neurons_per_m_output),
        ),
    ],
    ids=["gemma-4-own-prices", "others-configured-prices"],
)
def test_the_neuron_prices_follow_the_model(model: str, prices: tuple[float, float]) -> None:
    assert Settings(llm_model=model).neuron_prices() == prices
