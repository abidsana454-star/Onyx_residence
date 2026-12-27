import ExcelJS from "exceljs";
import { readFile } from "node:fs/promises";
import { ALL_COLUMNS, REQUIRED_COLUMNS, STATUSES, validateHeaders } from "../src/import/validator.js";
import { parseWorkbook } from "../src/import/excel.js";

const BUILDINGS = ["A", "B", "C", "D", "E"];
const ORIENTATIONS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const LAST_ROW = 1000;

const letter = (name: string) => String.fromCharCode(65 + ALL_COLUMNS.indexOf(name as any));

function styleHeader(ws: ExcelJS.Worksheet) {
  const row = ws.getRow(1);
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F2937" } };
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

async function main() {
  const wb = new ExcelJS.Workbook();

  // Sheet 1 MUST be the data sheet: the importer reads the first sheet only.
  const ws = wb.addWorksheet("Units");
  ws.columns = ALL_COLUMNS.map((c) => ({ header: c, key: c, width: 14 }));
  styleHeader(ws);

  for (let r = 2; r <= LAST_ROW; r++) {
    ws.getCell(`${letter("building")}${r}`).dataValidation = { type: "list", allowBlank: false, formulae: [`"${BUILDINGS.join(",")}"`] };
    ws.getCell(`${letter("status")}${r}`).dataValidation = { type: "list", allowBlank: false, formulae: [`"${STATUSES.join(",")}"`] };
    ws.getCell(`${letter("orientation")}${r}`).dataValidation = { type: "list", allowBlank: false, formulae: [`"${ORIENTATIONS.join(",")}"`] };
    ws.getCell(`${letter("floor")}${r}`).dataValidation = { type: "whole", operator: "between", formulae: [1, 100], allowBlank: false };
    ws.getCell(`${letter("rooms")}${r}`).dataValidation = { type: "whole", operator: "between", formulae: [1, 10], allowBlank: false };
  }

  // Sheet 2: examples (ignored by import)
  const ex = wb.addWorksheet("Example");
  ex.columns = ALL_COLUMNS.map((c) => ({ header: c, key: c, width: 14 }));
  styleHeader(ex);
  ex.addRows([
    { code: "A.1.01", building: "A", floor: 1, rooms: 1, area: 68, status: "available", orientation: "S", terrace: 31, price: 552000 },
    { code: "B.1.02", building: "B", floor: 1, rooms: 2, area: 82, status: "reserved", orientation: "SW", terrace: 33, price: 726000 },
    { code: "C.1.03", building: "C", floor: 1, rooms: 1, area: 61, status: "sold", orientation: "W", terrace: 23, price: null },
  ]);

  // Sheet 3: rules (ignored by import)
  const rules = wb.addWorksheet("Rules");
  rules.columns = [{ header: "Column", key: "c", width: 14 }, { header: "Rule", key: "r", width: 90 }];
  styleHeader(rules);
  rules.addRows([
    { c: "code", r: "Required. Format BUILDING.FLOOR.NN, e.g. A.1.01. Must match building and floor." },
    { c: "building", r: "Required. Must be an existing building (A to E)." },
    { c: "floor", r: "Required. Whole number from 1 up to the building's floor count." },
    { c: "rooms", r: "Required. Whole number 1 to 10." },
    { c: "area", r: "Required. m2, greater than 0." },
    { c: "status", r: "Required. available, reserved or sold." },
    { c: "orientation", r: "Required. N, NE, E, SE, S, SW, W or NW." },
    { c: "terrace", r: "Optional. m2, 0 or more. Empty = 0." },
    { c: "price", r: "Required unless status is sold. Positive whole number (EUR)." },
    { c: "Import", r: "Upload as .xlsx. Only the first sheet (Units) is read. Use ?mode=upsert to update existing units." },
  ]);

  await wb.xlsx.writeFile("templates/units-template.xlsx");

  // Self-check: the template's headers must pass the real validator.
  const buf = await readFile("templates/units-template.xlsx");
  const parsed = await parseWorkbook(buf);
  const problems = validateHeaders(parsed.headers);
  console.log(problems.length ? `HEADER PROBLEMS: ${problems.join("; ")}` : `Template OK. Columns: ${parsed.headers.join(", ")}`);
  console.log(`Required: ${REQUIRED_COLUMNS.join(", ")}`);
}

main();
