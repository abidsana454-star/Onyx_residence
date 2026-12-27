"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Move3d } from "lucide-react";
import type { TourRoom } from "@/lib/mediaApi";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";
import { Reveal, RevealTitle } from "./Reveal";

const PanoViewer = dynamic(() => import("@/components/viewer/PanoViewer").then((m) => m.PanoViewer), { ssr: false });

export type InsideRoom = { id: string; name: string; still: string; pano: string; startYaw: number; links: TourRoom["links"] };

/**
 * "Step inside" — photoreal rooms of the sample apartment. Shows the still first (fast); "Look around" swaps in
 * the 360° viewer with door arrows between rooms. Tabs follow the viewer when a visitor walks through a door.
 */
export function StepInside({
  kicker,
  title,
  text,
  note,
  rooms,
}: {
  kicker: string;
  title: string;
  text: string;
  note: string;
  rooms: InsideRoom[];
}) {
  const [roomId, setRoomId] = useState(rooms[0]?.id);
  const [live, setLive] = useState(false);
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
  const tour: TourRoom[] = useMemo(
    () =>
      rooms.map((r, k) => ({ id: r.id, name: r.name, tour: "Onyx Tower", order: k, startYaw: r.startYaw, url: r.pano, links: r.links })),
    [rooms]
  );
  if (!room) return null;
  return (
    <section
      id="inside"
      className="scroll-mt-20 border-t border-white/10 bg-[#060708] px-5 py-24 text-white sm:px-10 sm:py-32"
      data-step-inside
    >
      <div className="mx-auto max-w-[1600px]">
        <div className="grid gap-6 md:grid-cols-[1fr_minmax(0,460px)] md:items-end">
          <div>
            <Reveal>
              <p className="text-[12px] font-medium tracking-[0.04em] text-white/55">{kicker}</p>
            </Reveal>
            <RevealTitle lines={[title]} className="mt-3 text-[clamp(34px,5vw,72px)] font-semibold leading-[1] tracking-[-0.03em]" />
          </div>
          <Reveal delay={150}>
            <p className="text-[16px] leading-relaxed text-white/65">{text}</p>
          </Reveal>
        </div>

        <Reveal delay={200}>
          <div className="relative mt-12 aspect-[4/3] overflow-hidden rounded-[22px] bg-black sm:aspect-[16/9]" data-inside-stage>
            {live ? (
              <PanoViewer rooms={tour} startId={room.id} onRoomChange={(id) => setRoomId(id)} className="absolute inset-0 h-full w-full" />
            ) : (
              <>
                {rooms.map((r) => (
                  <img
                    key={r.id}
                    src={r.still}
                    alt={`${r.name} — photoreal render`}
                    loading="lazy"
                    className={cn(
                      "absolute inset-0 h-full w-full object-cover transition-all duration-[1200ms] ease-out",
                      r.id === room.id ? "scale-100 opacity-100" : "scale-[1.03] opacity-0"
                    )}
                  />
                ))}
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,rgba(0,0,0,0.6)_100%)]" />
                <button
                  onClick={() => {
                    setLive(true);
                    track("item_opened", { item: "inside_360", room: room.id });
                  }}
                  className="group absolute bottom-6 left-6 inline-flex items-center gap-3 rounded-full bg-white px-6 py-3.5 text-[14px] font-medium text-black shadow-xl transition hover:bg-white/90"
                  data-inside-360
                >
                  <Move3d className="h-4 w-4 transition-transform group-hover:rotate-12" /> Look around in 360°
                </button>
                <span className="absolute bottom-7 right-6 hidden text-[12px] text-white/70 sm:block">{room.name}</span>
              </>
            )}
          </div>
        </Reveal>

        <Reveal variant="stagger" className="mt-5 grid grid-cols-3 gap-3 sm:gap-4">
          <div className="contents" role="tablist" aria-label="Rooms">
            {rooms.map((r) => (
              <button
                key={r.id}
                role="tab"
                aria-selected={r.id === room.id}
                onClick={() => {
                  setRoomId(r.id);
                  track("filter_used", { filter: "inside_room", value: r.id });
                }}
                className={cn(
                  "group relative overflow-hidden rounded-[14px] text-left outline-none ring-white transition focus-visible:ring-2",
                  r.id === room.id ? "opacity-100" : "opacity-55 hover:opacity-90"
                )}
                data-inside-tab={r.id}
              >
                <img
                  src={r.still}
                  alt=""
                  loading="lazy"
                  className="aspect-[16/9] w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pb-2.5 pt-6 text-[12px] font-medium sm:text-[13px]">
                  {r.name}
                </span>
                <span
                  className={cn(
                    "absolute inset-x-0 top-0 h-[3px] bg-white transition-transform duration-500 origin-left",
                    r.id === room.id ? "scale-x-100" : "scale-x-0"
                  )}
                />
              </button>
            ))}
          </div>
        </Reveal>
        <p className="mt-5 text-[12px] text-white/40">{note}</p>
      </div>
    </section>
  );
}
