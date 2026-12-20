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
