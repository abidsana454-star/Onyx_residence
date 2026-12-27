"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Armchair, X } from "lucide-react";
import { fetchProjectMedia, tourForUnit, type Tour } from "@/lib/mediaApi";
import dynamic from "next/dynamic";
const PanoViewer = dynamic(() => import("@/components/viewer/PanoViewer").then((m) => m.PanoViewer), { ssr: false });
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

/** Full-screen pop-up with the 360° rooms of one tour. */
export function InteriorTourDialog({ tour, title, onClose }: { tour: Tour; title: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  // portal → above every page header / stacking context
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex flex-col bg-black" role="dialog" aria-modal="true" aria-label={title} data-interior-tour>
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.3em] text-white/60">Interior tour · {tour.name}</p>
          <p className="truncate font-serif text-[20px]">{title}</p>
        </div>
        <button onClick={onClose} aria-label="Close tour" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
          <X className="h-5 w-5" />
        </button>
      </div>
      <PanoViewer rooms={tour.rooms} className="min-h-0 flex-1" />
      <p className="px-4 py-2 text-center text-[11px] text-white/50">Drag to look around · scroll or pinch to zoom · tap an arrow to walk to the next room. Furniture shown is a design suggestion.</p>
    </div>,
    document.body
  );
}

/**
 * "Interior tour" button for a unit. Shown only when the project has 360° rooms for this unit's type
 * ("2 Bed" for 2-room units, or a tour for all units). Pass `tours` if they are already loaded.
 */
export function InteriorTourButton({
  slug,
  unit,
  tours: given,
  className,
  variant = "outline",
}: {
  slug: string;
  unit: { code: string; rooms: number; type?: string | null; building?: string };
  tours?: Tour[] | null;
  className?: string;
  variant?: "outline" | "solid";
}) {
  const [tours, setTours] = useState<Tour[] | null>(given ?? null);
  const [open, setOpen] = useState<Tour | null>(null);
  useEffect(() => {
    if (given !== undefined) return setTours(given);
    let alive = true;
    fetchProjectMedia(slug).then((m) => alive && setTours(m?.tours ?? []));
    return () => {
      alive = false;
    };
  }, [slug, given]);
  const tour = tours ? tourForUnit(tours, unit) : null;
  if (!tour) return null;

  const start = async () => {
    // links expire → fetch fresh ones when opening (unless they were just loaded by the caller)
    let t = tour;
    if (given === undefined) {
      const fresh = await fetchProjectMedia(slug);
      t = (fresh && tourForUnit(fresh.tours, unit)) || tour;
    }
    track("interior_tour_opened", { unit_code: unit.code, tour: t.name, rooms: t.rooms.length });
    setOpen(t);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => void start()}
        data-interior-button
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-semibold transition-colors",
          variant === "solid" ? "bg-accent-600 text-white hover:bg-accent-700" : "border border-line bg-surface text-ink-800 hover:border-ink-300",
          className
        )}
      >
        <Armchair className="h-4 w-4" /> Interior tour <span className="font-normal opacity-70">· {tour.rooms.length} rooms</span>
      </button>
      {open && <InteriorTourDialog tour={open} title={`Unit ${unit.code}`} onClose={() => setOpen(null)} />}
    </>
  );
}
