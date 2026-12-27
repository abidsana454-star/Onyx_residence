"use client";

import { useMemo, useRef, useState } from "react";
import { CalendarCheck, CalendarPlus, Loader } from "lucide-react";
import { API_URL } from "@/lib/auth";
import { project } from "@/config/brand";
import { cn } from "@/utils/cn";

const SLOTS = ["10:00 – 12:00", "12:00 – 15:00", "15:00 – 18:00"] as const;
const BRAND = "#114046";
const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Site visit booking (Magnolia Trace client page): date + time slot + optional home → the sales team's
 * Leads inbox (source "site-visit"). After sending, the buyer can add the visit to their calendar (.ics).
 */
export function VisitBooking({ homes, home: initialHome, projectName, onDone, compact }: { homes: number[]; home?: number | null; projectName: string; onDone?: () => void; compact?: boolean }) {
  const started = useRef(Date.now());
  const [f, setF] = useState({ name: "", phone: "", email: "", date: "", slot: "", home: initialHome ? String(initialHome) : "", people: "2", notes: "", website: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const { min, max } = useMemo(() => {
    const a = new Date();
    a.setDate(a.getDate() + 1);
    const b = new Date();
    b.setDate(b.getDate() + 60);
    return { min: iso(a), max: iso(b) };
  }, []);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (f.name.trim().length < 2) err.name = "Please enter your name.";
    if (f.phone.replace(/\D/g, "").length < 7) err.phone = "Please enter a phone number we can call.";
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email)) err.email = "This e-mail doesn't look right.";
    if (!f.date || f.date < min || f.date > max) err.date = "Pick a day in the next two months.";
    if (!f.slot) err.slot = "Pick a time.";
    setErrors(err);
    if (Object.keys(err).length) return;
    setState("sending");
    const day = new Date(`${f.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const message = [`SITE VISIT REQUEST — ${projectName}`, `When: ${day}, ${f.slot}`, `Home: ${f.home ? `Home ${f.home}` : "any / not decided"}`, `Visitors: ${f.people}`, f.notes.trim() && `Notes: ${f.notes.trim()}`].filter(Boolean).join(" · ");
    try {
      const res = await fetch(`${API_URL}/api/projects/${project.slug}/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: f.name,
          phone: f.phone,
          email: f.email,
          message,
          source: "site-visit",
          unitId: f.home ? `magnolia-trace:${homeCode(Number(f.home))}` : null,
          website: f.website,
          ts: started.current,
        }),
      });
      if (res.ok) return setState("done");
      const body = await res.json().catch(() => ({}));
      setErrors(body?.error?.fields ?? { form: res.status === 429 ? "Too many attempts — please wait a minute." : "Could not send. Please try again." });
    } catch {
      setErrors({ form: "No connection to the server. Please call or e-mail the sales team." });
    }
    setState("idle");
  };

  const ics = () => {
    const [h1] = f.slot.split(" – ");
    const start = new Date(`${f.date}T${h1}:00`);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const body = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Onyx Renders//Site visit//EN", "BEGIN:VEVENT",
      `UID:${Date.now()}@onyxrenders`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
      `SUMMARY:Site visit — ${projectName}${f.home ? ` (Home ${f.home})` : ""}`, "LOCATION:Ansley Blvd & Calderwood Dr\\, Alexandria\\, LA",
      "DESCRIPTION:Requested time — the sales team will confirm by phone.", "END:VEVENT", "END:VCALENDAR",
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
    a.download = "magnolia-trace-site-visit.ics";
    a.click();
  };

  if (state === "done")
    return (
      <div className="rounded-2xl bg-white p-6 text-center text-[#374151]" data-visit-done>
        <CalendarCheck className="mx-auto h-10 w-10" style={{ color: BRAND }} />
        <p className="mt-3 font-serif text-[26px] text-[#10181a]">Visit requested</p>
        <p className="mt-1 text-[14px] text-[#6b7280]">
          {new Date(`${f.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, {f.slot}
          {f.home ? ` · Home ${f.home}` : ""}. The sales team will call {f.phone} to confirm.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={ics} className="inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-[13px] font-semibold" style={{ borderColor: "rgba(0,0,0,.15)", color: BRAND }}>
            <CalendarPlus className="h-4 w-4" /> Add to calendar
          </button>
          {onDone && (
            <button type="button" onClick={onDone} className="rounded-lg px-4 py-2.5 text-[13px] font-semibold text-white" style={{ background: BRAND }}>
              Done
            </button>
          )}
        </div>
      </div>
    );

  const input = "w-full rounded-lg border bg-white px-3 py-2.5 text-[14px] text-[#10181a] outline-none placeholder:text-[#9ca3af] focus:border-[#114046]";
  const errCls = (k: string) => (errors[k] ? "border-[#ef4444]" : "border-black/15");
  return (
    <form onSubmit={submit} className={cn("rounded-2xl bg-white p-5 text-[#374151] sm:p-6", compact && "p-4")} noValidate data-visit-form>
      <input type="text" value={f.website} onChange={set("website")} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-[12px] font-semibold text-[#6b7280]">
          Name
          <input value={f.name} onChange={set("name")} autoComplete="name" className={cn(input, errCls("name"), "mt-1")} placeholder="Your name" />
          {errors.name && <span className="mt-1 block font-normal text-[#ef4444]">{errors.name}</span>}
        </label>
        <label className="block text-[12px] font-semibold text-[#6b7280]">
          Phone
          <input value={f.phone} onChange={set("phone")} inputMode="tel" autoComplete="tel" className={cn(input, errCls("phone"), "mt-1")} placeholder="+1 318 555 0123" />
          {errors.phone && <span className="mt-1 block font-normal text-[#ef4444]">{errors.phone}</span>}
        </label>
        <label className="block text-[12px] font-semibold text-[#6b7280]">
          Day
          <input type="date" value={f.date} min={min} max={max} onChange={set("date")} className={cn(input, errCls("date"), "mt-1")} data-visit-date />
          {errors.date && <span className="mt-1 block font-normal text-[#ef4444]">{errors.date}</span>}
        </label>
        <label className="block text-[12px] font-semibold text-[#6b7280]">
          Home <span className="font-normal">(optional)</span>
          <select value={f.home} onChange={set("home")} className={cn(input, "mt-1 border-black/15")}>
            <option value="">Any home / not decided</option>
            {homes.map((h) => (
              <option key={h} value={h}>Home {h}</option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="mt-3">
        <legend className="text-[12px] font-semibold text-[#6b7280]">Time</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {SLOTS.map((s) => (
            <button key={s} type="button" onClick={() => setF((x) => ({ ...x, slot: s }))} aria-pressed={f.slot === s} className={cn("rounded-full border px-4 py-2 text-[13px] font-medium", f.slot === s ? "text-white" : "bg-white")} style={f.slot === s ? { background: BRAND, borderColor: BRAND } : { borderColor: errors.slot ? "#ef4444" : "rgba(0,0,0,.15)" }} data-slot={s}>
              {s}
            </button>
          ))}
        </div>
        {errors.slot && <span className="mt-1 block text-[12px] text-[#ef4444]">{errors.slot}</span>}
      </fieldset>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_120px]">
        <label className="block text-[12px] font-semibold text-[#6b7280]">
          E-mail <span className="font-normal">(optional)</span>
          <input value={f.email} onChange={set("email")} inputMode="email" autoComplete="email" className={cn(input, errCls("email"), "mt-1")} placeholder="you@example.com" />
          {errors.email && <span className="mt-1 block font-normal text-[#ef4444]">{errors.email}</span>}
        </label>
        <label className="block text-[12px] font-semibold text-[#6b7280]">
          Visitors
          <select value={f.people} onChange={set("people")} className={cn(input, "mt-1 border-black/15")}>
            {["1", "2", "3", "4", "5", "6"].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      {!compact && (
        <label className="mt-3 block text-[12px] font-semibold text-[#6b7280]">
          Notes <span className="font-normal">(optional)</span>
          <textarea value={f.notes} onChange={set("notes")} rows={2} maxLength={400} className={cn(input, "mt-1 border-black/15")} placeholder="Anything we should prepare?" />
        </label>
      )}
      {errors.form && <p className="mt-3 text-[13px] text-[#ef4444]">{errors.form}</p>}
      <button type="submit" disabled={state === "sending"} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg px-5 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#0e3035] disabled:opacity-60" style={{ background: BRAND }} data-visit-submit>
        {state === "sending" ? <Loader className="h-4 w-4 animate-spin" /> : <CalendarCheck className="h-4 w-4" />} Request this visit
      </button>
      <p className="mt-2 text-center text-[11px] text-[#6b7280]">The sales team confirms every visit by phone.</p>
    </form>
  );
}

/** App unit code of a Magnolia home number (terrace letter from the site plan). */
function homeCode(n: number) {
  return HOME_TERRACE[n] ? `${HOME_TERRACE[n]}.1.${String(n).padStart(2, "0")}` : `MT.${n}`;
}
// home number → terrace letter (15 terraces of 4 or 5)
const HOME_TERRACE: Record<number, string> = Object.fromEntries(
  ([[1, 4], [5, 8], [9, 12], [13, 16], [17, 20], [21, 25], [26, 30], [31, 34], [35, 38], [39, 42], [43, 47], [48, 51], [52, 55], [56, 60], [61, 65]] as const).flatMap(([a, b], i) =>
    Array.from({ length: b - a + 1 }, (_, k) => [a + k, String.fromCharCode(65 + i)])
  )
);
