"""Article mentions in free text, each with the norm it names, checked against cited chunks."""

import re
from collections.abc import Iterable
from typing import ClassVar

from app.corpus import LOPDP, Chunk


class Mentions:
    REGLAMENTO = "reglamento"
    SUSPENSION_RULES = "res-2025-0030"
    PORTABILITY_RULES = "res-2026-0051"
    OUTSIDE = "outside the corpus"
    NORM_CHARS = 120
    RESOLUTION_GAP = 90
    SUSPENSION_CODE = "0030"
    PORTABILITY_CODE = "0051"
    RESOLUTION = (
        rf"Res(?:olución|\.)(?:(?!{SUSPENSION_CODE}|{PORTABILITY_CODE}).){{0,{RESOLUTION_GAP}}}"
    )
    UNIT = r"(?:d[ií]as?|mes(?:es)?|años?|horas?|semanas?|salarios?|dólares|USD|%)"
    NUMBER: ClassVar[re.Pattern[str]] = re.compile(r"\d+")
    LISTED = rf"(?!\d+(?:\s*a\s*\d+)?\s*(?:\([^)]*\)\s*)?{UNIT})\d+"
    ARTICLE: ClassVar[re.Pattern[str]] = re.compile(
        r"\bArt(?:ículo)?s?\.?\s*(?:N[º°o]\.?\s*)?"
        rf"(?P<numbers>\d+(?:\s*(?:,|y|e|o|u|al|a)\s*{LISTED})*)",
        re.IGNORECASE,
    )
    QUALIFIER: ClassVar[re.Pattern[str]] = re.compile(
        r"[\s,]+|\.\d+|\([^)]*\)|(?:numeral|literal)\s+\w+\)?"
        r"|de\s+acuerdo\s+(?:con|al?)\b(?:\s+(?:el|la)\b)?|de\s+la\b|del?\b",
        re.IGNORECASE,
    )
    NORMS: ClassVar[list[tuple[re.Pattern[str], tuple[str, ...]]]] = [
        (re.compile(pattern, re.IGNORECASE), norms)
        for pattern, norms in (
            (r"LOPDP\b|Ley (?:Orgánica )?de (?:Protección de )?Datos", (LOPDP,)),
            (
                r"(?:(?:esta|presente|misma) )?ley\b"
                r"(?! (?:orgánica|del|de(?! (?:forma|manera|modo)\b))\b)",
                (LOPDP,),
            ),
            (rf"Reglamento (?:para la|de) Seud|{RESOLUTION}{SUSPENSION_CODE}", (SUSPENSION_RULES,)),
            (rf"Normativa General|{RESOLUTION}{PORTABILITY_CODE}", (PORTABILITY_RULES,)),
            (r"Reglamento\b", (REGLAMENTO,)),
            (r"Res(?:olución|\.) (?:N[º°o]\.? ?)?[A-Z-]*\d", (OUTSIDE,)),
            (r"Res(?:olución\b|\.)", (SUSPENSION_RULES, PORTABILITY_RULES)),
            (r"(?:Ley|Constitución|Código|Decreto|Acuerdo|COA|COIP)\b", (OUTSIDE,)),
        )
    ]

    @classmethod
    def _norms(cls, rest: str) -> tuple[str, ...]:
        """The norms the text after an article may name, read past what narrows the article."""
        while rest:
            named = rest.removeprefix("(")
            for pattern, norms in cls.NORMS:
                if pattern.match(named):
                    return norms
            qualifier = cls.QUALIFIER.match(rest)
            if not qualifier:
                break
            rest = rest[qualifier.end() :]
        return ()

    @classmethod
    def _numbers(cls, text: str) -> list[int]:
        return [int(n) for n in cls.NUMBER.findall(text)]

    @classmethod
    def backed(cls, text: str, cited: Iterable[Chunk]) -> bool:
        """Every article mentioned is cited; one that names its norm must be of that norm."""
        known = {
            (chunk.source, number)
            for chunk in cited
            if chunk.article and (article := cls.ARTICLE.search(chunk.article))
            for number in cls._numbers(article["numbers"])
        }
        any_norm = {number for _source, number in known}
        for mention in cls.ARTICLE.finditer(text):
            norms = cls._norms(text[mention.end() : mention.end() + cls.NORM_CHARS])
            for number in cls._numbers(mention["numbers"]):
                of_norm = any((norm, number) in known for norm in norms)
                if number not in any_norm or (norms and not of_norm):
                    return False
        return True
