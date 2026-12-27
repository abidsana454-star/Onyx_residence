import { NextResponse, type NextRequest } from "next/server";

/**
 * P8 (weeks 28–29) — one website, many projects.
 *  1. Routing by domain: a request for magnolia.onyxrenders.com or the client's www.magnoliahomes.pk is rewritten to
 *     /site/<slug> (the backend says which project lives on which host; cached for 30 s).
 *  2. Embed security: /embed/* pages may be shown inside another website only if that site is on the project's
 *     allowed list (Content-Security-Policy frame-ancestors — enforced by the browser). Every other page can't be
 *     framed by anyone else (frame-ancestors 'self' + X-Frame-Options from next.config).
 */
const API = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const ROOT = (process.env.SITE_ROOT_DOMAIN ?? process.env.NEXT_PUBLIC_SITE_ROOT_DOMAIN ?? "localhost").toLowerCase();
const hostOf = (u?: string) => {
  try {
    return u ? new URL(u).hostname.toLowerCase() : "";
  } catch {
    return "";
  }
};
/** The platform's own addresses (main site + admin). Everything else may be a project domain. */
const APP_HOSTS = new Set(
  [...(process.env.APP_HOSTS ?? "localhost,127.0.0.1").split(","), hostOf(process.env.NEXT_PUBLIC_SITE_URL), ROOT, `www.${ROOT}`, `app.${ROOT}`]
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)
);

type Cached<T> = { v: T; at: number };
const cache = new Map<string, Cached<unknown>>();
async function cached<T>(key: string, load: () => Promise<T | undefined>): Promise<T | null> {
  const hit = cache.get(key) as Cached<T> | undefined;
  if (hit && Date.now() - hit.at < 30_000) return hit.v;
  try {
    const v = await load();
    if (v === undefined) return null; // API down — don't remember that
    if (cache.size > 1000) cache.clear();
    cache.set(key, { v, at: Date.now() });
    return v;
  } catch {
    return null;
  }
}
const getJson = async <T,>(url: string): Promise<T | undefined> => {
  const r = await fetch(url, { headers: { accept: "application/json" } });
  if (r.status === 404) return null as T;
  if (!r.ok) return undefined;
  return (await r.json()) as T;
};

export async function middleware(req: NextRequest) {
  const url = req.nextUrl;
  const path = url.pathname;
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0].trim().split(":")[0].toLowerCase();

  // ── embed pages: who may frame them ──
  if (path.startsWith("/embed/")) {
    const slug = (path.split("/")[2] ?? "").replace(/[^a-z0-9-]/gi, "");
    const mode = url.searchParams.get("mode") ?? "full";
    const pol = slug ? await cached<{ frameAncestors: string } | null>(`e:${slug}:${mode}`, () => getJson(`${API}/api/sites/${slug}/embed-policy?mode=${encodeURIComponent(mode)}`)) : null;
    const res = NextResponse.next();
    res.headers.set("Content-Security-Policy", `frame-ancestors ${pol?.frameAncestors ?? "'self'"}`);
    res.headers.set("X-Robots-Tag", "noindex");
    return res;
  }

  // ── routing by domain ──
  const isApp = !host || APP_HOSTS.has(host) || host.endsWith(".vercel.app");
  let res: NextResponse;
  if (isApp) res = NextResponse.next();
  else {
    const site = await cached<{ slug: string; published: boolean } | null>(`h:${host}`, () => getJson(`${API}/api/sites/resolve?host=${encodeURIComponent(host)}`));
    if (site?.slug) {
      // the whole address belongs to the project: every path shows its site
      const to = url.clone();
      to.pathname = `/site/${site.slug}`;
      to.search = "";
      res = NextResponse.rewrite(to);
    } else if (host.endsWith(`.${ROOT}`)) {
      const to = url.clone();
      to.pathname = "/site/_";
      to.search = "";
      res = NextResponse.rewrite(to); // → "Coming soon"
    } else res = NextResponse.next();
  }
  res.headers.set("Content-Security-Policy", "frame-ancestors 'self'");
  return res;
}

export const config = {
  // pages only: not Next's own files, not files with an extension (pictures, embed.js, models), not /api
  matcher: ["/((?!_next/|api/|.*\\.[A-Za-z0-9]+$).*)"],
};
