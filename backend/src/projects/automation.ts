/**
 * P9 per-project automation settings (stored with the project like branding / content):
 *   pdf  — the branded unit sheet template (Admin → Automation → PDF sheets)
 *   sync — scheduled import of status / price from a Google Sheet, CSV or JSON link (Admin → Automation → Data sync)
 */
export type PdfTemplate = {
  style: "classic" | "minimal";
  /** price on the sheet (only if the project also shows prices on the website) */
  showPrice: boolean;
  showPlan: boolean;
  showContact: boolean;
  /** small line at the bottom of every page */
  footer: string;
};
export const SYNC_EVERY = [15, 60, 360, 1440] as const;
export type SyncSettings = {
  enabled: boolean;
  url: string;
  format: "auto" | "csv" | "json";
  everyMinutes: (typeof SYNC_EVERY)[number];
  /** what a sync may change */
  fields: ("status" | "price")[];
  lastRunAt: string | null;
  lastOk: boolean | null;
  lastMessage: string | null;
};
export type Automation = { pdf: PdfTemplate; sync: SyncSettings };

export const DEFAULT_AUTOMATION = (): Automation => ({
  pdf: { style: "classic", showPrice: true, showPlan: true, showContact: true, footer: "" },
  sync: { enabled: false, url: "", format: "auto", everyMinutes: 60, fields: ["status", "price"], lastRunAt: null, lastOk: null, lastMessage: null },
});

export function automationOf(v: unknown): Automation {
  const d = DEFAULT_AUTOMATION();
  if (!v || typeof v !== "object") return d;
  const a = v as Partial<Automation>;
  return { pdf: { ...d.pdf, ...(a.pdf ?? {}) }, sync: { ...d.sync, ...(a.sync ?? {}) } };
}

const has = (o: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export function checkPdfTemplate(body: Record<string, unknown>, cur: PdfTemplate): { ok: true; value: PdfTemplate } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const v: PdfTemplate = { ...cur };
  if (has(body, "style")) {
    if (body.style === "classic" || body.style === "minimal") v.style = body.style;
    else errors.style = "Choose Classic or Minimal";
  }
  for (const k of ["showPrice", "showPlan", "showContact"] as const) if (has(body, k)) v[k] = body[k] === true;
  if (has(body, "footer")) {
    const f = typeof body.footer === "string" ? body.footer.replace(/\s+/g, " ").trim() : "";
    if (f.length > 160) errors.footer = "Footer: up to 160 characters";
    else v.footer = f;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: v };
}

/** "https://docs.google.com/spreadsheets/d/<id>/edit#gid=123" → its CSV download link (sheet must be shared "anyone with the link"). */
export function sheetCsvUrl(raw: string): string {
  const m = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})(?:\/[^?#]*)?(?:\?[^#]*)?(?:#gid=(\d+))?/.exec(raw);
  if (!m || /\/export\?/.test(raw) || /\/pub\?/.test(raw)) return raw;
  const gid = m[2] ?? /[?&]gid=(\d+)/.exec(raw)?.[1];
  return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? `&gid=${gid}` : ""}`;
}

export function checkSync(body: Record<string, unknown>, cur: SyncSettings, production = process.env.NODE_ENV === "production"): { ok: true; value: SyncSettings } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const v: SyncSettings = { ...cur };
  if (has(body, "url")) {
    const u = typeof body.url === "string" ? body.url.trim() : "";
    if (!u) v.url = "";
    else {
      try {
        const p = new URL(u);
        const local = ["localhost", "127.0.0.1"].includes(p.hostname);
        if (p.protocol !== "https:" && !(p.protocol === "http:" && local && !production)) errors.url = "Use an https:// link";
        else if (p.username || p.password) errors.url = "Don't put a password in the link";
        else if (u.length > 1000) errors.url = "Link is too long";
        else v.url = u;
      } catch {
        errors.url = "This isn't a link (it must start with https://)";
      }
    }
  }
  if (has(body, "format")) {
    if (body.format === "auto" || body.format === "csv" || body.format === "json") v.format = body.format;
    else errors.format = "Format: auto, CSV or JSON";
  }
  if (has(body, "everyMinutes")) {
    const n = Number(body.everyMinutes);
    if ((SYNC_EVERY as readonly number[]).includes(n)) v.everyMinutes = n as SyncSettings["everyMinutes"];
    else errors.everyMinutes = "Every 15 minutes, hour, 6 hours or day";
  }
  if (has(body, "fields")) {
    const f = Array.isArray(body.fields) ? body.fields.filter((x): x is "status" | "price" => x === "status" || x === "price") : [];
    if (!f.length) errors.fields = "Keep at least status or price";
    else v.fields = [...new Set(f)];
  }
  if (has(body, "enabled")) v.enabled = body.enabled === true;
  if (v.enabled && !v.url && !errors.url) errors.url = "Add the link first";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: v };
}
