"use client";

import { useCountUp } from "@/lib/useCountUp";
import { useEffect, useState } from "react";
import { ArrowRight, FileSpreadsheet, History, Inbox, Layers, LayoutGrid, Settings2, Shapes, Users } from "lucide-react";
import { Link } from "@/lib/router";
import { AdminPage, useAdmin } from "@/components/admin/AdminShell";
import { Badge, Card, PageHeader, ProjectPicker, STATUS_DOT } from "@/components/admin/ui";
import { api, isAdminRole, timeAgo, useAdminProjects, type AuditEntry, type UnitPage } from "@/lib/adminApi";
import { cn } from "@/utils/cn";

/** Admin home: the numbers that matter today + shortcuts + latest changes. */
export default function OverviewPage() {
  const { user } = useAdmin();
  const { projects, selected, project, choose } = useAdminProjects();
  const [units, setUnits] = useState<UnitPage | null>(null);
  const [leads, setLeads] = useState<{ total: number; fresh: number } | null>(null);
  const [activity, setActivity] = useState<AuditEntry[] | null>(null);
  const admin = isAdminRole(user?.role);

  useEffect(() => {
    if (!selected) return;
    void api<UnitPage>(`/api/admin/projects/${selected}/units?pageSize=25`).then((r) => r.ok && setUnits(r.data));
  }, [selected]);
  useEffect(() => {
    void api<{ leads: { status: string }[] }>("/api/admin/leads?limit=200").then((r) => r.ok && setLeads({ total: r.data.leads.length, fresh: r.data.leads.filter((l) => l.status === "NEW").length }));
    if (admin) void api<{ entries: AuditEntry[] }>("/api/admin/audit?limit=8").then((r) => r.ok && setActivity(r.data.entries));
  }, [admin]);

  const c = units?.counts;
  const total = c ? c.available + c.reserved + c.sold : 0;
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const first = (user?.name ?? "").split(" ")[0];

  const shortcuts = [
    { to: "/admin/units", label: "Edit units", body: "Status, price and area — inline", icon: LayoutGrid },
    ...(admin
      ? [
          { to: "/admin/import", label: "Import Excel", body: "Upload, preview, confirm", icon: FileSpreadsheet },
          { to: "/admin/unit-types", label: "Unit types", body: "Plans and images per type", icon: Shapes },
          { to: "/admin/structure", label: "Structure", body: "Sections and floors", icon: Layers },
          { to: "/admin/settings", label: "Project settings", body: "Link, currency, prices, contact", icon: Settings2 },
          { to: "/admin/team", label: "Invite your team", body: "Send an invite by e-mail", icon: Users },
        ]
      : []),
    { to: "/admin/leads", label: "Leads", body: "Enquiries from the website", icon: Inbox },
  ];

  return (
    <AdminPage>
      <PageHeader
        eyebrow={user?.organizationName ?? "Admin"}
        title={first ? `Good to see you, ${first}` : "Overview"}
        description="Everything about your projects in one place. Changes you save here show on the website within a minute."
        actions={projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />}
      />

      <div className="anim-kids grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-overview-stats>
        <Stat label="Units" value={units ? total.toLocaleString() : "…"} hint={project?.name ?? ""} />
        {(["available", "reserved", "sold"] as const).map((s) => (
          <Stat key={s} label={s[0].toUpperCase() + s.slice(1)} value={c ? c[s].toLocaleString() : "…"} hint={c ? `${pct(c[s])}% of units` : ""} dot={STATUS_DOT[s]} bar={c ? pct(c[s]) : 0} />
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Shortcuts" bodyClassName="p-3">
          <ul className="anim-kids anim-late grid gap-2 sm:grid-cols-2">
            {shortcuts.map(({ to, label, body, icon: Icon }, k) => (
              <li key={to} style={{ ["--i" as string]: k }}>
                <Link to={to} className="group flex items-center gap-3 rounded-xl border border-transparent px-3 py-3 transition-colors hover:border-line hover:bg-canvas/50">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-50 text-accent-400">
                    <Icon className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold text-ink-900">{label}</span>
                    <span className="block truncate text-[12px] text-ink-500">{body}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-accent-400" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <div className="anim-kids space-y-6">
          <Card title="Leads" icon={<Inbox className="h-4 w-4 text-accent-400" />} actions={<Link to="/admin/leads" className="text-[12px] font-semibold text-accent-300 hover:underline">Open inbox</Link>}>
            <p className="text-[32px] font-semibold leading-none text-ink-900"><CountUp value={leads ? String(leads.fresh) : "…"} /></p>
            <p className="mt-1 text-[13px] text-ink-500">new enquiries waiting{leads ? ` · ${leads.total} in total` : ""}</p>
          </Card>
          {admin && (
            <Card title="Latest changes" icon={<History className="h-4 w-4 text-accent-400" />} actions={<Link to="/admin/audit" className="text-[12px] font-semibold text-accent-300 hover:underline">Audit log</Link>} bodyClassName="p-0">
              {!activity ? (
                <p className="px-5 py-4 text-[13px] text-ink-500">Loading…</p>
              ) : activity.length === 0 ? (
                <p className="px-5 py-4 text-[13px] text-ink-500">No changes yet.</p>
              ) : (
                <ul className="anim-kids anim-late divide-y divide-line">
                  {activity.map((a, k) => (
                    <li key={a.id} className="px-5 py-3" style={{ ["--i" as string]: k }}>
                      <p className="line-clamp-2 text-[13px] text-ink-800">{a.summary}</p>
                      <p className="mt-0.5 text-[11px] text-ink-500">
                        {a.actorName ?? a.actorEmail} · {timeAgo(a.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      </div>
      {project?.showPrices === false && (
        <p className="mt-6 text-[12px] text-ink-500">
          <Badge tone="reserved">Prices hidden</Badge> <span className="ml-1">Buyers see “Price on request” for {project.name}. Change it in Project settings.</span>
        </p>
      )}
    </AdminPage>
  );
}

function Stat({ label, value, hint, dot, bar }: { label: string; value: string; hint?: string; dot?: string; bar?: number }) {
  return (
    <div className="rounded-panel border border-line bg-surface p-5 shadow-soft">
      <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-500">
        {dot && <i className={cn("h-2 w-2 rounded-full", dot)} />}
        {label}
      </p>
      <p className="mt-2 text-[30px] font-semibold leading-none tabular-nums text-ink-900">
        <CountUp value={value} />
      </p>
      <p className="mt-1.5 truncate text-[12px] text-ink-500">{hint || " "}</p>
      {bar !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-100">
          <div className={cn("anim-grow h-full rounded-full transition-all duration-700", dot)} style={{ width: `${bar}%` }} />
        </div>
      )}
    </div>
  );
}

/** A number that counts up when it first appears (e.g. "673" or "12"). */
function CountUp({ value }: { value: string }) {
  return <>{useCountUp(value)}</>;
}
