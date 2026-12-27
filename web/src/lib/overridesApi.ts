import { API_URL, apiFetch } from "@/lib/auth";
import type { Unit, UnitStatus } from "@/data/units";
import { market } from "@/config/brand";

/** Status + price saved by an admin for units that ship with the app (backend: routes/overrides.ts). */
export type UnitOverride = { status?: UnitStatus; price?: number | null; updatedAt?: string; by?: string };
export type Overrides = Record<string, UnitOverride>;

export const OVERRIDES_EVENT = "onyx:unit-overrides";

export async function fetchOverrides(projectId: string): Promise<Overrides> {
  try {
    const res = await fetch(`${API_URL}/api/projects/${encodeURIComponent(projectId)}/unit-overrides`, { cache: "no-store" });
    if (!res.ok) return {};
    return ((await res.json()) as { overrides: Overrides }).overrides ?? {};
  } catch {
    return {}; // backend off → the app still works with the built-in data
  }
}

export async function saveOverrides(projectId: string, changes: Record<string, { status?: UnitStatus; price?: number | null }>): Promise<{ ok: true; overrides: Overrides } | { ok: false; error: string }> {
  try {
    const res = await apiFetch(`/api/admin/projects/${encodeURIComponent(projectId)}/unit-overrides`, { method: "PUT", body: JSON.stringify({ changes }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: body?.error?.message ?? "Could not save" };
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(OVERRIDES_EVENT, { detail: { projectId } }));
    return { ok: true, overrides: body.overrides };
  } catch {
    return { ok: false, error: "Server not reachable — is the backend running?" };
  }
}

/**
 * Puts admin status/price on the units. The app keeps prices in PKR; `priceCurrency` says what the admin typed
 * (Magnolia Trace: USD) — it is converted at the configured rate so the USD view shows the exact figure.
 */
export function applyOverrides<T extends Pick<Unit, "code" | "status" | "price">>(units: T[], o: Overrides, priceCurrency: "PKR" | "USD" = "PKR"): T[] {
  if (!Object.keys(o).length) return units;
  const k = priceCurrency === "USD" ? market.usdPkrRate : 1;
  return units.map((u) => {
    const x = o[u.code];
    if (!x) return u;
    return { ...u, ...(x.status ? { status: x.status } : {}), ...(x.price !== undefined ? { price: x.price === null ? null : x.price * k } : {}) };
  });
}
