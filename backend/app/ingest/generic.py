"""Generic adapter driven by the sniffer. Works on any CSV / XLSX."""
from __future__ import annotations

import re
from datetime import date, datetime, time, timedelta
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
    find_date,
    first_name_first,
    is_month_first,
    parse_availability,
    parse_clock,
    parse_email,
    parse_headcount,
    parse_name,
    parse_phone,
    parse_time_range,
    split_people,
)
from app.ingest.parsers.date import NO_YEAR
from app.ingest.sniffer import ColumnPick, _content_score, _word_list, detect_header_row, pick_columns


def _get(row: list[str], picks: dict[str, ColumnPick], field: str) -> str:
    if field not in picks:
        return ""
    ci = picks[field].index
    return row[ci] if ci < len(row) else ""


def _event_from_filename(source_file: str) -> str:
    return slugify(Path(source_file).stem) or "upload"


def _shift_key(event: str, room: str | None, task: str | None, *when: object) -> str:
    return "shift:" + slugify(" ".join(str(x or "") for x in (event, room, task, *when)))


_TOTAL = re.compile(r"(?:sub)?total\b|итого\b|всего\b|suma\b")
_WEEKDAY = re.compile(r"(?:luni|marti|miercuri|joi|vineri|sambata|duminica|(?:mon|tues|wednes|thurs|fri|satur|sun)day"
                      r"|понедельник|вторник|среда|четверг|пятница|суббота|воскресенье)\b")
# "Actualizat la 12.12.2026" dates the file, not the shifts.
_FILE_DATE = re.compile(r"actualiz|updated|обновл|termen|deadline|pana (?:la|pe)|до \d|creat|export")


def _is_heading(text: str) -> bool:
    folded = fold(text)
    return bool(_WEEKDAY.match(folded) or _word_list("not_people").match(folded)
                or folded.endswith(":") or find_date(text)[0])


def _title_date(lines: list[str]) -> date | None:
    """The one date in the lines above the table."""
    found = {d for line in lines if not _FILE_DATE.search(fold(line)) and (d := find_date(line)[0])}
    return found.pop() if len(found) == 1 else None


def _settle_names(picks: dict[str, ColumnPick], rows: list[list[str]]) -> None:
    """"Nume" is the whole name, unless a column for the first name sits next
    to it. "Имя" next to "Фамилия" is the first name."""
    if "name" not in picks or not ({"first_name", "last_name"} & picks.keys()):
        return
    if {"first_name", "last_name"} <= picks.keys():
        del picks["name"]
        return
    part = "first_name" if "first_name" in picks else "last_name"
    pairs = [(fold(_get(r, picks, "name")), fold(_get(r, picks, part))) for r in rows]
    pairs = [(whole, p) for whole, p in pairs if whole and p]
    if pairs and sum(p in whole for whole, p in pairs) * 2 > len(pairs):
        del picks[part]
    else:
        picks["last_name" if part == "first_name" else "first_name"] = picks.pop("name")


def _samples(rows: list[list[str]], ci: int, n: int = 3) -> list[str]:
    """The first different values of a column, for the preview."""
    out: list[str] = []
    for r in rows:
        value = r[ci].strip()[:60] if ci < len(r) else ""
        if value and value not in out:
            out.append(value)
            if len(out) == n:
                break
    return out


def _read_age(raw: str) -> int | None:
    m = re.fullmatch(r"(\d{1,2})(?:\.0+)?(?:\s*(?:de\s+)?(?:ani|years?( old)?|лет|года?))?", fold(raw))
    return int(m[1]) if m and int(m[1]) >= 5 else None


def adapt(rows: list[list[str]], source_file: str, *, sheet: str = "", title: str = "",
          numbers: list[int] | None = None) -> AdapterResult:
    """One table. `sheet` is set when the file has several, `title` is the
    sheet's name, `numbers` are the row numbers the organizer sees."""
    result = AdapterResult(
        event=_event_from_filename(source_file),
        source_file=source_file,
    )
    if not rows:
        result.warnings.append(Warning_("empty_file", "the file is empty", source_file=source_file))
        result.confidence = 0.0
        return result

    header_idx = detect_header_row(rows)
    header = rows[header_idx] if header_idx >= 0 else [""] * len(rows[0])
    data_rows = rows[header_idx + 1:]
    result.metadata["header_row_index"] = header_idx
    result.metadata["preamble"] = [r for r in rows[:max(header_idx, 0)] if any(c.strip() for c in r)]

    # Headings and gaps at the top say nothing about the columns.
    sample = [r for r in data_rows[:60] if len(rows[0]) < 3 or sum(map(bool, r)) > 1][:20] or data_rows[:20]
    picks = pick_columns(header, sample)

    # LLM fallback for fields the heuristic missed
    missing = [f for f in ("name", "phone", "email", "room", "task", "description",
                           "time_range", "headcount", "availability", "age")
               if f not in picks]
    extra = map_unknown_columns(header, sample, missing, picks)
    for f, ci in extra.items():
        picks[f] = ColumnPick(index=ci, score=0.5, header=header[ci] if ci < len(header) else "",
                              method="llm")
    _settle_names(picks, sample)

    result.metadata["column_picks"] = {
        f: {"index": p.index, "header": p.header, "score": round(p.score, 2),
            "method": p.method, "samples": _samples(data_rows, p.index)}
        for f, p in picks.items()
    }
    used = {p.index for p in picks.values()}
    result.metadata["ignored_columns"] = [
        {"index": ci, "header": h} for ci, h in enumerate(header)
        if ci not in used and (h or _samples(data_rows, ci, 1))]

    def warn(kind: str, message: str, i: int | None = None, column: str | None = None, raw: str | None = None) -> None:
        row = numbers[header_idx + 1 + i] if numbers and i is not None else None
        result.warnings.append(Warning_(
            kind, f"row {row}: {message}" if row else message,
            source_file=source_file, row_index=i, column=column, raw=raw))

    # if nothing recognisable, bail with a warning
    named = bool({"name", "first_name", "last_name"} & picks.keys())
    # A schedule sheet has no people column, only times plus a task or room.
    shifts_only = (not named and bool({"time_range", "start_time"} & picks.keys())
                   and bool({"task", "room"} & picks.keys()))
    if not named and not shifts_only:
        warn("no_mapping", "no column mapped to 'name'; file needs manual mapping")
        result.confidence = 0.0
        return result
    if not data_rows:
        warn("empty_file", "the file has a header but no rows")
    if any(p.method == "content" and p.header for p in picks.values()):
        warn("guessed_column", "a column was recognised by its contents, not its name, check the result")

    taken = {p.index for p in picks.values()}
    if "name" in picks and picks["name"].method == "content" and any(
            _content_score([r[ci] for r in sample], "name") >= 0.75
            for ci in range(min(len(header), 50)) if ci not in taken and not _word_list("ignore").search(fold(header[ci]))):
        warn("more_names", "several columns hold names, only one of them was read")

    first_first = "name" in picks and first_name_first(picks["name"].header)
    month_first = "date" in picks and is_month_first([_get(r, picks, "date") for r in data_rows])
    heading, day = "", _title_date([title] + [c for r in result.metadata["preamble"] for c in r if c])
    makes_shifts = bool({"room", "task", "time_range", "start_time"} & picks.keys())
    if day and makes_shifts and "date" not in picks:
        warn("title_date", "the date above the table was used for its shifts")
    elif sheet and makes_shifts:
        heading = sheet   # Saturday's sheet and Sunday's hold different shifts
    people = 0

    clean_rows = 0
    total_rows = 0

    # stable shift index per unique (room, task, time) combination seen
    shift_by_key: dict[str, ShiftRecord] = {}

    for i, row in enumerate(data_rows):
        filled = [c for c in row if c.strip()]
        if not filled or _TOTAL.match(fold(filled[0])):
            continue
        if len(filled) == 1 and len(picks) > 1 and _is_heading(filled[0]):
            found = find_date(filled[0], month_first)[0]
            if found:
                heading, day = filled[0] if found.year == NO_YEAR else "", found
            else:
                heading = filled[0]
                warn("heading_row", "read as a heading, not a person", i, raw=filled[0])
            continue
        total_rows += 1
        before = len(result.warnings)
        try:
            # people
            if "name" in picks:
                raw_name = _get(row, picks, "name")
                names, left_out = split_people(raw_name)
                if left_out:
                    warn("name_part", "part of the name cell was not understood", i, "name", raw_name)
                who = [(*parse_name(n, first_first).value, own) for n, own in names if re.search(r"[^\W\d_]", n)
                       and not _word_list("not_people").match(fold(n))]
            else:
                raw_name = " ".join(_get(row, picks, f) for f in ("last_name", "first_name")).strip()
                who = [(_get(row, picks, "last_name").strip() or None,
                        _get(row, picks, "first_name").strip() or None, "")] if raw_name else []

            def read(field: str, parser):
                raw = _get(row, picks, field)
                parsed = parser(raw)
                if parsed.warning:
                    warn(parsed.warning.kind, parsed.warning.message, i, field, raw)
                return parsed.value, raw

            phone, raw_phone = read("phone", parse_phone)
            email, _ = read("email", parse_email)
            slots, raw_avail = read("availability", parse_availability)
            raw_age = _get(row, picks, "age")
            age = _read_age(raw_age) if raw_age else None
            if raw_age and age is None:
                warn("unparsed_age", "age not understood, left empty", i, "age", raw_age)
            if len(who) > 1 and (phone or email):
                # Whose it is, the sheet doesn't say.
                warn("shared_row", "several people share a phone or email cell, it was left out", i)
                phone = email = None
                raw_phone = ""

            keys = []
            for last, first, own in who:
                people += 1
                v = VolunteerRecord(
                    first_name=first,
                    last_name=last,
                    phone_e164=phone or (parse_phone(own).value if own else None),
                    phone_raw=raw_phone or own or None,
                    email=email,
                    age=age,
                    availability=list(slots or []),
                    availability_raw=raw_avail or None,
                    source_files=[source_file],
                    # rewritten by dedupe; a name would mix up two namesakes
                    key=f"{sheet}:{people}",
                )
                result.volunteers.append(v)
                keys.append(v.key)

            # shift
            raw_time = _get(row, picks, "time_range")
            raw_room = _get(row, picks, "room").strip() or None
            raw_task = _get(row, picks, "task").strip() or None
            raw_desc = _get(row, picks, "description").strip() or None
            start = end = None
            if raw_start := _get(row, picks, "start_time"):
                raw_end = _get(row, picks, "end_time")
                start, end = parse_clock(raw_start), parse_clock(raw_end)
                if start is None:
                    warn("unparsed_time", "time not understood, left empty", i, "start_time", raw_start)
                elif end is None:
                    warn("no_end_time", "no end time, only the start was kept", i, "end_time", raw_end)
            else:
                span, _ = read("time_range", parse_time_range)
                start, end = span or (None, None)
            on = day
            if raw_date := _get(row, picks, "date"):
                on = find_date(raw_date, month_first)[0]
                if on is None and _WEEKDAY.match(fold(raw_date)):
                    warn("no_full_date", "no full date, so the day of the event is used", i, "date", raw_date)
                elif on is None:
                    warn("unparsed_date", "date not understood, left empty", i, "date", raw_date)
            elif start:
                on = find_date(raw_start or raw_time)[0] or on
            if on and on.year == NO_YEAR:
                warn("no_full_date", "no year in the date, so the year of the event is used", i)

            if raw_room or raw_task or start:
                starts_at = _at(on, start)
                ends_at = _at(on, end)
                if on and on.year != NO_YEAR and starts_at and ends_at and ends_at <= starts_at:
                    ends_at += timedelta(days=1)
                if on and not start:
                    warn("no_time", "a date without a time, so the shift has no time", i)
                # What tells two undated shifts apart goes into the key, and
                # into the description so the organizer sees it too.
                undated = raw_date if on is None and raw_date else heading if on is None else "" if start else str(on)
                sk = _shift_key(result.event, raw_room, raw_task, starts_at, undated)
                if sk in shift_by_key and shift_by_key[sk].ends_at != ends_at:   # 9-12 and 9-14
                    sk += f"-until-{ends_at:%H-%M}" if ends_at else "-open"
                hc, _ = read("headcount", parse_headcount)
                lo, hi = hc or (None, None)
                lo, hi = max(lo, 1) if lo is not None else None, hi or None
                shift = shift_by_key.get(sk)
                if shift is None:
                    shift = ShiftRecord(
                        event=result.event, room=raw_room, task=raw_task,
                        description=raw_desc or undated or (
                            (raw_date or heading or None) if on and on.year == NO_YEAR else None),
                        starts_at=starts_at, ends_at=ends_at,
                        min_headcount=lo if lo is not None else 1,
                        max_headcount=hi,
                        key=sk, has_day=on is not None,
                    )
                    shift_by_key[sk] = shift
                else:
                    # tighten headcount if this row says more
                    if lo is not None and lo > shift.min_headcount:
                        shift.min_headcount = lo
                    if hi is not None and (shift.max_headcount is None or hi > shift.max_headcount):
                        shift.max_headcount = hi
                result.assignments += [AssignmentRecord(shift_key=sk, volunteer_key=k) for k in keys]
            elif not who and not shifts_only:
                warn("missing_name", "no name, the row was skipped", i, "name")

            # "clean" row = mapped fields all parsed without warnings
            if len(result.warnings) == before:
                clean_rows += 1

        except Exception as exc:  # pragma: no cover
            warn("exception", f"{type(exc).__name__}: {exc}", i)

    result.shifts = list(shift_by_key.values())
    result.confidence = (clean_rows / total_rows) if total_rows else 0.0
    return result


def _at(on: date | None, t: time | None) -> datetime | None:
    # Without a date, use the unix epoch as a sentinel so the shift still has
    # an ordered starts_at; the DB layer replaces this with the real event
    # date when it has one.
    return datetime.combine(on or date(NO_YEAR, 1, 1), t) if t else None
