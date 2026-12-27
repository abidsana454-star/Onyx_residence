"use client";

import { useEffect, useState } from "react";
import { ImageIcon, RefreshCw, Sparkles } from "lucide-react";
import { AdminPage, useAdmin } from "@/components/admin/AdminShell";
import { Badge, Button, Card, EmptyState, Notice, PageHeader, ProjectPicker, RoleGate, Spinner } from "@/components/admin/ui";
import { timeAgo, useAdminProjects } from "@/lib/adminApi";
import { formatBytes } from "@/lib/site";
import { api, send } from "@/lib/automationApi";

type Stats = {
  pictures: number; withSizes: number; waiting: number; originalBytes: number; smallestLargeBytes: number; saving: number;
  recent: { id: string; name: string; kind: string; size: number; variants: { name: string; w: number; fmt: string; bytes: number }[] }[];
};
type Purge = { at: string; keys: string[]; sent: boolean; error?: string };

/** Picture sizes + CDN (P9 week 30): every uploaded picture gets WebP + AVIF copies in 640 / 1280 / 1920 px. */
export default function ImagesPage() {
  const { user } = useAdmin();
  const { projects, selected, choose } = useAdminProjects();
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [purges, setPurges] = useState<{ purges: Purge[]; configured: boolean } | null>(null);
  const load = async (id: string) => {
    const r = await api<Stats>(`/api/admin/projects/${id}/images`);
    if (!r.ok) return setErr(r.message);
    setErr(null);
    setS(r.data);
  };
  useEffect(() => {
    if (!selected) return;
    setS(null);
    void load(selected);
    const t = setInterval(() => void load(selected), 4000);
    return () => clearInterval(t);
  }, [selected]);
  useEffect(() => {
    if (user?.role === "SUPER_ADMIN") void api<{ purges: Purge[]; configured: boolean }>("/api/admin/cdn/purges").then((r) => r.ok && setPurges(r.data));
  }, [user?.role]);

  const rebuild = async (all: boolean) => {
    if (!selected) return;
    setBusy(true);
    const r = await send<{ queued: number }>(`/api/admin/projects/${selected}/images/rebuild`, "POST", { all });
    setBusy(false);
    setNote(r.ok ? (r.data.queued ? `${r.data.queued} picture${r.data.queued === 1 ? "" : "s"} queued — see Background jobs.` : "All pictures already have their sizes.") : r.message);
  };

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader
          eyebrow="Automation"
          title="Picture sizes"
          description="Every render, plan picture and 360° photo you upload is made smaller automatically: WebP and AVIF copies in 640, 1280 and 1920 px. Phones load the small one, big screens the large one."
          actions={<div className="flex gap-2">{projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />}</div>}
        />
        {note && <Notice className="mb-4">{note}</Notice>}
        {err ? <Notice tone="error">{err}</Notice> : !s ? <Spinner /> : (
          <div className="space-y-6" data-images-page>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Pictures", String(s.pictures), "uploaded to this project"],
                ["Ready", String(s.withSizes), s.waiting ? `${s.waiting} still waiting` : "all have their sizes"],
                ["Originals", formatBytes(s.originalBytes), "what was uploaded"],
                ["Saving", `${s.saving}%`, `largest copy: ${formatBytes(s.smallestLargeBytes)}`],
              ].map(([l, v, sub]) => (
                <div key={l} className="rounded-2xl border border-line bg-surface p-4" data-images-stat={l}>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-500">{l}</p>
                  <p className="mt-2 text-[28px] font-semibold tracking-tight text-ink-900">{v}</p>
                  <p className="text-[12px] text-ink-500">{sub}</p>
                </div>
              ))}
            </div>
            <Card title="Make sizes" actions={<div className="flex gap-2"><Button size="sm" variant="primary" icon={<Sparkles className="h-4 w-4" />} busy={busy} onClick={() => void rebuild(false)}>Make missing sizes</Button><Button size="sm" icon={<RefreshCw className="h-4 w-4" />} busy={busy} onClick={() => void rebuild(true)}>Remake all</Button></div>}>
              <p className="text-[13px] text-ink-600">New uploads get their sizes by themselves. Use this for pictures uploaded before this feature, or after changing the quality settings. Replacing a picture removes its old sizes and clears them from the CDN.</p>
            </Card>
            <Card title="Latest pictures">
              {s.recent.length === 0 ? <EmptyState icon={<ImageIcon className="h-5 w-5" />} title="No sizes made yet" /> : (
                <ul className="divide-y divide-line text-[13px]">
                  {s.recent.map((f) => (
                    <li key={f.id} className="flex flex-wrap items-center gap-2 py-2.5">
                      <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{f.name}</span>
                      <span className="text-ink-500">{formatBytes(f.size)} →</span>
                      {f.variants.map((v) => <Badge key={v.name} tone={v.fmt === "avif" ? "accent" : "neutral"}>{v.w} {v.fmt.toUpperCase()} · {formatBytes(v.bytes)}</Badge>)}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            {purges && (
              <Card title="CDN cache">
                <p className="text-[13px] text-ink-600">
                  Files are saved with names that change when the picture changes, so browsers and the CDN may keep them for a year.{" "}
                  {purges.configured ? "Cloudflare is connected: replaced files are cleared from the CDN automatically." : "Cloudflare is not connected yet (CLOUDFLARE_ZONE_ID, CLOUDFLARE_API_TOKEN, CDN_BASE_URL in .env) — clears are only written to the log below."}
                </p>
                <ul className="mt-3 space-y-1 text-[12px] text-ink-500">
                  {purges.purges.slice(0, 8).map((p, i) => <li key={i}>{timeAgo(p.at)} · {p.keys.length} file{p.keys.length === 1 ? "" : "s"} · {p.sent ? "cleared on the CDN" : p.error ?? "logged only"}</li>)}
                  {!purges.purges.length && <li>No clears yet.</li>}
                </ul>
              </Card>
            )}
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
