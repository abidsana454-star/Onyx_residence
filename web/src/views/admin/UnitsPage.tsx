"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, FileSpreadsheet, LayoutGrid, RotateCcw, Save, Search, X } from "lucide-react";
import { Link } from "@/lib/router";
import { AdminPage, useAdmin } from "@/components/admin/AdminShell";
import { Badge, Button, EmptyState, Input, Notice, PageHeader, ProjectPicker, Select, Spinner, STATUS_DOT, inputCls } from "@/components/admin/ui";
import { api, download, isAdminRole, money, send, timeAgo, useAdminProjects, type InvUnit, type Section, type Status, type UnitPage, type UnitType } from "@/lib/adminApi";
import { cn } from "@/utils/cn";

type Draft = { status?: Status; price?: string; area?: string };
type Sort = "code" | "section" | "floor" | "rooms" | "area" | "price" | "status" | "updatedAt";
const STATUSES: Status[] = ["available", "reserved", "sold"];

/** Cell checks (same rules as the server, so mistakes show before saving). */
function cellErrors(d: Draft) {
  const e: { price?: string; area?: string } = {};
  if (d.price !== undefined && d.price.trim() !== "") {
    const n = Number(d.price.replace(/[, ]/g, ""));
    if (!Number.isInteger(n) || n <= 0) e.price = "Whole number above 0, or empty for “on request”";
  }
  if (d.area !== undefined) {
    const n = Number(d.area);
    if (d.area.trim() === "" || !Number.isFinite(n) || n <= 0 || n > 10000) e.area = "Area between 0 and 10,000 m²";
  }
  return e;
}

/**
 * Units table (roadmap week 24): searchable, sortable, paginated on the server (smooth with thousands of units),
 * inline editing of status / price / area with validation, bulk status change, save bar.
 */
export default function UnitsPage() {
  const { user } = useAdmin();
  const canEdit = isAdminRole(user?.role);
  const { projects, error: projectsError, selected, project, choose } = useAdminProjects();

  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status | "">("");
  const [section, setSection] = useState("");
  const [floor, setFloor] = useState("");
  const [type, setType] = useState("");
  const [sort, setSort] = useState<Sort>("code");
  const [dir, setDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const [data, setData] = useState<UnitPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [types, setTypes] = useState<UnitType[]>([]);

  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const originals = useRef<Record<string, InvUnit>>({});
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error" | "warn"; text: string } | null>(null);
  const reqId = useRef(0);

  // debounce the search box
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [query, status, section, floor, type, pageSize, selected]);

  // new project → reset filters + edits
  useEffect(() => {
    if (!selected) return;
    setSection("");
    setFloor("");
    setType("");
    setDrafts({});
    setPicked(new Set());
    originals.current = {};
    void api<{ sections: Section[] }>(`/api/admin/projects/${selected}/structure`).then((r) => setSections(r.ok ? r.data.sections : []));
    void api<{ types: UnitType[] }>(`/api/admin/projects/${selected}/unit-types`).then((r) => setTypes(r.ok ? r.data.types : []));
  }, [selected]);

  const load = useCallback(async () => {
    if (!selected) return;
    const id = ++reqId.current;
    setLoading(true);
    const qs = new URLSearchParams({ sort, dir, page: String(page), pageSize: String(pageSize) });
    if (query) qs.set("q", query);
    if (status) qs.set("status", status);
    if (section) qs.set("section", section);
    if (floor !== "") qs.set("floor", floor);
    if (type) qs.set("type", type);
    const r = await api<UnitPage>(`/api/admin/projects/${selected}/units?${qs}`);
    if (id !== reqId.current) return; // a newer request is on its way
    setLoading(false);
    if (!r.ok) return setLoadError(r.message);
    setLoadError(null);
    setData(r.data);
    for (const u of r.data.items) if (!originals.current[u.id]) originals.current[u.id] = u;
  }, [selected, sort, dir, page, pageSize, query, status, section, floor, type]);
  useEffect(() => {
    void load();
  }, [load]);

  // warn before leaving with unsaved edits
  const dirtyIds = useMemo(
    () =>
      Object.keys(drafts).filter((id) => {
        const o = originals.current[id];
        const d = drafts[id];
        if (!o) return false;
        return (d.status !== undefined && d.status !== o.status) || (d.price !== undefined && (d.price.trim() === "" ? null : Number(d.price.replace(/[, ]/g, ""))) !== o.price) || (d.area !== undefined && Number(d.area) !== o.area);
      }),
    [drafts]
  );
  const invalid = dirtyIds.filter((id) => Object.keys(cellErrors(drafts[id])).length > 0);
  useEffect(() => {
    if (!dirtyIds.length) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirtyIds.length]);

  const edit = (ids: string[], patch: Draft) => {
    setMsg(null);
    setDrafts((d) => {
      const n = { ...d };
      for (const id of ids) n[id] = { ...n[id], ...patch };
      return n;
    });
  };
  const val = (u: InvUnit) => {
    const d = drafts[u.id] ?? {};
    return { status: d.status ?? u.status, price: d.price ?? (u.price === null ? "" : String(u.price)), area: d.area ?? String(u.area) };
  };

  const save = async () => {
    if (!selected || !dirtyIds.length || invalid.length) return;
    setSaving(true);
    const changes = dirtyIds.map((id) => {
      const o = originals.current[id];
      const d = drafts[id];
      const c: Record<string, unknown> = { id, code: o.code };
      if (d.status !== undefined && d.status !== o.status) c.status = d.status;
      if (d.price !== undefined) {
        const p = d.price.trim() === "" ? null : Number(d.price.replace(/[, ]/g, ""));
        if (p !== o.price) c.price = p;
      }
      if (d.area !== undefined && Number(d.area) !== o.area) c.area = Number(d.area);
      return c;
    });
    const r = await send<{ units: InvUnit[]; saved: number }>(`/api/admin/projects/${selected}/units`, "PATCH", { changes });
    setSaving(false);
    if (!r.ok) return setMsg({ tone: "error", text: r.errors?.length ? r.errors.slice(0, 3).join(" · ") : r.message });
    for (const u of r.data.units) originals.current[u.id] = u;
    setDrafts({});
    setPicked(new Set());
    setMsg({ tone: "ok", text: `Saved ${r.data.saved} unit${r.data.saved === 1 ? "" : "s"} — the website shows the change within a minute.` });
    void load();
  };

  const toggleSort = (s: Sort) => {
    if (sort === s) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setSort(s);
      setDir(s === "updatedAt" || s === "price" ? "desc" : "asc");
    }
  };
  const floorsOfSection = sections.find((s) => s.id === section)?.floors ?? [];
  const items = data?.items ?? [];
  const allPicked = items.length > 0 && items.every((u) => picked.has(u.id));
  const currency = data?.project.currency ?? project?.currency ?? "PKR";
  const filtersOn = !!(query || status || section || floor || type);

  const exportXlsx = async () => {
    if (!selected) return;
    const r = await download(`/api/admin/projects/${selected}/units/export`, "units.xlsx");
    if (!r.ok) setMsg({ tone: "error", text: r.message ?? "Download failed" });
  };

  if (projectsError) return <AdminPage><Notice tone="error">{projectsError}</Notice></AdminPage>;
  if (!projects) return <AdminPage><Spinner /></AdminPage>;
  if (!projects.length)
    return (
      <AdminPage>
        <EmptyState icon={<LayoutGrid className="h-5 w-5" />} title="No projects yet">
          Add a project first (Projects page), then import its units from Excel.
        </EmptyState>
      </AdminPage>
    );

  return (
    <AdminPage wide>
      <PageHeader
        eyebrow="Inventory"
        title="Units"
        description={canEdit ? "Search, sort and edit status, price and area right in the table. Select several units to change their status at once." : "Your role can look at units but not change them."}
        actions={
          <>
            <ProjectPicker projects={projects} value={selected} onChange={(id) => (dirtyIds.length && !window.confirm("Discard your unsaved changes?") ? null : choose(id))} />
            {canEdit && (
              <>
                <Link to="/admin/import" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold text-ink-800 hover:border-ink-300">
                  <FileSpreadsheet className="h-4 w-4" /> Import
                </Link>
                <Button onClick={exportXlsx} icon={<Download className="h-4 w-4" />} data-export>
                  Export Excel
                </Button>
              </>
            )}
          </>
        }
      />

      {/* status chips */}
      {data && (
        <div className="mb-4 flex flex-wrap gap-2" data-status-chips>
          <button onClick={() => setStatus("")} className={cn("rounded-full px-3 py-1.5 text-[12px] font-semibold ring-1", !status ? "bg-accent-100 text-ink-950 ring-accent-200" : "text-ink-600 ring-line hover:text-ink-900")}>
            All <span className="ml-1 tabular-nums">{(data.counts.available + data.counts.reserved + data.counts.sold).toLocaleString()}</span>
          </button>
          {STATUSES.map((s) => (
            <button key={s} onClick={() => setStatus(status === s ? "" : s)} className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold capitalize ring-1", status === s ? "bg-accent-100 text-ink-950 ring-accent-200" : "text-ink-600 ring-line hover:text-ink-900")}>
              <i className={cn("h-2 w-2 rounded-full", STATUS_DOT[s])} /> {s} <span className="tabular-nums">{data.counts[s].toLocaleString()}</span>
            </button>
          ))}
          {data.project.showPrices === false && <Badge tone="reserved" className="self-center">Prices hidden on the website</Badge>}
        </div>
      )}

      {/* toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2" data-units-toolbar>
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code, e.g. B.4.02" className="pl-9" aria-label="Search units" data-units-search />
        </div>
        <Select value={section} onChange={(e) => (setSection(e.target.value), setFloor(""))} className="w-auto" aria-label="Section">
          <option value="">All sections</option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>Section {s.name}</option>
          ))}
        </Select>
        <Select value={floor} onChange={(e) => setFloor(e.target.value)} className="w-auto" aria-label="Floor" disabled={!section}>
          <option value="">{section ? "All floors" : "Floor (pick a section)"}</option>
          {floorsOfSection.map((f) => (
            <option key={f.level} value={f.level}>{f.label}</option>
          ))}
        </Select>
        <Select value={type} onChange={(e) => setType(e.target.value)} className="w-auto" aria-label="Unit type">
          <option value="">All types</option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>{t.code} · {t.name}</option>
          ))}
          <option value="none">No type</option>
        </Select>
        {filtersOn && (
          <Button variant="ghost" size="sm" icon={<X className="h-3.5 w-3.5" />} onClick={() => (setQ(""), setStatus(""), setSection(""), setFloor(""), setType(""))}>
            Clear filters
          </Button>
        )}
      </div>

      {/* bulk bar */}
      {canEdit && picked.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-accent-50 px-3 py-2 text-[13px] text-ink-800 ring-1 ring-accent-200" data-bulk>
          <b>{picked.size} selected</b>
          <span className="text-ink-500">Set status:</span>
          {STATUSES.map((s) => (
            <button key={s} onClick={() => edit([...picked], { status: s })} className="flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-[12px] font-semibold capitalize ring-1 ring-line hover:ring-accent-500" data-bulk-status={s}>
              <i className={cn("h-2 w-2 rounded-full", STATUS_DOT[s])} /> {s}
            </button>
          ))}
          <button onClick={() => setPicked(new Set())} className="ml-auto text-[12px] font-semibold text-ink-500 hover:text-ink-900">Clear selection</button>
        </div>
      )}

      {loadError && <Notice tone="error" className="mb-3">{loadError}</Notice>}

      <div className="relative overflow-x-auto rounded-panel border border-line bg-surface shadow-soft">
        {loading && <div className="absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden bg-accent-100"><div className="h-full w-1/3 animate-loader-bar bg-accent-400" /></div>}
        <table className="w-full min-w-[920px] text-[13px]" data-units-table aria-busy={loading}>
          <thead className="sticky top-0 z-[5] bg-surface">
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.1em] text-ink-500">
              {canEdit && (
                <th className="w-10 px-3 py-3">
                  <input type="checkbox" aria-label="Select all units on this page" checked={allPicked} onChange={(e) => setPicked((p) => { const n = new Set(p); for (const u of items) { if (e.target.checked) n.add(u.id); else n.delete(u.id); } return n; })} />
                </th>
              )}
              <Th label="Unit" k="code" sort={sort} dir={dir} onSort={toggleSort} />
              <Th label="Section" k="section" sort={sort} dir={dir} onSort={toggleSort} />
              <Th label="Floor" k="floor" sort={sort} dir={dir} onSort={toggleSort} />
              <th className="px-3 py-3">Type</th>
              <Th label="Rooms" k="rooms" sort={sort} dir={dir} onSort={toggleSort} right />
              <Th label="Area m²" k="area" sort={sort} dir={dir} onSort={toggleSort} right />
              <Th label={`Price (${currency})`} k="price" sort={sort} dir={dir} onSort={toggleSort} right />
              <Th label="Status" k="status" sort={sort} dir={dir} onSort={toggleSort} />
              <Th label="Updated" k="updatedAt" sort={sort} dir={dir} onSort={toggleSort} />
            </tr>
          </thead>
          <tbody>
            {!data && !loadError && (
              <tr><td colSpan={10}><Spinner /></td></tr>
            )}
            {data && items.length === 0 && (
              <tr>
                <td colSpan={10}>
                  <EmptyState icon={<Search className="h-5 w-5" />} title={filtersOn ? "No units match these filters" : "This project has no units yet"}>
                    {filtersOn ? "Try another search or clear the filters." : canEdit ? <>Import them from Excel on the <Link to="/admin/import" className="text-accent-300 underline">Import page</Link>.</> : null}
                  </EmptyState>
                </td>
              </tr>
            )}
            {items.map((u) => {
              const v = val(u);
              const dirty = dirtyIds.includes(u.id);
              const errs = drafts[u.id] ? cellErrors(drafts[u.id]) : {};
              return (
                <tr key={u.id} className={cn("border-b border-line/60 last:border-0 hover:bg-canvas/40", dirty && "bg-accent-500/[0.06]")} data-unit-row={u.code}>
                  {canEdit && (
                    <td className="px-3 py-1.5">
                      <input type="checkbox" aria-label={`Select ${u.code}`} checked={picked.has(u.id)} onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(u.id); else n.delete(u.id); return n; })} />
                    </td>
                  )}
                  <td className="whitespace-nowrap px-3 py-1.5 font-semibold text-ink-900">
                    {u.code}
                    {dirty && <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wide text-accent-300">edited</span>}
                  </td>
                  <td className="px-3 py-1.5 text-ink-600">{u.section}</td>
                  <td className="px-3 py-1.5 tabular-nums text-ink-600">{u.floor}</td>
                  <td className="px-3 py-1.5 text-ink-600">{u.typeCode ?? <span className="text-ink-400">—</span>}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-ink-600">{u.rooms}</td>
                  <td className="px-3 py-1.5 text-right">
                    {canEdit ? (
                      <input value={v.area} onChange={(e) => edit([u.id], { area: e.target.value.replace(/[^\d.]/g, "") })} inputMode="decimal" aria-label={`Area of ${u.code}`} aria-invalid={!!errs.area} title={errs.area} className={cn(inputCls, "h-8 w-20 px-2 text-right tabular-nums", errs.area && "border-sold/70")} />
                    ) : (
                      <span className="tabular-nums text-ink-700">{u.area}</span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    {canEdit ? (
                      <input value={v.price} onChange={(e) => edit([u.id], { price: e.target.value.replace(/[^\d]/g, "") })} inputMode="numeric" placeholder="On request" aria-label={`Price of ${u.code}`} aria-invalid={!!errs.price} title={errs.price} className={cn(inputCls, "h-8 w-36 px-2 text-right tabular-nums placeholder:text-ink-400", errs.price && "border-sold/70")} />
                    ) : (
                      <span className="tabular-nums text-ink-700">{money(u.price, currency)}</span>
                    )}
                  </td>
                  <td className="px-3 py-1.5">
                    {canEdit ? (
                      <span className="flex items-center gap-2">
                        <i className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_DOT[v.status])} />
                        <select value={v.status} onChange={(e) => edit([u.id], { status: e.target.value as Status })} aria-label={`Status of ${u.code}`} className="h-8 rounded-lg border border-line bg-canvas/60 px-2 text-[13px] capitalize text-ink-800 outline-none focus:border-accent-500">
                          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </span>
                    ) : (
                      <span className="flex items-center gap-2 capitalize text-ink-700"><i className={cn("h-2 w-2 rounded-full", STATUS_DOT[u.status])} />{u.status}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5 text-[12px] text-ink-500" title={new Date(u.updatedAt).toLocaleString()}>{timeAgo(u.updatedAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* pagination */}
      {data && data.total > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-ink-600" data-pagination>
          <p className="tabular-nums">
            {((data.page - 1) * data.pageSize + 1).toLocaleString()}–{Math.min(data.page * data.pageSize, data.total).toLocaleString()} of <b className="text-ink-900">{data.total.toLocaleString()}</b> units
          </p>
          <div className="flex items-center gap-2">
            <Select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} className="h-9 w-auto" aria-label="Rows per page">
              {[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} per page</option>)}
            </Select>
            <Button size="sm" variant="secondary" onClick={() => setPage(data.page - 1)} disabled={data.page <= 1} aria-label="Previous page" icon={<ChevronLeft className="h-4 w-4" />} />
            <span className="tabular-nums">Page {data.page} / {data.pages}</span>
            <Button size="sm" variant="secondary" onClick={() => setPage(data.page + 1)} disabled={data.page >= data.pages} aria-label="Next page" icon={<ChevronRight className="h-4 w-4" />} data-next-page />
          </div>
        </div>
      )}

      {/* save bar */}
      {(dirtyIds.length > 0 || msg) && (
        <div className="fixed bottom-4 left-4 right-4 z-30 mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-panel bg-surface/95 px-4 py-3 shadow-lift ring-1 ring-line backdrop-blur lg:left-[calc(256px+2rem)]" data-save-bar>
          {msg && !dirtyIds.length ? (
            <p className={cn("text-[13px]", msg.tone === "ok" ? "text-available" : msg.tone === "warn" ? "text-reserved" : "text-sold")}>{msg.text}</p>
          ) : (
            <p className="text-[13px] text-ink-700">
              <b className="text-ink-900">{dirtyIds.length}</b> unsaved change{dirtyIds.length === 1 ? "" : "s"}
              {invalid.length > 0 && <span className="ml-2 text-sold">· fix {invalid.length} red cell{invalid.length === 1 ? "" : "s"} first</span>}
              {msg?.tone === "error" && <span className="ml-2 text-sold">· {msg.text}</span>}
            </p>
          )}
          <div className="flex gap-2">
            {dirtyIds.length > 0 ? (
              <>
                <Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={() => (setDrafts({}), setMsg(null))}>Undo all</Button>
                <Button variant="primary" busy={saving} disabled={invalid.length > 0} icon={<Save className="h-4 w-4" />} onClick={() => void save()} data-save>
                  Save changes
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setMsg(null)}>OK</Button>
            )}
          </div>
        </div>
      )}
    </AdminPage>
  );
}

function Th({ label, k, sort, dir, onSort, right }: { label: string; k: Sort; sort: Sort; dir: "asc" | "desc"; onSort: (k: Sort) => void; right?: boolean }) {
  const active = sort === k;
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th className={cn("px-3 py-2", right && "text-right")} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <button onClick={() => onSort(k)} className={cn("inline-flex items-center gap-1 rounded-md px-1 py-1 uppercase tracking-[0.1em] hover:text-ink-900", active && "text-ink-900")} data-sort={k}>
        {label}
        <Icon className={cn("h-3 w-3", !active && "opacity-40")} />
      </button>
    </th>
  );
}
