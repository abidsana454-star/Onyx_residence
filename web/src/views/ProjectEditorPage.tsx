"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type PointerEvent as RPointerEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "@/lib/router";
import { ArrowLeft, CloudUpload, Globe, ImagePlus, Loader, Lock, Trash2, Upload } from "lucide-react";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { fileToDataUrl, newId, nextLabel, type Hotspot, type Project } from "@/data/projects";
import { cn } from "@/utils/cn";
import { project as brandProject } from "@/config/brand";
import { ProjectMediaPanel } from "@/components/projects/ProjectMediaPanel";
import { getToken } from "@/lib/auth";

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

export default function ProjectEditorPage() {
  const { id } = useParams();
  const { projects, projectsReady } = useAppStore();
  const existing = id ? projects.find((p) => p.id === id) : undefined;
  if (id && !existing && !projectsReady)
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[13px] text-ink-500">
        <Loader className="h-4 w-4 animate-spin" /> Loading project…
      </div>
    );
  if (id && !existing) return <Navigate to="/projects" replace />;
  return <Editor key={existing?.id ?? "new"} existing={existing} />;
}

function Editor({ existing }: { existing?: Project }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { saveProject, setActiveProject, allUnits } = useAppStore();
  // 3D model + interior live on the server → only for projects saved there (and the built-in demo project)
  const mediaSlug = existing?.builtin ? brandProject.slug : existing?.remote ? existing.slug : undefined;
  const projectUnits = existing ? allUnits.filter((u) => u.projectId === existing.id) : [];
  const locked = !!existing?.builtin; // built-in: pins can be moved, not added/removed/renamed

  const [name, setName] = useState(existing?.name ?? "");
  const [city, setCity] = useState(existing?.city ?? "");
  const [tagline, setTagline] = useState(existing?.tagline ?? "");
  const [saving, setSaving] = useState(false);
  const [image, setImage] = useState(existing?.image ?? "");
  const [floors, setFloors] = useState(existing?.floors ?? 6);
  const [pins, setPins] = useState<Hotspot[]>(existing?.hotspots ?? []);
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">(existing?.visibility ?? "PUBLIC");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; moved: boolean } | null>(null);

  const loadFile = async (file?: File | null) => {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) return setError(t("prj.errRead"));
    try {
      setBusy(true);
      setImage(await fileToDataUrl(file));
    } catch {
      setError(t("prj.errRead"));
    } finally {
      setBusy(false);
    }
  };
  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    void loadFile(e.target.files?.[0]);
    e.target.value = "";
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    void loadFile(e.dataTransfer.files?.[0]);
  };

  const pointToPct = (clientX: number, clientY: number) => {
    const r = areaRef.current!.getBoundingClientRect();
    return { x: clamp(((clientX - r.left) / r.width) * 100, 1, 99), y: clamp(((clientY - r.top) / r.height) * 100, 4, 99) };
  };

  const addPin = (e: React.MouseEvent) => {
    if (locked || !areaRef.current) return;
    const { x, y } = pointToPct(e.clientX, e.clientY);
    const label = nextLabel(pins.map((p) => p.building));
    setPins((ps) => [...ps, { id: newId("h"), label, building: label, x: +x.toFixed(2), y: +y.toFixed(2) }]);
  };

  const onPinDown = (e: RPointerEvent, pinId: string) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: pinId, moved: false };
  };
  const onPinMove = (e: RPointerEvent) => {
    if (!drag.current || !areaRef.current) return;
    drag.current.moved = true;
    const { x, y } = pointToPct(e.clientX, e.clientY);
    setPins((ps) => ps.map((p) => (p.id === drag.current!.id ? { ...p, x: +x.toFixed(2), y: +y.toFixed(2) } : p)));
  };
  const onPinUp = () => {
    drag.current = null;
  };

  const setCode = (pinId: string, raw: string) => {
    const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
    setPins((ps) => ps.map((p) => (p.id === pinId ? { ...p, building: code, label: code } : p)));
  };

  const submit = async () => {
    if (saving) return;
    setError(null);
    const codes = pins.map((p) => p.building);
    if (!name.trim()) return setError(t("prj.errName"));
    if (!image) return setError(t("prj.errImage"));
    if (pins.length === 0) return setError(t("prj.errPins"));
    if (codes.some((c) => !c) || new Set(codes).size !== codes.length) return setError(t("prj.errCodes"));

    const project: Project = {
      ...existing,
      id: existing?.id ?? newId("p"),
      name: name.trim(),
      city: city.trim() || null,
      tagline: tagline.trim() || null,
      image,
      hotspots: pins,
      floors: clamp(Math.round(floors) || 1, 1, 40),
      visibility,
      updatedAt: Date.now(),
      builtin: existing?.builtin,
    };
    setSaving(true);
    const res = await saveProject(project);
    setSaving(false);
    if (!res.ok) return setError(res.error === "storage" ? t("prj.errStorage") : res.error);
    if (!existing) {
      setActiveProject(res.id);
      navigate("/masterplan");
    } else {
      navigate("/projects");
    }
  };

  const inputCls = "w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[14px] text-ink-900 outline-none transition-colors placeholder:text-ink-300 focus:border-accent-500 focus:ring-2 focus:ring-accent-200 disabled:bg-ink-50 disabled:text-ink-400";

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Link to="/projects" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-500 hover:text-ink-900">
        <ArrowLeft className="h-4 w-4" />
        {t("prj.back")}
      </Link>
      <h1 className="mb-6 font-serif text-[32px] font-medium leading-tight text-ink-900 lg:text-[38px]">{existing ? t("prj.editTitle") : t("prj.new")}</h1>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ---------- Image + pins ---------- */}
        <section className="min-w-0">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">{t("prj.image")}</h2>
            {image && (
              <button onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink-700 hover:border-ink-300">
                <Upload className="h-3.5 w-3.5" />
                {t("prj.replaceImage")}
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />

          {image ? (
            <div className="bg-blueprint overflow-hidden rounded-panel border border-line shadow-soft">
              <div ref={areaRef} className="relative mx-auto w-full cursor-crosshair select-none" onClick={addPin}>
                <img src={image} alt="" draggable={false} className="block h-auto w-full" />
                {pins.map((p) => (
                  <div key={p.id} className="absolute" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
                    <span className="absolute left-0 top-0 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-600 ring-2 ring-white" />
                    <span className="absolute left-0 -translate-x-1/2 border-l border-dashed border-accent-600" style={{ top: -30, height: 30 }} />
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={p.building}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => onPinDown(e, p.id)}
                      onPointerMove={onPinMove}
                      onPointerUp={onPinUp}
                      onPointerCancel={onPinUp}
                      className="absolute left-0 flex h-[30px] w-[30px] -translate-x-1/2 -translate-y-full cursor-grab touch-none items-center justify-center rounded-full border-2 border-white bg-accent-600 text-[13px] font-bold text-white shadow-lift active:cursor-grabbing"
                      style={{ top: -30 }}
                    >
                      {p.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={cn(
                "flex aspect-[16/9] w-full flex-col items-center justify-center gap-3 rounded-panel border-2 border-dashed bg-surface/60 p-6 text-center transition-colors",
                dragOver ? "border-accent-500 bg-accent-50" : "border-ink-200 hover:border-accent-500 hover:bg-accent-50"
              )}
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-100 text-accent-700">
                <ImagePlus className="h-7 w-7" strokeWidth={1.5} />
              </span>
              <span className="text-[15px] font-semibold text-ink-900">{busy ? "…" : t("prj.upload")}</span>
              <span className="max-w-sm text-[13px] text-ink-500">{t("prj.uploadHint")}</span>
            </button>
          )}
          {image && <p className="mt-2 text-[12px] text-ink-500">{locked ? t("prj.lockedHint") : t("prj.pinsHint")}</p>}
        </section>

        {/* ---------- Form ---------- */}
        <aside className="flex min-w-0 flex-col gap-5">
          <div className="rounded-panel border border-line bg-surface p-4 shadow-soft">
            <label className="mb-1.5 block text-[12px] font-semibold text-ink-600" htmlFor="prj-name">{t("prj.name")}</label>
            <input id="prj-name" className={inputCls} value={name} placeholder={t("prj.namePh")} maxLength={60} onChange={(e) => setName(e.target.value)} />

            {!locked && (
              <>
                <label className="mb-1.5 mt-4 block text-[12px] font-semibold text-ink-600" htmlFor="prj-city">{t("prj.city")}</label>
                <input id="prj-city" className={inputCls} value={city} placeholder={t("prj.cityPh")} maxLength={60} onChange={(e) => setCity(e.target.value)} />

                <label className="mb-1.5 mt-4 block text-[12px] font-semibold text-ink-600" htmlFor="prj-tagline">{t("prj.tagline")}</label>
                <textarea
                  id="prj-tagline"
                  rows={2}
                  className={cn(inputCls, "resize-none")}
                  value={tagline}
                  placeholder={t("prj.taglinePh")}
                  maxLength={200}
                  onChange={(e) => setTagline(e.target.value)}
                />
              </>
            )}

            <label className="mb-1.5 mt-4 block text-[12px] font-semibold text-ink-600" htmlFor="prj-floors">{t("prj.floors")}</label>
            <input
              id="prj-floors"
              type="number"
              min={1}
              max={40}
              className={inputCls}
              value={floors}
              disabled={locked}
              onChange={(e) => setFloors(Number(e.target.value))}
            />
            <p className="mt-1.5 text-[11px] text-ink-400">{t("prj.floorsHint")}</p>
          </div>

          {!locked && (
            <fieldset className="rounded-panel border border-line bg-surface p-4 shadow-soft" data-visibility>
              <legend className="sr-only">{t("prj.visibility")}</legend>
              <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">{t("prj.visibility")}</h2>
              <div className="grid grid-cols-2 gap-2">
                {(["PUBLIC", "PRIVATE"] as const).map((v) => {
                  const on = visibility === v;
                  const Icon = v === "PUBLIC" ? Globe : Lock;
                  return (
                    <label
                      key={v}
                      className={cn(
                        "flex cursor-pointer flex-col gap-1 rounded-xl border p-3 transition-colors",
                        on ? "border-accent-500 bg-accent-50 ring-1 ring-accent-500" : "border-line hover:border-ink-300"
                      )}
                    >
                      <input type="radio" name="visibility" value={v} checked={on} onChange={() => setVisibility(v)} className="sr-only" />
                      <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
                        <Icon className="h-4 w-4" /> {t(v === "PUBLIC" ? "prj.visPublic" : "prj.visPrivate")}
                      </span>
                      <span className="text-[11px] leading-snug text-ink-500">{t(v === "PUBLIC" ? "prj.visPublicHint" : "prj.visPrivateHint")}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          <div className="rounded-panel border border-line bg-surface p-4 shadow-soft">
            <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">{t("prj.pinsTitle")}</h2>
            <p className="mb-3 text-[11px] text-ink-400">{t("prj.mansionHint")}</p>
            {pins.length === 0 ? (
              <p className="text-[13px] text-ink-500">{t("prj.noPins")}</p>
            ) : (
              <ul className="space-y-2">
                {pins.map((p) => (
                  <li key={p.id} className="flex items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-600 text-[12px] font-bold text-white">{p.label || "?"}</span>
                    <input
                      aria-label={t("prj.pinBuilding")}
                      className={cn(inputCls, "py-1.5 uppercase")}
                      value={p.building}
                      disabled={locked || !!existing?.hotspots.some((h) => h.id === p.id)}
                      onChange={(e) => setCode(p.id, e.target.value)}
                      placeholder={t("prj.pinBuilding")}
                    />
                    {!locked && (
                      <button
                        onClick={() => setPins((ps) => ps.filter((x) => x.id !== p.id))}
                        aria-label={t("prj.removePin")}
                        title={t("prj.removePin")}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-sold-soft hover:text-sold"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-sold/30 bg-sold-soft px-3.5 py-2.5 text-[13px] font-medium text-sold">
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <button
              onClick={submit}
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-accent-600 px-5 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-accent-700 disabled:opacity-60"
            >
              {saving ? <Loader className="h-4 w-4 animate-spin" /> : !locked && <CloudUpload className="h-4 w-4" />}
              {saving ? t("prj.saving") : t("prj.save")}
            </button>
            <Link to="/projects" className="flex items-center justify-center rounded-full border border-line px-5 py-3 text-[14px] font-semibold text-ink-700 hover:border-ink-300">
              {t("prj.cancel")}
            </Link>
          </div>
        </aside>
      </div>

      {mediaSlug && getToken() ? (
        <ProjectMediaPanel slug={mediaSlug} units={projectUnits} />
      ) : existing && !existing.remote && !existing.builtin ? (
        <p className="mt-8 rounded-panel border border-dashed border-line p-4 text-[13px] text-ink-500">Sign in and save this project to the server to add its 3D model and interior tour.</p>
      ) : null}
    </div>
  );
}
