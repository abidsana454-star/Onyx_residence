export type UnitStatus = "available" | "reserved" | "sold";
export type Point = [number, number];

export type UnitRecord = {
  id: string;
  buildingId: string;
  typeId: string | null;
  code: string;
  floor: number;
  rooms: number;
  area: number;
  terrace: number;
  price: number | null;
  status: UnitStatus;
  orientation: string;
};

export type ProjectSnapshot = {
  project: {
    id: string; slug: string; name: string; tagline: string | null; logoUrl: string | null;
    heroImageUrl: string | null; primaryColor: string; accentColor: string;
  };
  buildings: { id: string; name: string; floors: number }[];
  views: { id: string; key: string; label: string; imageUrl: string | null; sortOrder: number }[];
  types: { id: string; code: string; name: string; rooms: number }[];
  units: UnitRecord[];
};

export type UnitDetailRecord = {
  unit: UnitRecord;
  building: { id: string; name: string; floors: number };
  type: {
    id: string; code: string; name: string; rooms: number;
    plans: { kind: string; title: string; url: string; sortOrder: number }[];
  } | null;
  masks: { viewKey: string; points: Point[] }[];
};

/** Everything the public API needs from storage. Implemented by Prisma (prod) and memory (tests/dev). */
export interface PublicRepository {
  getProjectSnapshot(slug: string): Promise<ProjectSnapshot | null>;
  getUnitDetail(slug: string, unitId: string): Promise<UnitDetailRecord | null>;
}

export type HandlerResult = {
  status: number;
  body?: unknown;
  /** Weak ETag of the body; set on 200 responses so clients can revalidate with If-None-Match. */
  etag?: string;
  headers?: Record<string, string>;
};
