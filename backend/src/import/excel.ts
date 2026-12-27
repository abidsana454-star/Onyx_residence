import ExcelJS from "exceljs";
import { ALL_COLUMNS, type RawRow } from "./validator.js";

/** Flatten ExcelJS cell values (formula, rich text, hyperlink, date) into plain values. */
function plain(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return null;
  if (typeof v === "object") {
    if ("result" in v) return (v as ExcelJS.CellFormulaValue).result ?? null;
    if ("richText" in v) return (v as ExcelJS.CellRichTextValue).richText.map((t) => t.text).join("");
    if ("text" in v) return (v as ExcelJS.CellHyperlinkValue).text;
    if (v instanceof Date) return v.toISOString();
  }
  return v;
}

export type ParsedSheet = { headers: string[]; rows: RawRow[] };

export async function parseWorkbook(buffer: Buffer | ArrayBuffer): Promise<ParsedSheet> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return { headers: [], rows: [] };

  const headerRow = ws.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: false }, (cell, col) => {
    headers[col] = String(plain(cell.value) ?? "").trim().toLowerCase();
  });

  const rows: RawRow[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const values: Record<string, unknown> = {};
    let hasData = false;
    headers.forEach((h, col) => {
      if (!h) return;
      const v = plain(row.getCell(col).value);
      values[h] = v;
      if (v !== null && !(typeof v === "string" && v.trim() === "")) hasData = true;
    });
    if (hasData) rows.push({ rowNumber, values }); // fully blank rows are skipped
  });

  return { headers: headers.filter(Boolean), rows };
}

export type ExportUnit = {
  code: string; building: string; floor: number; rooms: number; area: number;
  terrace: number; price: number | null; status: string; orientation: string; type?: string | null;
};

/** Export uses the same columns as import, so exported files can be re-imported. */
export async function buildWorkbook(units: ExportUnit[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Units");
  ws.columns = ALL_COLUMNS.map((c) => ({ header: c, key: c, width: c === "code" ? 12 : c === "price" ? 14 : 11 }));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  units.forEach((u) => ws.addRow({ ...u, type: u.type ?? "" }));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
