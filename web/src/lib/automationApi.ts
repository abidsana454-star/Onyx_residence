"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, send } from "@/lib/adminApi";
import { API_URL, getToken } from "@/lib/auth";

/* Automation (P9 weeks 30–31): background jobs, picture sizes, storage cleanup, masks, PDF sheets, data sync. */

export type JobStatus = "queued" | "running" | "done" | "failed" | "cancelled";
export type JobType = "images.variants" | "masks.build" | "pdf.batch" | "sync.import" | "storage.cleanup" | "storage.purge";
export type Job = {
  id: string; type: JobType; projectId: string | null; organizationId: string | null; title: string; status: JobStatus;
  progress: number; message: string | null; attempts: number; maxAttempts: number; runAt: string; createdAt: string; startedAt: string | null; finishedAt: string | null;
  error: string | null; result: Record<string, unknown> | null;
};
export const JOB_LABEL: Record<JobType, string> = {
  "images.variants": "Picture sizes",
  "masks.build": "Masks (all frames)",
  "pdf.batch": "PDF sheets",
  "sync.import": "Data sync",
  "storage.cleanup": "Storage cleanup",
  "storage.purge": "Empty old trash",
};
export const STATUS_LABEL: Record<JobStatus, string> = { queued: "Waiting", running: "Running", done: "Done", failed: "Failed", cancelled: "Cancelled" };

/** Ask the server about one job every 1.5 s until it is finished. */
export function useJobWatch(onDone?: (j: Job) => void) {
  const [job, setJob] = useState<Job | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const watch = useCallback((j: Job) => {
    stop();
    setJob(j);
    const tick = async () => {
      const r = await api<{ job: Job }>(`/api/admin/jobs/${j.id}`);
      if (!r.ok) return;
      setJob(r.data.job);
      if (["done", "failed", "cancelled"].includes(r.data.job.status)) done.current?.(r.data.job);
      else timer.current = setTimeout(tick, 1500);
    };
    timer.current = setTimeout(tick, 600);
  }, []);
  useEffect(() => stop, []);
  return { job, watch, clear: () => (stop(), setJob(null)) };
}

/** Upload several files with the session token (ID images). */
export async function uploadMany<T>(path: string, files: File[]): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  try {
    const t = getToken();
    const fd = new FormData();
    for (const f of files) fd.append("files", f);
    const res = await fetch(`${API_URL}${path}`, { method: "POST", headers: t ? { Authorization: `Bearer ${t}` } : {}, body: fd });
    const body = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data: body as T } : { ok: false, message: body?.error?.message ?? `Upload failed (${res.status})` };
  } catch {
    return { ok: false, message: "Server not reachable. Is the backend running (port 4000)?" };
  }
}

/** Open a PDF from an admin endpoint in a new tab (needs the token, so not a plain link). */
export async function openPdf(path: string): Promise<string | null> {
  try {
    const t = getToken();
    const res = await fetch(`${API_URL}${path}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} });
    if (!res.ok) return (await res.json().catch(() => null))?.error?.message ?? `Could not make the PDF (${res.status})`;
    const url = URL.createObjectURL(await res.blob());
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return null;
  } catch {
    return "Server not reachable.";
  }
}

export { api, send };
