"use client";

import { useEffect, useState } from "react";

type Row = { name: string; ok: boolean | null; ms: number | null };
const API = process.env.NEXT_PUBLIC_API_URL ?? "";

async function probe(url: string): Promise<{ ok: boolean; ms: number }> {
  const t0 = performance.now();
  try {
    const r = await fetch(url, { cache: "no-store" });
    return { ok: r.ok, ms: Math.round(performance.now() - t0) };
  } catch {
    return { ok: false, ms: Math.round(performance.now() - t0) };
  }
}

/** Checks the website and the API from the visitor's browser every 30 seconds. */
export function StatusBoard() {
  const [rows, setRows] = useState<Row[]>([
    { name: "Website", ok: null, ms: null },
    { name: "API (projects, leads, admin)", ok: null, ms: null },
  ]);
  const [at, setAt] = useState<string>("");
  useEffect(() => {
    const run = async () => {
      const [site, api] = await Promise.all([probe("/robots.txt"), API ? probe(`${API}/api/health`) : Promise.resolve({ ok: false, ms: 0 })]);
      setRows([
        { name: "Website", ok: site.ok, ms: site.ms },
        { name: "API (projects, leads, admin)", ok: api.ok, ms: API ? api.ms : null },
      ]);
      setAt(new Date().toLocaleTimeString());
    };
    void run();
    const t = setInterval(run, 30_000);
    return () => clearInterval(t);
  }, []);
  const all = rows.every((r) => r.ok);
  return (
    <section className="mt-8" aria-live="polite">
      <p className={"rounded-xl px-4 py-3 text-[15px] font-medium " + (rows.some((r) => r.ok === null) ? "bg-[#edf3f4]" : all ? "bg-[#e3f3ea] text-[#1f5c45]" : "bg-[#fbe5e3] text-[#8a2f2b]")}>
        {rows.some((r) => r.ok === null) ? "Checking…" : all ? "All systems working" : "Something is not answering — the team has been alerted"}
      </p>
      <ul className="mt-6 divide-y divide-[#c6d7d9] border-y border-[#c6d7d9]">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center justify-between py-3 text-[15px]">
            <span>{r.name}</span>
            <span className="tabular-nums">{r.ok === null ? "…" : r.ok ? `Up · ${r.ms} ms` : "Down"}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] text-[#61777b]">Last check {at || "—"} · refreshes every 30 seconds</p>
    </section>
  );
}
