"""Merge rows that are the same person. Never merge two people into one."""
from __future__ import annotations

from rapidfuzz import fuzz

from app.ingest._text import fold, slugify
from app.ingest.models import VolunteerRecord, Warning_


def _full_name(v: VolunteerRecord) -> str:
    return " ".join(p for p in (v.last_name or "", v.first_name or "") if p)


def canonical_key(v: VolunteerRecord) -> str:
    if v.phone_e164:
        return f"phone:{v.phone_e164}"
    if v.email:
        return f"email:{v.email.strip().lower()}"
    s = slugify(_full_name(v))
    return f"name:{s}" if s else "name:_unknown"


def _words(v: VolunteerRecord) -> list[str]:
    return sorted(fold(_full_name(v)).replace("-", " ").split())


def _same_name(a: list[str], b: list[str]) -> bool:
    """The same words in any order, some left out, or a typo apart."""
    short, long = sorted((a, b), key=len)
    return all(any(fuzz.ratio(x, y) >= 85 for y in long) for x in short)


def merge_two(a: VolunteerRecord, b: VolunteerRecord) -> tuple[VolunteerRecord, list[Warning_]]:
    """b's details fill the gaps in a. Where both say something, a stays."""
    wa, wb = _words(a), _words(b)
    # Both names together or neither: mixed, they can make "Rusu Rusu".
    named = b if len(wb) > len(wa) else a
    warnings = [
        Warning_("merge_conflict", "the same person twice with different details, the first were kept",
                 raw=f"{x} | {y}", column=field)
        for field, x, y in (("name", " ".join(wa), " ".join(wb)), ("phone", a.phone_e164, b.phone_e164),
                            ("email", a.email, b.email), ("age", a.age, b.age))
        if x and y and x != y and not (field == "name" and (set(wa) <= set(wb) or set(wb) <= set(wa)))
    ]
    return VolunteerRecord(
        first_name=named.first_name,
        last_name=named.last_name,
        phone_e164=a.phone_e164 or b.phone_e164,
        phone_raw=a.phone_raw or b.phone_raw,
        email=a.email or b.email,
        age=a.age if a.age is not None else b.age,
        availability=list({(s.weekday, s.start, s.end): s
                          for s in a.availability + b.availability}.values()),
        availability_raw=max(a.availability_raw, b.availability_raw, key=len)
        if a.availability_raw and b.availability_raw else a.availability_raw or b.availability_raw,
        source_files=sorted(set(a.source_files) | set(b.source_files)),
        key=a.key or b.key,
    ), warnings


def dedupe(records: list[VolunteerRecord]) -> tuple[list[VolunteerRecord], list[Warning_], dict[str, str]]:
    """(people, warnings, {key a record came with: key of the person it became})."""
    people: list[VolunteerRecord] = []
    words: list[list[str]] = []
    by: dict[tuple[str, str], dict[int, None]] = {}   # ordered sets: a name can repeat thousands of times
    became: dict[str, int] = {}
    warnings: list[Warning_] = []

    # Rows with a phone or an email first: a bare name can then join the one
    # person it fits.
    for v in sorted(records, key=lambda v: not (v.phone_e164 or v.email)):
        mine = _words(v)
        name = " ".join(mine)
        contacts = [c for c in (("phone", v.phone_e164), ("email", v.email)) if c[1]]
        match = next((i for c in contacts for i in by.get(c, ()) if _same_name(words[i], mine)), None)
        namesakes = by.get(("name", name), {})
        if match is None and not contacts and len(namesakes) == 1:
            match = next(iter(namesakes))
        if match is None:
            if any(c in by for c in contacts):
                warnings.append(Warning_("shared_contact", "two people with the same phone or email, check them"))
            if namesakes:
                warnings.append(Warning_("same_name", "two people with the same name, check them"))
            match = len(people)
            people.append(v)
            words.append(mine)
        else:
            people[match], w = merge_two(people[match], v)
            words[match] = _words(people[match])
            warnings.extend(w)
        for entry in (*contacts, ("name", name)):
            by.setdefault(entry, {})[match] = None
        became[v.key] = match

    taken: set[str] = set()
    for v in people:
        key = canonical_key(v)
        if key in taken:   # a phone shared by a family
            key = f"{key}:{slugify(_full_name(v))}"
        while key in taken:
            key += "-2"
        taken.add(key)
        v.key = key
    return people, warnings, {old: people[i].key for old, i in became.items()}
