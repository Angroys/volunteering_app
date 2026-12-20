"""Smoke-tests over the five Tekwill CSVs. These are back-compat fixtures."""
from pathlib import Path

from app.ingest.pipeline import ingest, ingest_many

DATA = Path(__file__).parent.parent.parent / "data" / "tekwill"


def test_ture_2026_full_mapping():
    r = ingest(path=DATA / "ture_2026.csv")
    picks = r.metadata["column_picks"]
    assert {"name", "phone", "room", "time_range", "headcount"} <= picks.keys()
    assert r.confidence >= 0.8
    assert len(r.volunteers) >= 5
    assert len(r.shifts) >= 5


def test_ture_2025_01_coordinator_vs_name():
    r = ingest(path=DATA / "ture_2025_01.csv")
    picks = r.metadata["column_picks"]
    assert picks["name"]["header"] == "Nume Prenume"
    assert picks["coordinator"]["header"] == "Responsabil Voluntari"


def test_voluntari_roster_minimum():
    r = ingest(path=DATA / "voluntari_2025_06.csv")
    assert r.confidence == 1.0
    assert len(r.volunteers) >= 20
    assert all(v.last_name for v in r.volunteers)


def test_merge_many_dedupes():
    paths = sorted(DATA.glob("*.csv"))
    merged = ingest_many(paths)
    # total volunteers < sum across files thanks to name-folding dedupe
    assert merged.volunteers
    # phone-having volunteers always merge into one record
    by_phone = {}
    for v in merged.volunteers:
        if v.phone_e164:
            by_phone.setdefault(v.phone_e164, []).append(v)
    assert all(len(group) == 1 for group in by_phone.values())


def test_availability_keeps_stated_hours():
    from app.ingest.parsers import parse_availability

    def slots(text):
        return [(s.weekday, f"{s.start:%H:%M}", f"{s.end:%H:%M}") for s in parse_availability(text).value]

    assert slots("sâmbătă 8-12") == [(5, "08:00", "12:00")]
    assert slots("sambata 10:30 - 14, duminica 9-12") == [(5, "10:30", "14:00"), (6, "09:00", "12:00")]
    assert slots("sambata si duminica 9-13") == [(5, "09:00", "13:00"), (6, "09:00", "13:00")]
    assert slots("sambata, duminica 9-13") == [(5, "09:00", "13:00"), (6, "09:00", "13:00")]
    assert slots("14-18") == [(-1, "14:00", "18:00")]
    assert slots("sambata") == [(5, "08:00", "21:00")]
    assert slots("sambata dimineata") == [(5, "08:00", "12:00")]
    assert slots("sambata 19-20 dec") == [(5, "08:00", "21:00")]
    assert slots("poate") == []
