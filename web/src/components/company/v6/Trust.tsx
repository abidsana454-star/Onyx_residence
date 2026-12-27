"use client";

import { useInView } from "@/lib/useInView";
import { useCountUp } from "@/lib/useCountUp";
import { cn } from "@/utils/cn";

type Stat = { value: string; label: string; ring?: number };
type LogoItem = { name: string; src?: string };

/**
 * Studio / trust: the statement line rises word by word with the client count ticking up in Onyx teal, the client
 * logos slide in two rows (pause on hover), then four big numbers count up — retention draws a ring.
 */
export function Trust({
  headline,
  clients,
  logosTitle,
  stats,
  logos,
}: {
  headline: string[];
  clients: number;
  logosTitle: string;
  stats: Stat[];
  logos: LogoItem[];
}) {
  const [ref, inView] = useInView<HTMLHeadingElement>(0.4);
  const [sref, sIn] = useInView<HTMLDivElement>(0.3);
  const count = useCountUp(inView ? String(clients) : "0", 1600);
  let w = 0;
  return (
    <section id="trust" className="relative isolate scroll-mt-20 overflow-hidden bg-[#114046] py-24 text-white sm:py-32" data-v6-trust data-nav-light>
      <div className="pointer-events-none absolute inset-0 -z-10 opacity-60 [background-image:linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
      <h2
        ref={ref}
        className="mx-auto max-w-[1200px] px-5 text-center text-[clamp(30px,4.4vw,64px)] font-light leading-[1.12] tracking-[-0.02em] text-white sm:px-10"
      >
        {headline.map((line, li) => (
          <span key={li} className="block">
            {line.split(" ").map((word, k) => {
              const i = w++;
              const isNum = word.includes("{{clients}}");
              return (
                <span key={k} className="inline-block overflow-hidden pb-[0.1em] align-bottom">
                  <span
                    className={cn(
                      "inline-block transition-all duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                      inView ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"
                    )}
                    style={{ transitionDelay: `${i * 45}ms` }}
                  >
                    {isNum ? (
                      <span className="font-medium tabular-nums text-white" data-trust-count>
                        {word.replace("{{clients}}", count)}
                      </span>
                    ) : (
                      word
                    )}
                    &nbsp;
                  </span>
                </span>
              );
            })}
          </span>
        ))}
      </h2>

      <p className="mt-16 text-center text-[15px] text-white/60">{logosTitle}</p>
      <div className="mt-8 space-y-6">
        {[false, true].map((rev) => {
          const half = rev ? logos.slice(Math.ceil(logos.length / 2)) : logos.slice(0, Math.ceil(logos.length / 2));
          const row = half.length ? half : logos;
          return (
            <div key={String(rev)} className="v6-marquee-wrap v6-fade-x overflow-hidden">
              <div
                className={rev ? "v6-marquee rev" : "v6-marquee"}
                style={{ ["--dur" as string]: rev ? "52s" : "44s" } as React.CSSProperties}
              >
                {[...row, ...row, ...row, ...row].map((l, k) => (
                  <div key={k} className="mx-8 flex h-20 shrink-0 items-center sm:mx-12" aria-hidden={k >= row.length} data-logo>
                    {l.src ? (
                      <img
                        src={l.src}
                        alt={l.name}
                        loading="lazy"
                        className="max-h-14 w-auto max-w-[220px] object-contain opacity-60 transition duration-300 [filter:brightness(0)_invert(1)] hover:opacity-100"
                      />
                    ) : (
                      <span className="text-[13px] font-semibold tracking-[0.18em] text-[#bac3c8]">YOUR LOGO</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div
        ref={sref}
        className="mx-auto mt-20 grid max-w-[1400px] grid-cols-2 gap-y-12 border-t border-white/15 px-5 pt-12 sm:px-10 lg:grid-cols-4"
      >
        {stats.map((s, k) => (
          <StatBlock key={s.label} s={s} on={sIn} delay={k * 140} last={k === stats.length - 1} />
        ))}
      </div>
    </section>
  );
}

function StatBlock({ s, on, delay, last }: { s: Stat; on: boolean; delay: number; last: boolean }) {
  const v = useCountUp(on ? s.value : "0", 1800);
  return (
    <div
      className={cn(
        "relative px-2 transition-opacity duration-1000 sm:px-8",
        on ? "opacity-100" : "opacity-0",
        !last && "lg:border-r lg:border-white/15"
      )}
      style={{ transitionDelay: `${delay}ms` }}
      data-stat
    >
      <span className="block text-[clamp(44px,5vw,80px)] font-light leading-none tracking-[-0.04em] tabular-nums text-white">{v}</span>
      <p className="mt-3 text-[15px] text-white/60">{s.label}</p>
    </div>
  );
}
