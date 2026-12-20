from __future__ import annotations

import re
from datetime import date
from functools import lru_cache

_MONTHS = [
    r"ian(?:uarie)?|jan(?:uary)?|янв(?:ар[ья])?", r"feb(?:ruarie|ruary)?|фев(?:рал[ья])?",
    r"mar(?:tie|ch)?|мар(?:та?)?", r"apr(?:ilie|il)?|апр(?:ел[ья])?", r"mai|may|ма[йия]",
    r"iun(?:ie)?|june?|июн[ья]?", r"iul(?:ie)?|july?|июл[ья]?", r"aug(?:ust)?|авг(?:уста?)?",
    r"sept?(?:embrie|ember)?|сент?(?:ябр[ья])?", r"oct(?:ombrie|ober)?|окт(?:ябр[ья])?",
    r"noi(?:embrie)?|nov(?:ember)?|ноя(?:бр[ья])?", r"dec(?:embrie|ember)?|дек(?:абр[ья])?",
]
_MONTH = "(" + "|".join(_MONTHS) + r")\b\.?"
_YEAR = r"(20\d\d)(?:\s*г(?:ода|\.)?)?"
_ISO = re.compile(r"(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?!\d)")
_NUMERIC = re.compile(r"(?<![\d./-])(\d{1,2})([./-])(\d{1,2})\2(20\d\d|\d\d)(?![\d/-])")
# "20-21 decembrie" is not one day, hence the look behind.
_DAY_MONTH = re.compile(rf"(?<![\d.:-])(\d{{1,2}})\s+{_MONTH}(?:,?\s*{_YEAR})?", re.I)
_MONTH_DAY = re.compile(rf"\b{_MONTH}\s+(\d{{1,2}})(?:st|nd|rd|th)?(?!\s*[-–:]?\d)(?:,?\s*{_YEAR})?", re.I)

# A date without a year. The caller replaces it, as it does undated times.
NO_YEAR = 1970


def _month(word: str) -> int:
    return next(i for i, p in enumerate(_MONTHS, 1) if re.fullmatch(p, word, re.I))


def _find(text: str, month_first: bool) -> tuple[re.Match[str], int, int, int] | None:
    if m := _ISO.search(text):
        return m, int(m[1]), int(m[2]), int(m[3])
    if m := _NUMERIC.search(text):
        day, month = int(m[1]), int(m[3])
        # Day first is the rule here; 12/20/2026 can only be American.
        if month > 12 or (month_first and day <= 12):
            day, month = month, day
        return m, int(m[4]) + (2000 if len(m[4]) == 2 else 0), month, day
    if m := _DAY_MONTH.search(text):
        return m, int(m[3] or NO_YEAR), _month(m[2]), int(m[1])
    if m := _MONTH_DAY.search(text):
        return m, int(m[3] or NO_YEAR), _month(m[1]), int(m[2])
    return None


@lru_cache(maxsize=4096)
def find_date(raw: str, month_first: bool = False) -> tuple[date | None, str]:
    """(the one date in the text, the text without it). Two dates give None."""
    if not re.search(r"\d", raw):
        return None, raw
    hit = _find(raw, month_first)
    if hit is None:
        return None, raw
    m, year, month, day = hit
    rest = raw[:m.start()] + " " + raw[m.end():]
    try:
        found = date(year, month, day)
    except ValueError:
        return None, rest
    return (None if _find(rest, month_first) else found), rest


def is_month_first(cells: list[str]) -> bool:
    """12/20/2026 somewhere in a column means 1/9/2026 there is 9 January."""
    pairs = [(int(m[1]), int(m[3])) for c in cells if (m := _NUMERIC.search(c)) and m[2] == "/"]
    return any(b > 12 for _, b in pairs) and not any(a > 12 for a, _ in pairs)
