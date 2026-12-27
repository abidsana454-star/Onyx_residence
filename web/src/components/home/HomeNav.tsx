"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Wordmark } from "@/components/ui/Logo";
import { cn } from "@/utils/cn";

const LINKS = [
  ["home", "Home"],
  ["apartments", "Apartments"],
  ["interior", "Interior"],
  ["features", "Features"],
  ["contact", "Contact"],
] as const;

/** Start page v2 top bar: wordmark · centred section links that follow the scroll · 3D map + sign in. */
export function HomeNav() {
  const [active, setActive] = useState<string>("home");
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: "-45% 0px -50% 0px" });
    LINKS.forEach(([id]) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, []);
  return (
    <header className={cn("fixed inset-x-0 top-0 z-50 transition-all duration-500", solid ? "bg-[#070a0b]/75 backdrop-blur-xl" : "bg-gradient-to-b from-black/50 to-transparent")} data-home-nav>
      <div className="mx-auto grid h-16 max-w-[1680px] grid-cols-[1fr_auto_1fr] items-center px-5 sm:h-20 sm:px-10">
        <Link prefetch={false} href="/" aria-label="Onyx Renders — start" className="w-fit">
          <Wordmark />
        </Link>
        <nav className="hidden items-center gap-9 md:flex" aria-label="Sections">
          {LINKS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className={cn("relative py-2 text-[10.5px] font-medium uppercase tracking-[0.34em] transition-colors", active === id ? "text-white" : "text-white/55 hover:text-white")}>
              {label}
              <span className={cn("absolute inset-x-0 -bottom-0.5 mx-auto h-px bg-white transition-all duration-500", active === id ? "w-full" : "w-0")} />
            </a>
          ))}
        </nav>
        <div className="flex items-center justify-end gap-3 sm:gap-5">
          <Link prefetch={false} href="/login" className="rounded-full border border-white/35 px-4 py-2 text-[10.5px] font-medium uppercase tracking-[0.26em] text-white transition hover:bg-white hover:text-[#070a0b]">
            Client login
          </Link>
        </div>
      </div>
    </header>
  );
}
