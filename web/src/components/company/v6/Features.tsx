"use client";

import { useState } from "react";
import { RevealTitle } from "../Reveal";
import { Dim } from "./Dim";
import { cn } from "@/utils/cn";

type Feature = { title: string; text: string; points: string[]; image: string; who: string };

/**
 * What you get after login: a list of the platform's parts on the left; choosing one shows its real screen on the
 * right, in a window frame. Text in content/company.json → v6.features.
 */
export function Features({ kicker, title, items }: { kicker: string; title: string[]; items: Feature[] }) {
  const [k, setK] = useState(0);
  const f = items[k];
  return (
    <section id="features" className="scroll-mt-20 bg-[#f9fafb] px-5 py-24 sm:px-10 sm:py-32" data-v6-features>
      <div className="mx-auto max-w-[1600px]">
        <Dim label={kicker} />
        <RevealTitle
          lines={title}
          className="mt-10 max-w-[16ch] text-[clamp(38px,4.6vw,76px)] font-normal leading-[1.02] tracking-[-0.03em] text-[#0e3035]"
        />
        <div className="mt-14 grid gap-10 lg:grid-cols-12">
          <ul className="border-t border-[#0e3035]/15 lg:col-span-4" role="tablist" aria-label="Platform features">
            {items.map((it, i) => (
              <li key={it.title} className="border-b border-[#0e3035]/15">
                <button
                  role="tab"
                  aria-selected={i === k}
                  onClick={() => setK(i)}
                  onMouseEnter={() => setK(i)}
                  className="w-full py-5 text-left"
                  data-feature={i}
                >
                  <span
                    className={cn(
                      "block text-[22px] tracking-[-0.01em] transition-colors",
                      i === k ? "text-[#114046]" : "text-[#0e3035]/55 hover:text-[#0e3035]"
                    )}
                  >
                    {it.title}
                  </span>
                  <span
                    className={cn(
                      "grid transition-all duration-500",
                      i === k ? "mt-2 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                    )}
                  >
                    <span className="overflow-hidden">
                      <span className="block text-[15px] leading-[1.55] text-[#4b5563]">{it.text}</span>
                      <span className="mt-2 block text-[14px] text-[#7d7d7d]">For {it.who}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="lg:col-span-8">
            <div className="overflow-hidden rounded-[14px] bg-[#0b1416] shadow-[0_50px_100px_-50px_rgba(14,48,53,0.6)] ring-1 ring-black/15">
              <div className="flex items-center gap-1.5 border-b border-white/10 bg-[#121c1e] px-4 py-2.5" aria-hidden>
                <i className="h-2.5 w-2.5 rounded-full bg-white/25" />
                <i className="h-2.5 w-2.5 rounded-full bg-white/25" />
                <i className="h-2.5 w-2.5 rounded-full bg-white/25" />
              </div>
              <div className="relative aspect-[16/10]">
                {items.map((it, i) => (
                  <img
                    key={it.image + i}
                    src={it.image}
                    alt={i === k ? `${it.title} — screen of the Onyx platform` : ""}
                    aria-hidden={i !== k}
                    loading="lazy"
                    className={cn(
                      "absolute inset-0 h-full w-full object-cover object-top transition-all duration-700",
                      i === k ? "scale-100 opacity-100" : "scale-[1.02] opacity-0"
                    )}
                  />
                ))}
              </div>
            </div>
            <ul className="mt-6 flex flex-wrap gap-2">
              {f.points.map((p) => (
                <li key={p} className="rounded-full bg-white px-4 py-2 text-[14px] text-[#374151] ring-1 ring-[#0e3035]/10">
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
