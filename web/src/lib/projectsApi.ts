"use client";

import type { Hotspot, Project } from "@/data/projects";
import { API_URL, apiFetch, getToken } from "@/lib/auth";
import { getPublicOrg } from "@/lib/publicOrg";

/** Project as the backend sends it (GET /api/projects, /api/admin/projects). */
type ApiProject = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  tagline: string | null;
  image: string | null;
  floors: number;
  hotspots: Hotspot[];
  updatedAt: string;
  managed?: boolean;
  visibility?: "PUBLIC" | "PRIVATE";
  showPrices?: boolean;
  currency?: string;
};

const toProject = (p: ApiProject): Project => ({
  id: p.id,
  slug: p.slug,
  name: p.name,
  city: p.city,
  tagline: p.tagline,
  image: p.image ?? "",
  floors: p.floors,
  hotspots: p.hotspots,
  updatedAt: new Date(p.updatedAt).getTime(),
  remote: true,
  visibility: p.visibility ?? "PUBLIC",
  showPrices: p.showPrices ?? true,
});

export type ProjectSaveResult = { ok: true; project: Project } | { ok: false; error: string };

/**
 * Projects added in the admin panel. Signed in → only your company's projects (so every member manages their own);
 * guests → the public list. null = backend not reachable.
 */
export async function fetchProjects(): Promise<Project[] | null> {
  try {
    if (getToken()) {
      const res = await apiFetch("/api/admin/projects", { cache: "no-store" });
      if (res.ok) {
        const body = (await res.json()) as { projects: ApiProject[] };
        return body.projects.filter((p) => p.managed !== false && p.hotspots.length > 0).map(toProject);
      }
      // token expired → fall back to the public list
    }
    // Guests only ever see ONE company's public projects: the company whose link (/c/<slug>) they opened
    const org = getPublicOrg();
    const res = await fetch(`${API_URL}/api/projects${org ? `?org=${encodeURIComponent(org)}` : ""}`, { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { projects: ApiProject[] };
    return body.projects.map(toProject);
  } catch {
    return null;
  }
}

/** Create (no remote id yet) or update a project on the server. */
export async function saveProjectRemote(p: Project, isNew: boolean): Promise<ProjectSaveResult> {
  if (!getToken()) return { ok: false, error: "Please sign in again to save projects." };
  const payload = { name: p.name, city: p.city ?? "", tagline: p.tagline ?? "", image: p.image, floors: p.floors, hotspots: p.hotspots, visibility: p.visibility ?? "PUBLIC" };
  try {
    const res = await apiFetch(isNew ? "/api/admin/projects" : `/api/admin/projects/${encodeURIComponent(p.id)}`, {
      method: isNew ? "POST" : "PATCH",
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, project: toProject(body.project) };
    if (res.status === 401) return { ok: false, error: "Your session has ended. Please sign in again." };
    if (res.status === 403) return { ok: false, error: "Your role can't add or edit projects." };
    if (res.status === 413) return { ok: false, error: "The image is too large. Please use a smaller image." };
    return { ok: false, error: body?.error?.message ?? "Could not save the project." };
  } catch {
    return { ok: false, error: "Server not reachable. Is the backend running?" };
  }
}

export async function deleteProjectRemote(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch(`/api/admin/projects/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok || res.status === 404) return { ok: true };
    const body = await res.json().catch(() => ({}));
    return { ok: false, error: body?.error?.message ?? "Could not delete the project." };
  } catch {
    return { ok: false, error: "Server not reachable. Is the backend running?" };
  }
}
