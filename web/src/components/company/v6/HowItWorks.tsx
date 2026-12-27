"use client";

import { useInView } from "@/lib/useInView";
import { cn } from "@/utils/cn";

type Step = { title: string; text: string; time: string };

/**
 * How it works, drawn as a dimension line across the page: three marks on one line, the time between them written
 * on the line like a measurement. The line draws itself from left to right when it comes into view.
 */
export function HowItWorks({ kicker, title, steps }: { kicker: string; title: string[]; steps: Step[] }) {
  const [ref, inView] = useInView<HTMLDivElement>(0.3);
  return (
    <section id="how" className="scroll-mt-20 bg-white px-5 py-24 sm:px-10 sm:py-32" data-v6-how>
      <div ref={ref} className="mx-auto max-w-[1600px]">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <h2 className="text-[clamp(38px,4.6vw,76px)] font-normal leading-[1.02] tracking-[-0.03em] text-[#0e3035] lg:col-span-8">
            {title.join(" ")}
          </h2>
          <p className="text-[15px] text-[#7d7d7d] lg:col-span-4 lg:text-right">{kicker}</p>
        </div>

        <div className="relative mt-20">
          {/* the line with its end ticks */}
          <div className="absolute left-0 right-0 top-[7px] hidden h-px md:block" aria-hidden>
            <div
              className={cn(
                "h-px origin-left bg-[#114046] transition-transform duration-[1800ms] ease-[cubic-bezier(0.65,0,0.35,1)]",
                inView ? "scale-x-100" : "scale-x-0"
              )}
            />
          </div>
          <ol className="grid gap-12 md:grid-cols-3 md:gap-0">
            {steps.map((s, i) => (
              <li
                key={s.title}
                className={cn(
                  "relative transition-all duration-700 md:pr-10",
                  inView ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
                )}
                style={{ transitionDelay: `${400 + i * 450}ms` }}
                data-how-step
              >
                <span className="relative z-10 block h-[15px] w-[15px] rounded-full border-2 border-[#114046] bg-white" aria-hidden />
                <p className="mt-5 text-[14px] text-[#114046]">{s.time}</p>
                <h3 className="mt-3 text-[clamp(24px,2.2vw,32px)] font-normal tracking-[-0.015em] text-[#0e3035]">
                  <span className="mr-3 text-[#bac3c8]">{i + 1}</span>
                  {s.title}
                </h3>
                <p className="mt-3 max-w-[28em] text-[16px] leading-[1.6] text-[#4b5563]">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
