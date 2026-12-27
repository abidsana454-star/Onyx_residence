"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";

/** sessionStorage key: the unit list (with its filters) the buyer came from — set by every link into a unit page. */
export const BACK_KEY = "onyx.backToUnits";

/** Remember the current list address (path + filters) before opening a unit page. */
export function rememberListForBack() {
  try {
    sessionStorage.setItem(BACK_KEY, window.location.pathname + window.location.search);
  } catch {
    /* private mode — the link falls back to /units */
  }
}

/**
 * "Back to all units" (P5 day 99): returns to the list exactly as it was — same page and the same filters in the
 * URL (day 81 keeps filters in the address). Falls back to /units when the page was opened directly.
 */
export function BackToUnits({ className }: { className?: string }) {
  const [href, setHref] = useState("/units");
  useEffect(() => {
    try {
      const v = sessionStorage.getItem(BACK_KEY);
      if (v && v.startsWith("/") && !v.startsWith("//")) setHref(v);
    } catch {
      /* ignore */
    }
  }, []);
  return (
    <Link href={href} className={className} data-back-to-units data-href={href}>
      <ArrowLeft className="h-4 w-4" /> Back to all units
    </Link>
  );
}

/** Mount on list pages: remembers the list (with filters) so the unit page can return to it. */
export function RememberList() {
  useEffect(() => {
    rememberListForBack();
    const onPop = () => rememberListForBack();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return null;
}
