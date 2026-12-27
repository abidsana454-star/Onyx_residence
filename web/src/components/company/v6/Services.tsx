"use client";

import { useEffect, useRef, useState } from "react";
import { RevealTitle } from "../Reveal";
import { Dim } from "./Dim";
import { ServiceArt } from "./ServiceArt";
import { cn } from "@/utils/cn";

type Service = { icon: string; title: string; text: string; points: string[]; image?: string; art?: string };

/**
 * Services as a drawing schedule: one row per service, separated by hairlines — name, what it is, what you get.
 * Hovering (or focusing) a row draws that service as a line drawing in a frame that follows the list.
 */
export function Services({ kicker, title, intro, items }: { kicker: string; title: string[]; intro?: string; items: Service[] }) {
  const [on, setOn] = useState<number | null>(null);
  const [auto, setAuto] = useState(0);
  const box = useRef<HTMLUListElement>(null);
  // while nobody is pointing at a row, the preview walks through the services by itself (only when on screen)
  useEffect(() => {
    if (on !== null || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let vis = false;
    const io = new IntersectionObserver(([e]) => (vis = e.isIntersecting), { threshold: 0.3 });
    if (box.current) io.observe(box.current);
    const t = setInterval(() => vis && setAuto((a) => (a + 1) % items.length), 3200);
    return () => (clearInterval(t), io.disconnect());
  }, [on, items.length]);
  const shown = on ?? auto;
  return (
    <section id="services" className="scroll-mt-20 bg-white px-5 py-24 sm:px-10 sm:py-32" data-v6-services>
      <div className="mx-auto max-w-[1600px]">
        <Dim label={kicker} />
        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          <RevealTitle
            lines={title}
            className="text-[clamp(38px,4.6vw,76px)] font-normal leading-[1.02] tracking-[-0.03em] text-[#0e3035] lg:col-span-7"
          />
          {intro && <p className="max-w-[34em] self-end text-[17px] leading-[1.6] text-[#4b5563] lg:col-span-5">{intro}</p>}
        </div>

        <div className="mt-16 grid gap-10 lg:grid-cols-12">
          <ul ref={box} className="border-t border-[#0e3035]/15 lg:col-span-7" onMouseLeave={() => setOn(null)}>
            {items.map((s, k) => (
              <li key={s.title} className="border-b border-[#0e3035]/15" data-service>
                <button
                  onMouseEnter={() => setOn(k)}
                  onFocus={() => setOn(k)}
                  className={cn(
                    "grid w-full gap-3 py-7 text-left transition-colors duration-300 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)] sm:gap-8",
                    shown === k ? "text-[#114046]" : "text-[#0e3035]/70"
                  )}
                  aria-describedby={`svc-${k}`}
                >
                  <span className="flex items-baseline gap-4">
                    <span
                      className={cn(
                        "text-[clamp(24px,2.3vw,34px)] font-normal tracking-[-0.02em] transition-transform duration-500",
                        shown === k && "translate-x-3 font-medium"
                      )}
                    >
                      {s.title}
                    </span>
                  </span>
                  <span id={`svc-${k}`} className="block">
                    <span className="block text-[16px] leading-[1.55] text-[#4b5563]">{s.text}</span>
                    <span className="mt-3 block text-[14px] text-[#7d7d7d]">{s.points.join(", ")}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className="relative hidden lg:col-span-5 lg:block">
            <div
              className="sticky top-28 aspect-[4/5] overflow-hidden rounded-[24px] bg-[#114046] text-white shadow-[0_40px_80px_-40px_rgba(14,48,53,0.6)] [background-image:linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:32px_32px]"
              aria-hidden
              data-service-preview
              data-shown={shown}
            >
              {items.map((it, k) =>
                it.image ? (
                  <img
                    key={it.title}
                    src={it.image}
                    alt=""
                    loading="lazy"
                    className={cn(
                      "absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                      k === shown ? "scale-100 opacity-100" : "scale-[1.08] opacity-0"
                    )}
                  />
                ) : null
              )}
              {!items[shown]?.image && (
                <div key={shown} className="absolute inset-10 bottom-24 text-white">
                  <ServiceArt kind={items[shown]?.art ?? "drafting"} />
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0e3035]/90 to-transparent p-7 pt-20">
                <p key={shown} className="v6-caption-in text-[22px] font-normal">{items[shown]?.title}</p>
                <div className="mt-4 flex gap-1.5">
                  {items.map((it, k) => (
                    <span key={it.title} className={cn("h-[2px] flex-1 transition-colors duration-500", k === shown ? "bg-white" : "bg-white/25")} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
