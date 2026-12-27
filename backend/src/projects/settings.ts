/**
 * Project settings (admin → Project settings): name, public link, languages, currency, show-price switch, contact.
 * Pure validation — no database.
 */
export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ur", label: "Urdu" },
  { code: "ar", label: "Arabic" },
] as const;
export const CURRENCIES = ["PKR", "USD", "AED", "SAR", "GBP", "EUR"] as const;

export type Contact = { name: string | null; phone: string | null; whatsapp: string | null; email: string | null; address: string | null };
export type ProjectSettings = {
  name: string;
  slug: string;
  currency: string;
  languages: string[];
  defaultLanguage: string;
  showPrices: boolean;
  contact: Contact;
};

export const DEFAULT_SETTINGS = {
  currency: "PKR",
  languages: ["en"],
  defaultLanguage: "en",
  showPrices: true,
  contact: { name: null, phone: null, whatsapp: null, email: null, address: null } as Contact,
};

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const RESERVED = new Set(["admin", "api", "login", "signup", "projects", "invite", "c", "magnolia-trace"]);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const PHONE = /^\+?[0-9][0-9 ()-]{5,22}$/;
const str = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
const opt = (v: unknown, max: number) => {
  const s = str(v);
  return s ? s.slice(0, max) : null;
};

/** Merge the request into the current settings and validate. Missing fields keep their current value. */
export function checkSettings(
  body: Record<string, unknown>,
  current: ProjectSettings
): { ok: true; value: ProjectSettings } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);

  const name = has("name") ? str(body.name) : current.name;
  if (name.length < 2 || name.length > 60) errors.name = "Name must be 2–60 characters";

  const slug = has("slug") ? str(body.slug).toLowerCase() : current.slug;
  if (!SLUG.test(slug)) errors.slug = "Link may use lowercase letters, digits and dashes (not at the start or end)";
  else if (RESERVED.has(slug)) errors.slug = "This link is reserved — please choose another";

  const currency = has("currency") ? str(body.currency).toUpperCase() : current.currency;
  if (!(CURRENCIES as readonly string[]).includes(currency)) errors.currency = `Currency must be one of ${CURRENCIES.join(", ")}`;

  const codes = LANGUAGES.map((l) => l.code as string);
  const languages = has("languages")
    ? Array.isArray(body.languages)
      ? [...new Set((body.languages as unknown[]).map((l) => str(l).toLowerCase()))]
      : []
    : current.languages;
  if (languages.length === 0) errors.languages = "Choose at least one language";
  else if (languages.some((l) => !codes.includes(l))) errors.languages = "Unknown language";
  const defaultLanguage = has("defaultLanguage") ? str(body.defaultLanguage).toLowerCase() : languages.includes(current.defaultLanguage) ? current.defaultLanguage : languages[0];
  if (!errors.languages && !languages.includes(defaultLanguage)) errors.defaultLanguage = "The main language must be one of the chosen languages";

  const showPrices = has("showPrices") ? body.showPrices === true || body.showPrices === "true" : current.showPrices;

  const c = (has("contact") && body.contact && typeof body.contact === "object" ? body.contact : {}) as Record<string, unknown>;
  const pick = (k: keyof Contact, max: number) => (Object.prototype.hasOwnProperty.call(c, k) ? opt(c[k], max) : current.contact[k]);
  const contact: Contact = {
    name: pick("name", 80),
    phone: pick("phone", 30),
    whatsapp: pick("whatsapp", 30),
    email: pick("email", 200)?.toLowerCase() ?? null,
    address: pick("address", 200),
  };
  if (contact.phone && !PHONE.test(contact.phone)) errors["contact.phone"] = "Enter a valid phone number, e.g. +92 300 1234567";
  if (contact.whatsapp && !PHONE.test(contact.whatsapp)) errors["contact.whatsapp"] = "Enter a valid WhatsApp number, e.g. +92 300 1234567";
  if (contact.email && !EMAIL.test(contact.email)) errors["contact.email"] = "Enter a valid e-mail address";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { name, slug, currency, languages, defaultLanguage, showPrices, contact } };
}
