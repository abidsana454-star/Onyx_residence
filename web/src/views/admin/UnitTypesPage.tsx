"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Pencil, Plus, Shapes, Trash2, X } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, EmptyState, Field, Input, Notice, PageHeader, ProjectPicker, RoleGate, Select, Spinner, inputCls } from "@/components/admin/ui";
import { api, imageToDataUrl, send, useAdminProjects, type Plan, type PlanKind, type UnitType } from "@/lib/adminApi";
import { cn } from "@/utils/cn";

type Form = { id?: string; code: string; name: string; rooms: string; bathrooms: string; area: string; description: string; imageUrl: string; plans: Plan[] };
const EMPTY: Form = { code: "", name: "", rooms: "2", bathrooms: "", area: "", description: "", imageUrl: "", plans: [] };
const KIND_LABEL: Record<PlanKind, string> = { FLOOR_PLAN: "Floor plan", FURNISHED_PLAN: "Furnished plan", SITE_PLAN: "Site / key plan" };

/** Unit types (roadmap week 24): each type owns its plans and images; units point to a type. */
export default function UnitTypesPage() {
  const { projects, selected, choose } = useAdminProjects();
  const [types, setTypes] = useState<UnitType[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!selected) return;
    setTypes(null);
    const r = await api<{ types: UnitType[] }>(`/api/admin/projects/${selected}/unit-types`);
    if (!r.ok) return setError(r.message);
    setTypes(r.data.types);
    setError(null);
  }, [selected]);
  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (t: UnitType) => {
    const warn = t.unitCount ? `\n\n${t.unitCount} unit${t.unitCount === 1 ? "" : "s"} use this type — they stay, but without a type.` : "";
    if (!window.confirm(`Delete unit type ${t.code} — ${t.name}?${warn}`)) return;
    const r = await send(`/api/admin/projects/${selected}/unit-types/${t.id}`, "DELETE");
    if (!r.ok) return setError(r.message);
    setNotice(`Deleted type ${t.code}.`);
    void load();
  };

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader
          eyebrow="Inventory"
          title="Unit types"
          description="Types like “T2 — Two-bed apartment” hold the plans and pictures. Every unit of that type shows them on the website."
          actions={
            <>
              {projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />}
              <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => setForm({ ...EMPTY })} data-add-type>Add unit type</Button>
            </>
          }
        />
        {error && <Notice tone="error" className="mb-4">{error}</Notice>}
        {notice && <Notice tone="ok" className="mb-4">{notice}</Notice>}
        {!types ? (
          <Spinner />
        ) : types.length === 0 ? (
          <EmptyState icon={<Shapes className="h-5 w-5" />} title="No unit types yet">Add the first type, e.g. code “T2”, name “Two-bed apartment”, with its floor plan.</EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-types>
            {types.map((t) => (
              <article key={t.id} className="flex flex-col overflow-hidden rounded-panel border border-line bg-surface shadow-soft" data-type={t.code}>
                <div className="relative aspect-[16/9] bg-canvas">
                  <div className="flex h-full flex-col items-center justify-center gap-1.5 text-ink-400"><Shapes className="h-9 w-9" strokeWidth={1.2} /><span className="text-[11px]">No image yet</span></div>
                  {(t.imageUrl || t.plans[0]) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={t.imageUrl ?? t.plans[0].url} alt="" className="absolute inset-0 h-full w-full bg-canvas object-contain p-2" onError={(e) => (e.currentTarget.style.display = "none")} />
                  )}
                  <span className="absolute left-3 top-3 rounded-full bg-accent-600 px-2.5 py-1 text-[12px] font-bold text-white">{t.code}</span>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="text-[15px] font-semibold text-ink-900">{t.name}</h3>
                  <p className="mt-1 text-[13px] text-ink-500">
                    {t.rooms} room{t.rooms === 1 ? "" : "s"}{t.bathrooms !== null ? ` · ${t.bathrooms} bath` : ""}{t.area ? ` · ${t.area} m²` : ""}
                  </p>
                  {t.description && <p className="mt-2 line-clamp-2 text-[13px] text-ink-600">{t.description}</p>}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Badge tone={t.unitCount ? "accent" : "neutral"}>{t.unitCount} unit{t.unitCount === 1 ? "" : "s"}</Badge>
                    <Badge>{t.plans.length} plan{t.plans.length === 1 ? "" : "s"}</Badge>
                  </div>
                  <div className="mt-auto flex gap-2 pt-4">
                    <Button size="sm" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setForm({ id: t.id, code: t.code, name: t.name, rooms: String(t.rooms), bathrooms: t.bathrooms === null ? "" : String(t.bathrooms), area: t.area === null ? "" : String(t.area), description: t.description ?? "", imageUrl: t.imageUrl ?? "", plans: t.plans })}>Edit</Button>
                    <Button size="sm" variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => void remove(t)}>Delete</Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        {form && selected && (
          <TypeEditor
            projectId={selected}
            form={form}
            onClose={() => setForm(null)}
            onSaved={(t, created) => {
              setForm(null);
              setNotice(`${created ? "Added" : "Saved"} type ${t.code} — ${t.name}.`);
              void load();
            }}
          />
        )}
      </AdminPage>
    </RoleGate>
  );
}

function TypeEditor({ projectId, form: initial, onClose, onSaved }: { projectId: string; form: Form; onClose: () => void; onSaved: (t: UnitType, created: boolean) => void }) {
  const [f, setF] = useState<Form>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const planInput = useRef<HTMLInputElement>(null);
  const imgInput = useRef<HTMLInputElement>(null);
  const set = (k: keyof Form, v: string) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const addPlans = async (files: FileList | null) => {
    if (!files) return;
    setErr(null);
    try {
      const added: Plan[] = [];
      for (const file of Array.from(files).slice(0, 8 - f.plans.length)) added.push({ kind: "FLOOR_PLAN", title: file.name.replace(/\.[^.]+$/, "").slice(0, 60), url: await imageToDataUrl(file), sortOrder: 0 });
      setF((x) => ({ ...x, plans: [...x.plans, ...added] }));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const move = (i: number, d: -1 | 1) =>
    setF((x) => {
      const p = [...x.plans];
      [p[i], p[i + d]] = [p[i + d], p[i]];
      return { ...x, plans: p };
    });

  const save = async () => {
    setBusy(true);
    setErr(null);
    setFields({});
    const body = { code: f.code, name: f.name, rooms: Number(f.rooms), bathrooms: f.bathrooms === "" ? null : Number(f.bathrooms), area: f.area === "" ? null : Number(f.area), description: f.description, imageUrl: f.imageUrl || null, plans: f.plans.map((p, i) => ({ kind: p.kind, title: p.title, url: p.url, sortOrder: i })) };
    const r = f.id ? await send<{ type: UnitType }>(`/api/admin/projects/${projectId}/unit-types/${f.id}`, "PATCH", body) : await send<{ type: UnitType }>(`/api/admin/projects/${projectId}/unit-types`, "POST", body);
    setBusy(false);
    if (r.ok) return onSaved(r.data.type, !f.id);
    setErr(r.message);
    setFields(r.fields ?? {});
  };

  return (
    <div className="fixed inset-0 z-[80] flex justify-end" role="dialog" aria-modal="true" aria-label={f.id ? "Edit unit type" : "Add unit type"}>
      <div className="absolute inset-0 animate-fade-in bg-black/55" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-[560px] animate-slide-in-right flex-col bg-surface shadow-lift" data-type-editor>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-[17px] font-semibold text-ink-900">{f.id ? `Edit type ${initial.code}` : "Add unit type"}</h2>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-ink-500 hover:bg-ink-50" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-[120px_1fr] gap-3">
            <Field label="Code" htmlFor="t-code" error={fields.code}><Input id="t-code" value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="T2" invalid={!!fields.code} maxLength={12} /></Field>
            <Field label="Name" htmlFor="t-name" error={fields.name}><Input id="t-name" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Two-bed apartment" invalid={!!fields.name} maxLength={60} /></Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Rooms" htmlFor="t-rooms" error={fields.rooms}><Input id="t-rooms" inputMode="numeric" value={f.rooms} onChange={(e) => set("rooms", e.target.value.replace(/\D/g, ""))} invalid={!!fields.rooms} /></Field>
            <Field label="Bathrooms" htmlFor="t-bath" error={fields.bathrooms}><Input id="t-bath" inputMode="numeric" value={f.bathrooms} onChange={(e) => set("bathrooms", e.target.value.replace(/\D/g, ""))} placeholder="—" /></Field>
            <Field label="Typical area m²" htmlFor="t-area" error={fields.area}><Input id="t-area" inputMode="decimal" value={f.area} onChange={(e) => set("area", e.target.value.replace(/[^\d.]/g, ""))} placeholder="—" /></Field>
          </div>
          <Field label="Description" htmlFor="t-desc" hint="Optional — shown with the plans."><textarea id="t-desc" value={f.description} onChange={(e) => set("description", e.target.value)} rows={3} maxLength={400} className={cn(inputCls, "h-auto py-2")} /></Field>

          <Field label="Cover image" error={fields.imageUrl} hint="Optional — a render of this type. JPG, PNG or WebP.">
            <div className="flex items-center gap-3">
              {f.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.imageUrl} alt="" className="h-16 w-24 rounded-lg border border-line object-cover" />
              ) : (
                <div className="grid h-16 w-24 place-items-center rounded-lg border border-dashed border-line text-ink-400"><ImagePlus className="h-5 w-5" /></div>
              )}
              <Button size="sm" onClick={() => imgInput.current?.click()}>{f.imageUrl ? "Replace" : "Upload"}</Button>
              {f.imageUrl && <Button size="sm" variant="ghost" onClick={() => set("imageUrl", "")}>Remove</Button>}
              <input ref={imgInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) try { set("imageUrl", await imageToDataUrl(file, 1600)); } catch (x) { setErr((x as Error).message); } }} />
            </div>
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[12px] font-semibold text-ink-600">Plans ({f.plans.length}/8)</p>
              <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => planInput.current?.click()} disabled={f.plans.length >= 8} data-add-plan>Add plan images</Button>
              <input ref={planInput} type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void addPlans(e.target.files); e.target.value = ""; }} data-plan-input />
            </div>
            {fields.plans && <p className="mb-2 text-[12px] text-sold">{fields.plans}</p>}
            {f.plans.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-[13px] text-ink-500">No plans yet — add the floor plan and the furnished plan.</p>
            ) : (
              <ul className="space-y-2">
                {f.plans.map((p, i) => (
                  <li key={i} className="flex items-center gap-3 rounded-xl border border-line p-2" data-plan-row>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt="" className="h-14 w-20 shrink-0 rounded-md bg-white object-contain" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <input value={p.title} onChange={(e) => setF((x) => ({ ...x, plans: x.plans.map((q, j) => (j === i ? { ...q, title: e.target.value } : q)) }))} className={cn(inputCls, "h-8 text-[13px]")} aria-label={`Title of plan ${i + 1}`} maxLength={80} />
                      <Select value={p.kind} onChange={(e) => setF((x) => ({ ...x, plans: x.plans.map((q, j) => (j === i ? { ...q, kind: e.target.value as PlanKind } : q)) }))} className="h-8 text-[13px]" aria-label={`Kind of plan ${i + 1}`}>
                        {(Object.keys(KIND_LABEL) as PlanKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                      </Select>
                    </div>
                    <div className="flex flex-col">
                      <button onClick={() => move(i, -1)} disabled={i === 0} className="grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-50 disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button onClick={() => move(i, 1)} disabled={i === f.plans.length - 1} className="grid h-7 w-7 place-items-center rounded-md text-ink-500 hover:bg-ink-50 disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
                    </div>
                    <button onClick={() => setF((x) => ({ ...x, plans: x.plans.filter((_, j) => j !== i) }))} className="grid h-8 w-8 place-items-center rounded-md text-sold hover:bg-sold-soft" aria-label={`Remove plan ${i + 1}`}><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {err && <Notice tone="error">{err}</Notice>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={busy} onClick={() => void save()} data-save-type>{f.id ? "Save type" : "Add type"}</Button>
        </div>
      </div>
    </div>
  );
}
