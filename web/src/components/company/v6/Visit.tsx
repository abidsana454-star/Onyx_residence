"use client";

import { Clock, MapPin, Mail, MessageCircle, Navigation, Phone } from "lucide-react";
import { LeadForm } from "@/components/leads/LeadForm";
import { RevealTitle } from "../Reveal";
import { Dim } from "./Dim";
import { useInView } from "@/lib/useInView";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

/**
 * Visit / contact: the studio on a live Google map with a pulsing pin, an info card (address, hours, WhatsApp,
 * e-mail, directions) and the enquiry form on an Onyx-teal card.
 */
export function Visit({
  kicker,
  title,
  address,
  hours,
  mapQuery,
  whatsapp,
  whatsappText,
  email,
  owner,
  phone,
}: {
  kicker: string;
  title: string[];
  address: string;
  hours: string;
  mapQuery: string;
  whatsapp: string;
  whatsappText: string;
  email: string;
  owner?: string;
  phone?: string;
}) {
  const [ref, inView] = useInView<HTMLDivElement>(0.2);
  const q = encodeURIComponent(mapQuery);
  const wa = whatsapp ? `https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(whatsappText)}` : "";
  return (
    <section id="visit" className="scroll-mt-20 bg-[#f9fafb] px-5 py-24 sm:px-10 sm:py-32" data-v6-visit>
      <div className="mx-auto max-w-[1600px]">
        <Dim label={kicker} className="mb-10" />
        <RevealTitle
          lines={title}
          className="mt-4 text-[clamp(36px,5vw,72px)] font-normal leading-[1.02] tracking-[-0.03em] text-[#0e3035]"
        />

        <div ref={ref} className="mt-14 grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div
            className={cn(
              "reveal-up relative min-h-[460px] overflow-hidden rounded-[24px] bg-[#e5e7eb] ring-1 ring-black/[0.06]",
              inView && "is-in"
            )}
            data-visit-map
          >
            <iframe
              title={`Map: ${address}`}
              src={`https://maps.google.com/maps?q=${q}&z=13&output=embed`}
              className="absolute inset-0 h-full w-full grayscale-[35%]"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full">
              <span className="absolute left-1/2 top-full h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#114046]/40 pulse-ring" />
            </div>
            <div className="absolute bottom-4 left-4 right-4 rounded-2xl bg-white/95 p-5 shadow-xl backdrop-blur sm:right-auto sm:w-[340px]">
              <p className="flex items-start gap-3 text-[14px] font-semibold text-[#0e3035]">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#114046]" /> {address}
              </p>
              <p className="mt-2 flex items-center gap-3 text-[13px] text-[#6b7280]">
                <Clock className="h-4 w-4 shrink-0 text-[#114046]" /> {hours}
              </p>
              {phone && (
                <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="mt-2 flex items-center gap-3 text-[13px] text-[#6b7280] hover:text-[#114046]" data-visit-phone>
                  <Phone className="h-4 w-4 shrink-0 text-[#114046]" /> {owner ? `${owner} · ` : ""}{phone}
                </a>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${q}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => track("cta_clicked", { cta: "directions", label: mapQuery })}
                  className="inline-flex items-center gap-2 rounded-full bg-[#114046] px-4 py-2 text-[12px] font-medium text-white hover:bg-[#0e3035]"
                >
                  <Navigation className="h-3.5 w-3.5" /> Directions
                </a>
                {wa && (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => track("cta_clicked", { cta: "whatsapp", label: "visit" })}
                    className="inline-flex items-center gap-2 rounded-full border border-[#114046]/25 px-4 py-2 text-[12px] font-medium text-[#114046] hover:bg-[#bac3c8]/20"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                  </a>
                )}
                {email && (
                  <a
                    href={`mailto:${email}`}
                    className="inline-flex items-center gap-2 rounded-full border border-[#114046]/25 px-4 py-2 text-[12px] font-medium text-[#114046] hover:bg-[#bac3c8]/20"
                  >
                    <Mail className="h-3.5 w-3.5" /> E-mail
                  </a>
                )}
              </div>
            </div>
          </div>

          <div
            className={cn("reveal-up rounded-[24px] bg-[#114046] p-6 text-white sm:p-9", inView && "is-in")}
            style={{ ["--rd" as string]: "150ms" } as React.CSSProperties}
            data-visit-form
          >
            <h3 className="text-[24px] font-semibold tracking-[-0.02em]">Tell us about your project</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-white/70">
              Send drawings later — a short note is enough to start. We reply within one working day.
            </p>
            <LeadForm
              source="website-studio"
              noun="project"
              projectName="Onyx Renders"
              className="mt-6"
              onSent={() => track("form_submitted", { mode: "studio" })}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
