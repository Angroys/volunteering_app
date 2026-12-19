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


def parse_availability(raw: str) -> ParsedField:
    raw = (raw or "").strip()
    if not raw:
        return ParsedField([], raw)
    folded = fold(raw)
    slots: list[Slot] = []

    # find days
    days: list[int] = []
    if "weekend" in folded or "weekends" in folded:
        days.extend([5, 6])
    for word, idx in _WEEKDAYS.items():
        if re.search(rf"\b{re.escape(word)}\b", folded):
            if idx not in days:
                days.append(idx)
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
