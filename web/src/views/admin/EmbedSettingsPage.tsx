"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Code2, Copy, MonitorSmartphone, Save, ShieldCheck } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Switch } from "@/views/admin/ProjectSettingsPage";
import { Button, Card, Field, Notice, PageHeader, ProjectPicker, RoleGate, Spinner, inputCls } from "@/components/admin/ui";
import { api, send, useAdminProjects } from "@/lib/adminApi";
import { EMBED_MODES, embedCode, type EmbedMode, type EmbedSettings, type SiteAdmin } from "@/lib/site";
import { cn } from "@/utils/cn";

const PLATFORMS = [
  { id: "wordpress", label: "WordPress", how: "Edit the page → add a “Custom HTML” block → paste the code → Update." },
  { id: "webflow", label: "Webflow", how: "Drag an “Embed” element (Add → Components → Code Embed) onto the page → paste → Save & Publish." },
  { id: "wix", label: "Wix", how: "Add → Embed Code → Embed HTML → “Code” → paste → Update. Wix shows the code inside its own frame, so allow both the Wix site's address (e.g. https://*.wixsite.com or the client's domain) and https://*.filesusr.com." },
  { id: "html", label: "Plain HTML", how: "Paste the code where the widget should appear, inside <body>." },
];

/**
 * Website widget (P8 week 29): switch the embed on, list the client websites allowed to show it, pick a mode,
 * copy the code (script that resizes itself, or a fixed-height iframe) and see a live preview.
 */
export default function EmbedSettingsPage() {
  const { projects, selected, choose } = useAdminProjects();
  const [d, setD] = useState<SiteAdmin | null>(null);
  const [e, setE] = useState<EmbedSettings | null>(null);
  const [originsText, setOriginsText] = useState("");
  const [mode, setMode] = useState<EmbedMode>("masterplan");
  const [method, setMethod] = useState<"script" | "iframe">("script");
  const [height, setHeight] = useState(640);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const [platform, setPlatform] = useState("wordpress");
  const [previewKey, setPreviewKey] = useState(0);

  const apply = (x: SiteAdmin) => {
    setD(x);
    setE(x.site.embed);
    setOriginsText(x.site.embed.allowedOrigins.join("\n"));
    if (!x.site.embed.modes.includes(mode)) setMode(x.site.embed.modes[0] ?? "full");
  };
  useEffect(() => {
    if (!selected) return;
    setD(null);
    setMsg(null);
    void api<SiteAdmin>(`/api/admin/projects/${selected}/site`).then((r) => (r.ok ? apply(r.data) : setMsg({ ok: false, text: r.message })));
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const origins = useMemo(() => originsText.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean), [originsText]);
  const dirty = !!d && !!e && (e.enabled !== d.site.embed.enabled || e.modes.join() !== d.site.embed.modes.join() || origins.join() !== d.site.embed.allowedOrigins.join());
  const save = async () => {
    if (!selected || !e) return;
    setBusy(true);
    setMsg(null);
    setFields({});
    const r = await send<SiteAdmin>(`/api/admin/projects/${selected}/site/embed`, "PUT", { enabled: e.enabled, modes: e.modes, allowedOrigins: origins });
    setBusy(false);
    if (!r.ok) {
      setFields(r.fields ?? {});
      return setMsg({ ok: false, text: r.message });
    }
    apply(r.data);
    setPreviewKey((k) => k + 1);
    setMsg({ ok: true, text: "Widget settings saved." });
  };
  const code = d ? embedCode({ webUrl: d.webUrl, slug: d.slug, mode, method, height }) : "";
  const copy = () => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  const live = !!d?.site.embed.enabled && d.site.embed.modes.includes(mode);
  const originErrors = Object.entries(fields).filter(([k]) => k.startsWith("allowedOrigins")).map(([, v]) => v);

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage wide>
        <PageHeader eyebrow="Website" title="Website widget" description="Show this project's masterplan or unit finder inside the client's own website — WordPress, Webflow, Wix or plain HTML." actions={projects && <ProjectPicker projects={projects} value={selected} onChange={choose} />} />
        {!d || !e ? (
          msg && !msg.ok ? <Notice tone="error">{msg.text}</Notice> : <Spinner />
        ) : (
          <div className="grid gap-6 xl:grid-cols-[420px_minmax(0,1fr)]" data-embed-page>
            <div className="space-y-6">
              {!d.published && <Notice tone="warn">This project is a draft — the widget only shows once it&apos;s published.</Notice>}
              <Card title="Security" icon={<ShieldCheck className="h-4 w-4 text-accent-400" />}>
                <label className="flex items-start justify-between gap-4">
                  <span><span className="block text-[14px] font-semibold text-ink-900">Widget switched on</span><span className="mt-0.5 block text-[13px] text-ink-500">Off = the code shows nothing anywhere.</span></span>
                  <Switch on={e.enabled} onChange={(v) => (setMsg(null), setE({ ...e, enabled: v }))} label="Widget switched on" />
                </label>
                <Field label="Allowed websites" htmlFor="eo" hint="One per line. Only these sites can show the widget — anyone else who copies the code sees nothing. https://*.client.com allows every sub-site." error={originErrors[0]} className="mt-4">
                  <textarea id="eo" rows={4} value={originsText} onChange={(ev) => (setMsg(null), setOriginsText(ev.target.value))} placeholder={"https://www.magnoliahomes.pk\nhttps://*.wixsite.com"} className={cn(inputCls, "h-auto py-2 font-mono text-[13px]", originErrors.length && "border-sold")} data-embed-origins />
                </Field>
                <p className="mb-2 mt-4 text-[12px] font-semibold text-ink-600">Modes the client may use</p>
                <div className="space-y-1.5">
                  {EMBED_MODES.map((m) => (
                    <label key={m.id} className={cn("flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2", e.modes.includes(m.id) ? "border-accent-500 bg-accent-50" : "border-line")}>
                      <input type="checkbox" className="mt-1" checked={e.modes.includes(m.id)} onChange={() => setE({ ...e, modes: e.modes.includes(m.id) ? e.modes.filter((x) => x !== m.id) : [...e.modes, m.id] })} data-embed-mode-allow={m.id} />
                      <span><span className="block text-[13px] font-semibold text-ink-900">{m.label}</span><span className="block text-[12px] text-ink-500">{m.hint}</span></span>
                    </label>
                  ))}
                </div>
                {fields.modes && <p className="mt-1 text-[12px] text-sold">{fields.modes}</p>}
                <div className="mt-4 flex items-center gap-2">
                  <Button variant="primary" icon={<Save className="h-4 w-4" />} busy={busy} disabled={!dirty} onClick={() => void save()} data-embed-save>Save</Button>
                  {dirty && <Button variant="ghost" onClick={() => apply(d)}>Undo</Button>}
                </div>
                {msg && <Notice tone={msg.ok ? "ok" : "error"} className="mt-3">{msg.text}</Notice>}
              </Card>

              <Card title="Get the code" icon={<Code2 className="h-4 w-4 text-accent-400" />} data-embed-code-card>
                <div className="flex flex-wrap gap-1.5">
                  {EMBED_MODES.map((m) => (
                    <button key={m.id} type="button" disabled={!d.site.embed.modes.includes(m.id)} onClick={() => setMode(m.id)} className={cn("rounded-full border px-3 py-1.5 text-[12px] font-semibold disabled:opacity-40", mode === m.id ? "border-accent-500 bg-accent-600 text-white" : "border-line text-ink-700")} data-embed-mode={m.id}>{m.label}</button>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(["script", "iframe"] as const).map((x) => (
                    <button key={x} type="button" onClick={() => setMethod(x)} className={cn("rounded-xl border px-3 py-2 text-left", method === x ? "border-accent-500 bg-accent-50" : "border-line")} data-embed-method={x}>
                      <span className="block text-[13px] font-semibold text-ink-900">{x === "script" ? "Script (recommended)" : "Plain iframe"}</span>
                      <span className="block text-[11px] text-ink-500">{x === "script" ? "Height adjusts itself" : "Fixed height, no script"}</span>
                    </button>
                  ))}
                </div>
                <Field label={method === "script" ? "Starting height (px)" : "Height (px)"} htmlFor="eh" className="mt-3">
                  <input id="eh" type="number" min={300} max={2000} step={20} value={height} onChange={(ev) => setHeight(Math.min(2000, Math.max(300, Number(ev.target.value) || 640)))} className={cn(inputCls, "w-32")} />
                </Field>
                <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-[#0b1416] p-3 font-mono text-[12px] leading-relaxed text-[#cfe6e9]" data-embed-code>{code}</pre>
                <Button className="mt-3" variant="primary" icon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} onClick={copy} disabled={!live} data-embed-copy>{copied ? "Copied" : "Copy code"}</Button>
                {!live && <p className="mt-2 text-[12px] text-reserved">Switch the widget on (with this mode) and save first.</p>}
                <div className="mt-5 border-t border-line pt-4">
                  <p className="mb-2 text-[12px] font-semibold text-ink-600">Where to paste it</p>
                  <div className="flex flex-wrap gap-1.5">
                    {PLATFORMS.map((x) => <button key={x.id} type="button" onClick={() => setPlatform(x.id)} className={cn("rounded-full px-3 py-1 text-[12px] font-semibold", platform === x.id ? "bg-ink-900 text-white" : "bg-surface-2 text-ink-700")} data-embed-platform={x.id}>{x.label}</button>)}
                  </div>
                  <p className="mt-2 text-[13px] text-ink-700">{PLATFORMS.find((x) => x.id === platform)?.how}</p>
                </div>
              </Card>
            </div>

            <Card title="Live preview" icon={<MonitorSmartphone className="h-4 w-4 text-accent-400" />} bodyClassName="p-0" data-embed-preview-card>
              {live ? (
                <div className="bg-[repeating-linear-gradient(45deg,#f3f5f5_0_12px,#eceff0_12px_24px)] p-4">
                  <div className="mx-auto max-w-[980px] overflow-hidden rounded-xl bg-white shadow-sm">
                    <div className="flex items-center gap-1.5 border-b border-[#e3e7e8] px-3 py-2"><span className="h-2.5 w-2.5 rounded-full bg-[#f06b5d]" /><span className="h-2.5 w-2.5 rounded-full bg-[#f5bd4f]" /><span className="h-2.5 w-2.5 rounded-full bg-[#5bc35f]" /><span className="ml-2 truncate text-[11px] text-[#8a9597]">client website</span></div>
                    <iframe key={`${mode}-${previewKey}`} src={`/embed/${d.slug}?mode=${mode}`} title="Widget preview" className="block w-full border-0" style={{ height }} data-embed-preview />
                  </div>
                </div>
              ) : (
                <div className="grid h-80 place-items-center px-6 text-center text-[13px] text-ink-500">The preview appears when the widget is on and this mode is allowed.</div>
              )}
            </Card>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
