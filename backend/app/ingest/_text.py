"""Lowercase helpers shared by parsers and the sniffer."""
from __future__ import annotations

import re
import unicodedata


def fold(s: str) -> str:
    """Lowercase, strip Romanian diacritics, collapse whitespace."""
    if not s:
        return ""
    n = unicodedata.normalize("NFKD", s)
    n = "".join(c for c in n if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", n).strip().lower()


def slugify(s: str) -> str:
    base = fold(s)
    return re.sub(r"[^a-z0-9]+", "-", base).strip("-")
