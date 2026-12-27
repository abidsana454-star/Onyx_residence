"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/utils/cn";

type Item = { id: string; label: string };

/** Website v6 header: white text over the hero film, turns white with teal text once you scroll. Phone: full-screen menu. */
export function Nav({ items }: { items: Item[] }) {
  const [solid, setSolid] = useState(false);
  const [top, setTop] = useState(true);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const onScroll = () => {
      // see-through with white text only while a dark section ([data-nav-light]) is under the header
      const dark = [...document.querySelectorAll<HTMLElement>("[data-nav-light]")].some((el) => {
        const r = el.getBoundingClientRect();
        return r.top <= 40 && r.bottom >= 40;
      });
      setSolid(!dark);
      setTop(window.scrollY < 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), {
      rootMargin: "-45% 0px -50% 0px",
    });
    items.forEach((i) => {
      const el = document.getElementById(i.id);
      if (el) io.observe(el);
    });
    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, [items]);
  const light = !solid && !open; // white text over the film
  return (
    <>
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 transition-all duration-500",
          light || (top && !open) ? "border-b border-transparent bg-transparent" : "border-b border-black/[0.06] bg-white/90 backdrop-blur-xl"
        )}
        data-v6-nav
      >
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-5 sm:h-20 sm:px-10">
          <a href="#home" className="flex flex-col leading-none" aria-label="Onyx Renders — home">
            <span
              className={cn(
                "font-display text-[19px] font-semibold tracking-[0.32em] transition-colors",
                light ? "text-white" : "text-[#114046]"
              )}
            >
              ONYX
            </span>
            <span
              className={cn(
                "mt-[3px] font-display text-[9.5px] font-medium tracking-[0.5em] transition-colors",
                light ? "text-white/70" : "text-[#114046]/70"
              )}
            >
              RENDERS
            </span>
          </a>
          <nav className="hidden items-center gap-8 lg:flex" aria-label="Sections">
            {items.map(({ id, label }) => (
              <a
                key={id}
                href={`#${id}`}
                className={cn(
                  "relative text-[13px] font-medium transition-colors",
                  light ? "text-white/80 hover:text-white" : active === id ? "text-[#114046]" : "text-[#6b7280] hover:text-[#114046]"
                )}
              >
                {label}
                <span
                  className={cn(
                    "absolute -bottom-2 left-0 h-[2px] w-full origin-left rounded-full transition-transform duration-500",
                    light ? "bg-white" : "bg-[#114046]",
                    active === id ? "scale-x-100" : "scale-x-0"
                  )}
                />
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link
              prefetch={false}
              href="/login"
              className={cn(
                "rounded-full px-4 py-2 text-[12px] font-medium transition",
                light
                  ? "border border-white/40 text-white hover:bg-white hover:text-[#114046]"
                  : "bg-[#114046] text-white hover:bg-[#0e3035]"
              )}
            >
              Client login
            </Link>
            <button
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label="Menu"
              className={cn(
                "grid h-9 w-9 place-items-center rounded-full border lg:hidden",
                light ? "border-white/40" : "border-[#114046]/30"
              )}
              data-nav-menu
            >
              <span className="relative block h-3 w-4">
                <span
                  className={cn(
                    "absolute left-0 top-0 h-px w-4 transition-all duration-300",
                    light ? "bg-white" : "bg-[#114046]",
                    open && "top-1.5 rotate-45"
                  )}
                />
                <span
                  className={cn(
                    "absolute bottom-0 left-0 h-px w-4 transition-all duration-300",
                    light ? "bg-white" : "bg-[#114046]",
                    open && "bottom-1.5 -rotate-45"
                  )}
                />
              </span>
            </button>
          </div>
        </div>
      </header>
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 top-16 z-40 bg-white transition-opacity duration-300 sm:top-20 lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      >
        <nav className="flex flex-col px-6 pt-6" aria-label="Sections (menu)">
          {items.map(({ id, label }, k) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={() => setOpen(false)}
              className={cn(
                "border-b border-black/[0.06] py-4 text-[28px] font-semibold tracking-[-0.02em] transition-all duration-500",
                open ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0",
                active === id ? "text-[#114046]" : "text-[#374151]/60"
              )}
              style={{ transitionDelay: open ? `${80 + k * 50}ms` : "0ms" }}
            >
              {label}
            </a>
          ))}
        </nav>
      </div>
    </>
  );
}
