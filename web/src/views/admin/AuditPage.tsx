"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, History, Search } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, Card, EmptyState, Input, Notice, PageHeader, RoleGate, Select, Spinner } from "@/components/admin/ui";
import { api, timeAgo, type AuditEntry } from "@/lib/adminApi";
import { cn } from "@/utils/cn";

type Resp = { entries: AuditEntry[]; next: string | null; actions: Record<string, string> };
const TONE: Record<string, "available" | "reserved" | "sold" | "accent" | "neutral"> = {
  "units.update": "accent", "units.import": "accent", "prices.update": "accent",
  "user.invite": "reserved", "invite.accept": "available", "user.add": "available", "org.create": "available",
  "user.remove": "sold", "project.delete": "sold", "unittype.delete": "sold", "invite.revoke": "sold",
};

/** Audit log (roadmap week 23): who changed what and when — newest first, filter by action, search, load more. */
export default function AuditPage() {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [actions, setActions] = useState<Record<string, string>>({});
  const [next, setNext] = useState<string | null>(null);
  const [action, setAction] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const fetchPage = useCallback(
    async (before?: string) => {
      const qs = new URLSearchParams({ limit: "50" });
      if (action) qs.set("action", action);
      if (query) qs.set("q", query);
      if (before) qs.set("before", before);
      return api<Resp>(`/api/admin/audit?${qs}`);
    },
    [action, query]
  );
  useEffect(() => {
    setEntries(null);
    void fetchPage().then((r) => {
      if (!r.ok) return setError(r.message);
      setError(null);
      setEntries(r.data.entries);
      setNext(r.data.next);
      setActions(r.data.actions);
    });
  }, [fetchPage]);

  const loadMore = async () => {
    if (!next) return;
    setMore(true);
    const r = await fetchPage(next);
    setMore(false);
    if (!r.ok) return setError(r.message);
    setEntries((e) => [...(e ?? []), ...r.data.entries]);
    setNext(r.data.next);
  };

  // group by day
  const days: { day: string; items: AuditEntry[] }[] = [];
  for (const e of entries ?? []) {
    const day = new Date(e.createdAt).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    if (days[days.length - 1]?.day !== day) days.push({ day, items: [] });
    days[days.length - 1].items.push(e);
  }

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader eyebrow="Company" title="Audit log" description="Every change made in the admin panel: who did it, what changed, and when. Entries can't be edited or deleted." />
        <div className="mb-4 flex flex-wrap gap-2" data-audit-filters>
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search — unit code, e-mail, project…" className="pl-9" aria-label="Search the audit log" data-audit-search />
          </div>
          <Select value={action} onChange={(e) => setAction(e.target.value)} className="w-auto" aria-label="Action" data-audit-action>
            <option value="">All actions</option>
            {Object.entries(actions).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </div>
        {error && <Notice tone="error" className="mb-4">{error}</Notice>}
        {!entries ? (
          <Spinner />
        ) : entries.length === 0 ? (
          <Card><EmptyState icon={<History className="h-5 w-5" />} title={query || action ? "Nothing matches" : "No changes recorded yet"}>{query || action ? "Try another search or action." : "Changes appear here as soon as someone edits something."}</EmptyState></Card>
        ) : (
          <div className="space-y-6" data-audit>
            {days.map((d) => (
              <section key={d.day}>
                <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-500">{d.day}</h2>
                <ol className="overflow-hidden rounded-panel border border-line bg-surface shadow-soft">
                  {d.items.map((e) => {
                    const hasDetails = !!e.details && Object.keys(e.details).length > 0;
                    return (
                      <li key={e.id} className="border-b border-line/60 last:border-0" data-audit-entry={e.action}>
                        <div className="flex items-start gap-3 px-5 py-3">
                          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-100 text-[12px] font-bold uppercase text-accent-300" title={e.actorEmail}>{(e.actorName ?? e.actorEmail).slice(0, 1)}</span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13.5px] leading-snug text-ink-900">{e.summary}</p>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-500">
                              <Badge tone={TONE[e.action] ?? "neutral"}>{actions[e.action] ?? e.action}</Badge>
                              <span>{e.actorName ?? e.actorEmail}{e.actorName && <span className="text-ink-400"> · {e.actorEmail}</span>}</span>
                              <span title={new Date(e.createdAt).toLocaleString()}>· {new Date(e.createdAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })} ({timeAgo(e.createdAt)})</span>
                            </p>
                          </div>
                          {hasDetails && (
                            <button onClick={() => setOpen(open === e.id ? null : e.id)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-ink-50" aria-expanded={open === e.id} aria-label="Show details">
                              <ChevronDown className={cn("h-4 w-4 transition-transform", open === e.id && "rotate-180")} />
                            </button>
                          )}
                        </div>
                        {open === e.id && hasDetails && <Details details={e.details!} />}
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
            {next && (
              <div className="flex justify-center">
                <Button onClick={() => void loadMore()} busy={more} data-audit-more>Load older entries</Button>
              </div>
            )}
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}

function Details({ details }: { details: Record<string, unknown> }) {
  const changes = Array.isArray(details.changes) ? (details.changes as { text: string }[]) : null;
  return (
    <div className="border-t border-line bg-canvas/40 px-5 py-3 pl-16 text-[12px] text-ink-600">
      {changes ? (
        <ul className="space-y-0.5">{changes.slice(0, 200).map((c, i) => <li key={i}>• {c.text}</li>)}</ul>
      ) : (
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] text-ink-600">{JSON.stringify(details, null, 2)}</pre>
      )}
    </div>
  );
}
