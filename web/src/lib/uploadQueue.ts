"use client";

import { useCallback, useRef, useState } from "react";
import { uploadFile, type UploadProgress } from "@/lib/uploads";
import type { FileKind, ProjectFile } from "@/lib/mediaApi";

/**
 * Many files at once (render frames, plans): a queue that sends 4 files at the same time, each file in resumable
 * parts (lib/uploads), retries a failed file up to 5 times (longer pauses when the server is busy), and reports progress.
 * Hundreds of frames go through without the browser opening hundreds of connections.
 */
export type QueueItem = {
  id: string; file: File; status: "waiting" | "uploading" | "done" | "error";
  sent: number; error?: string; result?: ProjectFile; attempts: number; meta?: Record<string, unknown>;
};
type StartOpts = { slug: string; kind: FileKind; files: File[]; meta?: (f: File, i: number) => Promise<Record<string, unknown>> | Record<string, unknown>; concurrency?: number };

/** Natural sort: frame_2 before frame_10. */
export const naturalByName = (a: File, b: File) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });

/** Width × height of an image file (for frames: masks must line up across renders). */
export async function imageSize(file: File): Promise<{ width: number; height: number }> {
  if ("createImageBitmap" in window) {
    const bmp = await createImageBitmap(file);
    const out = { width: bmp.width, height: bmp.height };
    bmp.close();
    return out;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => (resolve({ width: img.naturalWidth, height: img.naturalHeight }), URL.revokeObjectURL(img.src));
    img.onerror = () => reject(new Error("unreadable image"));
    img.src = URL.createObjectURL(file);
  });
}

export function useUploadQueue() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [running, setRunning] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const patch = (id: string, p: Partial<QueueItem>) => setItems((list) => list.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const start = useCallback(async ({ slug, kind, files, meta, concurrency = 4 }: StartOpts): Promise<QueueItem[]> => {
    abort.current = new AbortController();
    const signal = abort.current.signal;
    const queue: QueueItem[] = files.map((file, i) => ({ id: `${Date.now()}-${i}-${file.name}`, file, status: "waiting", sent: 0, attempts: 0 }));
    setItems(queue);
    setRunning(true);
    const results = new Map<string, QueueItem>();
    let next = 0;
    const worker = async () => {
      while (next < queue.length && !signal.aborted) {
        const i = next++;
        const it = queue[i];
        let m: Record<string, unknown> | undefined;
        try {
          m = meta ? await meta(it.file, i) : undefined;
        } catch (e) {
          const err = { ...it, status: "error" as const, error: (e as Error).message || "Could not read this file" };
          results.set(it.id, err);
          patch(it.id, err);
          continue;
        }
        let done: QueueItem | null = null;
        for (let attempt = 1; attempt <= 5 && !done && !signal.aborted; attempt++) {
          patch(it.id, { status: "uploading", attempts: attempt, error: undefined });
          const res = await uploadFile({ slug, file: it.file, kind, meta: m, signal, onProgress: (p: UploadProgress) => patch(it.id, { sent: p.sent }) });
          if (res.ok) done = { ...it, status: "done", sent: it.file.size, result: res.file, attempts: attempt, meta: m };
          else if (attempt === 5 || /type|size is missing|too large|not allowed|wrong file/i.test(res.error)) done = { ...it, status: "error", error: res.error, attempts: attempt };
          // busy server ("too many requests") → wait longer before the next try
          else await new Promise((r) => setTimeout(r, /too many|429/i.test(res.error) ? 5000 * attempt : 800 * attempt));
        }
        if (!done) done = { ...it, status: "error", error: "Stopped" };
        results.set(it.id, done);
        patch(it.id, done);
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
    setRunning(false);
    return queue.map((q) => results.get(q.id) ?? { ...q, status: "error", error: "Stopped" });
  }, []);

  const stop = useCallback(() => abort.current?.abort(), []);
  const clear = useCallback(() => setItems([]), []);
  const total = items.reduce((s, x) => s + x.file.size, 0);
  const sent = items.reduce((s, x) => s + (x.status === "done" ? x.file.size : x.sent), 0);
  return {
    items, running, start, stop, clear,
    progress: { total, sent, pct: total ? Math.round((sent / total) * 100) : 0, done: items.filter((x) => x.status === "done").length, failed: items.filter((x) => x.status === "error").length, count: items.length },
  };
}
