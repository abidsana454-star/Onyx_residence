"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, FileWarning, RefreshCw, Upload } from "lucide-react";
import { Link } from "@/lib/router";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, Card, Notice, PageHeader, ProjectPicker, RoleGate, Spinner } from "@/components/admin/ui";
import { download, upload, useAdminProjects } from "@/lib/adminApi";
import { cn } from "@/utils/cn";

type RowError = { row: number; field: string; message: string };
type PreviewRow = { code: string; section: string; action: "insert" | "update" | "unchanged"; changes: Record<string, [unknown, unknown]> };
type Preview = { totalRows: number; inserts: number; updates: number; unchanged: number; newSections: string[]; rows: PreviewRow[]; mode: string };
type Done = { inserted: number; updated: number; unchanged: number; newSections: string[]; totalRows: number };

const fmt = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "number" ? v.toLocaleString("en-US") : String(v));

/** CSV error report the admin can open in Excel and fix row by row. */
function errorCsv(errors: RowError[]) {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  return ["Row,Column,Problem", ...errors.map((e) => `${e.row},${esc(e.field)},${esc(e.message)}`)].join("\r\n");
}

/**
 * Excel import (roadmap week 24): upload → full check (nothing saved) → preview of every change → confirm.
 * Errors come back as a list with row numbers and can be downloaded as a report. Export + template here too.
 */
export default function ImportPage() {
  const { projects, selected, project, choose } = useAdminProjects();
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"upsert" | "insert">("upsert");
  const [createSections, setCreateSections] = useState(false);
  const [busy, setBusy] = useState<"check" | "import" | null>(null);
  const [errors, setErrors] = useState<RowError[] | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const reset = (f: File | null) => {
    setFile(f);
    setErrors(null);
    setPreview(null);
    setDone(null);
    setProblem(null);
  };
  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) return reset(null), setProblem("Please choose an Excel file that ends in .xlsx (in Excel: File → Save as → Excel Workbook).");
    if (f.size > 10 * 1024 * 1024) return reset(null), setProblem("This file is larger than 10 MB.");
    reset(f);
  };
  const qs = (dry: boolean) => `mode=${mode}${createSections ? "&createSections=1" : ""}${dry ? "&dryRun=1" : ""}`;

  const check = async () => {
    if (!file || !selected) return;
    setBusy("check");
    setErrors(null);
    setPreview(null);
    setDone(null);
    setProblem(null);
    const r = await upload<Preview>(`/api/admin/projects/${selected}/units/import?${qs(true)}`, file);
    setBusy(null);
    if (r.ok) return setPreview(r.data);
    const body = r.body as { errors?: RowError[] } | undefined;
    if (body?.errors?.length) setErrors(body.errors);
    else setProblem(r.message);
  };
  const confirm = async () => {
    if (!file || !selected) return;
    setBusy("import");
    const r = await upload<Done>(`/api/admin/projects/${selected}/units/import?${qs(false)}`, file);
    setBusy(null);
    if (r.ok) {
      setDone(r.data);
      setPreview(null);
    } else {
      const body = r.body as { errors?: RowError[] } | undefined;
      if (body?.errors?.length) {
        setErrors(body.errors);
        setPreview(null);
      } else setProblem(r.message);
    }
  };
  const saveReport = () => {
    if (!errors) return;
    const url = URL.createObjectURL(new Blob(["﻿" + errorCsv(errors)], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `import-errors-${file?.name.replace(/\.xlsx$/i, "") ?? "file"}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const dl = async (what: "export" | "template") => {
    if (!selected) return;
    const r = await download(`/api/admin/projects/${selected}/units/${what}`, what === "export" ? "units.xlsx" : "import-template.xlsx");
    if (!r.ok) setProblem(r.message ?? "Download failed");
  };

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader
          eyebrow="Inventory"
          title="Import & export"
          description="Update many units at once from Excel. Nothing is saved until you have seen the preview and pressed Confirm."
          actions={projects && <ProjectPicker projects={projects} value={selected} onChange={(id) => (choose(id), reset(null))} />}
        />
        {!projects ? (
          <Spinner />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-6">
              {/* step 1 */}
              <Card title={<><Step n={1} /> Choose the Excel file</>}>
                <div
                  onDragOver={(e) => (e.preventDefault(), setDrag(true))}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => (e.preventDefault(), setDrag(false), pick(e.dataTransfer.files[0]))}
                  className={cn("flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors", drag ? "border-accent-400 bg-accent-50" : "border-line")}
                  data-dropzone
                >
                  <FileSpreadsheet className="h-10 w-10 text-accent-400" strokeWidth={1.4} />
                  {file ? (
                    <p className="mt-3 text-[14px] text-ink-900"><b>{file.name}</b> <span className="text-ink-500">· {(file.size / 1024).toFixed(0)} KB</span></p>
                  ) : (
                    <p className="mt-3 text-[14px] text-ink-700">Drag the file here, or</p>
                  )}
                  <Button className="mt-3" icon={<Upload className="h-4 w-4" />} onClick={() => input.current?.click()}>{file ? "Choose another file" : "Choose file"}</Button>
                  <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ""))} data-file-input aria-label="Excel file" />
                  <p className="mt-3 text-[12px] text-ink-500">Columns: code, building, floor, rooms, area, status, orientation · optional: terrace, price, type</p>
                </div>
                <fieldset className="mt-5 grid gap-3 sm:grid-cols-2">
                  <legend className="sr-only">Import options</legend>
                  <Option checked={mode === "upsert"} onChange={() => setMode("upsert")} title="Update and add" body="Units already in the project are updated, new codes are added." name="mode" />
                  <Option checked={mode === "insert"} onChange={() => setMode("insert")} title="Only add new units" body="Stops if a code already exists — nothing is overwritten." name="mode" />
                </fieldset>
                <label className="mt-3 flex items-start gap-2.5 text-[13px] text-ink-700">
                  <input type="checkbox" checked={createSections} onChange={(e) => setCreateSections(e.target.checked)} className="mt-0.5" data-create-sections />
                  <span>Create sections that are in the file but not in the project yet <span className="text-ink-500">(otherwise they are reported as errors)</span></span>
                </label>
                <div className="mt-5 flex justify-end">
                  <Button variant="primary" busy={busy === "check"} disabled={!file || !selected || !!busy} onClick={() => void check()} icon={<RefreshCw className="h-4 w-4" />} data-check>
                    Check file
                  </Button>
                </div>
              </Card>

              {problem && <Notice tone="error">{problem}</Notice>}

              {/* errors */}
              {errors && (
                <Card title={<><FileWarning className="h-4 w-4 text-sold" /> {errors.length} problem{errors.length === 1 ? "" : "s"} found — nothing was saved</>} actions={<Button size="sm" icon={<Download className="h-3.5 w-3.5" />} onClick={saveReport} data-error-report>Download error report</Button>} bodyClassName="p-0">
                  <div className="max-h-[420px] overflow-auto">
                    <table className="w-full text-[13px]" data-import-errors>
                      <thead className="sticky top-0 bg-surface text-left text-[11px] uppercase tracking-[0.1em] text-ink-500">
                        <tr className="border-b border-line"><th className="px-5 py-2.5">Row</th><th className="px-3 py-2.5">Column</th><th className="px-3 py-2.5">Problem</th></tr>
                      </thead>
                      <tbody>
                        {errors.slice(0, 500).map((e, i) => (
                          <tr key={i} className="border-b border-line/60 last:border-0">
                            <td className="px-5 py-2 tabular-nums text-ink-900">{e.row || "—"}</td>
                            <td className="px-3 py-2 text-ink-600">{e.field}</td>
                            <td className="px-3 py-2 text-ink-800">{e.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="border-t border-line px-5 py-3 text-[12px] text-ink-500">Fix these rows in Excel, save, and choose the file again. Row numbers match the Excel rows (row 1 is the header).</p>
                </Card>
              )}

              {/* step 2: preview */}
              {preview && (
                <Card title={<><Step n={2} /> Preview — please check</>} data-preview>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Tile label="New units" value={preview.inserts} tone="available" />
                    <Tile label="Updated" value={preview.updates} tone="reserved" />
                    <Tile label="No change" value={preview.unchanged} />
                    <Tile label="Rows in file" value={preview.totalRows} />
                  </div>
                  {preview.newSections.length > 0 && <Notice tone="warn" className="mt-4">New sections will be created: <b>{preview.newSections.join(", ")}</b></Notice>}
                  {preview.inserts + preview.updates === 0 ? (
                    <Notice tone="ok" className="mt-4">Everything in this file already matches the project — nothing to import.</Notice>
                  ) : (
                    <div className="mt-4 max-h-[420px] overflow-auto rounded-xl border border-line">
                      <table className="w-full text-[13px]" data-preview-table>
                        <thead className="sticky top-0 bg-surface text-left text-[11px] uppercase tracking-[0.1em] text-ink-500">
                          <tr className="border-b border-line"><th className="px-4 py-2.5">Unit</th><th className="px-3 py-2.5">What happens</th><th className="px-3 py-2.5">Changes</th></tr>
                        </thead>
                        <tbody>
                          {preview.rows.filter((r) => r.action !== "unchanged").map((r) => (
                            <tr key={`${r.section}|${r.code}`} className="border-b border-line/60 last:border-0">
                              <td className="px-4 py-2 font-semibold text-ink-900">{r.code}</td>
                              <td className="px-3 py-2">{r.action === "insert" ? <Badge tone="available">New</Badge> : <Badge tone="reserved">Update</Badge>}</td>
                              <td className="px-3 py-2 text-ink-700">
                                {r.action === "insert" ? <span className="text-ink-500">added to section {r.section}</span> : Object.entries(r.changes).map(([k, [a, b]]) => (
                                  <span key={k} className="mr-3 inline-block whitespace-nowrap"><span className="text-ink-500">{k}</span> {fmt(a)} → <b className="text-ink-900">{fmt(b)}</b></span>
                                ))}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <Button variant="ghost" onClick={() => reset(null)}>Cancel</Button>
                    <Button variant="primary" busy={busy === "import"} disabled={preview.inserts + preview.updates === 0} onClick={() => void confirm()} icon={<CheckCircle2 className="h-4 w-4" />} data-confirm>
                      Confirm import ({preview.inserts + preview.updates} units)
                    </Button>
                  </div>
                </Card>
              )}

              {done && (
                <Notice tone="ok">
                  <p className="font-semibold">Import finished for {project?.name}.</p>
                  <p className="mt-0.5">{done.inserted} new, {done.updated} updated, {done.unchanged} unchanged{done.newSections.length ? ` · new sections ${done.newSections.join(", ")}` : ""}. The website shows the new data within a minute.</p>
                  <p className="mt-2"><Link to="/admin/units" className="font-semibold underline">Open the units table →</Link></p>
                </Notice>
              )}
            </div>

            {/* side: export + template */}
            <div className="space-y-6">
              <Card title="Download">
                <p className="text-[13px] text-ink-500">The export uses the same columns as the import — edit it in Excel and import it again.</p>
                <div className="mt-4 flex flex-col gap-2">
                  <Button onClick={() => void dl("export")} icon={<Download className="h-4 w-4" />} data-export>Export current units</Button>
                  <Button variant="ghost" onClick={() => void dl("template")} icon={<FileSpreadsheet className="h-4 w-4" />}>Empty template</Button>
                </div>
              </Card>
              <Card title="Rules">
                <ul className="list-disc space-y-1.5 pl-4 text-[13px] text-ink-600">
                  <li><b className="text-ink-800">code</b> = section.floor.number, e.g. A.3.02</li>
                  <li><b className="text-ink-800">status</b>: available, reserved or sold</li>
                  <li><b className="text-ink-800">price</b>: whole number, empty only when sold</li>
                  <li><b className="text-ink-800">area</b> in m², with a dot: 85.5</li>
                  <li><b className="text-ink-800">orientation</b>: N, NE, E, SE, S, SW, W, NW</li>
                  <li><b className="text-ink-800">type</b> (optional) must exist under Unit types</li>
                </ul>
              </Card>
            </div>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}

function Step({ n }: { n: number }) {
  return <span className="grid h-6 w-6 place-items-center rounded-full bg-accent-600 text-[12px] font-bold text-white">{n}</span>;
}
function Option({ checked, onChange, title, body, name }: { checked: boolean; onChange: () => void; title: string; body: string; name: string }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors", checked ? "border-accent-500 bg-accent-50" : "border-line hover:border-ink-300")}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-1" />
      <span>
        <span className="block text-[13px] font-semibold text-ink-900">{title}</span>
        <span className="block text-[12px] text-ink-500">{body}</span>
      </span>
    </label>
  );
}
function Tile({ label, value, tone }: { label: string; value: number; tone?: "available" | "reserved" }) {
  return (
    <div className={cn("rounded-xl border border-line p-3", tone === "available" && "bg-available-soft", tone === "reserved" && "bg-reserved-soft")}>
      <p className={cn("text-[24px] font-semibold tabular-nums", tone === "available" ? "text-available" : tone === "reserved" ? "text-reserved" : "text-ink-900")}>{value.toLocaleString()}</p>
      <p className="text-[12px] text-ink-500">{label}</p>
    </div>
  );
}
