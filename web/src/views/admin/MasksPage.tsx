"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileImage, Layers3, Save, ScanLine, Trash2, Upload, Wand2 } from "lucide-react";
import { Link } from "@/lib/router";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, Card, EmptyState, Notice, PageHeader, ProjectPicker, RoleGate, Select, Spinner, inputCls } from "@/components/admin/ui";
import { api, send, useAdminProjects, type CameraView, type InvUnit, type MaskRec, type UnitPage } from "@/lib/adminApi";
import { codeFromName, inside, parseLegend, readPixels, regionFromMaskFile, regionsFromIdImage, type Region } from "@/lib/maskPipeline";
import { cn } from "@/utils/cn";

const HUE = (i: number) => `hsl(${(i * 47) % 360} 80% 60%)`;

/**
 * Mask manager (roadmap week 25): upload the ID pass (one colour per unit) or one mask file per unit, run the pipeline
 * in the browser, check the outlines over the render, fix unit codes, save. No developer needed.
 */
export default function MasksPage() {
  const { projects, selected, choose } = useAdminProjects();
  const [views, setViews] = useState<CameraView[] | null>(null);
  const [viewId, setViewId] = useState<string>("");
  const [frame, setFrame] = useState(0);
  const [units, setUnits] = useState<InvUnit[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [source, setSource] = useState<"saved" | "pipeline">("saved");
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<"run" | "save" | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error" | "warn" | "info"; text: string; list?: string[] } | null>(null);
  const [legendText, setLegendText] = useState("");
  const [opacity, setOpacity] = useState(0.45);
  const idInput = useRef<HTMLInputElement>(null);
  const maskInput = useRef<HTMLInputElement>(null);
  const legendInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!selected) return;
    setViews(null);
    void api<{ views: CameraView[] }>(`/api/admin/projects/${selected}/views`).then((r) => {
      if (!r.ok) return setMsg({ tone: "error", text: r.message });
      setViews(r.data.views);
      setViewId(r.data.views.find((v) => v.isDefault)?.id ?? r.data.views[0]?.id ?? "");
      setFrame(0);
    });
    // all unit codes (for the code list + checks)
    void (async () => {
      const all: InvUnit[] = [];
      for (let page = 1; page < 60; page++) {
        const r = await api<UnitPage>(`/api/admin/projects/${selected}/units?pageSize=200&page=${page}`);
        if (!r.ok) break;
        all.push(...r.data.items);
        if (page >= r.data.pages) break;
      }
      setUnits(all);
    })();
  }, [selected]);

  const view = views?.find((v) => v.id === viewId) ?? null;
  const frameCount = view ? Math.max(view.frames.day.length, 1) : 0;
  const img = view?.frameFiles.day[frame] ?? view?.frameFiles.night[frame] ?? null;

  // saved masks of this frame
  const loadSaved = async () => {
    if (!selected || !view) return;
    const r = await api<{ masks: MaskRec[] }>(`/api/admin/projects/${selected}/views/${view.id}/masks?frame=${frame}`);
    if (!r.ok) return setMsg({ tone: "error", text: r.message });
    setRegions(r.data.masks.map((m, i) => ({ id: `s${i}`, color: HUE(i), pixels: 0, points: m.points, code: m.code, source: "saved" })));
    setSource("saved");
    setPicked(null);
  };
  useEffect(() => {
    setRegions([]);
    void loadSaved();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewId, frame, selected]);

  const codes = useMemo(() => new Set(units.map((u) => u.code.toUpperCase())), [units]);
  const problems = useMemo(() => {
    const count = new Map<string, number>();
    for (const r of regions) if (r.code) count.set(r.code.toUpperCase(), (count.get(r.code.toUpperCase()) ?? 0) + 1);
    return new Map(regions.map((r) => {
      const c = r.code?.toUpperCase() ?? "";
      return [r.id, !c ? "Choose the unit" : !codes.has(c) ? "Unknown unit" : (count.get(c) ?? 0) > 1 ? "Used twice" : null] as const;
    }));
  }, [regions, codes]);
  const bad = [...problems.values()].filter(Boolean).length;

  const runId = async (file: File | undefined) => {
    if (!file) return;
    setBusy("run");
    setMsg(null);
    try {
      const px = await readPixels(file);
      if (img && Math.abs(px.naturalWidth / px.naturalHeight - img.width / img.height) > 0.01)
        throw new Error(`The ID image is ${px.naturalWidth}×${px.naturalHeight} but the render is ${img.width}×${img.height} — export the ID pass from the same camera at the same aspect ratio.`);
      const legend = legendText.trim() ? parseLegend(legendText) : undefined;
      const found = regionsFromIdImage(px, { legend });
      if (!found.length) throw new Error("No coloured areas found. The ID pass should have one flat colour per unit on a black or white background.");
      setRegions(found);
      setSource("pipeline");
      const named = found.filter((r) => r.code).length;
      setMsg({ tone: "info", text: `Found ${found.length} areas${legend ? `, ${named} named from the colour list` : ""}. ${named < found.length ? "Click each area (or its row) and choose its unit code, then Save." : "Check them and Save."}` });
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message });
    }
    setBusy(null);
  };
  const runFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy("run");
    setMsg(null);
    const out: Region[] = [];
    const skipped: string[] = [];
    for (const f of Array.from(list)) {
      try {
        const r = regionFromMaskFile(await readPixels(f), f.name);
        if (r) out.push({ ...r, color: HUE(out.length) });
        else skipped.push(`${f.name}: empty mask`);
      } catch {
        skipped.push(`${f.name}: can't be read`);
      }
    }
    setRegions(out);
    setSource("pipeline");
    setBusy(null);
    setMsg({ tone: skipped.length ? "warn" : "info", text: `${out.length} masks read; codes taken from the file names (e.g. A.3.02.png).`, list: skipped });
  };

  const save = async () => {
    if (!selected || !view) return;
    setBusy("save");
    const r = await send<{ saved: number }>(`/api/admin/projects/${selected}/views/${view.id}/masks`, "PUT", { frame, masks: regions.map((x) => ({ code: x.code, points: x.points })) });
    setBusy(null);
    if (!r.ok) return setMsg({ tone: "error", text: r.message, list: r.errors });
    setMsg({ tone: "ok", text: `Saved ${r.data.saved} clickable unit areas on frame ${frame + 1}. The website uses them straight away.` });
    void loadSaved();
  };

  const onPreviewClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 100, y = ((e.clientY - box.top) / box.height) * 100;
    const hit = [...regions].reverse().find((r) => inside(r.points, x, y));
    setPicked(hit?.id ?? null);
    if (hit) document.getElementById(`region-${hit.id}`)?.focus();
  };

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage wide>
        <PageHeader eyebrow="Media" title="Masks" description="Masks make units clickable on a render. Upload the ID pass from the 3D team (one flat colour per unit) or one mask file per unit — the outlines are traced for you." actions={projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />} />
        {!views ? (
          <Spinner />
        ) : views.length === 0 ? (
          <Card><EmptyState icon={<Layers3 className="h-5 w-5" />} title="No camera views yet">Add a view and its renders first on <Link to="/admin/views" className="text-accent-300 underline">Camera views</Link>.</EmptyState></Card>
        ) : (
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2" data-mask-target>
                <Select value={viewId} onChange={(e) => (setViewId(e.target.value), setFrame(0))} className="w-auto" aria-label="View">
                  {views.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                </Select>
                {frameCount > 1 && (
                  <Select value={frame} onChange={(e) => setFrame(Number(e.target.value))} className="w-auto" aria-label="Frame">
                    {Array.from({ length: frameCount }, (_, i) => <option key={i} value={i}>Frame {i + 1}{view?.maskCounts[String(i)] ? ` · ${view.maskCounts[String(i)]} masks` : ""}</option>)}
                  </Select>
                )}
                <label className="ml-auto flex items-center gap-2 text-[12px] text-ink-500">Overlay
                  <input type="range" min={0.1} max={0.9} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-24" aria-label="Overlay strength" />
                </label>
              </div>
              <div className="relative overflow-hidden rounded-panel bg-canvas ring-1 ring-line" style={{ aspectRatio: img ? `${img.width} / ${img.height}` : "16 / 9" }} data-mask-preview>
                {img?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img.url} alt="Render" className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <div className="absolute inset-0 grid place-items-center text-[13px] text-ink-500">This view has no render yet</div>
                )}
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full cursor-crosshair" onClick={onPreviewClick} role="img" aria-label="Unit outlines">
                  {regions.map((r) => {
                    const prob = problems.get(r.id);
                    const on = picked === r.id;
                    return (
                      <polygon key={r.id} points={r.points.map((p) => p.join(",")).join(" ")} fill={prob ? "#e5484d" : r.color} fillOpacity={on ? Math.min(0.9, opacity + 0.25) : opacity} stroke={on ? "#fff" : prob ? "#e5484d" : "#fff"} strokeOpacity={on ? 1 : 0.7} strokeWidth={on ? 0.35 : 0.15} vectorEffect="non-scaling-stroke" data-polygon={r.code ?? ""} />
                    );
                  })}
                </svg>
                {/* labels in HTML so they stay sharp and undistorted at any size */}
                {regions.map((r) => {
                  const xs = r.points.map((p) => p[0]), ys = r.points.map((p) => p[1]);
                  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
                  return (
                    <span key={`t-${r.id}`} className={cn("pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[11px] font-semibold shadow", problems.get(r.id) ? "bg-sold text-white" : "bg-black/70 text-white")} style={{ left: `${cx}%`, top: `${cy}%` }}>
                      {r.code ?? "?"}
                    </span>
                  );
                })}
              </div>
              <p className="text-[12px] text-ink-500">{source === "saved" ? `Showing the saved masks of frame ${frame + 1}.` : "Showing the pipeline result — not saved yet."} Click an area to pick it.</p>
            </div>

            <div className="space-y-4">
              <Card title="1 · Run the pipeline" icon={<Wand2 className="h-4 w-4 text-accent-400" />}>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button onClick={() => idInput.current?.click()} busy={busy === "run"} icon={<ScanLine className="h-4 w-4" />} data-run-id>ID image</Button>
                  <Button onClick={() => maskInput.current?.click()} busy={busy === "run"} icon={<FileImage className="h-4 w-4" />}>Mask files</Button>
                </div>
                <input ref={idInput} type="file" accept="image/png,image/webp" className="sr-only" onChange={(e) => (void runId(e.target.files?.[0]), (e.target.value = ""))} data-id-input aria-label="ID image" />
                <input ref={maskInput} type="file" multiple accept="image/png,image/webp" className="sr-only" onChange={(e) => (void runFiles(e.target.files), (e.target.value = ""))} data-maskfiles-input aria-label="Mask files" />
                <details className="mt-3 text-[12px] text-ink-600">
                  <summary className="cursor-pointer font-semibold text-ink-700">Colour list (optional) — names areas automatically</summary>
                  <p className="mt-1.5">One line per unit: colour, unit code. e.g. <code className="text-ink-800">#FF0000, A.1.01</code></p>
                  <textarea value={legendText} onChange={(e) => setLegendText(e.target.value)} rows={4} className={cn(inputCls, "mt-1.5 h-auto py-2 font-mono text-[12px]")} placeholder={"#FF0000, A.1.01\n#00FF00, A.1.02"} data-legend aria-label="Colour list" />
                  <Button size="sm" variant="ghost" className="mt-1" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => legendInput.current?.click()}>Load CSV</Button>
                  <input ref={legendInput} type="file" accept=".csv,.txt" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setLegendText(await f.text()); }} />
                </details>
              </Card>

              <Card title={<>2 · Check unit codes <Badge tone={bad ? "sold" : regions.length ? "available" : "neutral"}>{regions.length - bad}/{regions.length} ok</Badge></>} bodyClassName="p-0">
                {msg && (
                  <div className="p-3 pb-0">
                    <Notice tone={msg.tone}>
                      {msg.text}
                      {msg.list && msg.list.length > 0 && <ul className="mt-1 list-disc pl-4">{msg.list.slice(0, 8).map((x) => <li key={x}>{x}</li>)}</ul>}
                    </Notice>
                  </div>
                )}
                {regions.length === 0 ? (
                  <p className="px-5 py-6 text-center text-[13px] text-ink-500">No masks on this frame yet.</p>
                ) : (
                  <ul className="scrollbar-thin max-h-[420px] divide-y divide-line overflow-y-auto" data-regions>
                    {regions.map((r) => {
                      const prob = problems.get(r.id);
                      return (
                        <li key={r.id} className={cn("flex items-center gap-2.5 px-4 py-2", picked === r.id && "bg-accent-50")} onClick={() => setPicked(r.id)}>
                          <i className="h-4 w-4 shrink-0 rounded" style={{ background: r.color }} />
                          <input
                            id={`region-${r.id}`}
                            list="unit-codes"
                            value={r.code ?? ""}
                            onChange={(e) => setRegions((all) => all.map((x) => (x.id === r.id ? { ...x, code: e.target.value.toUpperCase().trim() || null } : x)))}
                            onBlur={(e) => { const c = codeFromName(e.target.value); if (c && c !== r.code) setRegions((all) => all.map((x) => (x.id === r.id ? { ...x, code: c } : x))); }}
                            placeholder="Unit code"
                            className={cn(inputCls, "h-8 w-32 text-[13px]", prob && "border-sold/70")}
                            aria-label={`Unit code for area ${r.id}`}
                            data-region-code
                          />
                          <span className={cn("min-w-0 flex-1 truncate text-[11px]", prob ? "text-sold" : "text-available")}>{prob ?? "OK"}</span>
                          <span className="hidden text-[10px] text-ink-400 sm:inline">{r.points.length} pts</span>
                          <button onClick={(e) => (e.stopPropagation(), setRegions((all) => all.filter((x) => x.id !== r.id)))} className="grid h-7 w-7 place-items-center rounded text-sold hover:bg-sold-soft" aria-label={`Remove area ${r.code ?? r.id}`}><Trash2 className="h-3.5 w-3.5" /></button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <datalist id="unit-codes">{units.slice(0, 3000).map((u) => <option key={u.id} value={u.code} />)}</datalist>
                <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
                  {source === "pipeline" ? <Button variant="ghost" size="sm" onClick={() => void loadSaved()}>Discard</Button> : <span />}
                  <Button variant="primary" busy={busy === "save"} disabled={bad > 0 || !view} icon={<Save className="h-4 w-4" />} onClick={() => void save()} data-save-masks>
                    3 · Save masks
                  </Button>
                </div>
              </Card>
            </div>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
