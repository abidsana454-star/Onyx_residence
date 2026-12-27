"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Admin session on the browser side. The backend signs a 12 h token (HS256) after
 * POST /api/auth/login; we keep it in sessionStorage (cleared when the tab closes) and send it as Bearer.
 * Every admin API call is still checked on the server (role + organisation), so a stolen UI can't do anything.
 */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const KEY = "onyx.session";

export type Role = "SUPER_ADMIN" | "CLIENT_ADMIN" | "SALES_AGENT";
export type SessionUser = { id?: string; sub?: string; email: string; name?: string; role: Role; organizationId?: string | null; org?: string | null; organizationName?: string | null };

/** Fired on sign-in / sign-out so the app can reload data that depends on the account. */
export const AUTH_EVENT = "onyx:auth";

export function getToken(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}
function setToken(t: string | null) {
  const before = getToken();
  try {
    if (t) sessionStorage.setItem(KEY, t);
    else sessionStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
  if (before !== t && typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_EVENT));
}

/** fetch() against the backend with the admin token attached. */
export async function apiFetch(path: string, init: RequestInit = {}) {
  const t = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(init.headers ?? {}) },
  });
  if (res.status === 401) setToken(null);
  return res;
}

export async function login(email: string, password: string): Promise<{ ok: true; user: SessionUser } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${API_URL}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.token) {
      setToken(body.token);
      return { ok: true, user: body.user };
    }
    if (res.status === 429) return { ok: false, error: "Too many attempts. Please wait a minute and try again." };
    return { ok: false, error: body?.error?.message ?? "Login failed" };
  } catch {
    return { ok: false, error: "Server not reachable. Is the backend running?" };
  }
}

/** Create an account for a new member (their own company / organisation) and sign them in. */
export async function register(input: { name: string; company: string; email: string; password: string }): Promise<{ ok: true; user: SessionUser } | { ok: false; error: string; fields?: Record<string, string> }> {
  try {
    const res = await fetch(`${API_URL}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.token) {
      setToken(body.token);
      return { ok: true, user: body.user };
    }
    if (res.status === 429) return { ok: false, error: "Too many attempts. Please wait a minute and try again." };
    return { ok: false, error: body?.error?.message ?? "Sign-up failed", fields: body?.error?.fields };
  } catch {
    return { ok: false, error: "Server not reachable. Is the backend running?" };
  }
}

/** Accept an invitation (link from Team / Organisations): creates the account and signs it in. */
export async function acceptInvite(token: string, input: { name: string; password: string }): Promise<{ ok: true; user: SessionUser } | { ok: false; error: string; fields?: Record<string, string> }> {
  try {
    const res = await fetch(`${API_URL}/api/invites/${encodeURIComponent(token)}/accept`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.token) {
      setToken(body.token);
      return { ok: true, user: body.user };
    }
    if (res.status === 429) return { ok: false, error: "Too many attempts. Please wait a minute and try again." };
    return { ok: false, error: body?.error?.message ?? "Could not accept the invite", fields: body?.error?.fields };
  } catch {
    return { ok: false, error: "Server not reachable. Is the backend running?" };
  }
}

export async function logout() {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } catch {
    /* ignore */
  }
  setToken(null);
}

/** Current admin (null = logged out, undefined = still checking). */
export function useSession() {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  const refresh = useCallback(async () => {
    if (!getToken()) return setUser(null);
    try {
      const res = await apiFetch("/api/auth/me");
      setUser(res.ok ? ((await res.json()).user as SessionUser) : null);
    } catch {
      setUser(null);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { user, refresh, setUser };
}
