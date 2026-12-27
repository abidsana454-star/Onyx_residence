"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, CircleDashed, Download, ExternalLink, Loader, MinusCircle, XCircle } from "lucide-react";
import { useAppStore } from "@/store/AppStore";
import { useSession } from "@/lib/auth";
import { TOWER, VILLA } from "@/data/projects";
import { project as brandProject } from "@/config/brand";
import { unitPageHref } from "@/lib/unitDetail";
import { Link } from "@/lib/router";
import type { Unit } from "@/data/units";
import { cn } from "@/utils/cn";

/**
 * Content QA (roadmap M1 day 119): every unit of the active project checked for
 *   data  — code, floor, rooms, area, status, orientation (+ price when prices are shown)
 *   mask  — the unit's building + floor is clickable on the rendered turntable (masks.json)
 *   plan  — the CAD floor plan (/floor-plans/<B>-<F>.svg) contains the unit
 * …and ticked off by a person ("Checked"). The ticks are kept in this browser; export the CSV as the record.
 */
type Level = "ok" | "warn" | "error" | "na";
type Check = { level: Level; note: string };
type Row = { unit: Unit; data: Check; mask: Check; plan: Check; page: string | null };
type Tick = { at: string; by: string; note?: string };

const norm = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
const STATUSES = new Set(["available", "reserved", "sold"]);
const ICON: Record<Level, typeof CheckCircle2> = { ok: CheckCircle2, warn: AlertTriangle, error: XCircle, na: MinusCircle };
const TONE: Record<Level, string> = { ok: "text-available", warn: "text-reserved", error: "text-sold", na: "text-ink-400" };

function checkData(u: Unit): Check {
  const problems: string[] = [];
  if (!/^[A-Z0-9]{1,4}([.\-_]\d{1,3}){1,2}$/i.test(u.code)) problems.push("code format"); // A.3.01, or V.13 for villas
  if (!u.code.toUpperCase().startsWith(u.building.toUpperCase())) problems.push("code ≠ building");
  if (!Number.isInteger(u.floor) || u.floor < 0) problems.push("floor");
  if (!(u.rooms >= 1)) problems.push("rooms");
  if (!(u.area > 0)) problems.push("area");
  if (!STATUSES.has(u.status)) problems.push("status");
  if (!u.orientation) problems.push("orientation");
  if (problems.length) return { level: "error", note: problems.join(", ") };
  if (brandProject.showPrices && u.status !== "sold" && !(Number(u.price) > 0)) return { level: "warn", note: "no price (shown as “on request”)" };
  return { level: "ok", note: "" };
}

/** building|floor → number of turntable frames where it is clickable */
async function loadMaskCoverage(): Promise<Map<string, number>> {
  const cover = new Map<string, number>();
  for (const r of [TOWER, VILLA]) {
    try {
      const m = await (await fetch(`${r.renders}/masks.json`)).json();
      const codes: (string | null)[] = (m.buildings ?? []).map((b: { code: string | null }) => b.code);
      (m.items as { floor: number; b?: number }[][]).forEach((frame) => {
        const seen = new Set<string>();
        for (const it of frame) seen.add(`${(it.b != null ? codes[it.b] : null) ?? r.code}|${it.floor}`);
        seen.forEach((k) => cover.set(k, (cover.get(k) ?? 0) + 1));
      });
    } catch {
      /* no renders for this building */
    }
  }
  return cover;
}

/** "A|3" → unit ids in /floor-plans/A-3.svg (null = no CAD plan for that floor) */
async function loadPlans(keys: string[]): Promise<Map<string, Set<string> | null>> {
  const out = new Map<string, Set<string> | null>();
  const queue = [...keys];
  const worker = async () => {
    for (let k = queue.shift(); k; k = queue.shift()) {
      const [b, f] = k.split("|");
      try {
        const res = await fetch(`/floor-plans/${b}-${f}.svg`, { cache: "no-store" });
        const text = res.ok ? await res.text() : "";
        if (!/<svg[\s>]/i.test(text)) {
          out.set(k, null);
          continue;
        }
        const doc = new DOMParser().parseFromString(text, "image/svg+xml");
        out.set(k, new Set(Array.from(doc.querySelectorAll("#UNITS [id]")).map((el) => norm(el.id))));
      } catch {
        out.set(k, null);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out;
}

export default function QaPage() {
  const { units, activeProject } = useAppStore();
  const { user } = useSession();
  const key = `onyx.qa.${activeProject.id}`;
  const [cover, setCover] = useState<Map<string, number> | null>(null);
  const [plans, setPlans] = useState<Map<string, Set<string> | null> | null>(null);
  const [ticks, setTicks] = useState<Record<string, Tick>>({});
  const [show, setShow] = useState<"all" | "problems" | "unchecked">("all");

  useEffect(() => {
    try {
      setTicks(JSON.parse(localStorage.getItem(key) ?? "{}"));
    } catch {
      setTicks({});
    }
  }, [key]);
  const saveTicks = (next: Record<string, Tick>) => {
    setTicks(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* private mode: ticks last for this visit — export the CSV */
    }
  };

  useEffect(() => {
    let alive = true;
    setCover(null);
    setPlans(null);
    const floors = [...new Set(units.map((u) => `${u.building}|${u.floor}`))];
    void Promise.all([loadMaskCoverage(), loadPlans(floors)]).then(([c, p]) => {
      if (!alive) return;
      setCover(c);
      setPlans(p);
    });
    return () => {
      alive = false;
    };
  }, [units]);

  const rendered = useMemo(() => new Set([...(cover?.keys() ?? [])].map((k) => k.split("|")[0])), [cover]);
  const rows: Row[] = useMemo(() => {
    if (!cover || !plans) return [];
    return units.map((u) => {
      const fk = `${u.building}|${u.floor}`;
      const frames = cover.get(fk) ?? 0;
      const mask: Check = !rendered.has(u.building)
        ? { level: "na", note: "building not on a rendered turntable" }
        : frames === 0
          ? { level: "error", note: `floor ${u.floor} not clickable in any frame` }
          : frames < 4
            ? { level: "warn", note: `clickable in only ${frames} frame${frames > 1 ? "s" : ""}` }
            : { level: "ok", note: `${frames} frames` };
      const svg = plans.get(fk);
      const plan: Check =
        svg === null || svg === undefined
          ? { level: "warn", note: "no CAD plan — generated plan shown" }
          : svg.has(norm(u.code))
            ? { level: "ok", note: `${u.building}-${u.floor}.svg` }
            : { level: "error", note: `not in ${u.building}-${u.floor}.svg` };
      return { unit: u, data: checkData(u), mask, plan, page: unitPageHref(u) };
    });
  }, [units, cover, plans, rendered]);

  const hasError = (r: Row) => [r.data, r.mask, r.plan].some((c) => c.level === "error");
  const hasProblem = (r: Row) => [r.data, r.mask, r.plan].some((c) => c.level === "error" || c.level === "warn");
  const stats = useMemo(() => {
    const n = rows.length || 1;
    const count = (f: (r: Row) => boolean) => rows.filter(f).length;
    return {
      total: rows.length,
      data: count((r) => r.data.level !== "error"),
      mask: count((r) => r.mask.level !== "error"),
      plan: count((r) => r.plan.level === "ok"),
      errors: count(hasError),
      checked: count((r) => !!ticks[r.unit.id]),
      pct: Math.floor((count((r) => !!ticks[r.unit.id]) / n) * 1000) / 10, // 0.4 % shows, 99.9 % never rounds up to 100
    };
  }, [rows, ticks]);
  const shown = rows.filter((r) => (show === "problems" ? hasProblem(r) : show === "unchecked" ? !ticks[r.unit.id] : true));

  const tick = (u: Unit, on: boolean) => {
    const next = { ...ticks };
    if (on) next[u.id] = { at: new Date().toISOString(), by: user?.email ?? "admin", note: ticks[u.id]?.note };
    else delete next[u.id];
    saveTicks(next);
  };
  const setNote = (u: Unit, note: string) => {
    const cur = ticks[u.id];
    if (!cur) return;
    saveTicks({ ...ticks, [u.id]: { ...cur, note } });
  };
  const exportCsv = () => {
    const esc = (v: string | number | null | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      ["unit", "building", "floor", "status", "data", "data_note", "mask", "mask_note", "plan", "plan_note", "checked", "checked_by", "checked_at", "note"].join(","),
      ...rows.map((r) => {
        const t = ticks[r.unit.id];
        return [r.unit.code, r.unit.building, r.unit.floor, r.unit.status, r.data.level, r.data.note, r.mask.level, r.mask.note, r.plan.level, r.plan.note, t ? "yes" : "no", t?.by, t?.at, t?.note].map(esc).join(",");
      }),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = `content-qa-${activeProject.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const tickClean = () => {
    const next = { ...ticks };
    for (const r of shown) if (!hasProblem(r) && !next[r.unit.id]) next[r.unit.id] = { at: new Date().toISOString(), by: user?.email ?? "admin" };
    saveTicks(next);
  };

  const Cell = ({ c }: { c: Check }) => {
    const Icon = ICON[c.level];
    return (
      <span className={cn("inline-flex items-start gap-1.5", TONE[c.level])} title={c.note}>
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="text-[12px] text-ink-600">{c.note || "OK"}</span>
      </span>
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6 lg:p-8" data-qa-page>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-300">Admin · Content QA</p>
          <h1 className="mt-1 font-serif text-[34px] font-medium text-ink-950">{activeProject.name}</h1>
          <p className="text-[13px] text-ink-600">Every unit: data, clickable mask, floor plan — then tick it as checked by a person.</p>
        </div>
        <button onClick={exportCsv} disabled={!rows.length} className="inline-flex items-center gap-2 self-start rounded-full bg-accent-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-accent-700 disabled:opacity-50" data-qa-export>
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      {!cover || !plans ? (
        <p className="flex items-center gap-2 text-[14px] text-ink-600"><Loader className="h-4 w-4 animate-spin" /> Checking {units.length} units…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5" data-qa-stats>
            {[
              { label: "Checked by a person", value: `${stats.pct}%`, sub: `${stats.checked} / ${stats.total}`, tone: stats.pct === 100 ? "text-available" : "text-ink-950", attr: "checked" },
              { label: "Data complete", value: stats.data, sub: `of ${stats.total}`, tone: stats.data === stats.total ? "text-available" : "text-sold", attr: "data" },
              { label: "Clickable on renders", value: stats.mask, sub: `of ${stats.total}`, tone: stats.mask === stats.total ? "text-available" : "text-sold", attr: "mask" },
              { label: "In a CAD plan", value: stats.plan, sub: `of ${stats.total}`, tone: "text-ink-950", attr: "plan" },
              { label: "Units with errors", value: stats.errors, sub: stats.errors ? "fix before launch" : "none", tone: stats.errors ? "text-sold" : "text-available", attr: "errors" },
            ].map((s) => (
              <div key={s.label} className="rounded-panel border border-line bg-surface p-4" data-stat={s.attr}>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-500">{s.label}</p>
                <p className={cn("mt-1 font-serif text-[30px] leading-none", s.tone)}>{s.value}</p>
                <p className="mt-1 text-[12px] text-ink-500">{s.sub}</p>
              </div>
            ))}
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-ink-100" aria-label={`${stats.pct}% checked`}>
            <div className="h-full rounded-full bg-available transition-[width]" style={{ width: `${stats.pct}%` }} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(["all", "problems", "unchecked"] as const).map((k) => (
              <button key={k} onClick={() => setShow(k)} className={cn("rounded-full px-3.5 py-1.5 text-[12px] font-semibold", show === k ? "bg-accent-600 text-white" : "border border-line text-ink-700 hover:border-ink-300")} data-qa-filter={k}>
                {k === "all" ? `All (${rows.length})` : k === "problems" ? `Problems (${rows.filter(hasProblem).length})` : `Not checked (${rows.length - stats.checked})`}
              </button>
            ))}
            <button onClick={tickClean} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-[12px] font-semibold text-ink-700 hover:border-ink-300" title="Ticks every unit in this list that has no warnings or errors — only after you looked at them">
              <CheckCircle2 className="h-3.5 w-3.5" /> Tick all clean units shown
            </button>
          </div>

          <div className="overflow-x-auto rounded-panel border border-line">
            <table className="w-full min-w-[860px] text-left text-[13px]" data-qa-table>
              <thead className="bg-ink-50 text-[11px] uppercase tracking-[0.12em] text-ink-500">
                <tr>
                  <th className="px-3 py-2.5">Unit</th>
                  <th className="px-3 py-2.5">Data</th>
                  <th className="px-3 py-2.5">Mask (3D)</th>
                  <th className="px-3 py-2.5">Floor plan</th>
                  <th className="px-3 py-2.5">Page</th>
                  <th className="px-3 py-2.5">Checked</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const t = ticks[r.unit.id];
                  return (
                    <tr key={r.unit.id} className={cn("border-t border-line align-top", hasError(r) && "bg-sold-soft/30")} data-qa-row={r.unit.code}>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-ink-950">{r.unit.code}</p>
                        <p className="text-[11px] text-ink-500">{r.unit.rooms} rooms · floor {r.unit.floor} · {r.unit.status}</p>
                      </td>
                      <td className="px-3 py-2.5"><Cell c={r.data} /></td>
                      <td className="px-3 py-2.5"><Cell c={r.mask} /></td>
                      <td className="px-3 py-2.5"><Cell c={r.plan} /></td>
                      <td className="px-3 py-2.5">
                        {r.page ? (
                          <Link to={r.page} className="inline-flex items-center gap-1 text-[12px] font-semibold text-accent-300 hover:underline">Open <ExternalLink className="h-3 w-3" /></Link>
                        ) : (
                          <Link to={`/floor-plans?b=${r.unit.building}&f=${r.unit.floor}`} className="inline-flex items-center gap-1 text-[12px] font-semibold text-accent-300 hover:underline">Plan <ExternalLink className="h-3 w-3" /></Link>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <label className="inline-flex cursor-pointer items-center gap-2">
                          <input type="checkbox" checked={!!t} onChange={(e) => tick(r.unit, e.target.checked)} className="h-4 w-4 accent-[var(--color-available)]" data-qa-tick={r.unit.code} />
                          {t ? <span className="text-[11px] text-ink-500">{t.by.split("@")[0]} · {new Date(t.at).toLocaleDateString()}</span> : <CircleDashed className="h-3.5 w-3.5 text-ink-400" />}
                        </label>
                        {t && (
                          <input defaultValue={t.note ?? ""} onBlur={(e) => setNote(r.unit, e.target.value)} placeholder="note (optional)" className="mt-1 block w-40 rounded-lg border border-line bg-transparent px-2 py-1 text-[11px] text-ink-800" />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[12px] text-ink-500">Ticks are saved in this browser for “{activeProject.name}”. Export the CSV when you finish — that file is the QA record for the roadmap (day 119).</p>
        </>
      )}
    </div>
  );
}
