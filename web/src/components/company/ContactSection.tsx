"use client";

import { useEffect, useState } from "react";
import { Mail, MapPin, MessageCircle } from "lucide-react";
import { LeadForm } from "@/components/leads/LeadForm";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

/**
 * Contact: a short lead form ("Call me back" or "Book a visit" with a day and time), a WhatsApp button when a number
 * is set in content/company.json, and a map. "Book now" / "Contact" in the explorer prefill the message.
 */
export function ContactSection({ title, text, whatsapp, whatsappText, email, city, mapQuery }: { title: string; text: string; whatsapp: string; whatsappText: string; email: string; city: string; mapQuery: string }) {
  const [mode, setMode] = useState<"call" | "visit">("call");
  const [message, setMessage] = useState("");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("11:00");
  const [formKey, setFormKey] = useState(0);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ message: string; mode: "call" | "visit" }>).detail;
      setMode(d.mode);
      setMessage(d.message);
      setFormKey((k) => k + 1);
    };
    window.addEventListener("onyx:contact", on);
    return () => window.removeEventListener("onyx:contact", on);
  }, []);
  const visitLine = mode === "visit" && day ? ` Preferred visit: ${new Date(`${day}T${time}`).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.` : "";
  const wa = whatsapp ? `https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(whatsappText)}` : null;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <section id="contact" className="bg-[#060708] text-white" aria-label="Contact">
      <div className="mx-auto grid max-w-[1600px] gap-10 px-5 py-24 sm:px-10 lg:grid-cols-[1fr_520px]">
        <div className="flex flex-col">
          <h2 className="text-[clamp(36px,5vw,72px)] font-semibold leading-[1] tracking-[-0.035em]">{title}</h2>
          <p className="mt-4 max-w-[480px] text-[16px] text-white/60">{text}</p>
          <div className="mt-6 flex flex-wrap gap-5 text-[14px] text-white/70">
            {email && (
              <a href={`mailto:${email}`} className="inline-flex items-center gap-2 hover:text-white">
                <Mail className="h-4 w-4" /> {email}
              </a>
            )}
            <span className="inline-flex items-center gap-2">
              <MapPin className="h-4 w-4" /> {city}
            </span>
          </div>
          {wa && (
            <a href={wa} target="_blank" rel="noopener" onClick={() => track("cta_clicked", { cta: "whatsapp", where: "contact" })} className="mt-6 inline-flex w-fit items-center gap-2 rounded-full bg-[#25D366] px-6 py-3.5 text-[14px] font-medium text-black hover:brightness-110">
              <MessageCircle className="h-4 w-4" /> Chat on WhatsApp
            </a>
          )}
          <div className="mt-8 min-h-[260px] flex-1 overflow-hidden rounded-2xl ring-1 ring-white/10">
            <iframe title={`Map — ${city}`} src={`https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed`} className="h-full min-h-[260px] w-full grayscale invert-[0.9] contrast-[0.9]" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          </div>
        </div>
        <div className="rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10 sm:p-8" data-company-contact>
          <div className="mb-5 flex gap-1 rounded-full bg-white/[0.06] p-1 text-[13px]" role="tablist" aria-label="How should we reach you">
            {(
              [
                ["call", "Call me back"],
                ["visit", "Book a visit"],
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={cn("flex-1 rounded-full py-2 transition", mode === k ? "bg-white text-black" : "text-white/70 hover:text-white")}>
                {label}
              </button>
            ))}
          </div>
          {mode === "visit" && (
            <div className="mb-4 grid grid-cols-2 gap-3 text-[12px] text-white/55">
              <label>
                Day
                <input type="date" min={today} value={day} onChange={(e) => setDay(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-[14px] text-white [color-scheme:dark]" />
              </label>
              <label>
                Time
                <input type="time" min="09:00" max="19:00" value={time} onChange={(e) => setTime(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-[14px] text-white [color-scheme:dark]" />
              </label>
            </div>
          )}
          <LeadForm key={`${formKey}-${mode}`} source={mode === "visit" ? "website-visit" : "website"} noun="home" defaultMessage={message || (mode === "visit" ? "I'd like to book a site visit." : "")} appendMessage={visitLine} onSent={() => track("form_submitted", { mode, prefilled: !!message })} />
        </div>
      </div>
    </section>
  );
}
