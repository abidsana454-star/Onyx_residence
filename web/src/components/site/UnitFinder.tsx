"use client";

import { useMemo, useState } from "react";
import { MessageCircle, Search, X } from "lucide-react";
import { fontCss, onColor, type SiteProfile } from "@/components/site/ProjectSiteView";
import type { SiteUnit } from "@/lib/site";

const STATUS: Record<SiteUnit["status"], { label: string; color: string }> = {
  available: { label: "Available", color: "#1F9D55" },
  reserved: { label: "Reserved", color: "#D69E2E" },
  sold: { label: "Sold", color: "#C53030" },
};

/** Unit finder (P8 week 29 widget mode, also on the project site): filter by building, rooms, status, price. */
export function UnitFinder({ p, units, compact = false }: { p: SiteProfile; units: SiteUnit[]; compact?: boolean }) {
  const b = p.branding;
  const [section, setSection] = useState("");
  const [rooms, setRooms] = useState(0);
  const [status, setStatus] = useState<"" | SiteUnit["status"]>("available");
  const [maxPrice, setMaxPrice] = useState(0);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<SiteUnit | null>(null);
  const [limit, setLimit] = useState(compact ? 12 : 24);

  const sections = useMemo(() => [...new Set(units.map((u) => u.section))].sort(), [units]);
  const roomList = useMemo(() => [...new Set(units.map((u) => u.rooms))].sort((a, z) => a - z), [units]);
  const prices = useMemo(() => units.map((u) => u.price).filter((x): x is number => x !== null).sort((a, z) => a - z), [units]);
  const steps = useMemo(() => (prices.length ? [0.25, 0.5, 0.75].map((f) => prices[Math.floor(prices.length * f)]) : []), [prices]);
  const money = (n: number | null) => (n === null ? (p.showPrices ? "—" : "Price on request") : `${p.currency} ${n.toLocaleString("en-US")}`);

  const list = useMemo(
    () =>
      units.filter(
        (u) =>
          (!section || u.section === section) &&
          (!rooms || u.rooms === rooms) &&
          (!status || u.status === status) &&
          (!maxPrice || (u.price !== null && u.price <= maxPrice)) &&
          (!q || u.code.toLowerCase().includes(q.trim().toLowerCase()))
      ),
    [units, section, rooms, status, maxPrice, q]
  );
  const chip = (on: boolean) => (on ? { background: b.primaryColor, color: onColor(b.primaryColor), borderColor: b.primaryColor } : {});
  const wa = (u: SiteUnit) => (p.whatsapp ? p.whatsapp.replace(/(text=)([^&]*)/, (_m, a, t) => `${a}${encodeURIComponent(decodeURIComponent(t).replace(/unit\s+\S*/i, `unit ${u.code}`))}`) : null);

  return (
    <section className={compact ? "px-4 py-5" : "mx-auto max-w-6xl px-6 pb-16 sm:px-10"} dir="ltr" data-unit-finder>
      {!compact && <h2 className="mb-5 text-[28px]" style={{ fontFamily: fontCss(p, b.headingFont), color: b.primaryColor }}>Find your home</h2>}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a9597]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Unit code" className="h-10 w-36 rounded-full border border-[#d9dfe0] pl-9 pr-3 text-[14px] outline-none focus:border-[#8a9597]" data-finder-search />
        </label>
        {sections.length > 1 && (
          <select value={section} onChange={(e) => setSection(e.target.value)} className="h-10 rounded-full border border-[#d9dfe0] bg-white px-4 text-[14px]" data-finder-section>
            <option value="">All buildings</option>
            {sections.map((s) => <option key={s} value={s}>Building {s}</option>)}
          </select>
        )}
        <div className="flex gap-1" role="group" aria-label="Rooms">
          {[0, ...roomList].map((r) => (
            <button key={r} type="button" onClick={() => setRooms(r)} className="h-10 rounded-full border border-[#d9dfe0] px-4 text-[13px] font-semibold" style={chip(rooms === r)} data-finder-rooms={r}>
              {r ? `${r} rooms` : "Any"}
            </button>
          ))}
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="h-10 rounded-full border border-[#d9dfe0] bg-white px-4 text-[14px]" data-finder-status>
          <option value="">Any status</option>
          <option value="available">Available</option>
          <option value="reserved">Reserved</option>
          <option value="sold">Sold</option>
        </select>
        {p.showPrices && steps.length > 0 && (
          <select value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className="h-10 rounded-full border border-[#d9dfe0] bg-white px-4 text-[14px]" data-finder-price>
            <option value={0}>Any price</option>
            {steps.map((s) => <option key={s} value={s}>Up to {p.currency} {s.toLocaleString("en-US")}</option>)}
          </select>
        )}
      </div>
      <p className="mt-4 text-[13px] text-[#6b7779]" data-finder-count>{list.length} home{list.length === 1 ? "" : "s"}</p>
      <ul className={`mt-3 grid gap-3 ${compact ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
        {list.slice(0, limit).map((u) => (
          <li key={u.code}>
            <button type="button" onClick={() => setOpen(u)} className="w-full rounded-2xl border border-[#e3e7e8] p-4 text-left transition-shadow hover:shadow-md" data-finder-unit={u.code}>
              <span className="flex items-center justify-between gap-2">
                <span className="text-[16px] font-semibold">{u.code}</span>
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: STATUS[u.status].color }}><span className="h-2 w-2 rounded-full" style={{ background: STATUS[u.status].color }} />{STATUS[u.status].label}</span>
              </span>
              <span className="mt-1 block text-[13px] text-[#6b7779]">{u.rooms} rooms · {u.area} m² · floor {u.floor}</span>
              <span className="mt-2 block text-[14px] font-semibold" style={{ color: b.primaryColor }}>{u.status === "sold" ? "Sold" : money(u.price)}</span>
            </button>
          </li>
        ))}
      </ul>
      {list.length > limit && (
        <button type="button" onClick={() => setLimit((l) => l + 24)} className="mx-auto mt-5 block rounded-full border border-[#d9dfe0] px-6 py-2.5 text-[13px] font-semibold" data-finder-more>
          Show more ({list.length - limit})
        </button>
      )}
      {open && <UnitSheet p={p} u={open} onClose={() => setOpen(null)} wa={wa(open)} money={money} />}
    </section>
  );
}

export function UnitSheet({ p, u, onClose, wa, money }: { p: SiteProfile; u: SiteUnit; onClose: () => void; wa: string | null; money: (n: number | null) => string }) {
  const b = p.branding;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-3 sm:items-center" onClick={onClose} data-unit-sheet={u.code}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Unit ${u.code}`}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.18em]" style={{ color: STATUS[u.status].color }}>{STATUS[u.status].label}</p>
            <p className="mt-1 text-[26px] font-semibold" style={{ fontFamily: fontCss(p, b.headingFont) }}>{u.code}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full hover:bg-[#f1f4f4]"><X className="h-4 w-4" /></button>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-[14px]">
          {[["Building", u.section], ["Floor", String(u.floor)], ["Rooms", String(u.rooms)], ["Area", `${u.area} m²`], ...(u.terrace ? [["Terrace", `${u.terrace} m²`]] : []), ...(u.orientation ? [["Faces", u.orientation]] : []), ...(u.type ? [["Type", u.type]] : [])].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-[#f6f8f8] px-3 py-2"><dt className="text-[11px] uppercase tracking-[0.1em] text-[#8a9597]">{k}</dt><dd className="font-semibold">{v}</dd></div>
          ))}
        </dl>
        <p className="mt-4 text-[20px] font-semibold" style={{ color: b.primaryColor }}>{u.status === "sold" ? "Sold" : money(u.price)}</p>
        {wa && u.status !== "sold" && (
          <a href={wa} target="_blank" rel="noreferrer" className="mt-4 flex items-center justify-center gap-2 rounded-full px-5 py-3 text-[14px] font-semibold" style={{ background: b.accentColor, color: onColor(b.accentColor) }}>
            <MessageCircle className="h-4 w-4" /> Ask about {u.code}
          </a>
        )}
      </div>
    </div>
  );
}
