"use client";

import { useEffect, useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";
import { track } from "@/lib/analytics";

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

/**
 * Share the unit page (P5 day 91): WhatsApp (the chat shows the unit's Open Graph card), copy link,
 * and the phone's own share sheet where available.
 */
export function ShareBar({ url, title, text, unitCode }: { url: string; title: string; text: string; unitCode: string }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  // Share the address the page is really open on (localhost, a temporary tunnel, Vercel or the real domain),
  // not a configured domain that may not exist yet. The server value is only the first-paint fallback.
  const [link, setLink] = useState(url);
  useEffect(() => {
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    setLink(window.location.origin + window.location.pathname);
  }, []);
  const wa = `https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const t = document.createElement("textarea");
      t.value = link;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    track("unit_shared", { unit: unitCode, channel: "copy" });
    setTimeout(() => setCopied(false), 1800);
  };
  const native = async () => {
    try {
      await navigator.share({ title, text, url: link });
      track("unit_shared", { unit: unitCode, channel: "native" });
    } catch {
      /* cancelled */
    }
  };
  const btn = "inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-2 text-[13px] font-semibold text-ink-800 transition-colors hover:border-ink-300 hover:text-ink-950";
  return (
    <div className="flex flex-wrap items-center gap-2" data-share>
      {/* copy-link toast (P5 day 99) */}
      <div
        role="status"
        aria-live="polite"
        data-toast={copied ? "shown" : "hidden"}
        className={`pointer-events-none fixed inset-x-0 bottom-6 z-[95] mx-auto flex w-max max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full bg-white px-5 py-3 text-[13px] font-semibold text-[#061214] shadow-lift transition-all duration-300 ${copied ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
      >
        <Check className="h-4 w-4 text-emerald-600" /> Link copied — paste it anywhere
      </div>
      <a href={wa} target="_blank" rel="noopener noreferrer" className={btn} data-share-whatsapp onClick={() => track("unit_shared", { unit: unitCode, channel: "whatsapp" })}>
        <WhatsAppIcon className="h-4 w-4 text-[#25D366]" /> WhatsApp
      </a>
      <button type="button" onClick={copy} className={btn} data-share-copy>
        {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Link2 className="h-4 w-4" />} {copied ? "Link copied" : "Copy link"}
      </button>
      {canShare && (
        <button type="button" onClick={native} className={btn} data-share-native aria-label="More sharing options">
          <Share2 className="h-4 w-4" /> Share
        </button>
      )}
    </div>
  );
}
