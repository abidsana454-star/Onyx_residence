/** Lead (enquiry) validation + spam checks. Pure, unit-tested. */
export type LeadInput = { name: string; phone: string; email: string | null; message: string | null; unitId: string | null; source: string };
export type LeadCheck = { ok: true; lead: LeadInput } | { ok: false; status: 400 | 422; errors: Record<string, string>; spam?: boolean };

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");

/** Pakistan (+92 / 03xx) and US/Canada (+1) numbers, spaces and dashes allowed. */
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/[\s\-().]/g, "");
  if (/^(\+92|0092)3\d{9}$/.test(d)) return "+92" + d.slice(-10);
  if (/^03\d{9}$/.test(d)) return "+92" + d.slice(1);
  if (/^(\+1|001)?[2-9]\d{9}$/.test(d)) return "+1" + d.slice(-10);
  if (/^\+\d{8,15}$/.test(d)) return d; // other international numbers
  return null;
}

/**
 * body.website = honeypot (hidden field, must stay empty)
 * body.ts      = ms timestamp when the form was rendered (humans need > 2.5 s)
 */
export function checkLead(body: Record<string, unknown>, now = Date.now()): LeadCheck {
  if (clean(body.website, 200)) return { ok: false, status: 400, errors: { form: "Rejected" }, spam: true };
  const ts = Number(body.ts);
  if (!ts || now - ts < 2500 || now - ts > 1000 * 60 * 60 * 24) return { ok: false, status: 400, errors: { form: "Please try again" }, spam: true };

  const name = clean(body.name, 80);
  const phoneRaw = clean(body.phone, 30);
  const email = clean(body.email, 120);
  const message = clean(body.message, 1000);
  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = "Please enter your name";
  const phone = normalizePhone(phoneRaw);
  if (!phone) errors.phone = "Enter a valid phone number (e.g. 0300 1234567 or +1 555 123 4567)";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = "Enter a valid email";
  if (/(https?:\/\/|www\.)/i.test(message) && (message.match(/https?:\/\//gi)?.length ?? 0) > 1) errors.message = "Links are not allowed";
  if (Object.keys(errors).length) return { ok: false, status: 422, errors };
  return {
    ok: true,
    lead: { name, phone: phone!, email: email || null, message: message || null, unitId: clean(body.unitId, 64) || null, source: clean(body.source, 40) || "website" },
  };
}
