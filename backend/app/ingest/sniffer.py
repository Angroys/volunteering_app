"""Score each column of a messy table against canonical fields.

No column names are hardcoded in code. Aliases load from schema.yaml; add a
new one by editing that file. Content heuristics are library-driven:
rapidfuzz for header similarity, phonenumbers for phones, dateparser for
times. An optional LLM pass (llm_mapper) fills columns the heuristic missed.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

try:
    import yaml  # type: ignore
except ImportError as _e:  # pragma: no cover
    yaml = None

try:
    from rapidfuzz import fuzz  # type: ignore
except ImportError:  # pragma: no cover
    fuzz = None

try:
    import phonenumbers  # type: ignore
except ImportError:  # pragma: no cover
    phonenumbers = None

from app.ingest._text import fold

SCHEMA_PATH = Path(__file__).with_name("schema.yaml")


@lru_cache(maxsize=1)
def load_schema() -> dict[str, list[str]]:
    if yaml is None:
        raise RuntimeError("install pyyaml to load the schema")
    data = yaml.safe_load(SCHEMA_PATH.read_text(encoding="utf-8"))
    out: dict[str, list[str]] = {}
    for name, spec in (data.get("fields") or {}).items():
        out[name] = [fold(a) for a in (spec.get("aliases") or [])]
    return out


@lru_cache(maxsize=1)
def load_thresholds() -> dict[str, float]:
    if yaml is None:
        return {}
    data = yaml.safe_load(SCHEMA_PATH.read_text(encoding="utf-8"))
    out: dict[str, float] = {}
    for name, spec in (data.get("fields") or {}).items():
        t = spec.get("threshold")
        if isinstance(t, (int, float)):
            out[name] = float(t)
    return out


@dataclass(slots=True)
class ColumnPick:
    index: int
    score: float          # 0..1
    header: str
    method: str           # "header", "content", "llm"


def _windows(words: list[str], n: int) -> list[str]:
    return [" ".join(words[i:i + n]) for i in range(len(words) - n + 1)]


def _header_score(header_folded: str, aliases: list[str]) -> float:
    """Compare whole words, never pieces of them: "marime tricou" (a T-shirt
    size) shares letters with "time" and "area" but names neither."""
    if not header_folded or fuzz is None:
        return 0.0
    words = re.findall(r"\w+", header_folded)
    header = " ".join(words)
    best = 0.0
    for a in aliases:
        alias_words = re.findall(r"\w+", a)
        alias = " ".join(alias_words)
        if alias == header:
            return 1.0
        best = max(best, fuzz.ratio(header, alias) / 100.0)
        # A part that matches counts a little less than the whole header.
        parts = [(w, alias) for w in _windows(words, len(alias_words))]
        parts += [(header, w) for w in _windows(alias_words, len(words))]
        for x, y in parts:
            best = max(best, 0.95 * fuzz.ratio(x, y) / 100.0)
    return best if best >= 0.8 else 0.0


# From one time to another. A lone time is more often a form's timestamp.
_TIME_RE = re.compile(r"(?<![\d./])\d{1,2}(?:[:.]\d{2})?\s*[-\u2013\u2014]\s*\d{1,2}(?:[:.]\d{2})?(?![\d./])")
_INT_RE = re.compile(r"^\s*\d+(\.\d+)?\s*$")
_EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")


def _phone_hit(v: str) -> bool:
    if phonenumbers is None:
        return sum(c.isdigit() for c in v) >= 7
    try:
        for match in phonenumbers.PhoneNumberMatcher(v, "MD", leniency=0):
            if phonenumbers.is_possible_number(match.number):
                return True
    except Exception:
        return False
    return False


def _content_score(samples: list[str], field: str) -> float:
    s = [x.strip() for x in samples if x and x.strip()]
    if not s:
        return 0.0
    if field == "phone":
        return sum(1 for v in s if _phone_hit(v)) / len(s)
    if field == "time_range":
        return sum(1 for v in s if "@" not in v and _TIME_RE.search(v)) / len(s)
    if field == "headcount":
        return sum(1 for v in s if _INT_RE.match(v)) / len(s)
    if field == "email":
        return sum(1 for v in s if _EMAIL_RE.search(v)) / len(s)
    if field == "name":
        return sum(1 for v in s
                   if " " in v and any(c.isalpha() for c in v)
                   and sum(c.isdigit() for c in v) <= 1) / len(s)
    return 0.0


_HAS_CONTENT = {"phone", "time_range", "headcount", "email", "name"}


def pick_columns(
    header: list[str],
    sample_rows: list[list[str]],
    *,
    threshold: float = 0.55,
) -> dict[str, ColumnPick]:
    aliases = load_schema()
    thresholds = load_thresholds()
    header_folded = [fold(h) for h in header]
    width = max([len(r) for r in sample_rows] + [len(header)])

    picks: dict[str, ColumnPick] = {}
    used: set[int] = set()
    scored: list[tuple[float, str, int, str]] = []
    for field, alias_list in aliases.items():
        for ci in range(width):
            h = header_folded[ci] if ci < len(header_folded) else ""
            hs = _header_score(h, alias_list)
            cs = _content_score(
                [r[ci] for r in sample_rows if ci < len(r)],
                field,
            ) if field in _HAS_CONTENT else 0.0
            # Any column of numbers looks like a headcount, row numbers too.
            if field == "headcount" and h and not hs:
                cs = 0.0
            score = max(hs, 0.9 * cs + 0.1 * hs)
            method = "header" if hs >= cs else "content"
            scored.append((score, field, ci, method))
    scored.sort(reverse=True)
    for score, field, ci, method in scored:
        field_threshold = thresholds.get(field, threshold)
        if score < field_threshold:
            continue
        if field in picks or ci in used:
            continue
        picks[field] = ColumnPick(
            index=ci, score=score,
            header=header[ci] if ci < len(header) else "",
            method=method,
        )
        used.add(ci)
    return picks


def detect_header_row(rows: list[list[str]], look: int = 5) -> int:
    best_idx = 0
    best_score = 0.0
    for i in range(min(look, len(rows))):
        row = rows[i]
        non_empty = [c for c in row if c.strip()]
        if not non_empty:
            continue
        short_ratio = sum(1 for c in non_empty if 1 <= len(c) <= 40) / len(non_empty)
        nonnum = sum(1 for c in non_empty
                     if not c.strip().replace(".", "").isdigit()) / len(non_empty)
        width_now = len(non_empty)
        width_next = len([c for c in rows[i + 1] if c.strip()]) if i + 1 < len(rows) else 0
        continuity = 1.0 if width_next and abs(width_now - width_next) <= 2 else 0.4
        score = 0.45 * short_ratio + 0.35 * nonnum + 0.2 * continuity
        # Known column names beat a title line above the table.
        known = sum(1 for c in non_empty
                    if any(_header_score(fold(c), a) >= 0.9 for a in load_schema().values()))
        score += 0.5 * known / len(non_empty)
        if score > best_score:
            best_score = score
            best_idx = i
    return best_idx
