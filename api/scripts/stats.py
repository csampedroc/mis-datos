"""Proportions, their intervals and how the reports print them."""

from math import sqrt

Z95 = 1.959964
NOT_APPLY = "N/A"


def wilson(hits: int, total: int) -> tuple[float, float] | None:
    """The 95 % interval of a proportion; none without cases."""
    if not total:
        return None
    share, spread = hits / total, Z95**2 / total
    center = share + spread / 2
    margin = Z95 * sqrt(share * (1 - share) / total + spread / (4 * total))
    low, high = (center - margin) / (1 + spread), (center + margin) / (1 + spread)
    return max(low, 0.0), min(high, 1.0)


def ratio(hits: float, total: float) -> float | None:
    return hits / total if total else None


def number(value: float | None, digits: int = 2) -> str:
    return NOT_APPLY if value is None else f"{value:.{digits}f}"


def share(hits: int, total: int) -> str:
    return f"{hits / total:.2f} ({hits}/{total})" if total else NOT_APPLY
