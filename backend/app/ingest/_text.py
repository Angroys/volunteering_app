"""Lowercase helpers shared by parsers and the sniffer."""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache


@lru_cache(maxsize=8192)   # rooms, tasks and times repeat all the way down
def fold(s: str) -> str:
    """Lowercase, strip Romanian diacritics, collapse whitespace."""
    if not s:
        return ""
    if s.isascii():
        return " ".join(s.split()).lower()
    n = unicodedata.normalize("NFKD", s)
    n = "".join(c for c in n if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", n).strip().lower()


def slugify(s: str) -> str:
    base = fold(s)
    # Any alphabet: without Cyrillic letters two Russian names became one key.
    return re.sub(r"[\W_]+", "-", base).strip("-")
