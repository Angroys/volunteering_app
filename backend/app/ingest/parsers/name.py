from __future__ import annotations

from app.ingest.models import ParsedField, Warning_


def parse_name(raw: str) -> ParsedField:
    """
    Romanian sheets put last name first ("Iosip Irina").
    Returns ParsedField(value=(last, first), raw=raw).
    """
    raw = (raw or "").strip()
    if not raw:
        return ParsedField((None, None), raw,
                           Warning_("missing_name", "empty name cell", raw=raw))
    parts = [p for p in raw.split() if p]
    if len(parts) == 1:
        return ParsedField((parts[0], None), raw)
    last = parts[0]
    first = " ".join(parts[1:])
    return ParsedField((last, first), raw)
