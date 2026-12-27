"use client";

import { useEffect, useState } from "react";
import { Download, Eye, FileDown, Save } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Button, Card, Field, Input, Notice, PageHeader, ProjectPicker, RoleGate, Select, Spinner } from "@/components/admin/ui";
import { download, useAdminProjects } from "@/lib/adminApi";
import { api, openPdf, send, useJobWatch, type Job } from "@/lib/automationApi";

type Template = { style: "classic" | "minimal"; showPrice: boolean; showPlan: boolean; showContact: boolean; footer: string };
type Info = { template: Template; showPrices: boolean; branding: { primaryColor: string; accentColor: string; logo: boolean } };

/** PDF unit sheets (P9 week 31): one branded A4 page per unit, for one unit or a whole batch. */
export default function PdfSheetsPage() {
  const { projects, selected, choose } = useAdminProjects();
  const [info, setInfo] = useState<Info | null>(null);
  const [t, setT] = useState<Template | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const { job, watch } = useJobWatch((j) => setNote(j.status === "done" ? `Ready: ${String(j.result?.pages ?? "")} page(s).` : `Stopped: ${j.error ?? j.status}`));

  useEffect(() => {
    if (!selected) return;
    setInfo(null);
    void api<Info>(`/api/admin/projects/${selected}/pdf-template`).then((r) => {
      if (!r.ok) return setErr(r.message);
      setErr(null);
      setInfo(r.data);
      setT(r.data.template);
    });
  }, [selected]);

  const save = async () => {
    if (!selected || !t) return;
    setBusy("save");
    const r = await send<{ template: Template }>(`/api/admin/projects/${selected}/pdf-template`, "PUT", t);
    setBusy(null);
    setNote(r.ok ? "Template saved." : r.message);
  };
  const preview = async () => {
    if (!selected || !code.trim()) return setNote("Type a unit code first, e.g. A.1.01");
    setBusy("one");
    const e = await openPdf(`/api/admin/projects/${selected}/pdf/unit/${encodeURIComponent(code.trim())}`);
    setBusy(null);
    setNote(e);
  };
  const batch = async () => {
    if (!selected) return;
    setBusy("batch");
    const r = await send<{ job: Job }>(`/api/admin/projects/${selected}/pdf/batch`, "POST", status ? { status } : {});
    setBusy(null);
    if (!r.ok) return setNote(r.message);
    setNote("Making the PDF… (runs in the background)");
    watch(r.data.job);
  };
  const check = (k: keyof Template, label: string, hint?: string) => (
    <label className="flex items-start gap-2 text-[13px] text-ink-800">
      <input type="checkbox" className="mt-0.5" checked={!!t?.[k]} onChange={(e) => t && setT({ ...t, [k]: e.target.checked })} />
      <span>{label}{hint && <span className="block text-[12px] text-ink-500">{hint}</span>}</span>
    </label>
  );

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader
          eyebrow="Automation"
          title="PDF unit sheets"
          description="A branded A4 page for each unit — logo, colours, status, size, plan and contact. Make one to check, or all at once to send to agents."
          actions={projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />}
        />
        {note && <Notice className="mb-4">{note}</Notice>}
        {err ? <Notice tone="error">{err}</Notice> : !info || !t ? <Spinner /> : (
          <div className="grid gap-6 lg:grid-cols-2" data-pdf-page>
            <Card title="Template" actions={<Button size="sm" variant="primary" icon={<Save className="h-4 w-4" />} busy={busy === "save"} onClick={() => void save()}>Save</Button>}>
              <div className="space-y-4">
                <Field label="Look">
                  <Select value={t.style} onChange={(e) => setT({ ...t, style: e.target.value as Template["style"] })}>
                    <option value="classic">Classic — colour band at the top</option>
                    <option value="minimal">Minimal — white, thin lines</option>
                  </Select>
                </Field>
                {check("showPrice", "Show the price", info.showPrices ? undefined : "Prices are hidden on the website for this project, so they stay hidden on the PDF too.")}
                {check("showPlan", "Show the floor plan picture")}
                {check("showContact", "Show contact details")}
                <Field label="Line at the bottom of every page" hint="e.g. “Prices and availability can change. Pictures are for illustration.”">
                  <Input value={t.footer} maxLength={200} onChange={(e) => setT({ ...t, footer: e.target.value })} />
                </Field>
                <p className="text-[12px] text-ink-500">
                  Colours come from Branding <span className="inline-block h-3 w-3 rounded-sm align-middle" style={{ background: info.branding.primaryColor }} /> <span className="inline-block h-3 w-3 rounded-sm align-middle" style={{ background: info.branding.accentColor }} /> · logo {info.branding.logo ? "yes" : "not uploaded yet"}.
                </p>
              </div>
            </Card>
            <div className="space-y-6">
              <Card title="Check one unit">
                <div className="flex gap-2">
                  <Input placeholder="Unit code, e.g. A.1.01" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void preview()} />
                  <Button icon={<Eye className="h-4 w-4" />} busy={busy === "one"} onClick={() => void preview()}>Open PDF</Button>
                </div>
                <p className="mt-2 text-[12px] text-ink-500">Save the template first to see your changes.</p>
              </Card>
              <Card title="All units (batch)">
                <div className="flex flex-wrap gap-2">
                  <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Which units">
                    <option value="">All units</option>
                    <option value="available">Only available</option>
                    <option value="reserved">Only reserved</option>
                    <option value="sold">Only sold</option>
                  </Select>
                  <Button variant="primary" icon={<FileDown className="h-4 w-4" />} busy={busy === "batch" || job?.status === "running" || job?.status === "queued"} onClick={() => void batch()} data-pdf-batch>Make PDF</Button>
                  {job?.status === "done" && <Button icon={<Download className="h-4 w-4" />} onClick={() => void download(`/api/admin/jobs/${job.id}/download`, "unit-sheets.pdf")} data-pdf-download>Download</Button>}
                </div>
                {job && job.status !== "done" && (
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full bg-accent-300" style={{ width: `${Math.round(job.progress * 100)}%` }} /></div>
                )}
                <p className="mt-2 text-[12px] text-ink-500">Big batches run in the background — you can leave this page and download later from Background jobs.</p>
              </Card>
            </div>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
