"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { ArrowDown, ArrowUp, Box, CheckCircle2, DoorOpen, ExternalLink, FileText, Image as ImageIcon, LayoutPanelTop, Loader, Pause, Trash2, Upload, X } from "lucide-react";
import { Link } from "@/lib/router";
import type { Unit } from "@/data/units";
import { deleteProjectFile, formatBytes, listProjectFiles, normalizeUnitCode, TOUR_NAMES, updateProjectFile, type ProjectFile, type TourRoom } from "@/lib/mediaApi";
import { uploadFile, type UploadProgress } from "@/lib/uploads";
import dynamic from "next/dynamic";
const PanoViewer = dynamic(() => import("@/components/viewer/PanoViewer").then((m) => m.PanoViewer), { ssr: false });
import { cn } from "@/utils/cn";

const fmtTime = (s: number | null) => (s === null || !Number.isFinite(s) ? "…" : s > 3600 ? `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m` : s > 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`);

function ProgressBar({ p, label, onPause }: { p: UploadProgress; label: string; onPause: () => void }) {
  const pct = Math.min(100, (p.sent / p.total) * 100);
  return (
    <div className="rounded-xl border border-line bg-ink-50/60 p-3" data-upload-progress={Math.floor(pct)}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[12px]">
        <span className="truncate font-semibold text-ink-800">{label}</span>
        <span className="shrink-0 font-semibold text-accent-700">{pct.toFixed(pct < 10 ? 1 : 0)}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ink-100">
        <div className="h-full rounded-full bg-accent-600 transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-500">
        <span>
          {formatBytes(p.sent)} / {formatBytes(p.total)} · part {p.partsDone}/{p.parts}
          {p.speed > 0 && ` · ${formatBytes(p.speed)}/s · ${fmtTime(p.etaSeconds)} left`}
          {p.resumed && " · resumed"}
        </span>
        <button type="button" onClick={onPause} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 font-semibold text-ink-700 hover:border-ink-300">
          <Pause className="h-3 w-3" /> Pause
        </button>
      </div>
    </div>
  );
}

/**
 * Editor section: the project's 3D model (.glb, any size) and its interior 360° tours.
 * Files go to storage in parts (resumable); only signed, expiring links are ever shown to buyers.
 */
export function ProjectMediaPanel({ slug, units }: { slug: string; units: Unit[] }) {
  const [files, setFiles] = useState<ProjectFile[] | null>(null);
  const [driver, setDriver] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [modelUp, setModelUp] = useState<{ name: string; p: UploadProgress } | null>(null);
  const [panoUp, setPanoUp] = useState<{ name: string; p: UploadProgress; left: number } | null>(null);
  const [planUp, setPlanUp] = useState<{ name: string; p: UploadProgress; left: number } | null>(null);
  const planInput = useRef<HTMLInputElement>(null);
  const [tour, setTour] = useState(TOUR_NAMES[0]);
  const [doorsFor, setDoorsFor] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const modelInput = useRef<HTMLInputElement>(null);
  const panoInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await listProjectFiles(slug);
    if ("error" in r) return setError(r.error);
    setFiles(r.files);
    setDriver(r.driver);
  }, [slug]);
  useEffect(() => {
    void load();
  }, [load]);

  const models = useMemo(() => (files ?? []).filter((f) => f.kind === "MODEL" && f.status === "READY"), [files]);
  const live = models.at(-1);
  const panos = useMemo(() => (files ?? []).filter((f) => f.kind === "PANORAMA" && f.status === "READY"), [files]);
  const plans = useMemo(() => (files ?? []).filter((f) => f.kind === "PLAN" && f.status === "READY").sort((a, b) => Number(a.meta.order ?? 0) - Number(b.meta.order ?? 0)), [files]);
  const tours = useMemo(() => {
    const names = [...new Set(panos.map((p) => String(p.meta.tour ?? "All units")))];
    return names.map((name) => ({ name, rooms: panos.filter((p) => String(p.meta.tour ?? "All units") === name).sort((a, b) => (a.meta.order ?? 0) - (b.meta.order ?? 0)) }));
  }, [panos]);

  // units in the model vs units of the project
  const match = useMemo(() => {
    if (!live) return null;
    const inModel = new Set<string>((live.meta.units ?? []) as string[]);
    const codes = new Map(units.map((u) => [normalizeUnitCode(u.code) ?? u.code, u.code]));
    const found = [...codes.keys()].filter((c) => inModel.has(c));
    const missing = [...codes.entries()].filter(([c]) => !inModel.has(c)).map(([, raw]) => raw);
    const extra = [...inModel].filter((c) => !codes.has(c));
    return { found: found.length, total: codes.size, missing, extra };
  }, [live, units]);

  const pause = () => abortRef.current?.abort();

  const onModel = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    if (!/\.glb$/i.test(file.name)) return setError("Please choose a .glb file (in Blender / 3ds Max / SketchUp: export → glTF Binary).");
    abortRef.current = new AbortController();
    setModelUp({ name: file.name, p: { sent: 0, total: file.size, partsDone: 0, parts: 1, speed: 0, etaSeconds: null, resumed: false } });
    const res = await uploadFile({ slug, file, kind: "MODEL", signal: abortRef.current.signal, onProgress: (p) => setModelUp({ name: file.name, p }) });
    setModelUp(null);
    if (!res.ok) return setError(res.error);
    await load();
  };

  const onPanos = async (e: ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!list.length) return;
    setError(null);
    abortRef.current = new AbortController();
    let order = (tours.find((t) => t.name === tour)?.rooms.length ?? 0);
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      const room = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 60);
      const res = await uploadFile({
        slug, file, kind: "PANORAMA", meta: { room, tour, order: order++ }, signal: abortRef.current.signal,
        onProgress: (p) => setPanoUp({ name: file.name, p, left: list.length - i - 1 }),
      });
      if (!res.ok) {
        setError(`${file.name}: ${res.error}`);
        break;
      }
    }
    setPanoUp(null);
    await load();
  };

  const onPlans = async (e: ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!list.length) return;
    setError(null);
    abortRef.current = new AbortController();
    let order = plans.length;
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      if (!/\.(pdf|jpe?g|png|webp)$/i.test(file.name)) {
        setError(`${file.name}: floor plans must be PDF, JPG, PNG or WebP.`);
        continue;
      }
      // "Unit_A floor-plan.pdf" → title "Unit A Floor Plan", and if a plan letter is in the name, tag it ("A")
      const base = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
      const title = base.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 80);
      const letter = /\b(?:unit|plan|type)\s*([a-z0-9]{1,3})\b/i.exec(base)?.[1]?.toUpperCase();
      const res = await uploadFile({
        slug, file, kind: "PLAN", meta: { title, for: letter ? [letter] : [], order: order++ }, signal: abortRef.current.signal,
        onProgress: (p) => setPlanUp({ name: file.name, p, left: list.length - i - 1 }),
      });
      if (!res.ok) {
        setError(`${file.name}: ${res.error}`);
        break;
      }
    }
    setPlanUp(null);
    await load();
  };
  const savePlan = async (f: ProjectFile, meta: Record<string, unknown>) => {
    const r = await updateProjectFile(f.id, { meta });
    if (!r.ok) setError(r.error);
    await load();
  };

  const remove = async (f: ProjectFile) => {
    if (!window.confirm(`Delete "${f.kind === "PANORAMA" ? f.meta.room : f.kind === "PLAN" ? f.meta.title : f.name}"? This can't be undone.`)) return;
    if (await deleteProjectFile(f.id)) await load();
    else setError("Could not delete the file.");
  };
  const savePano = async (f: ProjectFile, meta: Record<string, unknown>) => {
    const r = await updateProjectFile(f.id, { meta });
    if (!r.ok) setError(r.error);
    await load();
  };
  const move = async (list: ProjectFile[], i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const a = list[i], b = list[j];
    await updateProjectFile(a.id, { meta: { order: j } });
    await updateProjectFile(b.id, { meta: { order: i } });
    await load();
  };

  const busy = !!modelUp || !!panoUp || !!planUp;

  return (
    <section className="mt-8 rounded-panel border border-line bg-surface p-4 shadow-soft sm:p-6" data-media-panel>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-serif text-[26px] font-medium leading-tight text-ink-900">3D model, floor plans &amp; interior</h2>
          <p className="text-[13px] text-ink-500">Any file size — big files upload in parts and continue after a broken connection.</p>
        </div>
        {driver && <span className="rounded-full bg-ink-50 px-2.5 py-1 text-[11px] font-semibold text-ink-500">Storage: {driver === "r2" ? "Cloudflare R2" : "local folder"}</span>}
      </div>

      {error && (
        <p role="alert" className="mb-4 flex items-start justify-between gap-2 rounded-xl border border-sold/30 bg-sold-soft px-3.5 py-2.5 text-[13px] font-medium text-sold">
          {error}
          <button onClick={() => setError(null)} aria-label="Dismiss"><X className="h-4 w-4" /></button>
        </p>
      )}
      {files === null && !error && (
        <p className="flex items-center gap-2 text-[13px] text-ink-500"><Loader className="h-4 w-4 animate-spin" /> Loading files…</p>
      )}

      {files !== null && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* ---------- 3D model ---------- */}
          <div data-model-section>
            <h3 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400"><Box className="h-4 w-4" /> 3D model (.glb)</h3>
            <input ref={modelInput} type="file" accept=".glb,model/gltf-binary" className="hidden" onChange={onModel} data-model-input />
            {modelUp ? (
              <ProgressBar p={modelUp.p} label={modelUp.name} onPause={pause} />
            ) : live ? (
              <div className="rounded-xl border border-line p-3" data-live-model>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-ink-900">{live.name}</p>
                    <p className="text-[12px] text-ink-500">{formatBytes(live.size)} · {live.meta.meshes ?? 0} objects</p>
                  </div>
                  <button onClick={() => void remove(live)} aria-label="Delete model" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-sold-soft hover:text-sold"><Trash2 className="h-4 w-4" /></button>
                </div>
                {match && (
                  <div className="mt-3 rounded-lg bg-ink-50/70 p-2.5 text-[12px]" data-unit-match={`${match.found}/${match.total}`}>
                    <p className={cn("flex items-center gap-1.5 font-semibold", match.found === match.total && match.total > 0 ? "text-available" : "text-reserved")}>
                      <CheckCircle2 className="h-4 w-4" /> {match.found} of {match.total} units found in the model
                    </p>
                    {match.missing.length > 0 && (
                      <p className="mt-1 text-ink-500">Not in the model: {match.missing.slice(0, 12).join(", ")}{match.missing.length > 12 && ` +${match.missing.length - 12} more`}</p>
                    )}
                    {match.extra.length > 0 && <p className="mt-1 text-ink-500">In the model but no such unit: {match.extra.slice(0, 8).join(", ")}{match.extra.length > 8 && " …"}</p>}
                    {match.found === 0 && <p className="mt-1 text-ink-500">Ask the designer to name each unit&apos;s object with its unit number, e.g. <code>A-1-01</code>.</p>}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link to="/3d-model" className="rounded-full bg-accent-600 px-4 py-2 text-[12px] font-semibold text-white hover:bg-accent-700">View in 3D</Link>
                  <button onClick={() => modelInput.current?.click()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-[12px] font-semibold text-ink-700 hover:border-ink-300 disabled:opacity-50"><Upload className="h-3.5 w-3.5" /> Replace</button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => modelInput.current?.click()}
                disabled={busy}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ink-200 p-6 text-center transition-colors hover:border-accent-500 hover:bg-accent-50 disabled:opacity-50"
              >
                <Upload className="h-6 w-6 text-accent-600" />
                <span className="text-[14px] font-semibold text-ink-900">Upload the project&apos;s 3D model</span>
                <span className="text-[12px] text-ink-500">.glb, any size. Name each unit&apos;s object with its unit number (A-1-01) so buyers can click it.</span>
              </button>
            )}
            {models.length > 1 && <p className="mt-2 text-[11px] text-ink-400">{models.length - 1} older model(s) kept — the newest one is shown to buyers.</p>}
          </div>

          {/* ---------- Interior 360° ---------- */}
          <div data-interior-section>
            <h3 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400"><ImageIcon className="h-4 w-4" /> Interior 360° tour</h3>
            <input ref={panoInput} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={onPanos} data-pano-input />
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <label className="text-[12px] font-semibold text-ink-600" htmlFor="tour-name">Tour for</label>
              <select id="tour-name" value={tour} onChange={(e) => setTour(e.target.value)} className="rounded-full border border-line bg-surface px-3 py-1.5 text-[12px] font-semibold text-ink-800" data-tour-select>
                {TOUR_NAMES.map((n) => <option key={n}>{n}</option>)}
              </select>
              <button onClick={() => panoInput.current?.click()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full bg-accent-600 px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-accent-700 disabled:opacity-50">
                <Upload className="h-3.5 w-3.5" /> Add 360° rooms
              </button>
            </div>
            {panoUp && <ProgressBar p={panoUp.p} label={`${panoUp.name}${panoUp.left ? ` (+${panoUp.left} more)` : ""}`} onPause={pause} />}
            {tours.length === 0 && !panoUp && (
              <p className="rounded-xl border border-dashed border-ink-200 p-4 text-[12px] text-ink-500">
                No rooms yet. Upload one 360° image per room (2:1 shape, e.g. 8000 × 4000). The file name becomes the room name — you can change it.
              </p>
            )}
            <div className="space-y-4">
              {tours.map((t) => (
                <div key={t.name} data-tour={t.name}>
                  <p className="mb-1.5 text-[12px] font-semibold text-ink-800">{t.name} <span className="font-normal text-ink-400">· {t.rooms.length} room{t.rooms.length === 1 ? "" : "s"}</span></p>
                  <ul className="space-y-1.5">
                    {t.rooms.map((f, i) => (
                      <li key={f.id} className="flex items-center gap-2 rounded-xl border border-line p-1.5" data-room-row={f.meta.room}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- signed storage link */}
                        {f.url && <img src={f.url} alt="" className="h-10 w-20 shrink-0 rounded-lg object-cover" />}
                        <input
                          defaultValue={String(f.meta.room ?? "")}
                          aria-label="Room name"
                          maxLength={60}
                          onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== f.meta.room && void savePano(f, { room: e.target.value.trim() })}
                          className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[13px] font-semibold text-ink-900 hover:border-line focus:border-accent-500 focus:outline-none"
                        />
                        <button onClick={() => setDoorsFor(f.id)} className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[11px] font-semibold text-ink-700 hover:border-ink-300" title="Place arrows to other rooms">
                          <DoorOpen className="h-3.5 w-3.5" /> {(f.meta.links ?? []).length}
                        </button>
                        <button onClick={() => void move(t.rooms, i, -1)} disabled={i === 0} aria-label="Move up" className="text-ink-400 hover:text-ink-900 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                        <button onClick={() => void move(t.rooms, i, 1)} disabled={i === t.rooms.length - 1} aria-label="Move down" className="text-ink-400 hover:text-ink-900 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                        <button onClick={() => void remove(f)} aria-label="Delete room" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-sold-soft hover:text-sold"><Trash2 className="h-3.5 w-3.5" /></button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {files !== null && (
        <div className="mt-8 border-t border-line pt-6" data-plans-section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400"><LayoutPanelTop className="h-4 w-4" /> Floor plans</h3>
            <input ref={planInput} type="file" accept=".pdf,application/pdf,image/jpeg,image/png,image/webp" multiple className="hidden" onChange={onPlans} data-plan-input />
            <button onClick={() => planInput.current?.click()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full bg-accent-600 px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-accent-700 disabled:opacity-50" data-add-plans>
              <Upload className="h-3.5 w-3.5" /> Add floor plans
            </button>
          </div>
          {planUp && <ProgressBar p={planUp.p} label={`${planUp.name}${planUp.left ? ` (+${planUp.left} more)` : ""}`} onPause={pause} />}
          {plans.length === 0 && !planUp && (
            <p className="rounded-xl border border-dashed border-ink-200 p-4 text-[12px] text-ink-500">
              No floor plans yet. Upload PDF or image plans (one file per plan type is best). Under <b>For units</b> write the plan type (e.g. <code>A</code>) or unit numbers (e.g. <code>MT-01, MT-04</code>) — buyers then see the right plan when they click a unit in 3D.
            </p>
          )}
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {plans.map((f, i) => {
              const pdf = f.contentType === "application/pdf";
              return (
                <li key={f.id} className="flex gap-3 rounded-xl border border-line p-2.5" data-plan-row={String(f.meta.title)}>
                  <a href={f.url} target="_blank" rel="noreferrer" className="flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-white" title="Open">
                    {pdf || !f.url ? (
                      <span className="flex flex-col items-center gap-1 text-ink-400"><FileText className="h-7 w-7" /><span className="text-[10px] font-bold">PDF</span></span>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- signed storage link
                      <img src={f.url} alt="" className="h-full w-full object-contain" />
                    )}
                  </a>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <input
                      defaultValue={String(f.meta.title ?? "")}
                      aria-label="Plan name"
                      maxLength={80}
                      onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== f.meta.title && void savePlan(f, { title: e.target.value.trim() })}
                      className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-[13px] font-semibold text-ink-900 hover:border-line focus:border-accent-500 focus:outline-none"
                    />
                    <label className="flex items-center gap-1.5 px-1.5 text-[11px] text-ink-500">
                      For units
                      <input
                        defaultValue={((f.meta.for ?? []) as string[]).join(", ")}
                        placeholder="all · or A · or MT-01, MT-04"
                        aria-label="Plan is for these units"
                        onBlur={(e) => e.target.value !== ((f.meta.for ?? []) as string[]).join(", ") && void savePlan(f, { for: e.target.value })}
                        className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 text-[12px] text-ink-800 focus:border-accent-500 focus:outline-none"
                        data-plan-for
                      />
                    </label>
                    <div className="flex items-center gap-1 px-1 text-ink-400">
                      <span className="mr-auto text-[11px]">{formatBytes(f.size)}</span>
                      {f.url && <a href={f.url} target="_blank" rel="noreferrer" aria-label="Open plan" className="hover:text-ink-900"><ExternalLink className="h-4 w-4" /></a>}
                      <button onClick={() => void move(plans, i, -1)} disabled={i === 0} aria-label="Move up" className="hover:text-ink-900 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                      <button onClick={() => void move(plans, i, 1)} disabled={i === plans.length - 1} aria-label="Move down" className="hover:text-ink-900 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                      <button onClick={() => void remove(f)} aria-label="Delete plan" className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-sold-soft hover:text-sold"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {doorsFor && <DoorsEditor fileId={doorsFor} panos={panos} onClose={() => setDoorsFor(null)} onSave={async (f, links, startYaw) => { await savePano(f, { links, startYaw }); }} />}
    </section>
  );
}

/** Pop-up: look around a room, click where a door is, choose which room it leads to. */
function DoorsEditor({ fileId, panos, onClose, onSave }: { fileId: string; panos: ProjectFile[]; onClose: () => void; onSave: (f: ProjectFile, links: TourRoom["links"], startYaw: number) => Promise<void> }) {
  const file = panos.find((p) => p.id === fileId)!;
  const tourName = String(file.meta.tour ?? "All units");
  const sameTour = panos.filter((p) => String(p.meta.tour ?? "All units") === tourName);
  const [links, setLinks] = useState<TourRoom["links"]>((file.meta.links ?? []) as TourRoom["links"]);
  const [pending, setPending] = useState<{ yaw: number; pitch: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const others = sameTour.filter((p) => p.id !== fileId);
  const rooms: TourRoom[] = [{ id: file.id, name: String(file.meta.room), tour: tourName, order: 0, startYaw: Number(file.meta.startYaw ?? 0), url: file.url ?? "", links }];
  const nameOf = (id: string) => String(panos.find((p) => p.id === id)?.meta.room ?? "?");

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-label="Doors" data-doors-editor>
      <div className="flex max-h-[95dvh] w-full max-w-4xl flex-col overflow-hidden rounded-panel bg-surface shadow-lift">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="text-[14px] font-semibold text-ink-900">Doors in “{String(file.meta.room)}”</p>
          <button onClick={onClose} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-ink-50"><X className="h-4 w-4" /></button>
        </div>
        <PanoViewer rooms={rooms} editable onPick={(_id, yaw, pitch) => (others.length ? setPending({ yaw, pitch }) : undefined)} className="aspect-[16/9] w-full" />
        <div className="space-y-2 p-4">
          {others.length === 0 && <p className="text-[12px] text-ink-500">Add another room to this tour first — arrows lead from one room to another.</p>}
          {pending && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-accent-50 p-2.5 text-[12px]" data-door-pending>
              <span className="font-semibold text-ink-800">This door leads to:</span>
              {others.map((o) => (
                <button key={o.id} onClick={() => { setLinks((l) => [...l, { to: o.id, ...pending }]); setPending(null); }} className="rounded-full bg-accent-600 px-3 py-1 font-semibold text-white hover:bg-accent-700">
                  {String(o.meta.room)}
                </button>
              ))}
              <button onClick={() => setPending(null)} className="ml-auto text-ink-500 hover:text-ink-900">Cancel</button>
            </div>
          )}
          <ul className="flex flex-wrap gap-2">
            {links.map((l, i) => (
              <li key={i} className="inline-flex items-center gap-1.5 rounded-full border border-line py-1 pl-3 pr-1 text-[12px] font-semibold text-ink-800">
                → {nameOf(l.to)}
                <button onClick={() => setLinks((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove arrow" className="flex h-6 w-6 items-center justify-center rounded-full text-ink-400 hover:bg-sold-soft hover:text-sold"><X className="h-3.5 w-3.5" /></button>
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="rounded-full border border-line px-4 py-2 text-[13px] font-semibold text-ink-700">Cancel</button>
            <button
              onClick={async () => { setSaving(true); await onSave(file, links, Number(file.meta.startYaw ?? 0)); setSaving(false); onClose(); }}
              disabled={saving}
              className="rounded-full bg-accent-600 px-5 py-2 text-[13px] font-semibold text-white hover:bg-accent-700 disabled:opacity-60"
              data-doors-save
            >
              {saving ? "Saving…" : "Save doors"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
