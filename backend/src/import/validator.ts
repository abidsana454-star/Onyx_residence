/**
 * Import validator: pure functions, no DB / no Excel dependency.
 * Input  = raw rows (from Excel) -> Output = valid rows + error report.
 */

export const REQUIRED_COLUMNS = ["code", "building", "floor", "rooms", "area", "status", "orientation"] as const;
export const OPTIONAL_COLUMNS = ["terrace", "price", "type"] as const;
export const ALL_COLUMNS = [...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS] as const;

export const STATUSES = ["available", "reserved", "sold"] as const;
export type Status = (typeof STATUSES)[number];

export type RawRow = { rowNumber: number; values: Record<string, unknown> };

export type ValidUnit = {
  code: string;
  building: string;
  floor: number;
  rooms: number;
  area: number;
  terrace: number;
  price: number | null;
  status: Status;
  orientation: string;
  /** Unit type code (optional "type" column), e.g. "T2". */
  type: string | null;
};

export type ImportError = { row: number; field: string; message: string };

export type ValidatorOptions = {
  buildings: string[]; // allowed building names, e.g. ["A","B","C"]
  maxFloor: number; // e.g. 6
  orientations: string[]; // e.g. ["S","SW","W","SE","E","NW"]
  maxRooms: number;
  maxArea: number; // m²
  /** codes that already exist in DB, formatted "BUILDING|CODE" */
  existing?: Set<string>;
  /** Floors per section from the structure editor. A section listed here only accepts these levels. */
  floorsBySection?: Map<string, Set<number>>;
  /** Unit type codes of the project. When given, a filled "type" cell must be one of them. */
  types?: Set<string>;
};

export const DEFAULT_OPTIONS: ValidatorOptions = {
  buildings: ["A", "B", "C"],
  maxFloor: 6,
  orientations: ["S", "SW", "W", "SE", "E", "NW"],
  maxRooms: 10,
  maxArea: 1000,
};

const CODE_PATTERN = /^([A-Z0-9]{1,4})\.(\d{1,2})\.(\d{2,3})$/;

export const isEmpty = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

/** Missing columns => file-level error (checked once, before rows). */
export function validateHeaders(headers: string[]): string[] {
  const set = new Set(headers.map((h) => h.trim().toLowerCase()));
  return REQUIRED_COLUMNS.filter((c) => !set.has(c)).map((c) => `Missing required column: "${c}"`);
}

type NumResult = { ok: true; value: number } | { ok: false; message: string };

function parseNumber(v: unknown): NumResult {
  if (typeof v === "number") return Number.isFinite(v) ? { ok: true, value: v } : { ok: false, message: "not a valid number" };
  if (typeof v === "string") {
    const s = v.trim();
    if (/^-?\d+,\d+$/.test(s)) return { ok: false, message: `decimal comma not allowed ("${s}"), use a dot` };
    if (/^-?\d+(\.\d+)?$/.test(s)) return { ok: true, value: Number(s) };
  }
  return { ok: false, message: `"${String(v)}" is not a number` };
}

export function validateRows(rows: RawRow[], opts: ValidatorOptions = DEFAULT_OPTIONS) {
  const errors: ImportError[] = [];
  const valid: ValidUnit[] = [];
  const seen = new Map<string, number>(); // key -> first row number

  for (const { rowNumber, values } of rows) {
    const start = errors.length;
    const err = (field: string, message: string) => errors.push({ row: rowNumber, field, message });

    // ---- required presence
    for (const col of REQUIRED_COLUMNS) {
      if (isEmpty(values[col])) err(col, "is empty");
    }

    // ---- building
    const building = isEmpty(values.building) ? "" : String(values.building).trim().toUpperCase();
    if (building && !opts.buildings.includes(building)) err("building", `unknown building "${building}" (allowed: ${opts.buildings.join(", ")})`);

    // ---- code (normalized: trim + uppercase)
    const code = isEmpty(values.code) ? "" : String(values.code).trim().toUpperCase();
    const m = code ? CODE_PATTERN.exec(code) : null;
    if (code && !m) err("code", `invalid format "${code}" (expected like A.1.01)`);

    // ---- floor
    let floor = NaN;
    if (!isEmpty(values.floor)) {
      const r = parseNumber(values.floor);
      if (!r.ok) err("floor", r.message);
      else if (!Number.isInteger(r.value)) err("floor", "must be a whole number");
      else if (opts.floorsBySection?.has(building)) {
        const levels = opts.floorsBySection.get(building)!;
        if (!levels.has(r.value)) err("floor", `section ${building} has no floor ${r.value} (floors: ${[...levels].sort((a, b) => a - b).join(", ")})`);
        else floor = r.value;
      } else if (r.value < 1 || r.value > opts.maxFloor) err("floor", `${r.value} is outside 1..${opts.maxFloor}`);
      else floor = r.value;
    }

    // ---- code must agree with building + floor
    if (m && building && m[1] !== building) err("code", `code ${code} does not match building ${building}`);
    if (m && !Number.isNaN(floor) && Number(m[2]) !== floor) err("code", `code ${code} does not match floor ${floor}`);

    // ---- rooms
    let rooms = NaN;
    if (!isEmpty(values.rooms)) {
      const r = parseNumber(values.rooms);
      if (!r.ok) err("rooms", r.message);
      else if (!Number.isInteger(r.value) || r.value < 1 || r.value > opts.maxRooms) err("rooms", `must be a whole number 1..${opts.maxRooms}`);
      else rooms = r.value;
    }

    // ---- area
    let area = NaN;
    if (!isEmpty(values.area)) {
      const r = parseNumber(values.area);
      if (!r.ok) err("area", r.message);
      else if (r.value <= 0) err("area", "must be greater than 0");
      else if (r.value > opts.maxArea) err("area", `${r.value} is unrealistically large (max ${opts.maxArea})`);
      else area = r.value;
    }

    // ---- terrace (optional, default 0)
    let terrace = 0;
    if (!isEmpty(values.terrace)) {
      const r = parseNumber(values.terrace);
      if (!r.ok) err("terrace", r.message);
      else if (r.value < 0) err("terrace", "cannot be negative");
      else terrace = r.value;
    }

    // ---- status
    const statusRaw = isEmpty(values.status) ? "" : String(values.status).trim().toLowerCase();
    let status: Status | null = null;
    if (statusRaw) {
      if ((STATUSES as readonly string[]).includes(statusRaw)) status = statusRaw as Status;
      else err("status", `invalid status "${statusRaw}" (allowed: ${STATUSES.join(", ")})`);
    }

    // ---- price: required unless sold
    let price: number | null = null;
    if (!isEmpty(values.price)) {
      const r = parseNumber(values.price);
      if (!r.ok) err("price", r.message);
      else if (!Number.isInteger(r.value) || r.value <= 0) err("price", "must be a positive whole number");
      else price = r.value;
    } else if (status && status !== "sold") {
      err("price", `required when status is "${status}"`);
    }

    // ---- orientation
    const orientation = isEmpty(values.orientation) ? "" : String(values.orientation).trim().toUpperCase();
    if (orientation && !opts.orientations.includes(orientation)) err("orientation", `invalid "${orientation}" (allowed: ${opts.orientations.join(", ")})`);

    // ---- unit type (optional)
    const type = isEmpty(values.type) ? null : String(values.type).trim().toUpperCase();
    if (type && opts.types && !opts.types.has(type)) err("type", `unknown unit type "${type}"${opts.types.size ? ` (allowed: ${[...opts.types].join(", ")})` : " — add it under Unit types first"}`);

    // ---- duplicates (in file, then in DB)
    if (building && code) {
      const key = `${building}|${code}`;
      const first = seen.get(key);
      if (first !== undefined) err("code", `duplicate of row ${first} (${code})`);
      else seen.set(key, rowNumber);
      if (opts.existing?.has(key)) err("code", `${code} already exists in database`);
    }

    if (errors.length === start) {
      valid.push({ code, building, floor, rooms, area, terrace, price, status: status as Status, orientation, type });
    }
  }

  return { valid, errors, totalRows: rows.length };
}
