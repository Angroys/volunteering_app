from __future__ import annotations

import re
from datetime import time
from functools import lru_cache

from app.ingest._text import fold
from app.ingest.models import ParsedField, Warning_
from app.ingest.parsers.date import find_date

# All patterns run on folded text: lower case, no diacritics.
_DASH = r"[-\u2010-\u2015\u2212]"
_CLOCK = (r"(?<![\d.:,/])(\d{1,2})(?:[:.h]([0-5]\d))?(?::[0-5]\d)?(?![\d/]|[.:]\d)"
          r"(?:\s*(am|pm|a\.m\.|p\.m\.)(?!\w))?(?:\s*(?:h|ч|час\w*)\b)?")
_AT = r"(?:(?:ora|orele)\s+)?"
_RANGE = re.compile(
    rf"{_CLOCK}(?:\s*{_DASH}\s*|\s+(?:to|until|till|pana la|pana|la|до|по)\s+){_AT}{_CLOCK}"
    # "19-20 dec" are days, not hours
    r"(?!\s*(?:ian|jan|feb|mar|apr|mai|may|iun|jun|iul|jul|aug|sep|oct|noi|nov|dec"
    r"|янв|фев|апр|мая|июн|июл|авг|сен|окт|ноя|дек))")
_AFTER = re.compile(rf"\b(?:dupa|after|после|de la|from|incepand cu|since|с)\s+{_AT}{_CLOCK}")
_UNTIL = re.compile(rf"\b(?:pana la|pana|until|till|before|by|до)\s+{_AT}{_CLOCK}")
_LONE = re.compile(rf"(?:(?:ora|orele|at|в|с|de la|from)\s+)?{_CLOCK}")


def _clock(h: str, m: str | None, half: str | None) -> time | None:
    hour, minute = int(h), int(m or 0)
    if half:
        if not 1 <= hour <= 12:
            return None
        hour = hour % 12 + (12 if half[0] == "p" else 0)
    if (hour, minute) == (24, 0):
        hour = 0
    return time(hour, minute) if hour < 24 else None


def find_ranges(folded: str) -> list[tuple[time, time] | None]:
    """Every "from - to" in the text. None marks one that makes no sense."""
    out: list[tuple[time, time] | None] = []
    for h1, m1, p1, h2, m2, p2 in _RANGE.findall(folded):
        if p2 and not p1 and int(h1) <= 12:   # "1-5 pm", but "9-1 pm"
            p1 = p2 if (int(h1) % 12, m1 or "00") < (int(h2) % 12, m2 or "00") else "am" if p2[0] == "p" else "pm"
        a, b = _clock(h1, m1, p1), _clock(h2, m2, p2)
        # "9 - 1" is a whole night or a forgotten 13. Only evenings run over.
        bad = a is None or b is None or a == b or (b < a and a.hour < 12)
        out.append(None if bad else (a, b))
    return out


def find_after(folded: str) -> time | None:
    m = _AFTER.search(folded)
    return _clock(*m.groups()) if m else None


def find_until(folded: str) -> time | None:
    m = _UNTIL.search(folded)
    return _clock(*m.groups()) if m else None


@lru_cache(maxsize=4096)
def parse_clock(raw: str) -> time | None:
    """The time in a cell that holds one time, with or without a date."""
    m = _LONE.fullmatch(fold(find_date(raw)[1]).strip(" ,"))
    return _clock(*m.groups()) if m else None


@lru_cache(maxsize=4096)
def parse_time_range(raw: str) -> ParsedField:
    """value=(start, end), or (start, None) when the sheet gives no end."""
    raw = (raw or "").strip()
    if not raw:
        return ParsedField(None, raw)

    def fail(message: str) -> ParsedField:
        return ParsedField(None, raw, Warning_("unparsed_time", message, raw=raw))

    text = fold(find_date(raw)[1]).strip(" ,;")
    ranges = find_ranges(text)
    if len(ranges) > 1:
        return fail("more than one time in a cell, left empty")
    if ranges:
        return ParsedField(ranges[0], raw) if ranges[0] else fail("time not understood, left empty")
    start = parse_clock(text) or find_after(text)
    if start is None or find_until(text):
        return fail("time not understood, left empty")
    return ParsedField((start, None), raw, Warning_("no_end_time", "no end time, only the start was kept", raw=raw))
