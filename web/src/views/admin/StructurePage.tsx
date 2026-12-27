"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Layers, Plus, Save, Trash2, Undo2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, Card, EmptyState, Input, Notice, PageHeader, ProjectPicker, RoleGate, Spinner, inputCls } from "@/components/admin/ui";
import { api, send, useAdminProjects, type FloorDef, type Section } from "@/lib/adminApi";
import { cn } from "@/utils/cn";

type Draft = { key: string; id?: string; name: string; floors: FloorDef[]; unitCount: number; unitsPerLevel: Record<string, number> };
const label = (level: number) => (level === 0 ? "Ground floor" : level < 0 ? `Basement ${-level}` : `Floor ${level}`);
const toDraft = (s: Section): Draft => ({ key: s.id, id: s.id, name: s.name, floors: s.floors.map((f) => ({ ...f })), unitCount: s.unitCount, unitsPerLevel: s.unitsPerLevel });
const nextName = (taken: string[]) => {
  for (let i = 0; i < 26; i++) {
    const n = String.fromCharCode(65 + i);
    if (!taken.includes(n)) return n;
  }
  return `S${taken.length + 1}`;
};
function move<T>(list: T[], from: number, to: number) {
  const a = [...list];
  const [x] = a.splice(from, 1);
  a.splice(to, 0, x);
  return a;
}

/**
 * Structure editor (roadmap week 23): add, rename, reorder and remove sections; add, rename, reorder and remove floors.
 * Sections or floors that still have units can't be removed (the reason is shown); renaming a section renames its unit codes.
 */
export default function StructurePage() {
  const { projects, selected, choose } = useAdminProjects();
  const [saved, setSaved] = useState<Draft[] | null>(null);
  const [list, setList] = useState<Draft[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [ok, setOk] = useState<string | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);

  const load = async (id: string) => {
    setSaved(null);
    const r = await api<{ sections: Section[] }>(`/api/admin/projects/${id}/structure`);
    if (!r.ok) return setErrors([r.message]);
    const d = r.data.sections.map(toDraft);
    setSaved(d);
    setList(d);
    setActive(d[0]?.key ?? null);
    setErrors([]);
  };
  useEffect(() => {
    if (selected) void load(selected);
  }, [selected]);

  const dirty = useMemo(() => !!saved && JSON.stringify(list.map(({ id, name, floors }) => ({ id, name, floors }))) !== JSON.stringify(saved.map(({ id, name, floors }) => ({ id, name, floors }))), [list, saved]);
  const sec = list.find((s) => s.key === active) ?? null;
  const patch = (key: string, p: Partial<Draft>) => (setOk(null), setList((l) => l.map((s) => (s.key === key ? { ...s, ...p } : s))));
  const nameTaken = (s: Draft) => list.some((x) => x.key !== s.key && x.name === s.name);
  const badName = (n: string) => !/^[A-Z0-9]{1,4}$/.test(n);

  const addSection = () => {
    const name = nextName(list.map((s) => s.name));
    const floors = (list[list.length - 1]?.floors ?? Array.from({ length: 6 }, (_, i) => ({ level: i + 1, label: label(i + 1) }))).map((f) => ({ ...f }));
    const d: Draft = { key: `new-${Date.now()}`, name, floors, unitCount: 0, unitsPerLevel: {} };
    setList((l) => [...l, d]);
    setActive(d.key);
    setOk(null);
  };
  const removeSection = (s: Draft) => {
    if (s.unitCount > 0) return;
    if (!window.confirm(`Remove section ${s.name}?`)) return;
    setList((l) => l.filter((x) => x.key !== s.key));
    if (active === s.key) setActive(list.find((x) => x.key !== s.key)?.key ?? null);
  };
  const addFloor = (where: "top" | "bottom") => {
    if (!sec) return;
    const levels = sec.floors.map((f) => f.level);
    const level = where === "top" ? Math.max(0, ...levels) + 1 : Math.min(1, ...levels) - 1;
    const f = { level, label: label(level) };
    patch(sec.key, { floors: where === "top" ? [...sec.floors, f] : [f, ...sec.floors] });
  };

  const save = async () => {
    if (!selected) return;
    setBusy(true);
    setErrors([]);
    const r = await send<{ sections: Section[] }>(`/api/admin/projects/${selected}/structure`, "PUT", { sections: list.map(({ id, name, floors }) => ({ id, name, floors })) });
    setBusy(false);
    if (!r.ok) return setErrors(r.errors?.length ? r.errors : [r.message]);
    const d = r.data.sections.map(toDraft);
    const activeName = sec?.name;
    setSaved(d);
    setList(d);
    setActive(d.find((x) => x.name === activeName)?.key ?? d[0]?.key ?? null);
    setOk("Structure saved. Units, filters and the import use it straight away.");
  };

  const clientErrors = list.flatMap((s) => [
    badName(s.name) ? `Section “${s.name || "(empty)"}”: use 1–4 capital letters or digits` : "",
    nameTaken(s) ? `Section ${s.name} is listed twice` : "",
    s.floors.length === 0 ? `Section ${s.name}: add at least one floor` : "",
    new Set(s.floors.map((f) => f.level)).size !== s.floors.length ? `Section ${s.name}: a floor level is used twice` : "",
  ]).filter(Boolean);

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader eyebrow="Project" title="Structure" description="Sections (buildings / blocks) and their floors. The order here is the order buyers and your team see." actions={projects && <ProjectPicker projects={projects} value={selected} onChange={(id) => (dirty && !window.confirm("Discard your unsaved changes?") ? null : choose(id))} />} />
        {!saved ? (
          errors.length ? <Notice tone="error">{errors[0]}</Notice> : <Spinner />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]" data-structure>
            <Card title={`Sections (${list.length})`} icon={<Layers className="h-4 w-4 text-accent-400" />} actions={<Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={addSection} data-add-section>Add section</Button>} bodyClassName="p-2">
              {list.length === 0 ? (
                <EmptyState title="No sections yet">Add the first section, e.g. “A”.</EmptyState>
              ) : (
                <ol className="space-y-1" data-sections>
                  {list.map((s, i) => (
                    <li
                      key={s.key}
                      draggable
                      onDragStart={() => setDragging(i)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => (dragging !== null && dragging !== i && setList((l) => move(l, dragging, i)), setDragging(null))}
                      onDragEnd={() => setDragging(null)}
                      className={cn("group flex items-center gap-2 rounded-xl border px-2 py-2 transition-colors", active === s.key ? "border-accent-500 bg-accent-50" : "border-transparent hover:bg-canvas/50", dragging === i && "opacity-40")}
                      data-section={s.name}
                    >
                      <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-ink-300" aria-hidden="true" />
                      <button onClick={() => setActive(s.key)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                        <span className={cn("grid h-9 min-w-9 place-items-center rounded-lg px-1.5 text-[13px] font-bold", badName(s.name) || nameTaken(s) ? "bg-sold-soft text-sold" : "bg-accent-600 text-white")}>{s.name || "?"}</span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-semibold text-ink-900">Section {s.name}</span>
                          <span className="block text-[12px] text-ink-500">{s.floors.length} floor{s.floors.length === 1 ? "" : "s"} · {s.unitCount} unit{s.unitCount === 1 ? "" : "s"}</span>
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center">
                        <IconBtn label={`Move ${s.name} up`} disabled={i === 0} onClick={() => setList((l) => move(l, i, i - 1))}><ArrowUp className="h-3.5 w-3.5" /></IconBtn>
                        <IconBtn label={`Move ${s.name} down`} disabled={i === list.length - 1} onClick={() => setList((l) => move(l, i, i + 1))}><ArrowDown className="h-3.5 w-3.5" /></IconBtn>
                        <IconBtn label={`Remove section ${s.name}`} disabled={s.unitCount > 0} title={s.unitCount > 0 ? `Has ${s.unitCount} units — can't be removed` : undefined} onClick={() => removeSection(s)} danger><Trash2 className="h-3.5 w-3.5" /></IconBtn>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>

            {sec ? (
              <Card
                title={<>Section <Input value={sec.name} onChange={(e) => patch(sec.key, { name: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) })} className="ml-1 inline-block h-8 w-20 text-center font-bold" aria-label="Section name" data-section-name /></>}
                actions={
                  <div className="flex gap-2">
                    <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => addFloor("bottom")}>Floor below</Button>
                    <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => addFloor("top")} data-add-floor>Floor on top</Button>
                  </div>
                }
                bodyClassName="p-0"
              >
                {sec.id && sec.name !== saved.find((x) => x.key === sec.key)?.name && sec.unitCount > 0 && (
                  <Notice tone="warn" className="m-4 mb-0">Renaming changes the unit codes too: {saved.find((x) => x.key === sec.key)?.name}.1.01 → {sec.name}.1.01</Notice>
                )}
                <table className="w-full text-[13px]" data-floors>
                  <thead className="text-left text-[11px] uppercase tracking-[0.1em] text-ink-500">
                    <tr className="border-b border-line"><th className="px-5 py-2.5">Level</th><th className="px-3 py-2.5">Name shown</th><th className="px-3 py-2.5">Units</th><th className="px-3 py-2.5 text-right">Order</th></tr>
                  </thead>
                  <tbody>
                    {sec.floors.map((f, i) => {
                      const units = sec.unitsPerLevel[f.level] ?? 0;
                      const dup = sec.floors.filter((x) => x.level === f.level).length > 1;
                      return (
                        <tr key={i} className="border-b border-line/60 last:border-0" data-floor={f.level}>
                          <td className="px-5 py-1.5">
                            <input value={f.level} onChange={(e) => { const n = Number(e.target.value.replace(/[^\d-]/g, "")); if (!Number.isNaN(n)) patch(sec.key, { floors: sec.floors.map((x, j) => (j === i ? { ...x, level: n } : x)) }); }} className={cn(inputCls, "h-8 w-16 text-center tabular-nums", dup && "border-sold/70")} aria-label={`Level of floor ${i + 1}`} inputMode="numeric" disabled={units > 0} title={units > 0 ? "Has units — the level can't change" : undefined} />
                          </td>
                          <td className="px-3 py-1.5">
                            <input value={f.label} onChange={(e) => patch(sec.key, { floors: sec.floors.map((x, j) => (j === i ? { ...x, label: e.target.value.slice(0, 40) } : x)) })} className={cn(inputCls, "h-8")} aria-label={`Name of level ${f.level}`} />
                          </td>
                          <td className="px-3 py-1.5">{units ? <Badge tone="accent">{units}</Badge> : <span className="text-ink-400">—</span>}</td>
                          <td className="px-3 py-1.5">
                            <div className="flex justify-end">
                              <IconBtn label="Move up" disabled={i === 0} onClick={() => patch(sec.key, { floors: move(sec.floors, i, i - 1) })}><ArrowUp className="h-3.5 w-3.5" /></IconBtn>
                              <IconBtn label="Move down" disabled={i === sec.floors.length - 1} onClick={() => patch(sec.key, { floors: move(sec.floors, i, i + 1) })}><ArrowDown className="h-3.5 w-3.5" /></IconBtn>
                              <IconBtn label={`Remove level ${f.level}`} disabled={units > 0} title={units > 0 ? `Has ${units} units — can't be removed` : undefined} onClick={() => patch(sec.key, { floors: sec.floors.filter((_, j) => j !== i) })} danger><Trash2 className="h-3.5 w-3.5" /></IconBtn>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="border-t border-line px-5 py-3 text-[12px] text-ink-500">Level = the number used in unit codes (A.<b>3</b>.02). Use 0 for the ground floor and negative numbers for basements. Floors with units are locked.</p>
              </Card>
            ) : (
              <Card><EmptyState title="Pick a section on the left" /></Card>
            )}
          </div>
        )}

        {(dirty || ok || errors.length > 0) && saved && (
          <div className="fixed bottom-4 left-4 right-4 z-30 mx-auto max-w-2xl rounded-panel bg-surface/95 px-4 py-3 shadow-lift ring-1 ring-line backdrop-blur lg:left-[calc(256px+2rem)]" data-save-bar>
            {(errors.length > 0 || clientErrors.length > 0) && (
              <ul className="mb-2 space-y-0.5 text-[12px] text-sold" data-structure-errors>
                {[...clientErrors, ...errors].slice(0, 5).map((e) => <li key={e}>• {e}</li>)}
              </ul>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className={cn("text-[13px]", ok && !dirty ? "text-available" : "text-ink-700")}>{ok && !dirty ? ok : "Unsaved structure changes"}</p>
              <div className="flex gap-2">
                {dirty && <Button variant="ghost" icon={<Undo2 className="h-4 w-4" />} onClick={() => (setList(saved), setErrors([]))}>Undo</Button>}
                {dirty ? <Button variant="primary" busy={busy} disabled={clientErrors.length > 0} icon={<Save className="h-4 w-4" />} onClick={() => void save()} data-save>Save structure</Button> : <Button variant="ghost" size="sm" onClick={() => (setOk(null), setErrors([]))}>OK</Button>}
              </div>
            </div>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}

function IconBtn({ children, label, onClick, disabled, danger, title }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; danger?: boolean; title?: string }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label} title={title ?? label} className={cn("grid h-8 w-8 place-items-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-30", danger ? "text-sold hover:bg-sold-soft" : "text-ink-500 hover:bg-ink-50 hover:text-ink-900")}>
      {children}
    </button>
  );
}
