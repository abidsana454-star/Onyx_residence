"use client";

import { useEffect, useRef, useState } from "react";
import { Activity, Building2, Rotate3d } from "lucide-react";
import { cn } from "@/utils/cn";

const ICONS = { building: Building2, rotate: Rotate3d, pulse: Activity } as const;

/** Three short facts under the hero — minimal icons, small clean text, a soft fade-in. */
export function StatsStrip({ stats }: { stats: { icon: string; value: string; label: string }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <section id="stats" className="bg-[#060708] text-white" aria-label="Key facts">
      <div ref={ref} className="mx-auto grid max-w-[1600px] gap-px px-5 py-14 sm:grid-cols-3 sm:px-10 sm:py-20">
        {stats.map((s, k) => {
          const Icon = ICONS[s.icon as keyof typeof ICONS] ?? Building2;
          return (
            <div key={s.label} className={cn("flex items-center gap-5 border-white/10 py-5 transition-all duration-1000 sm:border-l sm:px-8 sm:first:border-l-0 sm:first:pl-0", seen ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0")} style={{ transitionDelay: `${k * 150}ms` }}>
              <Icon className="h-5 w-5 shrink-0 text-white/50" strokeWidth={1.5} aria-hidden />
              <div>
                <p className="text-[34px] font-semibold leading-none tracking-[-0.03em]">{s.value}</p>
                <p className="mt-2 text-[13px] text-white/55">{s.label}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
