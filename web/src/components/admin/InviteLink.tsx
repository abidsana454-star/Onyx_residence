"use client";

import { useState } from "react";
import { Check, Copy, Mail } from "lucide-react";
import { Notice } from "./ui";

/** Shown after an invite is created: the link to share (and whether the e-mail went out). */
export function InviteLink({ email, link, emailed }: { email: string; link: string; emailed?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked — the link is selectable */
    }
  };
  return (
    <Notice tone="ok" className="mt-3">
      <p className="font-semibold">{emailed ? <>Invite e-mailed to {email}.</> : <>Invite created for {email}.</>}</p>
      <p className="mt-0.5 text-[12px] opacity-90">{emailed ? "You can also share the link yourself:" : "E-mail isn't set up on this server — send this link to them (WhatsApp or e-mail). It works once, for 7 days."}</p>
      <div className="mt-2 flex items-center gap-2">
        <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="h-9 min-w-0 flex-1 rounded-lg border border-available/30 bg-canvas/60 px-2.5 text-[12px] text-ink-900" aria-label="Invite link" data-invite-link />
        <button onClick={() => void copy()} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-available px-3 text-[12px] font-semibold text-canvas">
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy"}
        </button>
        <a href={`mailto:${email}?subject=${encodeURIComponent("Your invitation to Onyx Renders")}&body=${encodeURIComponent(`Hi,\n\nJoin our team on Onyx Renders with this link:\n${link}\n\nThe link works for 7 days.`)}`} className="inline-flex h-9 items-center rounded-lg px-2 text-available hover:underline" aria-label="Open in e-mail app">
          <Mail className="h-4 w-4" />
        </a>
      </div>
    </Notice>
  );
}
