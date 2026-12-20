"""The import steps in main.py that need no database. All people are made up."""
from datetime import date, datetime

from app.api.main import _parse_uploads, _preview_details, _rekey, _set_day
from app.ingest.models import ShiftRecord, VolunteerRecord
from app.ingest.pipeline import ingest_many


class Upload:
    """What _parse_uploads needs from an UploadFile."""
    def __init__(self, name, text):
        import io
        self.filename, self.file = name, io.BytesIO(text.encode())


def person(key, email):
    return VolunteerRecord(first_name=key, last_name="Test", email=email, key=key)


def shift(starts_at, ends_at=None, has_day=True):
    return ShiftRecord("e", None, "Info", None, starts_at, ends_at, 1, None, has_day=has_day)


def test_shared_email_is_not_rekeyed():
    known = {"family@example.com": "h1:aa", "solo@example.com": "h1:bb"}
    people = [person("a", "family@example.com"), person("b", " Family@Example.com "),
              person("c", "Solo@example.com"), person("d", "new@example.com"), person("e", None), person("f", None)]
    assert _rekey(people, known) == {"c": "h1:bb"}


def test_family_in_a_sheet_keeps_separate_keys():
    r = ingest_many([("a.csv", b"Name,Email\nAna Rusu,f@example.com\nIon Popa,f@example.com\n")])
    assert _rekey(r.volunteers, {"f@example.com": "h1:aa"}) == {}
    assert len({v.key for v in r.volunteers}) == 2


def set_day(s, first, last):
    _set_day(s, first, last)
    return s.starts_at, s.ends_at


def test_missing_year_comes_from_the_event():
    s = shift(datetime(1970, 12, 21, 9), datetime(1970, 12, 21, 12))
    assert set_day(s, date(2026, 12, 20), date(2026, 12, 22)) == (datetime(2026, 12, 21, 9), datetime(2026, 12, 21, 12))


def test_missing_year_over_new_year():
    first, last = date(2026, 12, 30), date(2027, 1, 2)
    assert set_day(shift(datetime(1970, 1, 1, 9)), first, last)[0] == datetime(2027, 1, 1, 9)
    assert set_day(shift(datetime(1970, 12, 28, 9)), first, last)[0] == datetime(2026, 12, 28, 9)
    night = shift(datetime(1970, 12, 31, 22), datetime(1970, 12, 31, 2))
    assert set_day(night, first, last) == (datetime(2026, 12, 31, 22), datetime(2027, 1, 1, 2))


def test_no_date_uses_the_event_day_and_full_dates_stay():
    first, last = date(2026, 12, 30), date(2027, 1, 2)
    assert set_day(shift(datetime(1970, 1, 1, 9), has_day=False), first, last)[0] == datetime(2026, 12, 30, 9)
    assert set_day(shift(datetime(2025, 5, 4, 9)), first, last)[0] == datetime(2025, 5, 4, 9)
    assert set_day(shift(None), first, last) == (None, None)


def test_first_of_january_in_a_sheet_is_not_a_missing_date():
    r = ingest_many([("a.csv", "Name,Task,Date,Time\nAna Rusu,Info,1 ianuarie,9:00-12:00\n"
                               "Ion Popa,Media,,9:00-12:00\n".encode())])
    for s in r.shifts:
        _set_day(s, date(2026, 12, 30), date(2027, 1, 2))
    assert {s.task: s.starts_at.date() for s in r.shifts} == {"Info": date(2027, 1, 1), "Media": date(2026, 12, 30)}


def test_preview_shows_columns_shifts_and_file_names():
    text = ("Nume Prenume,Telefon,Activitate,Sala,Ora,Nr voluntari,Alergii\n"
            "Ana Rusu,069111222,Info,101,9:00-12:00,1,nu\n"
            "Ion Popa,abc,Info,101,9:00-12:00,1,nu\n")
    r, summary = _parse_uploads(None, [Upload("ture.csv", text)], [])
    details = _preview_details(r)
    [f] = details["files"]
    [sheet] = f["sheets"]
    columns = {c["field"]: c for c in sheet["columns"]}
    assert f["name"] == "ture.csv" and columns["name"]["samples"] == ["Ana Rusu", "Ion Popa"]
    assert not columns["name"]["guessed"]
    assert [c["header"] for c in sheet["ignored"]] == ["Alergii"]
    assert details["first_shifts"] == [{"room": "101", "task": "Info", "day": None, "start": "09:00", "end": "12:00"}]
    assert summary["notes"][0]["args"] == ["Info", 2, 1] and summary["warnings"][0].startswith("Info: 2 people for 1 ")
    assert {"file": "ture.csv", "text": "row 3: phone number not understood, left empty", "args": []} in summary["notes"]


def test_preview_lists_the_sheets_of_a_workbook():
    import io

    import openpyxl
    wb = openpyxl.Workbook()
    wb.active.title = "Sat"
    wb.active.append(["Name", "Phone", ""])
    wb.active.append(["Ana Rusu", "069111222", "x"])
    other = wb.create_sheet("Sun")
    other.append(["Name", "Email"])
    other.append(["Ion Popa", "ion@example.com"])
    out = io.BytesIO()
    wb.save(out)
    [f] = _preview_details(ingest_many([("w.xlsx", out.getvalue())]))["files"]
    assert [s["title"] for s in f["sheets"]] == ["Sat", "Sun"]
    assert [c["index"] for c in f["sheets"][0]["ignored"]] == [2]


def test_unreadable_file_still_has_a_preview():
    r = ingest_many([("x.csv", b"%PDF-1.4")])
    assert _preview_details(r)["files"][0]["sheets"] == [{"title": "", "columns": [], "ignored": []}]
