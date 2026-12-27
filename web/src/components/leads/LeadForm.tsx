"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Loader, MessageCircle, Send, X } from "lucide-react";
import { brand, project } from "@/config/brand";
import { cn } from "@/utils/cn";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type Props = { unitId?: string | null; unitCode?: string | null; source?: string; className?: string; onDone?: () => void; /** what a unit is called in the prefilled message ("apartment", "townhome" …) */ noun?: string; /** project name shown in the consent line / WhatsApp text (default: the pilot project) */ projectName?: string; /** text already in the message box */ defaultMessage?: string; /** called once the enquiry is saved */ onSent?: () => void; /** added to the message when it is sent (e.g. the chosen visit time) */ appendMessage?: string };

/**
 * Enquiry form → POST /api/projects/:slug/leads.
 * Spam protection: hidden honeypot field + render timestamp (server rejects < 2.5 s) + server rate limit.
 */
export function LeadForm({ unitId, unitCode, source = "website", className, onDone, noun = "apartment", projectName = project.name, defaultMessage, onSent, appendMessage }: Props) {
  const started = useRef(Date.now());
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ name: "", phone: "", email: "", message: defaultMessage ?? (unitCode ? `I'm interested in ${noun} ${unitCode}.` : ""), website: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // quick checks in the browser (the API checks again) — no round trip for an empty form
    const local: Record<string, string> = {};
    if (form.name.trim().length < 2) local.name = "Please enter your name.";
    if (form.phone.replace(/\D/g, "").length < 7) local.phone = "Please enter a phone number we can call.";
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) local.email = "This e-mail doesn't look right.";
    if (Object.keys(local).length) {
      setErrors(local);
      setState("error");
      return;
    }
    setState("sending");
    setErrors({});
    try {
      const res = await fetch(`${API_URL}/api/projects/${project.slug}/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, message: (form.message + (appendMessage ?? "")).trim(), unitId, source, ts: started.current }),
      });
      if (res.ok) {
        setState("done");
        onSent?.();
        return;
      }
      const body = await res.json().catch(() => ({}));
      setErrors(body?.error?.fields ?? { form: res.status === 429 ? "Too many attempts — please wait a minute." : "Could not send. Please try again." });
      setState("error");
    } catch {
      setErrors({ form: "No connection to the server. Please try WhatsApp or e-mail." });
      setState("error");
    }
  };

  const whatsapp = brand.whatsapp
    ? `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(`Hello, I'm interested in ${unitCode ? `${noun} ${unitCode} at ` : ""}${projectName}.`)}`
    : null;

  if (state === "done")
    return (
      <div className={cn("flex flex-col items-center gap-3 py-6 text-center", className)}>
        <CheckCircle2 className="h-10 w-10 text-available" />
        <p className="font-display text-[20px] font-semibold text-ink-950">Thank you — we&apos;ll call you shortly</p>
        <p className="max-w-xs text-[13px] text-ink-600">Our sales team usually responds within 15 minutes during office hours.</p>
        {onDone && (
          <button onClick={onDone} className="mt-2 rounded-full border border-line px-5 py-2 text-[13px] font-semibold text-ink-800 hover:border-ink-300">
            Close
          </button>
        )}
      </div>
    );

  const field = "h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3.5 text-[15px] text-ink-950 placeholder:text-ink-500 focus:border-accent-500 focus:outline-none";
  return (
    <form onSubmit={submit} noValidate className={cn("space-y-3", className)}>
      {/* honeypot — hidden from people, bots fill it */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} className="absolute -left-[9999px] h-0 w-0 opacity-0" aria-hidden="true" />
      <div>
        <input className={field} placeholder="Full name" autoComplete="name" value={form.name} onChange={set("name")} aria-invalid={!!errors.name} />
        {errors.name && <p className="mt-1 text-[12px] text-sold">{errors.name}</p>}
      </div>
      <div>
        <input className={field} placeholder="Phone (0300 1234567 or +1 …)" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} aria-invalid={!!errors.phone} />
        {errors.phone && <p className="mt-1 text-[12px] text-sold">{errors.phone}</p>}
      </div>
      <div>
        <input className={field} placeholder="E-mail (optional)" type="email" autoComplete="email" value={form.email} onChange={set("email")} aria-invalid={!!errors.email} />
        {errors.email && <p className="mt-1 text-[12px] text-sold">{errors.email}</p>}
      </div>
      <textarea className={cn(field, "h-24 resize-none py-2.5")} placeholder="Message (optional)" value={form.message} onChange={set("message")} />
      {errors.form && <p className="text-[13px] text-sold">{errors.form}</p>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          disabled={state === "sending"}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-accent-600 px-5 py-3 text-[14px] font-semibold text-white hover:bg-accent-700 disabled:opacity-60"
        >
          {state === "sending" ? <Loader className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Request a call back
        </button>
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener" className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-available px-5 py-3 text-[14px] font-semibold text-[#06281c] hover:opacity-90">
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </a>
        )}
      </div>
      <p className="text-[11px] text-ink-500">By sending you agree to be contacted about {projectName}. We never share your details. <a href="/privacy" target="_blank" rel="noopener" className="underline hover:text-ink-800">Privacy notice</a></p>
    </form>
  );
}

/** Modal wrapper used by the explorer (floor plans, tower view). */
export function LeadDialog({
  open,
  onClose,
  unitId,
  unitCode,
  source = "explorer",
  title,
}: {
  open: boolean;
  onClose: () => void;
  unitId?: string | null;
  unitCode?: string | null;
  source?: string;
  title?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  // portal: glass panels use backdrop-filter, which would trap a fixed dialog inside them
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Enquiry" data-lead-dialog>
      <div className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="glass relative w-full max-w-md animate-rise rounded-t-[24px] p-5 shadow-lift sm:rounded-panel sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-300">{project.name}</p>
            <p className="mt-1 font-display text-[22px] font-semibold text-ink-950">{title ?? (unitCode ? `Enquire about ${unitCode}` : "Book a viewing")}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-full text-ink-500 hover:bg-white/5 hover:text-ink-900">
            <X className="h-4 w-4" />
          </button>
        </div>
        <LeadForm unitId={unitId} unitCode={unitCode} source={source} onDone={onClose} />
      </div>
    </div>,
    document.body
  );
}
