"""CSV / XLSX bytes → tables of strings. No interpretation here."""
from __future__ import annotations

import csv
import re
from dataclasses import dataclass, field
from datetime import datetime, time
from io import BytesIO, StringIO


# Nobody reads a longer cell, and the pattern matching behind the column
# detection takes quadratic time on one: 90,000 characters cost a minute.
MAX_CELL = 2000
# Rows times columns the fast XLSX reader may hold in memory at once.
MAX_AREA = 12_000_000

_ERROR = re.compile(r"#(REF!|N/A|VALUE!|NAME\?|DIV/0!|NULL!|NUM!)")
_MERGE = re.compile(rb'<(?:\w+:)?mergeCell ref="([A-Z]+\d+:[A-Z]+\d+)"')
_ROW = re.compile(rb'[<:]row [^>]*?\br="(\d+)"')
_FAR_COLUMN = re.compile(rb' r="([A-Z]{2,3})\d')


class UnreadableFile(ValueError):
    """The bytes are not a table. The message is shown to the organizer."""


@dataclass(slots=True)
class Table:
    rows: list[list[str]]
    title: str = ""                                    # sheet name, "" for CSV
    numbers: list[int] = field(default_factory=list)   # row numbers as Excel shows them
    hidden: bool = False


def _decode(data: bytes) -> str:
    # Excel saves "Unicode Text" as UTF-16, marked by its first two bytes.
    if data[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return data.decode("utf-16", errors="replace")
    if b"\0" in data[:8192]:
        raise UnreadableFile("this isn't a CSV or Excel file")
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        pass
    # Excel on Windows writes cp1251 for Russian and cp1250 for Romanian. Read
    # as Russian, a Romanian word mixes both alphabets: "Bгlan".
    sample = data[:200_000].decode("cp1251", errors="replace")
    mixed = len(re.findall(r"[A-Za-z][А-яЁёЄєІіЇї]|[А-яЁёЄєІіЇї][A-Za-z]", sample))
    russian = len(re.findall(r"\b[А-яЁё]{3,}\b", sample))
    for enc in ("cp1250", "cp1252") if mixed > russian else ("cp1251", "cp1250"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("latin-1")


def _fits(sample: str, delimiter: str) -> tuple[float, int]:
    """The right separator gives most rows the same number of cells, more than
    one. Commas inside answers don't."""
    widths = [len(r) for r, _ in zip(csv.reader(StringIO(sample), delimiter=delimiter), range(30)) if r]
    usual = max(set(widths), key=lambda w: (w > 1, widths.count(w))) if widths else 0
    return (widths.count(usual) / len(widths), usual) if usual > 1 else (0.0, 0)


def load_csv_bytes(data: bytes) -> list[list[str]]:
    text = _decode(data)
    start = text[:200].lstrip().lower()
    if start.startswith(("%pdf", "<!doctype", "<html", "<table", "<?xml", "{", "[{", "begin:vc", "{\\rtf")):
        raise UnreadableFile("this isn't a CSV or Excel file")
    first, _, rest = text.partition("\n")
    if m := re.fullmatch(r"sep=(.)\s*", first, re.I):   # a hint some exports leave for Excel
        text, delimiter = rest, m[1]
    else:
        delimiter = max(",;\t|", key=lambda d: _fits(text[:100_000], d))
    reader = csv.reader(StringIO(text), delimiter=delimiter)
    return [[cell.strip()[:MAX_CELL] for cell in row] for row in reader]


def _cell(c: object) -> str:
    if c is None:
        return ""
    if isinstance(c, datetime):
        return c.strftime("%Y-%m-%d" if c.time() == time() else "%Y-%m-%d %H:%M")
    if isinstance(c, time):
        return c.strftime("%H:%M")
    if isinstance(c, float) and c.is_integer():
        return str(int(c))
    s = str(c).strip()[:MAX_CELL]
    return "" if s[:1] == "#" and _ERROR.fullmatch(s) else s


def _scan(src) -> tuple[list[tuple[int, int, int]], int, int]:
    """The merges over several rows as (column, first row, last row), 0-based,
    then the number of rows and of columns. Read without parsing the cells."""
    from openpyxl.utils import column_index_from_string, range_boundaries
    merges, tail, height, width = [], b"", 0, 26
    while chunk := src.read(1 << 20):
        buf = tail + chunk
        end = 0
        for m in _MERGE.finditer(buf):
            c1, r1, c2, r2 = range_boundaries(m[1].decode())
            if r2 > r1:
                merges.append((c1 - 1, r1 - 1, r2 - 1))
            end = m.end()
        if m := _ROW.match(buf, max(buf.rfind(b"<row "), buf.rfind(b":row "), 0)):
            height = max(height, int(m[1]))
        for col in set(_FAR_COLUMN.findall(buf)):
            width = max(width, column_index_from_string(col.decode()))
        tail = buf[max(end, len(buf) - 80):]
    return merges, height, width


def _fill_merges(rows: list[list[str]], merges: list[tuple[int, int, int]]) -> None:
    for col, top, last in merges:
        for r in range(top + 1, min(last + 1, len(rows))):
            if col < len(rows[r]) and col < len(rows[top]) and not rows[r][col]:
                rows[r][col] = rows[top][col]


def _load_fast(data: bytes) -> list[Table] | None:
    """The same tables from the Rust reader, some ten times faster. None when
    it isn't installed, can't read the file or would need too much memory."""
    try:
        from openpyxl.reader.excel import ExcelReader
        from python_calamine import load_workbook
        # openpyxl lists the sheets, so both readers agree on which ones count.
        book = ExcelReader(BytesIO(data), read_only=True, data_only=True, keep_links=False)
        with book.archive, load_workbook(BytesIO(data)) as wb:
            book.read_manifest()
            book.read_workbook()
            out = []
            for sheet, rel in book.parser.find_sheets():
                if rel.target not in book.valid_files or "chartsheet" in rel.Type:
                    continue
                if sheet.state != "visible":
                    out.append(Table([], sheet.name, hidden=True))
                    continue
                with book.archive.open(rel.target) as src:
                    merges, height, width = _scan(src)
                # It keeps every cell up to the last one, empty or not.
                if height * width > MAX_AREA:
                    return None
                rows = [[_cell(c) for c in row]
                        for row in wb.get_sheet_by_name(sheet.name).to_python(skip_empty_area=False)]
                if merges and rows:   # it stops at the last value, a merge can go on
                    last = min(height, max(m[2] for m in merges) + 1)
                    rows += [[""] * len(rows[0]) for _ in range(last - len(rows))]
                _fill_merges(rows, merges)
                out.append(Table(rows, sheet.name))
            return out
    except Exception:
        return None   # the slow reader decides whether the file is broken


def load_xlsx_tables(data: bytes) -> list[Table]:
    """Every visible sheet. A cell merged over several rows counts for each."""
    if (fast := _load_fast(data)) is not None:
        return fast
    import openpyxl
    try:
        wb = openpyxl.load_workbook(BytesIO(data), read_only=True, data_only=True)
    except Exception as exc:
        raise UnreadableFile("this Excel file can't be opened, save it again as .xlsx or CSV") from exc
    try:
        out = []
        for ws in wb.worksheets:
            if ws.sheet_state != "visible":
                out.append(Table([], ws.title, hidden=True))
                continue
            rows = [[_cell(c) for c in row] for row in ws.iter_rows(values_only=True)]
            with ws._get_source() as src:
                _fill_merges(rows, _scan(src)[0])
            out.append(Table(rows, ws.title))
        return out
    finally:
        wb.close()


def load_tables(data: bytes) -> list[Table]:
    if data[:4] == b"PK\x03\x04":
        tables = load_xlsx_tables(data)
    elif data[:4] == b"\xd0\xcf\x11\xe0":
        raise UnreadableFile("old or password-protected Excel file, save it as .xlsx or CSV")
    else:
        tables = [Table(load_csv_bytes(data))]
    out: list[Table] = []
    for t in tables:
        if t.hidden:
            out.append(t)
            continue
        kept = [(i, r) for i, r in enumerate(t.rows, 1) if any(c.strip() for c in r)]
        rows = normalize_width([r for _, r in kept])
        # A second copy of a sheet would double its undated shifts.
        if rows and not any(rows == o.rows for o in out):
            out.append(Table(rows, t.title, [i for i, _ in kept]))
    return out


def normalize_width(rows: list[list[str]]) -> list[list[str]]:
    if not rows:
        return rows
    # Columns past the last filled one only cost time.
    width = max(max((i for i, c in enumerate(r, 1) if c), default=0) for r in rows)
    return [r[:width] + [""] * (width - len(r)) for r in rows]
