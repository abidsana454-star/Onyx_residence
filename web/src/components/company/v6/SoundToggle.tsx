"use client";

import { useEffect, useState } from "react";
import { chime, onSoundChange, setSound, soundOn, wantedSound } from "@/lib/sound";
import { VolumeX } from "lucide-react";
import { cn } from "@/utils/cn";

/*
 * Round "Sound" button, bottom-right above WhatsApp. Turns our generated background music on/off; while it is on, every button, link or card
 * click plays a soft bell. If the visitor turned sound on last time, it comes back on their first click.
 */
export function SoundToggle() {
  const [on, setOn] = useState(false);
  const [show, setShow] = useState(false);
  useEffect(() => onSoundChange(setOn), []);
  useEffect(() => {
    const s = () => setShow(true);
    window.addEventListener("onyx:intro-done", s);
    const t = setTimeout(s, 6000);
    const wanted = wantedSound();
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest("a,button,[role=button],[role=switch],[role=radio],[data-hero-tile],label,input[type=range]");
      if (wanted && !soundOn() && !(e.target as HTMLElement).closest("[data-sound-toggle]")) setSound(true);
      if (el && !el.closest("[data-sound-toggle]")) chime();
    };
    document.addEventListener("click", onClick, true);
    return () => (clearTimeout(t), window.removeEventListener("onyx:intro-done", s), document.removeEventListener("click", onClick, true));
  }, []);

  return (
    <button
      type="button"
      onClick={() => setSound(!soundOn())}
      aria-pressed={on}
      aria-label={on ? "Turn sound off" : "Turn sound on"}
      className={cn(
        "group fixed bottom-[84px] right-5 z-[65] flex h-14 w-14 items-center justify-center gap-3 rounded-full text-[13px] font-medium shadow-[0_12px_32px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-500 sm:bottom-[100px] sm:right-7",
        on ? "bg-[#114046] text-white" : "bg-white/90 text-[#114046] ring-1 ring-[#114046]/15",
        show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"
      )}
      data-sound-toggle
      data-on={on ? "1" : "0"}
    >
      {on ? (
        <span className="flex h-4 items-end gap-[3px]" aria-hidden>
          {[0, 1, 2, 3].map((k) => (
            <span key={k} className="sound-bar w-[3px] rounded-full bg-current" style={{ animationDelay: `${k * 140}ms` }} />
          ))}
        </span>
      ) : (
        <VolumeX className="h-5 w-5" aria-hidden />
      )}
      <span className="pointer-events-none absolute right-[calc(100%+10px)] whitespace-nowrap rounded-full bg-[#0e3035]/85 px-3 py-1.5 text-[12px] text-white opacity-0 transition-opacity group-hover:opacity-100">
        {on ? "Sound on" : "Turn on sound"}
      </span>
    </button>
  );
}
