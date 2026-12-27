"use client";

import { useEffect, useState } from "react";
import { FlaskConical, RefreshCw, Save } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, Card, Field, Input, Notice, PageHeader, ProjectPicker, RoleGate, Select, Spinner } from "@/components/admin/ui";
import { timeAgo, useAdminProjects } from "@/lib/adminApi";
import { api, send, useJobWatch, type Job } from "@/lib/automationApi";

type Sync = { enabled: boolean; url: string; format: "auto" | "csv" | "json"; everyMinutes: number; fields: ("status" | "price")[]; lastRunAt: string | null; lastOk: boolean | null; lastMessage: string | null };
type Change = { code: string; status?: string; price?: number | null; before: { status: string; price: number | null } };
type Preview = { rows: number; changes: Change[]; totalChanges: number; unknown: string[]; invalid: { line: number; message: string }[]; unchanged: number };
const EVERY = [[15, "Every 15 minutes"], [60, "Every hour"], [360, "Every 6 hours"], [1440, "Once a day"]] as const;
const money = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("en-US"));

/** Data sync (P9 week 31): read unit status / price from a Google Sheet, CSV or JSON link on a schedule. */
export default function DataSyncPage() {
  const { projects, selected, choose } = useAdminProjects();
  const [s, setS] = useState<Sync | null>(null);
  const [csvUrl, setCsvUrl] = useState<string | null>(null);
  const [prev, setPrev] = useState<Preview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "info" | "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = async (id: string) => {
    const r = await api<{ sync: Sync; csvUrl: string | null }>(`/api/admin/projects/${id}/sync`);
    if (!r.ok) return setErr(r.message);
    setErr(null);
    setS(r.data.sync);
    setCsvUrl(r.data.csvUrl);
  };
  const { job, watch } = useJobWatch((j: Job) => {
    setNote(j.status === "done" ? { tone: "ok", text: `Sync done: ${String(j.result?.changed ?? 0)} unit(s) updated.` } : { tone: "error", text: `Sync failed: ${j.error ?? j.status}` });
    if (selected) void load(selected);
  });
  useEffect(() => {
    if (!selected) return;
    setS(null);
    setPrev(null);
    void load(selected);
  }, [selected]);

  const save = async () => {
    if (!selected || !s) return;
    setBusy("save");
    const r = await send<{ sync: Sync; csvUrl: string | null }>(`/api/admin/projects/${selected}/sync`, "PUT", { enabled: s.enabled, url: s.url, format: s.format, everyMinutes: s.everyMinutes, fields: s.fields });
    setBusy(null);
    if (!r.ok) return setNote({ tone: "error", text: r.message });
    setS(r.data.sync);
    setCsvUrl(r.data.csvUrl);
    setNote({ tone: "ok", text: r.data.sync.enabled ? `Saved — it will check the link every ${r.data.sync.everyMinutes} minutes.` : "Saved (automatic sync is off)." });
  };
  const test = async () => {
    if (!selected) return;
    setBusy("test");
    const r = await send<{ preview: Preview }>(`/api/admin/projects/${selected}/sync/test`, "POST", {});
    setBusy(null);
    if (!r.ok) return setNote({ tone: "error", text: r.message });
    setPrev(r.data.preview);
    setNote({ tone: "info", text: "Preview only — nothing has changed yet." });
  };
  const run = async () => {
    if (!selected) return;
    setBusy("run");
    const r = await send<{ job: Job }>(`/api/admin/projects/${selected}/sync/run`, "POST", {});
    setBusy(null);
    if (!r.ok) return setNote({ tone: "error", text: r.message });
    setNote({ tone: "info", text: "Syncing…" });
    watch(r.data.job);
  };
  const field = (f: "status" | "price", label: string) => (
    <label className="flex items-center gap-2 text-[13px] text-ink-800">
      <input type="checkbox" checked={!!s?.fields.includes(f)} onChange={(e) => s && setS({ ...s, fields: e.target.checked ? [...new Set([...s.fields, f])] : s.fields.filter((x) => x !== f) })} />
      {label}
    </label>
  );

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader
          eyebrow="Automation"
          title="Data sync"
          description="If the sales team keeps unit status and prices in a Google Sheet (or a CSV / JSON link), the website can read it by itself. Columns: code, status, price."
          actions={projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />}
        />
        {note && <Notice className="mb-4" tone={note.tone}>{note.text}</Notice>}
        {err ? <Notice tone="error">{err}</Notice> : !s ? <Spinner /> : (
          <div className="space-y-6" data-sync-page>
            <Card title="Link and schedule" actions={<Button size="sm" variant="primary" icon={<Save className="h-4 w-4" />} busy={busy === "save"} onClick={() => void save()}>Save</Button>}>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Link" hint="Google Sheet: Share → “Anyone with the link can view”, then paste the normal link here." className="md:col-span-2">
                  <Input placeholder="https://docs.google.com/spreadsheets/d/…" value={s.url} onChange={(e) => setS({ ...s, url: e.target.value })} data-sync-url />
                </Field>
                <Field label="Format">
                  <Select value={s.format} onChange={(e) => setS({ ...s, format: e.target.value as Sync["format"] })}>
                    <option value="auto">Find out by itself</option>
                    <option value="csv">CSV / Google Sheet</option>
                    <option value="json">JSON</option>
                  </Select>
                </Field>
                <Field label="How often">
                  <Select value={s.everyMinutes} onChange={(e) => setS({ ...s, everyMinutes: Number(e.target.value) })}>
                    {EVERY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </Select>
                </Field>
                <div className="space-y-2">
                  <p className="text-[12px] font-semibold text-ink-700">What the sync may change</p>
                  {field("status", "Status (available / reserved / sold)")}
                  {field("price", "Price")}
                </div>
                <label className="flex items-center gap-2 self-end text-[13px] font-semibold text-ink-900">
                  <input type="checkbox" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} data-sync-enabled />
                  Sync automatically
                </label>
              </div>
              {csvUrl && csvUrl !== s.url && <p className="mt-3 truncate text-[12px] text-ink-500">Reads: {csvUrl}</p>}
            </Card>
            <Card
              title="Test and run"
              actions={<div className="flex gap-2"><Button size="sm" icon={<FlaskConical className="h-4 w-4" />} busy={busy === "test"} onClick={() => void test()} data-sync-test>Test (preview)</Button><Button size="sm" variant="primary" icon={<RefreshCw className="h-4 w-4" />} busy={busy === "run" || job?.status === "running" || job?.status === "queued"} onClick={() => void run()} data-sync-run>Sync now</Button></div>}
            >
              <p className="text-[13px] text-ink-600">
                Last sync: {s.lastRunAt ? <>{timeAgo(s.lastRunAt)} · <Badge tone={s.lastOk ? "available" : "sold"}>{s.lastOk ? "OK" : "Failed"}</Badge> {s.lastMessage}</> : "never"}
              </p>
              {prev && (
                <div className="mt-4 space-y-3 text-[13px]" data-sync-preview>
                  <p className="text-ink-800"><b>{prev.rows}</b> rows read · <b>{prev.totalChanges}</b> unit(s) would change · {prev.unchanged} already the same</p>
                  {prev.changes.length > 0 && (
                    <table className="w-full">
                      <thead><tr className="text-left text-[11px] uppercase tracking-[0.1em] text-ink-500"><th className="py-1">Unit</th><th>Status</th><th className="text-right">Price</th></tr></thead>
                      <tbody>
                        {prev.changes.slice(0, 50).map((c) => (
                          <tr key={c.code} className="border-t border-line">
                            <td className="py-1.5 font-semibold text-ink-900">{c.code}</td>
                            <td>{c.status ? <>{c.before.status} → <b>{c.status}</b></> : <span className="text-ink-500">{c.before.status}</span>}</td>
                            <td className="text-right">{c.price !== undefined ? <>{money(c.before.price)} → <b>{money(c.price)}</b></> : <span className="text-ink-500">{money(c.before.price)}</span>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {prev.unknown.length > 0 && <Notice tone="warn">Codes not in this project (skipped): {prev.unknown.slice(0, 20).join(", ")}{prev.unknown.length > 20 ? " …" : ""}</Notice>}
                  {prev.invalid.length > 0 && <Notice tone="warn">Rows with problems (skipped): {prev.invalid.slice(0, 8).map((i) => `line ${i.line}: ${i.message}`).join(" · ")}</Notice>}
                </div>
              )}
            </Card>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
