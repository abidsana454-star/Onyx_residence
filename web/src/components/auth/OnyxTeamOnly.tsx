"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { apiFetch, getToken } from "@/lib/auth";
import { fetchMyOrg } from "@/lib/publicOrg";

/**
 * Privacy for the clients' bundled projects (Magnolia Trace, Onyx Villa): their pages open only for the Onyx team
 * (SUPER_ADMIN or a member of the home company). Everyone else — guests and other companies — sees a lock screen.
 * Note: this hides the page; the pictures / model under /public can still be fetched by someone who knows the file
 * address — for full privacy upload client files through the admin panel (per-company storage).
 */
export function OnyxTeamOnly({ children, name }: { children: ReactNode; name: string }) {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    if (!getToken()) return setOk(false);
    const home = process.env.NEXT_PUBLIC_HOME_ORG ?? "onyx-renders";
    Promise.all([
      apiFetch("/api/auth/me").then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<{ user?: { role?: string } } | null>,
      fetchMyOrg(),
    ]).then(([me, org]) => setOk(me?.user?.role === "SUPER_ADMIN" || (!!me?.user && org?.slug === home)));
  }, []);

  if (ok === null) return <div className="grid min-h-dvh place-items-center bg-canvas text-[13px] text-ink-500">Checking access…</div>;
  if (!ok)
    return (
      <main className="grid min-h-dvh place-items-center bg-canvas px-6 text-center" data-private-project>
        <div className="max-w-sm">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-surface ring-1 ring-line"><Lock className="h-6 w-6 text-accent-300" /></span>
          <h1 className="mt-5 font-serif text-[28px] text-ink-950">Private project</h1>
          <p className="mt-2 text-[14px] text-ink-600">{name} is a client project. Only the Onyx Renders team can open this page.</p>
          <a href={`/login?next=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname : "/")}`} className="mt-6 inline-flex rounded-full bg-accent-600 px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-accent-700">
            Sign in
          </a>
        </div>
      </main>
    );
  return <>{children}</>;
}
