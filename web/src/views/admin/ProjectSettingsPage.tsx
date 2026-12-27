"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, CopyPlus, Eye, Globe2, Link2, Mail, MapPin, Phone, Rocket, Save, Tag, Undo2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, Card, Field, Input, Notice, PageHeader, ProjectPicker, RoleGate, Select, Spinner } from "@/components/admin/ui";
import { api, send, useAdminProjects, type ProjectSettings } from "@/lib/adminApi";
import { cn } from "@/utils/cn";

type Options = { languages: { code: string; label: string }[]; currencies: string[] };

/** Project settings (roadmap week 23): name, public link, languages, currency, show-price switch, contact info. */
export default function ProjectSettingsPage() {
  const { projects, selected, choose, reload } = useAdminProjects();
  const [saved, setSaved] = useState<ProjectSettings | null>(null);
  const [f, setF] = useState<ProjectSettings | null>(null);
  const [options, setOptions] = useState<Options | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [publish, setPublish] = useState<{ published: boolean; previewToken: string | null } | null>(null);

  useEffect(() => {
    if (!selected) return;
    setSaved(null);
    setF(null);
    setMsg(null);
    setFields({});
    void api<{ settings: ProjectSettings; options: Options; publish: { published: boolean; previewToken: string | null } }>(`/api/admin/projects/${selected}/settings`).then((r) => {
      if (!r.ok) return setMsg({ ok: false, text: r.message });
      setPublish(r.data.publish);
      setSaved(r.data.settings);
      setF(r.data.settings);
      setOptions(r.data.options);
    });
  }, [selected]);

  const dirty = useMemo(() => !!f && !!saved && JSON.stringify(f) !== JSON.stringify(saved), [f, saved]);
  // editing a field clears its old error message
  const touched = (key: string) => {
    setMsg(null);
    setFields((x) => {
      if (!x[key]) return x;
      const n = { ...x };
      delete n[key];
      return n;
    });
  };
  const set = <K extends keyof ProjectSettings>(k: K, v: ProjectSettings[K]) => (touched(k), setF((x) => (x ? { ...x, [k]: v } : x)));
  const setContact = (k: keyof ProjectSettings["contact"], v: string) => (touched(`contact.${k}`), setF((x) => (x ? { ...x, contact: { ...x.contact, [k]: v || null } } : x)));
  const toggleLang = (code: string) =>
    setF((x) => {
      if (!x) return x;
      const languages = x.languages.includes(code) ? x.languages.filter((l) => l !== code) : [...x.languages, code];
      return { ...x, languages, defaultLanguage: languages.includes(x.defaultLanguage) ? x.defaultLanguage : languages[0] ?? x.defaultLanguage };
    });

  const save = async () => {
    if (!f || !selected) return;
    setBusy(true);
    setMsg(null);
    setFields({});
    const r = await send<{ settings: ProjectSettings }>(`/api/admin/projects/${selected}/settings`, "PATCH", f);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.message }), setFields(r.fields ?? {});
    setSaved(r.data.settings);
    setF(r.data.settings);
    setMsg({ ok: true, text: "Settings saved. The website uses them straight away." });
    void reload();
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader eyebrow="Project" title="Project settings" description="How this project appears to buyers: its link, languages, currency, whether prices are shown, and who to contact." actions={projects && <ProjectPicker projects={projects} value={selected} onChange={(id) => (dirty && !window.confirm("Discard your unsaved changes?") ? null : choose(id))} />} />
        {!f || !options ? (
          msg && !msg.ok ? <Notice tone="error">{msg.text}</Notice> : <Spinner />
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-2" data-settings>
            <Card title="Project" icon={<Link2 className="h-4 w-4 text-accent-400" />}>
              <div className="space-y-4">
                <Field label="Project name" htmlFor="s-name" error={fields.name}>
                  <Input id="s-name" value={f.name} onChange={(e) => set("name", e.target.value)} invalid={!!fields.name} maxLength={60} />
                </Field>
                <Field label="Link name" htmlFor="s-slug" error={fields.slug} hint={<>The project&apos;s name in web addresses and share links, e.g. <span className="text-ink-700">{origin.replace(/^https?:\/\//, "")}/…/<b>{f.slug || "…"}</b></span>. Lowercase letters, digits and dashes.</>}>
                  <div className="flex items-center rounded-xl border border-line bg-canvas/60 focus-within:border-accent-500 focus-within:ring-2 focus-within:ring-accent-500/20">
                    <span className="pl-3 text-[13px] text-ink-500">/</span>
                    <input id="s-slug" value={f.slug} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-{2,}/g, "-"))} className="h-10 min-w-0 flex-1 bg-transparent px-1 text-[14px] text-ink-900 outline-none" maxLength={64} aria-invalid={!!fields.slug} data-slug />
                  </div>
                </Field>
              </div>
            </Card>

            <Card title="Languages & currency" icon={<Globe2 className="h-4 w-4 text-accent-400" />}>
              <div className="space-y-4">
                <Field label="Languages" error={fields.languages} hint="The languages buyers can switch between.">
                  <div className="flex flex-wrap gap-2">
                    {options.languages.map((l) => {
                      const on = f.languages.includes(l.code);
                      return (
                        <button key={l.code} type="button" onClick={() => toggleLang(l.code)} aria-pressed={on} className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-semibold ring-1 transition-colors", on ? "bg-accent-100 text-ink-950 ring-accent-500" : "text-ink-600 ring-line hover:text-ink-900")} data-lang={l.code}>
                          {l.label}
                        </button>
                      );
                    })}
                  </div>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Main language" htmlFor="s-deflang" error={fields.defaultLanguage}>
                    <Select id="s-deflang" value={f.defaultLanguage} onChange={(e) => set("defaultLanguage", e.target.value)}>
                      {options.languages.filter((l) => f.languages.includes(l.code)).map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                    </Select>
                  </Field>
                  <Field label="Currency" htmlFor="s-cur" error={fields.currency} hint="Prices in the units table are in this currency.">
                    <Select id="s-cur" value={f.currency} onChange={(e) => set("currency", e.target.value)} data-currency>
                      {options.currencies.map((c) => <option key={c} value={c}>{c}</option>)}
                    </Select>
                  </Field>
                </div>
              </div>
            </Card>

            <Card title="Prices on the website" icon={<Tag className="h-4 w-4 text-accent-400" />}>
              <label className="flex cursor-pointer items-start justify-between gap-4">
                <span>
                  <span className="block text-[14px] font-semibold text-ink-900">Show prices to buyers</span>
                  <span className="mt-0.5 block text-[13px] text-ink-500">{f.showPrices ? "Buyers see the price of every available unit." : "Buyers see “Price on request”. Prices are never sent to the website — only signed-in staff see them."}</span>
                </span>
                <Switch on={f.showPrices} onChange={(v) => set("showPrices", v)} label="Show prices to buyers" />
              </label>
            </Card>

            {publish && selected && <PublishCard projectId={selected} name={f.name} publish={publish} onChange={setPublish} onDuplicated={() => void reload()} />}

            <Card title="Contact" icon={<Phone className="h-4 w-4 text-accent-400" />}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Contact person / office" htmlFor="c-name"><Input id="c-name" value={f.contact.name ?? ""} onChange={(e) => setContact("name", e.target.value)} placeholder="Sales office" maxLength={80} /></Field>
                <Field label="Phone" htmlFor="c-phone" error={fields["contact.phone"]}><Input id="c-phone" value={f.contact.phone ?? ""} onChange={(e) => setContact("phone", e.target.value)} placeholder="+92 300 1234567" invalid={!!fields["contact.phone"]} inputMode="tel" /></Field>
                <Field label="WhatsApp" htmlFor="c-wa" error={fields["contact.whatsapp"]}><Input id="c-wa" value={f.contact.whatsapp ?? ""} onChange={(e) => setContact("whatsapp", e.target.value)} placeholder="+92 300 1234567" invalid={!!fields["contact.whatsapp"]} inputMode="tel" /></Field>
                <Field label="E-mail" htmlFor="c-mail" error={fields["contact.email"]}>
                  <div className="relative"><Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" /><Input id="c-mail" value={f.contact.email ?? ""} onChange={(e) => setContact("email", e.target.value)} placeholder="sales@company.com" className="pl-9" invalid={!!fields["contact.email"]} inputMode="email" /></div>
                </Field>
                <Field label="Address" htmlFor="c-addr" className="sm:col-span-2">
                  <div className="relative"><MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" /><Input id="c-addr" value={f.contact.address ?? ""} onChange={(e) => setContact("address", e.target.value)} placeholder="Gulberg III, Lahore" className="pl-9" maxLength={200} /></div>
                </Field>
              </div>
            </Card>
          </div>
        )}
        {(dirty || msg) && f && (
          <div className="fixed bottom-4 left-4 right-4 z-30 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-panel bg-surface/95 px-4 py-3 shadow-lift ring-1 ring-line backdrop-blur lg:left-[calc(256px+2rem)]" data-save-bar>
            <p className={cn("text-[13px]", msg ? (msg.ok ? "text-available" : "text-sold") : "text-ink-700")}>{msg ? msg.text : "You have unsaved changes"}</p>
            <div className="flex gap-2">
              {dirty && <Button variant="ghost" icon={<Undo2 className="h-4 w-4" />} onClick={() => (setF(saved), setFields({}), setMsg(null))}>Undo</Button>}
              {dirty ? <Button variant="primary" busy={busy} icon={<Save className="h-4 w-4" />} onClick={() => void save()} data-save>Save settings</Button> : <Button variant="ghost" size="sm" onClick={() => setMsg(null)}>OK</Button>}
            </div>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-accent-600" : "bg-ink-200")} data-switch>
      <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all", on ? "left-6" : "left-1")} />
    </button>
  );
}

/** Draft / published, private preview link and "duplicate as template" (roadmap week 27). */
function PublishCard({ projectId, name, publish, onChange, onDuplicated }: { projectId: string; name: string; publish: { published: boolean; previewToken: string | null }; onChange: (p: { published: boolean; previewToken: string | null }) => void; onDuplicated: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dup, setDup] = useState<{ name: string; units: "available" | "keep" | "none" } | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const link = publish.previewToken && typeof window !== "undefined" ? `${window.location.origin}/preview/${publish.previewToken}` : null;

  const togglePublished = async (v: boolean) => {
    if (!v && !window.confirm("Move this project back to draft? Buyers can't see it until you publish it again.")) return;
    setBusy("publish");
    const r = await send<{ published: boolean; previewToken: string | null }>(`/api/admin/projects/${projectId}/publish`, "PUT", { published: v });
    setBusy(null);
    if (!r.ok) return setNote({ ok: false, text: r.message });
    onChange(r.data);
    setNote({ ok: true, text: v ? "Published — buyers can see the project." : "Back to draft — hidden from buyers." });
  };
  const makeLink = async () => {
    if (publish.previewToken && !window.confirm("Make a new link? The old link stops working.")) return;
    setBusy("link");
    const r = await send<{ previewToken: string }>(`/api/admin/projects/${projectId}/preview-link`, "POST");
    setBusy(null);
    if (!r.ok) return setNote({ ok: false, text: r.message });
    onChange({ ...publish, previewToken: r.data.previewToken });
  };
  const killLink = async () => {
    setBusy("kill");
    const r = await send(`/api/admin/projects/${projectId}/preview-link`, "DELETE");
    setBusy(null);
    if (r.ok) onChange({ ...publish, previewToken: null });
  };
  const duplicate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dup) return;
    setBusy("dup");
    const r = await send<{ project: { name: string }; copied: { sections: number; units: number } }>(`/api/admin/projects/${projectId}/duplicate`, "POST", dup);
    setBusy(null);
    if (!r.ok) return setNote({ ok: false, text: r.message });
    setDup(null);
    setNote({ ok: true, text: `Created “${r.data.project.name}” as a draft (${r.data.copied.sections} sections, ${r.data.copied.units} units). Pick it in the project list at the top.` });
    onDuplicated();
  };

  return (
    <Card title="Publishing" icon={<Rocket className="h-4 w-4 text-accent-400" />} actions={<Badge tone={publish.published ? "available" : "reserved"}>{publish.published ? "Published" : "Draft"}</Badge>} data-publishing>
      <div className="space-y-5">
        <label className="flex items-start justify-between gap-4">
          <span>
            <span className="block text-[14px] font-semibold text-ink-900">Published</span>
            <span className="mt-0.5 block text-[13px] text-ink-500">{publish.published ? "Buyers can find and open this project." : "Draft: only your team (signed in) and people with the preview link can see it. Enquiries are closed."}</span>
          </span>
          {busy === "publish" ? <span className="text-[12px] text-ink-500">…</span> : <Switch on={publish.published} onChange={(v) => void togglePublished(v)} label="Published" />}
        </label>
        <div>
          <p className="flex items-center gap-1.5 text-[14px] font-semibold text-ink-900"><Eye className="h-4 w-4 text-accent-400" /> Private preview link</p>
          <p className="mt-0.5 text-[13px] text-ink-500">Send it to your client to show the project before it&apos;s published. No sign-in needed.</p>
          {link ? (
            <div className="mt-2 flex items-center gap-2">
              <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-canvas/60 px-2.5 text-[12px] text-ink-900" aria-label="Preview link" data-preview-link />
              <Button size="sm" icon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* select instead */ } }}>{copied ? "Copied" : "Copy"}</Button>
            </div>
          ) : null}
          <div className="mt-2 flex gap-2">
            <Button size="sm" busy={busy === "link"} onClick={() => void makeLink()} data-make-preview>{link ? "New link" : "Create link"}</Button>
            {link && <Button size="sm" variant="ghost" busy={busy === "kill"} onClick={() => void killLink()}>Switch off</Button>}
          </div>
        </div>
        <div className="border-t border-line pt-4">
          <p className="flex items-center gap-1.5 text-[14px] font-semibold text-ink-900"><CopyPlus className="h-4 w-4 text-accent-400" /> Duplicate project</p>
          <p className="mt-0.5 text-[13px] text-ink-500">Start a new project from this one: settings, branding, texts, structure and unit types are copied. Renders and masks are not.</p>
          {dup ? (
            <form onSubmit={duplicate} className="mt-3 space-y-2.5" data-duplicate-form>
              <Input value={dup.name} onChange={(e) => setDup({ ...dup, name: e.target.value })} placeholder="New project name" aria-label="New project name" maxLength={60} required autoFocus />
              <Select value={dup.units} onChange={(e) => setDup({ ...dup, units: e.target.value as "available" | "keep" | "none" })} aria-label="Units">
                <option value="available">Copy units, all set to available</option>
                <option value="keep">Copy units with their status</option>
                <option value="none">No units (structure only)</option>
              </Select>
              <div className="flex gap-2"><Button type="submit" variant="primary" size="sm" busy={busy === "dup"}>Duplicate</Button><Button type="button" size="sm" variant="ghost" onClick={() => setDup(null)}>Cancel</Button></div>
            </form>
          ) : (
            <Button size="sm" className="mt-2" icon={<CopyPlus className="h-3.5 w-3.5" />} onClick={() => setDup({ name: `${name} (copy)`, units: "available" })} data-duplicate>Duplicate…</Button>
          )}
        </div>
        {note && <Notice tone={note.ok ? "ok" : "error"}>{note.text}</Notice>}
      </div>
    </Card>
  );
}
