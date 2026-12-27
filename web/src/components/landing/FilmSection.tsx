"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { pilot } from "@/config/pilot";
import { cn } from "@/utils/cn";

/**
 * Start page film slot for Onyx Renders' videos (construction time-lapse, drone tour, interior walk…).
 * Files + titles come from src/config/pilot.json → films.items. Nothing in the list = section not shown.
 * The video only downloads when it is near the screen (preload="none" + IntersectionObserver), plays muted
 * in a loop, pauses when scrolled away; phones get mobileSrc if given.
 */
export function FilmSection() {
  const films = pilot.films?.items?.filter((f) => f.src) ?? [];
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [phone, setPhone] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const film = films[i];

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !reduce) v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
        else {
          v.pause();
          setPlaying(false);
        }
      },
      { threshold: 0.35 }
    );
    io.observe(v);
    return () => io.disconnect();
  }, [i]);

  useEffect(() => setPhone(window.innerWidth < 640), []);

  if (!film) return null;

  return (
    <section className="bg-[#0b1214] px-5 py-20 sm:px-10 sm:py-28" data-films aria-label="Films">
      <div className="mx-auto max-w-[1400px]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-[#9dd0d6]">Films</p>
        <div className="relative mt-6 overflow-hidden rounded-2xl bg-black">
          <video
            key={film.src}
            ref={ref}
            className="aspect-video max-h-[80vh] w-full object-cover"
            src={phone && film.mobileSrc ? film.mobileSrc : film.src}
            poster={film.poster}
            muted={muted}
            loop
            playsInline
            preload="none"
            data-film={i}
          />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-black/70 to-transparent p-5 sm:p-8">
            <div className="text-white">
              <h3 className="font-serif text-[26px] leading-tight sm:text-[36px]">{film.title}</h3>
              {film.caption && <p className="mt-1 max-w-md text-[13px] text-white/75">{film.caption}</p>}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label={playing ? "Pause" : "Play"}
                onClick={() => {
                  const v = ref.current!;
                  if (v.paused) v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
                  else {
                    v.pause();
                    setPlaying(false);
                  }
                }}
                className="grid h-11 w-11 place-items-center rounded-full bg-white/90 text-[#061214]"
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button type="button" aria-label={muted ? "Sound on" : "Sound off"} onClick={() => setMuted((m) => !m)} className="grid h-11 w-11 place-items-center rounded-full border border-white/60 text-white">
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
        {films.length > 1 && (
          <div className="mt-4 flex gap-2 overflow-x-auto">
            {films.map((f, n) => (
              <button
                key={f.src}
                type="button"
                onClick={() => setI(n)}
                className={cn("shrink-0 rounded-full border px-4 py-2 text-[12px] uppercase tracking-[0.2em]", n === i ? "border-white bg-white text-[#061214]" : "border-white/30 text-white/80")}
              >
                {f.title}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
