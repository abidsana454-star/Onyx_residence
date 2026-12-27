import fs from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import sharp from "sharp";
import type { ProjectRec } from "../auth/store.js";
import type { InvUnit, InventoryStore, UnitType } from "../admin/inventory.js";
import type { JobQueue } from "../jobs/queue.js";
import type { StorageDriver } from "../storage/driver.js";

/**
 * P9 week 31 — "PDF templates": a branded A4 sheet per unit, in the project's own colours and logo.
 * Two looks (Classic: colour band header · Minimal: white with a thin rule). Batch = one PDF with a page per unit,
 * made in a background job and kept for download. Built-in PDF fonts → no font files, no network.
 * Plan pictures: data-URL images, or files in the website's /public folder (WEB_PUBLIC_DIR, default ../web/public).
 */
const SQFT = 10.7639;
const A4 = { w: 595.28, h: 841.89 };
const M = 40;

type Img = Buffer | null;
const STATUS: Record<string, { label: string; color: string }> = {
  available: { label: "AVAILABLE", color: "#1F9D55" },
  reserved: { label: "RESERVED", color: "#B7791F" },
  sold: { label: "SOLD", color: "#C53030" },
};

/** Any picture we can reach → PNG/JPEG bytes pdfkit understands (WebP, AVIF, SVG are converted). */
export async function loadImage(src: string | null | undefined, maxPx = 1400): Promise<Img> {
  if (!src) return null;
  try {
    let buf: Buffer | null = null;
    if (src.startsWith("data:")) buf = Buffer.from(src.slice(src.indexOf(",") + 1), "base64");
    else if (src.startsWith("/") && !src.startsWith("//")) {
      const root = path.resolve(process.env.WEB_PUBLIC_DIR || path.resolve(process.cwd(), "../web/public"));
      const file = path.resolve(root, "." + decodeURIComponent(src.split("?")[0]));
      if (!file.startsWith(root + path.sep)) return null; // no ../ tricks
      buf = await fs.readFile(file);
    }
    if (!buf) return null;
    return await sharp(buf).flatten({ background: "#ffffff" }).resize({ width: maxPx, height: maxPx, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  } catch {
    return null;
  }
}

const money = (n: number, cur: string) => (cur === "PKR" ? (n >= 10_000_000 ? `PKR ${(n / 10_000_000).toFixed(2).replace(/\.?0+$/, "")} Crore` : n >= 100_000 ? `PKR ${(n / 100_000).toFixed(1).replace(/\.0$/, "")} Lakh` : `PKR ${n.toLocaleString("en-US")}`) : `${cur === "USD" ? "$" : cur + " "}${n.toLocaleString("en-US")}`);

export type SheetData = { project: ProjectRec; units: InvUnit[]; types: Map<string, UnitType>; logo: Img; plans: Map<string, Img> };

export async function sheetData(project: ProjectRec, inv: InventoryStore, units: InvUnit[]): Promise<SheetData> {
  const types = new Map((await inv.unitTypes(project.id)).map((t) => [t.id, t]));
  const plans = new Map<string, Img>();
  if (project.automation.pdf.showPlan)
    for (const t of types.values()) plans.set(t.id, await loadImage(t.plans.find((p) => p.kind === "FLOOR_PLAN")?.url ?? t.plans[0]?.url ?? t.imageUrl));
  return { project, units, types, logo: await loadImage(project.branding.logoUrl, 600), plans };
}

/** One PDF: a page per unit. */
export function renderSheets(d: SheetData): Promise<Buffer> {
  const p = d.project;
  const t = p.automation.pdf;
  const primary = p.branding.primaryColor || "#114046";
  const accent = p.branding.accentColor || "#5BA7B1";
  const doc = new PDFDocument({ size: "A4", margin: M, info: { Title: `${p.name} — unit sheets`, Author: p.name, Creator: "Onyx Renders" }, autoFirstPage: false });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((ok) => doc.on("end", () => ok(Buffer.concat(chunks))));
  const content = p.content[p.defaultLanguage] ?? p.content.en ?? null;
  const showPrice = t.showPrice && p.showPrices;

  d.units.forEach((u, i) => {
    doc.addPage();
    const type = u.typeId ? d.types.get(u.typeId) : undefined;
    // header
    let y = M;
    if (t.style === "classic") {
      doc.rect(0, 0, A4.w, 96).fill(primary);
      if (d.logo) doc.image(d.logo, M, 22, { fit: [120, 52], valign: "center" });
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(20).text(p.name, d.logo ? M + 136 : M, 30, { width: 330 });
      if (p.city) doc.font("Helvetica").fontSize(10).fillColor("#ffffff").opacity(0.8).text(p.city, d.logo ? M + 136 : M, 56).opacity(1);
      y = 120;
    } else {
      if (d.logo) doc.image(d.logo, M, M - 6, { fit: [100, 40] });
      doc.fillColor(primary).font("Helvetica-Bold").fontSize(18).text(p.name, d.logo ? M + 116 : M, M + 2, { width: 340 });
      if (p.city) doc.font("Helvetica").fontSize(9.5).fillColor("#6b7779").text(p.city, d.logo ? M + 116 : M, M + 24);
      doc.moveTo(M, M + 52).lineTo(A4.w - M, M + 52).lineWidth(1).strokeColor(accent).stroke();
      y = M + 72;
    }
    // title + status + price
    doc.fillColor("#10181a").font("Helvetica-Bold").fontSize(30).text(`Unit ${u.code}`, M, y);
    const st = STATUS[u.status] ?? STATUS.available;
    doc.roundedRect(A4.w - M - 92, y + 6, 92, 22, 11).fill(st.color);
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(9).text(st.label, A4.w - M - 92, y + 13, { width: 92, align: "center" });
    y += 42;
    doc.fillColor("#5b6668").font("Helvetica").fontSize(11).text([type ? `${type.name}` : null, `Building ${u.section}`, `Floor ${u.floor}`].filter(Boolean).join("  ·  "), M, y);
    y += 22;
    if (u.status !== "sold") {
      doc.fillColor(primary).font("Helvetica-Bold").fontSize(18).text(showPrice && u.price != null ? money(u.price, p.currency) : "Price on request", M, y);
      y += 30;
    } else y += 6;

    // facts
    const facts: [string, string][] = [
      ["Bedrooms / rooms", String(u.rooms)],
      ...(type?.bathrooms ? ([["Bathrooms", String(type.bathrooms)]] as [string, string][]) : []),
      ["Area", `${u.area} m²  (${Math.round(u.area * SQFT).toLocaleString("en-US")} sq ft)`],
      ...(u.terrace ? ([["Terrace / porch", `${u.terrace} m²`]] as [string, string][]) : []),
      ...(u.orientation && u.orientation !== "—" ? ([["Faces", u.orientation]] as [string, string][]) : []),
    ];
    const colW = (A4.w - 2 * M - 12) / 2;
    facts.forEach(([k, v], j) => {
      const x = M + (j % 2) * (colW + 12);
      const yy = y + Math.floor(j / 2) * 46;
      doc.roundedRect(x, yy, colW, 38, 6).fill("#f3f6f6");
      doc.fillColor("#7b8789").font("Helvetica").fontSize(8).text(k.toUpperCase(), x + 10, yy + 7, { characterSpacing: 0.6 });
      doc.fillColor("#10181a").font("Helvetica-Bold").fontSize(12).text(v, x + 10, yy + 19);
    });
    y += Math.ceil(facts.length / 2) * 46 + 10;

    // plan
    const plan = type ? d.plans.get(type.id) : null;
    const footerTop = A4.h - M - (t.showContact ? 92 : 40);
    if (plan) {
      const h = footerTop - y - 16;
      if (h > 120) {
        doc.image(plan, M, y, { fit: [A4.w - 2 * M, h], align: "center", valign: "center" });
        y += h + 8;
      }
    } else if (type?.description) {
      doc.fillColor("#334044").font("Helvetica").fontSize(11).text(type.description, M, y, { width: A4.w - 2 * M });
    }

    // contact
    if (t.showContact) {
      const c = p.contact;
      const lines = [c.name, c.phone && `Phone ${c.phone}`, c.whatsapp && `WhatsApp ${c.whatsapp}`, c.email, c.address].filter(Boolean) as string[];
      doc.moveTo(M, footerTop).lineTo(A4.w - M, footerTop).lineWidth(0.6).strokeColor("#d9dedd").stroke();
      doc.fillColor(primary).font("Helvetica-Bold").fontSize(10).text(content?.ctaLabel || "Contact us", M, footerTop + 10);
      doc.fillColor("#334044").font("Helvetica").fontSize(9.5).text(lines.length ? lines.join("   ·   ") : "Ask our sales team", M, footerTop + 26, { width: A4.w - 2 * M });
      if (content?.contactNote) doc.fillColor("#6b7779").fontSize(8.5).text(content.contactNote, M, footerTop + 44, { width: A4.w - 2 * M });
    }
    // footer
    const foot = [t.footer || content?.disclaimer || "Images and plans are for illustration only and may change.", `${new Date().toISOString().slice(0, 10)} · page ${i + 1} of ${d.units.length}`];
    doc.fillColor("#8a9597").font("Helvetica").fontSize(7.5).text(foot[0], M, A4.h - M - 16, { width: A4.w - 2 * M - 110, lineBreak: true, height: 20, ellipsis: true });
    doc.text(foot[1], A4.w - M - 110, A4.h - M - 16, { width: 110, align: "right" });
  });
  if (!d.units.length) {
    doc.addPage();
    doc.font("Helvetica").fontSize(14).fillColor("#10181a").text("No units match.", M, M);
  }
  doc.end();
  return done;
}

export const pdfKey = (projectId: string, jobId: string) => `generated/${projectId}/pdf/${jobId}.pdf`;

export function registerPdfJobs(queue: JobQueue, deps: { getProject: (id: string) => Promise<ProjectRec | null>; inv: InventoryStore; storage: StorageDriver }) {
  queue.handle("pdf.batch", async ({ job, progress }) => {
    const p = await deps.getProject(String(job.payload.projectId));
    if (!p) throw new Error("Project not found");
    const status = job.payload.status as string | undefined;
    const units = (await deps.inv.allUnits(p.id)).filter((u) => !status || u.status === status).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
    await progress(0.1, `${units.length} units`);
    const data = await sheetData(p, deps.inv, units);
    await progress(0.4, "Drawing pages");
    const pdf = await renderSheets(data);
    const key = pdfKey(p.id, job.id);
    await deps.storage.put(key, pdf, "application/pdf");
    await progress(1, `${units.length} pages ready`);
    return { key, pages: Math.max(1, units.length), bytes: pdf.length, fileName: `${p.slug}-unit-sheets${status ? `-${status}` : ""}.pdf` };
  });
}
