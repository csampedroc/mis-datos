"""Second redaction pass on the server, with the same rules as the browser."""

import re

CEDULA = "[CÉDULA]"
RUC = "[RUC]"
EMAIL = "[CORREO]"
PHONE = "[TELÉFONO]"
NUMBER = "[NÚMERO]"

SPACE = " \t\n\r\f\v\u00a0\u0085\u00ad\u1680\u2000-\u200d\u2028\u2029\u202f\u205f\u2060\u3000\ufeff"
EMAIL_STOP = rf"{SPACE}@,;:<>()\[\]\""
EMAIL_PATTERN = re.compile(
    rf"(?<![^{EMAIL_STOP}])[^{EMAIL_STOP}]+@[^{EMAIL_STOP}]+\.[A-Za-z]{{2,}}"
)
NUMBER_RUN = re.compile(rf"(?<![0-9])\+?\(?[0-9](?:[{SPACE}.()-]{{0,3}}[0-9])*")
NON_DIGIT = re.compile(r"[^0-9]")
PHONES = [re.compile(p) for p in (r"09[0-9]{8}", r"0[2-7][0-9]{7}", r"593[0-9]{8,9}")]
DATES = [
    re.compile(r"(?P<day>[0-9]{1,2})[-. ](?P<month>[0-9]{1,2})[-. ](?:19|20)[0-9]{2}"),
    re.compile(r"(?:19|20)[0-9]{2}[-. ](?P<month>[0-9]{1,2})[-. ](?P<day>[0-9]{1,2})"),
]
MAX_DAY = 31
MAX_MONTH = 12
OPEN = "("
CLOSE = ")"
CEDULA_DIGITS = 10
RUC_DIGITS = 13
MIN_REDACTED_DIGITS = 8

CEDULA_COEFFICIENTS = [2, 1, 2, 1, 2, 1, 2, 1, 2]
PROVINCE_DIGITS = 2
LAST_PROVINCE = 24
ABROAD_PROVINCE = 30
MAX_NATURAL_PERSON_DIGIT = 5
MAX_DIGIT = 9
MODULUS = 10


def _is_cedula(digits: str) -> bool:
    """Module 10 check of ten ASCII digits as a natural person's cédula, as in v0.1."""
    province = int(digits[:PROVINCE_DIGITS])
    if not (1 <= province <= LAST_PROVINCE or province == ABROAD_PROVINCE):
        return False
    if int(digits[PROVINCE_DIGITS]) > MAX_NATURAL_PERSON_DIGIT:
        return False
    products = (int(d) * c for d, c in zip(digits[:-1], CEDULA_COEFFICIENTS, strict=True))
    total = sum(p - MAX_DIGIT if p > MAX_DIGIT else p for p in products)
    return (MODULUS - total % MODULUS) % MODULUS == int(digits[-1])


def _is_date(run: str) -> bool:
    for date in DATES:
        match = date.fullmatch(run)
        if match and 1 <= int(match["day"]) <= MAX_DAY and 1 <= int(match["month"]) <= MAX_MONTH:
            return True
    return False


def _label_number(run: str) -> str:
    if run.startswith(OPEN) and CLOSE not in run:
        return OPEN + _label_number(run[1:])
    if _is_date(run):
        return run
    digits = NON_DIGIT.sub("", run)
    if len(digits) == CEDULA_DIGITS and _is_cedula(digits):
        return CEDULA
    if len(digits) == RUC_DIGITS:
        return RUC
    if any(phone.fullmatch(digits) for phone in PHONES):
        return PHONE
    return NUMBER if len(digits) >= MIN_REDACTED_DIGITS else run


def redact(text: str) -> str:
    """Replace e-mails, cédulas, RUCs, phones and long numbers with labels."""
    return NUMBER_RUN.sub(lambda m: _label_number(m[0]), EMAIL_PATTERN.sub(EMAIL, text))
