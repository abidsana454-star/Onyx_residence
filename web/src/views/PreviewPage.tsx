"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { API_URL } from "@/lib/auth";
import { ProjectSiteView, useProjectHead, type SiteProfile } from "@/components/site/ProjectSiteView";

/** Private preview link (roadmap week 27): the project as buyers will see it — works for drafts, no sign-in. */
export default function PreviewPage({ token }: { token: string }) {
  const [p, setP] = useState<SiteProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/api/preview/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (r) => {
        const b = await r.json().catch(() => ({}));
        if (!r.ok) return setError(b?.error?.message ?? "This preview link doesn't work.");
        setP(b.project);
      })
      .catch(() => setError("Server not reachable. Please try again later."));
  }, [token]);
  useProjectHead(p, useCallback((x: SiteProfile) => `${x.name} — preview`, []));

  if (error) return <div className="grid min-h-screen place-items-center bg-[#0b1416] px-6 text-center text-[15px] text-white/80" data-preview-error>{error}</div>;
  if (!p) return <div className="grid min-h-screen place-items-center bg-[#0b1416] text-[13px] text-white/60">Loading preview…</div>;

  return (
    <ProjectSiteView
      p={p}
      root={{ "data-preview-page": true }}
      banner={
        !p.published && (
          <div className="flex items-center justify-center gap-2 bg-[#f5b301] px-4 py-2 text-[13px] font-semibold text-[#1a1300]" dir="ltr">
            <Eye className="h-4 w-4" /> Private preview — this project is not published yet
          </div>
        )
      }
    />
  );
}
