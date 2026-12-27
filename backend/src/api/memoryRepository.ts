import type { Dataset } from "../seed/dataset.js";
import type { PublicRepository, UnitRecord } from "./types.js";

/** Repository backed by a Dataset in memory. Used by tests and by PUBLIC_API_SOURCE=memory (no database needed). */
export function createMemoryRepository(ds: Dataset): PublicRepository {
  const units: UnitRecord[] = ds.units.map((u) => ({
    ...u, status: u.status.toLowerCase() as UnitRecord["status"],
  }));
  const byId = new Map(units.map((u) => [u.id, u]));
  const viewKey = new Map(ds.views.map((v) => [v.id, v.key]));

  return {
    async getProjectSnapshot(slug) {
      if (slug !== ds.project.slug) return null;
      return { project: ds.project, buildings: ds.buildings, views: ds.views, types: ds.types, units };
    },
    async getUnitDetail(slug, unitId) {
      if (slug !== ds.project.slug) return null;
      const unit = byId.get(unitId);
      if (!unit) return null;
      const building = ds.buildings.find((b) => b.id === unit.buildingId)!;
      const t = ds.types.find((x) => x.id === unit.typeId);
      return {
        unit,
        building,
        type: t ? { ...t, plans: ds.plans.filter((p) => p.typeId === t.id) } : null,
        masks: ds.masks.filter((m) => m.unitId === unitId).map((m) => ({ viewKey: viewKey.get(m.viewId)!, points: m.points })),
      };
    },
  };
}
