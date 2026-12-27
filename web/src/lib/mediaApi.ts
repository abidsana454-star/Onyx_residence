"use client";

import { API_URL, apiFetch, getToken } from "@/lib/auth";

/** A project's 3D model + interior 360° tours, as the backend sends them (links expire — fetch again when needed). */
export type TourRoom = { id: string; name: string; tour: string; order: number; startYaw: number; url: string; links: { to: string; yaw: number; pitch: number }[] };
export type Tour = { name: string; rooms: TourRoom[] };
export type PlanFile = { id: string; title: string; for: string[]; order: number; type?: "plan" | "key"; contentType: string; url: string };
export type ProjectMedia = { model: { id: string; name: string; size: number; units: string[]; url: string } | null; tours: Tour[]; plans?: PlanFile[]; expiresInSeconds: number };

/** The plans that belong to a unit: tagged with its code (A-1-01 / MT-27) or its type ("A", "2 BED" …). */
export function plansForUnit(plans: PlanFile[] | undefined, code: string, type?: string | null): PlanFile[] {
  if (!plans?.length) return [];
  const norm = (x: string) => normalizeUnitCode(x) ?? x.trim().toUpperCase();
  const c = norm(code);
  const t = (type ?? "").trim().toUpperCase();
  return plans.filter((p) => p.for.some((f) => norm(f) === c || (!!t && f === t)));
}

export type FileKind = "MODEL" | "PANORAMA" | "PLAN" | "FRAME" | "OTHER";
export type ProjectFile = {
  id: string; kind: FileKind; name: string; size: number; contentType: string; status: "UPLOADING" | "READY";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meta: Record<string, any>; createdAt: string; url?: string;
};

/** Public media of a project. null = none / not allowed / backend not reachable. */
export async function fetchProjectMedia(slug: string): Promise<ProjectMedia | null> {
  try {
    const t = getToken();
    const res = await fetch(`${API_URL}/api/projects/${encodeURIComponent(slug)}/media`, { cache: "no-store", headers: t ? { Authorization: `Bearer ${t}` } : {} });
    if (!res.ok) return null;
    return (await res.json()) as ProjectMedia;
  } catch {
    return null;
  }
}

export async function listProjectFiles(slug: string): Promise<{ files: ProjectFile[]; driver: string } | { error: string }> {
  try {
    const res = await apiFetch(`/api/admin/projects/${encodeURIComponent(slug)}/files`, { cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { error: body?.error?.message ?? "Could not load files" };
    return body;
  } catch {
    return { error: "Server not reachable. Is the backend running?" };
  }
}

export async function updateProjectFile(id: string, patch: { name?: string; meta?: Record<string, unknown> }): Promise<{ ok: true; file: ProjectFile } | { ok: false; error: string }> {
  try {
    const res = await apiFetch(`/api/admin/files/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
    const body = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, file: body.file } : { ok: false, error: body?.error?.message ?? "Could not save" };
  } catch {
    return { ok: false, error: "Server not reachable" };
  }
}

export async function deleteProjectFile(id: string): Promise<boolean> {
  try {
    const res = await apiFetch(`/api/admin/files/${encodeURIComponent(id)}`, { method: "DELETE" });
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}

/** Unit code in one shape for matching model names to units: "A.1.01" / "A_01_01" / "a-1-1" → "A-1-01" (same rule as the backend). */
export function normalizeUnitCode(raw: string): string | null {
  const m = raw.toUpperCase().match(/(?:^|[^A-Z0-9])([A-Z]{1,3})[.\-_ ]?(G|\d{1,2})[.\-_ ](\d{1,3})(?![0-9])/);
  if (!m) return null;
  return `${m[1]}-${m[2] === "G" ? 0 : Number(m[2])}-${m[3].padStart(2, "0")}`;
}

/** Which interior tour fits a unit: "2 Bed" tour for 2-room units, else a tour named like its type, else "All units". */
export function tourForUnit(tours: Tour[], unit: { rooms: number; type?: string | null; building?: string }): Tour | null {
  const want = [`${unit.rooms} Bed`, unit.type ?? "", unit.building === "V" || unit.building === "M" ? "Villa" : "", "All units"].filter(Boolean).map((s) => s.toLowerCase());
  for (const w of want) {
    const t = tours.find((x) => x.name.toLowerCase() === w && x.rooms.length > 0);
    if (t) return t;
  }
  return null;
}

export const TOUR_NAMES = ["All units", "Studio", "1 Bed", "2 Bed", "3 Bed", "4 Bed", "5 Bed", "Penthouse", "Villa"];

export const formatBytes = (n: number) =>
  n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(n >= 10 * 1024 ** 3 ? 0 : 1)} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(n >= 100 * 1024 ** 2 ? 0 : 1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
