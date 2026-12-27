"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Layers3, Upload, Wand2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, Card, EmptyState, Field, Notice, PageHeader, ProjectPicker, RoleGate, Select, Spinner } from "@/components/admin/ui";
import { Link } from "@/lib/router";
import { timeAgo, useAdminProjects, type CameraView } from "@/lib/adminApi";
import { api, send, uploadMany, useJobWatch, type Job } from "@/lib/automationApi";

type FrameQa = { frame: number; matched: number; unmatched: { color: string; pixels: number; share: number; code: string | null; why: string }[]; missing: string[]; error?: string };
type Qa = {
  report: { builtAt: string; frames: FrameQa[]; neverMasked: string[]; legendUnits: number; totalUnits: number; framesWithIdImage: number; framesTotal: number } | null;
  live: { frames: number; masksPerFrame: number[]; framesWithoutMasks: number[]; neverMasked: string[] };
};

/**
 * Mask pipeline (P9 week 31): upload the ID pass of every frame (+ the colour legend) → one click builds the outlines of all frames.
 * QA: colours with no unit, units missing in a frame, units with no outline anywhere.
 */
export default function MaskPipelinePage() {
  const { projects, selected, choose } = useAdminProjects();
  const [views, setViews] = useState<CameraView[] | null>(null);
  const [viewId, setViewId] = useState("");
  const [qa, setQa] = useState<Qa | null>(null);
  const [legend, setLegend] = useState("");
  const [legendName, setLegendName] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "info" | "ok" | "warn" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const files = useRef<HTMLInputElement>(null);
  const legendInput = useRef<HTMLInputElement>(null);
  const view = views?.find((v) => v.id === viewId) ?? null;

  const loadQa = async (vid = viewId) => {
    if (!selected || !vid) return;
    const r = await api<Qa>(`/api/admin/projects/${selected}/views/${vid}/mask-qa`);
    if (r.ok) setQa(r.data);
  };
  const { job, watch } = useJobWatch((j: Job) => {
    setNote(j.status === "done" ? { tone: "ok", text: `Masks built: ${String(j.result?.masks ?? "")} outlines in ${String(j.result?.frames ?? "")} frame(s). Check the report below.` } : { tone: "error", text: `Stopped: ${j.error ?? j.status}` });
    void loadQa();
  });
  useEffect(() => {
    if (!selected) return;
    setViews(null);
    setQa(null);
    void api<{ views: CameraView[] }>(`/api/admin/projects/${selected}/views`).then((r) => {
      if (!r.ok) return setNote({ tone: "error", text: r.message });
      setViews(r.data.views);
      const first = r.data.views.find((v) => v.isDefault) ?? r.data.views[0];
      setViewId(first?.id ?? "");
    });
  }, [selected]);
  useEffect(() => {
    setQa(null);
    void loadQa(viewId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewId]);

  const uploadIds = async (list: FileList | null) => {
    if (!list?.length || !selected || !viewId) return;
    setBusy("up");
    const all = [...list];
    let saved: number[] = [];
    let errors: string[] = [];
    for (let i = 0; i < all.length; i += 40) {
      const r = await uploadMany<{ saved: number[]; errors: string[]; frames: number }>(`/api/admin/projects/${selected}/views/${viewId}/idpass`, all.slice(i, i + 40));
      if (!r.ok) {
        errors.push(r.message);
        break;
      }
      saved = saved.concat(r.data.saved);
      errors = errors.concat(r.data.errors);
    }
    setBusy(null);
    if (files.current) files.current.value = "";
    setNote({ tone: errors.length ? "warn" : "ok", text: `${saved.length} ID image(s) saved${saved.length ? ` (frames ${saved[0]}–${saved[saved.length - 1]})` : ""}.${errors.length ? ` Problems: ${errors.slice(0, 4).join(" · ")}` : ""}` });
  };
  const pickLegend = async (f: File | undefined) => {
    if (!f) return;
    setLegend((await f.text()).slice(0, 500_000));
    setLegendName(f.name);
  };
  const build = async () => {
    if (!selected || !viewId) return;
    setBusy("build");
    const r = await send<{ job: Job }>(`/api/admin/projects/${selected}/views/${viewId}/mask-build`, "POST", { legend });
    setBusy(null);
    if (!r.ok) return setNote({ tone: "error", text: r.message });
    setNote({ tone: "info", text: "Building masks for every frame… (runs in the background)" });
    watch(r.data.job);
  };
  const rep = qa?.report;
  const problems = rep ? rep.frames.filter((f) => f.error || f.unmatched.length || f.missing.length) : [];

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader
          eyebrow="Automation"
          title="Mask pipeline"
          description="Instead of drawing outlines frame by frame: upload the ID pass (one flat colour per unit) of every frame and the colour legend, then press Build. The QA report shows what still needs fixing."
          actions={projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />}
        />
        {note && <Notice className="mb-4" tone={note.tone}>{note.text}</Notice>}
        {!views ? <Spinner /> : views.length === 0 ? (
          <Card><EmptyState icon={<Layers3 className="h-5 w-5" />} title="No camera views yet">Add a view and its renders first on <Link to="/admin/views" className="text-accent-300 underline">Camera views</Link>.</EmptyState></Card>
        ) : (
          <div className="space-y-6" data-mask-pipeline>
            <Card title="1 · Camera view">
              <Select value={viewId} onChange={(e) => setViewId(e.target.value)} aria-label="Camera view">
                {views.map((v) => <option key={v.id} value={v.id}>{v.label} — {Math.max(v.frames.day.length, v.frames.night.length)} frames</option>)}
              </Select>
            </Card>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="2 · ID images (all frames)">
                <p className="mb-3 text-[13px] text-ink-600">PNG per frame, numbered like the renders: <code>ID_001.png</code>, <code>ID_002.png</code> … ({view ? Math.max(view.frames.day.length, view.frames.night.length) : 0} frames). Up to 40 at a time is fine — pick them all.</p>
                <input ref={files} type="file" accept="image/png,image/webp,image/jpeg" multiple hidden onChange={(e) => void uploadIds(e.target.files)} data-idpass-input />
                <Button icon={<Upload className="h-4 w-4" />} busy={busy === "up"} onClick={() => files.current?.click()}>Upload ID images</Button>
              </Card>
              <Card title="3 · Colour legend (optional)">
                <Field label="CSV: colour, unit code" hint="One line per unit, e.g. #E3A21F,A.1.01 — exported by the 3D team. Without it, colours made from the unit code are used.">
                  <div className="flex items-center gap-2">
                    <input ref={legendInput} type="file" accept=".csv,.txt" hidden onChange={(e) => void pickLegend(e.target.files?.[0])} />
                    <Button onClick={() => legendInput.current?.click()}>Choose legend</Button>
                    <span className="text-[12px] text-ink-500">{legendName ? `${legendName} · ${legend.split(/\r?\n/).filter(Boolean).length} lines` : "none"}</span>
                  </div>
                </Field>
              </Card>
            </div>
            <Card title="4 · Build" actions={<Button variant="primary" icon={<Wand2 className="h-4 w-4" />} busy={busy === "build" || job?.status === "running" || job?.status === "queued"} onClick={() => void build()} data-mask-build>Build all frames</Button>}>
              <p className="text-[13px] text-ink-600">Replaces the outlines of every frame that has an ID image. Frames without one keep their current outlines.</p>
              {job && job.status !== "done" && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full bg-accent-300" style={{ width: `${Math.round(job.progress * 100)}%` }} /></div>}
            </Card>
            <Card title="QA report" data-mask-qa>
              {!qa ? <Spinner /> : (
                <div className="space-y-4 text-[13px]">
                  <div className="flex flex-wrap gap-2">
                    <Badge tone={qa.live.framesWithoutMasks.length ? "reserved" : "available"}>{qa.live.frames - qa.live.framesWithoutMasks.length}/{qa.live.frames} frames have outlines</Badge>
                    <Badge tone={qa.live.neverMasked.length ? "sold" : "available"}>{qa.live.neverMasked.length} unit(s) with no outline anywhere</Badge>
                    {rep && <Badge>Last build {timeAgo(rep.builtAt)} · {rep.framesWithIdImage}/{rep.framesTotal} ID images</Badge>}
                  </div>
                  {qa.live.framesWithoutMasks.length > 0 && <p className="text-ink-700">Frames with no outlines: {qa.live.framesWithoutMasks.slice(0, 40).map((f) => f + 1).join(", ")}{qa.live.framesWithoutMasks.length > 40 ? " …" : ""}</p>}
                  {qa.live.neverMasked.length > 0 && <p className="text-ink-700">Units that cannot be clicked in this view: {qa.live.neverMasked.slice(0, 40).join(", ")}{qa.live.neverMasked.length > 40 ? " …" : ""}</p>}
                  {rep && (problems.length === 0 ? (
                    <p className="flex items-center gap-2 text-available"><CheckCircle2 className="h-4 w-4" /> Every frame matched its legend.</p>
                  ) : (
                    <table className="w-full">
                      <thead><tr className="text-left text-[11px] uppercase tracking-[0.1em] text-ink-500"><th className="py-1">Frame</th><th>OK</th><th>Colours with no unit</th><th>Units not found</th></tr></thead>
                      <tbody>
                        {problems.slice(0, 60).map((f) => (
                          <tr key={f.frame} className="border-t border-line align-top" data-qa-frame={f.frame + 1}>
                            <td className="py-1.5 font-semibold text-ink-900">{f.frame + 1}</td>
                            <td>{f.error ? <span className="text-sold">{f.error}</span> : f.matched}</td>
                            <td>
                              <div className="flex flex-wrap gap-1">
                                {f.unmatched.slice(0, 6).map((u) => <span key={u.color} title={u.why} className="inline-flex items-center gap-1 rounded bg-surface-2 px-1.5 py-0.5 text-[11px]"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: u.color }} />{u.color}{u.code ? ` (${u.code})` : ""}</span>)}
                              </div>
                            </td>
                            <td className="text-ink-600">{f.missing.slice(0, 8).join(", ")}{f.missing.length > 8 ? ` +${f.missing.length - 8}` : ""}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ))}
                  <p className="text-[12px] text-ink-500">“Units not found” is normal for units hidden behind the building from this side. Fix single frames by hand on <Link to="/admin/masks" className="text-accent-300 underline">Masks</Link>.</p>
                </div>
              )}
            </Card>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
