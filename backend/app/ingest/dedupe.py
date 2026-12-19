"""Merge volunteers across uploads by phone, email or folded name."""
from __future__ import annotations

from app.ingest._text import fold, slugify
from app.ingest.models import VolunteerRecord, Warning_


def canonical_key(v: VolunteerRecord) -> str:
    if v.phone_e164:
        return f"phone:{v.phone_e164}"
    if v.email:
        return f"email:{v.email.strip().lower()}"
    full = " ".join(p for p in (v.last_name or "", v.first_name or "") if p)
    s = slugify(full)
    return f"name:{s}" if s else "name:_unknown"


def merge_two(a: VolunteerRecord, b: VolunteerRecord) -> tuple[VolunteerRecord, list[Warning_]]:
    warnings: list[Warning_] = []

    def pick(x: str | None, y: str | None, field: str) -> str | None:
        if not x:
            return y
        if not y:
            return x
        if fold(x) == fold(y):
            return x if len(x) >= len(y) else y
        warnings.append(Warning_(
            "merge_conflict",
            f"{field}: kept {x!r}, alt {y!r}",
            raw=f"{x} | {y}",
            column=field,
        ))
        return x if len(x) >= len(y) else y

    merged = VolunteerRecord(
        first_name=pick(a.first_name, b.first_name, "first_name"),
        last_name=pick(a.last_name, b.last_name, "last_name"),
        phone_e164=a.phone_e164 or b.phone_e164,
        phone_raw=a.phone_raw or b.phone_raw,
        email=a.email or b.email,
        age=a.age if a.age is not None else b.age,
        availability=list({(s.weekday, s.start, s.end): s
                          for s in a.availability + b.availability}.values()),
        availability_raw=pick(a.availability_raw, b.availability_raw, "availability"),
        source_files=sorted(set(a.source_files) | set(b.source_files)),
        key=a.key or b.key,
    )
    return merged, warnings


def dedupe(records: list[VolunteerRecord]) -> tuple[list[VolunteerRecord], list[Warning_]]:
    by_key: dict[str, VolunteerRecord] = {}
    warnings: list[Warning_] = []
    for v in records:
        k = canonical_key(v)
        v.key = k
        if k not in by_key:
            by_key[k] = v
            continue
        merged, w = merge_two(by_key[k], v)
        merged.key = k
        by_key[k] = merged
        warnings.extend(w)
    return list(by_key.values()), warnings
