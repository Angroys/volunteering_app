from __future__ import annotations

import re

from app.ingest.models import ParsedField, Warning_

_EMAIL = re.compile(r"[a-z0-9_%+'-]+(?:\.[a-z0-9_%+'-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}")
_WRAPPED = re.compile(r"[^<>@]*<([^<>]+)>|(\S+)\s*\([^()]*\)")


def parse_email(raw: str) -> ParsedField:
    """Only whole addresses. Half of a mistyped one belongs to somebody else:
    "ana rusu@gmail.com" is not rusu@gmail.com."""
    text = (raw or "").strip().lower().removeprefix("mailto:").rstrip(".")
    if _EMAIL.fullmatch(text):
        return ParsedField(text, raw)
    if not re.search(r"\w", text):
        return ParsedField(None, raw)
    if m := _WRAPPED.fullmatch(text):
        text = m[1] or m[2]
    parts = [p for p in re.split(r"[\s,;/|]+", text) if p]
    if not all(_EMAIL.fullmatch(p) for p in parts):
        return ParsedField(None, raw, Warning_("unparsed_email", "email not understood, left empty", raw=raw))
    second = Warning_("second_email", "two emails in a cell, only the first was kept", raw=raw)
    return ParsedField(parts[0], raw, second if len(set(parts)) > 1 else None)
