"""Generates Excel test files for the import validator.
Run:  npm run testdata   (needs: pip install openpyxl)

The 'expect' column is only for humans/tests: "ok" or the comma-separated fields
that must produce an error on that row. The importer ignores unknown columns.
"""
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font

OUT = Path(__file__).parent
COLS = ["code", "building", "floor", "rooms", "area", "terrace", "price", "status", "orientation"]
HEAD = COLS + ["expect"]


def save(name, header, rows):
    """rows: dict {excel_row_number: list_of_values} so blank rows can be left."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Units"
    for c, h in enumerate(header, 1):
        ws.cell(1, c, h).font = Font(bold=True)
    for r, vals in rows.items():
        for c, v in enumerate(vals, 1):
            if v is not None:
                ws.cell(r, c, v)
    wb.save(OUT / name)
    print("wrote", name, f"({len(rows)} rows)")


def seq(rows_list, start=2):
    return {start + i: r for i, r in enumerate(rows_list)}


# 01: valid file (units 11/12 so it does not clash with seeded 01..06)
valid = []
for b in "ABC":
    for f in range(1, 7):
        for n in (11, 12):
            valid.append([f"{b}.{f}.{n}", b, f, 2 + (f % 3), 60 + f * 5 + n, 10, 500000 + f * 10000, "available", "S", "ok"])
save("01_valid_36.xlsx", HEAD, seq(valid))

# 02: edge cases, one problem per row
n = [10]
def code(b="A", f=1):
    n[0] += 1
    return f"{b}.{f}.{n[0]}"

def r(expect, **kw):
    d = dict(code=None, building="A", floor=1, rooms=3, area=85.5, terrace=12, price=650000, status="available", orientation="S")
    fl = kw.get("floor", 1)
    d["code"] = code("A", fl if isinstance(fl, int) and fl >= 0 else 1)
    d.update(kw)
    return [d[c] for c in COLS] + [expect]

edge = [
    r("ok"),
    r("code", code=None),
    r("area", area=None),
    r("rooms", rooms=None),
    r("floor", floor=25),
    r("floor", floor=0),
    r("floor", floor=-3),
    r("floor", floor="first"),
    r("area", area=0),
    r("area", area=-50),
    r("status", status="BOOKED"),
    r("area", area="85,5"),
    r("building,code", building="D"),
    r("code", code="B.3.77", building="B", floor=4),
    r("ok", status="sold", price=None),
    r("price", price=None),
    r("orientation", orientation="XX"),
    r("terrace", terrace=-5),
    r("code", code="A-101"),
    r("rooms", rooms=0),
    r("rooms", rooms=2.5),
    r("price", price="abc"),
    r("ok", code="  a.1.88  ", status="AVAILABLE", orientation=" sw "),  # spaces + case are normalized
]
rows = seq(edge)
rows[len(edge) + 3] = r("ok")  # leaves a fully blank row before it (blank rows are skipped)
save("02_edge_cases.xlsx", HEAD, rows)

# 03: duplicates inside the file
dup = [
    ["A.1.11", "A", 1, 2, 70, 8, 500000, "available", "S", "ok"],
    ["A.1.12", "A", 1, 2, 70, 8, 500000, "available", "S", "ok"],
    ["A.1.11", "A", 1, 2, 70, 8, 500000, "available", "S", "code"],      # exact duplicate
    [" a.1.12 ", "A", 1, 2, 70, 8, 500000, "available", "S", "code"],    # duplicate after trim+case
    ["B.1.11", "B", 1, 2, 70, 8, 500000, "available", "S", "ok"],        # same number, other building = fine
]
save("03_duplicates.xlsx", HEAD, seq(dup))

# 04: missing 'rooms' column (file-level error)
h4 = [c for c in COLS if c != "rooms"]
save("04_missing_column.xlsx", h4, seq([["A.1.11", "A", 1, 85.5, 12, 650000, "available", "S"]]))

# 05: header only, no data
save("05_header_only.xlsx", COLS, {})

# 06: large file, 5000 valid rows (3 buildings x 6 floors x 278 units)
big = []
for b in "ABC":
    for f in range(1, 7):
        for u in range(11, 289):
            big.append([f"{b}.{f}.{u}", b, f, 1 + u % 4, 40 + u % 80, 5, 400000 + u * 100, "available", "SE", "ok"])
save("06_large_5000.xlsx", HEAD, seq(big[:5000]))

# 07: numbers stored as text -> still valid
messy = [
    ["a.2.51", "a", "2", "3", "85.5", "12", "650000", "Reserved", "s", "ok"],
    [" A.2.52 ", " A ", 2, "4", 99, "", 720000, " AVAILABLE ", "NW", "ok"],  # empty optional terrace is fine
]
save("07_numbers_as_text.xlsx", HEAD, seq(messy))
