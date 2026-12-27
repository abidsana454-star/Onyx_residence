import { randomBytes } from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { canSeeOrg } from "../auth/access.js";
import { getSession, requirePermission } from "../auth/middleware.js";
import type { AdminStore, ProjectRec } from "../auth/store.js";
import { rateLimit } from "../security/middleware.js";
import { audit } from "../admin/audit.js";
import { checkBranding, checkContent, checkNotifications, EMPTY_BLOCK, FONTS, whatsappLink } from "../projects/extras.js";
import { LANGUAGES } from "../projects/settings.js";
import { slugify } from "../projects/validate.js";
import type { InventoryStore } from "../admin/inventory.js";
import type { ValidUnit } from "../import/validator.js";

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
const fail = (res: Response, status: number, message: string, fields?: Record<string, string>) => res.status(status).json({ error: { code: status === 409 ? "duplicate" : "invalid", message, fields } });

/** What buyers may see of a project (no internal ids, no preview token). */
export async function publicProfile(p: ProjectRec, inv: InventoryStore) {
  const units = await inv.allUnits(p.id);
  const counts = { available: 0, reserved: 0, sold: 0 };
  for (const u of units) counts[u.status]++;
  return {
    name: p.name, slug: p.slug, city: p.city, tagline: p.tagline, heroImageUrl: p.heroImageUrl, published: p.published,
    branding: p.branding, fonts: FONTS.filter((f) => f.id === p.branding.headingFont || f.id === p.branding.bodyFont),
    languages: p.languages, defaultLanguage: p.defaultLanguage, content: p.content, contact: p.contact, currency: p.currency, showPrices: p.showPrices,
    whatsapp: whatsappLink(p.notifications, p.name),
    units: { total: units.length, ...counts },
    sample: units.filter((u) => u.status === "available").slice(0, 12).map((u) => ({ code: u.code, section: u.section, floor: u.floor, rooms: u.rooms, area: u.area, price: p.showPrices ? u.price : null, type: u.typeCode })),
  };
}

/**
 * Week 26–27 project admin: branding (live preview in the panel), content per language, lead notifications,
 * draft / published + private preview link, duplicate project. Plus the public profile and preview endpoints. Mounted at /api.
 */
export function projectExtrasRouter(store: AdminStore, inv: InventoryStore, hooks: { onProjectChanged?: (slug: string) => void } = {}) {
  const r = Router();
  const changed = (p: ProjectRec) => hooks.onProjectChanged?.(p.slug);

  async function ownProject(req: Request, res: Response) {
    const p = await store.getProject(req.params.id);
    if (!p || !canSeeOrg(req.session!, p.organizationId)) {
      res.status(404).json({ error: { code: "not_found", message: "Project not found" } });
      return null;
    }
    return p;
  }

  /* ───────────── branding ───────────── */
  r.get(
    "/admin/projects/:id/branding",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      res.json({ branding: p.branding, fonts: FONTS, project: { name: p.name, tagline: p.tagline, city: p.city } });
    })
  );
  r.put(
    "/admin/projects/:id/branding",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const check = checkBranding(req.body ?? {}, p.branding);
      if (!check.ok) return fail(res, 422, Object.values(check.errors)[0], check.errors);
      const before = { ...p.branding };
      const saved = await store.updateProjectExtras(p.id, { branding: check.value });
      const what = (["logoUrl", "faviconUrl", "shareImageUrl", "primaryColor", "accentColor", "headingFont", "bodyFont"] as const)
        .filter((k) => before[k] !== check.value[k])
        .map((k) => ({ logoUrl: "logo", faviconUrl: "favicon", shareImageUrl: "share image", primaryColor: `main colour ${check.value.primaryColor}`, accentColor: `accent ${check.value.accentColor}`, headingFont: `heading font ${check.value.headingFont}`, bodyFont: `text font ${check.value.bodyFont}` })[k]);
      if (what.length) await audit(store, req, { action: "branding.update", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: branding — ${what.join(", ")}` });
      changed(p);
      res.json({ branding: saved.branding });
    })
  );

  /* ───────────── content per language ───────────── */
  r.get(
    "/admin/projects/:id/content",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const content = Object.fromEntries(p.languages.map((l) => [l, { ...EMPTY_BLOCK, ...(p.content[l] ?? {}) }]));
      res.json({ content, languages: LANGUAGES.filter((l) => p.languages.includes(l.code)), defaultLanguage: p.defaultLanguage, contact: p.contact });
    })
  );
  r.put(
    "/admin/projects/:id/content",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const before = structuredClone(p.content); // (the memory store hands out live objects)
      const check = checkContent(req.body, p.languages, before);
      if (!check.ok) return fail(res, 422, Object.values(check.errors)[0], check.errors);
      const saved = await store.updateProjectExtras(p.id, { content: { ...before, ...check.value } });
      const langs = Object.keys(check.value).filter((l) => JSON.stringify(check.value[l]) !== JSON.stringify(before[l] ?? EMPTY_BLOCK));
      if (langs.length) await audit(store, req, { action: "content.update", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: texts updated (${langs.map((l) => LANGUAGES.find((x) => x.code === l)?.label ?? l).join(", ")})` });
      changed(p);
      res.json({ content: saved.content });
    })
  );

  /* ───────────── notifications ───────────── */
  r.get(
    "/admin/projects/:id/notifications",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const members = await store.listMembers({ organizationId: p.organizationId ?? undefined });
      res.json({ notifications: p.notifications, members: members.map((m) => ({ id: m.id, name: m.name, email: m.email, role: m.role })), fallback: process.env.LEADS_NOTIFY_EMAIL ?? null, emailReady: !!process.env.RESEND_API_KEY });
    })
  );
  r.put(
    "/admin/projects/:id/notifications",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const members = await store.listMembers({ organizationId: p.organizationId ?? undefined });
      const check = checkNotifications(req.body ?? {}, p.notifications, new Set(members.map((m) => m.id)));
      if (!check.ok) return fail(res, 422, Object.values(check.errors)[0], check.errors);
      const saved = await store.updateProjectExtras(p.id, { notifications: check.value });
      const who = [...members.filter((m) => check.value.memberIds.includes(m.id)).map((m) => m.name), ...check.value.emails];
      await audit(store, req, { action: "notifications.update", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: lead e-mails go to ${who.length ? who.join(", ") : "the default address"}${check.value.whatsapp ? `; WhatsApp ${check.value.whatsapp}` : ""}` });
      changed(p);
      res.json({ notifications: saved.notifications });
    })
  );

  /* ───────────── draft / published + private preview link ───────────── */
  r.put(
    "/admin/projects/:id/publish",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const published = req.body?.published === true;
      const was = p.published;
      const saved = published === was ? p : await store.updateProjectExtras(p.id, { published });
      if (published !== was) await audit(store, req, { action: published ? "project.publish" : "project.unpublish", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: ${published ? "published — buyers can see it" : "back to draft — hidden from buyers"}` });
      changed(p);
      res.json({ published: saved.published, previewToken: saved.previewToken });
    })
  );
  r.post(
    "/admin/projects/:id/preview-link",
    rateLimit({ windowMs: 60_000, max: 20 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const token = randomBytes(24).toString("base64url");
      const had = !!p.previewToken;
      await store.updateProjectExtras(p.id, { previewToken: token });
      await audit(store, req, { action: "preview.link", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: ${had ? "new private preview link (the old one stopped working)" : "created a private preview link"}` });
      res.status(201).json({ previewToken: token });
    })
  );
  r.delete(
    "/admin/projects/:id/preview-link",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const had = !!p.previewToken;
      await store.updateProjectExtras(p.id, { previewToken: null });
      if (had) await audit(store, req, { action: "preview.link", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: switched the private preview link off` });
      res.status(204).end();
    })
  );

  /* ───────────── duplicate project (template) ───────────── */
  r.post(
    "/admin/projects/:id/duplicate",
    rateLimit({ windowMs: 60_000, max: 10 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const src = await ownProject(req, res);
      if (!src) return;
      const name = String(req.body?.name ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
      if (name.length < 2) return fail(res, 422, "Name the new project (2–60 characters)", { name: "2–60 characters" });
      if (await store.nameTaken(name)) return fail(res, 409, "A project with this name already exists", { name: "Already used" });
      const units = ["none", "available", "keep"].includes(req.body?.units) ? (req.body.units as "none" | "available" | "keep") : "available";
      const base = slugify(name);
      let slug = base;
      for (let i = 2; await store.slugTaken(slug); i++) slug = `${base}-${i}`;
      const copy = await store.createProject({
        name, slug, city: src.city, tagline: src.tagline, heroImageUrl: src.heroImageUrl ?? "", floors: src.floors,
        hotspots: structuredClone(src.hotspots), visibility: src.visibility, organizationId: src.organizationId,
      });
      await store.updateProjectSettings(copy.id, { name, slug, currency: src.currency, languages: [...src.languages], defaultLanguage: src.defaultLanguage, showPrices: src.showPrices, contact: { ...src.contact } });
      // a copy always starts as a draft, without the original's preview link
      await store.updateProjectExtras(copy.id, { published: false, previewToken: null, branding: structuredClone(src.branding), content: structuredClone(src.content), notifications: structuredClone(src.notifications) });
      // structure + unit types (+ their plans) + optionally units
      const sections = await inv.sections(src.id);
      if (sections.length) await inv.saveStructure(copy.id, sections.map((s) => ({ name: s.name, floors: s.floors.map((f) => ({ ...f })) })));
      for (const t of await inv.unitTypes(src.id)) {
        await inv.createType(copy.id, { code: t.code, name: t.name, rooms: t.rooms, bathrooms: t.bathrooms, area: t.area, description: t.description, imageUrl: t.imageUrl, plans: t.plans.map(({ kind, title, url, sortOrder }) => ({ kind, title, url, sortOrder })) });
      }
      let copied = 0;
      if (units !== "none") {
        const rows: ValidUnit[] = (await inv.allUnits(src.id)).map((u) => ({
          code: u.code, building: u.section, floor: u.floor, rooms: u.rooms, area: u.area, terrace: u.terrace,
          price: u.price, status: units === "keep" ? u.status : "available", orientation: u.orientation, type: u.typeCode,
        }));
        if (rows.length) copied = (await inv.importUnits(copy.id, rows, { mode: "upsert", createSections: true })).inserted;
      }
      await audit(store, req, { action: "project.duplicate", entity: "project", entityId: copy.id, organizationId: copy.organizationId, summary: `Duplicated ${src.name} → ${name} (draft; ${sections.length} sections, ${copied} units${units === "available" ? " set to available" : ""})` });
      res.status(201).json({ project: { id: copy.id, name, slug, published: false }, copied: { sections: sections.length, units: copied } });
    })
  );

  /* ───────────── public ───────────── */
  // Profile for the website (branding, texts, contact, WhatsApp). Drafts only for members of the company.
  r.get(
    "/projects/:slug/profile",
    rateLimit({ windowMs: 60_000, max: 120 }),
    wrap(async (req, res) => {
      const ref = await store.projectBySlug(String(req.params.slug));
      const s = getSession(req);
      const member = !!(ref && s && canSeeOrg(s, ref.organizationId));
      if (!ref || (ref.visibility === "PRIVATE" && !member) || (!ref.published && !member)) return res.status(404).json({ error: { code: "not_found", message: "Project not found" } });
      const p = (await store.getProject(ref.id))!;
      res.setHeader("Cache-Control", "no-store");
      res.json({ project: await publicProfile(p, inv) });
    })
  );
  // Private preview link for clients: works for drafts, no sign-in.
  r.get(
    "/preview/:token",
    rateLimit({ windowMs: 60_000, max: 60 }),
    wrap(async (req, res) => {
      const token = String(req.params.token);
      const p = /^[A-Za-z0-9_-]{20,80}$/.test(token) ? await store.projectByPreviewToken(token) : null;
      if (!p) return res.status(404).json({ error: { code: "not_found", message: "This preview link doesn't work any more — ask for a new one" } });
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Robots-Tag", "noindex");
      res.json({ project: await publicProfile(p, inv) });
    })
  );

  return r;
}
