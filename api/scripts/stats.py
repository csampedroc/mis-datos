"""Proportions, their intervals and how the reports print them."""

from math import sqrt

Z95 = 1.959964
NOT_APPLY = "N/A"
PRECISION = 1e-9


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


def paired_interval(lost: int, gained: int, total: int) -> tuple[float, float] | None:
    """Tango's 95 % score interval of a paired difference, usable without discordant cases."""
    if not total:
        return None

    def score(difference: float) -> float:
        quadratic = 2 * total
        linear = (quadratic - gained + lost) * difference - gained - lost
        constant = -lost * difference * (1 - difference)
        loss = (sqrt(linear**2 - 4 * quadratic * constant) - linear) / (2 * quadratic)
        variance = total * (2 * loss + difference * (1 - difference))
        return (gained - lost - total * difference) / sqrt(variance) if variance else 0.0

    def limit(target: float) -> float:
        low, high = -1 + PRECISION, 1 - PRECISION
        while high - low > PRECISION:
            middle = (low + high) / 2
            low, high = (middle, high) if score(middle) > target else (low, middle)
        return low

    return limit(Z95), limit(-Z95)
