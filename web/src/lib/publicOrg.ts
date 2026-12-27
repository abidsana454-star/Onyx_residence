"use client";

import { API_URL, apiFetch } from "@/lib/auth";

/**
 * Privacy: every company (organisation) has its own public link `/c/<slug>`.
 * A buyer who opens it only sees THAT company's public projects; the choice is remembered in this browser.
 */
const KEY = "onyx.publicOrg";

export function getPublicOrg(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setPublicOrg(slug: string | null) {
  try {
    if (slug) localStorage.setItem(KEY, slug);
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode — the link still works for this visit */
  }
}

export type PublicOrg = { name: string; slug: string };

/** Company card for a public link; null = unknown link (or backend not reachable). */
export async function fetchPublicOrg(slug: string): Promise<PublicOrg | null> {
  try {
    const res = await fetch(`${API_URL}/api/orgs/${encodeURIComponent(slug)}`, { cache: "no-store" });
    if (!res.ok) return null;
    return ((await res.json()) as { org: PublicOrg }).org;
  } catch {
    return null;
  }
}

/** The signed-in member's company + its public link (Projects page). */
export async function fetchMyOrg(): Promise<(PublicOrg & { publicPath: string }) | null> {
  try {
    const res = await apiFetch("/api/admin/org", { cache: "no-store" });
    if (!res.ok) return null;
    return ((await res.json()) as { org: PublicOrg & { publicPath: string } }).org;
  } catch {
    return null;
  }
}
