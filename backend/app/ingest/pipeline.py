"""upload (bytes or path) → AdapterResult. The only public entry point."""
from __future__ import annotations

from pathlib import Path

from app.ingest import generic
from app.ingest.dedupe import canonical_key, dedupe
from app.ingest.models import AdapterResult, AssignmentRecord
from app.ingest.quarantine import exception_warning
from app.ingest.raw_loader import (
    drop_empty,
    load_csv_bytes,
    load_path,
    load_xlsx_bytes,
    normalize_width,
)


def _rows_from(data: bytes | None, path: str | Path | None) -> list[list[str]]:
    if path is not None:
        return normalize_width(drop_empty(load_path(path)))
    assert data is not None
    # try xlsx magic first
    if data[:4] == b"PK\x03\x04":
        return normalize_width(drop_empty(load_xlsx_bytes(data)))
    return normalize_width(drop_empty(load_csv_bytes(data)))


def ingest(
    *,
    path: str | Path | None = None,
    data: bytes | None = None,
    source_file: str | None = None,
) -> AdapterResult:
    """Ingest one upload. Pass path OR (data, source_file)."""
    src = str(path) if path is not None else (source_file or "upload")
    try:
        rows = _rows_from(data, path)
    except Exception as exc:
        from app.ingest.models import AdapterResult
        r = AdapterResult(event="upload", source_file=src)
        r.warnings.append(exception_warning(exc, src))
        r.confidence = 0.0
        return r

    result = generic.adapt(rows, src)
    # dedupe volunteers; rewrite assignment keys from placeholders
    name_placeholder_to_key: dict[str, str] = {}
    deduped, merge_warnings = dedupe(result.volunteers)
    for v in deduped:
        from app.ingest._text import slugify
        ph = "pending:" + slugify(f"{v.last_name or ''} {v.first_name or ''}")
        name_placeholder_to_key.setdefault(ph, v.key)
    result.volunteers = deduped
    result.warnings.extend(merge_warnings)
    rewritten: list[AssignmentRecord] = []
    for a in result.assignments:
        vk = name_placeholder_to_key.get(a.volunteer_key, a.volunteer_key)
        rewritten.append(AssignmentRecord(shift_key=a.shift_key, volunteer_key=vk))
    result.assignments = rewritten
    return result


def ingest_many(paths: list[str | Path | tuple[str, bytes]]) -> AdapterResult:
    """Ingest N files (paths, or (name, bytes) uploads) and merge into one AdapterResult."""
    from app.ingest.models import AdapterResult
    merged = AdapterResult(event="merged", source_file="multi")
    all_vols = []
    seen_shift_keys: set[str] = set()
    per_source: dict[str, dict] = {}
    for p in paths:
        r = ingest(data=p[1], source_file=p[0]) if isinstance(p, tuple) else ingest(path=p)
        merged.warnings.extend(r.warnings)
        all_vols.extend(r.volunteers)
        for s in r.shifts:
            if s.key not in seen_shift_keys:
                merged.shifts.append(s)
                seen_shift_keys.add(s.key)
        merged.assignments.extend(r.assignments)
        per_source[r.source_file] = {
            "event": r.event,
            "confidence": r.confidence,
            "column_picks": r.metadata.get("column_picks", {}),
            "header_row_index": r.metadata.get("header_row_index"),
            "preamble": r.metadata.get("preamble", []),
        }
    merged.metadata["per_source"] = per_source
    deduped, w = dedupe(all_vols)
    merged.volunteers = deduped
    merged.warnings.extend(w)
    # recompute assignment keys
    by_name_key: dict[str, str] = {}
    from app.ingest._text import slugify
    for v in deduped:
        ph = "pending:" + slugify(f"{v.last_name or ''} {v.first_name or ''}")
        by_name_key.setdefault(ph, v.key)
    merged.assignments = [
        AssignmentRecord(shift_key=a.shift_key,
                         volunteer_key=by_name_key.get(a.volunteer_key, a.volunteer_key))
        for a in merged.assignments
    ]
    total = sum(1 for _ in merged.volunteers)
    clean = sum(1 for v in merged.volunteers if v.phone_e164 or v.email)
    merged.confidence = (clean / total) if total else 0.0
    return merged
