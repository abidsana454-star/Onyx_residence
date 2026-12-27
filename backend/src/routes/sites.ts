import { promises as dnsPromises } from "node:dns";
import { Router, type NextFunction, type Request, type Response } from "express";
import { canSeeOrg } from "../auth/access.js";
import { getSession, requirePermission } from "../auth/middleware.js";
import type { AdminStore, ProjectRec } from "../auth/store.js";
import { rateLimit } from "../security/middleware.js";
import { audit } from "../admin/audit.js";
import type { InventoryStore } from "../admin/inventory.js";
import { publicProfile } from "./projectExtras.js";
import {
  checkCustomDomain, checkEmbed, checkIntro, checkSubdomain, dataUrlBytes, EMBED_MODES, frameAncestors, normaliseHost,
  originAllowed, siteConfig, siteUrls, suggestSubdomain, type EmbedMode, type SiteDomain, type SiteSettings,
} from "../projects/site.js";

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
const fail = (res: Response, status: number, message: string, fields?: Record<string, string>) => res.status(status).json({ error: { code: status === 409 ? "duplicate" : "invalid", message, fields } });
const notFound = (res: Response) => res.status(404).json({ error: { code: "not_found", message: "Project not found" } });

/** DNS lookups — swapped for a fake in tests. */
export type DnsLookup = { cname(host: string): Promise<string[]>; a(host: string): Promise<string[]> };
const withTimeout = <T>(p: Promise<T>, ms = 4000) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
export const realDns: DnsLookup = {
  cname: (h) => withTimeout(dnsPromises.resolveCname(h)),
  a: (h) => withTimeout(dnsPromises.resolve4(h)),
};

/** Does `host` point at our sites server? CNAME → CNAME_TARGET, or (root domains) the same A records. */
export async function verifyHost(host: string, dns: DnsLookup): Promise<{ status: SiteDomain["status"]; message: string | null }> {
  const { cnameTarget, production } = siteConfig();
  if (!production && host.endsWith(".localhost")) return { status: "active", message: "Local test address — opens on this computer only" };
  const strip = (h: string) => h.toLowerCase().replace(/\.+$/, "");
  try {
    const c = (await dns.cname(host)).map(strip);
    if (c.includes(cnameTarget)) return { status: "active", message: null };
    if (c.length) return { status: "failed", message: `${host} points to ${c[0]} — change the CNAME record to ${cnameTarget}` };
  } catch {
    /* no CNAME (normal for root domains) → try A records */
  }
  try {
    const [mine, theirs] = await Promise.all([dns.a(cnameTarget), dns.a(host)]);
    if (theirs.length && theirs.some((ip) => mine.includes(ip))) return { status: "active", message: null };
    if (theirs.length) return { status: "failed", message: `${host} points to ${theirs[0]} — it must point to ${cnameTarget}` };
  } catch {
    /* nothing found */
  }
  return { status: "failed", message: `No DNS record found for ${host} yet. Add the CNAME record below — after saving it can take from a few minutes up to 24 hours.` };
}

/** Storage + counts per project, for pricing (roadmap day "Usage tracking"). */
export async function projectUsage(store: AdminStore, inv: InventoryStore, p: ProjectRec) {
  const [files, units, types, views, leads] = await Promise.all([
    store.listFiles({ projectId: p.id }),
    inv.allUnits(p.id),
    inv.unitTypes(p.id),
    inv.views(p.id),
    store.listLeads({ organizationId: p.organizationId ?? undefined }, 100_000),
  ]);
  const ready = files.filter((f) => f.status === "READY");
  const byKind: Record<string, { files: number; bytes: number }> = {};
  for (const f of ready) {
    byKind[f.kind] ??= { files: 0, bytes: 0 };
    byKind[f.kind].files++;
    byKind[f.kind].bytes += f.size;
  }
  // pictures saved inside the settings (logo, favicon, share image, intro background, unit-type images and plans)
  const inline =
    dataUrlBytes(p.branding.logoUrl) + dataUrlBytes(p.branding.faviconUrl) + dataUrlBytes(p.branding.shareImageUrl) + dataUrlBytes(p.site.intro.imageUrl) +
    types.reduce((n, t) => n + dataUrlBytes(t.imageUrl) + t.plans.reduce((m, pl) => m + dataUrlBytes(pl.url), 0), 0);
  if (inline) byKind.SETTINGS = { files: 0, bytes: inline };
  const mine = leads.filter((l) => l.projectId === p.id);
  const since = Date.now() - 30 * 86400_000;
  const statuses = { available: 0, reserved: 0, sold: 0 };
  for (const u of units) statuses[u.status]++;
  return {
    storageBytes: Object.values(byKind).reduce((n, k) => n + k.bytes, 0),
    byKind,
    files: ready.length,
    uploading: files.length - ready.length,
    units: units.length,
    unitStatus: statuses,
    unitTypes: types.length,
    views: views.length,
    frames: views.reduce((n, v) => n + v.frames.day.length + v.frames.night.length, 0),
    leads: { total: mine.length, last30Days: mine.filter((l) => l.createdAt.getTime() >= since).length },
    measuredAt: new Date().toISOString(),
  };
}

const siteJson = (p: ProjectRec) => {
  const cfg = siteConfig();
  return {
    site: p.site,
    urls: siteUrls(p.site),
    root: cfg.root,
    cnameTarget: cfg.cnameTarget,
    webUrl: cfg.webUrl,
    suggestion: suggestSubdomain(p.slug),
    published: p.published,
    slug: p.slug,
  };
};

/**
 * P8 weeks 28–29 — multi-project sites + embed. Mounted at /api.
 * Admin: subdomain, custom domains (+ DNS check), intro screen, embed settings, usage, projects index (Onyx team).
 * Public: host → project, TLS on-demand check, site data, embed policy (frame-ancestors).
 */
export function sitesRouter(store: AdminStore, inv: InventoryStore, opts: { dns?: DnsLookup; onSiteChanged?: (p: ProjectRec) => void } = {}) {
  const r = Router();
  const dns = opts.dns ?? realDns;
  const changed = (p: ProjectRec) => opts.onSiteChanged?.(p);

  async function ownProject(req: Request, res: Response) {
    const p = await store.getProject(req.params.id);
    if (!p || !canSeeOrg(req.session!, p.organizationId)) {
      notFound(res);
      return null;
    }
    return p;
  }
  const save = (p: ProjectRec, site: SiteSettings) => store.updateProjectExtras(p.id, { site });

  /* ───────────── addresses ───────────── */
  r.get(
    "/admin/projects/:id/site",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (p) res.json(siteJson(p));
    })
  );

  r.put(
    "/admin/projects/:id/site/subdomain",
    rateLimit({ windowMs: 60_000, max: 30 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const c = checkSubdomain(req.body?.subdomain);
      if (!c.ok) return fail(res, 422, c.error, { subdomain: c.error });
      const before = p.site.subdomain;
      if (c.value === before) return res.json(siteJson(p));
      if (c.value) {
        const other = await store.projectByHost(`${c.value}.${siteConfig().root}`);
        if (other && other.id !== p.id) return fail(res, 409, `${c.value}.${siteConfig().root} is already used by another project`, { subdomain: "Already used" });
      }
      const saved = await save(p, { ...structuredClone(p.site), subdomain: c.value });
      const root = siteConfig().root;
      await audit(store, req, {
        action: "domain.subdomain", entity: "project", entityId: p.id, organizationId: p.organizationId,
        summary: `${p.name}: address ${c.value ? `${c.value}.${root}` : "removed"}${before ? ` (was ${before}.${root})` : ""}`,
      });
      changed(saved);
      res.json(siteJson(saved));
    })
  );

  r.post(
    "/admin/projects/:id/site/domains",
    rateLimit({ windowMs: 60_000, max: 20 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const c = checkCustomDomain(req.body?.host);
      if (!c.ok) return fail(res, 422, c.error, { host: c.error });
      if (p.site.domains.length >= 5) return fail(res, 422, "Up to 5 custom domains per project", { host: "Limit reached" });
      if (p.site.domains.some((d) => d.host === c.value)) return fail(res, 409, `${c.value} is already on this project`, { host: "Already added" });
      const other = await store.projectByHost(c.value);
      if (other && other.id !== p.id) return fail(res, 409, `${c.value} is already used by another project`, { host: "Already used" });
      const check = await verifyHost(c.value, dns);
      const now = new Date().toISOString();
      const d: SiteDomain = { host: c.value, status: check.status === "active" ? "active" : "pending", addedAt: now, checkedAt: now, message: check.message };
      const saved = await save(p, { ...structuredClone(p.site), domains: [...structuredClone(p.site.domains), d] });
      await audit(store, req, { action: "domain.add", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: custom domain ${c.value} added (${d.status === "active" ? "working" : "waiting for DNS"})` });
      changed(saved);
      res.status(201).json(siteJson(saved));
    })
  );

  r.post(
    "/admin/projects/:id/site/domains/:host/verify",
    rateLimit({ windowMs: 60_000, max: 30 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const host = normaliseHost(req.params.host);
      const i = p.site.domains.findIndex((d) => d.host === host);
      if (i < 0) return res.status(404).json({ error: { code: "not_found", message: "This domain isn't on the project" } });
      const before = p.site.domains[i].status;
      const check = await verifyHost(host, dns);
      const domains = structuredClone(p.site.domains);
      domains[i] = { ...domains[i], status: check.status, checkedAt: new Date().toISOString(), message: check.message };
      const saved = await save(p, { ...structuredClone(p.site), domains });
      if (before !== check.status) await audit(store, req, { action: "domain.verify", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: ${host} — ${check.status === "active" ? "DNS is correct, the domain works" : "DNS not correct yet"}` });
      changed(saved);
      res.json(siteJson(saved));
    })
  );

  r.delete(
    "/admin/projects/:id/site/domains/:host",
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const host = normaliseHost(req.params.host);
      if (!p.site.domains.some((d) => d.host === host)) return res.status(404).json({ error: { code: "not_found", message: "This domain isn't on the project" } });
      const saved = await save(p, { ...structuredClone(p.site), domains: p.site.domains.filter((d) => d.host !== host).map((d) => ({ ...d })) });
      await audit(store, req, { action: "domain.remove", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: custom domain ${host} removed` });
      changed(saved);
      res.json(siteJson(saved));
    })
  );

  /* ───────────── intro screen ───────────── */
  r.put(
    "/admin/projects/:id/site/intro",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const before = structuredClone(p.site.intro);
      const c = checkIntro(req.body ?? {}, before);
      if (!c.ok) return fail(res, 422, Object.values(c.errors)[0], c.errors);
      const saved = await save(p, { ...structuredClone(p.site), intro: c.value });
      const what: string[] = [];
      if (before.enabled !== c.value.enabled) what.push(c.value.enabled ? "switched on" : "switched off");
      if (before.tagline !== c.value.tagline) what.push("tagline");
      if (before.buttonLabel !== c.value.buttonLabel) what.push(`button "${c.value.buttonLabel}"`);
      if (before.imageUrl !== c.value.imageUrl) what.push("background picture");
      if (what.length) await audit(store, req, { action: "intro.update", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: intro screen — ${what.join(", ")}` });
      changed(saved);
      res.json(siteJson(saved));
    })
  );

  /* ───────────── embed (website widget) ───────────── */
  r.put(
    "/admin/projects/:id/site/embed",
    rateLimit({ windowMs: 60_000, max: 60 }),
    requirePermission("projects:manage"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      const before = structuredClone(p.site.embed);
      const c = checkEmbed(req.body ?? {}, before);
      if (!c.ok) return fail(res, 422, Object.values(c.errors)[0], c.errors);
      const saved = await save(p, { ...structuredClone(p.site), embed: c.value });
      const what: string[] = [];
      if (before.enabled !== c.value.enabled) what.push(c.value.enabled ? "switched on" : "switched off");
      const added = c.value.allowedOrigins.filter((o) => !before.allowedOrigins.includes(o));
      const removed = before.allowedOrigins.filter((o) => !c.value.allowedOrigins.includes(o));
      if (added.length) what.push(`allowed ${added.join(", ")}`);
      if (removed.length) what.push(`removed ${removed.join(", ")}`);
      if (before.modes.join() !== c.value.modes.join()) what.push(`modes: ${c.value.modes.join(", ")}`);
      if (what.length) await audit(store, req, { action: "embed.update", entity: "project", entityId: p.id, organizationId: p.organizationId, summary: `${p.name}: website widget — ${what.join("; ")}` });
      changed(saved);
      res.json(siteJson(saved));
    })
  );

  /* ───────────── usage ───────────── */
  r.get(
    "/admin/projects/:id/usage",
    requirePermission("projects:read"),
    wrap(async (req, res) => {
      const p = await ownProject(req, res);
      if (!p) return;
      res.json({ project: { id: p.id, name: p.name }, usage: await projectUsage(store, inv, p) });
    })
  );

  /* ───────────── projects index (Onyx team only) ───────────── */
  r.get(
    "/admin/projects-index",
    requirePermission("orgs:manage"),
    wrap(async (_req, res) => {
      const [projects, orgs] = await Promise.all([store.listProjects({}), store.listOrganizations()]);
      const orgName = new Map(orgs.map((o) => [o.id, o.name]));
      const rows = await Promise.all(
        projects.map(async (p) => {
          const u = await projectUsage(store, inv, p);
          return {
            id: p.id, name: p.name, slug: p.slug, city: p.city, organization: p.organizationId ? orgName.get(p.organizationId) ?? null : null,
            published: p.published, visibility: p.visibility, urls: siteUrls(p.site).all,
            subdomain: p.site.subdomain, domains: p.site.domains.map((d) => ({ host: d.host, status: d.status })),
            intro: p.site.intro.enabled, embed: p.site.embed.enabled,
            units: u.units, available: u.unitStatus.available, sold: u.unitStatus.sold, leads: u.leads.total, leads30: u.leads.last30Days,
            storageBytes: u.storageBytes, files: u.files, frames: u.frames, updatedAt: p.updatedAt,
          };
        })
      );
      rows.sort((a, b) => a.name.localeCompare(b.name));
      res.json({
        projects: rows,
        totals: {
          projects: rows.length, published: rows.filter((x) => x.published).length, units: rows.reduce((n, x) => n + x.units, 0),
          leads: rows.reduce((n, x) => n + x.leads, 0), storageBytes: rows.reduce((n, x) => n + x.storageBytes, 0),
        },
        root: siteConfig().root,
      });
    })
  );

  /* ───────────── public ───────────── */
  // The website's middleware asks: which project lives on this host?
  r.get(
    "/sites/resolve",
    rateLimit({ windowMs: 60_000, max: 600 }),
    wrap(async (req, res) => {
      const host = normaliseHost(req.query.host);
      const p = host ? await store.projectByHost(host) : null;
      const active = p && (p.site.subdomain && host === `${p.site.subdomain}.${siteConfig().root}` ? true : p.site.domains.some((d) => d.host === host && d.status === "active"));
      if (!p || !active || p.visibility === "PRIVATE") return res.status(404).json({ error: { code: "not_found", message: "No project on this address" } });
      res.setHeader("Cache-Control", "public, max-age=30");
      res.json({ slug: p.slug, published: p.published });
    })
  );
  // On-demand TLS (Caddy "ask" / similar): only issue certificates for addresses we really serve.
  r.get(
    "/sites/tls-check",
    rateLimit({ windowMs: 60_000, max: 600 }),
    wrap(async (req, res) => {
      const host = normaliseHost(req.query.domain);
      const p = host ? await store.projectByHost(host) : null;
      const ok = !!p && ((p.site.subdomain && host === `${p.site.subdomain}.${siteConfig().root}`) || p.site.domains.some((d) => d.host === host && d.status === "active"));
      res.status(ok ? 200 : 404).end();
    })
  );

  async function visibleProject(req: Request, res: Response) {
    const ref = await store.projectBySlug(String(req.params.slug));
    const s = getSession(req);
    const member = !!(ref && s && canSeeOrg(s, ref.organizationId));
    if (!ref || (ref.visibility === "PRIVATE" && !member) || (!ref.published && !member)) {
      notFound(res);
      return null;
    }
    return (await store.getProject(ref.id))!;
  }

  // Everything the project site / widget shows: profile, intro, units for the finder.
  r.get(
    "/sites/:slug",
    rateLimit({ windowMs: 60_000, max: 240 }),
    wrap(async (req, res) => {
      const p = await visibleProject(req, res);
      if (!p) return;
      const units = await inv.allUnits(p.id);
      const views = await inv.views(p.id);
      res.setHeader("Cache-Control", "no-store");
      res.json({
        project: await publicProfile(p, inv),
        intro: p.site.intro,
        urls: siteUrls(p.site).all,
        embedModes: p.site.embed.enabled ? p.site.embed.modes : [],
        hasMasterplan: views.some((v) => v.frames.day.length > 0),
        units: units.map((u) => ({
          code: u.code, section: u.section, floor: u.floor, rooms: u.rooms, area: u.area, terrace: u.terrace,
          price: p.showPrices ? u.price : null, status: u.status, orientation: u.orientation, type: u.typeCode,
        })),
      });
    })
  );

  // The embed page's server asks: may this mode be framed, and by whom? (→ Content-Security-Policy frame-ancestors)
  r.get(
    "/sites/:slug/embed-policy",
    rateLimit({ windowMs: 60_000, max: 600 }),
    wrap(async (req, res) => {
      const ref = await store.projectBySlug(String(req.params.slug));
      const p = ref && ref.visibility === "PUBLIC" && ref.published ? await store.getProject(ref.id) : null;
      const mode = String(req.query.mode ?? "full") as EmbedMode;
      const origin = typeof req.query.origin === "string" ? req.query.origin : null;
      if (!p) return res.status(404).json({ allowed: false, reason: "not_found", frameAncestors: "'self'" });
      const e = p.site.embed;
      const reason = !e.enabled ? "off" : !EMBED_MODES.includes(mode) || !e.modes.includes(mode) ? "mode" : origin && !originAllowed(origin, e.allowedOrigins) ? "origin" : null;
      res.setHeader("Cache-Control", "public, max-age=30");
      res.json({ allowed: !reason, reason, modes: e.enabled ? e.modes : [], frameAncestors: e.enabled ? frameAncestors(e.allowedOrigins) : "'self'" });
    })
  );

  return r;
}

/** CORS: project sites (subdomains, active custom domains) call the API from their own address. */
export function siteOriginChecker(store: AdminStore) {
  const cache = new Map<string, { ok: boolean; at: number }>();
  return async (origin: string): Promise<boolean> => {
    const hit = cache.get(origin);
    if (hit && Date.now() - hit.at < 60_000) return hit.ok;
    let ok = false;
    const m = /^(https?):\/\/([^/:]+)(:\d+)?$/i.exec(origin);
    if (m) {
      const host = m[2].toLowerCase();
      const { root } = siteConfig();
      const p = await store.projectByHost(host);
      ok = !!p && ((!!p.site.subdomain && host === `${p.site.subdomain}.${root}`) || p.site.domains.some((d) => d.host === host && d.status === "active"));
    }
    cache.set(origin, { ok, at: Date.now() });
    if (cache.size > 2000) cache.clear();
    return ok;
  };
}
