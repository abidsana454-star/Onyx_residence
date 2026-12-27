import type { PublicRepository, UnitRecord } from "../api/types.js";
import type { ProjectRec } from "../auth/store.js";
import type { Dataset } from "../seed/dataset.js";
import type { InventoryStore } from "./inventory.js";

/**
 * Memory mode: the public API (/api/projects/:slug/…) reads the admin inventory, so the website shows
 * edits from the admin panel. The demo project keeps its views / masks from the seed dataset.
 */
export function createInventoryRepository(inv: InventoryStore, ds: Dataset, projectBySlug: (slug: string) => Promise<ProjectRec | null>): PublicRepository {
  const viewKey = new Map(ds.views.map((v) => [v.id, v.key]));
  const toRecord = (p: ProjectRec) => (u: Awaited<ReturnType<InventoryStore["allUnits"]>>[number]): UnitRecord => ({
    id: u.id, buildingId: u.sectionId, typeId: u.typeId, code: u.code, floor: u.floor, rooms: u.rooms, area: u.area,
    terrace: u.terrace, price: p.showPrices ? u.price : null, status: u.status, orientation: u.orientation,
  });
  const buildings = async (projectId: string) =>
    (await inv.sections(projectId)).map((s) => ({ id: s.id, name: s.name, floors: Math.max(1, ...s.floors.map((f) => f.level)) }));
  return {
    async getProjectSnapshot(slug) {
      const p = await projectBySlug(slug);
      if (!p || p.visibility === "PRIVATE" || !p.published) return null; // drafts: only through the preview link
      const demo = p.id === ds.project.id;
      return {
        project: {
          id: p.id, slug: p.slug, name: p.name, tagline: p.tagline ?? (demo ? ds.project.tagline : null),
          logoUrl: demo ? ds.project.logoUrl : null, heroImageUrl: p.heroImageUrl ?? (demo ? ds.project.heroImageUrl : null),
          primaryColor: ds.project.primaryColor, accentColor: ds.project.accentColor,
        },
        buildings: await buildings(p.id),
        views: demo ? ds.views : [],
        types: (await inv.unitTypes(p.id)).map((t) => ({ id: t.id, code: t.code, name: t.name, rooms: t.rooms })),
        units: (await inv.allUnits(p.id)).map(toRecord(p)),
      };
    },
    async getUnitDetail(slug, unitId) {
      const p = await projectBySlug(slug);
      if (!p || p.visibility === "PRIVATE" || !p.published) return null;
      const [u] = await inv.getUnits(p.id, [unitId]);
      if (!u) return null;
      const b = (await buildings(p.id)).find((x) => x.id === u.sectionId) ?? { id: u.sectionId, name: u.section, floors: u.floor };
      const t = u.typeId ? (await inv.unitTypes(p.id)).find((x) => x.id === u.typeId) : undefined;
      return {
        unit: toRecord(p)(u),
        building: b,
        type: t ? { id: t.id, code: t.code, name: t.name, rooms: t.rooms, plans: t.plans.map(({ kind, title, url, sortOrder }) => ({ kind, title, url, sortOrder })) } : null,
        masks: ds.masks.filter((m) => m.unitId === unitId).map((m) => ({ viewKey: viewKey.get(m.viewId)!, points: m.points })),
      };
    },
  };
}
