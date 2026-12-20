from __future__ import annotations

import re
from datetime import time

from app.ingest._text import fold
from app.ingest.models import ParsedField, Slot, Warning_

# weekday maps
_WEEKDAYS = {
    "monday": 0, "tuesday": 1, "wednesday": 2, "thursday": 3,
    "friday": 4, "saturday": 5, "sunday": 6,
    "luni": 0, "marti": 1, "miercuri": 2, "joi": 3,
    "vineri": 4, "sambata": 5, "duminica": 6,
    "mon": 0, "tue": 1, "wed": 2, "thu": 3, "fri": 4, "sat": 5, "sun": 6,
}
# bands (start, end) in local time
_BANDS = {
    "morning": (time(8, 0), time(12, 0)),
    "afternoon": (time(12, 0), time(17, 0)),
    "evening": (time(17, 0), time(21, 0)),
    "all day": (time(8, 0), time(21, 0)),
    "whole day": (time(8, 0), time(21, 0)),
    "dimineata": (time(8, 0), time(12, 0)),
    "dupa amiaza": (time(12, 0), time(17, 0)),
    "dup amiaza": (time(12, 0), time(17, 0)),
    "seara": (time(17, 0), time(21, 0)),
    "toata ziua": (time(8, 0), time(21, 0)),
    "toata-ziua": (time(8, 0), time(21, 0)),
    "ziua": (time(8, 0), time(21, 0)),
}
_WEEKEND = ("sat", "sun")
# "8-12", "08:00 - 12:30", "9.30–13". A month after it makes it a date, not hours.
_HOURS = re.compile(
    r"(?<![\d:./-])(\d{1,2})(?:[:.](\d{2}))?\s*[-–—]\s*(\d{1,2})(?:[:.](\d{2}))?(?![\d:./-])"
    r"(?!\s*(?:ian|jan|feb|mar|apr|mai|may|iun|jun|iul|jul|aug|sep|oct|noi|nov|dec))"
)


def _days(text: str) -> list[int]:
    days = [5, 6] if "weekend" in text else []
    for word, idx in _WEEKDAYS.items():
        if idx not in days and re.search(rf"\b{re.escape(word)}\b", text):
            days.append(idx)
    return days


def _hours(text: str) -> list[tuple[time, time]]:
    out = []
    for h1, m1, h2, m2 in _HOURS.findall(text):
        a, b = (int(h1), int(m1 or 0)), (int(h2), int(m2 or 0))
        if b == (24, 0):
            b = (23, 59)
        if a < b and b[0] < 24 and a[1] < 60 and b[1] < 60:
            out.append((time(*a), time(*b)))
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


def parse_availability(raw: str) -> ParsedField:
    raw = (raw or "").strip()
    if not raw:
        return ParsedField([], raw)
    folded = fold(raw)
    # Days listed apart from their hours ("sambata, duminica 9-13") share them.
    if (slots := _explicit_slots(folded)) and {s.weekday for s in slots} >= set(_days(folded)):
        return ParsedField(slots, raw)
    days = _days(folded)
    if hours := _hours(folded):
        return ParsedField([Slot(weekday=d, start=a, end=b) for d in days for a, b in hours], raw)

    slots = []
    # find bands
    bands: list[tuple[time, time]] = []
    for word, span in _BANDS.items():
        if word in folded and span not in bands:
            bands.append(span)

    if not days and not bands:
        return ParsedField(
            [], raw,
            Warning_("unparsed_availability", f"no day or band in {raw!r}", raw=raw),
        )
    if not days:
        days = [-1]  # any day
    if not bands:
        bands = [(time(8, 0), time(21, 0))]  # whole day

    for d in days:
        for start, end in bands:
            slots.append(Slot(weekday=d, start=start, end=end))
    return ParsedField(slots, raw)
