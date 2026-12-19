from __future__ import annotations

import re

from app.ingest.models import ParsedField, Warning_


def parse_phone(raw: str) -> ParsedField:
    raw = (raw or "").strip()
    if not raw:
        return ParsedField(None, raw)
    # Excel stored numeric phones as floats: "68490439.0"
    s = re.sub(r"\.0+$", "", raw)
    # Keep leading + if present
    plus = s.lstrip().startswith("+")
    digits = re.sub(r"\D", "", s)
    if not digits:
        return ParsedField(
            None, raw,
            Warning_("unparsed_phone", f"no digits in {raw!r}", raw=raw),
        )
    if plus:
        if len(digits) >= 10:
            return ParsedField(f"+{digits}", raw)
    # Moldova heuristics
    if len(digits) == 8:
        return ParsedField(f"+373{digits}", raw)
    if len(digits) == 9 and digits.startswith("0"):
        return ParsedField(f"+373{digits[1:]}", raw)
    if len(digits) == 11 and digits.startswith("373"):
        return ParsedField(f"+{digits}", raw)
    if len(digits) == 12 and digits.startswith("373"):
        return ParsedField(f"+{digits}", raw)
    # Other international-looking
    if 10 <= len(digits) <= 15:
        return ParsedField(f"+{digits}", raw)
    return ParsedField(
        None, raw,
        Warning_("unparsed_phone", f"unexpected length {len(digits)} in {raw!r}", raw=raw),
    )
