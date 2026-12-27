"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Plus, Send, Users } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminShell";
import { InviteLink } from "@/components/admin/InviteLink";
import { Badge, Button, Card, EmptyState, Field, Input, Notice, PageHeader, RoleGate, Select, Spinner } from "@/components/admin/ui";
import { api, send, timeAgo, type Invite, type OrgSummary } from "@/lib/adminApi";
import type { Role } from "@/lib/auth";

/**
 * Organisations (roadmap week 23, super admin only): create a client company and invite its first admin by e-mail.
 * Each company only ever sees its own projects, units, leads and team.
 */
export default function OrganisationsPage() {
  const [orgs, setOrgs] = useState<OrgSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", slug: "", adminEmail: "" });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ name: string; invite: Invite | null } | null>(null);
  const [inviteFor, setInviteFor] = useState<OrgSummary | null>(null);

  const load = useCallback(async () => {
    const r = await api<{ organisations: OrgSummary[] }>("/api/admin/organisations");
    if (!r.ok) return setError(r.message);
    setOrgs(r.data.organisations);
    setError(null);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFields({});
    setCreated(null);
    const r = await send<{ organisation: { id: string; name: string; slug: string }; invite: Invite | null }>("/api/admin/organisations", "POST", form);
    setBusy(false);
    if (!r.ok) return setError(r.message), setFields(r.fields ?? {});
    setError(null);
    setCreated({ name: r.data.organisation.name, invite: r.data.invite });
    setForm({ name: "", slug: "", adminEmail: "" });
    void load();
  };

  return (
    <RoleGate roles={["SUPER_ADMIN"]}>
      <AdminPage>
        <PageHeader eyebrow="Company" title="Organisations" description="Client companies on the platform. Each one sees only its own projects, units, leads and team." />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Card title={`Companies${orgs ? ` (${orgs.length})` : ""}`} icon={<Building2 className="h-4 w-4 text-accent-400" />} bodyClassName="p-0">
            {!orgs ? (
              error ? <Notice tone="error" className="m-4">{error}</Notice> : <Spinner />
            ) : orgs.length === 0 ? (
              <EmptyState title="No companies yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-[13px]" data-orgs>
                  <thead className="text-left text-[11px] uppercase tracking-[0.1em] text-ink-500">
                    <tr className="border-b border-line"><th className="px-5 py-3">Company</th><th className="px-3 py-3">Members</th><th className="px-3 py-3">Projects</th><th className="px-3 py-3">Invites</th><th className="px-3 py-3">Since</th><th className="px-3 py-3" /></tr>
                  </thead>
                  <tbody>
                    {orgs.map((o) => (
                      <tr key={o.id} className="border-b border-line/60 last:border-0" data-org={o.slug}>
                        <td className="px-5 py-3">
                          <p className="font-semibold text-ink-900">{o.name}</p>
                          <p className="text-[12px] text-ink-500">/c/{o.slug}</p>
                        </td>
                        <td className="px-3 py-3 tabular-nums text-ink-700"><Users className="mr-1 inline h-3.5 w-3.5 text-ink-400" />{o.users}</td>
                        <td className="px-3 py-3 tabular-nums text-ink-700">{o.projects}</td>
                        <td className="px-3 py-3">{o.pendingInvites ? <Badge tone="reserved">{o.pendingInvites} pending</Badge> : <span className="text-ink-400">—</span>}</td>
                        <td className="px-3 py-3 text-[12px] text-ink-500">{timeAgo(o.createdAt)}</td>
                        <td className="px-3 py-3 text-right"><Button size="sm" icon={<Send className="h-3.5 w-3.5" />} onClick={() => setInviteFor(o)}>Invite</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="space-y-6">
            <Card title="New company" icon={<Plus className="h-4 w-4 text-accent-400" />}>
              <form onSubmit={create} className="space-y-3.5" data-new-org>
                <Field label="Company name" htmlFor="o-name" error={fields.name}><Input id="o-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Bahria Homes" invalid={!!fields.name} required maxLength={80} /></Field>
                <Field label="Public link (optional)" htmlFor="o-slug" error={fields.slug} hint="Made from the name if empty, e.g. /c/bahria-homes"><Input id="o-slug" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} placeholder="bahria-homes" maxLength={60} /></Field>
                <Field label="First admin's e-mail (optional)" htmlFor="o-mail" error={fields.adminEmail} hint="They get an invite to set their own password."><Input id="o-mail" type="email" value={form.adminEmail} onChange={(e) => setForm({ ...form, adminEmail: e.target.value })} placeholder="owner@company.com" invalid={!!fields.adminEmail} /></Field>
                {error && orgs && <Notice tone="error">{error}</Notice>}
                <Button type="submit" variant="primary" busy={busy} className="w-full" data-create-org>Create company</Button>
              </form>
              {created && (
                created.invite?.link ? <InviteLink email={created.invite.email} link={created.invite.link} emailed={created.invite.emailed} /> : <Notice tone="ok" className="mt-3">Created {created.name}. Invite its admin from the list.</Notice>
              )}
            </Card>
            {inviteFor && <InviteToOrg org={inviteFor} onDone={() => void load()} onClose={() => setInviteFor(null)} />}
          </div>
        </div>
      </AdminPage>
    </RoleGate>
  );
}

function InviteToOrg({ org, onDone, onClose }: { org: OrgSummary; onDone: () => void; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("CLIENT_ADMIN");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [made, setMade] = useState<Invite | null>(null);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await send<{ invite: Invite }>("/api/admin/invites", "POST", { email, role, organizationId: org.id });
    setBusy(false);
    if (!r.ok) return setErr(r.message);
    setMade(r.data.invite);
    setEmail("");
    onDone();
  };
  return (
    <Card title={`Invite to ${org.name}`} actions={<button onClick={onClose} className="text-[12px] font-semibold text-ink-500 hover:text-ink-900">Close</button>}>
      <form onSubmit={go} className="space-y-3">
        <Field label="E-mail" htmlFor="io-mail"><Input id="io-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="name@company.com" /></Field>
        <Field label="Role" htmlFor="io-role">
          <Select id="io-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="CLIENT_ADMIN">Admin — projects, units, team</option>
            <option value="SALES_AGENT">Sales agent — units (read) and leads</option>
          </Select>
        </Field>
        {err && <Notice tone="error">{err}</Notice>}
        <Button type="submit" variant="primary" busy={busy} className="w-full" icon={<Send className="h-4 w-4" />}>Send invite</Button>
      </form>
      {made?.link && <InviteLink email={made.email} link={made.link} emailed={made.emailed} />}
    </Card>
  );
}
