"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Reveal, RevealTitle } from "../Reveal";
import { Dim } from "./Dim";
import { PriceCalculator, type CalcRates } from "./PriceCalculator";
import { useInView } from "@/lib/useInView";
import { useCountUp } from "@/lib/useCountUp";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

type Plan = { name: string; price: number | null; unit: string; text: string; features: string[]; cta: string; featured?: boolean };

const fmt = (n: number, cur: "PKR" | "USD") =>
  cur === "USD" ? `$${Math.round(n).toLocaleString("en-US")}` : `${Math.round(n).toLocaleString("en-PK")}`;

/**
 * Pricing: three packages; the middle one is Onyx teal. PKR / USD switch; prices count up when the cards come into
 * view. Any button scrolls to the contact form with the package written in. Prices: content/company.json → v6.pricing.
 */
export function Pricing({
  kicker,
  title,
  note,
  usdRate,
  plans,
  calculator,
}: {
  kicker: string;
  title: string[];
  note: string;
  usdRate: number;
  plans: Plan[];
  calculator?: CalcRates;
}) {
  const [cur, setCur] = useState<"PKR" | "USD">("PKR");
  const [ref, inView] = useInView<HTMLDivElement>(0.2);
  const pick = (p: Plan) => {
    track("cta_clicked", { cta: "pricing", label: p.name });
    const ta = document.querySelector<HTMLTextAreaElement>("[data-v6-visit] textarea");
    if (ta) {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      set?.call(ta, `I'm interested in the ${p.name} package.`);
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    document.getElementById("visit")?.scrollIntoView({ behavior: "smooth" });
  };
  return (
    <section id="pricing" className="scroll-mt-20 bg-white px-5 py-24 sm:px-10 sm:py-32" data-v6-pricing>
      <div className="mx-auto max-w-[1400px]">
        <Dim label={kicker} className="mb-10" />
        <div className="flex flex-wrap items-end justify-between gap-8">
          <div>
            <RevealTitle
              lines={title}
              className="mt-4 text-[clamp(36px,5vw,72px)] font-normal leading-[1.02] tracking-[-0.03em] text-[#0e3035]"
            />
          </div>
          <Reveal delay={150}>
            <div className="inline-flex rounded-full bg-[#f3f4f6] p-1" role="radiogroup" aria-label="Currency">
              {(["PKR", "USD"] as const).map((c) => (
                <button
                  key={c}
                  role="radio"
                  aria-checked={cur === c}
                  onClick={() => setCur(c)}
                  className={cn(
                    "rounded-full px-5 py-2 text-[13px] font-medium transition",
                    cur === c ? "bg-[#114046] text-white" : "text-[#6b7280] hover:text-[#114046]"
                  )}
                  data-currency={c}
                >
                  {c}
                </button>
              ))}
            </div>
          </Reveal>
        </div>

        <div ref={ref} className={cn("reveal-stagger mt-14 grid gap-5 lg:grid-cols-3 lg:items-stretch", inView && "is-in")}>
          {plans.map((p) => (
            <PlanCard key={p.name} p={p} cur={cur} rate={usdRate} on={inView} onPick={() => pick(p)} />
          ))}
        </div>
        <p className="mt-8 text-center text-[12px] text-[#7d7d7d]">{note}</p>
        {calculator && <PriceCalculator rates={calculator} cur={cur} usdRate={usdRate} />}
      </div>
    </section>
  );
}

function PlanCard({ p, cur, rate, on, onPick }: { p: Plan; cur: "PKR" | "USD"; rate: number; on: boolean; onPick: () => void }) {
  const value = p.price === null ? 0 : cur === "USD" ? p.price / rate : p.price;
  const shown = useCountUp(on && p.price !== null ? fmt(value, cur) : "0", 1100);
  const f = !!p.featured;
  return (
    <article
      className={cn(
        "relative flex flex-col rounded-[24px] p-8 transition-all duration-500 sm:p-9",
        f
          ? "bg-[#114046] text-white shadow-[0_40px_80px_-30px_rgba(17,64,70,0.6)] lg:-my-4 lg:py-12"
          : "border border-black/[0.08] bg-white hover:-translate-y-1 hover:shadow-[0_30px_60px_-35px_rgba(14,48,53,0.35)]"
      )}
      data-plan={p.name}
    >
      {f && <span className="absolute right-6 top-6 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold">Most chosen</span>}
      <h3 className={cn("text-[15px] font-semibold", f ? "text-white/80" : "text-[#114046]")}>{p.name}</h3>
      <p className="mt-5 flex items-baseline gap-2">
        {p.price === null ? (
          <span className={cn("text-[44px] font-semibold leading-none tracking-[-0.03em]", f ? "text-white" : "text-[#0e3035]")}>
            Custom
          </span>
        ) : (
          <>
            {cur === "PKR" && <span className={cn("text-[14px] font-medium", f ? "text-white/60" : "text-[#7d7d7d]")}>PKR</span>}
            <span
              className={cn("text-[44px] font-semibold leading-none tracking-[-0.03em] tabular-nums", f ? "text-white" : "text-[#0e3035]")}
              data-plan-price
            >
              {shown}
            </span>
          </>
        )}
      </p>
      <p className={cn("mt-1 text-[13px]", f ? "text-white/60" : "text-[#7d7d7d]")}>{p.unit}</p>
      <p className={cn("mt-5 text-[15px] leading-relaxed", f ? "text-white/80" : "text-[#6b7280]")}>{p.text}</p>
      <ul className={cn("mt-7 flex-1 space-y-3 border-t pt-6", f ? "border-white/15" : "border-black/[0.06]")}>
        {p.features.map((x) => (
          <li key={x} className={cn("flex items-start gap-3 text-[14px]", f ? "text-white/90" : "text-[#374151]")}>
            <span className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full", f ? "bg-white/15" : "bg-[#bac3c8]/30")}>
              <Check className={cn("h-3 w-3", f ? "text-white" : "text-[#114046]")} strokeWidth={2.6} />
            </span>
            {x}
          </li>
        ))}
      </ul>
      <button
        onClick={onPick}
        className={cn(
          "group mt-9 inline-flex items-center justify-center gap-3 rounded-full px-6 py-4 text-[14px] font-medium transition",
          f ? "bg-white text-[#114046] hover:bg-[#bac3c8]" : "bg-[#114046] text-white hover:bg-[#0e3035]"
        )}
        data-plan-cta
      >
        {p.cta}
      </button>
    </article>
  );
}
