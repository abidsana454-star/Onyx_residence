"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Hand, Moon, Sun } from "lucide-react";
import type { TourRoom } from "@/lib/mediaApi";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

const PanoViewer = dynamic(() => import("@/components/viewer/PanoViewer").then((m) => m.PanoViewer), { ssr: false });

/*
 * 360° room (v13): the living room rendered as a full sphere, by day and at night from the same spot. Drag (or swipe)
 * to look around; it turns slowly by itself until touched. The day / night switch keeps you looking the same way.
 * The viewer loads only when the section is near, so the page stays light.
 */
export function Room360({
  title,
  text,
  day,
  night,
  hint,
}: {
  title: string[];
  text: string;
  day: string;
  night: string;
  hint: string;
}) {
  const [mode, setMode] = useState<"night" | "day">("night");
  const [near, setNear] = useState(false);
  const [touched, setTouched] = useState(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setNear(true), io.disconnect()), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const rooms: TourRoom[] = useMemo(
    () => [
      { id: "night", name: "Living room · night", tour: "Onyx Tower", order: 0, startYaw: 0, url: night, links: [] },
      { id: "day", name: "Living room · day", tour: "Onyx Tower", order: 1, startYaw: 0, url: day, links: [] },
    ],
    [day, night]
  );
  const flip = (m: "night" | "day") => {
    setMode(m);
    track("cta_clicked", { cta: "pano_daynight", label: m });
  };
  return (
    <section ref={box} id="tour" className="relative scroll-mt-16 bg-[#0e3035] text-white" data-nav-light data-room360 data-mode={mode}>
      <div className="relative h-[100svh] min-h-[560px] overflow-hidden" onPointerDown={() => setTouched(true)}>
        {near ? (
          <PanoViewer rooms={rooms} startId={mode} keepView autoRotate wheelZoom={false} className="absolute inset-0 h-full w-full [&_[data-room-strip]]:hidden" />
        ) : (
          <img src={night.replace(".jpg", "-preview.jpg")} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[22rem] bg-gradient-to-b from-[#0e3035]/95 via-[#0e3035]/70 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-[#0e3035]/90 to-transparent" />

        <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto max-w-[1600px] px-5 pt-24 sm:px-10 sm:pt-28">
          <h2 className="text-[clamp(36px,5vw,80px)] font-light leading-[1] tracking-[-0.03em]">
            {title.map((l, k) => (
              <span key={l} className={cn("block", k > 0 && "font-medium")}>
                {l}
              </span>
            ))}
          </h2>
          <p className="mt-4 max-w-[480px] text-[16px] leading-relaxed text-white/75">{text}</p>
        </div>

        <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-[1600px] flex-wrap items-end justify-between gap-6 px-5 pb-40 sm:px-10 sm:pb-12 sm:pr-28">
          <div
            className={cn(
              "pointer-events-none flex items-center gap-3 text-[14px] text-white/85 transition-opacity duration-700",
              touched ? "opacity-0" : "opacity-100"
            )}
          >
            <span className="grid h-10 w-10 place-items-center rounded-full bg-white/15 backdrop-blur">
              <Hand className="v6-drag-hint h-4 w-4" />
            </span>
            {hint}
          </div>
          <div className="inline-flex rounded-full bg-white/10 p-1 ring-1 ring-white/25 backdrop-blur-md" role="radiogroup" aria-label="Time of day">
            {(
              [
                ["day", "Day", Sun],
                ["night", "Night", Moon],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                role="radio"
                aria-checked={mode === id}
                onClick={() => flip(id)}
                className={cn(
                  "inline-flex h-11 items-center gap-2 rounded-full px-5 text-[14px] font-medium transition",
                  mode === id ? "bg-white text-[#114046]" : "text-white/85 hover:text-white"
                )}
                data-daynight={id}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
