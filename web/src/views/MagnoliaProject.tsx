"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileDown, GitCompare, ArrowLeft, ArrowRight, BedDouble, Bath, Box, Car, Check, ChevronLeft, ChevronRight, Expand, Maximize2, MapPin, Search, X } from "lucide-react";
import { Wordmark } from "@/components/ui/Logo";
import { LeadForm } from "@/components/leads/LeadForm";
import { VisitBooking } from "@/components/magnolia/VisitBooking";
import { RenderGallery } from "@/components/magnolia/RenderGallery";
import { cn } from "@/utils/cn";
import { fetchOverrides } from "@/lib/overridesApi";
import { MAGNOLIA_ID } from "@/data/magnolia";

const ModelViewer = dynamic(() => import("@/components/viewer/ModelViewer").then((m) => m.ModelViewer), { ssr: false });

/* Onyx Renders brand palette (onyx_brand_color_palette.pdf) */
const C = {
  brand: "#114046",
  brandDark: "#0e3035",
  neutral: "#bac3c8",
  grey: "#7d7d7d",
  text: "#374151",
  muted: "#6b7280",
  page: "#f9fafb",
  success: "#10b981",
  warning: "#f59e0b",
  error: "#ef4444",
};

type PlanType = {
  name: string;
  tagline: string;
  hand: string;
  bedrooms: number;
  bathrooms: number;
  livingSqft: number;
  frontPorchSqft: number;
  rearPorchSqft: number;
  garageSqft: number;
  totalSqft: number;
  plan: string;
  rooms: string[];
};
type Unit = {
  code: string;
  number: number;
  building: string;
  unitsInBuilding: number;
  type: "A" | "B";
  typeConfirmed: boolean;
  end: boolean;
  poly: [number, number][];
  label: [number, number];
  status: "available" | "reserved" | "sold" | "on-request";
  price: number | null;
};
type Project = {
  slug: string;
  name: string;
  kind: string;
  location: string;
  intro: string;
  stats: { value: string; label: string }[];
  amenities: string[];
  sitePlan: { src: string; small: string; w: number; h: number };
  model: string;
  types: Record<"A" | "B", PlanType>;
  units: Unit[];
};

const STATUS: Record<Unit["status"], { label: string; color: string }> = {
  available: { label: "Available", color: C.success },
  reserved: { label: "Reserved", color: C.warning },
  sold: { label: "Sold", color: C.error },
  "on-request": { label: "Availability on request", color: C.grey },
};
const fmt = (n: number) => n.toLocaleString("en-US");
const terrace = (b: string) => `Terrace ${Number(b.slice(1))}`;

/**
 * Magnolia Trace — project page in the Onyx Renders brand palette (light).
 * Data: /projects/magnolia/project.json (client files, not in git). Built from the DSLD floor plans,
 * the 250251 site plan (unit positions) and the Onyx Renders site model.
 */
export function MagnoliaProject() {
  const [p, setP] = useState<Project | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<"all" | "A" | "B">("all");
  const [hover, setHover] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [enquire, setEnquire] = useState<Unit | null | "project">(null);
  const [show3d, setShow3d] = useState(false);
  const [visit, setVisit] = useState<number | "any" | null>(null);
  const [compare, setCompare] = useState<number[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const toggleCompare = (n: number) => setCompare((c) => (c.includes(n) ? c.filter((x) => x !== n) : c.length >= 3 ? [...c.slice(1), n] : [...c, n]));
  const planRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([fetch("/projects/magnolia/project.json").then((r) => (r.ok ? r.json() : Promise.reject())), fetchOverrides(MAGNOLIA_ID)])
      .then(([raw, ov]: [Project, Awaited<ReturnType<typeof fetchOverrides>>]) => {
        // status + price set by the sales admin (Admin → Prices & status); app unit code = <terrace letter>.1.<home>
        const d: Project = {
          ...raw,
          units: raw.units.map((u) => {
            const o = ov[`${String.fromCharCode(64 + Number(u.building.slice(1)))}.1.${String(u.number).padStart(2, "0")}`];
            return o ? { ...u, status: o.status ?? u.status, price: o.price !== undefined ? o.price : u.price } : u;
          }),
        };
        setP(d);
        const h = new URLSearchParams(window.location.search).get("home");
        if (h && d.units.some((u) => u.number === Number(h))) setSel(`MT-${String(Number(h)).padStart(2, "0")}`);
      })
      .catch(() => setFailed(true));
  }, []);

  const units = useMemo(() => p?.units ?? [], [p]);
  const byCode = useMemo(() => new Map(units.map((u) => [u.code, u])), [units]);
  const unit = sel ? byCode.get(sel) ?? null : null;
  const counts = useMemo(() => ({ all: units.length, A: units.filter((u) => u.type === "A").length, B: units.filter((u) => u.type === "B").length }), [units]);

  const select = useCallback((code: string | null) => {
    setSel(code);
    const url = new URL(window.location.href);
    if (code) url.searchParams.set("home", String(Number(code.slice(3))));
    else url.searchParams.delete("home");
    window.history.replaceState(null, "", url);
  }, []);
  const step = (d: number) => {
    if (!unit) return;
    const n = ((unit.number - 1 + d + units.length) % units.length) + 1;
    select(`MT-${String(n).padStart(2, "0")}`);
  };
  const find = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(query.replace(/\D/g, ""));
    if (n >= 1 && n <= units.length) {
      setFilter("all");
      select(`MT-${String(n).padStart(2, "0")}`);
      planRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };
  const showType = (t: "A" | "B") => {
    setFilter(t);
    select(null);
    planRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightbox(null);
        setEnquire(null);
        setVisit(null);
        setShowCompare(false);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const hoverUnit = hover ? byCode.get(hover) : null;

  return (
    <div className="min-h-dvh font-sans antialiased" style={{ background: C.page, color: C.text }} data-magnolia>
      {/* ───────── header ───────── */}
      <header className="sticky top-0 z-40 border-b bg-white/90 backdrop-blur" style={{ borderColor: "rgba(0,0,0,.08)" }}>
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" aria-label="Onyx Renders home" className="flex items-center gap-3">
            <Wordmark variant="dark" />
          </Link>
          <nav className="hidden items-center gap-7 text-[13px] font-medium md:flex" style={{ color: C.muted }}>
            <a href="#siteplan" className="hover:text-[#114046]">Site plan</a>
            <a href="#homes" className="hover:text-[#114046]">Floor plans</a>
            <a href="#renders" className="hover:text-[#114046]">Renders</a>
            <a href="#model" className="hover:text-[#114046]">3D</a>
            <a href="#location" className="hover:text-[#114046]">Location</a>
            <a href="#visit" className="hover:text-[#114046]">Visit</a>
          </nav>
          <button
            type="button"
            onClick={() => setEnquire("project")}
            className="rounded-lg px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0e3035]"
            style={{ background: C.brand }}
          >
            Enquire
          </button>
        </div>
      </header>

      {failed && <p className="mx-auto max-w-[1280px] px-8 py-24 text-center" style={{ color: C.muted }}>Project data could not be loaded.</p>}
      {!p && !failed && <div className="mx-auto h-[70vh] max-w-[1280px] animate-pulse px-8 py-16"><div className="h-full rounded-2xl bg-[#bac3c833]" /></div>}

      {p && (
        <>
          {/* ───────── hero ───────── */}
          <section className="mx-auto grid max-w-[1280px] gap-10 px-5 pb-12 pt-12 sm:px-8 lg:grid-cols-[1fr_1.15fr] lg:items-center lg:pt-16">
            <div>
              <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.18em]" style={{ color: C.brand }}>
                <MapPin className="h-3.5 w-3.5" /> {p.kind} · Alexandria, Louisiana
              </p>
              <h1 className="mt-4 font-serif text-[48px] leading-[1.02] text-[#10181a] sm:text-[68px]">{p.name}</h1>
              <p className="mt-5 max-w-lg text-[16px] leading-relaxed" style={{ color: C.muted }}>
                {p.intro}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#siteplan" className="inline-flex items-center gap-2 rounded-lg px-5 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#0e3035]" style={{ background: C.brand }}>
                  Choose a home <ArrowRight className="h-4 w-4" />
                </a>
                <a href="#homes" className="inline-flex items-center gap-2 rounded-lg border bg-white px-5 py-3 text-[14px] font-semibold transition-colors hover:border-[#114046]" style={{ borderColor: "rgba(0,0,0,.15)", color: C.brand }}>
                  Floor plans
                </a>
              </div>
            </div>
            <figure className="group relative overflow-hidden rounded-2xl bg-white shadow-[0_20px_60px_-30px_rgba(17,64,70,.45)]">
              {/* eslint-disable-next-line @next/next/no-img-element -- Onyx Renders aerial render */}
              <img src="/projects/magnolia/aerial-north.webp" srcSet="/projects/magnolia/aerial-north-960.webp 960w, /projects/magnolia/aerial-north.webp 1920w" sizes="(max-width: 1024px) 100vw, 640px" alt={`${p.name} — aerial view`} className="aspect-[16/10] w-full object-cover transition-transform duration-[1.5s] group-hover:scale-[1.03]" fetchPriority="high" data-hero-render />
              <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/55 to-transparent p-4 text-white">
                <span className="text-[12px] font-medium tracking-wide text-white/85">Aerial view · rendered by Onyx Renders</span>
                <button type="button" onClick={() => planRef.current?.scrollIntoView({ behavior: "smooth" })} className="inline-flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-[12px] font-semibold shadow" style={{ color: C.brand }} aria-label="Open the site plan">
                  <Maximize2 className="h-3.5 w-3.5" /> Explore the site plan
                </button>
              </figcaption>
            </figure>
          </section>

          {/* stats */}
          <section className="mx-auto max-w-[1280px] px-5 sm:px-8">
            <div className="grid grid-cols-2 overflow-hidden rounded-2xl border bg-white sm:grid-cols-4" style={{ borderColor: "rgba(0,0,0,.08)" }}>
              {p.stats.map((s, i) => (
                <div key={s.label} className={cn("px-6 py-6", i > 0 && "sm:border-l", i % 2 === 1 && "border-l sm:border-l", i > 1 && "border-t sm:border-t-0")} style={{ borderColor: "rgba(0,0,0,.08)" }}>
                  <p className="font-serif text-[34px] leading-none text-[#10181a]">{s.value}</p>
                  <p className="mt-2 text-[12px] font-medium uppercase tracking-[0.14em]" style={{ color: C.muted }}>{s.label}</p>
                </div>
              ))}
            </div>
          </section>

          {/* ───────── site plan explorer ───────── */}
          <section id="siteplan" ref={planRef} className="mx-auto max-w-[1280px] scroll-mt-20 px-5 pt-20 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.18em]" style={{ color: C.brand }}>Site plan</p>
                <h2 className="mt-2 font-serif text-[36px] leading-tight text-[#10181a] sm:text-[44px]">Choose your home</h2>
              </div>
              <form onSubmit={find} className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2" style={{ borderColor: "rgba(0,0,0,.15)" }}>
                <Search className="h-4 w-4" style={{ color: C.muted }} />
                <input value={query} onChange={(e) => setQuery(e.target.value)} inputMode="numeric" placeholder="Home no. (1–65)" className="w-32 bg-transparent text-[14px] outline-none placeholder:text-[#9ca3af]" aria-label="Find a home by number" />
                <button type="submit" className="text-[13px] font-semibold" style={{ color: C.brand }}>Go</button>
              </form>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2">
              {(
                [
                  ["all", `All homes · ${counts.all}`],
                  ["A", `Plan A · 3 bed · ${counts.A}`],
                  ["B", `Plan B · 2 bed · ${counts.B}`],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={cn("rounded-full border px-4 py-2 text-[13px] font-medium transition-colors", filter === k ? "text-white" : "bg-white hover:border-[#114046]")}
                  style={filter === k ? { background: C.brand, borderColor: C.brand } : { borderColor: "rgba(0,0,0,.15)", color: C.text }}
                  aria-pressed={filter === k}
                >
                  {l}
                </button>
              ))}
              <span className="ml-auto hidden items-center gap-4 text-[12px] sm:flex" style={{ color: C.muted }}>
                <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{ background: C.brand, opacity: 0.55 }} /> Plan A</span>
                <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{ background: C.grey, opacity: 0.4 }} /> Plan B</span>
                {units.some((u) => u.status === "reserved") && <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{ background: C.warning, opacity: 0.55 }} /> Reserved</span>}
                {units.some((u) => u.status === "sold") && <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{ background: C.error, opacity: 0.55 }} /> Sold</span>}
              </span>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_360px]">
              {/* plan */}
              <div className="relative overflow-hidden rounded-2xl border bg-white lg:self-start" style={{ borderColor: "rgba(0,0,0,.08)" }}>
                <div className="overflow-x-auto">
                  <div className="relative min-w-[880px]" data-siteplan>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.sitePlan.src} srcSet={`${p.sitePlan.small} 1200w, ${p.sitePlan.src} 2400w`} sizes="(max-width: 1024px) 900px, 880px" alt={`${p.name} site plan`} className="block w-full select-none" draggable={false} />
                    <svg viewBox={`0 0 ${p.sitePlan.w} ${p.sitePlan.h}`} className="absolute inset-0 h-full w-full" onMouseLeave={() => setHover(null)}>
                      {units.map((u) => {
                        const on = filter === "all" || filter === u.type;
                        const active = sel === u.code;
                        const hov = hover === u.code;
                        const base = u.status === "sold" ? C.error : u.status === "reserved" ? C.warning : u.type === "A" ? C.brand : C.grey;
                        return (
                          <g
                            key={u.code}
                            role="button"
                            tabIndex={on ? 0 : -1}
                            aria-label={`Home ${u.number}, Plan ${u.type}`}
                            aria-pressed={active}
                            onMouseEnter={() => setHover(u.code)}
                            onFocus={() => setHover(u.code)}
                            onClick={() => on && select(active ? null : u.code)}
                            onKeyDown={(e) => {
                              if (on && (e.key === "Enter" || e.key === " ")) {
                                e.preventDefault();
                                select(u.code);
                              }
                            }}
                            className={cn("outline-none", on ? "cursor-pointer" : "pointer-events-none")}
                            data-unit={u.number}
                          >
                            <polygon
                              points={u.poly.join(" ")}
                              fill={active ? C.brand : base}
                              fillOpacity={!on ? 0.04 : active ? 0.92 : hov ? 0.7 : u.type === "A" ? 0.4 : 0.22}
                              stroke={active || hov ? C.brand : "transparent"}
                              strokeWidth={3}
                              style={{ transition: "fill-opacity .15s" }}
                            />
                            {active && (
                              <text x={u.label[0]} y={u.label[1]} textAnchor="middle" dominantBaseline="central" fontSize={22} fontWeight={700} fill="#fff" style={{ fontFamily: "var(--font-sans, sans-serif)" }}>
                                {u.number}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                    {hoverUnit && hoverUnit.code !== sel && (
                      <div
                        className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+14px)] whitespace-nowrap rounded-lg bg-[#10181a] px-3 py-2 text-[12px] text-white shadow-lg"
                        style={{ left: `${(hoverUnit.label[0] / p.sitePlan.w) * 100}%`, top: `${(hoverUnit.label[1] / p.sitePlan.h) * 100}%` }}
                      >
                        <b>Home {hoverUnit.number}</b> · Plan {hoverUnit.type} · {p.types[hoverUnit.type].bedrooms} bed · {fmt(p.types[hoverUnit.type].livingSqft)} sq ft{hoverUnit.status === "sold" ? " · Sold" : hoverUnit.status === "reserved" ? " · Reserved" : hoverUnit.price ? ` · $${fmt(hoverUnit.price)}` : ""}
                      </div>
                    )}
                  </div>
                </div>
                <p className="border-t px-4 py-2.5 text-[12px] lg:hidden" style={{ borderColor: "rgba(0,0,0,.08)", color: C.muted }}>
                  Swipe the plan sideways · tap a home for details
                </p>
              </div>

              {/* details panel */}
              <aside className="rounded-2xl border bg-white lg:sticky lg:top-20 lg:self-start" style={{ borderColor: "rgba(0,0,0,.08)" }} data-unit-panel>
                {!unit ? (
                  <div className="p-6">
                    <p className="font-serif text-[24px] text-[#10181a]">Select a home</p>
                    <p className="mt-1 text-[14px]" style={{ color: C.muted }}>
                      Tap any home on the plan to see its floor plan, size and position.
                    </p>
                    <div className="mt-5 space-y-3">
                      {(["A", "B"] as const).map((t) => (
                        <button key={t} type="button" onClick={() => showType(t)} className="flex w-full items-center justify-between rounded-xl border p-4 text-left transition-colors hover:border-[#114046]" style={{ borderColor: "rgba(0,0,0,.12)" }}>
                          <span>
                            <span className="block text-[15px] font-semibold text-[#10181a]">{p.types[t].name}</span>
                            <span className="text-[13px]" style={{ color: C.muted }}>
                              {p.types[t].bedrooms} bed · {p.types[t].bathrooms} bath · {fmt(p.types[t].livingSqft)} sq ft
                            </span>
                          </span>
                          <span className="text-[13px] font-semibold" style={{ color: C.brand }}>{counts[t]} homes</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <UnitPanel unit={unit} type={p.types[unit.type]} onClose={() => select(null)} onStep={step} onPlan={() => setLightbox(p.types[unit.type].plan)} onEnquire={() => setEnquire(unit)} onVisit={() => setVisit(unit.number)} compared={compare.includes(unit.number)} onCompare={() => toggleCompare(unit.number)} />
                )}
              </aside>
            </div>
          </section>

          {/* ───────── floor plans ───────── */}
          <section id="homes" className="mx-auto max-w-[1280px] scroll-mt-20 px-5 pt-24 sm:px-8">
            <p className="text-[12px] font-semibold uppercase tracking-[0.18em]" style={{ color: C.brand }}>Floor plans</p>
            <h2 className="mt-2 font-serif text-[36px] leading-tight text-[#10181a] sm:text-[44px]">Two plans, one level</h2>
            <div className="mt-8 grid gap-6 md:grid-cols-2">
              {(["A", "B"] as const).map((t) => {
                const ty = p.types[t];
                return (
                  <article key={t} className="flex flex-col overflow-hidden rounded-2xl border bg-white" style={{ borderColor: "rgba(0,0,0,.08)" }} data-plan-card={t}>
                    <button type="button" onClick={() => setLightbox(ty.plan)} className="group relative flex h-[420px] items-center justify-center border-b bg-[#fcfcfd] p-6" style={{ borderColor: "rgba(0,0,0,.06)" }} aria-label={`Enlarge ${ty.name}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ty.plan} alt={`${ty.name} floor plan`} loading="lazy" className="h-full w-auto object-contain mix-blend-multiply" />
                      <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold opacity-0 shadow transition-opacity group-hover:opacity-100" style={{ color: C.brand }}>
                        <Expand className="h-3.5 w-3.5" /> Enlarge
                      </span>
                    </button>
                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="font-serif text-[30px] text-[#10181a]">{ty.name}</h3>
                        <span className="text-[13px] font-semibold" style={{ color: C.brand }}>{counts[t]} homes</span>
                      </div>
                      <p className="text-[14px]" style={{ color: C.muted }}>{ty.tagline}</p>
                      <div className="mt-5 grid grid-cols-3 gap-3">
                        <Spec icon={<BedDouble className="h-4 w-4" />} value={String(ty.bedrooms)} label="Bedrooms" />
                        <Spec icon={<Bath className="h-4 w-4" />} value={String(ty.bathrooms)} label="Bathrooms" />
                        <Spec icon={<Car className="h-4 w-4" />} value="1" label="Garage" />
                      </div>
                      <SizeTable ty={ty} />
                      <p className="mt-5 text-[13px] leading-relaxed" style={{ color: C.muted }}>{ty.rooms.join(" · ")}</p>
                      <button type="button" onClick={() => showType(t)} className="mt-6 inline-flex items-center gap-2 self-start text-[14px] font-semibold hover:underline" style={{ color: C.brand }}>
                        See {ty.name} homes on the site plan <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* ───────── renders ───────── */}
          <section id="renders" className="mx-auto max-w-[1280px] scroll-mt-20 px-5 pt-24 sm:px-8">
            <p className="text-[12px] font-semibold uppercase tracking-[0.18em]" style={{ color: C.brand }}>Renders</p>
            <h2 className="mt-2 font-serif text-[36px] leading-tight text-[#10181a] sm:text-[44px]">See {p.name} before it&apos;s built</h2>
            <RenderGallery brand={C.brand} />
          </section>

          {/* ───────── 3D ───────── */}
          <section id="model" className="mx-auto max-w-[1280px] scroll-mt-20 px-5 pt-24 sm:px-8">
            <p className="text-[12px] font-semibold uppercase tracking-[0.18em]" style={{ color: C.brand }}>3D</p>
            <h2 className="mt-2 font-serif text-[36px] leading-tight text-[#10181a] sm:text-[44px]">The whole community in 3D</h2>
            <div className="relative mt-8 h-[62vh] min-h-[420px] overflow-hidden rounded-2xl border bg-[#0b1214]" style={{ borderColor: "rgba(0,0,0,.08)" }}>
              {show3d ? (
                <ModelViewer src={p.model} className="h-full w-full" zoom={1.1} />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[radial-gradient(ellipse_at_center,#1a3a3f,#0b1214)] text-center text-white">
                  <Box className="h-10 w-10 opacity-80" />
                  <p className="max-w-sm text-[14px] text-white/75">Orbit, zoom and walk the streets of {p.name}. Best on a laptop or a recent phone.</p>
                  <button type="button" onClick={() => setShow3d(true)} className="rounded-lg bg-white px-5 py-3 text-[14px] font-semibold" style={{ color: C.brand }} data-load-3d>
                    Load 3D model · 4.6 MB
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* ───────── location & amenities ───────── */}
          <section id="location" className="mx-auto grid max-w-[1280px] scroll-mt-20 gap-10 px-5 pt-24 sm:px-8 md:grid-cols-2">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.18em]" style={{ color: C.brand }}>Location</p>
              <h2 className="mt-2 font-serif text-[36px] leading-tight text-[#10181a] sm:text-[44px]">Ansley Boulevard</h2>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed" style={{ color: C.muted }}>
                {p.location}. The community opens onto Ansley Blvd with its own entrance on Calderwood Drive.
              </p>
            </div>
            <ul className="grid content-start gap-3 sm:grid-cols-2">
              {p.amenities.map((a) => (
                <li key={a} className="flex items-center gap-3 rounded-xl border bg-white px-4 py-3 text-[14px]" style={{ borderColor: "rgba(0,0,0,.08)" }}>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full" style={{ background: "#bac3c833", color: C.brand }}>
                    <Check className="h-4 w-4" />
                  </span>
                  {a}
                </li>
              ))}
            </ul>
          </section>

          {/* ───────── site visit ───────── */}
          <section id="visit" className="mx-auto grid max-w-[1280px] scroll-mt-20 gap-10 px-5 pt-24 sm:px-8 md:grid-cols-[1fr_1.2fr] md:items-start">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.18em]" style={{ color: C.brand }}>Site visit</p>
              <h2 className="mt-2 font-serif text-[36px] leading-tight text-[#10181a] sm:text-[44px]">See it for yourself</h2>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed" style={{ color: C.muted }}>
                Pick a day and a time and we&apos;ll walk you round the community and the show home. Visits run Monday to Saturday — the sales team confirms every booking by phone.
              </p>
              <ul className="mt-6 space-y-2 text-[14px]">
                <li className="flex items-center gap-2"><MapPin className="h-4 w-4" style={{ color: C.brand }} /> Ansley Blvd &amp; Calderwood Dr, Alexandria, LA</li>
                <li className="flex items-center gap-2"><Check className="h-4 w-4" style={{ color: C.brand }} /> 45–60 minute tour · up to 6 visitors</li>
              </ul>
            </div>
            <div className="rounded-2xl border p-1" style={{ borderColor: "rgba(0,0,0,.08)" }}>
              <VisitBooking homes={units.filter((u) => u.status !== "sold").map((u) => u.number)} projectName={p.name} />
            </div>
          </section>

          {/* ───────── enquire band ───────── */}
          <section className="mt-24" style={{ background: C.brand }}>
            <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-16 sm:px-8 md:grid-cols-2 md:items-center">
              <div className="text-white">
                <h2 className="font-serif text-[36px] leading-tight sm:text-[46px]">Find your home at {p.name}</h2>
                <p className="mt-3 max-w-md text-[15px] text-white/75">Prices, availability and private viewings — leave your number and the sales team will call you.</p>
              </div>
              <div className="rounded-2xl bg-[#0e3035] p-6">
                <LeadForm unitId={null} source="magnolia-trace" noun="townhome" projectName={p.name} />
              </div>
            </div>
          </section>

          <footer className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[12px] sm:px-8" style={{ color: C.muted }}>
            <span>Presented by Onyx Renders · 3D visualisation</span>
            <span className="max-w-xl">Plans, dimensions and site layout are indicative and may change. Final specification by the builder.</span>
          </footer>
        </>
      )}

      {/* ───────── compare tray + table ───────── */}
      {p && compare.length > 0 && (
        <div className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-2xl flex-wrap items-center gap-2 rounded-2xl bg-[#10181a] px-4 py-3 text-white shadow-2xl" data-compare-tray>
          <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-white/60">Compare</span>
          {compare.map((n) => (
            <button key={n} type="button" onClick={() => toggleCompare(n)} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[13px] hover:bg-white/20" aria-label={`Remove home ${n}`}>
              Home {n} <X className="h-3 w-3" />
            </button>
          ))}
          <span className="text-[12px] text-white/50">{compare.length < 3 ? "add up to 3" : ""}</span>
          <button type="button" onClick={() => setShowCompare(true)} disabled={compare.length < 2} className="ml-auto rounded-lg bg-white px-4 py-2 text-[13px] font-semibold disabled:opacity-40" style={{ color: C.brand }} data-compare-open>
            Compare {compare.length} homes
          </button>
        </div>
      )}
      {p && showCompare && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#10181a]/60 sm:items-center sm:p-4" onClick={() => setShowCompare(false)} role="dialog" aria-modal="true" aria-label="Compare homes">
          <div className="max-h-[92dvh] w-full max-w-4xl overflow-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()} data-compare-table>
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-[30px] text-[#10181a]">Compare homes</h3>
              <button type="button" onClick={() => setShowCompare(false)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <CompareTable units={compare.map((n) => units.find((u) => u.number === n)!).filter(Boolean)} types={p.types} onPick={(n) => { setShowCompare(false); select(`MT-${String(n).padStart(2, "0")}`); planRef.current?.scrollIntoView({ behavior: "smooth" }); }} />
          </div>
        </div>
      )}

      {/* ───────── plan lightbox ───────── */}
      {lightbox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#10181a]/70 p-4" onClick={() => setLightbox(null)} role="dialog" aria-modal="true" aria-label="Floor plan">
          <div className="relative max-h-full max-w-5xl overflow-auto rounded-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lightbox} alt="Floor plan" className="max-h-[86vh] w-auto" />
            <button type="button" onClick={() => setLightbox(null)} className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-white shadow" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* ───────── visit dialog (from a home's card) ───────── */}
      {visit !== null && p && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#10181a]/60 sm:items-center sm:p-4" onClick={() => setVisit(null)} role="dialog" aria-modal="true" aria-label="Book a site visit">
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-[#f9fafb] p-3 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-2 pb-2 pt-1">
              <p className="font-serif text-[24px] text-[#10181a]">Book a visit{visit !== "any" ? ` · Home ${visit}` : ""}</p>
              <button type="button" onClick={() => setVisit(null)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <VisitBooking key={String(visit)} homes={units.filter((u) => u.status !== "sold").map((u) => u.number)} home={visit === "any" ? null : visit} projectName={p.name} onDone={() => setVisit(null)} compact />
          </div>
        </div>
      )}

      {/* ───────── enquiry dialog ───────── */}
      {enquire && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#10181a]/60 p-0 sm:items-center sm:p-4" onClick={() => setEnquire(null)} role="dialog" aria-modal="true" aria-label="Enquire">
          <div className="w-full max-w-md rounded-t-2xl p-6 sm:rounded-2xl" style={{ background: C.brand }} onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between text-white">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-white/70">{p?.name}</p>
                <p className="mt-1 font-serif text-[26px]">{enquire === "project" ? "Enquire" : `Home ${enquire.number} · Plan ${enquire.type}`}</p>
              </div>
              <button type="button" onClick={() => setEnquire(null)} className="grid h-9 w-9 place-items-center rounded-full bg-white/10" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <LeadForm
              key={enquire === "project" ? "p" : enquire.code}
              unitId={enquire === "project" ? null : `magnolia-trace:MT.${enquire.number}`}
              unitCode={enquire === "project" ? null : `MT-${String(enquire.number).padStart(2, "0")} (Plan ${enquire.type})`}
              source="magnolia-trace"
              noun="townhome"
              projectName={p?.name}
              onDone={() => setEnquire(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function UnitPanel({ unit, type, onClose, onStep, onPlan, onEnquire, onVisit, compared, onCompare }: { unit: Unit; type: PlanType; onClose: () => void; onStep: (d: number) => void; onPlan: () => void; onEnquire: () => void; onVisit: () => void; compared: boolean; onCompare: () => void }) {
  const st = STATUS[unit.status];
  return (
    <div data-unit-detail={unit.number}>
      <div className="flex items-center justify-between border-b px-5 py-3" style={{ borderColor: "rgba(0,0,0,.08)" }}>
        <div className="flex gap-1">
          <button type="button" onClick={() => onStep(-1)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[#bac3c833]" aria-label="Previous home">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => onStep(1)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[#bac3c833]" aria-label="Next home">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <button type="button" onClick={onClose} className="inline-flex items-center gap-1 text-[13px] font-medium" style={{ color: C.muted }}>
          <ArrowLeft className="h-3.5 w-3.5" /> All homes
        </button>
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em]" style={{ color: C.brand }}>
              {terrace(unit.building)} · {unit.end ? "End home" : "Middle home"}
            </p>
            <h3 className="mt-1 font-serif text-[34px] leading-none text-[#10181a]">Home {unit.number}</h3>
          </div>
          <span className="rounded-full px-3 py-1 text-[12px] font-semibold text-white" style={{ background: unit.type === "A" ? C.brand : C.grey }}>
            Plan {unit.type}
          </span>
        </div>
        <p className="mt-3 inline-flex items-center gap-2 text-[13px]" style={{ color: C.text }}>
          <i className="h-2 w-2 rounded-full" style={{ background: st.color }} /> {st.label}
          {unit.price && <b className="ml-2">${fmt(unit.price)}</b>}
        </p>

        <button type="button" onClick={onPlan} className="group relative mt-4 block w-full overflow-hidden rounded-xl border bg-[#fcfcfd] p-3" style={{ borderColor: "rgba(0,0,0,.08)" }} aria-label="Enlarge floor plan">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={type.plan} alt={`${type.name} floor plan`} className="mx-auto h-48 w-auto object-contain mix-blend-multiply" />
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold shadow-sm" style={{ color: C.brand }}>
            <Expand className="h-3 w-3" /> Enlarge
          </span>
        </button>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <Spec icon={<BedDouble className="h-4 w-4" />} value={String(type.bedrooms)} label="Bed" />
          <Spec icon={<Bath className="h-4 w-4" />} value={String(type.bathrooms)} label="Bath" />
          <Spec icon={<Car className="h-4 w-4" />} value="1" label="Garage" />
        </div>
        <SizeTable ty={type} compact />
        {!unit.typeConfirmed && <p className="mt-3 text-[12px]" style={{ color: C.muted }}>Plan for five-home terraces to be confirmed by the builder.</p>}

        <button type="button" onClick={onEnquire} disabled={unit.status === "sold"} className="mt-5 w-full rounded-lg px-4 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#0e3035] disabled:cursor-not-allowed disabled:opacity-50" style={{ background: C.brand }}>
          {unit.status === "sold" ? "This home is sold" : `Enquire about Home ${unit.number}`}
        </button>
        {unit.status !== "sold" && (
          <button type="button" onClick={onVisit} className="mt-2 w-full rounded-lg border bg-white px-4 py-3 text-[14px] font-semibold transition-colors hover:border-[#114046]" style={{ borderColor: "rgba(0,0,0,.15)", color: C.brand }} data-book-visit>
            Book a visit to Home {unit.number}
          </button>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a href={`/magnolia-trace/brochure/${unit.number}`} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold hover:bg-[#bac3c833]" style={{ color: C.brand }} data-brochure-link>
            <FileDown className="h-4 w-4" /> Brochure (PDF)
          </a>
          <button type="button" onClick={onCompare} aria-pressed={compared} className={cn("inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold", compared ? "text-white" : "hover:bg-[#bac3c833]")} style={compared ? { background: C.brand } : { color: C.brand }} data-compare-toggle>
            <GitCompare className="h-4 w-4" /> {compared ? "Comparing" : "Compare"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Spec({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-xl px-3 py-3" style={{ background: "#bac3c833" }}>
      <span style={{ color: C.brand }}>{icon}</span>
      <p className="mt-1 text-[20px] font-semibold leading-none text-[#10181a]">{value}</p>
      <p className="mt-1 text-[11px] uppercase tracking-[0.1em]" style={{ color: C.muted }}>{label}</p>
    </div>
  );
}

function SizeTable({ ty, compact }: { ty: PlanType; compact?: boolean }) {
  const rows: [string, number][] = [
    ["Living area", ty.livingSqft],
    ["Front porch", ty.frontPorchSqft],
    ["Rear porch", ty.rearPorchSqft],
    ["Garage", ty.garageSqft],
  ];
  return (
    <table className={cn("w-full text-[14px]", compact ? "mt-4" : "mt-5")}>
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-b" style={{ borderColor: "rgba(0,0,0,.06)" }}>
            <td className="py-2" style={{ color: C.muted }}>{k}</td>
            <td className="py-2 text-right tabular-nums">{fmt(v)} sq ft</td>
          </tr>
        ))}
        <tr>
          <td className="py-2 font-semibold text-[#10181a]">Total under roof</td>
          <td className="py-2 text-right font-semibold tabular-nums text-[#10181a]">{fmt(ty.totalSqft)} sq ft</td>
        </tr>
      </tbody>
    </table>
  );
}

function CompareTable({ units, types, onPick }: { units: Unit[]; types: Record<"A" | "B", PlanType>; onPick: (n: number) => void }) {
  const rows: [string, (u: Unit, t: PlanType) => React.ReactNode][] = [
    ["Plan", (_u, t) => `${t.name} · ${t.tagline.toLowerCase()}`],
    ["Status", (u) => STATUS[u.status].label],
    ["Price", (u) => (u.price ? `$${fmt(u.price)}` : "On request")],
    ["Bedrooms / bathrooms", (_u, t) => `${t.bedrooms} / ${t.bathrooms}`],
    ["Living area", (_u, t) => `${fmt(t.livingSqft)} sq ft`],
    ["Porches (front + rear)", (_u, t) => `${fmt(t.frontPorchSqft + t.rearPorchSqft)} sq ft`],
    ["Garage", (_u, t) => `1 car · ${fmt(t.garageSqft)} sq ft`],
    ["Total under roof", (_u, t) => `${fmt(t.totalSqft)} sq ft`],
    ["Position", (u) => `${terrace(u.building)} · ${u.end ? "end home" : "middle home"}`],
  ];
  return (
    <table className="mt-4 w-full min-w-[560px] text-[14px]">
      <thead>
        <tr>
          <th className="w-44" />
          {units.map((u) => (
            <th key={u.code} className="px-3 pb-3 text-left align-bottom">
              {/* eslint-disable-next-line @next/next/no-img-element -- plan drawing */}
              <img src={types[u.type].plan} alt="" className="h-36 w-auto rounded-lg border border-black/10 bg-white object-contain p-1" />
              <p className="mt-2 font-serif text-[24px] font-normal text-[#10181a]">Home {u.number}</p>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, cell]) => (
          <tr key={label} className="border-t border-black/[.06]">
            <td className="py-2.5 pr-3 text-[#6b7280]">{label}</td>
            {units.map((u) => (
              <td key={u.code} className="px-3 py-2.5 text-[#10181a]">{cell(u, types[u.type])}</td>
            ))}
          </tr>
        ))}
        <tr>
          <td />
          {units.map((u) => (
            <td key={u.code} className="px-3 pt-3">
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => onPick(u.number)} className="rounded-lg bg-[#114046] px-3 py-2 text-[12px] font-semibold text-white">On the plan</button>
                <a href={`/magnolia-trace/brochure/${u.number}`} target="_blank" rel="noreferrer" className="rounded-lg border border-black/15 px-3 py-2 text-[12px] font-semibold text-[#114046]">Brochure</a>
              </div>
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}
