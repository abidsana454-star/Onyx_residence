"use client";

import { CheckCircle2, Loader, Square, XCircle } from "lucide-react";
import type { QueueItem } from "@/lib/uploadQueue";
import { formatBytes } from "@/lib/mediaApi";
import { Button } from "./ui";
import { cn } from "@/utils/cn";

/** Overall bar + one row per file (status, bytes, retries). Used by Views (frames) and Plans. */
export function UploadQueuePanel({ items, progress, running, onStop, onClose }: {
  items: QueueItem[]; running: boolean; onStop: () => void; onClose: () => void;
  progress: { total: number; sent: number; pct: number; done: number; failed: number; count: number };
}) {
  if (!items.length) return null;
  return (
    <div className="rounded-panel border border-line bg-surface p-4 shadow-soft" data-upload-queue aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-ink-800">
          {running ? <Loader className="mr-1.5 inline h-4 w-4 animate-spin text-accent-400" /> : progress.failed ? <XCircle className="mr-1.5 inline h-4 w-4 text-sold" /> : <CheckCircle2 className="mr-1.5 inline h-4 w-4 text-available" />}
          <b className="tabular-nums">{progress.done}</b> of <span className="tabular-nums">{progress.count}</span> uploaded
          {progress.failed > 0 && <span className="ml-1.5 text-sold">· {progress.failed} failed</span>}
          <span className="ml-1.5 text-ink-500 tabular-nums">· {formatBytes(progress.sent)} / {formatBytes(progress.total)}</span>
        </p>
        {running ? (
          <Button size="sm" variant="ghost" icon={<Square className="h-3.5 w-3.5" />} onClick={onStop}>Stop</Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
        )}
      </div>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-ink-100" role="progressbar" aria-valuenow={progress.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
        <div className={cn("h-full rounded-full transition-[width] duration-300", progress.failed && !running ? "bg-reserved" : "bg-accent-500")} style={{ width: `${progress.pct}%` }} />
      </div>
      <ul className="scrollbar-thin mt-3 max-h-48 space-y-1 overflow-y-auto pr-1 text-[12px]">
        {items.map((it) => (
          <li key={it.id} className="flex items-center gap-2" data-upload-item={it.status}>
            <span className="w-4 shrink-0">
              {it.status === "done" ? <CheckCircle2 className="h-3.5 w-3.5 text-available" /> : it.status === "error" ? <XCircle className="h-3.5 w-3.5 text-sold" /> : it.status === "uploading" ? <Loader className="h-3.5 w-3.5 animate-spin text-accent-400" /> : <span className="block h-1.5 w-1.5 rounded-full bg-ink-300" />}
            </span>
            <span className="min-w-0 flex-1 truncate text-ink-700">{it.file.name}</span>
            {it.status === "error" ? (
              <span className="max-w-[55%] truncate text-sold" title={it.error}>{it.error}</span>
            ) : (
              <span className="shrink-0 tabular-nums text-ink-500">
                {it.status === "uploading" ? `${Math.round((it.sent / Math.max(1, it.file.size)) * 100)}%` : formatBytes(it.file.size)}
                {it.attempts > 1 && it.status !== "done" ? ` · try ${it.attempts}` : ""}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
