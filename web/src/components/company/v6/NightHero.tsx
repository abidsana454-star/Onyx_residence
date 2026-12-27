"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/utils/cn";
import { track } from "@/lib/analytics";

type Clip = { mp4: string; webm: string; poster: string };
type Film = { name: string; night: Clip; day?: Clip };
type Mode = "night" | "day";

/*
 * Home hero (v13.1): three short films rendered by us play one after another and loop — living room → bedroom →
 * rooftop pool (about 17 s in all, brisk enough that nobody gets bored). Each starts after the opening sketch, with a
 * soft cross-fade between films. Day / Night switches the same film to the other light at the same moment (films that
 * have both); the choice carries on to the next films. Text sits bottom-left on a soft shade.
 */
export function NightHero({
  kicker,
  headline,
  subtitle,
  cta,
  secondaryCta,
  films,
  facts,
}: {
  kicker: string;
  headline: string[];
  subtitle: string;
  cta: string;
  secondaryCta: string;
  films: Film[];
  facts: { value: string; label: string }[];
}) {
  const vids = useRef<Record<string, HTMLVideoElement | null>>({});
  const [shown, setShown] = useState(false);
  const [started, setStarted] = useState(false);
  const [i, setI] = useState(0);
  const [mode, setMode] = useState<Mode>("night");
  const [progress, setProgress] = useState(0);
  const key = (k: number, m: Mode) => `${k}-${m}`;
  const clipOf = (k: number, m: Mode): Mode => (m === "day" && films[k]?.day ? "day" : "night");
  const cur = clipOf(i, mode);
  const hasDay = !!films[i]?.day;

  const playAt = useCallback((k: number, m: Mode, t = 0) => {
    const v = vids.current[key(k, m)];
    if (!v) return;
    try {
      v.currentTime = t;
    } catch {}
    void v.play().catch(() => {});
  }, []);

  // start after the opening sketch has wiped away
  useEffect(() => {
    const start = () => {
      setShown(true);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      setStarted(true);
      playAt(0, "night");
    };
    window.addEventListener("onyx:intro-done", start);
    const t = setTimeout(start, 5000);
    const first = vids.current[key(0, "night")];
    if (first) {
      const ready = () => window.dispatchEvent(new CustomEvent("onyx:preload", { detail: 1 }));
      if (first.readyState >= 3) ready();
      else first.addEventListener("canplaythrough", ready, { once: true });
    }
    return () => (clearTimeout(t), window.removeEventListener("onyx:intro-done", start));
  }, [playAt]);

  // next film when one ends (loops back to the first)
  const next = () => {
    const n = (i + 1) % films.length;
    setI(n);
    setProgress(0);
    playAt(n, clipOf(n, mode));
  };

  const flip = (m: Mode) => {
    if (m === mode) return;
    const from = vids.current[key(i, cur)];
    const toMode = clipOf(i, m);
    setMode(m);
    track("cta_clicked", { cta: "hero_daynight", label: m });
    if (toMode !== cur) playAt(i, toMode, from?.currentTime ?? 0);
    from && toMode !== cur && setTimeout(() => from.pause(), 700);
  };

  return (
    <section
      id="home"
      className="relative h-[100svh] min-h-[560px] overflow-hidden bg-[#0e3035] text-white"
      data-nav-light
      data-night-hero
      data-film={i}
      data-mode={cur}
      data-started={started ? "1" : "0"}
    >
      {films.map((f, k) =>
        (["night", "day"] as const).map((m) => {
          const c = m === "day" ? f.day : f.night;
          if (!c) return null;
          const active = k === i && m === cur;
          const soon = k === (i + 1) % films.length && m === clipOf(k, mode);
          return (
            <video
              key={key(k, m)}
              ref={(el) => {
                vids.current[key(k, m)] = el;
              }}
              poster={c.poster}
              muted
              playsInline
              preload={active || soon || (k === i && f.day) ? "auto" : "none"}
              onEnded={active ? next : undefined}
              onTimeUpdate={active ? (e) => setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || 6)) : undefined}
              className={cn(
                "absolute inset-0 h-full w-full object-cover transition-opacity duration-700",
                active ? "opacity-100" : "opacity-0"
              )}
              aria-hidden={!active}
              aria-label={active ? `Film: ${f.name}, ${m === "day" ? "by day" : "at night"}` : undefined}
              data-hero-video={key(k, m)}
            >
              <source src={c.mp4} type="video/mp4" />
              <source src={c.webm} type="video/webm" />
            </video>
          );
        })
      )}

      {/* shade for the text */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(14,48,53,0.92)_0%,rgba(14,48,53,0.55)_32%,rgba(14,48,53,0)_62%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-[#0e3035]/60 to-transparent" />

      <div className="absolute inset-x-0 bottom-0 mx-auto max-w-[1600px] px-5 pb-40 sm:px-10 sm:pb-14 sm:pr-28">
        <div className="grid items-end gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-8">
            <p
              className={cn(
                "flex items-center gap-3 text-[14px] text-white/80 transition-all duration-700",
                shown ? "opacity-100" : "translate-y-2 opacity-0"
              )}
            >
              <span className="h-px w-10 bg-white/60" />
              {kicker}
            </p>
            <h1 className="mt-5 text-[clamp(44px,6.8vw,112px)] font-light leading-[0.98] tracking-[-0.035em]" data-hero-headline>
              {headline.map((line, k) => (
                <span key={line} className="block overflow-hidden pb-[0.06em]">
                  <span
                    className={cn(
                      "block transition-transform duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                      shown ? "translate-y-0" : "translate-y-full",
                      k > 0 && "font-medium"
                    )}
                    style={{ transitionDelay: `${200 + k * 140}ms` }}
                  >
                    {line}
                  </span>
                </span>
              ))}
            </h1>
            <p
              className={cn(
                "mt-6 max-w-[560px] text-[17px] leading-[1.6] text-white/80 transition-all delay-500 duration-1000",
                shown ? "opacity-100" : "translate-y-3 opacity-0"
              )}
            >
              {subtitle}
            </p>
            <div className={cn("mt-8 flex flex-wrap gap-3 transition-all delay-700 duration-1000", shown ? "opacity-100" : "translate-y-3 opacity-0")}>
              <a
                href="#visit"
                onClick={() => track("cta_clicked", { cta: "hero", label: cta })}
                className="inline-flex h-[52px] items-center rounded-full bg-[#114046] px-8 text-[15px] font-medium text-white shadow-[0_12px_40px_-10px_rgba(0,0,0,0.6)] ring-1 ring-white/25 transition hover:bg-white hover:text-[#114046]"
                data-hero-cta
              >
                {cta}
              </a>
              <a
                href="#work"
                className="inline-flex h-[52px] items-center rounded-full bg-white/10 px-8 text-[15px] font-medium text-white ring-1 ring-white/40 backdrop-blur-md transition hover:bg-white hover:text-[#114046]"
              >
                {secondaryCta}
              </a>
            </div>
          </div>

          <div className={cn("transition-all delay-1000 duration-1000 lg:col-span-4", shown ? "opacity-100" : "translate-y-3 opacity-0")}>
            <dl className="hidden grid-cols-3 border-t border-white/20 sm:grid">
              {facts.map((f, k) => (
                <div key={f.label} className={cn("pt-4", k > 0 && "border-l border-white/20 pl-4")}>
                  <dt className="sr-only">{f.label}</dt>
                  <dd className="text-[clamp(24px,2.4vw,34px)] font-light tabular-nums leading-none">{f.value}</dd>
                  <dd className="mt-2 text-[13px] text-white/65">{f.label}</dd>
                </div>
              ))}
            </dl>
            {/* which film is playing + day / night */}
            <div className="mt-6 flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p key={i} className="v6-caption-in truncate text-[13px] text-white/80" data-hero-film-name>
                  {String(i + 1).padStart(2, "0")} / {String(films.length).padStart(2, "0")} · {films[i]?.name}
                </p>
                <div className="mt-2 flex gap-1.5" aria-hidden>
                  {films.map((f, k) => (
                    <span key={f.name} className="relative h-[2px] flex-1 overflow-hidden bg-white/20">
                      <span className="absolute inset-y-0 left-0 bg-white" style={{ width: `${k < i ? 100 : k === i ? progress * 100 : 0}%` }} />
                    </span>
                  ))}
                </div>
              </div>
              <div
                className={cn("inline-flex shrink-0 rounded-full bg-white/10 p-1 ring-1 ring-white/25 backdrop-blur-md transition-opacity", hasDay ? "opacity-100" : "opacity-40")}
                role="radiogroup"
                aria-label="Light"
                title={hasDay ? undefined : "Day version for the living room only"}
              >
                {(
                  [
                    ["day", Sun, "Day"],
                    ["night", Moon, "Night"],
                  ] as const
                ).map(([m, Icon, label]) => (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={mode === m}
                    aria-label={label}
                    onClick={() => flip(m)}
                    className={cn("grid h-9 w-9 place-items-center rounded-full transition", mode === m ? "bg-white text-[#114046]" : "text-white/85 hover:text-white")}
                    data-hero-daynight={m}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
