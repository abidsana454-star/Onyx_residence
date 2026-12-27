"use client";

import { useState } from "react";
import { FileDown, MessageCircle, PhoneCall } from "lucide-react";
import { brand, project } from "@/config/brand";
import { LeadDialog } from "@/components/leads/LeadForm";
import { track } from "@/lib/analytics";

/**
 * Unit page actions (P5 week 17): Request a call → modal on the leads API (day 98), WhatsApp when a number is set
 * (day 98), and the A4 PDF brochure (day 100).
 */
export function UnitActions({ unitId, unitCode, kind, sold, pdfHref }: { unitId: string; unitCode: string; kind: string; sold: boolean; pdfHref: string }) {
  const [open, setOpen] = useState(false);
  const wa = brand.whatsapp
    ? `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(`Hello, I'm interested in ${kind.toLowerCase()} ${unitCode} at ${project.name}.`)}`
    : null;
  return (
    <div className="grid gap-2" data-unit-actions>
      {!sold && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            track("lead_form_opened", { unit: unitCode, source: "unit-page" });
          }}
          data-request-call
          className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3.5 text-[12px] font-semibold uppercase tracking-[0.22em] text-[#061214] transition-colors hover:bg-accent-300"
        >
          <PhoneCall className="h-4 w-4" /> Request a call
        </button>
      )}
      <div className="grid grid-cols-2 gap-2">
        {wa && !sold && (
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            data-whatsapp-sales
            onClick={() => track("unit_shared", { unit: unitCode, channel: "whatsapp-sales" })}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#25D366]/50 px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#7ee2a8] hover:bg-[#25D366]/10"
          >
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </a>
        )}
        <a
          href={pdfHref}
          download
          data-pdf-download
          onClick={() => track("unit_pdf_downloaded", { unit: unitCode })}
          className={`${wa && !sold ? "" : "col-span-2 "}inline-flex items-center justify-center gap-2 rounded-full border border-white/25 px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-ink-900 hover:border-white/60`}
        >
          <FileDown className="h-4 w-4" /> PDF brochure
        </a>
      </div>
      <LeadDialog open={open} onClose={() => setOpen(false)} unitId={unitId} unitCode={unitCode} source="unit-page" title={`Request a call about ${unitCode}`} />
    </div>
  );
}
