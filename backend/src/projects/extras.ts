/**
 * Per-project admin settings from roadmap week 26–27: branding, content per language, lead notifications.
 * Pure validation — no database.
 */
import { LANGUAGES } from "./settings.js";

export const FONTS = [
  { id: "inter", label: "Inter", css: "'Inter', system-ui, sans-serif", kind: "Sans" },
  { id: "montserrat", label: "Montserrat", css: "'Montserrat', system-ui, sans-serif", kind: "Sans" },
  { id: "dm-sans", label: "DM Sans", css: "'DM Sans', system-ui, sans-serif", kind: "Sans" },
  { id: "playfair", label: "Playfair Display", css: "'Playfair Display', Georgia, serif", kind: "Serif" },
  { id: "cormorant", label: "Cormorant Garamond", css: "'Cormorant Garamond', Georgia, serif", kind: "Serif" },
  { id: "lora", label: "Lora", css: "'Lora', Georgia, serif", kind: "Serif" },
] as const;

export type Branding = {
  logoUrl: string | null; faviconUrl: string | null; shareImageUrl: string | null;
  primaryColor: string; accentColor: string; headingFont: string; bodyFont: string;
};
export type ContentBlock = { headline: string; tagline: string; about: string; ctaLabel: string; disclaimer: string; contactNote: string };
export type ContentMap = Record<string, ContentBlock>;
export type Notifications = { emails: string[]; memberIds: string[]; notifyAssignee: boolean; whatsapp: string | null; whatsappMessage: string };

export const DEFAULT_BRANDING: Branding = { logoUrl: null, faviconUrl: null, shareImageUrl: null, primaryColor: "#0F2A2E", accentColor: "#5BA7B1", headingFont: "playfair", bodyFont: "inter" };
export const EMPTY_BLOCK: ContentBlock = { headline: "", tagline: "", about: "", ctaLabel: "", disclaimer: "", contactNote: "" };
export const DEFAULT_NOTIFICATIONS: Notifications = { emails: [], memberIds: [], notifyAssignee: true, whatsapp: null, whatsappMessage: "Hello, I'm interested in {project} — unit {unit}." };

const HEX = /^#[0-9a-f]{6}$/i;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const PHONE = /^\+?[0-9][0-9 ()-]{5,22}$/;
const IMG_DATA = /^data:image\/(jpeg|png|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/;
const URL_OK = /^(https:\/\/|\/)[^\s"'<>]{1,500}$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");

function image(v: unknown, label: string, maxBytes: number, errors: Record<string, string>, key: string): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return null;
  if (s.startsWith("data:")) {
    if (!IMG_DATA.test(s)) errors[key] = `${label}: use PNG, JPG, WebP or SVG`;
    else if (s.length * 0.75 > maxBytes) errors[key] = `${label} is too large (max ${Math.round(maxBytes / 1024)} KB)`;
    // SVG can carry script: only allow it without <script / on* handlers
    else if (s.startsWith("data:image/svg")) {
      const txt = Buffer.from(s.split(",")[1], "base64").toString("utf8");
      if (/<script|\son\w+\s*=|javascript:/i.test(txt)) errors[key] = `${label}: this SVG contains scripts — export it again without them`;
    }
  } else if (!URL_OK.test(s)) errors[key] = `${label} must be an uploaded image or an https:// link`;
  return s;
}

export function checkBranding(body: Record<string, unknown>, current: Branding): { ok: true; value: Branding } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);
  const color = (k: "primaryColor" | "accentColor", label: string) => {
    const v = has(k) ? str(body[k], 7) : current[k];
    if (!HEX.test(v)) errors[k] = `${label} must be a colour like #1A2B3C`;
    return v.toUpperCase();
  };
  const font = (k: "headingFont" | "bodyFont") => {
    const v = has(k) ? str(body[k], 30) : current[k];
    if (!FONTS.some((f) => f.id === v)) errors[k] = "Choose one of the listed fonts";
    return v;
  };
  const value: Branding = {
    logoUrl: has("logoUrl") ? image(body.logoUrl, "Logo", 1024 * 1024, errors, "logoUrl") : current.logoUrl,
    faviconUrl: has("faviconUrl") ? image(body.faviconUrl, "Favicon", 200 * 1024, errors, "faviconUrl") : current.faviconUrl,
    shareImageUrl: has("shareImageUrl") ? image(body.shareImageUrl, "Share image", 2 * 1024 * 1024, errors, "shareImageUrl") : current.shareImageUrl,
    primaryColor: color("primaryColor", "Main colour"),
    accentColor: color("accentColor", "Accent colour"),
    headingFont: font("headingFont"),
    bodyFont: font("bodyFont"),
  };
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/** Content per language. Only the project's languages are kept. */
export function checkContent(body: unknown, languages: string[], current: ContentMap): { ok: true; value: ContentMap } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const raw = (body && typeof body === "object" ? (body as { content?: unknown }).content ?? body : {}) as Record<string, Record<string, unknown>>;
  const value: ContentMap = {};
  const known = new Set(LANGUAGES.map((l) => l.code as string));
  for (const lang of languages) {
    if (!known.has(lang)) continue;
    const src = raw[lang] ?? current[lang] ?? {};
    const b: ContentBlock = {
      headline: str(src.headline, 80),
      tagline: str(src.tagline, 160),
      about: str(src.about, 2000),
      ctaLabel: str(src.ctaLabel, 30),
      disclaimer: str(src.disclaimer, 1500),
      contactNote: str(src.contactNote, 200),
    };
    if (/<[a-z/!]/i.test(Object.values(b).join(" "))) errors[`${lang}`] = "Plain text only — no HTML tags";
    value[lang] = b;
  }
  for (const k of Object.keys(raw)) if (!languages.includes(k)) errors[k] = `Language "${k}" is not switched on in Project settings`;
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

export function checkNotifications(body: Record<string, unknown>, current: Notifications, memberIds: Set<string>): { ok: true; value: Notifications } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);
  const emails = has("emails")
    ? [...new Set((Array.isArray(body.emails) ? body.emails : String(body.emails ?? "").split(/[,;\s]+/)).map((e) => String(e).trim().toLowerCase()).filter(Boolean))]
    : current.emails;
  const bad = emails.filter((e) => !EMAIL.test(e));
  if (bad.length) errors.emails = `Not a valid e-mail: ${bad.slice(0, 3).join(", ")}`;
  if (emails.length > 20) errors.emails = "At most 20 extra e-mail addresses";
  const ids = has("memberIds") ? [...new Set((Array.isArray(body.memberIds) ? body.memberIds : []).map(String))] : current.memberIds;
  const unknown = ids.filter((i) => !memberIds.has(i));
  if (unknown.length) errors.memberIds = "Some selected people are not in your team any more — reload the page";
  const whatsapp = has("whatsapp") ? str(body.whatsapp, 30) || null : current.whatsapp;
  if (whatsapp && !PHONE.test(whatsapp)) errors.whatsapp = "Enter a WhatsApp number with country code, e.g. +92 300 1234567";
  const whatsappMessage = has("whatsappMessage") ? str(body.whatsappMessage, 300) : current.whatsappMessage;
  const notifyAssignee = has("notifyAssignee") ? body.notifyAssignee === true : current.notifyAssignee;
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { emails, memberIds: ids, notifyAssignee, whatsapp, whatsappMessage } };
}

/** wa.me link for the website button: digits only, {project}/{unit} filled in. */
export function whatsappLink(n: Notifications, project: string, unit?: string | null) {
  if (!n.whatsapp) return null;
  const text = n.whatsappMessage.replace(/\{project\}/g, project).replace(/\{unit\}/g, unit ?? "—");
  return `https://wa.me/${n.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
