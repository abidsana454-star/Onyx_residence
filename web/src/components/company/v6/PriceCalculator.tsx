"use client";

import { useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/utils/cn";
import { track } from "@/lib/analytics";

export type CalcRates = {
  interior: number;
  exterior: number;
  aerial: number;
  drafting: number;
  model: number;
  filmPerSecond: number;
  pano: number;
  rush: number; // e.g. 0.3 = +30 %
  volume: { from: number; off: number }[]; // e.g. [{from:5, off:0.1}]
};

const fmt = (n: number, cur: "PKR" | "USD") =>
  cur === "USD" ? `$${Math.round(n).toLocaleString("en-US")}` : `Rs ${(Math.round(n / 500) * 500).toLocaleString("en-PK")}`;

/*
 * Instant estimate: views by type, drawings, 3D model, film length, 360° rooms and rush delivery.
 * Rates come from content (admin can change them). "Send this estimate" writes the summary into the contact form.
 */
export function PriceCalculator({ rates, cur, usdRate }: { rates: CalcRates; cur: "PKR" | "USD"; usdRate: number }) {
  const [interior, setInterior] = useState(2);
  const [exterior, setExterior] = useState(1);
  const [aerial, setAerial] = useState(0);
  const [drafting, setDrafting] = useState(0);
  const [model, setModel] = useState(false);
  const [film, setFilm] = useState(0);
  const [pano, setPano] = useState(0);
  const [rush, setRush] = useState(false);

  const r = useMemo(() => {
    const views = interior + exterior + aerial;
    const stills = interior * rates.interior + exterior * rates.exterior + aerial * rates.aerial;
    const off = [...rates.volume].sort((a, b) => b.from - a.from).find((v) => views >= v.from)?.off ?? 0;
    const lines = [
      { label: `${interior} interior view${interior === 1 ? "" : "s"}`, v: interior * rates.interior, on: interior > 0 },
      { label: `${exterior} exterior view${exterior === 1 ? "" : "s"}`, v: exterior * rates.exterior, on: exterior > 0 },
      { label: `${aerial} aerial view${aerial === 1 ? "" : "s"}`, v: aerial * rates.aerial, on: aerial > 0 },
      { label: `Volume discount ${Math.round(off * 100)}%`, v: -stills * off, on: off > 0 },
      { label: `${drafting} floor${drafting === 1 ? "" : "s"} of 2D AutoCAD drawings`, v: drafting * rates.drafting, on: drafting > 0 },
      { label: "3D model of the building", v: rates.model, on: model },
      { label: `${film}-second film`, v: film * rates.filmPerSecond, on: film > 0 },
      { label: `${pano} 360° room${pano === 1 ? "" : "s"}`, v: pano * rates.pano, on: pano > 0 },
    ].filter((l) => l.on);
    const sub = lines.reduce((a, l) => a + l.v, 0);
    const total = sub * (rush ? 1 + rates.rush : 1);
    if (rush) lines.push({ label: `Rush delivery +${Math.round(rates.rush * 100)}%`, v: sub * rates.rush, on: true });
    return { lines, total };
  }, [interior, exterior, aerial, drafting, model, film, pano, rush, rates]);

  const k = cur === "USD" ? 1 / usdRate : 1;
  const send = () => {
    const text = `Estimate from the website (${fmt(r.total * k, cur)}): ${r.lines.map((l) => l.label).join(", ")}.`;
    track("cta_clicked", { cta: "calculator", label: fmt(r.total * k, cur) });
    const ta = document.querySelector<HTMLTextAreaElement>("[data-v6-visit] textarea");
    if (ta) {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      set?.call(ta, text);
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    document.getElementById("visit")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="mt-20 overflow-hidden rounded-[28px] bg-[#0e3035] text-white lg:grid lg:grid-cols-12" data-price-calculator>
      <div className="p-7 sm:p-10 lg:col-span-7">
        <h3 className="text-[clamp(26px,2.6vw,38px)] font-light leading-tight tracking-[-0.02em]">Work out your price</h3>
        <p className="mt-2 max-w-[460px] text-[15px] text-white/65">Pick what you need. The estimate updates as you go.</p>
        <div className="mt-8 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          <Stepper label="Interior views" value={interior} set={setInterior} max={30} price={fmt(rates.interior * k, cur)} id="interior" />
          <Stepper label="Exterior views" value={exterior} set={setExterior} max={30} price={fmt(rates.exterior * k, cur)} id="exterior" />
          <Stepper label="Aerial views" value={aerial} set={setAerial} max={10} price={fmt(rates.aerial * k, cur)} id="aerial" />
          <Stepper label="2D AutoCAD floors" value={drafting} set={setDrafting} max={40} price={fmt(rates.drafting * k, cur)} id="drafting" />
          <Stepper label="360° rooms" value={pano} set={setPano} max={20} price={fmt(rates.pano * k, cur)} id="pano" />
          <div>
            <div className="flex items-baseline justify-between text-[14px]">
              <span>Walk-through film</span>
              <span className="tabular-nums text-white/60">{film ? `${film} s` : "none"}</span>
            </div>
            <input
              type="range"
              min={0}
              max={120}
              step={15}
              value={film}
              onChange={(e) => setFilm(+e.target.value)}
              className="plan-range mt-3 w-full"
              aria-label="Film length in seconds"
              data-calc-film
            />
          </div>
        </div>
        <div className="mt-7 flex flex-wrap gap-3">
          <Toggle on={model} set={setModel} label="Full 3D model" id="model" />
          <Toggle on={rush} set={setRush} label={`Rush, 48 hours (+${Math.round(rates.rush * 100)}%)`} id="rush" />
        </div>
      </div>
      <div className="border-t border-white/10 bg-[#114046] p-7 sm:p-10 lg:col-span-5 lg:border-l lg:border-t-0">
        <p className="text-[14px] text-white/65">Your estimate</p>
        <p className="mt-2 text-[clamp(40px,4.6vw,64px)] font-light leading-none tabular-nums tracking-[-0.02em]" data-calc-total>
          {fmt(r.total * k, cur)}
        </p>
        <ul className="mt-6 space-y-2 border-t border-white/15 pt-5 text-[14px]">
          {r.lines.length === 0 && <li className="text-white/60">Choose at least one item.</li>}
          {r.lines.map((l) => (
            <li key={l.label} className="flex justify-between gap-4">
              <span className="text-white/75">{l.label}</span>
              <span className="tabular-nums">{l.v < 0 ? "−" : ""}{fmt(Math.abs(l.v) * k, cur)}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={send}
          disabled={r.total <= 0}
          className="mt-8 h-[52px] w-full rounded-full bg-white text-[15px] font-medium text-[#114046] transition hover:bg-[#bac3c8] disabled:opacity-40"
          data-calc-send
        >
          Send this estimate
        </button>
        <p className="mt-3 text-center text-[12px] text-white/55">An estimate, not a quote. We confirm the price after we see your drawings.</p>
      </div>
    </div>
  );
}

function Stepper({ label, value, set, max, price, id }: { label: string; value: number; set: (n: number) => void; max: number; price: string; id: string }) {
  return (
    <div className="flex items-center justify-between gap-4" data-calc={id}>
      <div>
        <p className="text-[14px]">{label}</p>
        <p className="text-[12px] text-white/55">{price} each</p>
      </div>
      <div className="flex items-center gap-1 rounded-full bg-white/10 p-1">
        <button type="button" aria-label={`Fewer ${label}`} onClick={() => set(Math.max(0, value - 1))} className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/15">
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-7 text-center text-[15px] tabular-nums" data-calc-value>
          {value}
        </span>
        <button type="button" aria-label={`More ${label}`} onClick={() => set(Math.min(max, value + 1))} className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/15" data-calc-plus>
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function Toggle({ on, set, label, id }: { on: boolean; set: (b: boolean) => void; label: string; id: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => set(!on)}
      className={cn(
        "inline-flex items-center gap-3 rounded-full px-4 py-2.5 text-[14px] ring-1 transition",
        on ? "bg-white text-[#114046] ring-white" : "text-white/85 ring-white/25 hover:ring-white/50"
      )}
      data-calc-toggle={id}
    >
      <span className={cn("relative h-4 w-7 rounded-full transition", on ? "bg-[#114046]" : "bg-white/25")}>
        <span className={cn("absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all", on ? "left-3.5" : "left-0.5")} />
      </span>
      {label}
    </button>
  );
}
