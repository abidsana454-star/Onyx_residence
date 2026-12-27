"use client";

import { useCallback, useEffect, useState } from "react";
import { Inbox, Loader, LogOut, Mail, MessageCircle, Phone, RefreshCw } from "lucide-react";
import { apiFetch, logout, useSession } from "@/lib/auth";
import { useNavigate } from "@/lib/router";
import { cn } from "@/utils/cn";

type Lead = { id: string; name: string; phone: string; email: string | null; message: string | null; unitCode: string | null; source: string; status: Status; createdAt: string };
type Status = "NEW" | "CONTACTED" | "WON" | "LOST";
const STATUSES: Status[] = ["NEW", "CONTACTED", "WON", "LOST"];
const TONE: Record<Status, string> = { NEW: "bg-accent-500/15 text-accent-300", CONTACTED: "bg-reserved-soft text-reserved", WON: "bg-available-soft text-available", LOST: "bg-sold-soft text-sold" };

/** Lead inbox (admin). Only this organisation's leads come back from the API. */
export default function LeadsPage() {
  const { user } = useSession();
  const navigate = useNavigate();
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Status | "ALL">("ALL");

  const load = useCallback(async () => {
    setError(null);
    const res = await apiFetch("/api/admin/leads?limit=200");
    if (res.ok) setLeads((await res.json()).leads);
    else setError(res.status === 403 ? "Your role cannot see leads." : `Could not load leads (${res.status}).`);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (id: string, status: Status) => {
    setLeads((l) => l?.map((x) => (x.id === id ? { ...x, status } : x)) ?? null);
    const res = await apiFetch(`/api/admin/leads/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
    if (!res.ok) void load();
  };

  const shown = (leads ?? []).filter((l) => filter === "ALL" || l.status === filter);
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-300">Admin</p>
          <h1 className="mt-1 font-serif text-[34px] font-medium text-ink-950">Leads</h1>
          <p className="text-[13px] text-ink-600">
            Signed in as <span className="font-semibold text-ink-900">{user?.email}</span> · {user?.role?.replace("_", " ").toLowerCase()}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-[13px] font-semibold text-ink-800 hover:border-ink-300">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button
            onClick={async () => {
              await logout();
              navigate("/login", { replace: true });
            }}
            className="inline-flex items-center gap-2 rounded-full bg-white/5 px-4 py-2 text-[13px] font-semibold text-ink-800 hover:bg-white/10"
          >
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(["ALL", ...STATUSES] as const).map((s) => (
          <button key={s} onClick={() => setFilter(s)} className={cn("rounded-full border px-3 py-1.5 text-[12px] font-semibold", filter === s ? "border-accent-500 bg-accent-600 text-white" : "border-line text-ink-600 hover:border-ink-300")}>
            {s === "ALL" ? "All" : s[0] + s.slice(1).toLowerCase()} <span className="opacity-60">{s === "ALL" ? leads?.length ?? 0 : leads?.filter((l) => l.status === s).length ?? 0}</span>
          </button>
        ))}
      </div>

      {error && <p className="rounded-xl border border-sold/30 bg-sold-soft px-4 py-3 text-[13px] text-sold">{error}</p>}
      {!leads && !error && (
        <p className="flex items-center gap-2 text-[13px] text-ink-500">
          <Loader className="h-4 w-4 animate-spin" /> Loading…
        </p>
      )}
      {leads && !shown.length && (
        <div className="flex flex-col items-center gap-2 rounded-panel border border-dashed border-line py-16 text-center">
          <Inbox className="h-8 w-8 text-ink-500" />
          <p className="text-[14px] text-ink-600">No leads yet. Enquiries from the website appear here.</p>
        </div>
      )}
      <ul className="space-y-2">
        {shown.map((l) => (
          <li key={l.id} className="rounded-card border border-white/[0.07] bg-gradient-to-br from-white/[0.05] to-white/[0.01] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-[17px] font-semibold text-ink-950">{l.name}</p>
                  {l.unitCode && <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-ink-700">{l.unitCode}</span>}
                  <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold", TONE[l.status])}>{l.status}</span>
                </div>
                <p className="mt-1 text-[12px] text-ink-500">
                  {new Date(l.createdAt).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" })} · {l.source}
                </p>
                {l.message && <p className="mt-2 max-w-2xl text-[14px] text-ink-700">{l.message}</p>}
                <div className="mt-3 flex flex-wrap gap-2 text-[13px]">
                  <a href={`tel:${l.phone}`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 font-semibold text-ink-800 hover:border-ink-300"><Phone className="h-3.5 w-3.5" />{l.phone}</a>
                  <a href={`https://wa.me/${l.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 font-semibold text-available hover:border-ink-300"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a>
                  {l.email && <a href={`mailto:${l.email}`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 font-semibold text-ink-800 hover:border-ink-300"><Mail className="h-3.5 w-3.5" />{l.email}</a>}
                </div>
              </div>
              <select value={l.status} onChange={(e) => void setStatus(l.id, e.target.value as Status)} className="h-9 shrink-0 rounded-full border border-line bg-white/5 px-3 text-[12px] font-semibold text-ink-900 focus:border-accent-500 focus:outline-none">
                {STATUSES.map((s) => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
              </select>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
