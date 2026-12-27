"use client";

import { useEffect, useState } from "react";
import { Copy, ExternalLink, LayoutGrid } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, Card, Notice, PageHeader, ProjectPicker, RoleGate, Spinner } from "@/components/admin/ui";
import { Link } from "@/lib/router";
import { api, useAdminProjects } from "@/lib/adminApi";

type Row = { id: string; slug: string; name: string; city: string | null; published: boolean; shown: boolean; why: string | null; units: { total: number; available: number } };

/** Showcase (client request): the link that lists all projects of this company, and which of them buyers see. */
export default function ShowcaseSettingsPage() {
  const { projects, selected, choose } = useAdminProjects();
  const [d, setD] = useState<{ company: { name: string; slug: string } | null; projects: Row[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!selected) return;
    setD(null);
    void api<{ company: { name: string; slug: string } | null; projects: Row[] }>(`/api/admin/showcase/${selected}`).then((r) => (r.ok ? (setErr(null), setD(r.data)) : setErr(r.message)));
  }, [selected]);
  const url = d?.company && typeof window !== "undefined" ? `${window.location.origin}/showcase/${d.company.slug}` : "";
  const shown = d?.projects.filter((p) => p.shown).length ?? 0;

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader
          eyebrow="Website"
          title="Showcase"
          description="One page with all projects of this company — share it with buyers and agents. Only this company's projects are on it; other companies never appear."
          actions={projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />}
        />
        {err ? <Notice tone="error">{err}</Notice> : !d ? <Spinner /> : !d.company ? <Notice tone="warn">This project has no company yet.</Notice> : (
          <div className="space-y-6" data-showcase-admin>
            <Card title={`${d.company.name} · ${shown} of ${d.projects.length} project${d.projects.length === 1 ? "" : "s"} on the showcase`}>
              <div className="flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg border border-line bg-surface-2 px-3 py-2 text-[13px]" data-showcase-url>{url}</code>
                <Button icon={<Copy className="h-4 w-4" />} onClick={() => void navigator.clipboard?.writeText(url).then(() => setCopied(true))}>{copied ? "Copied" : "Copy link"}</Button>
                <Button variant="primary" icon={<ExternalLink className="h-4 w-4" />} onClick={() => window.open(url, "_blank", "noopener")}>Open</Button>
              </div>
              <p className="mt-2 text-[12px] text-ink-500">While you are signed in, the page also shows drafts (marked “Draft”). Buyers only see published, public projects.</p>
            </Card>
            <Card title="Projects" icon={<LayoutGrid className="h-4 w-4" />}>
              <ul className="divide-y divide-line text-[13px]">
                {d.projects.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5" data-showcase-row={p.slug}>
                    <span className="min-w-0 flex-1"><b className="text-ink-900">{p.name}</b>{p.city ? <span className="text-ink-500"> · {p.city}</span> : null}</span>
                    <span className="text-ink-600">{p.units.available}/{p.units.total} available</span>
                    {p.shown ? <Badge tone="available">On the showcase</Badge> : <Badge tone="reserved">Hidden — {p.why}</Badge>}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[12px] text-ink-500">
                Add another project for this company on <Link to="/projects" className="text-accent-300 underline">Projects</Link>; publish it in <Link to="/admin/settings" className="text-accent-300 underline">Project settings</Link> and it appears here.
              </p>
            </Card>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
