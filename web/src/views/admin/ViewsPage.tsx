"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Camera, Moon, Pause, Play, Plus, RefreshCcw, Replace, Star, Sun, Trash2, Upload } from "lucide-react";
import { Link } from "@/lib/router";
import { AdminPage } from "@/components/admin/AdminShell";
import { UploadQueuePanel } from "@/components/admin/UploadQueuePanel";
import { Badge, Button, Card, EmptyState, Field, Input, Notice, PageHeader, ProjectPicker, RoleGate, Spinner } from "@/components/admin/ui";
import { api, send, useAdminProjects, type CameraView, type ViewSlot } from "@/lib/adminApi";
import { imageSize, naturalByName, useUploadQueue } from "@/lib/uploadQueue";
import { uploadFile } from "@/lib/uploads";
import { cn } from "@/utils/cn";

/**
 * Views manager (roadmap week 25): camera views, each with day and night frames (one still or a turntable of hundreds),
 * frame order, default view, safe replacement of a render (same size → masks keep fitting) and cache clearing.
 */
export default function ViewsPage() {
  const { projects, selected, project, choose } = useAdminProjects();
  const [views, setViews] = useState<CameraView[] | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [slot, setSlot] = useState<ViewSlot>("day");
  const [msg, setMsg] = useState<{ tone: "ok" | "error" | "warn"; text: string } | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const q = useUploadQueue();
  const input = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replaceAt = useRef<number>(-1);

  const load = useCallback(async (keep?: string) => {
    if (!selected) return;
    const r = await api<{ views: CameraView[] }>(`/api/admin/projects/${selected}/views`);
    if (!r.ok) return setMsg({ tone: "error", text: r.message });
    setViews(r.data.views);
    setActive((a) => keep ?? (r.data.views.some((v) => v.id === a) ? a : r.data.views[0]?.id ?? null));
  }, [selected]);
  useEffect(() => {
    setViews(null);
    setMsg(null);
    void load();
  }, [load]);

  const view = views?.find((v) => v.id === active) ?? null;
  const frames = view?.frames[slot] ?? [];
  const files = view?.frameFiles[slot] ?? [];

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setBusy("create");
    const r = await send<{ view: CameraView }>(`/api/admin/projects/${selected}/views`, "POST", { label: newLabel });
    setBusy(null);
    if (!r.ok) return setMsg({ tone: "error", text: r.message });
    setNewLabel("");
    setMsg({ tone: "ok", text: `Added view “${r.data.view.label}”. Now upload its frames.` });
    void load(r.data.view.id);
  };
  const saveFrames = async (next: { day: string[]; night: string[] }, note?: string) => {
    if (!view || !selected) return false;
    const r = await send<{ view: CameraView }>(`/api/admin/projects/${selected}/views/${view.id}`, "PATCH", { frames: next });
    if (!r.ok) {
      setMsg({ tone: "error", text: r.message });
      return false;
    }
    if (note) setMsg({ tone: "ok", text: note });
    await load(view.id);
    return true;
  };
  const move = (i: number, d: -1 | 1) => {
    if (!view) return;
    const list = [...frames];
    [list[i], list[i + d]] = [list[i + d], list[i]];
    void saveFrames({ ...view.frames, [slot]: list });
  };
  const removeFrame = (i: number) => {
    if (!view) return;
    const list = frames.filter((_, j) => j !== i);
    const other = slot === "day" ? "night" : "day";
    // keep day and night the same length: removing a day frame also removes the matching night frame
    const otherList = view.frames[other].length === frames.length ? view.frames[other].filter((_, j) => j !== i) : view.frames[other];
    void saveFrames({ [slot]: list, [other]: otherList } as { day: string[]; night: string[] }, `Removed frame ${i + 1}.`);
  };

  const uploadMany = async (list: FileList | null) => {
    if (!list?.length || !project || !view) return;
    const picked = Array.from(list).filter((f) => /\.(jpe?g|png|webp)$/i.test(f.name)).sort(naturalByName);
    if (!picked.length) return setMsg({ tone: "error", text: "Choose JPG, PNG or WebP renders." });
    setMsg(null);
    const done = await q.start({ slug: project.slug, kind: "FRAME", files: picked, meta: async (f) => imageSize(f) });
    const ids = done.filter((d) => d.status === "done" && d.result).map((d) => d.result!.id);
    if (!ids.length) return setMsg({ tone: "error", text: "Nothing was uploaded — see the list for the reason." });
    const fresh = await api<{ views: CameraView[] }>(`/api/admin/projects/${selected}/views`);
    const cur = fresh.ok ? fresh.data.views.find((v) => v.id === view.id) ?? view : view;
    const ok = await saveFrames({ ...cur.frames, [slot]: [...cur.frames[slot], ...ids] }, `${ids.length} ${slot} frame${ids.length === 1 ? "" : "s"} added${done.length - ids.length ? ` — ${done.length - ids.length} failed (retry them)` : ""}.`);
    if (!ok) setMsg((m) => ({ tone: "warn", text: `${m?.text ?? ""} The files are uploaded; fix the problem and add them again.` }));
  };

  const replaceFrame = async (file: File | undefined) => {
    const i = replaceAt.current;
    if (!file || !project || !view || i < 0) return;
    setBusy(`replace-${i}`);
    setMsg(null);
    try {
      const size = await imageSize(file);
      const old = files[i];
      if (old && (old.width !== size.width || old.height !== size.height)) {
        setBusy(null);
        return setMsg({ tone: "error", text: `This render is ${size.width}×${size.height} but frame ${i + 1} is ${old.width}×${old.height}. Export it at the same size so the clickable areas still line up.` });
      }
      const up = await uploadFile({ slug: project.slug, file, kind: "FRAME", meta: size });
      if (!up.ok) throw new Error(up.error);
      const r = await send<{ view: CameraView }>(`/api/admin/projects/${selected}/views/${view.id}/replace`, "POST", { slot, index: i, fileId: up.file.id });
      if (!r.ok) throw new Error(r.message);
      setMsg({ tone: "ok", text: `Frame ${i + 1} replaced — masks kept, website cache refreshed.` });
      await load(view.id);
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message });
    }
    setBusy(null);
  };

  const clearCache = async () => {
    if (!selected) return;
    setBusy("cache");
    const r = await send(`/api/admin/projects/${selected}/cache/clear`, "POST");
    setBusy(null);
    setMsg(r.ok ? { tone: "ok", text: "Website cache cleared — buyers get the newest renders on their next visit." } : { tone: "error", text: r.message });
    if (r.ok) void load(active ?? undefined);
  };

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage wide>
        <PageHeader
          eyebrow="Media"
          title="Camera views"
          description="Each view is one camera angle: a still image or a turntable of many frames, with an optional night version. The default view opens first on the website."
          actions={
            <>
              {projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />}
              <Button onClick={() => void clearCache()} busy={busy === "cache"} icon={<RefreshCcw className="h-4 w-4" />} data-clear-cache>Clear website cache</Button>
            </>
          }
        />
        {msg && <Notice tone={msg.tone} className="mb-4">{msg.text}</Notice>}
        {!views ? (
          <Spinner />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className="space-y-4">
              <Card title={`Views (${views.length})`} bodyClassName="p-2">
                {views.length === 0 ? (
                  <EmptyState icon={<Camera className="h-5 w-5" />} title="No views yet">Add the first camera view below.</EmptyState>
                ) : (
                  <ol className="space-y-1" data-views>
                    {views.map((v, i) => (
                      <li key={v.id} className={cn("flex items-center gap-2 rounded-xl border px-2 py-2", active === v.id ? "border-accent-500 bg-accent-50" : "border-transparent hover:bg-canvas/50")} data-view={v.key}>
                        <button onClick={() => setActive(v.id)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                          <span className="relative h-10 w-14 shrink-0 overflow-hidden rounded-md bg-canvas">
                            {v.frameFiles.day[0]?.url && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={v.frameFiles.day[0].url} alt="" className="h-full w-full object-cover" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-ink-900">{v.label}{v.isDefault && <Star className="h-3.5 w-3.5 shrink-0 fill-reserved text-reserved" aria-label="Default view" />}</span>
                            <span className="block text-[11px] text-ink-500">{v.frames.day.length} day · {v.frames.night.length} night</span>
                          </span>
                        </button>
                        <div className="flex flex-col">
                          <button aria-label={`Move ${v.label} up`} disabled={i === 0} onClick={() => void send(`/api/admin/projects/${selected}/views/order`, "PUT", { ids: moveId(views, i, -1) }).then(() => load(v.id))} className="grid h-6 w-6 place-items-center rounded text-ink-500 hover:bg-ink-50 disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
                          <button aria-label={`Move ${v.label} down`} disabled={i === views.length - 1} onClick={() => void send(`/api/admin/projects/${selected}/views/order`, "PUT", { ids: moveId(views, i, 1) }).then(() => load(v.id))} className="grid h-6 w-6 place-items-center rounded text-ink-500 hover:bg-ink-50 disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
              <Card title="New view">
                <form onSubmit={create} className="space-y-3" data-new-view>
                  <Field label="Name" htmlFor="v-label" hint="e.g. Aerial south, Street entrance, Pool deck"><Input id="v-label" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} maxLength={60} required /></Field>
                  <Button type="submit" variant="primary" busy={busy === "create"} className="w-full" icon={<Plus className="h-4 w-4" />}>Add view</Button>
                </form>
              </Card>
            </div>

            {view ? (
              <div className="min-w-0 space-y-4">
                <Card
                  title={<span className="flex items-center gap-2">{view.label}{view.isDefault && <Badge tone="reserved">Default</Badge>}</span>}
                  actions={
                    <div className="flex flex-wrap gap-2">
                      {!view.isDefault && <Button size="sm" icon={<Star className="h-3.5 w-3.5" />} onClick={() => void send(`/api/admin/projects/${selected}/views/${view.id}`, "PATCH", { isDefault: true }).then(() => load(view.id))} data-set-default>Make default</Button>}
                      <Link to="/admin/masks" className="inline-flex h-8 items-center rounded-full border border-line px-3 text-[12px] font-semibold text-ink-800 hover:border-ink-300">Masks →</Link>
                      <Button size="sm" variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => window.confirm(`Delete the view “${view.label}”? Its masks are deleted too.`) && void send(`/api/admin/projects/${selected}/views/${view.id}?deleteFrames=1`, "DELETE").then(() => load())}>Delete</Button>
                    </div>
                  }
                >
                  <FramePlayer files={files} />
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex rounded-full bg-canvas/60 p-1 ring-1 ring-line" role="tablist" aria-label="Day or night">
                      {(["day", "night"] as const).map((s) => (
                        <button key={s} role="tab" aria-selected={slot === s} onClick={() => setSlot(s)} className={cn("inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold capitalize", slot === s ? "bg-accent-600 text-white" : "text-ink-600 hover:text-ink-900")} data-slot={s}>
                          {s === "day" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />} {s} <span className="tabular-nums opacity-80">{view.frames[s].length}</span>
                        </button>
                      ))}
                    </div>
                    <Button variant="primary" icon={<Upload className="h-4 w-4" />} onClick={() => input.current?.click()} disabled={q.running} data-upload-frames>Upload {slot} frames</Button>
                    <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => (void uploadMany(e.target.files), (e.target.value = ""))} data-frames-input aria-label="Frames" />
                    <input ref={replaceInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => (void replaceFrame(e.target.files?.[0]), (e.target.value = ""))} data-replace-input aria-label="Replacement render" />
                  </div>
                  {slot === "night" && view.frames.day.length > 0 && view.frames.night.length === 0 && <p className="mt-3 text-[12px] text-ink-500">Night is optional. If you add it, upload the same number of frames as day ({view.frames.day.length}), in the same order.</p>}
                </Card>

                <UploadQueuePanel items={q.items} progress={q.progress} running={q.running} onStop={q.stop} onClose={q.clear} />

                <Card title={`${slot === "day" ? "Day" : "Night"} frames (${frames.length})`} bodyClassName="p-3">
                  {frames.length === 0 ? (
                    <EmptyState icon={<Upload className="h-5 w-5" />} title={`No ${slot} frames yet`}>Upload one render for a still view, or all frames of a turntable (they are sorted by file name: frame_001, frame_002 …). All frames must have the same size.</EmptyState>
                  ) : (
                    <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" data-frames>
                      {files.map((f, i) => (
                        <li key={`${frames[i]}-${i}`} className="overflow-hidden rounded-xl border border-line bg-canvas/40" data-frame={i + 1}>
                          <div className="relative aspect-video bg-canvas">
                            {f?.url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={f.url} alt={`Frame ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
                            ) : (
                              <span className="grid h-full place-items-center text-[11px] text-ink-500">missing</span>
                            )}
                            <span className="absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 text-[10px] font-semibold text-white tabular-nums">{i + 1}</span>
                            {(view.maskCounts[String(i)] ?? 0) > 0 && <span className="absolute right-1.5 top-1.5 rounded bg-available/90 px-1.5 text-[10px] font-semibold text-canvas">{view.maskCounts[String(i)]} masks</span>}
                          </div>
                          <div className="flex items-center justify-between px-1.5 py-1">
                            <span className="truncate text-[10px] text-ink-500" title={f?.name}>{f ? `${f.width}×${f.height}` : ""}</span>
                            <span className="flex">
                              <IconBtn label={`Move frame ${i + 1} left`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowLeft className="h-3 w-3" /></IconBtn>
                              <IconBtn label={`Move frame ${i + 1} right`} disabled={i === frames.length - 1} onClick={() => move(i, 1)}><ArrowRight className="h-3 w-3" /></IconBtn>
                              <IconBtn label={`Replace frame ${i + 1}`} busy={busy === `replace-${i}`} onClick={() => ((replaceAt.current = i), replaceInput.current?.click())}><Replace className="h-3 w-3" /></IconBtn>
                              <IconBtn label={`Remove frame ${i + 1}`} danger onClick={() => window.confirm(`Remove frame ${i + 1} from this view?`) && removeFrame(i)}><Trash2 className="h-3 w-3" /></IconBtn>
                            </span>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </Card>
              </div>
            ) : (
              <Card><EmptyState icon={<Camera className="h-5 w-5" />} title="Add or pick a view" /></Card>
            )}
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}

const moveId = (views: CameraView[], i: number, d: -1 | 1) => {
  const ids = views.map((v) => v.id);
  [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
  return ids;
};

/** Plays the frames (turntable preview) or shows the still. */
function FramePlayer({ files }: { files: ({ url: string | null } | null)[] }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const n = files.length;
  useEffect(() => setI((x) => Math.min(x, Math.max(0, n - 1))), [n]);
  useEffect(() => {
    if (!playing || n < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 120);
    return () => clearInterval(t);
  }, [playing, n]);
  const url = files[i]?.url;
  return (
    <div>
      <div className="relative aspect-video overflow-hidden rounded-xl bg-canvas ring-1 ring-line" data-player>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={`Frame ${i + 1}`} className="h-full w-full object-contain" />
        ) : (
          <div className="grid h-full place-items-center text-[13px] text-ink-500">No frames yet</div>
        )}
      </div>
      {n > 1 && (
        <div className="mt-2 flex items-center gap-3">
          <button onClick={() => setPlaying(!playing)} className="grid h-8 w-8 place-items-center rounded-full bg-accent-600 text-white" aria-label={playing ? "Pause" : "Play turntable"}>{playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}</button>
          <input type="range" min={0} max={n - 1} value={i} onChange={(e) => (setPlaying(false), setI(Number(e.target.value)))} className="flex-1 accent-[var(--color-accent-500)]" aria-label="Frame" />
          <span className="w-16 text-right text-[12px] tabular-nums text-ink-500">{i + 1} / {n}</span>
        </div>
      )}
    </div>
  );
}

function IconBtn({ children, label, onClick, disabled, danger, busy }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; danger?: boolean; busy?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled || busy} aria-label={label} title={label} className={cn("grid h-6 w-6 place-items-center rounded transition-colors disabled:opacity-30", danger ? "text-sold hover:bg-sold-soft" : "text-ink-500 hover:bg-ink-50 hover:text-ink-900", busy && "animate-pulse")}>
      {children}
    </button>
  );
}
