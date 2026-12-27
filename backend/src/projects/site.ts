/**
 * Roadmap P8 (weeks 28–29): every project on its own subdomain / custom domain, an optional intro screen,
 * and an embeddable widget for client websites. Pure validation + helpers — no database, no network.
 */

export type DomainStatus = "pending" | "active" | "failed";
export type SiteDomain = { host: string; status: DomainStatus; addedAt: string; checkedAt: string | null; message: string | null };
export type Intro = { enabled: boolean; tagline: string; buttonLabel: string; imageUrl: string | null };
export const EMBED_MODES = ["full", "masterplan", "finder"] as const;
export type EmbedMode = (typeof EMBED_MODES)[number];
export type EmbedSettings = { enabled: boolean; allowedOrigins: string[]; modes: EmbedMode[] };
export type SiteSettings = { subdomain: string | null; domains: SiteDomain[]; intro: Intro; embed: EmbedSettings };

export const DEFAULT_SITE = (): SiteSettings => ({
  subdomain: null,
  domains: [],
  intro: { enabled: false, tagline: "", buttonLabel: "Enter", imageUrl: null },
  embed: { enabled: false, allowedOrigins: [], modes: ["full", "masterplan", "finder"] },
});

/** Merge a stored (possibly partial / old) value with the defaults. */
export function siteOf(v: unknown): SiteSettings {
  const d = DEFAULT_SITE();
  if (!v || typeof v !== "object") return d;
  const s = v as Partial<SiteSettings>;
  return {
    subdomain: typeof s.subdomain === "string" ? s.subdomain : null,
    domains: Array.isArray(s.domains) ? s.domains.filter((x) => x && typeof x.host === "string") : [],
    intro: { ...d.intro, ...(s.intro && typeof s.intro === "object" ? s.intro : {}) },
    embed: { ...d.embed, ...(s.embed && typeof s.embed === "object" ? s.embed : {}) },
  };
}

/** Where projects live. Env: SITE_ROOT_DOMAIN (e.g. onyxrenders.com; dev default "localhost"), CNAME_TARGET. */
export const siteConfig = () => ({
  root: (process.env.SITE_ROOT_DOMAIN || "localhost").toLowerCase().replace(/^\.+|\.+$/g, ""),
  cnameTarget: (process.env.CNAME_TARGET || "sites.onyxrenders.com").toLowerCase(),
  webUrl: (process.env.WEB_URL || "http://localhost:3000").replace(/\/+$/, ""),
  production: process.env.NODE_ENV === "production",
});

/** Subdomains nobody may take (they belong to the platform). */
export const RESERVED_SUBDOMAINS = new Set([
  "www", "app", "admin", "api", "mail", "email", "smtp", "ftp", "cdn", "static", "assets", "files", "media",
  "sites", "site", "dashboard", "login", "auth", "account", "billing", "status", "docs", "help", "support",
  "blog", "dev", "staging", "test", "preview", "embed", "onyx", "onyxrenders",
]);

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** "Magnolia Trace" → "magnolia-trace" (a suggestion for the subdomain field). */
export const suggestSubdomain = (slug: string) => slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export function checkSubdomain(v: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (v === null || v === undefined || v === "") return { ok: true, value: null };
  if (typeof v !== "string") return { ok: false, error: "Type a name like magnolia" };
  const s = v.trim().toLowerCase();
  if (s.length < 3 || s.length > 40) return { ok: false, error: "Use 3–40 characters" };
  if (!LABEL.test(s)) return { ok: false, error: "Only letters, numbers and dashes (not at the start or end)" };
  if (RESERVED_SUBDOMAINS.has(s)) return { ok: false, error: `"${s}" is reserved — choose another name` };
  return { ok: true, value: s };
}

/** Cleans what people paste ("https://www.Example.com/page") down to a host name ("www.example.com"). */
export function normaliseHost(v: unknown): string {
  if (typeof v !== "string") return "";
  let s = v.trim().toLowerCase();
  s = s.replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].replace(/:\d+$/, "").replace(/\.+$/, "");
  return s;
}

export function checkCustomDomain(v: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const host = normaliseHost(v);
  const { root } = siteConfig();
  if (!host) return { ok: false, error: "Type the domain, e.g. www.magnoliahomes.pk" };
  if (host.length > 253) return { ok: false, error: "This domain is too long" };
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(":")) return { ok: false, error: "Use a domain name, not an IP address" };
  const labels = host.split(".");
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l))) return { ok: false, error: "This doesn't look like a domain (e.g. www.magnoliahomes.pk)" };
  if (host === root || host.endsWith(`.${root}`)) {
    // in development "*.localhost" is the easy way to try custom domains on one computer
    if (!(root === "localhost" && !siteConfig().production)) return { ok: false, error: `Addresses under ${root} are set with the subdomain field above` };
  }
  return { ok: true, value: host };
}

/** "https://client.com", "https://*.client.com", "http://localhost:8080" — the sites allowed to show the widget. */
export function checkOrigin(v: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof v !== "string" || !v.trim()) return { ok: false, error: "Type the website address, e.g. https://www.client.com" };
  let s = v.trim().toLowerCase().replace(/\/+$/, "");
  if (!/^[a-z]+:\/\//.test(s)) s = `https://${s}`;
  const m = /^(https?):\/\/(\*\.)?([a-z0-9.-]+)(:\d{1,5})?$/.exec(s);
  if (!m) return { ok: false, error: `"${v}" isn't a website address (no paths, e.g. https://www.client.com)` };
  const [, scheme, wild, host] = m;
  const local = host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");
  if (scheme === "http" && !local) return { ok: false, error: "Use https:// (http:// only works for localhost tests)" };
  if (!local && (host.split(".").length < 2 || !host.split(".").every((l) => LABEL.test(l)))) return { ok: false, error: `"${v}" isn't a website address` };
  if (wild && host.split(".").length < 2) return { ok: false, error: "A wildcard needs a real domain after it (https://*.client.com)" };
  return { ok: true, value: s };
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const URL_OK = /^(https:\/\/|\/)[^\s"'<>]{1,500}$/;
const IMG_DATA = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function checkIntro(body: Record<string, unknown>, cur: Intro): { ok: true; value: Intro } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);
  const value: Intro = {
    enabled: has("enabled") ? body.enabled === true : cur.enabled,
    tagline: has("tagline") ? str(body.tagline, 140) : cur.tagline,
    buttonLabel: has("buttonLabel") ? str(body.buttonLabel, 24) || "Enter" : cur.buttonLabel,
    imageUrl: cur.imageUrl,
  };
  if (has("imageUrl")) {
    const s = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
    if (!s) value.imageUrl = null;
    else if (s.startsWith("data:")) {
      if (!IMG_DATA.test(s)) errors.imageUrl = "Background: use a JPG, PNG or WebP picture";
      else if (s.length * 0.75 > 2.5 * 1024 * 1024) errors.imageUrl = "Background picture is too large (max 2.5 MB)";
      else value.imageUrl = s;
    } else if (!URL_OK.test(s)) errors.imageUrl = "Background must be an uploaded picture or an https:// link";
    else value.imageUrl = s;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

export function checkEmbed(body: Record<string, unknown>, cur: EmbedSettings): { ok: true; value: EmbedSettings } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);
  let allowedOrigins = cur.allowedOrigins;
  if (has("allowedOrigins")) {
    const list = Array.isArray(body.allowedOrigins) ? body.allowedOrigins : [];
    if (list.length > 20) errors.allowedOrigins = "Up to 20 websites";
    const out: string[] = [];
    list.forEach((o, i) => {
      const c = checkOrigin(o);
      if (!c.ok) errors[`allowedOrigins.${i}`] = c.error;
      else if (!out.includes(c.value)) out.push(c.value);
    });
    allowedOrigins = out;
  }
  let modes = cur.modes;
  if (has("modes")) {
    const list = Array.isArray(body.modes) ? body.modes.filter((m): m is EmbedMode => EMBED_MODES.includes(m as EmbedMode)) : [];
    if (!list.length) errors.modes = "Keep at least one mode";
    modes = EMBED_MODES.filter((m) => list.includes(m));
  }
  const value: EmbedSettings = { enabled: has("enabled") ? body.enabled === true : cur.enabled, allowedOrigins, modes };
  if (value.enabled && !value.allowedOrigins.length && !errors.allowedOrigins && !Object.keys(errors).some((k) => k.startsWith("allowedOrigins"))) {
    errors.allowedOrigins = "Add the client's website first — the widget only works on websites in this list";
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/** Does `origin` (e.g. "https://shop.client.com") match one allowed entry ("https://*.client.com")? */
export function originAllowed(origin: string, allowed: string[]): boolean {
  const o = origin.toLowerCase().replace(/\/+$/, "");
  return allowed.some((a) => {
    if (a === o) return true;
    const m = /^(https?):\/\/\*\.(.+)$/.exec(a);
    if (!m) return false;
    const om = /^(https?):\/\/([^/:]+)(:\d+)?$/.exec(o);
    return !!om && om[1] === m[1] && om[2].endsWith(`.${m[2].replace(/:\d+$/, "")}`);
  });
}

/** Content-Security-Policy frame-ancestors value for an embed page. */
export const frameAncestors = (allowed: string[]) => ["'self'", ...allowed].join(" ");

/** The project's own addresses (https in production). */
export function siteUrls(site: SiteSettings): { primary: string | null; all: string[] } {
  const { root, production } = siteConfig();
  const scheme = production ? "https" : "http";
  const port = production ? "" : `:${(process.env.WEB_PORT || "3000").replace(/\D/g, "") || "3000"}`;
  const all: string[] = [];
  for (const d of site.domains) if (d.status === "active") all.push(`${scheme}://${d.host}${production ? "" : d.host.endsWith(".localhost") ? port : ""}`);
  if (site.subdomain) all.push(`${scheme}://${site.subdomain}.${root}${port}`);
  return { primary: all[0] ?? null, all };
}

/** Bytes a data-URL takes once decoded (images saved inside project settings). */
export const dataUrlBytes = (s: string | null | undefined) => (s && s.startsWith("data:") ? Math.round((s.length - s.indexOf(",") - 1) * 0.75) : 0);
