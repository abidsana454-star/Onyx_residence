import { createHash } from "node:crypto";
import type { TtlCache } from "./cache.js";
import { parseUnitQuery } from "./query.js";
import { queryUnits } from "./filter.js";
import type { HandlerResult, ProjectSnapshot, PublicRepository } from "./types.js";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const ID_RE = /^[A-Za-z0-9._-]{1,100}$/;
const collator = new Intl.Collator("en", { numeric: true });

const fail = (status: number, code: string, message: string, details?: unknown): HandlerResult => ({
  status, body: { error: { code, message, ...(details ? { details } : {}) } },
});
const notFound = (message: string) => fail(404, "not_found", message);

export const etagOf = (body: unknown) =>
  `W/"${createHash("sha1").update(JSON.stringify(body)).digest("base64url").slice(0, 22)}"`;
const ok = (body: unknown): HandlerResult => ({ status: 200, body, etag: etagOf(body) });

export type PublicApiOptions = {
  repo: PublicRepository;
  cache: TtlCache;
  /** How long cached data lives if nobody invalidates it (safety net). Default 5 min. */
  ttlMs?: number;
  /** How long "not found" is remembered. Default 15 s. */
  notFoundTtlMs?: number;
};

export type PublicApi = ReturnType<typeof createPublicApi>;

export function createPublicApi({ repo, cache, ttlMs = 5 * 60_000, notFoundTtlMs = 15_000 }: PublicApiOptions) {
  const key = (slug: string, rest: string) => `p:${slug}:${rest}`;
  // "not found" (null snapshot or a 404 result) is remembered only briefly
  const ttl = (v: unknown) => (v == null || (v as HandlerResult).status === 404 ? notFoundTtlMs : ttlMs);
  const cached = <T>(k: string, loader: () => Promise<T>) => cache.getOrSet<T>(k, ttl, loader);

  const snapshot = (slug: string) => cached(key(slug, "snapshot"), () => repo.getProjectSnapshot(slug));

  return {
    /** Call after ANY admin change to a project (import, edit, publish...). */
    invalidateProject(slug: string) {
      cache.invalidatePrefix(key(slug.toLowerCase(), ""));
    },

    async getProject(rawSlug: string): Promise<HandlerResult> {
      const slug = rawSlug.toLowerCase();
      if (!SLUG_RE.test(slug)) return notFound("Project not found");
      return cached(key(slug, "project"), async () => {
        const s = await snapshot(slug);
        return s ? ok(buildProjectResponse(s)) : notFound("Project not found");
      });
    },

    async listUnits(rawSlug: string, params: Record<string, unknown>): Promise<HandlerResult> {
      const slug = rawSlug.toLowerCase();
      if (!SLUG_RE.test(slug)) return notFound("Project not found");
      const parsed = parseUnitQuery(params);
      if (!parsed.ok) return fail(400, "invalid_query", "Invalid query parameters", parsed.errors);
      const q = parsed.query;

      return cached(key(slug, `list:${JSON.stringify(q)}`), async () => {
        const s = await snapshot(slug);
        if (!s) return notFound("Project not found");
        const { items, total } = queryUnits(s, q);
        return ok({
          items,
          pagination: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.ceil(total / q.pageSize) },
        });
      });
    },

    async getUnit(rawSlug: string, rawId: string): Promise<HandlerResult> {
      const slug = rawSlug.toLowerCase();
      if (!SLUG_RE.test(slug)) return notFound("Project not found");
      if (!ID_RE.test(rawId)) return notFound("Unit not found");

      return cached(key(slug, `unit:${rawId}`), async () => {
        const d = await repo.getUnitDetail(slug, rawId);
        if (!d) return notFound("Unit not found");
        const { unit: u } = d;
        const masks: Record<string, [number, number][][]> = {};
        for (const m of d.masks) (masks[m.viewKey] ??= []).push(m.points);
        return ok({
          id: u.id, code: u.code, status: u.status, rooms: u.rooms, area: u.area, terrace: u.terrace,
          price: u.price, pricePerM2: u.price != null && u.area > 0 ? Math.round(u.price / u.area) : null,
          orientation: u.orientation, floor: u.floor,
          section: { id: d.building.id, name: d.building.name, floors: d.building.floors },
          type: d.type && { code: d.type.code, name: d.type.name, rooms: d.type.rooms },
          plans: (d.type?.plans ?? [])
            .slice().sort((a, b) => a.sortOrder - b.sortOrder)
            .map((p) => ({ kind: p.kind.toLowerCase(), title: p.title, url: p.url })),
          masks,
        });
      });
    },
  };
}

export function buildProjectResponse(s: ProjectSnapshot) {
  const sec = new Map(s.buildings.map((b) => [b.id, { unitCount: 0, availableCount: 0, fromPrice: null as number | null }]));
  const floors = new Map<number, { unitCount: number; availableCount: number }>();
  const typeCount = new Map<string, number>();
  const stats = {
    unitCount: s.units.length, available: 0, reserved: 0, sold: 0,
    priceMin: null as number | null, priceMax: null as number | null, areaMin: null as number | null, areaMax: null as number | null,
  };

  for (const u of s.units) {
    stats[u.status]++;
    if (u.price != null) {
      stats.priceMin = stats.priceMin == null ? u.price : Math.min(stats.priceMin, u.price);
      stats.priceMax = stats.priceMax == null ? u.price : Math.max(stats.priceMax, u.price);
    }
    stats.areaMin = stats.areaMin == null ? u.area : Math.min(stats.areaMin, u.area);
    stats.areaMax = stats.areaMax == null ? u.area : Math.max(stats.areaMax, u.area);

    const a = sec.get(u.buildingId);
    if (a) {
      a.unitCount++;
      if (u.status === "available") {
        a.availableCount++;
        if (u.price != null) a.fromPrice = a.fromPrice == null ? u.price : Math.min(a.fromPrice, u.price);
      }
    }
    const f = floors.get(u.floor) ?? { unitCount: 0, availableCount: 0 };
    f.unitCount++;
    if (u.status === "available") f.availableCount++;
    floors.set(u.floor, f);
    if (u.typeId) typeCount.set(u.typeId, (typeCount.get(u.typeId) ?? 0) + 1);
  }

  const p = s.project;
  return {
    slug: p.slug,
    name: p.name,
    tagline: p.tagline,
    branding: { logoUrl: p.logoUrl, heroImageUrl: p.heroImageUrl, primaryColor: p.primaryColor, accentColor: p.accentColor },
    sections: [...s.buildings]
      .sort((a, b) => collator.compare(a.name, b.name))
      .map((b) => ({ id: b.id, name: b.name, floors: b.floors, ...sec.get(b.id)! })),
    floors: [...floors.entries()].sort((a, b) => a[0] - b[0]).map(([number, v]) => ({ number, ...v })),
    views: [...s.views].sort((a, b) => a.sortOrder - b.sortOrder).map((v) => ({ key: v.key, label: v.label, imageUrl: v.imageUrl })),
    types: [...s.types]
      .sort((a, b) => collator.compare(a.code, b.code))
      .map((t) => ({ code: t.code, name: t.name, rooms: t.rooms, unitCount: typeCount.get(t.id) ?? 0 })),
    stats,
  };
}
