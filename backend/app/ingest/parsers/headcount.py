from __future__ import annotations

import re

from app.ingest.models import ParsedField, Warning_

_INT_RE = re.compile(r"\d+")
UNREAD = "number of people not understood, left empty"
_RANGE_RE = re.compile(r"(\d+)\s*[-\u2013\u2014]\s*(\d+)")


def parse_headcount(raw: str) -> ParsedField:
    """
    Return ParsedField(value=(min_hc, max_hc|None), raw=raw).
    "2.0"           → (2, 2)
    "2-4"           → (2, 4)
    "min 2, max 4"  → (2, 4)
    "~5"            → (5, None)
    """
    raw = (raw or "").strip()
    if not raw:
        return ParsedField((None, None), raw)
    low = raw.lower()
    if re.match(r"\d{4}-\d\d-\d\d", raw):   # Excel turned "2-4" into 2 April
        return ParsedField((None, None), raw, Warning_("unparsed_headcount", UNREAD, raw=raw))
    m_range = _RANGE_RE.search(raw)
    if m_range:
        a, b = int(m_range.group(1)), int(m_range.group(2))
        lo, hi = (a, b) if a <= b else (b, a)
        return ParsedField((lo, hi), raw)
    nums = [int(n) for n in _INT_RE.findall(re.sub(r"\.0+\b", "", raw))]
    if not nums:
        return ParsedField((None, None), raw,
                           Warning_("unparsed_headcount", UNREAD, raw=raw))
    if "min" in low and "max" in low and len(nums) >= 2:
        return ParsedField((nums[0], nums[1]), raw)
    if raw.startswith("~") or "about" in low or "cca" in low:
        return ParsedField((nums[0], None), raw)
    n = nums[0]
    return ParsedField((n, n), raw)
