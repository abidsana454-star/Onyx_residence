"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Input, Notice, PageHeader, RoleGate, Spinner } from "@/components/admin/ui";
import { api, timeAgo } from "@/lib/adminApi";
import { formatBytes } from "@/lib/site";
import { cn } from "@/utils/cn";

type Row = {
  id: string; name: string; slug: string; city: string | null; organization: string | null; published: boolean; visibility: "PUBLIC" | "PRIVATE";
  urls: string[]; subdomain: string | null; domains: { host: string; status: string }[]; intro: boolean; embed: boolean;
  units: number; available: number; sold: number; leads: number; leads30: number; storageBytes: number; files: number; frames: number; updatedAt: string;
};
type Index = { projects: Row[]; totals: { projects: number; published: number; units: number; leads: number; storageBytes: number }; root: string };
type Sort = "name" | "units" | "leads" | "storageBytes" | "updatedAt";

/** Projects index (P8 week 28): every project of every client in one list — for the Onyx team only. */
export default function ProjectsIndexPage() {
  const [d, setD] = useState<Index | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  useEffect(() => void api<Index>("/api/admin/projects-index").then((r) => (r.ok ? setD(r.data) : setErr(r.message))), []);

  const rows = useMemo(() => {
    if (!d) return [];
    const t = q.trim().toLowerCase();
    const list = d.projects.filter((p) => !t || [p.name, p.slug, p.city, p.organization, ...p.urls].some((x) => x?.toLowerCase().includes(t)));
    return [...list].sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "updatedAt" ? b.updatedAt.localeCompare(a.updatedAt) : (b[sort] as number) - (a[sort] as number)));
  }, [d, q, sort]);
  const th = (k: Sort, label: string, right = false) => (
    <th className={cn("px-3 py-2.5", right && "text-right")}>
      <button type="button" onClick={() => setSort(k)} className={cn("uppercase tracking-[0.08em]", sort === k ? "text-ink-900" : "hover:text-ink-700")} data-sort={k}>{label}{sort === k ? " ↓" : ""}</button>
    </th>
  );

  return (
    <RoleGate roles={["SUPER_ADMIN"]}>
      <AdminPage wide>
        <PageHeader eyebrow="Company" title="All projects" description="Every client project on the platform: address, status, size and leads. Only the Onyx team sees this list." />
        {err ? <Notice tone="error">{err}</Notice> : !d ? <Spinner /> : (
          <div className="space-y-5" data-projects-index>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {([["Projects", String(d.totals.projects)], ["Published", String(d.totals.published)], ["Units", d.totals.units.toLocaleString("en-US")], ["Leads", String(d.totals.leads)], ["Storage", formatBytes(d.totals.storageBytes)]] as const).map(([k, v]) => (
                <div key={k} className="rounded-2xl border border-line bg-surface px-4 py-3"><p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-500">{k}</p><p className="mt-1 text-[22px] font-semibold text-ink-900">{v}</p></div>
              ))}
            </div>
            <label className="relative block max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, client, domain" className="pl-9" data-index-search />
            </label>
            <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
              <table className="w-full min-w-[980px] text-[13px]">
                <thead className="border-b border-line text-left text-[11px] font-semibold text-ink-500">
                  <tr>{th("name", "Project")}<th className="px-3 py-2.5 uppercase tracking-[0.08em]">Client</th><th className="px-3 py-2.5 uppercase tracking-[0.08em]">Address</th><th className="px-3 py-2.5 uppercase tracking-[0.08em]">Status</th>{th("units", "Units", true)}{th("leads", "Leads", true)}{th("storageBytes", "Storage", true)}{th("updatedAt", "Updated")}</tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id} className="border-t border-line align-top first:border-0" data-index-row={p.slug}>
                      <td className="px-3 py-3"><p className="font-semibold text-ink-900">{p.name}</p><p className="text-[12px] text-ink-500">{p.city ?? "—"} · {p.slug}</p></td>
                      <td className="px-3 py-3 text-ink-700">{p.organization ?? <span className="text-ink-400">Onyx</span>}</td>
                      <td className="px-3 py-3">
                        {p.urls.length ? p.urls.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-accent-500 hover:underline">{u.replace(/^https?:\/\//, "")}<ExternalLink className="h-3 w-3" /></a>) : <span className="text-ink-400">—</span>}
                        {p.domains.filter((x) => x.status !== "active").map((x) => <p key={x.host} className="text-[12px] text-reserved">{x.host} (waiting for DNS)</p>)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          <Badge tone={p.published ? "available" : "reserved"}>{p.published ? "Published" : "Draft"}</Badge>
                          {p.visibility === "PRIVATE" && <Badge>Private</Badge>}
                          {p.intro && <Badge tone="accent">Intro</Badge>}
                          {p.embed && <Badge tone="accent">Widget</Badge>}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right"><p className="font-semibold text-ink-900">{p.units}</p><p className="text-[12px] text-ink-500">{p.available} free · {p.sold} sold</p></td>
                      <td className="px-3 py-3 text-right"><p className="font-semibold text-ink-900">{p.leads}</p><p className="text-[12px] text-ink-500">{p.leads30} in 30 d</p></td>
                      <td className="px-3 py-3 text-right"><p className="font-semibold text-ink-900">{formatBytes(p.storageBytes)}</p><p className="text-[12px] text-ink-500">{p.files} files · {p.frames} frames</p></td>
                      <td className="px-3 py-3 text-ink-500">{timeAgo(p.updatedAt)}</td>
                    </tr>
                  ))}
                  {rows.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-ink-500">No project matches.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
