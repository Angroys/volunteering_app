from __future__ import annotations

import re

from app.ingest._text import fold
from app.ingest.models import ParsedField, Warning_

_FIRST = re.compile(r"prenume\w*|first|given|имя|имени")
_LAST = re.compile(r"\bnume\w*|last|surname|family|фамили\w*")
_PHONE = re.compile(r"[+(]?\d[\d ()./-]{6,}\d")


def first_name_first(header: str) -> bool:
    """True for "Prenume Nume" or "Имя и фамилия". Other sheets here write the
    last name first ("Iosip Irina")."""
    h = fold(header)
    a, b = _FIRST.search(h), _LAST.search(h)
    return bool(a and b and a.start() < b.start())


def parse_name(raw: str, first_first: bool = False) -> ParsedField:
    """value=(last, first)."""
    parts = [p for p in (raw or "").replace(",", " ").split() if p]
    if not parts:
        return ParsedField((None, None), raw,
                           Warning_("missing_name", "no name, the row was skipped", raw=raw))
    if len(parts) == 1:
        return ParsedField((parts[0], None), raw)
    # RUSU Ana / Ana RUSU: capitals mark the last name.
    caps = [len(p) > 1 and p.isupper() for p in parts]
    if sum(caps) == 1 and (caps[0] or caps[-1]):
        first_first = caps[-1]
    if first_first:
        return ParsedField((parts[-1], " ".join(parts[:-1])), raw)
    return ParsedField((parts[0], " ".join(parts[1:])), raw)


def split_people(raw: str) -> tuple[list[tuple[str, str]], bool]:
    """([(name, phone typed next to it)], whether part of the cell was left out)."""
    if not re.search(r"[\d,;\n/&+()]|\s(?:și|si|and|и|[-–—])\s", raw):
        return [(raw, "")], False   # one plain name, as almost always
    text = re.sub(r"\([^)\d]*\)", " ", raw)
    # Out of the way first: phones hold the same signs that separate people.
    phones: list[str] = []
    text = _PHONE.sub(lambda m: phones.append(m[0]) or f" \0{len(phones) - 1}\0 ", text)
    out: list[tuple[str, str]] = []
    left_out = False
    for chunk in re.split(r"[;\n/&+]|\s(?:și|si|and|и)\s", text):
        pieces = [p for p in (p.strip() for p in chunk.split(",")) if p]
        names = [re.sub(r"\0\d+\0", " ", p).strip() for p in pieces]
        if len(pieces) == 2 and all(names) and len(names[0].split()) == 1:
            pieces = [" ".join(pieces)]                    # "Rusu, Ana" is one person
        elif len(pieces) == 2 and len(names[1].split()) == 1:
            left_out, pieces = True, pieces[:1]            # "Rusu Ana, coordonator"
        for p in pieces:
            own = [phones[int(i)] for i in re.findall(r"\0(\d+)\0", p)]
            name = re.sub(r"\0\d+\0|[()]", " ", p)
            if short := re.search(r"\d[\d .:-]*", name):   # "Popa Ion 5512", "Ana 14:00"
                left_out, name = True, name[:short.start()]
            if note := re.search(r"\s[-–—]\s+(?=[^\W\d_])", name):   # "Popa Ion - vine târziu", but not "Popa - Rusu Ana"
                if name[note.end()].islower():
                    left_out, name = True, name[:note.start()]
            name = " ".join(name.strip(" .-–:").split())
            if re.search(r"[^\W\d_]", name):
                out.append((name, own[0] if len(own) == 1 else ""))
            elif own and out and not out[-1][1]:
                out[-1] = (out[-1][0], own[0])             # the number on its own line
    return out, left_out
