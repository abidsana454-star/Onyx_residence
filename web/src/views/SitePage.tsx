"use client";

import { useCallback, useEffect, useState } from "react";
import { ProjectSiteView, fontCss, useProjectHead, type SiteProfile } from "@/components/site/ProjectSiteView";
import { IntroScreen } from "@/components/site/IntroScreen";
import { UnitFinder } from "@/components/site/UnitFinder";
import { MasterplanView } from "@/components/site/MasterplanView";
import { fetchSite, type SiteData } from "@/lib/site";

/**
 * A project on its own address (P8 week 28): magnolia.onyxrenders.com or the client's www.magnoliahomes.pk.
 * The website's middleware rewrites "/" on those hosts to /site/<slug>. Optional intro screen, then the project page,
 * the masterplan (when its pictures are uploaded) and the unit finder.
 */
export default function SitePage({ slug }: { slug: string }) {
  const [d, setD] = useState<SiteData | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [intro, setIntro] = useState(false);

  useEffect(() => {
    // "_" = an address under our domain that no project uses (set by middleware.ts) — nothing to load
    if (slug === "_") return setError({ status: 404, message: "" });
    void fetchSite(slug).then((r) => {
      if (!r.ok) return setError(r);
      setD(r.data);
      let seen = false;
      try {
        seen = sessionStorage.getItem(`onyx.intro.${slug}`) === "1";
      } catch {
        /* private mode */
      }
      setIntro(r.data.intro.enabled && !seen);
    });
  }, [slug]);
  useProjectHead(d?.project ?? null, useCallback((p: SiteProfile) => (p.tagline ? `${p.name} — ${p.tagline}` : p.name), []));

  const enter = () => {
    try {
      sessionStorage.setItem(`onyx.intro.${slug}`, "1");
    } catch {
      /* private mode */
    }
    setIntro(false);
  };

  if (error)
    return (
      <main className="grid min-h-dvh place-items-center bg-[#0b1416] px-6 text-center text-white" data-site-error={error.status}>
        <div>
          <h1 className="font-serif text-[34px]">{error.status === 404 ? "Coming soon" : "Something went wrong"}</h1>
          <p className="mx-auto mt-3 max-w-sm text-[14px] text-white/70">{error.status === 404 ? "This project's website isn't open yet. Please check back soon." : error.message}</p>
        </div>
      </main>
    );
  if (!d) return <div className="grid min-h-dvh place-items-center bg-[#0b1416] text-[13px] text-white/60">Loading…</div>;
  const p = d.project;

  return (
    <div data-site-page={slug}>
      {intro && <IntroScreen p={p} intro={d.intro} onEnter={enter} />}
      <ProjectSiteView p={p}>
        {({ font }) => (
          <>
            {d.hasMasterplan && (
              <section className="mx-auto max-w-6xl px-6 pb-12 sm:px-10" dir="ltr">
                <h2 className="mb-5 text-[28px]" style={{ fontFamily: font(p.branding.headingFont), color: p.branding.primaryColor }}>Masterplan</h2>
                <div className="overflow-hidden rounded-2xl"><MasterplanView p={p} units={d.units} /></div>
              </section>
            )}
            <UnitFinder p={p} units={d.units} />
            <footer className="border-t border-[#e3e7e8] px-6 py-6 text-center text-[12px] text-[#8a9597]" dir="ltr" style={{ fontFamily: fontCss(p, p.branding.bodyFont) }}>
              © {new Date().getFullYear()} {p.name} · Images are 3D renders · Powered by Onyx Renders
            </footer>
          </>
        )}
      </ProjectSiteView>
    </div>
  );
}
