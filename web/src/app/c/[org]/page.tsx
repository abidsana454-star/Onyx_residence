"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { fetchPublicOrg, setPublicOrg } from "@/lib/publicOrg";

/**
 * A company's public link: /c/<company-slug>.
 * Remembers the company in this browser and opens the explorer, which then lists only that company's PUBLIC projects.
 */
export default function CompanyLinkPage() {
  const params = useParams<{ org: string }>();
  const slug = String(params?.org ?? "").toLowerCase();
  const [state, setState] = useState<"loading" | "missing">("loading");
  const [name, setName] = useState("");

  useEffect(() => {
    let alive = true;
    fetchPublicOrg(slug).then((org) => {
      if (!alive) return;
      if (!org) return setState("missing");
      setName(org.name);
      setPublicOrg(org.slug);
      // full reload so every page loads this company's project list
      window.location.replace("/masterplan");
    });
    return () => {
      alive = false;
    };
  }, [slug]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#0b1214] px-4 text-center text-white" data-company-link={state}>
      {state === "loading" ? (
        <>
          <p className="text-[11px] uppercase tracking-[0.4em] text-white/60">Opening</p>
          <h1 className="font-serif text-[32px]">{name || "…"}</h1>
        </>
      ) : (
        <>
          <h1 className="font-serif text-[32px]">Link not found</h1>
          <p className="max-w-sm text-[14px] text-white/70">This company link doesn&apos;t exist or was changed. Please ask the sales team for the correct link.</p>
        </>
      )}
    </main>
  );
}
