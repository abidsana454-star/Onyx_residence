"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, ImageUp, RotateCcw, Save, Undo2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Badge, Button, Card, Field, Notice, PageHeader, RoleGate, Spinner, inputCls } from "@/components/admin/ui";
import { api, send } from "@/lib/adminApi";
import { API_URL, getToken } from "@/lib/auth";
import { SITE_GROUPS, getPath, type SiteField, type SiteValues } from "@/lib/siteContent";
import content from "@/content/company.json";
import { cn } from "@/utils/cn";

/**
 * Admin → Website (Dec 2026): change the public home page without code — texts, renders, prices, contact.
 * Empty field = the original text from the site. Changes show on the next visit to the site.
 * Only the studio owner (super admin) can save.
 */
export default function WebsitePage() {
  const [saved, setSaved] = useState<SiteValues | null>(null);
  const [vals, setVals] = useState<SiteValues>({});
  const [meta, setMeta] = useState<{ updatedAt: string | null; by: string | null }>({ updatedAt: null, by: null });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void api<{ values: SiteValues; updatedAt: string | null; by: string | null }>("/api/site-content").then((r) => {
      if (!r.ok) return setMsg({ ok: false, text: r.message });
      setSaved(r.data.values);
      setVals(r.data.values);
      setMeta({ updatedAt: r.data.updatedAt, by: r.data.by });
    });
  }, []);

  const dirty = useMemo(() => saved !== null && JSON.stringify(clean(vals)) !== JSON.stringify(clean(saved)), [vals, saved]);
  const changed = Object.keys(clean(vals)).length;

  const save = async () => {
    setBusy(true);
    setMsg(null);
    const r = await send<{ values: SiteValues; updatedAt: string; by: string | null }>("/api/admin/site-content", "PUT", { values: clean(vals) });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.message });
    setSaved(r.data.values);
    setVals(r.data.values);
    setMeta({ updatedAt: r.data.updatedAt, by: r.data.by });
    setMsg({ ok: true, text: "Saved. Open the website (or reload it) to see the changes." });
  };

  return (
    <AdminPage>
      <PageHeader
        eyebrow="Website"
        title="Home page"
        description="Change texts, renders, prices and contact details of the public website. An empty field shows the original."
        actions={
          <div className="flex flex-wrap gap-2">
            <a href="/" target="_blank" rel="noreferrer">
              <Button variant="ghost" icon={<ExternalLink className="h-4 w-4" />}>Open website</Button>
            </a>
            <Button variant="ghost" icon={<Undo2 className="h-4 w-4" />} disabled={!dirty || busy} onClick={() => saved && setVals(saved)}>
              Undo
            </Button>
            <Button variant="primary" icon={<Save className="h-4 w-4" />} busy={busy} disabled={!dirty} onClick={save} data-website-save>
              Save changes
            </Button>
          </div>
        }
      />
      <RoleGate roles={["SUPER_ADMIN"]}>
        {msg && (
          <Notice tone={msg.ok ? "ok" : "error"} className="mb-5">
            {msg.text}
          </Notice>
        )}
        {saved === null && !msg ? (
          <Spinner />
        ) : (
          <>
            <p className="mb-5 text-[13px] text-ink-500">
              {changed ? <Badge>{changed} changed</Badge> : "Showing the original site."}
              {meta.updatedAt && <> · Last saved {new Date(meta.updatedAt).toLocaleString()}{meta.by ? ` by ${meta.by}` : ""}</>}
            </p>
            <div className="space-y-5" data-website-form>
              {SITE_GROUPS.map((g) => (
                <Card key={g.id} title={g.title} data-website-group={g.id}>
                  <p className="-mt-1 mb-4 text-[13px] text-ink-500">{g.text}</p>
                  <div className="grid gap-4 md:grid-cols-2">
                    {g.fields.map((f) => (
                      <FieldInput key={f.path} f={f} value={vals[f.path]} set={(v) => (setMsg(null), setVals((x) => ({ ...x, [f.path]: v })))} />
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          </>
        )}
      </RoleGate>
    </AdminPage>
  );
}

const clean = (v: SiteValues) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== "" && x !== null && x !== undefined));

function FieldInput({ f, value, set }: { f: SiteField; value: string | number | undefined; set: (v: string | number) => void }) {
  const original = getPath(content, f.path) as string | number | undefined;
  const id = `w-${f.path.replace(/\./g, "-")}`;
  const v = value ?? "";
  const reset = v !== "" ? (
    <button type="button" onClick={() => set("")} className="inline-flex items-center gap-1 text-[12px] text-accent-600 hover:underline">
      <RotateCcw className="h-3 w-3" /> Original
    </button>
  ) : null;
  if (f.kind === "image") return <ImageInput id={id} f={f} value={String(v)} original={String(original ?? "")} set={set} reset={reset} />;
  const hint = (
    <span className="flex flex-wrap items-center gap-2">
      {f.hint && <span>{f.hint}</span>}
      {f.max && <span>{String(v || original || "").length}/{f.max}</span>}
      {reset}
    </span>
  );
  return (
    <Field label={f.label} hint={hint} htmlFor={id} className={f.kind === "long" ? "md:col-span-2" : undefined}>
      {f.kind === "long" ? (
        <textarea id={id} rows={3} maxLength={f.max} value={String(v)} placeholder={String(original ?? "")} onChange={(e) => set(e.target.value)} className={cn(inputCls, "h-auto py-2 leading-relaxed")} />
      ) : (
        <input
          id={id}
          inputMode={f.kind === "number" ? "decimal" : f.kind === "phone" ? "tel" : undefined}
          maxLength={f.max}
          value={String(v)}
          placeholder={original === undefined ? "" : String(original)}
          onChange={(e) => set(f.kind === "number" && e.target.value.trim() !== "" && !Number.isNaN(+e.target.value.replace(/,/g, "")) ? +e.target.value.replace(/,/g, "") : e.target.value)}
          className={inputCls}
        />
      )}
    </Field>
  );
}

function ImageInput({ id, f, value, original, set, reset }: { id: string; f: SiteField; value: string; original: string; set: (v: string) => void; reset: React.ReactNode }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const shown = value || original;
  const src = shown.startsWith("/api/") ? `${API_URL}${shown}` : shown;
  const upload = async (fl: File) => {
    setBusy(true);
    setErr("");
    try {
      const fd = new FormData();
      fd.append("file", fl);
      const t = getToken();
      const r = await fetch(`${API_URL}/api/admin/site-content/image`, { method: "POST", headers: t ? { Authorization: `Bearer ${t}` } : {}, body: fd });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) setErr(b?.error?.message ?? "Upload failed.");
      else set(b.url);
    } catch {
      setErr("Server not reachable.");
    }
    setBusy(false);
  };
  return (
    <Field label={f.label} hint={<span className="flex gap-2">{err ? <span className="text-red-600">{err}</span> : "JPG, PNG or WebP, up to 12 MB"}{reset}</span>} htmlFor={id}>
      <div className="flex items-center gap-3">
        <div className="h-20 w-32 shrink-0 overflow-hidden rounded-lg border border-line bg-canvas">{shown && <img src={src} alt="" className="h-full w-full object-cover" />}</div>
        <input ref={file} id={id} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <Button size="sm" icon={<ImageUp className="h-4 w-4" />} busy={busy} onClick={() => file.current?.click()}>
          Upload new
        </Button>
      </div>
    </Field>
  );
}
