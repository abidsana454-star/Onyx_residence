import { Router, type NextFunction, type Request, type Response } from "express";
import { canSeeOrg } from "../auth/access.js";
import { getSession, requireAuth } from "../auth/middleware.js";
import type { AdminStore, ProjectRec } from "../auth/store.js";
import type { InventoryStore } from "../admin/inventory.js";
import { rateLimit } from "../security/middleware.js";
import { siteUrls } from "../projects/site.js";
import { renderSheets, sheetData } from "../pdf/unitSheet.js";

const wrap = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

/**
 * Showcase: all projects of ONE company on one page (client request "add multiple projects showcase").
 * Public page /showcase/<company-slug> lists only that company's published, public projects — never another company's.
 * Members of the company (and the Onyx team) also see their drafts, marked as drafts.
 */
export function showcaseRouter(store: AdminStore, inv: InventoryStore) {
  const r = Router();

  async function card(p: ProjectRec) {
    const units = await inv.allUnits(p.id);
    const prices = p.showPrices ? units.filter((u) => u.status === "available" && u.price != null).map((u) => u.price as number) : [];
    const types = [...new Set(units.map((u) => u.typeCode).filter(Boolean))];
    return {
      slug: p.slug, name: p.name, city: p.city, tagline: p.tagline, heroImageUrl: p.heroImageUrl ?? p.branding.shareImageUrl ?? null,
      logoUrl: p.branding.logoUrl ?? null, primaryColor: p.branding.primaryColor, accentColor: p.branding.accentColor,
      published: p.published, visibility: p.visibility, currency: p.currency,
      units: { total: units.length, available: units.filter((u) => u.status === "available").length, sold: units.filter((u) => u.status === "sold").length },
      priceFrom: prices.length ? Math.min(...prices) : null, types: types.length,
      url: siteUrls(p.site).all[0] ?? null,
    };
  }
  const shownPublicly = (p: ProjectRec) => p.published && p.visibility !== "PRIVATE";

  r.get(
    "/showcase/:org",
    rateLimit({ windowMs: 60_000, max: 240 }),
    wrap(async (req, res) => {
      const org = await store.orgBySlug(String(req.params.org));
      const s = getSession(req);
      const member = !!(org && s && canSeeOrg(s, org.id));
      const projects = org ? (await store.listProjects({ organizationId: org.id })).filter((p) => member || shownPublicly(p)) : [];
      if (!org || (!member && projects.length === 0)) {
        res.status(404).json({ error: { code: "not_found", message: "Showcase not found" } });
        return;
      }
      const full = await Promise.all(projects.map((p) => store.getProject(p.id)));
      const cards = await Promise.all(full.filter((p): p is ProjectRec => !!p).map(card));
      cards.sort((a, b) => Number(b.published) - Number(a.published) || a.name.localeCompare(b.name));
      res.setHeader("Cache-Control", "no-store");
      res.json({ company: { name: org.name.replace(/\s*\(client\)\s*$/i, ""), slug: org.slug }, projects: cards, preview: member });
    })
  );

  // Public brochure: one branded A4 page for a home of a published, public project (website "Download brochure").
  r.get(
    "/projects/:slug/brochure/:code",
    rateLimit({ windowMs: 60_000, max: 30 }),
    wrap(async (req, res) => {
      const slug = String(req.params.slug);
      const code = String(req.params.code).replace(/\.pdf$/i, "").toUpperCase();
      const p = (await store.listProjects({})).find((x) => x.slug === slug || x.id === slug);
      const full = p ? await store.getProject(p.id) : null;
      const unit = full && shownPublicly(full) ? (await inv.allUnits(full.id)).find((u) => u.code.toUpperCase() === code) : null;
      if (!full || !unit) {
        res.status(404).json({ error: { code: "not_found", message: "Brochure not found" } });
        return;
      }
      const pdf = await renderSheets(await sheetData(full, inv, [unit]));
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${full.slug}-${unit.code}.pdf"`);
      res.setHeader("Cache-Control", "public, max-age=300");
      res.send(pdf);
    })
  );

  // Admin: which projects of this company are on the showcase, and the link to share.
  r.get(
    "/admin/showcase/:projectId",
    requireAuth,
    wrap(async (req, res) => {
      const p = await store.getProject(String(req.params.projectId));
      if (!p || !canSeeOrg(req.session!, p.organizationId) || !p.organizationId) {
        res.status(404).json({ error: { code: "not_found", message: "Project not found" } });
        return;
      }
      const org = (await store.listOrganizations()).find((o) => o.id === p.organizationId);
      const all = await Promise.all((await store.listProjects({ organizationId: p.organizationId })).map((x) => store.getProject(x.id)));
      const rows = await Promise.all(all.filter((x): x is ProjectRec => !!x).map(async (x) => ({ ...(await card(x)), id: x.id, shown: shownPublicly(x), why: !x.published ? "Draft — publish it in Project settings" : x.visibility === "PRIVATE" ? "Private project" : null })));
      rows.sort((a, b) => a.name.localeCompare(b.name));
      res.json({ company: org ? { name: org.name, slug: org.slug } : null, projects: rows });
    })
  );
  return r;
}
