from __future__ import annotations

import re
from datetime import time
from functools import lru_cache

from app.ingest._text import fold
from app.ingest.models import ParsedField, Slot, Warning_
from app.ingest.parsers.time_range import find_after, find_ranges, find_until

# Patterns run on folded text: lower case, no diacritics, й written as и.
_WEEKDAYS = [
    r"luni|mon(?:days?)?|понедельник\w*|пн", r"marti|tue(?:s|sdays?)?|вторник\w*|вт",
    r"miercuri|wed(?:nesdays?)?|сред[аыуе]|средам|ср", r"joi|thu(?:rs|rsdays?)?|четверг\w*|чт",
    r"vineri|fri(?:days?)?|пятниц\w*|пт", r"sambat[ae]|sat(?:urdays?)?|суббот\w*|сб",
    r"duminic[ai]|sun(?:days?)?|воскресень\w*|вс",
]
_DAY = re.compile("|".join(rf"\b(?P<d{i}>{p})\b" for i, p in enumerate(_WEEKDAYS)))
_DAY_RANGE = re.compile(r"\s*(?:[-–—]|\b(?:pana|to|through|till|по|до)\b)\s*(?:la\s+)?")
_WEEKEND = re.compile(r"\bweek-?ends?\b|\bsfarsit\w* de saptamana\b|\bвыходн\w*")
_DAYTIME = (time(8, 0), time(21, 0))
# bands (start, end) in local time
_BANDS = [
    (r"morning|dimineat\w*|утр\w*|до обеда|before noon|inainte de (?:pranz|masa)|pana la pranz", (time(8, 0), time(12, 0))),
    (r"afternoon|dupa[- ]?(?:amiaza|masa|pranz)|dup amiaza|днем|после обеда", (time(12, 0), time(17, 0))),
    (r"evening|sear[ai]|вечер\w*", (time(17, 0), time(21, 0))),
    (r"(?:all|whole|any|every) day|any ?time|always|(?:toata[- ])?ziua|oricand|mereu|(?:orice|fiecare) zi"
     r"|(?:весь|целыи|любои|каждыи) день|любое время|когда угодно|всегда|ежедневно", _DAYTIME),
]
# "nu pot sâmbătă": the day named is the one day they can't.
_NOT = re.compile(r"\b(?:nu|not|no|never|can'?t|cannot|except|unavailable|indisponibil\w*|fara|in afara|cu exceptia"
                  r"|не|нет|кроме)\b")


def _days(text: str) -> list[int]:
    found = [(int(m.lastgroup[1:]), m.start(), m.end()) for m in _DAY.finditer(text)]
    days = [5, 6] if _WEEKEND.search(text) else []
    for i, (day, start, _) in enumerate(found):
        if i and _DAY_RANGE.fullmatch(text[found[i - 1][2]:start]):   # luni-vineri
            days += [(found[i - 1][0] + n) % 7 for n in range(1, (day - found[i - 1][0]) % 7)]
        days.append(day)
    return list(dict.fromkeys(days))


def _hours(text: str) -> list[tuple[time, time]]:
    ranges = find_ranges(text)
    if not ranges:
        # One open end: the day here runs from 8 to 21.
        start, end = find_after(text) or _DAYTIME[0], find_until(text) or _DAYTIME[1]
        ranges = [(start, end)] if (start, end) != _DAYTIME else []
    out = []
    for r in ranges:
        if r and r[1] == time(0, 0):
            r = (r[0], time(23, 59))
        if r and r[0] < r[1]:
            out.append(r)
    return out


def _explicit_slots(folded: str) -> list[Slot]:
    """Slots for text that states hours: "sambata 8-12, duminica 14-18"."""
    slots: list[Slot] = []
    days: list[int] = []
    for part in re.split(r"[,;\n]", folded):
        days = _days(part) or days
        for start, end in _hours(part):
            slots += [Slot(weekday=d, start=start, end=end) for d in days or [-1]]
    return slots


@lru_cache(maxsize=4096)
def parse_availability(raw: str) -> ParsedField:
    raw = (raw or "").strip()
    if not re.search(r"\w", raw):
        return ParsedField([], raw)
    folded = fold(raw)
    unread = ParsedField([], raw, Warning_("unparsed_availability", "availability not understood, left empty", raw=raw))
    if _NOT.search(folded):
        return unread
    # Days listed apart from their hours ("sambata, duminica 9-13") share them.
    if (slots := _explicit_slots(folded)) and {s.weekday for s in slots} >= set(_days(folded)):
        return ParsedField(slots, raw)
    days = _days(folded)
    if hours := _hours(folded):
        return ParsedField([Slot(weekday=d, start=a, end=b) for d in days for a, b in hours], raw)

    bands = [span for pattern, span in _BANDS if re.search(rf"\b(?:{pattern})\b", folded)]
    if len(bands) > 1 and _DAYTIME in bands:
        bands.remove(_DAYTIME)   # "oricând seara"
    # Hours that were written but not read must not turn into a whole day.
    if not (days or bands) or re.search(r"\d[:.]\d\d\b", folded):
        return unread
    return ParsedField([Slot(weekday=d, start=a, end=b) for d in days or [-1] for a, b in bands or [_DAYTIME]], raw)
