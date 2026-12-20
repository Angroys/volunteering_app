"""CSV / XLSX bytes → list[list[str]]. No interpretation here."""
from __future__ import annotations

import csv
from io import BytesIO, StringIO
from pathlib import Path


# Nobody reads a longer cell, and the pattern matching behind the column
# detection takes quadratic time on one: 90,000 characters cost a minute.
MAX_CELL = 2000


def load_csv_bytes(data: bytes) -> list[list[str]]:
    # Excel saves "Unicode Text" as UTF-16, marked by its first two bytes.
    utf16 = ("utf-16",) if data[:2] in (b"\xff\xfe", b"\xfe\xff") else ()
    for enc in (*utf16, "utf-8-sig", "utf-8", "cp1251", "cp1252", "latin-1"):
        try:
            text = data.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        text = data.decode("utf-8", errors="replace")
    # Sniff delimiter on the first non-empty line
    sample = "\n".join(text.splitlines()[:20])
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    reader = csv.reader(StringIO(text), dialect)
    return [[cell.strip()[:MAX_CELL] for cell in row] for row in reader]


def load_xlsx_bytes(data: bytes, sheet_index: int = 0) -> list[list[str]]:
    import openpyxl
    wb = openpyxl.load_workbook(BytesIO(data), read_only=True, data_only=True)
    try:
        name = wb.sheetnames[sheet_index]
        ws = wb[name]
        rows = [
            ["" if c is None else str(c)[:MAX_CELL] for c in row]
            for row in ws.iter_rows(values_only=True)
        ]
    finally:
        wb.close()
    return rows


def load_path(path: str | Path) -> list[list[str]]:
    p = Path(path)
    data = p.read_bytes()
    suffix = p.suffix.lower()
    if suffix in (".xlsx", ".xlsm"):
        return load_xlsx_bytes(data)
    return load_csv_bytes(data)


def drop_empty(rows: list[list[str]]) -> list[list[str]]:
    return [r for r in rows if any(cell.strip() for cell in r)]


def normalize_width(rows: list[list[str]]) -> list[list[str]]:
    if not rows:
        return rows
    width = max(len(r) for r in rows)
    return [r + [""] * (width - len(r)) for r in rows]
