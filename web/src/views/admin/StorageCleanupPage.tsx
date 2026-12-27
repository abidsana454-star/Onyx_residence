"use client";

import { useEffect, useMemo, useState } from "react";
import { ArchiveRestore, RefreshCw, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Button, Card, EmptyState, Notice, PageHeader, RoleGate, Spinner } from "@/components/admin/ui";
import { timeAgo } from "@/lib/adminApi";
import { formatBytes } from "@/lib/site";
import { api, send, useJobWatch, type Job } from "@/lib/automationApi";

type Candidate = { key: string; size: number; reason: string; kind: string; name: string; fileId: string | null; projectId: string | null; extra: string[] };
type TrashEntry = { trashKey: string; key: string; size: number; at: string; reason: string; file: { name: string } | null };

/** Storage cleanup (P9 week 30): find files nothing uses, move them to a trash you can undo for 7 days. Nothing is deleted at once. */
export default function StorageCleanupPage() {
  const [list, setList] = useState<{ candidates: Candidate[]; totals: { files: number; bytes: number } } | null>(null);
  const [trash, setTrash] = useState<TrashEntry[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const [r, t] = await Promise.all([api<{ candidates: Candidate[]; totals: { files: number; bytes: number } }>("/api/admin/storage/report"), api<{ trash: TrashEntry[] }>("/api/admin/storage/trash")]);
    if (!r.ok) return setErr(r.message);
    setErr(null);
    setList(r.data);
    setPicked(new Set());
    if (t.ok) setTrash(t.data.trash);
  };
  const { job, watch } = useJobWatch((j: Job) => {
    setNote(j.status === "done" ? `Moved ${String(j.result?.moved ?? "")} file(s) to the trash (${formatBytes(Number(j.result?.bytes ?? 0))}). You can restore them for 7 days.` : `Cleanup stopped: ${j.error ?? j.status}`);
    void load();
  });
  useEffect(() => void load(), []);
  const pickedBytes = useMemo(() => (list?.candidates ?? []).filter((c) => picked.has(c.key)).reduce((n, c) => n + c.size, 0), [list, picked]);
  const groups = useMemo(() => {
    const m = new Map<string, Candidate[]>();
    for (const c of list?.candidates ?? []) m.set(c.reason, [...(m.get(c.reason) ?? []), c]);
    return [...m.entries()];
  }, [list]);
  const toggle = (k: string) => setPicked((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  const clean = async () => {
    setBusy(true);
    const r = await send<{ job: Job }>("/api/admin/storage/cleanup", "POST", { keys: [...picked] });
    setBusy(false);
    if (!r.ok) return setNote(r.message);
    setNote("Moving to trash…");
    watch(r.data.job);
  };
  const restore = async (t: TrashEntry) => {
    const r = await send("/api/admin/storage/restore", "POST", { trashKey: t.trashKey });
    setNote(r.ok ? `Restored ${t.file?.name ?? t.key}.` : r.message);
    void load();
  };

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader
          eyebrow="Automation"
          title="Storage cleanup"
          description="Files nothing uses any more — old 3D models, renders not in any camera view, uploads that never finished. Tick what to remove: it goes to a trash for 7 days first, so you can undo."
          actions={<Button icon={<RefreshCw className="h-4 w-4" />} onClick={() => void load()}>Check again</Button>}
        />
        {note && <Notice className="mb-4" tone={job?.status === "failed" ? "error" : "info"}>{note}</Notice>}
        {err ? <Notice tone="error">{err}</Notice> : !list ? <Spinner /> : (
          <div className="space-y-6" data-cleanup-page>
            <Card
              title={`Not used: ${list.totals.files} file${list.totals.files === 1 ? "" : "s"} · ${formatBytes(list.totals.bytes)}`}
              actions={
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => setPicked(picked.size === list.candidates.length ? new Set() : new Set(list.candidates.map((c) => c.key)))}>{picked.size === list.candidates.length && picked.size ? "Untick all" : "Tick all"}</Button>
                  <Button size="sm" variant="primary" icon={<Trash2 className="h-4 w-4" />} disabled={!picked.size} busy={busy || job?.status === "running" || job?.status === "queued"} onClick={() => void clean()} data-cleanup-go>
                    Move {picked.size || ""} to trash{picked.size ? ` (${formatBytes(pickedBytes)})` : ""}
                  </Button>
                </div>
              }
            >
              {list.candidates.length === 0 ? <EmptyState icon={<Trash2 className="h-5 w-5" />} title="Nothing to clean">Every stored file is in use.</EmptyState> : (
                <div className="space-y-5">
                  {groups.map(([reason, cs]) => (
                    <div key={reason}>
                      <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-500">{reason} · {cs.length}</p>
                      <ul className="divide-y divide-line rounded-xl border border-line">
                        {cs.map((c) => (
                          <li key={c.key}>
                            <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-[13px]">
                              <input type="checkbox" checked={picked.has(c.key)} onChange={() => toggle(c.key)} data-cleanup-item={c.name} />
                              <span className="min-w-0 flex-1 truncate text-ink-900">{c.name}</span>
                              {c.extra.length > 0 && <span className="text-[11px] text-ink-500">+{c.extra.length} sizes</span>}
                              <span className="w-20 text-right text-ink-600">{formatBytes(c.size)}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card title={`Trash · ${trash.length}`} icon={<ArchiveRestore className="h-4 w-4" />}>
              {trash.length === 0 ? <p className="text-[13px] text-ink-500">The trash is empty. Files stay here 7 days, then are deleted for good.</p> : (
                <ul className="divide-y divide-line text-[13px]" data-trash-list>
                  {trash.map((t) => (
                    <li key={t.trashKey} className="flex items-center gap-3 py-2">
                      <span className="min-w-0 flex-1 truncate text-ink-900">{t.file?.name ?? t.key.split("/").pop()}</span>
                      <span className="text-ink-500">{formatBytes(t.size)} · {timeAgo(t.at)}</span>
                      <Button size="sm" icon={<ArchiveRestore className="h-4 w-4" />} onClick={() => void restore(t)}>Restore</Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
