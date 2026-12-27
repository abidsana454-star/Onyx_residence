"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileText, Map as MapIcon, Replace, Trash2, Upload, XCircle } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { UploadQueuePanel } from "@/components/admin/UploadQueuePanel";
import { Badge, Button, Card, EmptyState, Notice, PageHeader, ProjectPicker, RoleGate, Select, Spinner, inputCls } from "@/components/admin/ui";
import { api, useAdminProjects, type UnitType } from "@/lib/adminApi";
import { deleteProjectFile, formatBytes, listProjectFiles, updateProjectFile, type ProjectFile } from "@/lib/mediaApi";
import { imageSize, naturalByName, useUploadQueue } from "@/lib/uploadQueue";
import { uploadFile } from "@/lib/uploads";
import { codeFromName } from "@/lib/maskPipeline";
import { cn } from "@/utils/cn";

type Report = {
  summary: { plans: number; keyPlans: number; units: number; unitsWithPlan: number; errors: number; warnings: number };
  types: { code: string; name: string; units: number; plans: number; keyPlans: number }[];
  issues: { level: "error" | "warn" | "ok"; message: string; fileId?: string }[];
};

/**
 * Plans manager (roadmap week 25): upload floor plans and key plans (many at once), link them to unit types or units,
 * and a validation report that says exactly what is missing or wrong.
 */
export default function PlansPage() {
  const { projects, selected, project, choose } = useAdminProjects();
  const [files, setFiles] = useState<ProjectFile[] | null>(null);
  const [types, setTypes] = useState<UnitType[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [kind, setKind] = useState<"plan" | "key">("plan");
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const q = useUploadQueue();
  const input = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replacing = useRef<ProjectFile | null>(null);

  const load = useCallback(async () => {
    if (!project || !selected) return;
    const [f, t, r] = await Promise.all([listProjectFiles(project.slug), api<{ types: UnitType[] }>(`/api/admin/projects/${selected}/unit-types`), api<Report>(`/api/admin/projects/${selected}/plans/report`)]);
    if ("error" in f) setMsg({ tone: "error", text: f.error });
    else setFiles(f.files.filter((x) => x.kind === "PLAN").sort((a, b) => (a.meta.order ?? 0) - (b.meta.order ?? 0)));
    if (t.ok) setTypes(t.data.types);
    if (r.ok) setReport(r.data);
  }, [project, selected]);
  useEffect(() => {
    setFiles(null);
    setReport(null);
    void load();
  }, [load]);

  const guessFor = (name: string) => {
    const code = codeFromName(name);
    if (code) return [code];
    const up = name.toUpperCase();
    const t = types.find((x) => new RegExp(`(^|[^A-Z0-9])${x.code}([^A-Z0-9]|$)`).test(up));
    return t ? [t.code] : [];
  };

  const uploadMany = async (list: FileList | null) => {
    if (!list?.length || !project) return;
    setMsg(null);
    const picked = Array.from(list).sort(naturalByName);
    const done = await q.start({
      slug: project.slug, kind: "PLAN", files: picked, concurrency: 3,
      meta: async (f) => ({ title: f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 80), type: kind, for: guessFor(f.name), order: (files?.length ?? 0), ...(f.type.startsWith("image/") ? await imageSize(f) : {}) }),
    });
    const ok = done.filter((d) => d.status === "done").length;
    setMsg({ tone: ok === done.length ? "ok" : "error", text: `${ok} of ${done.length} ${kind === "key" ? "key plans" : "plans"} uploaded. Check the links in the table — they were guessed from the file names.` });
    void load();
  };

  const save = async (f: ProjectFile, meta: Record<string, unknown>) => {
    const r = await updateProjectFile(f.id, { meta });
    if (!r.ok) return setMsg({ tone: "error", text: r.error });
    setFiles((all) => all?.map((x) => (x.id === f.id ? r.file : x)) ?? null);
    const rep = await api<Report>(`/api/admin/projects/${selected}/plans/report`);
    if (rep.ok) setReport(rep.data);
  };

  const replace = async (file: File | undefined) => {
    const old = replacing.current;
    if (!file || !old || !project) return;
    setMsg(null);
    const meta = { ...old.meta, ...(file.type.startsWith("image/") ? await imageSize(file) : {}) };
    const up = await uploadFile({ slug: project.slug, file, kind: "PLAN", meta });
    if (!up.ok) return setMsg({ tone: "error", text: up.error });
    await deleteProjectFile(old.id);
    setMsg({ tone: "ok", text: `Replaced “${old.meta.title ?? old.name}” — its links to unit types and units were kept.` });
    void load();
  };

  const level = { error: <XCircle className="h-4 w-4 shrink-0 text-sold" />, warn: <AlertTriangle className="h-4 w-4 shrink-0 text-reserved" />, ok: <CheckCircle2 className="h-4 w-4 shrink-0 text-available" /> };
  const targets = [...types.map((t) => t.code)];

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage wide>
        <PageHeader eyebrow="Media" title="Plans" description="Floor plans show a unit's layout, key plans show where it sits. Link each plan to unit types (T2) or to single units (A.3.02)." actions={projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />} />
        {msg && <Notice tone={msg.tone} className="mb-4">{msg.text}</Notice>}
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-4">
            <Card title="Upload" icon={<Upload className="h-4 w-4 text-accent-400" />}>
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex rounded-full bg-canvas/60 p-1 ring-1 ring-line" role="radiogroup" aria-label="Plan kind">
                  {(["plan", "key"] as const).map((k) => (
                    <button key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={cn("inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold", kind === k ? "bg-accent-600 text-white" : "text-ink-600 hover:text-ink-900")} data-plan-kind={k}>
                      {k === "plan" ? <FileText className="h-3.5 w-3.5" /> : <MapIcon className="h-3.5 w-3.5" />} {k === "plan" ? "Floor plans" : "Key plans"}
                    </button>
                  ))}
                </div>
                <Button variant="primary" icon={<Upload className="h-4 w-4" />} onClick={() => input.current?.click()} disabled={q.running} data-upload-plans>Choose files</Button>
                <input ref={input} type="file" multiple accept=".pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => (void uploadMany(e.target.files), (e.target.value = ""))} data-plans-input aria-label="Plan files" />
                <input ref={replaceInput} type="file" accept=".pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => (void replace(e.target.files?.[0]), (e.target.value = ""))} aria-label="Replacement plan" />
                <p className="text-[12px] text-ink-500">PDF, JPG, PNG or WebP. Name files like <b className="text-ink-700">T2.pdf</b> or <b className="text-ink-700">A.3.02.png</b> and they are linked for you.</p>
              </div>
              <div className="mt-3"><UploadQueuePanel items={q.items} progress={q.progress} running={q.running} onStop={q.stop} onClose={q.clear} /></div>
            </Card>

            <Card title={`All plans${files ? ` (${files.length})` : ""}`} bodyClassName="p-0">
              {!files ? (
                <Spinner />
              ) : files.length === 0 ? (
                <EmptyState icon={<FileText className="h-5 w-5" />} title="No plans yet">Upload the floor plans first, then the key plans.</EmptyState>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-[13px]" data-plans>
                    <thead className="text-left text-[11px] uppercase tracking-[0.1em] text-ink-500">
                      <tr className="border-b border-line"><th className="px-4 py-2.5">Plan</th><th className="px-3 py-2.5">Name</th><th className="px-3 py-2.5">Kind</th><th className="px-3 py-2.5">Linked to</th><th className="px-3 py-2.5" /></tr>
                    </thead>
                    <tbody>
                      {files.map((f) => {
                        const issue = report?.issues.find((i) => i.fileId === f.id && i.level !== "ok");
                        return (
                          <tr key={f.id} className="border-b border-line/60 last:border-0 align-top" data-plan-row={f.meta.title}>
                            <td className="px-4 py-2">
                              <a href={f.url} target="_blank" rel="noreferrer" className="block h-14 w-20 overflow-hidden rounded-md bg-white ring-1 ring-line">
                                {f.contentType.startsWith("image/") && f.url ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={f.url} alt="" className="h-full w-full object-contain" />
                                ) : (
                                  <span className="grid h-full place-items-center text-[11px] font-bold text-sold">PDF</span>
                                )}
                              </a>
                              <p className="mt-1 text-[10px] text-ink-500">{formatBytes(f.size)}{f.meta.width ? ` · ${f.meta.width}×${f.meta.height}` : ""}</p>
                            </td>
                            <td className="px-3 py-2">
                              <input defaultValue={f.meta.title ?? f.name} onBlur={(e) => e.target.value.trim() && e.target.value !== f.meta.title && void save(f, { title: e.target.value.trim() })} className={cn(inputCls, "h-8 text-[13px]")} aria-label={`Name of ${f.name}`} maxLength={80} />
                              {issue && <p className={cn("mt-1 text-[11px]", issue.level === "error" ? "text-sold" : "text-reserved")}>{issue.message}</p>}
                            </td>
                            <td className="px-3 py-2">
                              <Select value={f.meta.type === "key" ? "key" : "plan"} onChange={(e) => void save(f, { type: e.target.value })} className="h-8 w-auto text-[13px]" aria-label={`Kind of ${f.name}`}>
                                <option value="plan">Floor plan</option>
                                <option value="key">Key plan</option>
                              </Select>
                            </td>
                            <td className="px-3 py-2">
                              <input list="plan-targets" defaultValue={((f.meta.for ?? []) as string[]).join(", ")} onBlur={(e) => void save(f, { for: e.target.value })} placeholder="T2, A.3.02 … (empty = all)" className={cn(inputCls, "h-8 text-[13px]")} aria-label={`Links of ${f.name}`} data-plan-for />
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right">
                              <button onClick={() => ((replacing.current = f), replaceInput.current?.click())} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 hover:bg-ink-50 hover:text-ink-900" aria-label={`Replace ${f.name}`} title="Replace file (links kept)"><Replace className="h-4 w-4" /></button>
                              <button onClick={() => window.confirm(`Delete “${f.meta.title ?? f.name}”?`) && void deleteProjectFile(f.id).then(load)} className="grid h-8 w-8 place-items-center rounded-lg text-sold hover:bg-sold-soft" aria-label={`Delete ${f.name}`}><Trash2 className="h-4 w-4" /></button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <datalist id="plan-targets">{targets.map((t) => <option key={t} value={t} />)}</datalist>
                </div>
              )}
            </Card>
          </div>

          <div className="space-y-4">
            <Card title="Validation report" data-plans-report>
              {!report ? (
                <Spinner />
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <Stat n={report.summary.plans} label="floor plans" />
                    <Stat n={report.summary.keyPlans} label="key plans" />
                    <Stat n={`${report.summary.unitsWithPlan}/${report.summary.units}`} label="units with a plan" />
                    <Stat n={report.summary.errors} label="errors" tone={report.summary.errors ? "sold" : "available"} />
                  </div>
                  <ul className="mt-4 space-y-2 text-[13px]" data-report-issues>
                    {report.issues.map((i, k) => (
                      <li key={k} className="flex gap-2 text-ink-700">{level[i.level]}<span>{i.message}</span></li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
            {report && report.types.length > 0 && (
              <Card title="By unit type" bodyClassName="p-0">
                <table className="w-full text-[13px]">
                  <thead className="text-left text-[11px] uppercase tracking-[0.1em] text-ink-500"><tr className="border-b border-line"><th className="px-4 py-2">Type</th><th className="px-2 py-2">Units</th><th className="px-2 py-2">Plans</th><th className="px-2 py-2">Key</th></tr></thead>
                  <tbody>
                    {report.types.map((t) => (
                      <tr key={t.code} className="border-b border-line/60 last:border-0">
                        <td className="px-4 py-2"><b className="text-ink-900">{t.code}</b> <span className="text-ink-500">{t.name}</span></td>
                        <td className="px-2 py-2 tabular-nums text-ink-600">{t.units}</td>
                        <td className="px-2 py-2">{t.plans ? <Badge tone="available">{t.plans}</Badge> : <Badge tone={t.units ? "sold" : "neutral"}>0</Badge>}</td>
                        <td className="px-2 py-2">{t.keyPlans ? <Badge tone="available">{t.keyPlans}</Badge> : <Badge>0</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </div>
        </div>
      </AdminPage>
    </RoleGate>
  );
}

function Stat({ n, label, tone }: { n: number | string; label: string; tone?: "sold" | "available" }) {
  return (
    <div className="rounded-xl border border-line px-2 py-2.5">
      <p className={cn("text-[20px] font-semibold tabular-nums", tone === "sold" ? "text-sold" : tone === "available" ? "text-available" : "text-ink-900")}>{n}</p>
      <p className="text-[11px] text-ink-500">{label}</p>
    </div>
  );
}
