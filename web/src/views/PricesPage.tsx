"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader, Save, Undo2 } from "lucide-react";
import { useSession } from "@/lib/auth";
import { MAGNOLIA_ID, magnoliaUnits, MAGNOLIA_TYPES } from "@/data/magnolia";
import { fetchOverrides, saveOverrides, type Overrides } from "@/lib/overridesApi";
import type { UnitStatus } from "@/data/units";
import { cn } from "@/utils/cn";

type Row = { code: string; home: number; terrace: string; type: "A" | "B"; status: UnitStatus; price: number | null };
type Draft = Record<string, { status?: UnitStatus; price?: number | null }>;
const STATUS: UnitStatus[] = ["available", "reserved", "sold"];
const DOT: Record<UnitStatus, string> = { available: "bg-available", reserved: "bg-reserved", sold: "bg-sold" };

/**
 * Admin: status + price for every Magnolia Trace home. Changes are saved in the backend (one file on disk),
 * so the masterplan, unit list, dashboard, client page and 3D colours update for everyone.
 */
export default function PricesPage() {
  const { user } = useSession();
  const [saved, setSaved] = useState<Overrides>({});
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [terrace, setTerrace] = useState("all");
  const [plan, setPlan] = useState<"all" | "A" | "B">("all");
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    void fetchOverrides(MAGNOLIA_ID).then(setSaved);
  }, []);

  const rows: Row[] = useMemo(
    () =>
      magnoliaUnits.map((u) => {
        const o = saved[u.code] ?? {};
        return { code: u.code, home: Number(u.code.split(".").pop()), terrace: u.building, type: u.type as "A" | "B", status: o.status ?? u.status, price: o.price !== undefined ? o.price : u.price };
      }),
    [saved]
  );
  const shown = rows.filter((r) => (terrace === "all" || r.terrace === terrace) && (plan === "all" || r.type === plan));
  const value = (r: Row) => ({ status: draft[r.code]?.status ?? r.status, price: draft[r.code]?.price !== undefined ? draft[r.code]!.price! : r.price });
  const changed = Object.keys(draft).filter((c) => {
    const r = rows.find((x) => x.code === c)!;
    const v = value(r);
    return v.status !== r.status || v.price !== r.price;
  });
  const set = (codes: string[], patch: { status?: UnitStatus; price?: number | null }) =>
    setDraft((d) => {
      const n = { ...d };
      for (const c of codes) n[c] = { ...n[c], ...patch };
      return n;
    });
  const counts = useMemo(() => {
    const c = { available: 0, reserved: 0, sold: 0 };
    for (const r of rows) c[value(r).status]++;
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, draft]);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    const changes: Draft = {};
    for (const c of changed) changes[c] = value(rows.find((r) => r.code === c)!);
    const res = await saveOverrides(MAGNOLIA_ID, changes);
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: res.error });
    setSaved(res.overrides);
    setDraft({});
    setPicked(new Set());
    setMsg({ ok: true, text: `Saved ${changed.length} home${changed.length === 1 ? "" : "s"} — the masterplan, list, client page and 3D now show it.` });
  };

  const isAdmin = user && (user.role === "SUPER_ADMIN" || user.role === "CLIENT_ADMIN");
  const terraces = [...new Set(rows.map((r) => r.terrace))];
  const allPicked = shown.length > 0 && shown.every((r) => picked.has(r.code));

  return (
    <div className="h-full overflow-y-auto px-4 pb-24 pt-6 lg:px-8" data-prices-page>
      <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-ink-400">Magnolia Trace · admin</p>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-serif text-[34px] leading-tight text-ink-900">Prices &amp; status</h1>
        <div className="flex gap-2 text-[12px]">
          {STATUS.map((s) => (
            <span key={s} className="flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 capitalize text-ink-700 ring-1 ring-line">
              <i className={cn("h-2 w-2 rounded-full", DOT[s])} /> {s} <b className="text-ink-900">{counts[s]}</b>
            </span>
          ))}
        </div>
      </div>
      {user === null && <p className="mt-4 rounded-xl bg-reserved-soft p-3 text-[13px] text-reserved">Log in as an admin to change prices and status.</p>}
      {user && !isAdmin && <p className="mt-4 rounded-xl bg-reserved-soft p-3 text-[13px] text-reserved">Your role can view but not change prices and status.</p>}

      {/* filters + bulk */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <select value={terrace} onChange={(e) => setTerrace(e.target.value)} className="rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink-800" aria-label="Terrace">
          <option value="all">All terraces</option>
          {terraces.map((t) => (
            <option key={t} value={t}>Terrace {t}</option>
          ))}
        </select>
        <select value={plan} onChange={(e) => setPlan(e.target.value as "all" | "A" | "B")} className="rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink-800" aria-label="Plan">
          <option value="all">All plans</option>
          <option value="A">Plan A · 3 bed</option>
          <option value="B">Plan B · 2 bed</option>
        </select>
        {picked.size > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-accent-500/10 px-2 py-1.5 text-[12px] text-ink-800" data-bulk>
            <b>{picked.size} selected:</b>
            {STATUS.map((s) => (
              <button key={s} onClick={() => set([...picked], { status: s })} className="rounded-full bg-surface px-2.5 py-1 capitalize ring-1 ring-line hover:ring-accent-500">
                {s}
              </button>
            ))}
            <BulkPrice onSet={(p) => set([...picked], { price: p })} />
          </div>
        )}
      </div>

      <div className="mt-4 overflow-x-auto rounded-panel bg-surface ring-1 ring-line">
        <table className="w-full min-w-[720px] text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.12em] text-ink-400">
              <th className="w-10 px-3 py-3">
                <input type="checkbox" aria-label="Select all shown" checked={allPicked} onChange={(e) => setPicked(e.target.checked ? new Set([...picked, ...shown.map((r) => r.code)]) : new Set([...picked].filter((c) => !shown.some((r) => r.code === c))))} />
              </th>
              <th className="px-3 py-3">Home</th>
              <th className="px-3 py-3">Terrace</th>
              <th className="px-3 py-3">Plan</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Price</th>
              <th className="px-3 py-3">Last change</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const v = value(r);
              const dirty = changed.includes(r.code);
              const t = MAGNOLIA_TYPES[r.type];
              const o = saved[r.code];
              return (
                <tr key={r.code} className={cn("border-b border-line/60 last:border-0", dirty && "bg-accent-500/5")} data-price-row={r.home}>
                  <td className="px-3 py-2">
                    <input type="checkbox" aria-label={`Select home ${r.home}`} checked={picked.has(r.code)} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.code); else n.delete(r.code); return n; })} />
                  </td>
                  <td className="px-3 py-2 font-semibold text-ink-900">Home {r.home}{dirty && <span className="ml-1.5 text-[10px] font-semibold uppercase text-accent-300">edited</span>}</td>
                  <td className="px-3 py-2 text-ink-600">{r.terrace}</td>
                  <td className="px-3 py-2 text-ink-600">{t.name} · {t.bedrooms} bed</td>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <i className={cn("h-2 w-2 shrink-0 rounded-full", DOT[v.status])} />
                      <select value={v.status} disabled={!isAdmin} onChange={(e) => set([r.code], { status: e.target.value as UnitStatus })} className="rounded-md border border-line bg-surface px-2 py-1 capitalize text-ink-800 disabled:opacity-60" aria-label={`Status of home ${r.home}`}>
                        {STATUS.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      disabled={!isAdmin}
                      value={v.price ?? ""}
                      placeholder="On request (USD)"
                      onChange={(e) => set([r.code], { price: e.target.value === "" ? null : Number(e.target.value) })}
                      className="w-36 rounded-md border border-line bg-surface px-2 py-1 tabular-nums text-ink-800 placeholder:text-ink-400 disabled:opacity-60"
                      aria-label={`Price of home ${r.home}`}
                    />
                  </td>
                  <td className="px-3 py-2 text-[11px] text-ink-500">{o?.updatedAt ? `${new Date(o.updatedAt).toLocaleDateString()} · ${o.by ?? ""}` : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* save bar */}
      {(changed.length > 0 || msg) && (
        <div className="fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-panel bg-surface/97 px-4 py-3 shadow-lift ring-1 ring-line backdrop-blur" data-save-bar>
          {msg ? (
            <p className={cn("flex items-center gap-2 text-[13px]", msg.ok ? "text-available" : "text-sold")}>
              {msg.ok && <CheckCircle2 className="h-4 w-4" />} {msg.text}
            </p>
          ) : (
            <p className="text-[13px] text-ink-700"><b>{changed.length}</b> unsaved change{changed.length === 1 ? "" : "s"}</p>
          )}
          <div className="flex gap-2">
            {changed.length > 0 && (
              <>
                <button onClick={() => setDraft({})} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] font-semibold text-ink-600 hover:text-ink-900"><Undo2 className="h-4 w-4" /> Undo</button>
                <button onClick={() => void save()} disabled={busy || !isAdmin} className="inline-flex items-center gap-1.5 rounded-full bg-accent-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-accent-700 disabled:opacity-50" data-save>
                  {busy ? <Loader className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save changes
                </button>
              </>
            )}
            {msg && changed.length === 0 && <button onClick={() => setMsg(null)} className="rounded-full px-3 py-2 text-[13px] text-ink-500">OK</button>}
          </div>
        </div>
      )}
      <p className="mt-4 text-[12px] text-ink-500">Prices in US dollars (Magnolia Trace is in Louisiana). The app shows them in PKR or USD, whichever the viewer picks. Empty price = “Price on request”.</p>
    </div>
  );
}

function BulkPrice({ onSet }: { onSet: (p: number | null) => void }) {
  const [v, setV] = useState("");
  return (
    <span className="flex items-center gap-1">
      <input value={v} onChange={(e) => setV(e.target.value.replace(/[^\d]/g, ""))} placeholder="Price" className="w-24 rounded-md border border-line bg-surface px-2 py-1 text-ink-800" aria-label="Price for selected homes" />
      <button onClick={() => onSet(v === "" ? null : Number(v))} className="rounded-full bg-surface px-2.5 py-1 ring-1 ring-line hover:ring-accent-500">Set price</button>
    </span>
  );
}
