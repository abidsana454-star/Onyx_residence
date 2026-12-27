import { randomBytes } from "node:crypto";
import { jsonFile } from "../lib/jsonFile.js";

/**
 * P9 day "Background jobs": heavy work (image sizes, masks, PDFs, data sync, storage cleanup) runs in a queue
 * instead of inside a web request. Jobs are retried with a growing wait (2 s, 8 s, 32 s, …) and their progress
 * is shown in Admin → Automation → Jobs.
 *
 * One process runs the worker (the API server). Memory mode keeps the queue in STORAGE_DIR/jobs.json so a restart
 * continues where it stopped; with a database the same interface can be backed by a Job table.
 */

export type JobType = "images.variants" | "masks.build" | "pdf.batch" | "sync.import" | "storage.cleanup" | "storage.purge";
export type JobStatus = "queued" | "running" | "done" | "failed" | "cancelled";
export type Job = {
  id: string;
  type: JobType;
  projectId: string | null;
  organizationId: string | null;
  /** what the admin sees in the list, e.g. "Image sizes · frame 012.jpg" */
  title: string;
  status: JobStatus;
  progress: number; // 0 … 1
  message: string | null;
  attempts: number;
  maxAttempts: number;
  runAt: string;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  createdBy: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload: Record<string, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  result: Record<string, any> | null;
  error: string | null;
};

export type JobContext = {
  job: Job;
  /** report progress (0 … 1) and a short line of text */
  progress(p: number, message?: string): Promise<void>;
  /** true when an admin cancelled the job — stop early */
  cancelled(): boolean;
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type JobHandler = (ctx: JobContext) => Promise<Record<string, any> | void>;

export type NewJob = {
  type: JobType;
  projectId?: string | null;
  organizationId?: string | null;
  title: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload?: Record<string, any>;
  maxAttempts?: number;
  createdBy?: string | null;
  /** start later (ms from now) */
  delayMs?: number;
  /** don't add a second job while one with the same key is queued/running (e.g. one sync per project) */
  dedupeKey?: string;
};

export interface JobQueue {
  add(j: NewJob): Promise<Job>;
  list(where: { projectId?: string; organizationId?: string | null; status?: JobStatus; type?: JobType }, limit?: number): Promise<Job[]>;
  get(id: string): Promise<Job | null>;
  retry(id: string): Promise<Job | null>;
  cancel(id: string): Promise<Job | null>;
  /** register what a job type does */
  handle(type: JobType, fn: JobHandler): void;
  /** start the worker loop (concurrency = jobs at the same time) */
  start(opts?: { concurrency?: number; pollMs?: number }): void;
  stop(): Promise<void>;
  /** run everything that is due now and wait for it (tests / CLI) */
  drain(): Promise<void>;
  counts(where?: { projectId?: string; organizationId?: string | null }): Promise<Record<JobStatus, number>>;
}

/** wait before attempt n+1: 2 s, 8 s, 32 s, 2 min, 8 min … (capped at 30 min) */
export const backoffMs = (attempt: number) => Math.min(30 * 60_000, 2000 * 4 ** Math.max(0, attempt - 1));

export function createMemoryJobQueue(opts: { file?: string | null; keep?: number; now?: () => number; backoff?: (attempt: number) => number } = {}): JobQueue {
  const doc = jsonFile<{ jobs: Job[] }>(opts.file ?? null, () => ({ jobs: [] }));
  const now = opts.now ?? (() => Date.now());
  const backoff = opts.backoff ?? backoffMs;
  const keep = opts.keep ?? 2000;
  const handlers = new Map<JobType, JobHandler>();
  const running = new Map<string, Promise<void>>();
  const cancelledIds = new Set<string>();
  let timer: NodeJS.Timeout | null = null;
  let concurrency = 2;
  // a restart while a job was running → it runs again
  for (const j of doc.get().jobs) if (j.status === "running") Object.assign(j, { status: "queued", message: "Restarted after a server restart" });

  const jobs = () => doc.get().jobs;
  const save = () => {
    const all = jobs();
    // keep the newest finished jobs only
    if (all.length > keep) {
      const finished = all.filter((j) => j.status === "done" || j.status === "cancelled").sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
      const drop = new Set(finished.slice(0, all.length - keep).map((j) => j.id));
      doc.get().jobs = all.filter((j) => !drop.has(j.id));
    }
    doc.save();
  };
  const iso = (t = now()) => new Date(t).toISOString();
  const touch = (j: Job, patch: Partial<Job>) => {
    Object.assign(j, patch, { updatedAt: iso() });
    save();
  };

  async function run(j: Job) {
    const fn = handlers.get(j.type);
    if (!fn) return touch(j, { status: "failed", error: `No worker for "${j.type}"`, finishedAt: iso() });
    touch(j, { status: "running", attempts: j.attempts + 1, startedAt: j.startedAt ?? iso(), message: j.attempts ? `Attempt ${j.attempts + 1} of ${j.maxAttempts}` : "Started", error: null });
    let last = 0;
    const ctx: JobContext = {
      job: j,
      progress: async (p, message) => {
        j.progress = Math.max(0, Math.min(1, p));
        if (message) j.message = message;
        // don't write the file for every tiny step
        if (now() - last > 400 || p >= 1) {
          last = now();
          touch(j, {});
        }
      },
      cancelled: () => cancelledIds.has(j.id),
    };
    try {
      const result = await fn(ctx);
      if (cancelledIds.has(j.id)) return touch(j, { status: "cancelled", finishedAt: iso(), message: "Cancelled" });
      touch(j, { status: "done", progress: 1, result: result ?? null, finishedAt: iso(), message: j.message ?? "Done" });
    } catch (e) {
      const err = e instanceof Error ? e.message : String(e);
      if (j.attempts < j.maxAttempts && !cancelledIds.has(j.id)) {
        const wait = backoff(j.attempts);
        touch(j, { status: "queued", error: err, runAt: iso(now() + wait), message: `Failed (${err}) — trying again in ${Math.round(wait / 1000)} s` });
      } else touch(j, { status: "failed", error: err, finishedAt: iso(), message: `Failed after ${j.attempts} attempt${j.attempts === 1 ? "" : "s"}` });
    }
  }

  function tick() {
    const free = concurrency - running.size;
    if (free <= 0) return;
    const due = jobs()
      .filter((j) => j.status === "queued" && Date.parse(j.runAt) <= now() && !running.has(j.id))
      .sort((a, b) => a.runAt.localeCompare(b.runAt))
      .slice(0, free);
    for (const j of due) {
      const p = run(j).finally(() => {
        running.delete(j.id);
        setImmediate(tick); // pick up the next one straight away
      });
      running.set(j.id, p);
    }
  }

  return {
    async add(n) {
      if (n.dedupeKey) {
        const open = jobs().find((j) => j.payload.dedupeKey === n.dedupeKey && (j.status === "queued" || j.status === "running"));
        if (open) return open;
      }
      const t = iso();
      const j: Job = {
        id: `job_${randomBytes(8).toString("hex")}`, type: n.type, projectId: n.projectId ?? null, organizationId: n.organizationId ?? null,
        title: n.title, status: "queued", progress: 0, message: "Waiting", attempts: 0, maxAttempts: n.maxAttempts ?? 3,
        runAt: iso(now() + (n.delayMs ?? 0)), createdAt: t, updatedAt: t, startedAt: null, finishedAt: null, createdBy: n.createdBy ?? null,
        payload: { ...(n.payload ?? {}), ...(n.dedupeKey ? { dedupeKey: n.dedupeKey } : {}) }, result: null, error: null,
      };
      jobs().push(j);
      save();
      if (timer) setImmediate(tick);
      return j;
    },
    async list(where, limit = 200) {
      return jobs()
        .filter((j) => (!where.projectId || j.projectId === where.projectId) && (where.organizationId === undefined || where.organizationId === null || j.organizationId === where.organizationId) && (!where.status || j.status === where.status) && (!where.type || j.type === where.type))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    },
    get: async (id) => jobs().find((j) => j.id === id) ?? null,
    async retry(id) {
      const j = jobs().find((x) => x.id === id);
      if (!j || (j.status !== "failed" && j.status !== "cancelled")) return null;
      cancelledIds.delete(id);
      touch(j, { status: "queued", attempts: 0, runAt: iso(), error: null, finishedAt: null, progress: 0, message: "Queued again by an admin" });
      if (timer) setImmediate(tick);
      return j;
    },
    async cancel(id) {
      const j = jobs().find((x) => x.id === id);
      if (!j || j.status === "done" || j.status === "failed" || j.status === "cancelled") return null;
      cancelledIds.add(id);
      if (j.status === "queued") touch(j, { status: "cancelled", finishedAt: iso(), message: "Cancelled" });
      else touch(j, { message: "Cancelling…" });
      return j;
    },
    handle: (type, fn) => void handlers.set(type, fn),
    start(o = {}) {
      concurrency = o.concurrency ?? concurrency;
      if (timer) return;
      timer = setInterval(tick, o.pollMs ?? 1000);
      timer.unref?.();
      setImmediate(tick);
    },
    async stop() {
      if (timer) clearInterval(timer);
      timer = null;
      await Promise.allSettled([...running.values()]);
      await doc.flush();
    },
    async drain() {
      for (let guard = 0; guard < 10_000; guard++) {
        tick();
        if (!running.size) {
          const due = jobs().some((j) => j.status === "queued" && Date.parse(j.runAt) <= now());
          if (!due) return;
          continue;
        }
        await Promise.race([...running.values()]);
      }
    },
    async counts(where = {}) {
      const c: Record<JobStatus, number> = { queued: 0, running: 0, done: 0, failed: 0, cancelled: 0 };
      for (const j of jobs()) if ((!where.projectId || j.projectId === where.projectId) && (!where.organizationId || j.organizationId === where.organizationId)) c[j.status]++;
      return c;
    },
  };
}
