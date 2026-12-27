"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Copy, ExternalLink, Globe, ImagePlus, Link2, RefreshCw, Save, Sparkles, Trash2, XCircle } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Switch } from "@/views/admin/ProjectSettingsPage";
import { Badge, Button, Card, Field, Input, Notice, PageHeader, ProjectPicker, RoleGate, Spinner } from "@/components/admin/ui";
import { api, imageToDataUrl, send, timeAgo, useAdminProjects } from "@/lib/adminApi";
import { IntroScreen } from "@/components/site/IntroScreen";
import type { SiteProfile } from "@/components/site/ProjectSiteView";
import type { Intro, SiteAdmin, SiteDomain } from "@/lib/site";
import { cn } from "@/utils/cn";

const STATUS: Record<SiteDomain["status"], { label: string; tone: "available" | "reserved" | "sold"; icon: typeof CheckCircle2 }> = {
  active: { label: "Working", tone: "available", icon: CheckCircle2 },
  pending: { label: "Waiting for DNS", tone: "reserved", icon: Clock },
  failed: { label: "DNS not correct", tone: "sold", icon: XCircle },
};

/**
 * Domains & intro (P8 week 28): the project's own address (subdomain), the client's custom domains with a DNS check,
 * and the optional intro screen (logo, tagline, Enter button).
 */
export default function DomainsPage() {
  const { projects, selected, choose } = useAdminProjects();
  const [d, setD] = useState<SiteAdmin | null>(null);
  const [profile, setProfile] = useState<SiteProfile | null>(null);
  const [sub, setSub] = useState("");
  const [host, setHost] = useState("");
  const [intro, setIntro] = useState<Intro | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; at?: string } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);

  const apply = (x: SiteAdmin) => {
    setD(x);
    setSub(x.site.subdomain ?? "");
    setIntro(x.site.intro);
  };
  useEffect(() => {
    if (!selected) return;
    setD(null);
    setMsg(null);
    void api<SiteAdmin>(`/api/admin/projects/${selected}/site`).then((r) => (r.ok ? apply(r.data) : setMsg({ ok: false, text: r.message })));
  }, [selected]);
  // profile for the intro preview (works for drafts too: we're signed in)
  useEffect(() => {
    if (!d) return;
    void api<{ project: SiteProfile }>(`/api/projects/${d.slug}/profile`).then((r) => setProfile(r.ok ? r.data.project : null));
  }, [d?.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (key: string, path: string, method: string, body?: unknown, ok?: string) => {
    if (!selected) return;
    setBusy(key);
    setMsg(null);
    setFields({});
    const r = await send<SiteAdmin>(`/api/admin/projects/${selected}/site${path}`, method, body);
    setBusy(null);
    if (!r.ok) {
      setMsg({ ok: false, text: r.message, at: key });
      setFields(r.fields ?? {});
      return false;
    }
    apply(r.data);
    if (ok) setMsg({ ok: true, text: ok, at: key });
    return true;
  };
  const copy = (t: string) => {
    void navigator.clipboard?.writeText(t);
    setCopied(t);
    window.setTimeout(() => setCopied(null), 1500);
  };
  const introDirty = useMemo(() => !!d && !!intro && JSON.stringify(intro) !== JSON.stringify(d.site.intro), [d, intro]);
  const subUrl = d && sub ? `${d.webUrl.startsWith("https") ? "https" : "http"}://${sub}.${d.root}${d.root === "localhost" ? `:${new URL(d.webUrl).port || "3000"}` : ""}` : null;
  const note = (key: string) => msg && msg.at === key && <Notice tone={msg.ok ? "ok" : "error"} className="mt-3">{msg.text}</Notice>;

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader
          eyebrow="Website"
          title="Domains & intro"
          description="Give the project its own web address, connect the client's domain, and choose the welcome screen buyers see first."
          actions={projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />}
        />
        {!d || !intro ? (
          msg && !msg.ok ? <Notice tone="error">{msg.text}</Notice> : <Spinner />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2" data-domains-page>
            <div className="space-y-6">
              {!d.published && <Notice tone="warn">This project is a <b>draft</b>. Its address shows &quot;Coming soon&quot; until you publish it (Project settings → Publish).</Notice>}
              <Card title="Project address" icon={<Globe className="h-4 w-4 text-accent-400" />} data-subdomain-card>
                <Field label="Address" htmlFor="sd" hint={`Letters, numbers and dashes. Suggestion: ${d.suggestion}`} error={fields.subdomain}>
                  <div className="flex items-stretch">
                    <Input id="sd" value={sub} onChange={(e) => setSub(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder={d.suggestion} className="rounded-r-none" invalid={!!fields.subdomain} data-subdomain-input />
                    <span className="grid place-items-center rounded-r-xl border border-l-0 border-line bg-surface-2 px-3 text-[13px] text-ink-500">.{d.root}</span>
                  </div>
                </Field>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button variant="primary" icon={<Save className="h-4 w-4" />} busy={busy === "sub"} disabled={sub === (d.site.subdomain ?? "")} onClick={() => void run("sub", "/subdomain", "PUT", { subdomain: sub }, sub ? "Address saved." : "Address removed.")} data-subdomain-save>
                    Save address
                  </Button>
                  {d.site.subdomain && subUrl && (
                    <a href={subUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent-500 hover:underline" data-subdomain-open>
                      <ExternalLink className="h-4 w-4" /> {subUrl.replace(/^https?:\/\//, "")}
                    </a>
                  )}
                </div>
                {note("sub")}
                <p className="mt-3 text-[12px] text-ink-500">Works at once with automatic https — no setup needed by the client.</p>
              </Card>

              <Card title="Client's own domain" icon={<Link2 className="h-4 w-4 text-accent-400" />} data-custom-domains>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run("add", "/domains", "POST", { host }, "Domain added.").then((ok) => ok && setHost(""));
                  }}
                >
                  <Input value={host} onChange={(e) => setHost(e.target.value)} placeholder="www.magnoliahomes.pk" invalid={!!fields.host} aria-label="Custom domain" data-domain-input />
                  <Button type="submit" variant="primary" busy={busy === "add"} disabled={!host.trim()} data-domain-add>Add</Button>
                </form>
                {note("add")}
                <ul className="mt-4 space-y-3">
                  {d.site.domains.length === 0 && <li className="rounded-xl border border-dashed border-line px-4 py-5 text-center text-[13px] text-ink-500">No custom domain yet.</li>}
                  {d.site.domains.map((x) => {
                    const S = STATUS[x.status];
                    return (
                      <li key={x.host} className="rounded-xl border border-line p-3" data-domain={x.host} data-domain-status={x.status}>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink-900">{x.host}</span>
                          <Badge tone={S.tone}><S.icon className="mr-1 inline h-3.5 w-3.5" />{S.label}</Badge>
                          <Button size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} busy={busy === `v:${x.host}`} onClick={() => void run(`v:${x.host}`, `/domains/${encodeURIComponent(x.host)}/verify`, "POST", undefined, `${x.host} checked.`)} data-domain-verify>Check now</Button>
                          <Button size="sm" variant="ghost" aria-label={`Remove ${x.host}`} icon={<Trash2 className="h-3.5 w-3.5" />} busy={busy === `r:${x.host}`} onClick={() => window.confirm(`Remove ${x.host}? The address stops showing this project.`) && void run(`r:${x.host}`, `/domains/${encodeURIComponent(x.host)}`, "DELETE", undefined, `${x.host} removed.`)} data-domain-remove />
                        </div>
                        {x.message && <p className={cn("mt-2 text-[12px]", x.status === "active" ? "text-ink-500" : "text-reserved")}>{x.message}</p>}
                        {x.checkedAt && <p className="mt-1 text-[11px] text-ink-400">Checked {timeAgo(x.checkedAt)}</p>}
                        {x.status !== "active" && (
                          <div className="mt-3 overflow-x-auto rounded-lg bg-surface-2 p-3 text-[12px]">
                            <p className="mb-2 font-semibold text-ink-700">Add this record at the client&apos;s domain company (GoDaddy, Namecheap, PKNIC…):</p>
                            <table className="w-full">
                              <thead className="text-left text-ink-500"><tr><th className="pr-4">Type</th><th className="pr-4">Name</th><th>Value</th></tr></thead>
                              <tbody className="font-mono text-ink-900">
                                <tr>
                                  <td className="pr-4">CNAME</td>
                                  <td className="pr-4">{x.host.split(".").length > 2 ? x.host.split(".")[0] : "@"}</td>
                                  <td>
                                    <button type="button" onClick={() => copy(d.cnameTarget)} className="inline-flex items-center gap-1 hover:text-accent-500" data-copy-cname>
                                      {d.cnameTarget} <Copy className="h-3 w-3" />{copied === d.cnameTarget && <span className="font-sans text-available">copied</span>}
                                    </button>
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                            {x.host.split(".").length <= 2 && <p className="mt-2 text-ink-500">Root domains (without www) can&apos;t always use CNAME — use the company&apos;s ALIAS / ANAME record, or add www.{x.host} instead.</p>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-3 text-[12px] text-ink-500">The https certificate is issued automatically once DNS is correct. Full steps: <b>docs/custom-domain-guide.md</b>.</p>
              </Card>
            </div>

            <Card title="Intro screen" icon={<Sparkles className="h-4 w-4 text-accent-400" />} data-intro-card>
              <label className="flex items-start justify-between gap-4">
                <span>
                  <span className="block text-[14px] font-semibold text-ink-900">Show an intro screen</span>
                  <span className="mt-0.5 block text-[13px] text-ink-500">Logo, tagline and an Enter button before the project page. Shown once per visit.</span>
                </span>
                <Switch on={intro.enabled} onChange={(v) => setIntro({ ...intro, enabled: v })} label="Show an intro screen" />
              </label>
              <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_160px]">
                <Field label="Tagline" htmlFor="it" hint="Empty = the project's tagline">
                  <Input id="it" value={intro.tagline} maxLength={140} onChange={(e) => setIntro({ ...intro, tagline: e.target.value })} placeholder={profile?.tagline ?? "Life by the lake"} data-intro-tagline />
                </Field>
                <Field label="Button" htmlFor="ib">
                  <Input id="ib" value={intro.buttonLabel} maxLength={24} onChange={(e) => setIntro({ ...intro, buttonLabel: e.target.value })} data-intro-button />
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-[13px] font-semibold text-ink-700 hover:border-ink-300">
                  <ImagePlus className="h-4 w-4" /> {intro.imageUrl ? "Change background" : "Background picture"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setIntro({ ...intro, imageUrl: await imageToDataUrl(f, 2400) }); e.target.value = ""; }} data-intro-image />
                </label>
                {intro.imageUrl && <Button size="sm" variant="ghost" onClick={() => setIntro({ ...intro, imageUrl: null })}>Use the hero picture</Button>}
              </div>
              {fields.imageUrl && <p className="mt-1 text-[12px] text-sold">{fields.imageUrl}</p>}
              <p className="mb-2 mt-5 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-500">Preview</p>
              <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-line" data-intro-preview>
                {profile ? <IntroScreen p={profile} intro={intro} preview /> : <div className="grid h-full place-items-center text-[13px] text-ink-500">Loading preview…</div>}
              </div>
              <div className="mt-4 flex items-center gap-2">
                <Button variant="primary" icon={<Save className="h-4 w-4" />} busy={busy === "intro"} disabled={!introDirty} onClick={() => void run("intro", "/intro", "PUT", intro, "Intro screen saved.")} data-intro-save>Save intro</Button>
                {introDirty && <Button variant="ghost" onClick={() => setIntro(d.site.intro)}>Undo</Button>}
              </div>
              {note("intro")}
            </Card>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}

