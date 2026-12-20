"""Canonical dataclasses the rest of the app consumes."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, time
from typing import Any


@dataclass(slots=True)
class Warning_:
    """One issue the ingestor noticed. Never raised, always returned."""
    kind: str           # "unparsed_phone", "missing_name", "merge_conflict", "exception", ...
    message: str
    source_file: str | None = None
    row_index: int | None = None  # 0-based data row, header excluded
    column: str | None = None
    raw: str | None = None


@dataclass(slots=True)
class ParsedField:
    """What a parser returns. value is None when raw could not be typed."""
    value: Any
    raw: str
    warning: Warning_ | None = None


@dataclass(slots=True)
class Slot:
    weekday: int          # 0=Mon .. 6=Sun, -1 = any day
    start: time
    end: time


@dataclass(slots=True)
class VolunteerRecord:
    first_name: str | None
    last_name: str | None
    phone_e164: str | None = None
    phone_raw: str | None = None
    email: str | None = None
    age: int | None = None
    availability: list[Slot] = field(default_factory=list)
    availability_raw: str | None = None
    source_files: list[str] = field(default_factory=list)
    key: str = ""  # canonical dedupe key, filled by dedupe


@dataclass(slots=True)
class ShiftRecord:
    event: str
    room: str | None
    task: str | None
    description: str | None
    starts_at: datetime | None
    ends_at: datetime | None
    min_headcount: int
    max_headcount: int | None
    key: str = ""  # stable hash of (event, room, task, starts_at), filled by adapter
    has_day: bool = False  # the sheet gave a day; with the year 1970 only the year is missing


@dataclass(slots=True)
class AssignmentRecord:
    shift_key: str
    volunteer_key: str


@dataclass(slots=True)
class AdapterResult:
    event: str
    source_file: str
    volunteers: list[VolunteerRecord] = field(default_factory=list)
    shifts: list[ShiftRecord] = field(default_factory=list)
    assignments: list[AssignmentRecord] = field(default_factory=list)
    warnings: list[Warning_] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)
    confidence: float = 1.0  # share of rows where required fields parsed clean
