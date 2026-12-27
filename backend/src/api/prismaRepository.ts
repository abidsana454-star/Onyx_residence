import type { PrismaClient } from "@prisma/client";
import type { Point, PublicRepository, UnitRecord } from "./types.js";

const status = (s: string) => s.toLowerCase() as UnitRecord["status"];

/** PostgreSQL implementation. Verified through the Bruno/Postman collection (needs a database). */
export function createPrismaRepository(prisma: PrismaClient): PublicRepository {
  return {
    async getProjectSnapshot(slug) {
      const p = await prisma.project.findUnique({
        where: { slug },
        include: {
          buildings: { orderBy: { name: "asc" } },
          views: { orderBy: { sortOrder: "asc" } },
          unitTypes: { orderBy: { code: "asc" } },
        },
      });
      // drafts and private projects are not public (drafts: through the preview link only)
      if (!p || (p as { published?: boolean }).published === false || (p as { visibility?: string }).visibility === "PRIVATE") return null;

      const rows = await prisma.unit.findMany({
        where: { building: { projectId: p.id } },
        select: {
          id: true, buildingId: true, typeId: true, code: true, floor: true, rooms: true,
          area: true, terrace: true, price: true, status: true, orientation: true,
        },
      });

      return {
        project: {
          id: p.id, slug: p.slug, name: p.name, tagline: p.tagline, logoUrl: p.logoUrl,
          heroImageUrl: p.heroImageUrl, primaryColor: p.primaryColor, accentColor: p.accentColor,
        },
        buildings: p.buildings.map((b) => ({ id: b.id, name: b.name, floors: b.floors })),
        views: p.views.map((v) => ({ id: v.id, key: v.key, label: v.label, imageUrl: v.imageUrl, sortOrder: v.sortOrder })),
        types: p.unitTypes.map((t) => ({ id: t.id, code: t.code, name: t.name, rooms: t.rooms })),
        // Project settings → "Show prices" off: prices are not sent to buyers
        units: rows.map((u) => ({ ...u, area: Number(u.area), terrace: Number(u.terrace), status: status(u.status), ...((p as { showPrices?: boolean }).showPrices === false ? { price: null } : {}) })),
      };
    },

    async getUnitDetail(slug, unitId) {
      const u = await prisma.unit.findFirst({
        where: { id: unitId, building: { project: { slug } } },
        include: {
          building: true,
          type: { include: { plans: { orderBy: { sortOrder: "asc" } } } },
          masks: { include: { view: true } },
        },
      });
      if (!u) return null;
      // Project settings → "Show prices" off: no price for buyers
      const proj = await (prisma.project as unknown as { findUnique(a: unknown): Promise<{ showPrices?: boolean; published?: boolean; visibility?: string } | null> }).findUnique({ where: { slug }, select: { showPrices: true, published: true, visibility: true } });
      if (proj?.published === false || proj?.visibility === "PRIVATE") return null;
      return {
        unit: {
          id: u.id, buildingId: u.buildingId, typeId: u.typeId, code: u.code, floor: u.floor, rooms: u.rooms,
          area: Number(u.area), terrace: Number(u.terrace), price: proj?.showPrices === false ? null : u.price, status: status(u.status), orientation: u.orientation,
        },
        building: { id: u.building.id, name: u.building.name, floors: u.building.floors },
        type: u.type && {
          id: u.type.id, code: u.type.code, name: u.type.name, rooms: u.type.rooms,
          plans: u.type.plans.map((p) => ({ kind: p.kind, title: p.title, url: p.url, sortOrder: p.sortOrder })),
        },
        masks: u.masks.map((m) => ({ viewKey: m.view.key, points: m.points as Point[] })),
      };
    },
  };
}
