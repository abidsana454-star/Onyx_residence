import path from "node:path";
import type { AdminStore, FileRec } from "../auth/store.js";
import type { InventoryStore } from "../admin/inventory.js";
import type { StorageDriver } from "../storage/driver.js";
import type { JobQueue } from "../jobs/queue.js";
import { jsonFile, storageDir } from "../lib/jsonFile.js";
import type { Variant } from "./variants.js";
import { purgeUrls } from "./cdn.js";

/**
 * P9 day "Storage cleanup" — safely remove files nothing uses any more.
 *   1. Report (nothing changes): which files are unused and why.
 *   2. Admin ticks what to remove → a job MOVES them to trash/ (not deleted).
 *   3. Restore from trash is possible for TRASH_DAYS days; after that a daily job deletes them for good.
 * Unused =
 *   - a turntable frame no camera view uses (older than 1 day — fresh uploads may still be placed)
 *   - an older 3D model (only the newest model of a project is live)
 *   - an upload that never finished (older than 2 days)
 *   - a file of a project that no longer exists
 *   - an object in storage with no record at all (Onyx team only)
 */
export const TRASH_DAYS = Number(process.env.TRASH_DAYS || 7);
const DAY = 86_400_000;

export type Candidate = {
  key: string; size: number; reason: string; kind: string; name: string;
  fileId: string | null; projectId: string | null; organizationId: string | null;
  /** generated copies that go with it */
  extra: string[];
};
export type TrashEntry = { trashKey: string; key: string; size: number; at: string; by: string | null; reason: string; file: (Omit<FileRec, "createdAt" | "updatedAt"> & { createdAt: string; updatedAt: string }) | null; extra: { key: string; trashKey: string }[] };

export function createCleanup(store: AdminStore, inv: InventoryStore, storage: StorageDriver, opts: { trashFile?: string | null; now?: () => number } = {}) {
  const now = opts.now ?? (() => Date.now());
  const trash = jsonFile<{ entries: TrashEntry[] }>(opts.trashFile === undefined ? path.join(storageDir(), "trash.json") : opts.trashFile, () => ({ entries: [] }));

  /** Unused files. organizationId = only that company's projects (no orphan scan); null = everything (Onyx team). */
  async function report(scope: { organizationId: string | null; projectId?: string }): Promise<{ candidates: Candidate[]; totals: { files: number; bytes: number } }> {
    const projects = await store.listProjects(scope.organizationId ? { organizationId: scope.organizationId } : {});
    const allProjects = scope.organizationId ? await store.listProjects({}) : projects;
    const live = new Set(allProjects.map((p) => p.id));
    const out: Candidate[] = [];
    const known = new Set<string>();
    const add = (f: FileRec, reason: string) =>
      out.push({ key: f.key, size: f.size, reason, kind: f.kind, name: f.name, fileId: f.id, projectId: f.projectId, organizationId: f.organizationId, extra: ((f.meta.variants ?? []) as Variant[]).map((v) => v.key) });

    for (const p of projects.filter((x) => !scope.projectId || x.id === scope.projectId)) {
      const files = await store.listFiles({ projectId: p.id });
      for (const f of files) {
        known.add(f.key);
        for (const v of (f.meta.variants ?? []) as Variant[]) known.add(v.key);
      }
      const views = await inv.views(p.id);
      const usedFrames = new Set(views.flatMap((v) => [...v.frames.day, ...v.frames.night]));
      const models = files.filter((f) => f.kind === "MODEL" && f.status === "READY").sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      const liveModel = models.at(-1)?.id;
      for (const f of files) {
        const age = now() - f.updatedAt.getTime();
        if (f.status === "UPLOADING" && age > 2 * DAY) add(f, "Upload never finished");
        else if (f.kind === "FRAME" && f.status === "READY" && !usedFrames.has(f.id) && age > DAY) add(f, "Frame not used by any camera view");
        else if (f.kind === "MODEL" && f.status === "READY" && f.id !== liveModel) add(f, "Older 3D model (a newer one is live)");
      }
    }
    // Onyx team: files of deleted projects + objects nobody knows about
    if (!scope.organizationId && !scope.projectId) {
      for (const p of allProjects) for (const f of await store.listFiles({ projectId: p.id })) known.add(f.key), ((f.meta.variants ?? []) as Variant[]).forEach((v) => known.add(v.key));
      for (const o of await storage.list("projects/")) {
        if (known.has(o.key) || o.key.endsWith(".tmp")) continue;
        const projectId = o.key.split("/")[1] ?? null;
        out.push({ key: o.key, size: o.size, reason: projectId && !live.has(projectId) ? "Project was deleted" : "No record — left over in storage", kind: "OBJECT", name: o.key.split("/").pop() ?? o.key, fileId: null, projectId, organizationId: null, extra: [] });
      }
    }
    return { candidates: out, totals: { files: out.length, bytes: out.reduce((n, c) => n + c.size, 0) } };
  }

  const stamp = () => new Date(now()).toISOString().slice(0, 10);

  /** Move the chosen candidates to trash/ (the job). Only keys that are still unused right now are moved. */
  async function toTrash(scope: { organizationId: string | null; projectId?: string }, keys: string[], by: string | null, progress?: (p: number, m?: string) => Promise<void>) {
    const { candidates } = await report(scope);
    const pick = candidates.filter((c) => keys.includes(c.key));
    let moved = 0;
    let bytes = 0;
    for (const [i, c] of pick.entries()) {
      const trashKey = `trash/${stamp()}/${c.key}`;
      const file = c.fileId ? await store.getFile(c.fileId) : null;
      await storage.move(c.key, trashKey).catch(() => undefined);
      const extra: TrashEntry["extra"] = [];
      for (const k of c.extra) {
        const t = `trash/${stamp()}/${k}`;
        await storage.move(k, t).catch(() => undefined);
        extra.push({ key: k, trashKey: t });
      }
      if (file) await store.deleteFile(file.id);
      trash.get().entries.unshift({
        trashKey, key: c.key, size: c.size, at: new Date(now()).toISOString(), by, reason: c.reason, extra,
        file: file ? { ...file, createdAt: file.createdAt.toISOString(), updatedAt: file.updatedAt.toISOString() } : null,
      });
      trash.save();
      moved++;
      bytes += c.size;
      await progress?.((i + 1) / pick.length, `Moved ${c.name}`);
    }
    if (pick.length) await purgeUrls(pick.flatMap((c) => [c.key, ...c.extra]));
    return { moved, bytes, skipped: keys.length - pick.length };
  }

  async function restore(trashKey: string, scope: { organizationId: string | null }) {
    const list = trash.get().entries;
    const i = list.findIndex((e) => e.trashKey === trashKey && (!scope.organizationId || e.file?.organizationId === scope.organizationId));
    if (i < 0) return null;
    const e = list[i];
    await storage.move(e.trashKey, e.key);
    for (const x of e.extra) await storage.move(x.trashKey, x.key).catch(() => undefined);
    if (e.file) {
      const { createdAt: _c, updatedAt: _u, ...rest } = e.file;
      await store.createFile(rest);
    }
    list.splice(i, 1);
    trash.save();
    return e;
  }

  /** Delete trash older than TRASH_DAYS for good. */
  async function purge() {
    const cutoff = now() - TRASH_DAYS * DAY;
    const list = trash.get().entries;
    const old = list.filter((e) => Date.parse(e.at) < cutoff);
    for (const e of old) {
      await storage.remove(e.trashKey).catch(() => undefined);
      for (const x of e.extra) await storage.remove(x.trashKey).catch(() => undefined);
    }
    trash.get().entries = list.filter((e) => !old.includes(e));
    trash.save();
    return { deleted: old.length, bytes: old.reduce((n, e) => n + e.size, 0) };
  }

  const trashList = (scope: { organizationId: string | null }) =>
    trash.get().entries.filter((e) => !scope.organizationId || e.file?.organizationId === scope.organizationId).map((e) => ({ ...e, deleteAfter: new Date(Date.parse(e.at) + TRASH_DAYS * DAY).toISOString() }));

  return { report, toTrash, restore, purge, trashList, flush: () => trash.flush() };
}
export type Cleanup = ReturnType<typeof createCleanup>;

export function registerCleanupJobs(queue: JobQueue, cleanup: Cleanup) {
  queue.handle("storage.cleanup", async ({ job, progress }) => cleanup.toTrash({ organizationId: job.payload.organizationId ?? null, projectId: job.payload.projectId }, job.payload.keys ?? [], job.createdBy, progress));
  queue.handle("storage.purge", async () => cleanup.purge());
}
