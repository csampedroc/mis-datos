"""Prometheus metrics: counts, latencies and budget only, never labeled with case content."""

from prometheus_client import Counter, Gauge, Histogram

STAGES = ("redaction", "llm")
REDACTION, LLM = STAGES
INPUT, OUTPUT = "input", "output"
NO_RIGHT = "none"

TRIAGE_REQUESTS = Counter(
    "triage_requests", "Triage answers by kind and right.", ["kind", "right_id"]
)
TRIAGE_FALLBACKS = Counter("triage_fallback", "Triage fallbacks by reason.", ["reason"])
TRIAGE_LATENCY = Histogram("triage_latency_seconds", "Seconds spent per pipeline stage.", ["stage"])
LLM_TOKENS = Counter("llm_tokens", "Tokens sent to and received from the model.", ["direction"])
LLM_NEURONS = Counter("llm_neurons", "Workers AI neurons spent.")
NEURON_BUDGET_REMAINING = Gauge("neuron_budget_remaining", "Neurons left in today's budget.")
BUDGET_EXHAUSTED = Gauge("budget_exhausted", "1 while today's neuron budget is spent.")
