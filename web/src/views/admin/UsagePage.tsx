"use client";

import { useEffect, useState } from "react";
import { Database, Gauge, Inbox, LayoutGrid, RefreshCw } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Button, Card, Notice, PageHeader, ProjectPicker, RoleGate, Spinner } from "@/components/admin/ui";
import { api, timeAgo, useAdminProjects } from "@/lib/adminApi";
import { formatBytes } from "@/lib/site";

export type Usage = {
  storageBytes: number; byKind: Record<string, { files: number; bytes: number }>; files: number; uploading: number;
  units: number; unitStatus: { available: number; reserved: number; sold: number }; unitTypes: number; views: number; frames: number;
  leads: { total: number; last30Days: number }; measuredAt: string;
};
const KIND: Record<string, string> = { MODEL: "3D models", FRAME: "Render frames", PANORAMA: "360° panoramas", PLAN: "Plans (PDF / images)", OTHER: "Other files", SETTINGS: "Logos & pictures in settings" };
const COLOR: Record<string, string> = { MODEL: "#5BA7B1", FRAME: "#2F6F8F", PANORAMA: "#8C6BB1", PLAN: "#D69E2E", OTHER: "#8a9597", SETTINGS: "#1F9D55" };

/** Usage tracking (P8 week 28): storage and unit count per project — the numbers pricing is based on. */
export default function UsagePage() {
  const { projects, selected, choose } = useAdminProjects();
  const [u, setU] = useState<Usage | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = async (id: string) => {
    setBusy(true);
    const r = await api<{ usage: Usage }>(`/api/admin/projects/${id}/usage`);
    setBusy(false);
    if (!r.ok) return setErr(r.message);
    setErr(null);
    setU(r.data.usage);
  };
  useEffect(() => {
    if (selected) {
      setU(null);
      void load(selected);
    }
  }, [selected]);

  const kinds = u ? Object.entries(u.byKind).sort((a, b) => b[1].bytes - a[1].bytes) : [];
  const stat = (icon: React.ReactNode, label: string, value: string, sub?: string, data?: string) => (
    <div className="rounded-2xl border border-line bg-surface p-4" data-usage-stat={data}>
      <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-500">{icon}{label}</div>
      <p className="mt-2 text-[28px] font-semibold tracking-tight text-ink-900">{value}</p>
      {sub && <p className="text-[12px] text-ink-500">{sub}</p>}
    </div>
  );

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader eyebrow="Website" title="Usage" description="How much this project stores and how big it is — the numbers its plan and price are based on." actions={<div className="flex gap-2">{projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />}<Button icon={<RefreshCw className="h-4 w-4" />} busy={busy} onClick={() => selected && void load(selected)}>Refresh</Button></div>} />
        {err ? <Notice tone="error">{err}</Notice> : !u ? <Spinner /> : (
          <div className="space-y-6" data-usage-page>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {stat(<Database className="h-4 w-4" />, "Storage", formatBytes(u.storageBytes), `${u.files} file${u.files === 1 ? "" : "s"}${u.uploading ? ` · ${u.uploading} still uploading` : ""}`, "storage")}
              {stat(<LayoutGrid className="h-4 w-4" />, "Units", u.units.toLocaleString("en-US"), `${u.unitStatus.available} available · ${u.unitStatus.reserved} reserved · ${u.unitStatus.sold} sold`, "units")}
              {stat(<Gauge className="h-4 w-4" />, "Camera views", String(u.views), `${u.frames} render frame${u.frames === 1 ? "" : "s"} · ${u.unitTypes} unit types`, "views")}
              {stat(<Inbox className="h-4 w-4" />, "Leads", String(u.leads.total), `${u.leads.last30Days} in the last 30 days`, "leads")}
            </div>
            <Card title="Storage by type">
              {kinds.length === 0 ? <p className="text-[13px] text-ink-500">Nothing stored yet.</p> : (
                <>
                  <div className="flex h-3 overflow-hidden rounded-full bg-surface-2">
                    {kinds.map(([k, v]) => <span key={k} style={{ width: `${Math.max(1, (v.bytes / Math.max(1, u.storageBytes)) * 100)}%`, background: COLOR[k] ?? "#999" }} title={KIND[k] ?? k} />)}
                  </div>
                  <table className="mt-4 w-full text-[13px]">
                    <tbody>
                      {kinds.map(([k, v]) => (
                        <tr key={k} className="border-t border-line first:border-0" data-usage-kind={k}>
                          <td className="py-2"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: COLOR[k] ?? "#999" }} />{KIND[k] ?? k}</td>
                          <td className="py-2 text-right text-ink-500">{v.files ? `${v.files} file${v.files === 1 ? "" : "s"}` : ""}</td>
                          <td className="w-28 py-2 text-right font-semibold text-ink-900">{formatBytes(v.bytes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
              <p className="mt-4 text-[12px] text-ink-500">Measured {timeAgo(u.measuredAt)}.</p>
            </Card>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
