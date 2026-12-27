"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { Wordmark } from "@/components/ui/Logo";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

type Nav = { id: string; label: string };

/** Top bar: wordmark · section links that follow the scroll · client login. */
export function CompanyNav({ items }: { items: Nav[] }) {
  const [active, setActive] = useState(items[0]?.id ?? "home");
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), {
      rootMargin: "-45% 0px -50% 0px",
    });
    items.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, [items]);
  return (
    <>
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 transition-colors duration-500",
          solid || open ? "bg-[#060708]/80 backdrop-blur-xl" : "bg-gradient-to-b from-black/55 to-transparent"
        )}
      >
        <div className="mx-auto grid h-16 max-w-[1600px] grid-cols-[1fr_auto_1fr] items-center px-5 sm:h-20 sm:px-10">
          <a href="#home" aria-label="Onyx Renders — top" className="w-fit">
            <Wordmark />
          </a>
          <nav className="hidden items-center gap-7 lg:flex xl:gap-9" aria-label="Sections">
            {items.map(({ id, label }) => (
              <a
                key={id}
                href={`#${id}`}
                className={cn(
                  "relative py-2 text-[12px] font-medium tracking-[0.02em] transition-colors",
                  active === id ? "text-white" : "text-white/55 hover:text-white"
                )}
                aria-current={active === id ? "true" : undefined}
              >
                {label}
                <span
                  className={cn(
                    "absolute inset-x-0 -bottom-0.5 mx-auto h-px bg-white transition-all duration-500",
                    active === id ? "w-full" : "w-0"
                  )}
                />
              </a>
            ))}
          </nav>
          <div className="flex items-center justify-end gap-2">
            <Link
              prefetch={false}
              href="/login"
              className="rounded-full border border-white/35 px-4 py-2 text-[12px] font-medium text-white transition hover:bg-white hover:text-black"
            >
              Client login
            </Link>
            <button
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label="Menu"
              className="grid h-9 w-9 place-items-center rounded-full border border-white/35 lg:hidden"
              data-nav-menu
            >
              <span className="relative block h-3 w-4">
                <span className={cn("absolute left-0 top-0 h-px w-4 bg-white transition-all duration-300", open && "top-1.5 rotate-45")} />
                <span
                  className={cn("absolute bottom-0 left-0 h-px w-4 bg-white transition-all duration-300", open && "bottom-1.5 -rotate-45")}
                />
              </span>
            </button>
          </div>
        </div>
      </header>
      <div
        className={cn(
          "fixed inset-x-0 top-16 bottom-0 z-40 bg-[#060708]/97 backdrop-blur-xl transition-opacity duration-300 sm:top-20 lg:hidden",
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
                "border-b border-white/10 py-4 text-[28px] font-semibold tracking-[-0.02em] transition-all duration-500",
                open ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0",
                active === id ? "text-white" : "text-white/55"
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

/**
 * Hero: full-screen film made from our 3D model (fly-in to the sample villa), dark gradient, big headline,
 * subtitle, one call to action and a scroll cue. Phones, data-saver and reduced-motion get a still picture instead.
 */
export function CompanyHero({
  kicker,
  headline,
  subtitle,
  cta,
  video,
  poster,
  mobileImage,
}: {
  kicker: string;
  headline: string[];
  subtitle: string;
  cta: string;
  video: string;
  poster: string;
  mobileImage: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [useVideo, setUseVideo] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const small = window.matchMedia("(max-width: 767px)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    setUseVideo(!small && !calm && !saver);
    const t = setTimeout(() => setShown(true), 60);
    return () => clearTimeout(t);
  }, []);
  return (
    <section id="home" className="relative h-[100svh] min-h-[620px] overflow-hidden bg-black text-white" data-company-hero>
      <picture>
        <source media="(max-width: 767px)" srcSet={mobileImage} />
        <img
          src={poster}
          alt="Sample villa with its gardens, rendered from our 3D model"
          className="absolute inset-0 h-full w-full object-cover"
          fetchPriority="high"
        />
      </picture>
      {useVideo && (
        <video
          ref={ref}
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-opacity duration-1000",
            playing ? "opacity-100" : "opacity-0"
          )}
          src={video}
          poster={poster}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          onPlaying={() => setPlaying(true)}
          aria-hidden
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.55)_0%,rgba(0,0,0,0.15)_35%,rgba(0,0,0,0.35)_65%,rgba(6,7,8,0.95)_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_30%_50%,rgba(0,0,0,0.45),transparent_60%)]" />

      <div className="relative z-10 mx-auto flex h-full max-w-[1600px] flex-col justify-end px-5 pb-28 sm:px-10 sm:pb-32">
        <p
          className={cn(
            "text-[12px] font-medium tracking-[0.04em] text-white/70 transition-all duration-700",
            shown ? "opacity-100" : "translate-y-3 opacity-0"
          )}
        >
          {kicker}
        </p>
        <h1 className="mt-4 max-w-[14ch] text-[clamp(44px,8vw,120px)] font-semibold leading-[0.95] tracking-[-0.035em]">
          {headline.map((line, k) => (
            <span
              key={line}
              className={cn("block transition-all duration-1000 ease-out", shown ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0")}
              style={{ transitionDelay: `${150 + k * 140}ms` }}
            >
              {line}
            </span>
          ))}
        </h1>
        <p
          className={cn(
            "mt-6 max-w-[540px] text-[16px] leading-relaxed text-white/75 transition-all delay-500 duration-1000 sm:text-[18px]",
            shown ? "opacity-100" : "translate-y-4 opacity-0"
          )}
        >
          {subtitle}
        </p>
        <div className={cn("mt-9 transition-all delay-700 duration-1000", shown ? "opacity-100" : "translate-y-4 opacity-0")}>
          <a
            href="#explore"
            onClick={() => track("cta_clicked", { cta: "hero", label: cta })}
            className="group inline-flex items-center gap-3 rounded-full bg-white px-7 py-4 text-[14px] font-medium text-black transition hover:bg-white/85"
          >
            {cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </a>
        </div>
      </div>
      <a
        href="#stats"
        aria-label="Scroll down"
        className="absolute bottom-8 left-1/2 z-10 grid h-11 w-11 -translate-x-1/2 place-items-center rounded-full border border-white/30 text-white/80 transition hover:border-white hover:text-white"
      >
        <ArrowDown className="h-4 w-4 animate-bounce" />
      </a>
    </section>
  );
}
