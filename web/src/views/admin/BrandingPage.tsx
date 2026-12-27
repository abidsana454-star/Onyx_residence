"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, Palette, Save, Undo2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Button, Card, Field, Notice, PageHeader, ProjectPicker, RoleGate, Select, Spinner } from "@/components/admin/ui";
import { api, imageToDataUrl, send, useAdminProjects, type Branding, type FontOption } from "@/lib/adminApi";
import { cn } from "@/utils/cn";

type Img = "logoUrl" | "faviconUrl" | "shareImageUrl";
const GOOGLE: Record<string, string> = { inter: "Inter:wght@400;600", montserrat: "Montserrat:wght@400;600", "dm-sans": "DM+Sans:wght@400;600", playfair: "Playfair+Display:wght@500;600", cormorant: "Cormorant+Garamond:wght@500;600", lora: "Lora:wght@500;600" };

/** Text colour that stays readable on a background (WCAG luminance). */
function onColor(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#0B1416" : "#FFFFFF";
}

/** Branding settings (roadmap week 26): logo, colours, fonts, favicon and share image per project — with a live preview. */
export default function BrandingPage() {
  const { projects, selected, project, choose } = useAdminProjects();
  const [saved, setSaved] = useState<Branding | null>(null);
  const [b, setB] = useState<Branding | null>(null);
  const [fonts, setFonts] = useState<FontOption[]>([]);
  const [info, setInfo] = useState<{ name: string; tagline: string | null; city: string | null } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const inputs = { logoUrl: useRef<HTMLInputElement>(null), faviconUrl: useRef<HTMLInputElement>(null), shareImageUrl: useRef<HTMLInputElement>(null) };

  useEffect(() => {
    if (!selected) return;
    setB(null);
    void api<{ branding: Branding; fonts: FontOption[]; project: { name: string; tagline: string | null; city: string | null } }>(`/api/admin/projects/${selected}/branding`).then((r) => {
      if (!r.ok) return setMsg({ ok: false, text: r.message });
      setSaved(r.data.branding);
      setB(r.data.branding);
      setFonts(r.data.fonts);
      setInfo(r.data.project);
    });
  }, [selected]);

  // load the two chosen fonts for the preview
  useEffect(() => {
    if (!b) return;
    const fam = [GOOGLE[b.headingFont], GOOGLE[b.bodyFont]].filter(Boolean).join("&family=");
    const id = "branding-preview-fonts";
    let link = document.getElementById(id) as HTMLLinkElement | null;
    if (!link) link = Object.assign(document.createElement("link"), { id, rel: "stylesheet" });
    link.href = `https://fonts.googleapis.com/css2?family=${fam}&display=swap`;
    document.head.appendChild(link);
  }, [b?.headingFont, b?.bodyFont]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = useMemo(() => !!b && !!saved && JSON.stringify(b) !== JSON.stringify(saved), [b, saved]);
  const set = <K extends keyof Branding>(k: K, v: Branding[K]) => (setMsg(null), setFields((f) => ({ ...f, [k]: "" })), setB((x) => (x ? { ...x, [k]: v } : x)));
  const font = (id: string) => fonts.find((f) => f.id === id)?.css ?? "inherit";

  const pickImage = async (k: Img, file: File | undefined) => {
    if (!file) return;
    try {
      const max = k === "faviconUrl" ? 256 : k === "logoUrl" ? 800 : 1200;
      if (file.type === "image/svg+xml" && k !== "shareImageUrl") {
        if (file.size > 200 * 1024) throw new Error("SVG is larger than 200 KB");
        const text = await file.text();
        set(k, `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`);
        return;
      }
      if (k === "shareImageUrl") {
        const bmp = await createImageBitmap(file);
        const ratio = bmp.width / bmp.height;
        bmp.close();
        if (ratio < 1.6 || ratio > 2.1) setFields((f) => ({ ...f, shareImageUrl: "Best size is 1200 × 630 (wide). This picture will be cropped in link previews." }));
      }
      set(k, await imageToDataUrl(file, max));
    } catch (e) {
      setFields((f) => ({ ...f, [k]: (e as Error).message }));
    }
  };

  const save = async () => {
    if (!b || !selected) return;
    setBusy(true);
    const r = await send<{ branding: Branding }>(`/api/admin/projects/${selected}/branding`, "PUT", b);
    setBusy(false);
    if (!r.ok) {
      setMsg({ ok: false, text: r.message });
      setFields(r.fields ?? {});
      return;
    }
    setSaved(r.data.branding);
    setB(r.data.branding);
    setMsg({ ok: true, text: "Branding saved." });
  };

  const name = info?.name ?? project?.name ?? "Your project";
  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage wide>
        <PageHeader eyebrow="Project" title="Branding" description="The look of this project for buyers. Every change shows in the preview at once; nothing changes on the website until you save." actions={projects && <ProjectPicker projects={projects} value={selected} onChange={(id) => (dirty && !window.confirm("Discard your unsaved changes?") ? null : choose(id))} />} />
        {!b ? (
          msg && !msg.ok ? <Notice tone="error">{msg.text}</Notice> : <Spinner />
        ) : (
          <div className="grid gap-6 xl:grid-cols-[420px_minmax(0,1fr)]">
            <div className="space-y-4" data-branding-form>
              <Card title="Logo & icons" icon={<ImagePlus className="h-4 w-4 text-accent-400" />}>
                <div className="space-y-4">
                  {([["logoUrl", "Logo", "PNG or SVG with a transparent background", "h-12 w-32"], ["faviconUrl", "Favicon (browser tab icon)", "Square, at least 64 × 64 px", "h-12 w-12"], ["shareImageUrl", "Share image (WhatsApp, Facebook links)", "1200 × 630 px", "h-14 w-28"]] as [Img, string, string, string][]).map(([k, label, hint, box]) => (
                    <Field key={k} label={label} hint={hint} error={fields[k]}>
                      <div className="flex items-center gap-3">
                        <div className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-line bg-[repeating-conic-gradient(#ffffff10_0_25%,transparent_0_50%)] bg-[length:12px_12px] p-1", box)}>
                          {b[k] ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={b[k]!} alt="" className="max-h-full max-w-full object-contain" />
                          ) : (
                            <ImagePlus className="h-4 w-4 text-ink-400" />
                          )}
                        </div>
                        <Button size="sm" onClick={() => inputs[k].current?.click()} data-upload={k}>{b[k] ? "Replace" : "Upload"}</Button>
                        {b[k] && <Button size="sm" variant="ghost" onClick={() => set(k, null)}>Remove</Button>}
                        <input ref={inputs[k]} type="file" accept={k === "shareImageUrl" ? "image/jpeg,image/png,image/webp" : "image/png,image/svg+xml,image/webp,image/jpeg"} className="sr-only" onChange={(e) => (void pickImage(k, e.target.files?.[0]), (e.target.value = ""))} aria-label={label} data-file={k} />
                      </div>
                    </Field>
                  ))}
                </div>
              </Card>
              <Card title="Colours & fonts" icon={<Palette className="h-4 w-4 text-accent-400" />}>
                <div className="grid grid-cols-2 gap-3">
                  {([["primaryColor", "Main colour"], ["accentColor", "Accent colour"]] as const).map(([k, label]) => (
                    <Field key={k} label={label} error={fields[k]}>
                      <div className="flex items-center gap-2 rounded-xl border border-line bg-canvas/60 px-2">
                        <input type="color" value={b[k]} onChange={(e) => set(k, e.target.value.toUpperCase())} className="h-8 w-9 cursor-pointer rounded border-0 bg-transparent" aria-label={`${label} picker`} />
                        <input value={b[k]} onChange={(e) => set(k, e.target.value.toUpperCase())} maxLength={7} className="h-10 min-w-0 flex-1 bg-transparent text-[14px] uppercase text-ink-900 outline-none" aria-label={label} data-color={k} />
                      </div>
                    </Field>
                  ))}
                  <Field label="Heading font"><Select value={b.headingFont} onChange={(e) => set("headingFont", e.target.value)} data-font="heading">{fonts.map((f) => <option key={f.id} value={f.id}>{f.label} · {f.kind}</option>)}</Select></Field>
                  <Field label="Text font"><Select value={b.bodyFont} onChange={(e) => set("bodyFont", e.target.value)}>{fonts.map((f) => <option key={f.id} value={f.id}>{f.label} · {f.kind}</option>)}</Select></Field>
                </div>
              </Card>
              {msg && <Notice tone={msg.ok ? "ok" : "error"}>{msg.text}</Notice>}
              <div className="flex justify-end gap-2">
                {dirty && <Button variant="ghost" icon={<Undo2 className="h-4 w-4" />} onClick={() => (setB(saved), setFields({}))}>Undo</Button>}
                <Button variant="primary" busy={busy} disabled={!dirty} icon={<Save className="h-4 w-4" />} onClick={() => void save()} data-save>Save branding</Button>
              </div>
            </div>

            {/* live preview */}
            <div className="min-w-0 space-y-4" data-branding-preview>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-500">Live preview</p>
              {/* browser tab */}
              <div className="overflow-hidden rounded-panel border border-line bg-[#e9ecef] shadow-soft">
                <div className="flex items-center gap-2 px-3 pt-2.5">
                  <span className="flex h-8 max-w-[240px] items-center gap-2 rounded-t-lg bg-white px-3 text-[12px] text-[#222]">
                    {b.faviconUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={b.faviconUrl} alt="" className="h-4 w-4 object-contain" />
                    ) : (
                      <span className="h-4 w-4 rounded-sm" style={{ background: b.primaryColor }} />
                    )}
                    <span className="truncate">{name}</span>
                  </span>
                </div>
                <div className="bg-white" style={{ fontFamily: font(b.bodyFont) }}>
                  <div className="flex items-center justify-between px-6 py-4" style={{ background: b.primaryColor, color: onColor(b.primaryColor) }}>
                    {b.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={b.logoUrl} alt="Logo" className="h-8 max-w-[160px] object-contain" />
                    ) : (
                      <span className="text-[18px] font-semibold tracking-wide" style={{ fontFamily: font(b.headingFont) }}>{name}</span>
                    )}
                    <span className="hidden gap-5 text-[13px] opacity-90 sm:flex"><span>Residences</span><span>Location</span><span>Contact</span></span>
                  </div>
                  <div className="px-6 py-10" style={{ background: `linear-gradient(135deg, ${b.primaryColor}14, ${b.accentColor}22)` }}>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.25em]" style={{ color: b.accentColor }}>{info?.city ?? "Lahore"}</p>
                    <h3 className="mt-2 text-[36px] leading-tight text-[#10181a]" style={{ fontFamily: font(b.headingFont) }}>{info?.tagline || `Welcome to ${name}`}</h3>
                    <p className="mt-2 max-w-md text-[14px] text-[#4b5759]">Choose your home in 3D — see availability, prices and plans for every unit.</p>
                    <div className="mt-5 flex gap-2">
                      <span className="rounded-full px-5 py-2.5 text-[13px] font-semibold" style={{ background: b.accentColor, color: onColor(b.accentColor) }}>Book a visit</span>
                      <span className="rounded-full border px-5 py-2.5 text-[13px] font-semibold" style={{ borderColor: b.primaryColor, color: b.primaryColor }}>See units</span>
                    </div>
                  </div>
                  <div className="grid gap-3 px-6 pb-8 sm:grid-cols-3">
                    {["A.3.02", "B.5.01", "C.2.04"].map((c, i) => (
                      <div key={c} className="rounded-xl border border-[#e3e7e8] p-3">
                        <p className="text-[15px] font-semibold text-[#10181a]" style={{ fontFamily: font(b.headingFont) }}>Unit {c}</p>
                        <p className="text-[12px] text-[#6b7779]">{2 + i} rooms · {84 + i * 21} m²</p>
                        <span className="mt-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: `${b.accentColor}26`, color: b.primaryColor }}>Available</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {/* link preview */}
              <div className="max-w-md overflow-hidden rounded-xl border border-line bg-[#1f2c33] text-[#e9edef] shadow-soft" aria-label="Link preview">
                <div className="aspect-[1200/630] bg-[#111b21]">
                  {b.shareImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.shareImageUrl} alt="Share image" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-[12px] text-[#8696a0]">No share image — links show without a picture</div>
                  )}
                </div>
                <div className="px-3 py-2">
                  <p className="text-[13px] font-semibold">{name}</p>
                  <p className="truncate text-[12px] text-[#8696a0]">{info?.tagline || "3D sales experience"}</p>
                </div>
              </div>
              <p className="text-[12px] text-ink-500">Contrast is checked for you: text on the main and accent colours switches to dark or light so it stays readable.</p>
            </div>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
