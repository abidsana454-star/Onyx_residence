"use client";

import { useEffect, useState } from "react";
import { ProjectSiteView } from "@/components/site/ProjectSiteView";
import { UnitFinder } from "@/components/site/UnitFinder";
import { MasterplanView } from "@/components/site/MasterplanView";
import { fetchSite, reportHeight, type EmbedMode, type SiteData } from "@/lib/site";

const MSG: Record<string, string> = {
  off: "The website widget is switched off for this project.",
  mode: "This part of the project isn't available as a widget.",
  not_found: "Project not found.",
};

/**
 * The embeddable widget (P8 week 29), loaded in an iframe on the client's website by embed.js or a plain <iframe>.
 * Who may frame it is enforced by the browser (Content-Security-Policy frame-ancestors set in middleware.ts);
 * this page only shows a friendly message when the widget isn't switched on.
 */
export default function EmbedPage({ slug, mode }: { slug: string; mode: EmbedMode }) {
  const [d, setD] = useState<SiteData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchSite(slug).then((r) => {
      if (!r.ok) return setError(r.status === 404 ? MSG.not_found : r.message);
      if (!r.data.embedModes.includes(mode)) return setError(r.data.embedModes.length ? MSG.mode : MSG.off);
      setD(r.data);
    });
  }, [slug, mode]);
  useEffect(() => reportHeight(slug, mode), [slug, mode, d, error]);

  if (error) return <div className="grid min-h-[200px] place-items-center px-6 py-10 text-center text-[14px] text-[#6b7779]" data-embed-error>{error}</div>;
  if (!d) return <div className="grid min-h-[200px] place-items-center text-[13px] text-[#8a9597]">Loading…</div>;
  const p = d.project;

  return (
    <div className="bg-white text-[#10181a]" data-embed={mode}>
      {mode === "full" && (
        <div className="[&_[data-project-site]]:min-h-0">
          <ProjectSiteView p={p}>{() => <UnitFinder p={p} units={d.units} />}</ProjectSiteView>
        </div>
      )}
      {mode === "masterplan" && <MasterplanView p={p} units={d.units} />}
      {mode === "finder" && <UnitFinder p={p} units={d.units} compact />}
      <p className="px-4 pb-3 text-right text-[11px] text-[#a0aaab]">
        <a href={d.urls[0] ?? `/site/${p.slug}`} target="_blank" rel="noreferrer" className="hover:underline">Open {p.name} ↗</a>
      </p>
    </div>
  );
}
