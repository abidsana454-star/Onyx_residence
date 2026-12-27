"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/utils/cn";

export type InteriorShot = { src: string; thumb: string; title: string; caption?: string };

/** Interior of the demo villa on the Masterplan (the rooms already used in the villa story). */
export const DEMO_VILLA_INTERIOR: InteriorShot[] = [
  ["foyer", "Foyer", "Double-height entrance"],
  ["living", "Living room", "Glass to the garden"],
  ["lounge", "Family lounge", "Open-plan seating"],
  ["dining", "Dining", "Seats ten"],
  ["kitchen", "Kitchen", "Island and breakfast bar"],
  ["games", "Games room", "Lower level"],
  ["pool", "Courtyard pool", "At the heart of the house"],
  ["garden", "Garden terrace", "Outdoor living"],
].map(([slug, title, caption]) => ({ src: `/renders/villa/${slug}.webp`, thumb: `/renders/villa/${slug}-960.webp`, title, caption }));

/**
 * Full-screen interior viewer: one room at a time, arrows / ← → keys, and a strip of all rooms.
 * Opened from the "Interior" button on the Masterplan (demo villa) and on the Onyx Villa project.
 */
export function InteriorDialog({ title, shots, onClose }: { title: string; shots: InteriorShot[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const n = shots.length;
  const go = useCallback((d: number) => setI((x) => (x + d + n) % n), [n]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [go, onClose]);
  useEffect(() => {
    new Image().src = shots[(i + 1) % n].src;
  }, [i, n, shots]);

  const s = shots[i];
  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex flex-col bg-black text-white"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} — interior`}
      data-interior-dialog
    >
      <div className="flex items-center justify-between gap-3 px-5 py-3">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.3em] text-white/60">Interior · {title}</p>
          <p className="truncate font-serif text-[22px]">
            {s.title}{" "}
            <span className="font-sans text-[13px] text-white/55">
              {i + 1} / {n}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close interior"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- render */}
        <img key={s.src} src={s.src} alt={s.title} className="max-h-full max-w-full animate-rise rounded-lg object-contain" />
        <button
          type="button"
          onClick={() => go(-1)}
          aria-label="Previous room"
          className="absolute left-4 grid h-12 w-12 place-items-center rounded-full bg-white/90 text-[#114046] hover:bg-white"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button
          type="button"
          onClick={() => go(1)}
          aria-label="Next room"
          className="absolute right-4 grid h-12 w-12 place-items-center rounded-full bg-white/90 text-[#114046] hover:bg-white"
          data-interior-next
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>
      {s.caption && <p className="pt-2 text-center text-[13px] text-white/70">{s.caption}</p>}
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-5 py-3">
        {shots.map((x, k) => (
          <button
            key={x.src}
            type="button"
            onClick={() => setI(k)}
            className={cn(
              "relative h-16 w-28 shrink-0 overflow-hidden rounded-md ring-2 transition",
              k === i ? "ring-[#ffb347]" : "opacity-60 ring-transparent hover:opacity-100"
            )}
            aria-label={x.title}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- thumbnail */}
            <img src={x.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
          </button>
        ))}
      </div>
    </div>,
    document.body
  );
}
