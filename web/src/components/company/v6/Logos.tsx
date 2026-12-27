"use client";

import { Reveal } from "../Reveal";

type LogoItem = { name: string; src?: string };

/**
 * "Trusted by" logo strip: two rows sliding in opposite directions (pause on hover). Logos come from
 * content/company.json → v6.logos.items ({ name, src }). Until real logos are added, empty slots are shown.
 */
export function Logos({ title, items }: { title: string; items: LogoItem[] }) {
  const list: LogoItem[] = items.length ? items : Array.from({ length: 8 }, (_, k) => ({ name: `Logo ${k + 1}` }));
  const placeholder = !items.length;
  const row = (rev: boolean) => (
    <div className="v6-marquee-wrap v6-fade-x overflow-hidden py-3">
      <div className={rev ? "v6-marquee rev" : "v6-marquee"} style={{ ["--dur" as string]: rev ? "46s" : "38s" } as React.CSSProperties}>
        {[...list, ...list].map((l, k) => (
          <div
            key={k}
            className="mx-3 flex h-20 w-48 shrink-0 items-center justify-center rounded-2xl border border-black/[0.06] bg-white px-6 sm:mx-4 sm:w-56"
            data-logo
            aria-hidden={k >= list.length}
          >
            {l.src ? (
              <img
                src={l.src}
                alt={l.name}
                loading="lazy"
                className="max-h-10 w-auto max-w-full object-contain opacity-70 grayscale transition hover:opacity-100 hover:grayscale-0"
              />
            ) : (
              <span
                className={
                  placeholder ? "text-[12px] font-medium tracking-[0.18em] text-[#bac3c8]" : "text-[15px] font-semibold text-[#7d7d7d]"
                }
              >
                {placeholder ? "YOUR LOGO" : l.name}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <section className="border-b border-black/[0.06] bg-[#f9fafb] py-16 sm:py-20" data-v6-logos>
      <Reveal>
        <p className="px-5 text-center text-[13px] font-medium text-[#6b7280]">{title}</p>
      </Reveal>
      <div className="mt-8">
        {row(false)}
        {row(true)}
      </div>
    </section>
  );
}
