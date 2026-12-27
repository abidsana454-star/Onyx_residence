"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Inbox, Mail, MessageCircle, Phone, RefreshCw, Search, Send, Trash2, X } from "lucide-react";
import { AdminPage, useAdmin } from "@/components/admin/AdminShell";
import { Badge, Button, EmptyState, Input, Notice, PageHeader, Select, Spinner, inputCls } from "@/components/admin/ui";
import { api, download, isAdminRole, send, timeAgo, type Lead, type LeadNote, type LeadStatus } from "@/lib/adminApi";
import { cn } from "@/utils/cn";

type Resp = { leads: Lead[]; total: number; page: number; pages: number; counts: Record<LeadStatus, number>; projects: { id: string; name: string }[]; agents: { id: string; name: string; role: string }[]; sources: string[] };
const STATUSES: LeadStatus[] = ["NEW", "CONTACTED", "WON", "LOST"];
const LABEL: Record<LeadStatus, string> = { NEW: "New", CONTACTED: "Contacted", WON: "Won", LOST: "Lost" };
const TONE: Record<LeadStatus, "accent" | "reserved" | "available" | "sold"> = { NEW: "accent", CONTACTED: "reserved", WON: "available", LOST: "sold" };

/**
 * Leads inbox (roadmap week 26): filter by status / project / agent / source / date / search, change status,
 * assign an agent, keep notes, export what you see as CSV or Excel.
 */
export default function LeadsInboxPage() {
  const { user } = useAdmin();
  const admin = isAdminRole(user?.role);
  const [data, setData] = useState<Resp | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<LeadStatus | "">("");
  const [projectId, setProjectId] = useState("");
  const [assignee, setAssignee] = useState("");
  const [source, setSource] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [status, projectId, assignee, source, from, to, query]);

  const qs = useCallback(() => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (projectId) p.set("projectId", projectId);
    if (assignee) p.set("assignee", assignee);
    if (source) p.set("source", source);
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (query) p.set("q", query);
    return p;
  }, [status, projectId, assignee, source, from, to, query]);

  const load = useCallback(async () => {
    const p = qs();
    p.set("page", String(page));
    p.set("limit", "50");
    const r = await api<Resp>(`/api/admin/leads?${p}`);
    if (!r.ok) return setError(r.message);
    setError(null);
    setData(r.data);
  }, [qs, page]);
  useEffect(() => {
    void load();
  }, [load]);

  const exportAs = async (format: "csv" | "xlsx") => {
    const p = qs();
    p.set("format", format);
    const r = await download(`/api/admin/leads/export?${p}`, `leads.${format}`);
    if (!r.ok) setError(r.message ?? "Download failed");
  };
  const patchLead = async (id: string, body: Record<string, unknown>) => {
    const r = await send<{ lead: Lead }>(`/api/admin/leads/${id}`, "PATCH", body);
    if (!r.ok) {
      setError(r.message);
      return null;
    }
    setData((d) => (d ? { ...d, leads: d.leads.map((l) => (l.id === id ? r.data.lead : l)) } : d));
    return r.data.lead;
  };

  const filtersOn = !!(status || projectId || assignee || source || from || to || query);
  const lead = data?.leads.find((l) => l.id === open) ?? null;

  return (
    <AdminPage wide>
      <PageHeader
        eyebrow="Sales"
        title="Leads"
        description="Every enquiry from the website. Change the status as you work it, assign it to an agent and keep notes for the team."
        actions={
          <>
            <Button variant="ghost" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void load()}>Refresh</Button>
            <Button icon={<Download className="h-4 w-4" />} onClick={() => void exportAs("csv")} data-export-csv>CSV</Button>
            <Button icon={<Download className="h-4 w-4" />} onClick={() => void exportAs("xlsx")} data-export-xlsx>Excel</Button>
          </>
        }
      />
      {error && <Notice tone="error" className="mb-4">{error}</Notice>}

      {data && (
        <div className="mb-3 flex flex-wrap gap-2" data-lead-chips>
          <button onClick={() => setStatus("")} className={cn("rounded-full px-3 py-1.5 text-[12px] font-semibold ring-1", !status ? "bg-accent-100 text-ink-950 ring-accent-200" : "text-ink-600 ring-line hover:text-ink-900")}>
            All <span className="tabular-nums">{STATUSES.reduce((s, x) => s + data.counts[x], 0)}</span>
          </button>
          {STATUSES.map((s) => (
            <button key={s} onClick={() => setStatus(status === s ? "" : s)} className={cn("rounded-full px-3 py-1.5 text-[12px] font-semibold ring-1", status === s ? "bg-accent-100 text-ink-950 ring-accent-200" : "text-ink-600 ring-line hover:text-ink-900")} data-lead-status-chip={s}>
              {LABEL[s]} <span className="tabular-nums">{data.counts[s]}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2" data-lead-filters>
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone, unit…" className="pl-9" aria-label="Search leads" data-lead-search />
        </div>
        {data && data.projects.length > 1 && (
          <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-auto" aria-label="Project">
            <option value="">All projects</option>
            {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        )}
        <Select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="w-auto" aria-label="Assigned to" data-lead-assignee-filter>
          <option value="">Everyone</option>
          <option value="me">Assigned to me</option>
          <option value="none">Not assigned</option>
          {data?.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
        {data && data.sources.length > 1 && (
          <Select value={source} onChange={(e) => setSource(e.target.value)} className="w-auto" aria-label="Source">
            <option value="">All sources</option>
            {data.sources.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        )}
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={cn(inputCls, "w-auto")} aria-label="From date" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={cn(inputCls, "w-auto")} aria-label="To date" />
        {filtersOn && <Button variant="ghost" size="sm" icon={<X className="h-3.5 w-3.5" />} onClick={() => (setStatus(""), setProjectId(""), setAssignee(""), setSource(""), setFrom(""), setTo(""), setQ(""))}>Clear</Button>}
      </div>

      <div className="overflow-x-auto rounded-panel border border-line bg-surface shadow-soft">
        <table className="w-full min-w-[860px] text-[13px]" data-leads>
          <thead className="text-left text-[11px] uppercase tracking-[0.1em] text-ink-500">
            <tr className="border-b border-line"><th className="px-4 py-3">Lead</th><th className="px-3 py-3">Project · unit</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Assigned to</th><th className="px-3 py-3">Notes</th><th className="px-3 py-3">Received</th></tr>
          </thead>
          <tbody>
            {!data ? (
              <tr><td colSpan={6}><Spinner /></td></tr>
            ) : data.leads.length === 0 ? (
              <tr><td colSpan={6}><EmptyState icon={<Inbox className="h-5 w-5" />} title={filtersOn ? "No leads match" : "No leads yet"}>{filtersOn ? "Try other filters." : "Enquiries from the website appear here."}</EmptyState></td></tr>
            ) : (
              data.leads.map((l) => (
                <tr key={l.id} className={cn("cursor-pointer border-b border-line/60 last:border-0 hover:bg-canvas/40", open === l.id && "bg-accent-500/[0.06]")} onClick={() => setOpen(l.id)} data-lead={l.name}>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-ink-900">{l.name}</p>
                    <p className="text-[12px] text-ink-500">{l.phone}{l.email ? ` · ${l.email}` : ""}</p>
                  </td>
                  <td className="px-3 py-2.5 text-ink-700">{l.projectName}{l.unitCode && <Badge tone="accent" className="ml-1.5">{l.unitCode}</Badge>}</td>
                  <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                    <select value={l.status} onChange={(e) => void patchLead(l.id, { status: e.target.value })} aria-label={`Status of ${l.name}`} className="h-8 rounded-lg border border-line bg-canvas/60 px-2 text-[12px] font-semibold text-ink-800" data-lead-status>
                      {STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2.5 text-ink-700">{l.assigneeName ?? <span className="text-ink-400">—</span>}</td>
                  <td className="px-3 py-2.5 tabular-nums text-ink-600">{l.noteCount || ""}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-[12px] text-ink-500" title={new Date(l.createdAt).toLocaleString()}>{timeAgo(l.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {data && data.total > 0 && (
        <div className="mt-3 flex items-center justify-between text-[13px] text-ink-600">
          <p>{data.total} lead{data.total === 1 ? "" : "s"}</p>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setPage(page - 1)} disabled={data.page <= 1} aria-label="Previous page" icon={<ChevronLeft className="h-4 w-4" />} />
            <span className="tabular-nums">{data.page} / {data.pages}</span>
            <Button size="sm" onClick={() => setPage(page + 1)} disabled={data.page >= data.pages} aria-label="Next page" icon={<ChevronRight className="h-4 w-4" />} />
          </div>
        </div>
      )}

      {lead && data && <LeadDrawer lead={lead} agents={data.agents} admin={admin} me={user?.sub ?? ""} onClose={() => setOpen(null)} onPatch={patchLead} onNote={() => void load()} />}
    </AdminPage>
  );
}

function LeadDrawer({ lead, agents, admin, me, onClose, onPatch, onNote }: { lead: Lead; agents: Resp["agents"]; admin: boolean; me: string; onClose: () => void; onPatch: (id: string, b: Record<string, unknown>) => Promise<Lead | null>; onNote: () => void }) {
  const [notes, setNotes] = useState<LeadNote[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => {
    setNotes(null);
    setConfirmDelete(false);
    void api<{ notes: LeadNote[] }>(`/api/admin/leads/${lead.id}`).then((r) => r.ok && setNotes(r.data.notes));
  }, [lead.id]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setErr(null);
    const r = await send<{ note: LeadNote }>(`/api/admin/leads/${lead.id}/notes`, "POST", { text });
    setBusy(false);
    if (!r.ok) return setErr(r.message);
    setNotes((n) => [...(n ?? []), r.data.note]);
    setText("");
    onNote();
  };
  /** P11 privacy: the buyer asked us to delete their data — removes the lead and its notes for good (admins only). */
  const deleteLead = async () => {
    setBusy(true);
    setErr(null);
    const r = await send<void>(`/api/admin/leads/${lead.id}`, "DELETE");
    setBusy(false);
    if (!r.ok) return setErr(r.message);
    onClose();
    onNote();
  };
  const wa = `https://wa.me/${lead.phone.replace(/\D/g, "")}`;
  return (
    <div className="fixed inset-0 z-[80] flex justify-end" role="dialog" aria-modal="true" aria-label={`Lead ${lead.name}`}>
      <div className="absolute inset-0 animate-fade-in bg-black/50" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-[460px] animate-slide-in-right flex-col bg-surface shadow-lift" data-lead-drawer>
        <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-[18px] font-semibold text-ink-900">{lead.name} <Badge tone={TONE[lead.status]}>{LABEL[lead.status]}</Badge></h2>
            <p className="text-[12px] text-ink-500">{lead.projectName}{lead.unitCode ? ` · unit ${lead.unitCode}` : ""} · {new Date(lead.createdAt).toLocaleString()}</p>
          </div>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-ink-500 hover:bg-ink-50" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap gap-2">
            <a href={`tel:${lead.phone}`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink-800 hover:border-ink-300"><Phone className="h-3.5 w-3.5" />{lead.phone}</a>
            <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink-800 hover:border-ink-300"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a>
            {lead.email && <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink-800 hover:border-ink-300"><Mail className="h-3.5 w-3.5" />E-mail</a>}
          </div>
          {lead.message && <p className="whitespace-pre-wrap rounded-xl bg-canvas/50 px-4 py-3 text-[13px] text-ink-800 ring-1 ring-line">{lead.message}</p>}
          <div className="grid grid-cols-2 gap-3">
            <label className="text-[12px] font-semibold text-ink-600">Status
              <select value={lead.status} onChange={(e) => void onPatch(lead.id, { status: e.target.value })} className={cn(inputCls, "mt-1.5")} data-drawer-status>
                {STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
              </select>
            </label>
            <label className="text-[12px] font-semibold text-ink-600">Assigned to
              {admin ? (
                <select value={lead.assigneeId ?? ""} onChange={(e) => void onPatch(lead.id, { assigneeId: e.target.value || null })} className={cn(inputCls, "mt-1.5")} data-drawer-assignee>
                  <option value="">Nobody</option>
                  {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              ) : !lead.assigneeId ? (
                <Button className="mt-1.5 w-full" onClick={() => void onPatch(lead.id, { assigneeId: me })}>Take this lead</Button>
              ) : (
                <p className="mt-3 text-[13px] font-normal text-ink-800">{lead.assigneeName}{lead.assigneeId === me && <button onClick={() => void onPatch(lead.id, { assigneeId: null })} className="ml-2 text-[12px] text-accent-300 underline">give back</button>}</p>
              )}
            </label>
          </div>
          <div>
            <p className="mb-2 text-[12px] font-semibold text-ink-600">Notes</p>
            {!notes ? <Spinner /> : notes.length === 0 ? <p className="text-[13px] text-ink-500">No notes yet.</p> : (
              <ol className="space-y-2" data-notes>
                {notes.map((n) => (
                  <li key={n.id} className="rounded-xl bg-canvas/50 px-3.5 py-2.5 ring-1 ring-line">
                    <p className="whitespace-pre-wrap text-[13px] text-ink-800">{n.text}</p>
                    <p className="mt-1 text-[11px] text-ink-500">{n.authorName} · {timeAgo(n.createdAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
        <form onSubmit={addNote} className="border-t border-line px-6 py-4" data-note-form>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} placeholder="Add a note — e.g. Called, visit on Saturday 11:00" className={cn(inputCls, "h-auto py-2")} aria-label="New note" />
          {err && <p className="mt-1 text-[12px] text-sold">{err}</p>}
          <div className="mt-2 flex items-center justify-between gap-2">
            {admin ? (
              confirmDelete ? (
                <span className="flex items-center gap-2 text-[12px] text-sold" data-delete-confirm>
                  Delete name, phone, e-mail and notes for good?
                  <button type="button" onClick={() => void deleteLead()} className="rounded-full bg-sold px-3 py-1 font-semibold text-white" data-delete-yes>Delete</button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="font-semibold text-ink-600 underline">Keep</button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-500 hover:text-sold" title="Use when the buyer asks you to delete their data" data-delete-lead>
                  <Trash2 className="h-3.5 w-3.5" /> Delete on request
                </button>
              )
            ) : <span />}
            <Button type="submit" variant="primary" busy={busy} disabled={!text.trim()} icon={<Send className="h-4 w-4" />}>Add note</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
