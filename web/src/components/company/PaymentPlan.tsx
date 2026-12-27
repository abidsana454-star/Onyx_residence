"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Reveal, RevealTitle } from "./Reveal";
import { useInView } from "@/lib/useInView";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

export type PlanHome = { name: string; size: string; price: number };

/** Number that glides to its new value (and counts up the first time it is seen). */
function useGlide(target: number, on: boolean, ms = 700) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (!on) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setV(target);
      from.current = target;
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const x = a + (target - a) * e;
      setV(x);
      from.current = x;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, on, ms]);
  return v;
}

const pkr = (n: number) => {
  if (n >= 1e7) return `${(n / 1e7).toFixed(n >= 1e8 ? 1 : 2)} Cr`;
  if (n >= 1e5) return `${(n / 1e5).toFixed(1)} Lac`;
  return Math.round(n).toLocaleString("en-PK");
};

/**
 * Payment plan calculator: pick a home type, the down payment and the years; shows the down payment, the monthly
 * instalment and the payment on possession, with a bar that splits the price. Numbers glide when they change.
 * Prices in content/company.json → plan (illustrative — the sales team sends the final plan).
 */
export function PaymentPlan({ kicker, title, text, note, currency, homes, possessionPct }: { kicker: string; title: string[]; text: string; note: string; currency: string; homes: PlanHome[]; possessionPct: number }) {
  const [homeIdx, setHomeIdx] = useState(Math.min(1, homes.length - 1));
  const [downPct, setDownPct] = useState(20);
  const [years, setYears] = useState(3);
  const [ref, inView] = useInView<HTMLDivElement>(0.25);
  const home = homes[homeIdx];
  const price = home?.price ?? 0;
  const down = (price * downPct) / 100;
  const possession = (price * possessionPct) / 100;
  const monthly = Math.max(0, price - down - possession) / (years * 12);
  const vPrice = useGlide(price, inView);
  const vDown = useGlide(down, inView);
  const vMonthly = useGlide(monthly, inView);
  const vPoss = useGlide(possession, inView);
  const instPct = 100 - downPct - possessionPct;
  const send = () => {
    track("cta_clicked", { cta: "payment_plan", label: home?.name ?? "" });
    window.dispatchEvent(
      new CustomEvent("onyx:contact", {
        detail: { mode: "call", message: `Please send me the payment plan for a ${home?.name} (${downPct}% down, ${years} years — about ${currency} ${pkr(monthly)} a month).` },
      }),
    );
    document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" });
  };
  if (!home) return null;
  return (
    <section id="plans" className="scroll-mt-20 border-t border-white/10 bg-[#0b0c0e] px-5 py-24 text-white sm:px-10 sm:py-32" data-payment-plan>
      <div className="mx-auto grid max-w-[1600px] gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-20">
        <div>
          <Reveal>
            <p className="text-[12px] font-medium tracking-[0.04em] text-white/55">{kicker}</p>
          </Reveal>
          <RevealTitle lines={title} className="mt-3 text-[clamp(34px,5vw,72px)] font-semibold leading-[1] tracking-[-0.03em]" />
          <Reveal delay={150}>
            <p className="mt-6 max-w-[460px] text-[16px] leading-relaxed text-white/65">{text}</p>
          </Reveal>

          <Reveal variant="stagger" className="mt-10 space-y-8">
            <div>
              <p className="text-[12px] text-white/50">Home</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Home type">
                {homes.map((h, k) => (
                  <button
                    key={h.name}
                    role="radio"
                    aria-checked={k === homeIdx}
                    onClick={() => {
                      setHomeIdx(k);
                      track("filter_used", { filter: "plan_home", value: h.name });
                    }}
                    className={cn("rounded-2xl border px-4 py-3 text-left transition", k === homeIdx ? "border-white bg-white text-black" : "border-white/15 text-white/80 hover:border-white/40")}
                    data-plan-home={k}
                  >
                    <span className="block text-[14px] font-medium">{h.name}</span>
                    <span className={cn("block text-[11px]", k === homeIdx ? "text-black/55" : "text-white/45")}>{h.size}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="flex items-baseline justify-between text-[12px] text-white/50">
                <label htmlFor="plan-down">Down payment</label>
                <span className="text-[15px] font-medium text-white tabular-nums">{downPct}%</span>
              </div>
              <input id="plan-down" type="range" min={10} max={50} step={5} value={downPct} onChange={(e) => setDownPct(Number(e.target.value))} className="plan-range mt-3 w-full" style={{ "--p": `${((downPct - 10) / 40) * 100}%` } as React.CSSProperties} data-plan-down />
              <div className="mt-1 flex justify-between text-[11px] text-white/35">
                <span>10%</span>
                <span>50%</span>
              </div>
            </div>
            <div>
              <p className="text-[12px] text-white/50">Instalments over</p>
              <div className="mt-3 inline-flex rounded-full border border-white/15 p-1" role="radiogroup" aria-label="Years">
                {[1, 2, 3, 4, 5].map((y) => (
                  <button key={y} role="radio" aria-checked={y === years} onClick={() => setYears(y)} className={cn("rounded-full px-4 py-2 text-[13px] font-medium transition", y === years ? "bg-white text-black" : "text-white/70 hover:text-white")} data-plan-years={y}>
                    {y} {y === 1 ? "year" : "years"}
                  </button>
                ))}
              </div>
            </div>
          </Reveal>
        </div>

        <div ref={ref} className={cn("reveal-up self-start rounded-[26px] border border-white/10 bg-white/[0.04] p-6 sm:p-10", inView && "is-in")}>
          <p className="text-[12px] text-white/50">{home.name} · starting price</p>
          <p className="mt-2 text-[clamp(40px,5vw,64px)] font-semibold leading-none tracking-[-0.03em] tabular-nums" data-plan-price>
            <span className="mr-2 align-top text-[0.4em] font-medium text-white/50">{currency}</span>
            {pkr(vPrice)}
          </p>

          <div className="mt-10 flex h-3 overflow-hidden rounded-full bg-white/10" aria-hidden>
            <div className="h-full bg-white transition-[width] duration-700 ease-out" style={{ width: inView ? `${downPct}%` : 0 }} />
            <div className="h-full bg-white/45 transition-[width] delay-150 duration-700 ease-out" style={{ width: inView ? `${instPct}%` : 0 }} />
            <div className="h-full bg-white/20 transition-[width] delay-300 duration-700 ease-out" style={{ width: inView ? `${possessionPct}%` : 0 }} />
          </div>

          <dl className="mt-8 grid gap-px overflow-hidden rounded-2xl bg-white/10 sm:grid-cols-3">
            {[
              { k: "Down payment", v: vDown, s: `${downPct}% now`, dot: "bg-white" },
              { k: "Monthly", v: vMonthly, s: `${years * 12} instalments`, dot: "bg-white/45", hero: true },
              { k: "On possession", v: vPoss, s: `${possessionPct}% at handover`, dot: "bg-white/20" },
            ].map((r) => (
              <div key={r.k} className="bg-[#0f1012] p-5">
                <dt className="flex items-center gap-2 text-[12px] text-white/50">
                  <span className={cn("h-2 w-2 rounded-full", r.dot)} /> {r.k}
                </dt>
                <dd className={cn("mt-2 font-semibold tracking-[-0.02em] tabular-nums", r.hero ? "text-[28px]" : "text-[22px]")} data-plan-out={r.k}>
                  {pkr(r.v)}
                </dd>
                <dd className="mt-1 text-[11px] text-white/40">{r.s}</dd>
              </div>
            ))}
          </dl>

          <button onClick={send} className="group mt-8 inline-flex w-full items-center justify-center gap-3 rounded-full bg-white px-7 py-4 text-[14px] font-medium text-black transition hover:bg-white/85 sm:w-auto" data-plan-send>
            Send me this plan <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </button>
          <p className="mt-5 text-[12px] leading-relaxed text-white/40">{note}</p>
        </div>
      </div>
    </section>
  );
}
