"use client";

import { apiFetch } from "@/lib/auth";
import type { FileKind, ProjectFile } from "@/lib/mediaApi";

/**
 * Uploads a big file (any size) in parts:
 *  - the server gives signed part links (local storage → our API, R2 → straight to Cloudflare),
 *  - 3 parts go at the same time, each retried up to 5 times,
 *  - if the page closes or the internet drops, choosing the same file again resumes from the parts already sent.
 */
export type UploadProgress = { sent: number; total: number; partsDone: number; parts: number; speed: number; etaSeconds: number | null; resumed: boolean };
type Opts = { slug: string; file: File; kind: FileKind; meta?: Record<string, unknown>; onProgress?: (p: UploadProgress) => void; signal?: AbortSignal };

const resumeKey = (slug: string, f: File, kind: FileKind) => `onyx.upload.${slug}.${kind}.${f.name}.${f.size}.${f.lastModified}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errOf = async (res: Response, fallback: string) => ((await res.json().catch(() => ({})))?.error?.message as string) ?? fallback;

function putPart(url: string, blob: Blob, signal?: AbortSignal, onBytes?: (n: number) => void): Promise<string> {
  // XHR (not fetch) so we get upload progress for each part
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    let last = 0;
    xhr.upload.onprogress = (e) => {
      onBytes?.(e.loaded - last);
      last = e.loaded;
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve(xhr.getResponseHeader("ETag") ?? "");
      onBytes?.(-last);
      reject(Object.assign(new Error(`part failed (${xhr.status})`), { status: xhr.status }));
    };
    xhr.onerror = () => {
      onBytes?.(-last);
      reject(new Error("network"));
    };
    xhr.onabort = () => {
      onBytes?.(-last);
      reject(new DOMException("aborted", "AbortError"));
    };
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(blob);
  });
}

export async function uploadFile({ slug, file, kind, meta, onProgress, signal }: Opts): Promise<{ ok: true; file: ProjectFile } | { ok: false; error: string }> {
  const key = resumeKey(slug, file, kind);
  let fileId: string | null = null;
  try {
    fileId = localStorage.getItem(key);
  } catch {
    /* private mode */
  }
  let resumed = !!fileId;
  try {
    // 1) start (or resume)
    let plan: { total: number; partSize: number; done: { n: number; size?: number; etag: string }[]; targets: { n: number; url: string }[] } | null = null;
    if (fileId) {
      const res = await apiFetch(`/api/admin/uploads/${fileId}/parts?count=60`);
      if (res.ok) plan = await res.json();
      else fileId = null; // finished / deleted / expired → start fresh
    }
    if (!fileId) {
      resumed = false;
      const res = await apiFetch(`/api/admin/projects/${encodeURIComponent(slug)}/uploads`, { method: "POST", body: JSON.stringify({ kind, name: file.name, size: file.size, meta }) });
      if (!res.ok) return { ok: false, error: await errOf(res, "Could not start the upload") };
      fileId = ((await res.json()) as { file: ProjectFile }).file.id;
      try {
        localStorage.setItem(key, fileId);
      } catch {
        /* resume just won't be offered */
      }
      const p = await apiFetch(`/api/admin/uploads/${fileId}/parts?count=60`);
      if (!p.ok) return { ok: false, error: await errOf(p, "Could not start the upload") };
      plan = await p.json();
    }
    const { total, partSize } = plan!;
    const done = new Map<number, string>(plan!.done.map((d) => [d.n, d.etag]));
    const partBytes = (n: number) => (n === total ? file.size - partSize * (total - 1) : partSize);
    let sent = [...done.keys()].reduce((s, n) => s + partBytes(n), 0);
    const t0 = performance.now();
    const sent0 = sent;
    const report = () => {
      const secs = (performance.now() - t0) / 1000;
      const speed = secs > 0.5 ? (sent - sent0) / secs : 0;
      onProgress?.({ sent, total: file.size, partsDone: done.size, parts: total, speed, etaSeconds: speed > 0 ? (file.size - sent) / speed : null, resumed });
    };
    report();

    // 2) send missing parts, 3 at a time, fetching more part links as we go
    let queue = plan!.targets.filter((t) => !done.has(t.n));
    let nextFrom = (queue.at(-1)?.n ?? total) + 1;
    const refill = async () => {
      if (queue.length > 0 || nextFrom > total) return;
      const res = await apiFetch(`/api/admin/uploads/${fileId}/parts?from=${nextFrom}&count=60`);
      if (!res.ok) throw new Error(await errOf(res, "Upload interrupted"));
      const more = (await res.json()) as typeof plan;
      queue = more!.targets.filter((t) => !done.has(t.n));
      nextFrom = (queue.at(-1)?.n ?? total) + 1;
    };
    const worker = async () => {
      for (;;) {
        if (signal?.aborted) throw new DOMException("aborted", "AbortError");
        if (!queue.length) await refill();
        const t = queue.shift();
        if (!t) return;
        const blob = file.slice((t.n - 1) * partSize, (t.n - 1) * partSize + partBytes(t.n));
        for (let attempt = 1; ; attempt++) {
          try {
            const etag = await putPart(t.url, blob, signal, (b) => {
              sent += b;
              report();
            });
            done.set(t.n, etag);
            report();
            break;
          } catch (e) {
            if ((e as Error).name === "AbortError") throw e;
            if ((e as { status?: number }).status === 403) {
              // link expired (very long upload) → ask for a fresh one
              const res = await apiFetch(`/api/admin/uploads/${fileId}/parts?from=${t.n}&count=1`);
              const fresh = res.ok ? ((await res.json()) as typeof plan)!.targets[0] : null;
              if (fresh) t.url = fresh.url;
            }
            if (attempt >= 5) throw new Error("Upload interrupted — check the internet and choose the same file again to resume.");
            await sleep(800 * 2 ** attempt);
          }
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);

    // 3) finish
    const res = await apiFetch(`/api/admin/uploads/${fileId}/complete`, { method: "POST", body: JSON.stringify({ parts: [...done].map(([n, etag]) => ({ n, etag })) }) });
    if (!res.ok) return { ok: false, error: await errOf(res, "Could not finish the upload") };
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
    return { ok: true, file: ((await res.json()) as { file: ProjectFile }).file };
  } catch (e) {
    if ((e as Error).name === "AbortError") return { ok: false, error: "Upload paused — choose the same file again to continue." };
    return { ok: false, error: (e as Error).message || "Upload failed" };
  }
}
