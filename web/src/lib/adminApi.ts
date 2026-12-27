"use client";

import { useCallback, useEffect, useState } from "react";
import { API_URL, apiFetch, getToken, type Role } from "@/lib/auth";

/**
 * Admin panel API client (roadmap P7). Every call carries the session token; the server checks role +
 * organisation on each request, so hiding a button here is only for comfort, never for security.
 */

export type Status = "available" | "reserved" | "sold";
export type FloorDef = { level: number; label: string };
export type Section = { id: string; name: string; sortOrder: number; floors: FloorDef[]; unitCount: number; unitsPerLevel: Record<string, number> };
export type PlanKind = "FLOOR_PLAN" | "FURNISHED_PLAN" | "SITE_PLAN";
export type Plan = { id?: string; kind: PlanKind; title: string; url: string; sortOrder: number };
export type UnitType = {
  id: string; code: string; name: string; rooms: number; bathrooms: number | null; area: number | null;
  description: string | null; imageUrl: string | null; sortOrder: number; plans: Plan[]; unitCount: number;
};
export type InvUnit = {
  id: string; code: string; sectionId: string; section: string; floor: number; rooms: number; area: number; terrace: number;
  price: number | null; status: Status; orientation: string; typeId: string | null; typeCode: string | null; updatedAt: string;
};
export type UnitPage = {
  items: InvUnit[]; total: number; page: number; pageSize: number; pages: number; counts: Record<Status, number>;
  project: { id: string; name: string; slug: string; currency: string; showPrices: boolean };
};
export type Contact = { name: string | null; phone: string | null; whatsapp: string | null; email: string | null; address: string | null };
export type ProjectSettings = { name: string; slug: string; currency: string; languages: string[]; defaultLanguage: string; showPrices: boolean; contact: Contact };
export type AdminProject = { id: string; slug: string; name: string; city: string | null; image: string | null; managed: boolean; organizationId: string | null; currency?: string; showPrices?: boolean; visibility?: "PUBLIC" | "PRIVATE"; published?: boolean; languages?: string[] };
export type InviteStatus = "pending" | "accepted" | "revoked" | "expired";
export type Invite = { id: string; organizationId: string; email: string; role: Role; invitedByName: string | null; createdAt: string; expiresAt: string; acceptedAt: string | null; revokedAt: string | null; status: InviteStatus; link?: string; emailed?: boolean };
export type OrgSummary = { id: string; name: string; slug: string; createdAt: string; users: number; projects: number; pendingInvites: number };
export type AuditEntry = { id: string; organizationId: string | null; actorId: string | null; actorEmail: string; actorName: string | null; action: string; entity: string; entityId: string | null; summary: string; details: Record<string, unknown> | null; createdAt: string };

/* week 25–27 */
export type ViewSlot = "day" | "night";
export type FrameFile = { id: string; name: string; width: number; height: number; status: string; url: string | null };
export type CameraView = {
  id: string; key: string; label: string; sortOrder: number; isDefault: boolean; version: number;
  frames: { day: string[]; night: string[] }; frameFiles: { day: (FrameFile | null)[]; night: (FrameFile | null)[] }; maskCounts: Record<string, number>;
};
export type MaskRec = { unitId: string; code: string; frame: number; points: [number, number][] };
export type Branding = { logoUrl: string | null; faviconUrl: string | null; shareImageUrl: string | null; primaryColor: string; accentColor: string; headingFont: string; bodyFont: string };
export type FontOption = { id: string; label: string; css: string; kind: string };
export type ContentBlock = { headline: string; tagline: string; about: string; ctaLabel: string; disclaimer: string; contactNote: string };
export type Notifications = { emails: string[]; memberIds: string[]; notifyAssignee: boolean; whatsapp: string | null; whatsappMessage: string };
export type LeadStatus = "NEW" | "CONTACTED" | "WON" | "LOST";
export type Lead = {
  id: string; projectId: string; projectName: string; name: string; phone: string; email: string | null; message: string | null; unitCode: string | null;
  source: string; status: LeadStatus; assigneeId: string | null; assigneeName: string | null; noteCount: number; createdAt: string; updatedAt: string;
};
export type LeadNote = { id: string; authorName: string; text: string; createdAt: string };

export type ApiError = { status: number; message: string; fields?: Record<string, string>; errors?: string[] };
export type Result<T> = { ok: true; data: T } | ({ ok: false } & ApiError);

/**
 * P11 error handling: reads (GET) are tried again after a dropped connection or a server error (5xx),
 * twice, with a short pause. Writes are never repeated, so nothing is saved twice.
 */
async function fetchWithRetry(path: string, init: RequestInit): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const tries = method === "GET" ? 3 : 1;
  for (let i = 0; ; i++) {
    try {
      const res = await apiFetch(path, init);
      if (res.status >= 500 && i < tries - 1) throw new Error(`server ${res.status}`);
      return res;
    } catch (e) {
      if (i >= tries - 1) throw e;
      await new Promise((ok) => setTimeout(ok, 400 * 3 ** i));
    }
  }
}

/** JSON request with friendly errors (never throws). */
export async function api<T>(path: string, init: RequestInit = {}): Promise<Result<T>> {
  try {
    const res = await fetchWithRetry(path, init);
    if (res.status === 204) return { ok: true, data: undefined as T };
    const body = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: body as T };
    const e = body?.error ?? {};
    const message =
      res.status === 401 ? "Your session has ended — please sign in again."
      : res.status === 403 ? e.message ?? "Your role can't do this."
      : res.status === 429 ? "Too many requests — wait a minute and try again."
      : e.message ?? body?.errors?.[0]?.message ?? `Something went wrong (${res.status})`;
    return { ok: false, status: res.status, message, fields: e.fields, errors: e.errors };
  } catch {
    return { ok: false, status: 0, message: "Server not reachable. Is the backend running (port 4000)?" };
  }
}
export const send = <T,>(path: string, method: string, body?: unknown) => api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/** Download a file from an admin endpoint (needs the token, so not a plain <a href>). */
export async function download(path: string, fallbackName: string): Promise<{ ok: boolean; message?: string }> {
  try {
    const t = getToken();
    const res = await fetch(`${API_URL}${path}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} });
    if (!res.ok) return { ok: false, message: res.status === 403 ? "Your role can't download this." : `Download failed (${res.status})` };
    const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? fallbackName;
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return { ok: true };
  } catch {
    return { ok: false, message: "Server not reachable." };
  }
}

/** Multipart upload (Excel import). */
export async function upload<T>(path: string, file: File): Promise<Result<T> & { body?: unknown }> {
  try {
    const t = getToken();
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${API_URL}${path}`, { method: "POST", headers: t ? { Authorization: `Bearer ${t}` } : {}, body: fd });
    const body = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: body as T };
    return { ok: false, status: res.status, message: body?.error?.message ?? body?.errors?.[0]?.message ?? `Upload failed (${res.status})`, body };
  } catch {
    return { ok: false, status: 0, message: "Server not reachable. Is the backend running (port 4000)?" };
  }
}

/* ───────── selected project (shared by Units, Unit types, Import, Settings, Structure) ───────── */
const PROJECT_KEY = "onyx.admin.project";
const PROJECT_EVENT = "onyx:admin-project";

export function useAdminProjects() {
  const [projects, setProjects] = useState<AdminProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api<{ projects: AdminProject[] }>("/api/admin/projects");
    if (!r.ok) return setError(r.message);
    setError(null);
    setProjects(r.data.projects);
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(PROJECT_KEY);
    } catch {
      /* private mode */
    }
    const pick = r.data.projects.find((p) => p.id === saved) ?? r.data.projects[0];
    setSelected(pick?.id ?? null);
  }, []);

  useEffect(() => {
    void load();
    const on = (e: Event) => setSelected((e as CustomEvent<string>).detail);
    window.addEventListener(PROJECT_EVENT, on);
    return () => window.removeEventListener(PROJECT_EVENT, on);
  }, [load]);

  const choose = useCallback((id: string) => {
    try {
      localStorage.setItem(PROJECT_KEY, id);
    } catch {
      /* private mode */
    }
    window.dispatchEvent(new CustomEvent(PROJECT_EVENT, { detail: id }));
  }, []);

  return { projects, error, selected, project: projects?.find((p) => p.id === selected) ?? null, choose, reload: load };
}

/* ───────── formatting ───────── */
const SYMBOL: Record<string, string> = { PKR: "PKR ", USD: "$", AED: "AED ", SAR: "SAR ", GBP: "£", EUR: "€" };
export const money = (n: number | null, currency = "PKR") => (n === null || n === undefined ? "—" : `${SYMBOL[currency] ?? `${currency} `}${n.toLocaleString("en-US")}`);
export function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86_400) return `${Math.round(s / 86_400)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
export const ROLE_LABEL: Record<Role, string> = { SUPER_ADMIN: "Super admin", CLIENT_ADMIN: "Admin", SALES_AGENT: "Sales agent" };
export const isAdminRole = (r?: Role | null) => r === "SUPER_ADMIN" || r === "CLIENT_ADMIN";

/** Browser-side downscale for plan / type images (keeps uploads small). */
export function imageToDataUrl(file: File, max = 1800): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error("Use a JPG, PNG or WebP image"));
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/webp", 0.85));
    };
    img.onerror = () => reject(new Error("This image can't be read"));
    img.src = URL.createObjectURL(file);
  });
}
