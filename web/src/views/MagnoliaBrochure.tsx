"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { fetchOverrides } from "@/lib/overridesApi";
import { MAGNOLIA_ID } from "@/data/magnolia";

type Geo = { w: number; h: number };
type U = { number: number; building: string; type: "A" | "B"; end: boolean; poly: [number, number][]; label: [number, number]; status: string; price: number | null; typeConfirmed: boolean };
type T = { name: string; tagline: string; bedrooms: number; bathrooms: number; livingSqft: number; frontPorchSqft: number; rearPorchSqft: number; garageSqft: number; totalSqft: number; plan: string; rooms: string[] };
type P = { name: string; location: string; sitePlan: { src: string; small: string; w: number; h: number }; types: Record<"A" | "B", T>; units: U[] };

const fmt = (n: number) => n.toLocaleString("en-US");
const STATUS: Record<string, string> = { available: "Available", reserved: "Reserved", sold: "Sold", "on-request": "Availability on request" };

/**
 * One-page A4 brochure for a Magnolia Trace home — open it and "Save as PDF" (or print).
 * /magnolia-trace/brochure/27
 */
export default function MagnoliaBrochure({ home }: { home: number }) {
  const [p, setP] = useState<P | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    Promise.all([fetch("/projects/magnolia/project.json").then((r) => r.json()), fetchOverrides(MAGNOLIA_ID)])
      .then(([d, ov]: [P, Awaited<ReturnType<typeof fetchOverrides>>]) => {
        d.units = d.units.map((u) => {
          const o = ov[`${String.fromCharCode(64 + Number(u.building.slice(1)))}.1.${String(u.number).padStart(2, "0")}`];
          return o ? { ...u, status: o.status ?? u.status, price: o.price !== undefined ? o.price : u.price } : u;
        });
        if (!d.units.some((u) => u.number === home)) setMissing(true);
        setP(d);
      })
      .catch(() => setMissing(true));
  }, [home]);

  useEffect(() => {
    if (p) document.title = `Magnolia Trace — Home ${home} brochure`;
  }, [p, home]);

  if (missing) return <p className="p-10 text-center text-[#374151]">Home {home} not found.</p>;
  if (!p) return <p className="p-10 text-center text-[#6b7280]">Preparing brochure…</p>;
  const u = p.units.find((x) => x.number === home)!;
  const t = p.types[u.type];
  const g: Geo = p.sitePlan;
  // crop the site plan around the home's terrace
  const cx = u.label[0], cy = u.label[1];
  const vw = g.w * 0.42, vh = vw * 0.55;
  const vx = Math.min(Math.max(cx - vw / 2, 0), g.w - vw), vy = Math.min(Math.max(cy - vh / 2, 0), g.h - vh);

  return (
    <div className="min-h-dvh bg-[#e5e7eb] py-8 font-sans text-[#374151] print:bg-white print:py-0" data-brochure={home}>
      <style>{`@page { size: A4; margin: 0 } @media print { .no-print { display: none !important } }`}</style>
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-2">
        <p className="text-[13px] text-[#6b7280]">A4 brochure · use <b>Save as PDF</b> in the print window</p>
        <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg bg-[#114046] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#0e3035]" data-print>
          <Printer className="h-4 w-4" /> Save as PDF / Print
        </button>
      </div>

      <article className="mx-auto flex h-[297mm] w-[210mm] flex-col overflow-hidden bg-white shadow-xl print:shadow-none">
        {/* header */}
        <header className="flex items-end justify-between bg-[#114046] px-[14mm] pb-[7mm] pt-[9mm] text-white">
          <div>
            <p className="text-[9pt] font-semibold uppercase tracking-[0.22em] text-[#a9d3d8]">Magnolia Trace · Alexandria, Louisiana</p>
            <h1 className="mt-2 font-serif text-[34pt] leading-none">Home {u.number}</h1>
            <p className="mt-2 text-[11pt] text-white/80">
              {t.name} · {t.bedrooms} bedrooms · {t.bathrooms} bathrooms · {fmt(t.livingSqft)} sq ft living
            </p>
          </div>
          <div className="text-right">
            <p className="text-[18pt] font-medium tracking-[0.3em]">ONYX</p>
            <p className="text-[6.5pt] tracking-[0.62em] text-white/80">RENDERS</p>
          </div>
        </header>

        <div className="grid flex-1 grid-cols-[1.15fr_1fr] gap-[8mm] px-[14mm] py-[8mm]">
          {/* plan */}
          <div className="flex flex-col">
            <p className="text-[8pt] font-semibold uppercase tracking-[0.2em] text-[#114046]">Floor plan</p>
            <div className="mt-2 flex flex-1 items-center justify-center rounded-[3mm] border border-black/10 p-[4mm]">
              {/* eslint-disable-next-line @next/next/no-img-element -- plan drawing */}
              <img src={t.plan} alt={`${t.name} floor plan`} className="max-h-[150mm] w-auto object-contain" />
            </div>
          </div>

          {/* facts */}
          <div className="flex flex-col gap-[6mm]">
            <div className="rounded-[3mm] bg-[#bac3c833] p-[5mm]">
              <p className="text-[8pt] font-semibold uppercase tracking-[0.2em] text-[#114046]">{STATUS[u.status] ?? u.status}</p>
              <p className="mt-1 font-serif text-[24pt] leading-tight text-[#10181a]">{u.price ? `$${fmt(u.price)}` : "Price on request"}</p>
              <p className="mt-1 text-[9pt] text-[#6b7280]">Terrace {Number(u.building.slice(1))} · {u.end ? "end home" : "middle home"}</p>
            </div>
            <table className="w-full text-[10pt]">
              <tbody>
                {(
                  [
                    ["Living area", t.livingSqft],
                    ["Front porch", t.frontPorchSqft],
                    ["Rear porch", t.rearPorchSqft],
                    ["Garage (1 car)", t.garageSqft],
                  ] as const
                ).map(([k, v]) => (
                  <tr key={k} className="border-b border-black/10">
                    <td className="py-[1.6mm] text-[#6b7280]">{k}</td>
                    <td className="py-[1.6mm] text-right tabular-nums">{fmt(v)} sq ft</td>
                  </tr>
                ))}
                <tr>
                  <td className="py-[1.6mm] font-semibold text-[#10181a]">Total under roof</td>
                  <td className="py-[1.6mm] text-right font-semibold tabular-nums text-[#10181a]">{fmt(t.totalSqft)} sq ft</td>
                </tr>
              </tbody>
            </table>
            <div>
              <p className="text-[8pt] font-semibold uppercase tracking-[0.2em] text-[#114046]">Rooms</p>
              <p className="mt-1 text-[9pt] leading-relaxed text-[#374151]">{t.rooms.join(" · ")}</p>
            </div>
            <div>
              <p className="text-[8pt] font-semibold uppercase tracking-[0.2em] text-[#114046]">Where it is</p>
              <div className="relative mt-2 overflow-hidden rounded-[3mm] border border-black/10">
                <svg viewBox={`${vx} ${vy} ${vw} ${vh}`} className="block w-full">
                  <image href={p.sitePlan.src} x={0} y={0} width={g.w} height={g.h} />
                  {p.units.map((x) => (
                    <polygon key={x.number} points={x.poly.join(" ")} fill={x.number === u.number ? "#114046" : "#7d7d7d"} fillOpacity={x.number === u.number ? 0.9 : 0.12} />
                  ))}
                  <text x={u.label[0]} y={u.label[1]} textAnchor="middle" dominantBaseline="central" fontSize={22} fontWeight={700} fill="#fff">
                    {u.number}
                  </text>
                </svg>
              </div>
            </div>
          </div>
        </div>

        <footer className="flex items-center justify-between border-t border-black/10 px-[14mm] py-[5mm] text-[8pt] text-[#6b7280]">
          <span>{p.location}</span>
          <span>Plans and sizes are indicative · {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
        </footer>
      </article>
    </div>
  );
}
