"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, Languages, Save, Undo2 } from "lucide-react";
import { Link } from "@/lib/router";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, Card, Field, Notice, PageHeader, ProjectPicker, RoleGate, Spinner, inputCls } from "@/components/admin/ui";
import { api, send, useAdminProjects, type Contact, type ContentBlock } from "@/lib/adminApi";
import { cn } from "@/utils/cn";

type Lang = { code: string; label: string };
const RTL = new Set(["ur", "ar"]);
const FIELDS: { k: keyof ContentBlock; label: string; hint: string; max: number; rows?: number }[] = [
  { k: "headline", label: "Headline", hint: "Big title on the project page", max: 80 },
  { k: "tagline", label: "Tagline", hint: "One line under the headline", max: 160 },
  { k: "about", label: "About the project", hint: "A few short paragraphs", max: 2000, rows: 6 },
  { k: "ctaLabel", label: "Button text", hint: "e.g. Book a visit", max: 30 },
  { k: "contactNote", label: "Contact note", hint: "e.g. Sales office open daily 10:00–19:00", max: 200 },
  { k: "disclaimer", label: "Disclaimer", hint: "Small print under prices and renders", max: 1500, rows: 4 },
];
const filled = (b?: ContentBlock) => (b ? FIELDS.filter((f) => b[f.k].trim()).length : 0);

/** Content settings (roadmap week 26): texts, contact note and disclaimer — per language the project offers. */
export default function ContentPage() {
  const { projects, selected, choose } = useAdminProjects();
  const [langs, setLangs] = useState<Lang[]>([]);
  const [main, setMain] = useState("en");
  const [saved, setSaved] = useState<Record<string, ContentBlock> | null>(null);
  const [c, setC] = useState<Record<string, ContentBlock> | null>(null);
  const [contact, setContact] = useState<Contact | null>(null);
  const [tab, setTab] = useState("en");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!selected) return;
    setC(null);
    void api<{ content: Record<string, ContentBlock>; languages: Lang[]; defaultLanguage: string; contact: Contact }>(`/api/admin/projects/${selected}/content`).then((r) => {
      if (!r.ok) return setMsg({ ok: false, text: r.message });
      setLangs(r.data.languages);
      setMain(r.data.defaultLanguage);
      setTab(r.data.defaultLanguage);
      setSaved(r.data.content);
      setC(r.data.content);
      setContact(r.data.contact);
    });
  }, [selected]);

  const dirty = useMemo(() => !!c && JSON.stringify(c) !== JSON.stringify(saved), [c, saved]);
  const set = (k: keyof ContentBlock, v: string) => (setMsg(null), setC((x) => (x ? { ...x, [tab]: { ...x[tab], [k]: v } } : x)));
  const copyMain = () => setC((x) => (x ? { ...x, [tab]: { ...x[main] } } : x));

  const save = async () => {
    if (!c || !selected) return;
    setBusy(true);
    const r = await send<{ content: Record<string, ContentBlock> }>(`/api/admin/projects/${selected}/content`, "PUT", { content: c });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.message });
    setSaved(c);
    setMsg({ ok: true, text: "Texts saved." });
  };

  const block = c?.[tab];
  const rtl = RTL.has(tab);
  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader eyebrow="Project" title="Content" description={<>Texts buyers read, in every language of this project. Add or remove languages in <Link to="/admin/settings" className="text-accent-300 underline">Project settings</Link>.</>} actions={projects && <ProjectPicker projects={projects} value={selected} onChange={(id) => (dirty && !window.confirm("Discard your unsaved changes?") ? null : choose(id))} />} />
        {!c || !block ? (
          msg && !msg.ok ? <Notice tone="error">{msg.text}</Notice> : <Spinner />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <Card
              title={
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Language">
                  {langs.map((l) => (
                    <button key={l.code} role="tab" aria-selected={tab === l.code} onClick={() => setTab(l.code)} className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold", tab === l.code ? "bg-accent-600 text-white" : "text-ink-600 ring-1 ring-line hover:text-ink-900")} data-lang-tab={l.code}>
                      {l.label}
                      <span className="tabular-nums opacity-75">{filled(c[l.code])}/{FIELDS.length}</span>
                      {l.code === main && <span className="text-[10px] opacity-75">main</span>}
                    </button>
                  ))}
                </div>
              }
              actions={tab !== main ? <Button size="sm" variant="ghost" icon={<Copy className="h-3.5 w-3.5" />} onClick={copyMain}>Copy from {langs.find((l) => l.code === main)?.label}</Button> : undefined}
            >
              <div className="space-y-4" dir={rtl ? "rtl" : "ltr"} lang={tab} data-content-form>
                {FIELDS.map((f) => (
                  <Field key={f.k} label={f.label} hint={<span dir="ltr">{f.hint} · {block[f.k].length}/{f.max}</span>} htmlFor={`c-${f.k}`}>
                    {f.rows ? (
                      <textarea id={`c-${f.k}`} value={block[f.k]} onChange={(e) => set(f.k, e.target.value)} rows={f.rows} maxLength={f.max} className={cn(inputCls, "h-auto py-2 leading-relaxed", rtl && "text-[15px]")} />
                    ) : (
                      <input id={`c-${f.k}`} value={block[f.k]} onChange={(e) => set(f.k, e.target.value)} maxLength={f.max} className={cn(inputCls, rtl && "text-[15px]")} />
                    )}
                  </Field>
                ))}
              </div>
            </Card>
            <div className="space-y-4">
              <Card title="Contact details" icon={<Languages className="h-4 w-4 text-accent-400" />}>
                <dl className="space-y-2 text-[13px]">
                  {(["name", "phone", "whatsapp", "email", "address"] as const).map((k) => (
                    <div key={k} className="flex justify-between gap-3"><dt className="capitalize text-ink-500">{k}</dt><dd className="truncate text-right text-ink-900">{contact?.[k] ?? <span className="text-ink-400">—</span>}</dd></div>
                  ))}
                </dl>
                <p className="mt-3 text-[12px] text-ink-500">Numbers and e-mail are the same in every language — change them in <Link to="/admin/settings" className="text-accent-300 underline">Project settings</Link>. The contact note on the left is per language.</p>
              </Card>
              <Card title="Completeness">
                <ul className="space-y-1.5 text-[13px]">
                  {langs.map((l) => (
                    <li key={l.code} className="flex items-center justify-between"><span className="text-ink-700">{l.label}</span><Badge tone={filled(c[l.code]) === FIELDS.length ? "available" : filled(c[l.code]) ? "reserved" : "neutral"}>{filled(c[l.code])}/{FIELDS.length}</Badge></li>
                  ))}
                </ul>
              </Card>
              {msg && <Notice tone={msg.ok ? "ok" : "error"}>{msg.text}</Notice>}
              <div className="flex justify-end gap-2">
                {dirty && <Button variant="ghost" icon={<Undo2 className="h-4 w-4" />} onClick={() => setC(saved)}>Undo</Button>}
                <Button variant="primary" busy={busy} disabled={!dirty} icon={<Save className="h-4 w-4" />} onClick={() => void save()} data-save>Save texts</Button>
              </div>
            </div>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
