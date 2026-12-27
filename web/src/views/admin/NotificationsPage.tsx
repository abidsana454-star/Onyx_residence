"use client";

import { useEffect, useMemo, useState } from "react";
import { BellRing, Mail, MessageCircle, Save, Undo2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { Switch } from "@/views/admin/ProjectSettingsPage";
import { Badge, Button, Card, Field, Input, Notice, PageHeader, ProjectPicker, RoleGate, Spinner, inputCls } from "@/components/admin/ui";
import { api, ROLE_LABEL, send, useAdminProjects, type Notifications } from "@/lib/adminApi";
import type { Role } from "@/lib/auth";
import { cn } from "@/utils/cn";

type Member = { id: string; name: string; email: string; role: Role };

/** Notification settings (roadmap week 26): who gets the lead e-mails, the agent alert, and the WhatsApp number buyers reach. */
export default function NotificationsPage() {
  const { projects, selected, project, choose } = useAdminProjects();
  const [saved, setSaved] = useState<Notifications | null>(null);
  const [n, setN] = useState<Notifications | null>(null);
  const [emailsText, setEmailsText] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [meta, setMeta] = useState<{ fallback: string | null; emailReady: boolean } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!selected) return;
    setN(null);
    void api<{ notifications: Notifications; members: Member[]; fallback: string | null; emailReady: boolean }>(`/api/admin/projects/${selected}/notifications`).then((r) => {
      if (!r.ok) return setMsg({ ok: false, text: r.message });
      setSaved(r.data.notifications);
      setN(r.data.notifications);
      setEmailsText(r.data.notifications.emails.join(", "));
      setMembers(r.data.members);
      setMeta({ fallback: r.data.fallback, emailReady: r.data.emailReady });
    });
  }, [selected]);

  const body = useMemo(() => (n ? { ...n, emails: emailsText } : null), [n, emailsText]);
  const dirty = !!n && !!saved && (JSON.stringify(n) !== JSON.stringify(saved) || emailsText !== saved.emails.join(", "));
  const set = <K extends keyof Notifications>(k: K, v: Notifications[K]) => (setMsg(null), setFields((f) => ({ ...f, [k]: "" })), setN((x) => (x ? { ...x, [k]: v } : x)));
  const toggleMember = (id: string) => n && set("memberIds", n.memberIds.includes(id) ? n.memberIds.filter((x) => x !== id) : [...n.memberIds, id]);

  const save = async () => {
    if (!body || !selected) return;
    setBusy(true);
    const r = await send<{ notifications: Notifications }>(`/api/admin/projects/${selected}/notifications`, "PUT", body);
    setBusy(false);
    if (!r.ok) {
      setMsg({ ok: false, text: r.message });
      setFields(r.fields ?? {});
      return;
    }
    setSaved(r.data.notifications);
    setN(r.data.notifications);
    setEmailsText(r.data.notifications.emails.join(", "));
    setMsg({ ok: true, text: "Notification settings saved." });
  };

  const recipients = n ? [...members.filter((m) => n.memberIds.includes(m.id)).map((m) => m.email), ...emailsText.split(/[,;\s]+/).filter(Boolean)] : [];
  const waPreview = n?.whatsapp ? `https://wa.me/${n.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(n.whatsappMessage.replace(/\{project\}/g, project?.name ?? "").replace(/\{unit\}/g, "A.3.02"))}` : null;

  return (
    <RoleGate roles={["SUPER_ADMIN", "CLIENT_ADMIN"]}>
      <AdminPage>
        <PageHeader eyebrow="Project" title="Notifications" description="Who hears about a new lead for this project, and which WhatsApp number buyers reach from the website." actions={projects && <ProjectPicker projects={projects} value={selected} onChange={(id) => (dirty && !window.confirm("Discard your unsaved changes?") ? null : choose(id))} />} />
        {!n ? (
          msg && !msg.ok ? <Notice tone="error">{msg.text}</Notice> : <Spinner />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2" data-notifications>
            <Card title="Lead e-mails" icon={<Mail className="h-4 w-4 text-accent-400" />}>
              {meta && !meta.emailReady && <Notice tone="warn" className="mb-4">E-mail sending isn&apos;t set up on this server yet (RESEND_API_KEY). Settings are saved and start working as soon as it is.</Notice>}
              <p className="mb-2 text-[12px] font-semibold text-ink-600">Team members</p>
              <ul className="space-y-1.5" data-member-list>
                {members.map((m) => (
                  <li key={m.id}>
                    <label className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2", n.memberIds.includes(m.id) ? "border-accent-500 bg-accent-50" : "border-line hover:border-ink-300")}>
                      <input type="checkbox" checked={n.memberIds.includes(m.id)} onChange={() => toggleMember(m.id)} data-member={m.email} />
                      <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold text-ink-900">{m.name}</span><span className="block truncate text-[12px] text-ink-500">{m.email}</span></span>
                      <Badge>{ROLE_LABEL[m.role]}</Badge>
                    </label>
                  </li>
                ))}
              </ul>
              <Field label="Other e-mail addresses" htmlFor="n-emails" hint="Separate with commas — e.g. a shared sales inbox" error={fields.emails} className="mt-4">
                <Input id="n-emails" value={emailsText} onChange={(e) => (setMsg(null), setEmailsText(e.target.value))} placeholder="sales@company.com, owner@company.com" invalid={!!fields.emails} data-extra-emails />
              </Field>
              <p className="mt-3 text-[12px] text-ink-500">
                {recipients.length ? <>A new lead goes to <b className="text-ink-800">{recipients.length}</b> address{recipients.length === 1 ? "" : "es"}.</> : <>Nobody chosen — leads go to the server&apos;s default address{meta?.fallback ? ` (${meta.fallback})` : ""}.</>}
              </p>
            </Card>
            <div className="space-y-6">
              <Card title="Agent alert" icon={<BellRing className="h-4 w-4 text-accent-400" />}>
                <label className="flex items-start justify-between gap-4">
                  <span><span className="block text-[14px] font-semibold text-ink-900">E-mail the agent a lead is assigned to</span><span className="mt-0.5 block text-[13px] text-ink-500">When an admin assigns a lead in the Leads inbox, that agent gets the lead by e-mail.</span></span>
                  <Switch on={n.notifyAssignee} onChange={(v) => set("notifyAssignee", v)} label="E-mail the assigned agent" />
                </label>
              </Card>
              <Card title="WhatsApp" icon={<MessageCircle className="h-4 w-4 text-accent-400" />}>
                <div className="space-y-3">
                  <Field label="WhatsApp number" htmlFor="n-wa" hint="With country code. The WhatsApp button on the website opens a chat with this number." error={fields.whatsapp}>
                    <Input id="n-wa" value={n.whatsapp ?? ""} onChange={(e) => set("whatsapp", e.target.value || null)} placeholder="+92 300 1234567" inputMode="tel" invalid={!!fields.whatsapp} data-whatsapp />
                  </Field>
                  <Field label="First message" htmlFor="n-wam" hint="{project} and {unit} are filled in automatically" error={fields.whatsappMessage}>
                    <textarea id="n-wam" value={n.whatsappMessage} onChange={(e) => set("whatsappMessage", e.target.value)} rows={2} maxLength={300} className={cn(inputCls, "h-auto py-2")} />
                  </Field>
                  {waPreview && <a href={waPreview} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-available hover:underline"><MessageCircle className="h-4 w-4" /> Test the WhatsApp link</a>}
                </div>
              </Card>
              {msg && <Notice tone={msg.ok ? "ok" : "error"}>{msg.text}</Notice>}
              <div className="flex justify-end gap-2">
                {dirty && <Button variant="ghost" icon={<Undo2 className="h-4 w-4" />} onClick={() => (setN(saved), setEmailsText(saved?.emails.join(", ") ?? ""), setFields({}))}>Undo</Button>}
                <Button variant="primary" busy={busy} disabled={!dirty} icon={<Save className="h-4 w-4" />} onClick={() => void save()} data-save>Save</Button>
              </div>
            </div>
          </div>
        )}
      </AdminPage>
    </RoleGate>
  );
}
