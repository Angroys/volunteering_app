"""The fast XLSX reader gives what the slow one gives. All names are made up."""
from datetime import datetime, time, timedelta
from io import BytesIO

import openpyxl

from app.ingest import raw_loader


def _book() -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sâmbătă"
    ws["B2"], ws["C2"], ws["D2"], ws["E2"] = "Nume", "Telefon", "Data", "Ora"
    ws["B3"], ws["C3"], ws["D3"], ws["E3"] = " Rusu Ana ", 69111222, datetime(2026, 12, 20), time(8, 30)
    ws["B4"], ws["C4"], ws["D4"], ws["E4"] = "Popa Ion", "#N/A", datetime(2026, 12, 20, 9, 15), timedelta(hours=30)
    ws["F4"] = "=1+1"          # never calculated, so it has no value
    ws["F3"], ws["G3"] = "Sala 1", 2.5
    ws.merge_cells("F3:F6")    # goes on below the last value
    ws.column_dimensions["C"].hidden = True
    wb.create_sheet("Ascuns").sheet_state = "hidden"
    wb.create_sheet("Gol")
    wb.create_sheet("Duminică").append(["Nume", True, 1.0])
    out = BytesIO()
    wb.save(out)
    return out.getvalue()


def test_fast_reader_matches_the_slow_one(monkeypatch):
    data = _book()
    assert raw_loader._load_fast(data) is not None
    fast = raw_loader.load_tables(data)
    monkeypatch.setattr(raw_loader, "_load_fast", lambda data: None)
    assert fast == raw_loader.load_tables(data)
    assert fast[0].rows[1] == ["", "Rusu Ana", "69111222", "2026-12-20", "08:30", "Sala 1", "2.5"]
    assert [r[5] for r in fast[0].rows] == ["", "Sala 1", "Sala 1", "Sala 1", "Sala 1"]
    assert [(t.title, t.hidden) for t in fast] == [("Sâmbătă", False), ("Ascuns", True), ("Duminică", False)]


def test_a_huge_empty_area_goes_to_the_slow_reader():
    wb = openpyxl.Workbook()
    wb.active["A1"], wb.active["ZZ100000"] = "Nume", "x"
    out = BytesIO()
    wb.save(out)
    assert raw_loader._load_fast(out.getvalue()) is None
