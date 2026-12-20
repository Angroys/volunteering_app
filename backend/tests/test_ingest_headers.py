"""Columns Relay has no use for must not become rooms, tasks or times."""
import pytest

from app.ingest.generic import adapt
from app.ingest.sniffer import pick_columns


@pytest.mark.parametrize("header", ["Mărime tricou", "Mărimea tricoului", "T-shirt size", "Size", "Tricou", "Facultatea", "Alergii"])
def test_unrelated_column_is_ignored(header):
    rows = [["Ana Rusu", "069111222", "M"], ["Ion Popa", "069111333", "XL"], ["Eva Lungu", "069111444", "L"]]
    picks = pick_columns(["Nume Prenume", "Telefon", header], rows)
    assert sorted(picks) == ["name", "phone"]
    result = adapt([["Nume Prenume", "Telefon", header], *rows], "signups.csv")
    assert len(result.volunteers) == 3 and not result.shifts and not result.assignments


@pytest.mark.parametrize("header,field", [
    ("Sală", "room"), ("Sala / Loc", "room"), ("Locație", "room"), ("Nr. de contact", "phone"), ("Nr contact voluntar", "phone"),
    ("Responsabilități", "task"), ("Activitate", "task"), ("Funcție", "task"), ("Nr voluntari", "headcount"), ("Ora", "time_range"), ("Interval orar", "time_range"), ("Număr de persoane", "headcount"), ("E-mail", "email"), ("Disponibilitate", "availability"),
])
def test_known_headers_still_match(header, field):
    assert field in pick_columns(["Nume Prenume", header], [["Ana Rusu", "x"], ["Ion Popa", "y"]])


def _csv(*rows, sep=","):
    return "\n".join(sep.join(r) for r in rows)


def test_google_forms_timestamp_is_not_a_shift():
    from app.ingest.pipeline import ingest
    r = ingest(data=_csv(["Timestamp", "Nume Prenume", "Telefon"], ["12/20/2026 11:20:33", "Ana Rusu", "069111222"],
                         ["12/20/2026 11:25:01", "Ion Popa", "069111333"]).encode(), source_file="form.csv")
    assert len(r.volunteers) == 2 and not r.shifts


def test_excel_unicode_text():
    from app.ingest.pipeline import ingest
    r = ingest(data=_csv(["Nume Prenume", "Telefon"], ["Ștefan Țurcanu", "069111222"], sep="\t").encode("utf-16"), source_file="x.csv")
    assert [v.phone_e164 for v in r.volunteers] == ["+37369111222"]


def test_russian_sheet_keeps_shifts_and_people_apart():
    from app.ingest.pipeline import ingest
    r = ingest(data=_csv(["ФИО", "Задача", "Время"], ["Иванова Анна", "Регистрация", "9:00 - 12:00"],
                         ["Петров Иван", "Логистика", "9:00 - 12:00"]).encode(), source_file="смены.csv")
    assert len(r.volunteers) == 2 and len(r.shifts) == 2
    assert len({a.shift_key for a in r.assignments}) == 2 and len({a.volunteer_key for a in r.assignments}) == 2


def test_title_line_above_a_narrow_table():
    from app.ingest.pipeline import ingest
    r = ingest(data=_csv(["Voluntari eveniment", "", ""], ["Nume Prenume", "Nr contact", "Availability"],
                         ["Ana Rusu", "069111222", "duminică"]).encode(), source_file="x.csv")
    assert len(r.volunteers) == 1 and r.volunteers[0].phone_e164 == "+37369111222"


def _read(*rows, name="x.csv"):
    import csv
    import io

    from app.ingest.pipeline import ingest
    out = io.StringIO()
    csv.writer(out).writerows(rows)
    return ingest(data=out.getvalue().encode(), source_file=name)


def _xlsx(sheets, fix=lambda wb: None):
    import io

    import openpyxl

    from app.ingest.pipeline import ingest
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    for title, rows in sheets.items():
        ws = wb.create_sheet(title)
        for row in rows:
            ws.append(row)
    fix(wb)
    out = io.BytesIO()
    wb.save(out)
    return ingest(data=out.getvalue(), source_file="x.xlsx")


def _people(r):
    return [(v.last_name, v.first_name, v.phone_e164) for v in r.volunteers]


def _times(r):
    return [tuple(t and t.isoformat(" ", "minutes") for t in (s.starts_at, s.ends_at)) for s in r.shifts]


def _kinds(r):
    return {w.kind for w in r.warnings}


@pytest.mark.parametrize("header,value", [
    ("Telefon mama", "069123456"), ("Numele facultății", "Calculatoare"), ("Data nașterii", "12.05.2005"), ("Adresa", "str. Dacia 1"),
    ("Ce rol ai prefera?", "Media"), ("Program de studii", "Master"), ("Scor", "8-10"), ("Company name", "Acme Moldova"), ("Nr", "1"),
])
def test_lookalike_column_is_ignored(header, value):
    r = _read(["Nume Prenume", "Telefon", header], ["Rusu Ana", "069111222", value], ["Popa Ion", "069111333", value])
    assert sorted(r.metadata["column_picks"]) == ["name", "phone"] and not r.shifts


def test_question_headers_and_separate_name_columns():
    r = _read(["Care este prenumele tău?", "Care este numele tău?", "Care este numărul tău de telefon?", "Când ne poți ajuta?"],
              ["Ana", "Rusu", "069111222", "sâmbătă"])
    assert _people(r) == [("Rusu", "Ana", "+37369111222")] and r.volunteers[0].availability[0].weekday == 5
    r = _read(["Имя", "Фамилия", "Когда вы можете помочь?"], ["Анна", "Иванова", "в субботу утром"])
    assert _people(r) == [("Иванова", "Анна", None)] and r.volunteers[0].availability[0].weekday == 5


@pytest.mark.parametrize("header,cell,want", [
    ("Nume Prenume", "Rusu Ana Maria", ("Rusu", "Ana Maria")), ("Имя и фамилия", "Анна Иванова", ("Иванова", "Анна")),
    ("Nume Prenume", "Ana RUSU", ("RUSU", "Ana")), ("Nume, prenume", "Rusu, Ana", ("Rusu", "Ana")),
])
def test_name_order(header, cell, want):
    assert _people(_read([header, "Telefon"], [cell, "069111222"]))[0][:2] == want


@pytest.mark.parametrize("raw,want", [
    ("0040722123456", "+40722123456"), ("069/111/222", "+37369111222"), ("069111222 / 079333444", "+37369111222"), ("68490439.0", "+37368490439"),
    ("0722123456", None), ("12.05.2001", None), ("22.12.2001", None), ("3.73691E+10", None), ("8 916 123-45-67", None),
])
def test_phones(raw, want):
    from app.ingest.parsers import parse_phone
    p = parse_phone(raw)
    assert p.value == want and (want or p.warning)


@pytest.mark.parametrize("raw,want", [
    (" ANA@Example.com ", "ana@example.com"), ("Ana <ana@example.com>", "ana@example.com"), ("ana@example,com", None),
    ("ana rusu@example.com", None), ("ana,rusu@example.com", None), ("ana@example", None),
])
def test_emails(raw, want):
    from app.ingest.parsers import parse_email
    p = parse_email(raw)
    assert p.value == want and (want or p.warning)


@pytest.mark.parametrize("raw,want", [
    ("8-13", "08:00 13:00"), ("с 9 до 12", "09:00 12:00"), ("9:00 AM - 1:00 PM", "09:00 13:00"), ("1-5pm", "13:00 17:00"), ("9-1 pm", "09:00 13:00"),
    ("de la 9 la 12", "09:00 12:00"), ("22:00 - 6:00", "22:00 06:00"), ("18:00 - 24:00", "18:00 00:00"), ("9:00", "09:00 None"), ("după 18:00", "18:00 None"),
    ("până la 13:00", None), ("2026-08-13", None), ("9-12, 14-18", None), ("9-1", None), ("20-21 decembrie", None),
])
def test_times(raw, want):
    from app.ingest.parsers import parse_time_range
    p = parse_time_range(raw)
    assert (p.value and " ".join(t.strftime("%H:%M") if t else "None" for t in p.value)) == want
    assert p.warning or "None" not in str(want)


@pytest.mark.parametrize("raw,days", [
    ("в субботу", [5]), ("luni-vineri", [0, 1, 2, 3, 4]), ("oricând", [-1]), ("nu pot sâmbătă", []), ("anytime except Sunday", []), ("не знаю", []),
])
def test_availability_days(raw, days):
    from app.ingest.parsers import parse_availability
    assert [s.weekday for s in parse_availability(raw).value] == days


def test_dates_from_a_column_a_title_and_headings():
    people = ["Nume Prenume", "Rol", "Interval"]
    r = _read(["Data", *people], ["20.12.2026", "Rusu Ana", "Media", "22:00-6:00"])
    assert _times(r) == [("2026-12-20 22:00", "2026-12-21 06:00")]
    r = _read(["Ture 20 decembrie 2026", "", ""], people, ["Rusu Ana", "Media", "9-12"])
    assert _times(r) == [("2026-12-20 09:00", "2026-12-20 12:00")] and "title_date" in _kinds(r)
    r = _read(people, ["Sâmbătă", "", ""], ["Rusu Ana", "Media", "9-12"], ["Duminică", "", ""], ["Popa Ion", "Media", "9-12"], ["Total", "2", ""])
    assert len(r.volunteers) == 2 and [s.description for s in r.shifts] == ["Sâmbătă", "Duminică"]


def test_people_sharing_a_cell():
    r = _read(["Sala", "Interval", "Nume Prenume", "Telefon"], ["101", "9-12", "Rusu Ana 069111222\nPopa Ion", ""], ["102", "9-12", "Lungu Eva, Ceban Dan", "069333444"])
    assert _people(r) == [("Rusu", "Ana", "+37369111222"), ("Popa", "Ion", None), ("Lungu", "Eva", None), ("Ceban", "Dan", None)]
    assert len(r.shifts) == 2 and len(r.assignments) == 4 and "shared_row" in _kinds(r)


def test_namesakes_keep_their_own_shifts_and_family_members_their_names():
    r = _read(["Nume Prenume", "Telefon", "Rol"], ["Rusu Ana", "069111222", "Media"], ["Rusu Ana", "069333444", "Catering"], ["Rusu Ion", "069333444", "Info"])
    assert len(r.volunteers) == 3 and len({v.key for v in r.volunteers}) == 3
    assert len({a.volunteer_key for a in r.assignments}) == 3 and {"same_name", "shared_contact"} <= _kinds(r)
    r = _read(["Nume Prenume", "Telefon", "Email"], ["Rusu Ana", "069111222", "a@example.com"], ["Ana Rusu", "069333444", "a@example.com"], ["RUSU ANA", "", ""])
    assert _people(r) == [("Rusu", "Ana", "+37369111222")] and "merge_conflict" in _kinds(r)


def test_shifts_with_one_start_and_different_ends():
    r = _read(["Nume Prenume", "Rol", "Interval"], ["Rusu Ana", "Media", "9-12"], ["Popa Ion", "Media", "9-14"])
    assert len(r.shifts) == 2


def test_no_header_keeps_the_first_person():
    assert len(_read(["Rusu Ana", "069111222"], ["Popa Ion", "069111333"]).volunteers) == 2


def test_excel_sheets_merges_dates_and_numbers():
    from datetime import datetime, time
    r = _xlsx({
        "Citește": [["Completați foaia a doua"]],
        "Ture": [["Data", "Start", "End", "Rol", "Nume Prenume", "Telefon"],
                 [datetime(2026, 12, 20), time(9), time(12), "Media", "Rusu Ana", 69111222.0],
                 [None, None, None, None, "Popa Ion", 37369111333]],
    }, lambda wb: [wb["Ture"].merge_cells(f"{c}2:{c}3") for c in "ABCD"])
    assert _people(r) == [("Rusu", "Ana", "+37369111222"), ("Popa", "Ion", "+37369111333")]
    assert _times(r) == [("2026-12-20 09:00", "2026-12-20 12:00")] and len(r.assignments) == 2 and "sheet_skipped" in _kinds(r)


@pytest.mark.parametrize("data", [b"", b"%PDF-1.7\n1 0 obj", b"\x89PNG\r\n\x1a\n\0\0\0", b"PK\x03\x04junk", b"\xd0\xcf\x11\xe0\xa1\xb1", b'{"name": "Rusu Ana"}', b"Nume Prenume,Telefon\n"])
def test_not_a_table(data):
    from app.ingest.pipeline import ingest
    r = ingest(data=data, source_file="x.csv")
    assert not r.volunteers and not r.shifts and r.warnings


def test_romanian_windows_encoding():
    from app.ingest.pipeline import ingest
    r = ingest(data="Nume Prenume;Telefon\nBălan Ştefan;069111222\n".encode("cp1250"), source_file="x.csv")
    assert _people(r) == [("Bălan", "Ştefan", "+37369111222")]


def test_headcount_never_breaks_the_save():
    r = _read(["Rol", "Interval", "Nr persoane"], ["Media", "9-12", "0"], ["Info", "9-12", "2026-04-02"], ["Hol", "9-12", "2-4"])
    assert [(s.min_headcount, s.max_headcount) for s in r.shifts] == [(1, None), (1, None), (2, 4)]


def test_what_the_preview_must_mention():
    r = _read(["Voluntar", "Contact", "", "Tura", ""], ["Nume Prenume", "Telefon", "Email", "Data", "Ora"],
              ["Rusu Ana - vine târziu", "069111222", "a@example.com", "20 decembrie", "9-12"])
    assert _people(r) == [("Rusu", "Ana", "+37369111222")] and {"name_part", "no_full_date"} <= _kinds(r)
    assert r.shifts[0].description == "20 decembrie"
    r = _read(["Interval", "Scena", "Intrare"], ["9-12", "Rusu Ana", "Popa Ion"], ["12-15", "Lungu Eva", "Ceban Dan"])
    assert {"guessed_column", "more_names"} <= _kinds(r)
    r = _xlsx({"A": [["Nume Prenume", "Telefon"], ["Rusu Ana", "069111222"]], "Vechi": [["Nume Prenume"], ["Popa Ion"]]},
              lambda wb: setattr(wb["Vechi"], "sheet_state", "hidden"))
    assert len(r.volunteers) == 1 and "sheet_hidden" in _kinds(r)


def test_surnames_that_begin_like_a_heading():
    names = ["Sălaru Ana", "Listaru Ion", "Liberman Eva", "Turanu Dan"]
    r = _read(["Nume Prenume", "Telefon"], *[[n, ""] for n in names], ["Sala 101", ""])
    assert [f"{v.last_name} {v.first_name}" for v in r.volunteers] == names
