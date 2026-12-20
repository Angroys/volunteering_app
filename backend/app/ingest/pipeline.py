"""upload (bytes or path) → AdapterResult. The only public entry point."""
from __future__ import annotations

from collections import Counter
from pathlib import Path

from app.ingest import generic
from app.ingest.dedupe import dedupe
from app.ingest.models import AdapterResult, AssignmentRecord, Warning_
from app.ingest.quarantine import exception_warning
from app.ingest.raw_loader import UnreadableFile, load_tables


def _read(data: bytes, src: str) -> AdapterResult:
    """One file, all its sheets. People are not merged yet."""
    try:
        tables = load_tables(data)
    except UnreadableFile as exc:
        return AdapterResult(event="upload", source_file=src, confidence=0.0,
                             warnings=[Warning_("unreadable_file", str(exc), source_file=src)])
    except Exception as exc:
        return AdapterResult(event="upload", source_file=src, confidence=0.0,
                             warnings=[exception_warning(exc, src)])
    hidden = [Warning_("sheet_hidden", "a hidden sheet was not read", source_file=src) for t in tables if t.hidden]
    tables = [t for t in tables if not t.hidden]
    if not tables:
        return generic.adapt([], src)
    read = [generic.adapt(t.rows, src, sheet=t.title if len(tables) > 1 else "", title=t.title, numbers=t.numbers)
            for t in tables]
    used = [r for r in read if r.volunteers or r.shifts]
    result = (used or read)[0]
    result.warnings += hidden
    if not used:
        return result
    result.metadata["sheets"] = {
        t.title: r.metadata.get("column_picks", {}) for t, r in zip(tables, read) if r in used}
    result.metadata["sheets_ignored"] = {
        t.title: r.metadata.get("ignored_columns", []) for t, r in zip(tables, read) if r in used}
    for r in used[1:]:
        result.volunteers += r.volunteers
        result.shifts += r.shifts
        result.assignments += r.assignments
        result.warnings += r.warnings
        result.confidence = min(result.confidence, r.confidence)
    if len(used) < len(read):
        result.warnings.append(Warning_(
            "sheet_skipped", "a sheet without people or shifts was skipped", source_file=src))
    return result


def _finish(result: AdapterResult) -> AdapterResult:
    """Merge people and shifts, and point the assignments at what is left."""
    result.volunteers, merged, became = dedupe(result.volunteers)
    result.shifts = list({s.key: s for s in reversed(result.shifts)}.values())[::-1]
    result.assignments = list(dict.fromkeys(
        (a.shift_key, became.get(a.volunteer_key, a.volunteer_key)) for a in result.assignments))
    result.assignments = [AssignmentRecord(*a) for a in result.assignments]
    # The preview shows the first 20: one of each kind comes before the second.
    seen: Counter[str] = Counter()
    order = []
    for w in result.warnings + merged:
        order.append((seen[w.kind], len(order), w))
        seen[w.kind] += 1
    result.warnings = [w for _, _, w in sorted(order, key=lambda o: o[:2])]
    return result


def ingest(
    *,
    path: str | Path | None = None,
    data: bytes | None = None,
    source_file: str | None = None,
) -> AdapterResult:
    """Ingest one upload. Pass path OR (data, source_file)."""
    if path is not None:
        data = Path(path).read_bytes()
    assert data is not None
    return _finish(_read(data, str(path) if path is not None else (source_file or "upload")))


def ingest_many(paths: list[str | Path | tuple[str, bytes]]) -> AdapterResult:
    """Ingest N files (paths, or (name, bytes) uploads) and merge into one AdapterResult."""
    merged = AdapterResult(event="merged", source_file="multi")
    per_source: dict[str, dict] = {}
    for n, p in enumerate(paths):
        name, data = p if isinstance(p, tuple) else (str(p), Path(p).read_bytes())
        r = _read(data, name)
        for x in (*r.volunteers, *r.assignments):   # unique across files
            if isinstance(x, AssignmentRecord):
                x.volunteer_key = f"{n}:{x.volunteer_key}"
            else:
                x.key = f"{n}:{x.key}"
        merged.volunteers += r.volunteers
        merged.shifts += r.shifts
        merged.assignments += r.assignments
        merged.warnings += r.warnings
        per_source[r.source_file] = {
            "event": r.event,
            "confidence": r.confidence,
            "column_picks": r.metadata.get("column_picks", {}),
            "sheets": r.metadata.get("sheets", {}),
            "ignored_columns": r.metadata.get("ignored_columns", []),
            "sheets_ignored": r.metadata.get("sheets_ignored", {}),
            "header_row_index": r.metadata.get("header_row_index"),
            "preamble": r.metadata.get("preamble", []),
        }
    merged.metadata["per_source"] = per_source
    _finish(merged)
    total = len(merged.volunteers)
    clean = sum(1 for v in merged.volunteers if v.phone_e164 or v.email)
    merged.confidence = (clean / total) if total else 0.0
    return merged
