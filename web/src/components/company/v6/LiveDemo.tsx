"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Heart } from "lucide-react";
import { RevealTitle } from "../Reveal";
import { Dim } from "./Dim";
import { useInView } from "@/lib/useInView";
import { cn } from "@/utils/cn";

type Status = "available" | "reserved" | "sold";
type Unit = { code: string; floor: number; rooms: number; area: number; facing: string; price: number; status: Status };

const FLOORS = 14;
const PER = 6;
const STATUS: Record<Status, { label: string; dot: string; cell: string }> = {
  available: { label: "Available", dot: "bg-[#1f8a70]", cell: "bg-[#1f8a70]" },
  reserved: { label: "Reserved", dot: "bg-[#d39b2a]", cell: "bg-[#d39b2a]" },
  sold: { label: "Sold", dot: "bg-[#b9534b]", cell: "bg-[#b9534b]/80" },
};

/** Sample building, the same every visit. */
function makeUnits(): Unit[] {
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const facing = ["North", "North-east", "East", "South", "South-west", "West"];
  const out: Unit[] = [];
  for (let f = FLOORS; f >= 1; f--)
    for (let u = 1; u <= PER; u++) {
      const rooms = u === 1 || u === PER ? 3 : u === 3 ? 1 : 2;
      const area = rooms === 1 ? 640 + Math.round(r() * 80) : rooms === 2 ? 1040 + Math.round(r() * 160) : 1520 + Math.round(r() * 220);
      const price = Math.round((area * (11200 + f * 240)) / 100000) * 100000;
      const x = r();
      const status: Status = x < 0.5 + f * 0.012 ? "available" : x < 0.72 ? "reserved" : "sold";
      out.push({ code: `T.${f}${String(u).padStart(2, "0")}`, floor: f, rooms, area, facing: facing[u - 1], price, status });
    }
  return out;
}
const pkr = (n: number) => (n >= 1e7 ? `PKR ${(n / 1e7).toFixed(2)} Cr` : `PKR ${(n / 1e5).toFixed(1)} Lakh`);

/**
 * Try it: a working sample of the platform's explorer, no login needed. A tower of 84 homes coloured by status;
 * filter by rooms or "available only", hover or tap a home to see its card. Every few seconds a home gets reserved,
 * the way the sales team's changes show up live for buyers.
 */
export function LiveDemo({ kicker, title, text }: { kicker: string; title: string[]; text: string }) {
  const [units, setUnits] = useState<Unit[]>(makeUnits);
  const [rooms, setRooms] = useState<0 | 1 | 2 | 3>(0);
  const [onlyFree, setOnlyFree] = useState(false);
  const [sel, setSel] = useState<string>("T.1102");
  const [saved, setSaved] = useState<string[]>([]);
  const [news, setNews] = useState<string | null>(null);
  const [ref, inView] = useInView<HTMLDivElement>(0.25);

  // live: a home is reserved every ~6 s while the section is on screen
  useEffect(() => {
    if (!inView) return;
    const t = setInterval(() => {
      setUnits((list) => {
        const free = list.filter((u) => u.status === "available");
        if (free.length < 12) return makeUnits();
        const pick = free[Math.floor(Math.random() * free.length)];
        setNews(pick.code);
        return list.map((u) => (u.code === pick.code ? { ...u, status: "reserved" } : u));
      });
    }, 6000);
    return () => clearInterval(t);
  }, [inView]);
  useEffect(() => {
    if (!news) return;
    const t = setTimeout(() => setNews(null), 3200);
    return () => clearTimeout(t);
  }, [news]);

  const match = (u: Unit) => (rooms === 0 || (rooms === 3 ? u.rooms >= 3 : u.rooms === rooms)) && (!onlyFree || u.status === "available");
  const counts = useMemo(() => {
    const m = units.filter(match);
    return {
      all: m.length,
      available: m.filter((u) => u.status === "available").length,
      reserved: m.filter((u) => u.status === "reserved").length,
      sold: m.filter((u) => u.status === "sold").length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units, rooms, onlyFree]);
  const u = units.find((x) => x.code === sel) ?? units[0];

  return (
    <section id="demo" className="scroll-mt-20 bg-white px-5 py-24 sm:px-10 sm:py-32" data-live-demo>
      <div ref={ref} className="mx-auto max-w-[1600px]">
        <Dim label={kicker} />
        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          <RevealTitle
            lines={title}
            className="text-[clamp(38px,4.6vw,76px)] font-normal leading-[1.02] tracking-[-0.03em] text-[#0e3035] lg:col-span-7"
          />
          <p className="max-w-[34em] self-end text-[17px] leading-[1.6] text-[#4b5563] lg:col-span-5">{text}</p>
        </div>

        <div className="mt-14 overflow-hidden rounded-[24px] bg-[#0e3035] text-white">
          {/* toolbar */}
          <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-5 py-4 sm:px-7">
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Rooms">
              {(["All homes", "1 room", "2 rooms", "3+ rooms"] as const).map((l, k) => (
                <button
                  key={l}
                  role="radio"
                  aria-checked={rooms === k}
                  onClick={() => setRooms(k as 0 | 1 | 2 | 3)}
                  className={cn(
                    "rounded-full px-4 py-2 text-[14px] transition",
                    rooms === k ? "bg-white text-[#0e3035]" : "text-white/70 hover:bg-white/10 hover:text-white"
                  )}
                  data-demo-rooms={k}
                >
                  {l}
                </button>
              ))}
            </div>
            <label className="ml-1 flex cursor-pointer items-center gap-2 text-[14px] text-white/80">
              <input
                type="checkbox"
                checked={onlyFree}
                onChange={(e) => setOnlyFree(e.target.checked)}
                className="h-4 w-4 accent-[#1f8a70]"
                data-demo-free
              />
              Available only
            </label>
            <div className="ml-auto flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-white/75" aria-live="polite">
              <span data-demo-count>{counts.all} homes</span>
              {(["available", "reserved", "sold"] as Status[]).map((st) => (
                <span key={st} className="flex items-center gap-2">
                  <i className={cn("h-2.5 w-2.5 rounded-full", STATUS[st].dot)} /> {counts[st]} {STATUS[st].label.toLowerCase()}
                </span>
              ))}
            </div>
          </div>

          <div className="grid gap-0 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            {/* the tower */}
            <div className="relative flex justify-center px-5 py-10 sm:px-10">
              <div className="w-full max-w-[520px]">
                <div className="mx-auto h-6 w-[70%] rounded-t-[14px] border border-b-0 border-white/20" aria-hidden />
                <div
                  className="grid gap-[5px] rounded-b-[6px] border border-white/20 p-[6px]"
                  style={{ gridTemplateColumns: `36px repeat(${PER}, minmax(0,1fr))` }}
                  role="grid"
                  aria-label="Homes by floor"
                >
                  {Array.from({ length: FLOORS }, (_, fi) => {
                    const f = FLOORS - fi;
                    return [
                      <span key={`f${f}`} className="grid place-items-center text-[11px] tabular-nums text-white/45">
                        {f}
                      </span>,
                      ...units
                        .filter((x) => x.floor === f)
                        .map((x) => {
                          const ok = match(x);
                          const isSel = x.code === sel;
                          return (
                            <button
                              key={x.code}
                              onMouseEnter={() => setSel(x.code)}
                              onFocus={() => setSel(x.code)}
                              onClick={() => setSel(x.code)}
                              aria-label={`${x.code}, ${x.rooms} rooms, ${STATUS[x.status].label}`}
                              className={cn(
                                "h-[22px] rounded-[3px] transition-all duration-300 sm:h-[26px]",
                                STATUS[x.status].cell,
                                ok ? "opacity-100" : "opacity-15",
                                isSel && "ring-2 ring-white ring-offset-2 ring-offset-[#0e3035]",
                                news === x.code && "animate-pulse"
                              )}
                              data-demo-unit={x.code}
                              data-status={x.status}
                            />
                          );
                        }),
                    ];
                  })}
                </div>
                <div className="mx-auto h-3 w-[110%] -translate-x-[4.5%] rounded-b-md bg-white/10" aria-hidden />
              </div>
              {news && (
                <p
                  className="v6-caption-in absolute left-5 top-5 rounded-full bg-white px-4 py-2 text-[13px] text-[#0e3035] shadow-lg sm:left-8"
                  role="status"
                  data-demo-news
                >
                  <i className="mr-2 inline-block h-2 w-2 rounded-full bg-[#d39b2a] align-middle" />
                  {news} was just reserved
                </p>
              )}
            </div>

            {/* the home's card */}
            <div className="border-t border-white/10 p-6 sm:p-9 lg:border-l lg:border-t-0" data-demo-card>
              <p className="flex items-center gap-2 text-[14px] text-white/70">
                <i className={cn("h-2.5 w-2.5 rounded-full", STATUS[u.status].dot)} /> {STATUS[u.status].label}
              </p>
              <div className="mt-3 flex items-start justify-between gap-4">
                <p key={u.code} className="v6-caption-in text-[44px] font-light leading-none tracking-[-0.03em]">
                  {u.code}
                </p>
                <button
                  onClick={() => setSaved((s) => (s.includes(u.code) ? s.filter((x) => x !== u.code) : [...s, u.code]))}
                  aria-pressed={saved.includes(u.code)}
                  aria-label="Save this home"
                  className="grid h-11 w-11 place-items-center rounded-full border border-white/20 transition hover:bg-white/10"
                  data-demo-save
                >
                  <Heart className={cn("h-5 w-5 transition", saved.includes(u.code) ? "fill-[#e0675c] text-[#e0675c]" : "text-white")} />
                </button>
              </div>
              <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 text-[15px]">
                {[
                  ["Floor", String(u.floor)],
                  ["Rooms", String(u.rooms)],
                  ["Area", `${u.area.toLocaleString("en-US")} sq ft`],
                  ["Facing", u.facing],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-white/55">{k}</dt>
                    <dd className="mt-1 text-[17px]">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-8 border-t border-white/10 pt-6 text-[28px] font-light tracking-[-0.02em]" data-demo-price>
                {pkr(u.price)}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  prefetch={false}
                  href="/login"
                  className="rounded-full bg-white px-6 py-3.5 text-[14px] font-medium text-[#0e3035] transition hover:bg-[#bac3c8]"
                >
                  Log in to see the floor plan
                </Link>
              </div>
              <p className="mt-6 text-[13px] text-white/45">
                {saved.length
                  ? `${saved.length} saved — your list waits for you after login.`
                  : "Sample building. Your own project works the same way."}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
