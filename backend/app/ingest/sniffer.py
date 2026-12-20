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

from app.ingest._text import fold
from app.ingest.parsers import find_date, parse_clock, parse_email, parse_phone, parse_time_range, split_people

SCHEMA_PATH = Path(__file__).with_name("schema.yaml")
MAX_COLUMNS = 500   # a sheet with more is not a list of people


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


@lru_cache(maxsize=8)
def _word_list(name: str) -> re.Pattern[str]:
    """One of the word lists in schema.yaml. not_people holds whole words,
    Sălaru is a surname; the others hold beginnings."""
    data = yaml.safe_load(SCHEMA_PATH.read_text(encoding="utf-8"))
    return re.compile(r"\b(?:" + "|".join(re.escape(fold(w)) for w in data[name]) + (r")\b" if name == "not_people" else ")"))


@dataclass(slots=True)
class ColumnPick:
    index: int
    score: float          # 0..1
    header: str
    method: str           # "header", "content", "llm"


def _windows(words: list[str], n: int) -> list[str]:
    return [" ".join(words[i:i + n]) for i in range(len(words) - n + 1)]


def _alike(a: str, b: str) -> float:
    """0 below a typo or another ending: "adresa" is no "area"."""
    return fuzz.ratio(a, b, score_cutoff=85) / 100.0


def _header_score(header_folded: str, aliases: list[str]) -> float:
    """Compare whole words, never pieces of them: "marime tricou" (a T-shirt
    size) shares letters with "time" and "area" but names neither."""
    if not header_folded or fuzz is None:
        return 0.0
    words = re.findall(r"\w+", header_folded)[:40]
    header = " ".join(words)
    best = 0.0
    for a in aliases:
        alias_words = re.findall(r"\w+", a)
        alias = " ".join(alias_words)
        if alias == header:
            return 1.0
        best = max(best, _alike(header, alias))
        # Two letters name a column only on their own ("To"), not in a question.
        if len(alias) < 3:
            continue
        # A part that matches counts a little less than the whole header, and
        # "last name" inside a question says more than "name".
        weight = (0.95 if len(alias_words) > 1 else 0.93) + 0.0005 * min(len(alias), 20)
        for w in _windows(words, len(alias_words)):
            best = max(best, weight * _alike(w, alias))
    return best


_INT_RE = re.compile(r"^\s*\d+(\.\d+)?\s*$")
_AGE_RE = re.compile(r"^\s*\d{1,2}(\.0+)?\b")


def _is_phone(v: str) -> bool:
    return not re.search(r"[^\W\d_]{5,}", v) and parse_phone(v).value is not None


def _is_name(v: str) -> bool:
    """Two to four capitalized words. For columns whose header says nothing."""
    people, _ = split_people(v)
    return bool(people) and all(
        2 <= len(n.split()) <= 4 and all(w[0].isupper() and re.fullmatch(r"[^\W\d_]+(?:[-'’.][^\W\d_]*)*", w) for w in n.split())
        and not _word_list("not_people").match(fold(n)) for n, _ in people)


_CONTENT = {
    "phone": _is_phone,
    "email": lambda v: parse_email(v).value is not None,
    "name": _is_name,
    "time_range": lambda v: bool((t := parse_time_range(v).value) and t[1]),
    "start_time": lambda v: parse_clock(v) is not None,
    "end_time": lambda v: parse_clock(v) is not None,
    "headcount": lambda v: bool(re.search(r"\d", v)),
    "date": lambda v: find_date(v)[0] is not None,
    "age": lambda v: bool(_AGE_RE.match(v)),
}
# Fields a column can get without a header that names them.
_GUESSED = ("phone", "email", "name", "time_range")


def _content_score(samples: list[str], field: str) -> float:
    s = [x for x in samples if x.strip()]
    if not s:
        return 0.0
    hits = [v for v in s if _CONTENT[field](v)]
    if field == "name":   # people differ, teams and places repeat
        hits = list(dict.fromkeys(hits)) if len(s) > 3 else hits
    if field == "time_range":   # "8-10" under an unknown header may be a score
        hits = [v for v in hits if re.search(r"\d[:.]\d\d", v)]
    return len(hits) / len(s)


def _is_data_row(row: list[str]) -> bool:
    """A phone or an email as a whole cell: no header looks like that."""
    return any(parse_email(c).value or (_is_phone(c) and not re.search(r"[^\W\d_]", c)) for c in row if c)


def pick_columns(
    header: list[str],
    sample_rows: list[list[str]],
    *,
    threshold: float = 0.55,
) -> dict[str, ColumnPick]:
    aliases = load_schema()
    thresholds = load_thresholds()
    header_folded = [fold(h) for h in header]
    width = min(max([len(r) for r in sample_rows] + [len(header)]), MAX_COLUMNS)

    picks: dict[str, ColumnPick] = {}
    used: set[int] = set()
    scored: list[tuple[float, str, int, str]] = []
    for ci in range(width):
        h = header_folded[ci] if ci < len(header_folded) else ""
        if h and _word_list("ignore").search(h):
            continue
        wish = h and _word_list("wishes").search(h)
        samples = [r[ci] for r in sample_rows if ci < len(r) and r[ci].strip()]
        by_header = {f: _header_score(h, a) for f, a in aliases.items()}
        for field, hs in by_header.items():
            if wish and field in ("room", "task", "date", "time_range", "start_time", "end_time", "headcount"):
                continue
            # One matching word in a longer header needs values that fit.
            if hs and hs < 0.95 and samples and field in _CONTENT and field != "name" and not any(
                    _CONTENT[field](v) for v in samples):
                hs = 0.0
            # A header that names another field keeps its column: descriptions
            # can look like names.
            guess = field in _GUESSED and (hs or max(by_header.values()) < 0.9)
            cs = _content_score(samples, field) if guess else 0.0
            score = max(hs, 0.9 * cs + 0.1 * hs)
            scored.append((score, field, ci, "header" if hs >= cs else "content"))
    scored.sort(key=lambda s: (-s[0], s[1], s[2]))   # the leftmost of equals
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


def detect_header_row(rows: list[list[str]], look: int = 10) -> int:
    """Index of the header, or -1 when the sheet starts with data."""
    best_idx = 0
    best_score = 0.0
    first_data = next((i for i, r in enumerate(rows[:look]) if _is_data_row(r[:MAX_COLUMNS])), None)
    for i in range(min(look, len(rows)) if first_data is None else first_data):
        row = rows[i][:MAX_COLUMNS]
        non_empty = [c for c in row if c.strip()]
        if not non_empty:
            continue
        short_ratio = sum(1 for c in non_empty if 1 <= len(c) <= 40) / len(non_empty)
        nonnum = sum(1 for c in non_empty
                     if not c.strip().replace(".", "").isdigit()) / len(non_empty)
        width_now = len(non_empty)
        width_next = len([c for c in rows[i + 1][:MAX_COLUMNS] if c.strip()]) if i + 1 < len(rows) else 0
        continuity = 1.0 if width_next and abs(width_now - width_next) <= 2 else 0.4
        score = 0.45 * short_ratio + 0.35 * nonnum + 0.2 * continuity
        # Known column names beat a title line above the table.
        known = sum(1 for c in non_empty
                    if any(_header_score(fold(c), a) >= 0.9 for a in load_schema().values()))
        score += 0.5 * known / len(non_empty) + (1.0 if known > 1 else 0.0) + 0.05 * known
        if score > best_score:
            best_score = score
            best_idx = i
            best_known = known
    if first_data is not None and (not best_score or (not best_known and width_of(rows[best_idx]) < 2)):
        return -1
    # Nothing but names, from the first row on.
    if first_data is None and best_score and not best_known and all(
            sum(map(_is_name, filter(None, r))) == 1 for r in rows[:look]):
        return -1
    return best_idx


def width_of(row: list[str]) -> int:
    return sum(1 for c in row if c.strip())
