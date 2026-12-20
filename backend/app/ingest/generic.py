"""Generic adapter driven by the sniffer. Works on any CSV / XLSX."""
from __future__ import annotations

from datetime import datetime, time
from pathlib import Path

from app.ingest._text import fold, slugify
from app.ingest.llm_mapper import map_unknown_columns
from app.ingest.models import (
    AdapterResult,
    AssignmentRecord,
    ShiftRecord,
    VolunteerRecord,
    Warning_,
)
from app.ingest.parsers import (
    parse_availability,
    parse_headcount,
    parse_name,
    parse_phone,
    parse_time_range,
)
from app.ingest.sniffer import ColumnPick, detect_header_row, pick_columns


REQUIRED_FIELDS = {"name"}  # minimum to accept a row


def _get(row: list[str], picks: dict[str, ColumnPick], field: str) -> str:
    if field not in picks:
        return ""
    ci = picks[field].index
    return row[ci] if ci < len(row) else ""


def _event_from_filename(source_file: str) -> str:
    return slugify(Path(source_file).stem) or "upload"


def _shift_key(event: str, room: str | None, task: str | None,
               starts_at: datetime | None) -> str:
    return "shift:" + slugify(f"{event} {room or ''} {task or ''} {starts_at or ''}")


def adapt(rows: list[list[str]], source_file: str) -> AdapterResult:
    result = AdapterResult(
        event=_event_from_filename(source_file),
        source_file=source_file,
    )
    if not rows:
        result.warnings.append(Warning_("empty_file", "no rows", source_file=source_file))
        result.confidence = 0.0
        return result

    header_idx = detect_header_row(rows)
    header = rows[header_idx]
    data_rows = rows[header_idx + 1:]
    result.metadata["header_row_index"] = header_idx
    result.metadata["preamble"] = [r for r in rows[:header_idx] if any(c.strip() for c in r)]

    sample = data_rows[:20]
    picks = pick_columns(header, sample)

    # LLM fallback for fields the heuristic missed
    missing = [f for f in ("name", "phone", "email", "room", "task", "description",
                           "time_range", "headcount", "availability", "age")
               if f not in picks]
    extra = map_unknown_columns(header, sample, missing, picks)
    for f, ci in extra.items():
        picks[f] = ColumnPick(index=ci, score=0.5, header=header[ci] if ci < len(header) else "",
                              method="llm")

    result.metadata["column_picks"] = {
        f: {"index": p.index, "header": p.header, "score": round(p.score, 2),
            "method": p.method}
        for f, p in picks.items()
    }

    # if nothing recognisable, bail with a warning
    # A schedule sheet has no people column, only times plus a task or room.
    shifts_only = "name" not in picks and "time_range" in picks and ("task" in picks or "room" in picks)
    if "name" not in picks and not shifts_only:
        result.warnings.append(Warning_(
            "no_mapping",
            "no column mapped to 'name'; file needs manual mapping",
            source_file=source_file,
        ))
        result.confidence = 0.0
        return result

    clean_rows = 0
    total_rows = 0

    # stable shift index per unique (room, task, time) combination seen
    shift_by_key: dict[str, ShiftRecord] = {}

    for i, row in enumerate(data_rows):
        if not any(c.strip() for c in row):
            continue
        total_rows += 1
        try:
            raw_name = _get(row, picks, "name")
            name_pf = parse_name(raw_name)
            if name_pf.warning and not shifts_only:
                result.warnings.append(_attach(name_pf.warning, source_file, i, "name"))
            last, first = name_pf.value or (None, None)

            raw_phone = _get(row, picks, "phone")
            phone_pf = parse_phone(raw_phone)
            if phone_pf.warning:
                result.warnings.append(_attach(phone_pf.warning, source_file, i, "phone"))

            raw_email = _get(row, picks, "email")
            email = raw_email.strip().lower() or None

            raw_avail = _get(row, picks, "availability")
            avail_pf = parse_availability(raw_avail)
            if avail_pf.warning:
                result.warnings.append(_attach(avail_pf.warning, source_file, i, "availability"))

            raw_age = _get(row, picks, "age")
            age_val: int | None = None
            if raw_age.strip().isdigit():
                age_val = int(raw_age.strip())

            v = VolunteerRecord(
                first_name=first,
                last_name=last,
                phone_e164=phone_pf.value,
                phone_raw=phone_pf.raw or None,
                email=email,
                age=age_val,
                availability=list(avail_pf.value or []),
                availability_raw=raw_avail or None,
                source_files=[source_file],
            )
            if v.last_name or v.first_name:
                result.volunteers.append(v)

            # shift
            raw_time = _get(row, picks, "time_range")
            raw_room = _get(row, picks, "room").strip() or None
            raw_task = _get(row, picks, "task").strip() or None
            raw_desc = _get(row, picks, "description").strip() or None
            raw_hc = _get(row, picks, "headcount")
            time_pf = parse_time_range(raw_time)
            if time_pf.warning:
                result.warnings.append(_attach(time_pf.warning, source_file, i, "time_range"))
            hc_pf = parse_headcount(raw_hc)
            if hc_pf.warning:
                result.warnings.append(_attach(hc_pf.warning, source_file, i, "headcount"))
            lo, hi = hc_pf.value if hc_pf.value else (None, None)

            if raw_room or raw_task or time_pf.value:
                starts_at = ends_at = None
                if time_pf.value:
                    st, en = time_pf.value
                    # No date on sheet: leave date part as today's date sentinel? keep None
                    starts_at = _attach_time(st)
                    ends_at = _attach_time(en)
                sk = _shift_key(result.event, raw_room, raw_task, starts_at)
                shift = shift_by_key.get(sk)
                if shift is None:
                    shift = ShiftRecord(
                        event=result.event, room=raw_room, task=raw_task,
                        description=raw_desc,
                        starts_at=starts_at, ends_at=ends_at,
                        min_headcount=lo if lo is not None else 1,
                        max_headcount=hi,
                        key=sk,
                    )
                    shift_by_key[sk] = shift
                else:
                    # tighten headcount if this row says more
                    if lo is not None and lo > shift.min_headcount:
                        shift.min_headcount = lo
                    if hi is not None and (shift.max_headcount is None or hi > shift.max_headcount):
                        shift.max_headcount = hi
                if v.last_name or v.first_name:
                    # defer canonical volunteer key to dedupe; use a placeholder
                    result.assignments.append(AssignmentRecord(
                        shift_key=sk,
                        volunteer_key="pending:" + slugify(f"{last or ''} {first or ''}"),
                    ))

            # "clean" row = mapped fields all parsed without warnings
            row_warnings = [w for w in (None if shifts_only else name_pf.warning, phone_pf.warning,
                                        time_pf.warning, hc_pf.warning,
                                        avail_pf.warning) if w is not None]
            if (v.last_name or v.first_name or shifts_only) and not row_warnings:
                clean_rows += 1

        except Exception as exc:  # pragma: no cover
            result.warnings.append(Warning_(
                "exception", f"{type(exc).__name__}: {exc}",
                source_file=source_file, row_index=i,
            ))

    result.shifts = list(shift_by_key.values())
    result.confidence = (clean_rows / total_rows) if total_rows else 0.0
    return result


def _attach(w: Warning_, source_file: str, i: int, col: str) -> Warning_:
    return Warning_(
        kind=w.kind, message=w.message, source_file=source_file,
        row_index=i, column=col, raw=w.raw,
    )


def _attach_time(t: time) -> datetime:
    # No date in these sheets. Use the unix epoch as a sentinel date so the
    # shift still has an ordered starts_at; the DB layer replaces this with
    # the real event date when it has one.
    return datetime(1970, 1, 1, t.hour, t.minute, 0)
