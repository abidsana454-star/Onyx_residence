"use client";

import { useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { cn } from "@/utils/cn";

/* Round WhatsApp button, bottom-right on every screen once the opening has gone. Opens a chat with the studio. */
export function WhatsAppFloat({ number, text, name }: { number: string; text: string; name: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const show = () => setOn(true);
    window.addEventListener("onyx:intro-done", show);
    const t = setTimeout(show, 6000);
    return () => (clearTimeout(t), window.removeEventListener("onyx:intro-done", show));
  }, []);
  if (!number) return null;
  const href = `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={() => track("cta_clicked", { cta: "whatsapp", label: "float" })}
      aria-label={`Chat on WhatsApp with ${name}`}
      className={cn(
        "group fixed bottom-5 right-5 z-[65] flex items-center gap-3 rounded-full bg-[#25d366] p-3.5 text-white shadow-[0_12px_32px_-8px_rgba(0,0,0,0.45)] transition-all duration-500 hover:pr-5 sm:bottom-7 sm:right-7",
        on ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"
      )}
      data-whatsapp-float
    >
      <span className="absolute inset-0 -z-10 rounded-full bg-[#25d366] opacity-40 pulse-ring" aria-hidden />
      <svg viewBox="0 0 32 32" className="h-7 w-7" fill="currentColor" aria-hidden>
        <path d="M16.04 3C9.06 3 3.4 8.6 3.4 15.52c0 2.2.6 4.36 1.72 6.26L3.3 28.6l7.03-1.8a12.7 12.7 0 0 0 5.7 1.36h.01c6.97 0 12.64-5.6 12.64-12.52C28.68 8.6 23.01 3 16.04 3Zm0 22.9h-.01a10.5 10.5 0 0 1-5.33-1.45l-.38-.23-4.17 1.07 1.11-4.03-.25-.41a10.27 10.27 0 0 1-1.6-5.5c0-5.73 4.7-10.4 10.64-10.4 5.86 0 10.6 4.67 10.6 10.4 0 5.75-4.75 10.55-10.6 10.55Zm5.82-7.8c-.32-.16-1.88-.92-2.17-1.03-.29-.1-.5-.16-.72.16-.21.31-.83 1.03-1.01 1.24-.19.21-.37.23-.69.08-.32-.16-1.35-.49-2.57-1.57-.95-.84-1.59-1.88-1.78-2.2-.19-.31-.02-.48.14-.64.14-.14.32-.37.48-.55.16-.18.21-.31.32-.52.1-.21.05-.39-.03-.55-.08-.16-.72-1.72-.99-2.36-.26-.62-.52-.53-.72-.54h-.61c-.21 0-.56.08-.85.39-.29.31-1.11 1.08-1.11 2.64s1.14 3.06 1.3 3.27c.16.21 2.24 3.4 5.43 4.77.76.33 1.35.52 1.81.66.76.24 1.45.2 2 .12.61-.09 1.88-.76 2.14-1.5.27-.73.27-1.36.19-1.5-.08-.13-.29-.21-.61-.37Z" />
      </svg>
      <span className="max-w-0 overflow-hidden whitespace-nowrap text-[14px] font-medium transition-all duration-500 group-hover:max-w-[200px]">
        Chat with {name}
      </span>
    </a>
  );
}
