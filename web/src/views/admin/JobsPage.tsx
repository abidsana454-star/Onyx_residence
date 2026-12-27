"use client";

import { useEffect, useState } from "react";
import { Ban, Download, ListChecks, RefreshCw, RotateCcw } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, Card, EmptyState, Notice, PageHeader, RoleGate, Select, Spinner } from "@/components/admin/ui";
import { download, timeAgo } from "@/lib/adminApi";
import { api, send, JOB_LABEL, STATUS_LABEL, type Job, type JobStatus, type JobType } from "@/lib/automationApi";

const TONE: Record<JobStatus, "neutral" | "available" | "reserved" | "sold" | "accent"> = { queued: "neutral", running: "accent", done: "available", failed: "sold", cancelled: "reserved" };

/** Background jobs (P9 week 30): everything heavy runs here — with progress, automatic retries and a manual "run again". */
export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<"" | JobStatus>("");
  const [type, setType] = useState<"" | JobType>("");
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    const q = new URLSearchParams({ ...(status ? { status } : {}), ...(type ? { type } : {}), limit: "200" });
    const r = await api<{ jobs: Job[]; counts: Record<string, number> }>(`/api/admin/jobs?${q}`);
    if (!r.ok) return setErr(r.message);
    setErr(null);
    setJobs(r.data.jobs);
    setCounts(r.data.counts);
  };
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, type]);

  const act = async (j: Job, action: "retry" | "cancel") => {
    setBusy(j.id + action);
    const r = await send<{ job: Job }>(`/api/admin/jobs/${j.id}/${action}`, "POST", {});
    setBusy(null);
    setNote(r.ok ? (action === "retry" ? `"${j.title}" will run again.` : `"${j.title}" cancelled.`) : r.message);
    void load();
  };

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader
          eyebrow="Automation"
          title="Background jobs"
          description="Heavy work (picture sizes, masks, PDF sheets, data sync, cleanup) runs here so the admin never freezes. A failed job tries again by itself (up to 3 times, waiting longer each time)."
          actions={<Button icon={<RefreshCw className="h-4 w-4" />} onClick={() => void load()}>Refresh</Button>}
        />
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5" data-job-counts>
          {(["queued", "running", "done", "failed", "cancelled"] as JobStatus[]).map((s) => (
            <button key={s} onClick={() => setStatus(status === s ? "" : s)} className={`rounded-2xl border p-3 text-left ${status === s ? "border-accent-300 bg-accent-100/40" : "border-line bg-surface"}`}>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-500">{STATUS_LABEL[s]}</p>
              <p className="mt-1 text-[22px] font-semibold text-ink-900">{counts[s] ?? 0}</p>
            </button>
          ))}
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          <Select value={type} onChange={(e) => setType(e.target.value as JobType | "")} aria-label="Job type">
            <option value="">All kinds</option>
            {(Object.keys(JOB_LABEL) as JobType[]).map((t) => <option key={t} value={t}>{JOB_LABEL[t]}</option>)}
          </Select>
          {status && <Button size="sm" onClick={() => setStatus("")}>Show all statuses</Button>}
        </div>
        {note && <Notice className="mb-3">{note}</Notice>}
        {err ? <Notice tone="error">{err}</Notice> : !jobs ? <Spinner /> : jobs.length === 0 ? (
          <Card><EmptyState icon={<ListChecks className="h-5 w-5" />} title="No jobs yet">Upload a render, build masks or make PDF sheets — the work shows up here.</EmptyState></Card>
        ) : (
          <Card bodyClassName="p-0">
            <ul className="divide-y divide-line" data-jobs-list>
              {jobs.map((j) => (
                <li key={j.id} className="flex flex-wrap items-center gap-3 px-4 py-3" data-job={j.status}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={TONE[j.status]}>{STATUS_LABEL[j.status]}</Badge>
                      <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-500">{JOB_LABEL[j.type] ?? j.type}</span>
                    </div>
                    <p className="mt-1 truncate text-[14px] font-semibold text-ink-900">{j.title}</p>
                    <p className="text-[12px] text-ink-500">
                      {j.message ?? ""}{j.error && j.status !== "done" ? ` · ${j.error}` : ""} · {timeAgo(j.createdAt)}{j.attempts > 1 ? ` · ${j.attempts} tries` : ""}
                    </p>
                    {(j.status === "running" || j.status === "queued") && (
                      <div className="mt-2 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-surface-2">
                        <span className="block h-full bg-accent-300 transition-all" style={{ width: `${Math.round(j.progress * 100)}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {j.type === "pdf.batch" && j.status === "done" && (
                      <Button size="sm" variant="primary" icon={<Download className="h-4 w-4" />} onClick={() => void download(`/api/admin/jobs/${j.id}/download`, "unit-sheets.pdf")}>Download</Button>
                    )}
                    {(j.status === "failed" || j.status === "cancelled") && (
                      <Button size="sm" icon={<RotateCcw className="h-4 w-4" />} busy={busy === j.id + "retry"} onClick={() => void act(j, "retry")}>Run again</Button>
                    )}
                    {(j.status === "queued" || j.status === "running") && (
                      <Button size="sm" icon={<Ban className="h-4 w-4" />} busy={busy === j.id + "cancel"} onClick={() => void act(j, "cancel")}>Cancel</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </AdminPage>
    </RoleGate>
  );
}
