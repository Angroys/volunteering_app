from __future__ import annotations

import re
from datetime import time, timedelta

from app.ingest.models import ParsedField, Warning_

# Accept normal hyphen, en-dash, em-dash, or " to "
_SEP = r"\s*[-\u2013\u2014]\s*|\s+to\s+|\s+pana\s+|\s+p[aâ]n[aă]\s+"
_TIME_RE = re.compile(r"(\d{1,2})(?::|\.|h)?(\d{2})?")


def _mk(h: int, m: int) -> time | None:
    if 0 <= h <= 23 and 0 <= m <= 59:
        return time(h, m)
    return None


def parse_time_range(raw: str) -> ParsedField:
    raw = (raw or "").strip()
    if not raw:
        return ParsedField(None, raw)
    parts = re.split(_SEP, raw, maxsplit=1)
    if len(parts) != 2:
        # Single time → assume a 4h shift
        m = _TIME_RE.search(raw)
        if not m:
            return ParsedField(
                None, raw,
                Warning_("unparsed_time", f"no time in {raw!r}", raw=raw),
            )
        h = int(m.group(1))
        mm = int(m.group(2) or 0)
        start = _mk(h, mm)
        if start is None:
            return ParsedField(
                None, raw,
                Warning_("unparsed_time", f"out-of-range in {raw!r}", raw=raw),
            )
        # +4 hours, clamp to 23:59
        end_min = min(start.hour * 60 + start.minute + 240, 23 * 60 + 59)
        end = time(end_min // 60, end_min % 60)
        return ParsedField((start, end), raw)

    a, b = parts
    ma, mb = _TIME_RE.search(a), _TIME_RE.search(b)
    if not ma or not mb:
        return ParsedField(
            None, raw,
            Warning_("unparsed_time", f"missing endpoint in {raw!r}", raw=raw),
        )
    start = _mk(int(ma.group(1)), int(ma.group(2) or 0))
    end = _mk(int(mb.group(1)), int(mb.group(2) or 0))
    if start is None or end is None:
        return ParsedField(
            None, raw,
            Warning_("unparsed_time", f"out-of-range in {raw!r}", raw=raw),
        )
    return ParsedField((start, end), raw)
