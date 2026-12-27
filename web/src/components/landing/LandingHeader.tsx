"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Wordmark } from "@/components/ui/Logo";
import { cn } from "@/utils/cn";

/** Start page top bar: transparent over the hero, a frosted bar once you scroll (Pyzhevsky-style 3-part layout). */
export function LandingHeader() {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const link = "text-[11px] font-semibold uppercase tracking-[0.32em] text-white/80 transition-colors hover:text-white";
  return (
    <header className={cn("fixed inset-x-0 top-0 z-50 transition-colors duration-500", solid ? "border-b border-white/10 bg-[#061214]/80 backdrop-blur-md" : "bg-transparent")}>
      <div className="mx-auto grid h-16 max-w-[1600px] grid-cols-[1fr_auto_1fr] items-center px-4 sm:h-20 sm:px-8">
        <div className="flex items-center gap-4">
          <Link prefetch={false} href="/masterplan" className="grid h-10 w-14 place-items-center rounded-md border border-white/40 hover:border-white" aria-label="Open the explorer">
            <span className="block h-px w-6 bg-white shadow-[0_-5px_0_#fff,0_5px_0_#fff]" />
          </Link>
          <Link prefetch={false} href="/units" className={cn(link, "hidden md:inline")}>
            Select an apartment
          </Link>
        </div>
        <Link prefetch={false} href="/" aria-label="Onyx Renders — start">
          <Wordmark />
        </Link>
        <div className="flex items-center justify-end gap-5">
          <Link prefetch={false} href="/masterplan" className={cn(link, "hidden sm:inline")}>
            3D area map
          </Link>
          <Link prefetch={false} href="/login" className="rounded-full border border-white/40 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-white hover:bg-white hover:text-[#061214]">
            Sign in
          </Link>
        </div>
      </div>
    </header>
  );
}
