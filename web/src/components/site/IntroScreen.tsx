"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { fontCss, onColor, type SiteProfile } from "@/components/site/ProjectSiteView";
import type { Intro } from "@/lib/site";

/**
 * Optional intro screen per project (P8 week 28): logo, tagline and an Enter button over the hero picture.
 * Shown once per visit (sessionStorage); Esc / Enter key also close it. `preview` = inside the admin panel.
 */
export function IntroScreen({ p, intro, onEnter, preview = false }: { p: SiteProfile; intro: Intro; onEnter?: () => void; preview?: boolean }) {
  const [leaving, setLeaving] = useState(false);
  const b = p.branding;
  const img = intro.imageUrl || p.heroImageUrl;
  const enter = () => {
    if (preview) return;
    setLeaving(true);
    window.setTimeout(() => onEnter?.(), 650);
  };
  useEffect(() => {
    if (preview) return;
    const k = (e: KeyboardEvent) => (e.key === "Escape" || e.key === "Enter") && enter();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  return (
    <div
      className={`${preview ? "absolute" : "fixed"} inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-6 text-center transition-all duration-700 ${leaving ? "pointer-events-none scale-105 opacity-0" : "opacity-100"}`}
      style={{ background: b.primaryColor, color: "#fff", fontFamily: fontCss(p, b.bodyFont) }}
      role="dialog"
      aria-modal={!preview}
      aria-label={`${p.name} — welcome`}
      data-intro-screen
    >
      {img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="absolute inset-0 h-full w-full animate-[heroZoom_18s_ease-out_both] object-cover" />
      )}
      <div className="absolute inset-0" style={{ background: img ? "radial-gradient(70% 60% at 50% 50%, rgba(0,0,0,.35), rgba(0,0,0,.72))" : `linear-gradient(160deg, ${b.primaryColor}, ${b.accentColor}55)` }} />
      <div className="relative flex flex-col items-center">
        {b.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.logoUrl} alt={p.name} className={`intro-rise ${preview ? "max-h-12 max-w-[140px]" : "max-h-24 max-w-[260px]"} object-contain drop-shadow-[0_4px_24px_rgba(0,0,0,.5)]`} />
        ) : (
          <p className="intro-rise text-[11px] font-semibold uppercase tracking-[0.5em] text-white/75">{p.city}</p>
        )}
        <h1 className={`intro-rise ${preview ? "mt-3 text-[30px]" : "mt-6 text-[clamp(36px,7vw,84px)]"} leading-[1.02] [animation-delay:120ms] [text-shadow:0_2px_30px_rgba(0,0,0,.45)]`} style={{ fontFamily: fontCss(p, b.headingFont) }}>
          {p.name}
        </h1>
        {(intro.tagline || p.tagline) && <p className={`intro-rise ${preview ? "mt-2 text-[13px]" : "mt-4 text-[17px]"} max-w-xl text-white/85 [animation-delay:240ms]`}>{intro.tagline || p.tagline}</p>}
        <button
          type="button"
          onClick={enter}
          className={`intro-rise ${preview ? "mt-5 px-5 py-2.5 text-[11px]" : "mt-10 px-8 py-4 text-[13px]"} inline-flex items-center gap-2 rounded-full font-semibold uppercase tracking-[0.22em] shadow-lg transition-transform [animation-delay:380ms] hover:scale-[1.03]`}
          style={{ background: b.accentColor, color: onColor(b.accentColor) }}
          data-intro-enter
        >
          {intro.buttonLabel || "Enter"} <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
