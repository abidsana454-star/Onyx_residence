"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Pause, Play } from "lucide-react";
import { brand, project } from "@/config/brand";
import { Logo } from "@/components/ui/Logo";

/* Background film — slow cut of the studio renders (forest house + Project Tommy), web/public/v7. Poster shows until it plays. */
const FILM = { src: "/v7/login-bg.mp4", mobileSrc: "/v7/login-bg.mp4", poster: "/v7/login-bg.jpg" };

/**
 * Sign-in / sign-up — full-screen film of the studio renders behind a dark card (Dec 2026, client pick).
 * Calm on purpose: one slow film, one soft fade-up. After a successful sign-in the card turns like a page
 * (`turning`) and shows the cream admin sheet underneath before the dashboard opens.
 */
export function AuthShell({ children, turning = false }: { children: ReactNode; turning?: boolean }) {
  const year = new Date().getFullYear();
  const ref = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(true);

  // pick the phone or desktop cut after mount; skip the film for "reduce motion" users (poster only)
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setPlaying(false);
    setSrc(window.innerWidth < 768 ? FILM.mobileSrc : FILM.src);
  }, []);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    else {
      v.pause();
      setPlaying(false);
    }
  };

  return (
    <div className="h-app relative overflow-hidden bg-[#040b0c]">
      {/* ── film ─────────────────────────────────────────── */}
      <div className="auth-film absolute inset-0" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- poster under the video */}
        <img src={FILM.poster} alt="" className="absolute inset-0 h-full w-full object-cover" />
        {src && (
          <video
            ref={ref}
            src={src}
            poster={FILM.poster}
            className="absolute inset-0 h-full w-full object-cover"
            autoPlay
            muted
            loop
            playsInline
            onError={() => setPlaying(false)}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#040b0c]/80 via-[#040b0c]/35 to-[#040b0c]/55" />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#040b0c]/90 to-transparent" />
      </div>

      <div className="relative grid h-full overflow-y-auto lg:grid-cols-[1.1fr_1fr]">
        {/* ── words (desktop) ─────────────────────────────── */}
        <aside className="hidden flex-col justify-end p-12 lg:flex xl:p-16" data-auth-brand>
          <p className="eyebrow auth-in text-accent-300" style={{ animationDelay: "0.3s" }}>
            {project.clientName || brand.name} · {project.city}
          </p>
          <h2 className="auth-in mt-4 max-w-xl font-serif text-[clamp(40px,4.4vw,68px)] leading-[1.02] text-white" style={{ animationDelay: "0.45s" }}>
            Sell property
            <br />
            <span className="italic text-white/70">in three dimensions.</span>
          </h2>
          <p className="auth-in mt-5 max-w-md text-[15px] leading-relaxed text-white/65" style={{ animationDelay: "0.6s" }}>
            Real-time inventory, immersive 3D and a lead pipeline your team can act on.
          </p>
          <div className="auth-in mt-12 flex items-center gap-6" style={{ animationDelay: "0.75s" }}>
            <Link href="/masterplan" className="group inline-flex items-center gap-3 text-[13px] font-semibold uppercase tracking-[0.2em] text-white" data-area-map>
              3D area map
              <span className="grid h-9 w-9 place-items-center rounded-full border border-white/30 transition group-hover:border-white group-hover:bg-white group-hover:text-[#061214]">
                <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
            <span className="h-px w-10 bg-white/25" />
            <p className="text-[12px] text-white/45">© {year} {brand.name}</p>
          </div>
        </aside>

        {/* ── glass card ──────────────────────────────────── */}
        <main className="flex items-center justify-center px-5 py-10 sm:px-10">
          <div className={"auth-book w-full max-w-[440px]" + (turning ? " is-turning" : "")} data-auth-book>
            {/* the cream admin sheet that the card reveals when it turns */}
            <div className="auth-under" aria-hidden="true">
              <Logo variant="dark" className="[&>img]:h-11" />
              <p>Opening your dashboard…</p>
            </div>
            <div
              className="auth-in auth-page w-full rounded-[28px] border border-white/10 bg-[#0b1214]/90 p-7 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)] backdrop-blur-md sm:p-10"
              style={{ animationDelay: "0.2s" }}
            >
              <Logo className="[&>img]:h-11 sm:[&>img]:h-12" />
              {children}
            </div>
          </div>
        </main>
      </div>

      {src && (
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause background film" : "Play background film"}
          className="absolute bottom-5 left-5 grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-black/30 text-white/80 backdrop-blur hover:text-white lg:bottom-auto lg:left-auto lg:right-5 lg:top-5"
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  );
}

/** Shared input style for the auth forms — quiet hairline fields. */
export const authField =
  "h-12 w-full rounded-xl border border-white/12 bg-white/[0.03] pl-11 pr-3.5 text-[15px] text-white placeholder:text-white/40 transition-colors hover:border-white/25 focus:border-accent-400 focus:bg-white/[0.05] focus:outline-none focus:ring-4 focus:ring-accent-400/15";

/** Primary auth button — white pill with spaced capitals on the dark card. */
export const authButton =
  "group inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-[12px] font-semibold uppercase tracking-[0.24em] text-[#0b1214] transition hover:bg-white/90 disabled:opacity-60";
