"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Building2, MapPin } from "lucide-react";
import { API_URL, getToken } from "@/lib/auth";

type Card = {
  slug: string; name: string; city: string | null; tagline: string | null; heroImageUrl: string | null; logoUrl: string | null;
  primaryColor: string; accentColor: string; published: boolean; visibility: string; currency: string;
  units: { total: number; available: number; sold: number }; priceFrom: number | null; types: number;
};
type Data = { company: { name: string; slug: string }; projects: Card[]; preview: boolean };

const money = (n: number, c: string) => {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: c, maximumFractionDigits: 0, notation: n >= 1e6 ? "compact" : "standard" }).format(n);
  } catch {
    return `${c} ${n.toLocaleString("en-US")}`;
  }
};

/**
 * Showcase (client request): every project of ONE company on one page — /showcase/<company>.
 * Buyers see the company's published projects; the company's own team (signed in) also sees drafts, marked.
 * Other companies' projects never appear here (the server only returns this company's).
 */
export default function ShowcasePage({ org }: { org: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const t = getToken();
    void fetch(`${API_URL}/api/showcase/${encodeURIComponent(org)}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} })
      .then(async (r) => (r.ok ? setD(await r.json()) : setMissing(true)))
      .catch(() => setMissing(true));
  }, [org]);

  if (missing)
    return (
      <main className="grid min-h-screen place-items-center px-6 text-center" data-showcase-missing>
        <div>
          <Building2 className="mx-auto h-8 w-8 text-[#8a9496]" />
          <h1 className="mt-3 text-[22px] font-semibold">Coming soon</h1>
          <p className="mt-1 text-[14px] text-[#5b6668]">This page has no projects to show yet.</p>
        </div>
      </main>
    );
  if (!d) return <main className="grid min-h-screen place-items-center text-[14px] text-[#5b6668]">Loading…</main>;

  const live = d.projects.filter((p) => p.published).length;
  const homes = d.projects.reduce((n, p) => n + p.units.available, 0);
  return (
    <main className="min-h-screen bg-[#f6f4ef] text-[#10181a]" data-showcase={d.company.slug}>
      <header className="mx-auto max-w-6xl px-6 pb-10 pt-14 sm:px-10">
        <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-[#8a7a55]">Our projects</p>
        <h1 className="mt-3 font-serif text-[40px] leading-tight sm:text-[52px]">{d.company.name}</h1>
        <p className="mt-3 max-w-xl text-[15px] text-[#4a5557]">
          {live} project{live === 1 ? "" : "s"} · {homes} home{homes === 1 ? "" : "s"} available. Choose a project to explore it in 3D, pick a home and see its plan.
        </p>
        {d.preview && (
          <p className="mt-4 inline-block rounded-full bg-[#fff4d6] px-3 py-1 text-[12px] font-semibold text-[#7a5a00]" data-showcase-preview>
            You are signed in as this company — drafts are shown too. Buyers only see published projects.
          </p>
        )}
      </header>
      <section className="mx-auto grid max-w-6xl gap-6 px-6 pb-20 sm:grid-cols-2 sm:px-10 lg:grid-cols-3">
        {d.projects.map((p) => {
          const pct = p.units.total ? Math.round((p.units.sold / p.units.total) * 100) : 0;
          return (
            <a key={p.slug} href={`/site/${p.slug}`} className="group overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06),0_8px_24px_rgba(0,0,0,0.05)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(0,0,0,0.1)]" data-showcase-card={p.slug}>
              <div className="relative aspect-[4/3] overflow-hidden" style={{ background: p.primaryColor }}>
                {p.heroImageUrl && <img src={p.heroImageUrl} alt={p.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" loading="lazy" />}
                {!p.published && <span className="absolute left-3 top-3 rounded-full bg-[#10181a]/80 px-2.5 py-1 text-[11px] font-semibold text-white">Draft</span>}
                {p.logoUrl && <img src={p.logoUrl} alt="" className="absolute bottom-3 left-3 h-9 w-auto max-w-[45%] rounded bg-white/90 p-1.5" />}
              </div>
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-[19px] font-semibold">{p.name}</h2>
                    {p.city && <p className="mt-0.5 flex items-center gap-1 text-[13px] text-[#5b6668]"><MapPin className="h-3.5 w-3.5" />{p.city}</p>}
                  </div>
                  <ArrowUpRight className="h-5 w-5 shrink-0 text-[#8a9496] transition group-hover:text-[#10181a]" />
                </div>
                {p.tagline && <p className="mt-3 line-clamp-2 text-[13.5px] text-[#4a5557]">{p.tagline}</p>}
                <div className="mt-4 flex items-end justify-between text-[13px]">
                  <span><b className="text-[15px]">{p.units.available}</b> of {p.units.total} available</span>
                  {p.priceFrom != null && <span className="text-[#5b6668]">from <b className="text-[#10181a]">{money(p.priceFrom, p.currency)}</b></span>}
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#ece9e2]" title={`${pct}% sold`}>
                  <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: p.accentColor }} />
                </div>
              </div>
            </a>
          );
        })}
      </section>
      <footer className="pb-10 text-center text-[11px] text-[#8a9496]">3D experience by Onyx Renders</footer>
    </main>
  );
}
