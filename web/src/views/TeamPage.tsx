"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Clock, Loader, LogOut, Mail, RefreshCw, Send, Trash2, UserPlus, Users, X } from "lucide-react";
import { InviteLink } from "@/components/admin/InviteLink";
import { api, send as sendJson, timeAgo, type Invite } from "@/lib/adminApi";
import { apiFetch, logout, useSession, type Role } from "@/lib/auth";
import { useNavigate } from "@/lib/router";
import { cn } from "@/utils/cn";

type Member = { id: string; name: string; email: string; role: Role; createdAt: string; lastLoginAt: string | null; you: boolean };

const ROLE_LABEL: Record<Role, string> = { SUPER_ADMIN: "Super admin", CLIENT_ADMIN: "Admin", SALES_AGENT: "Sales agent" };
const ROLE_HINT: Record<Role, string> = {
  SUPER_ADMIN: "Everything, all companies",
  CLIENT_ADMIN: "Projects, units, imports, team and leads",
  SALES_AGENT: "Leads, and units to look at (no editing)",
};
const ROLE_STYLE: Record<Role, string> = {
  SUPER_ADMIN: "bg-accent-100 text-accent-300",
  CLIENT_ADMIN: "bg-available-soft text-available",
  SALES_AGENT: "bg-reserved-soft text-reserved",
};

const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Never");

/** Team page: admins add / remove members of their own company. */
export default function TeamPage() {
  const navigate = useNavigate();
  const { user } = useSession();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "CLIENT_ADMIN" as Role });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  // invites (roadmap week 23): the default way to add someone — they choose their own password
  const [mode, setMode] = useState<"invite" | "password">("invite");
  const [invites, setInvites] = useState<Invite[]>([]);
  const [made, setMade] = useState<Invite | null>(null);
  const loadInvites = useCallback(async () => {
    const r = await api<{ invites: Invite[] }>("/api/admin/invites");
    if (r.ok) setInvites(r.data.invites);
  }, []);

  const canManage = user?.role === "SUPER_ADMIN" || user?.role === "CLIENT_ADMIN";
  const roles: Role[] = user?.role === "SUPER_ADMIN" ? ["CLIENT_ADMIN", "SALES_AGENT", "SUPER_ADMIN"] : ["CLIENT_ADMIN", "SALES_AGENT"];

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await apiFetch("/api/admin/users");
      if (res.status === 401) return navigate("/login?next=/admin/team", { replace: true });
      if (res.status === 403) return setLoadError("Only admins can manage the team.");
      if (!res.ok) return setLoadError("Could not load the team.");
      setMembers((await res.json()).users);
    } catch {
      setLoadError("Server not reachable. Is the backend running?");
    }
  }, [navigate]);

  useEffect(() => {
    if (user) void load();
    if (user && (user.role === "SUPER_ADMIN" || user.role === "CLIENT_ADMIN")) void loadInvites();
  }, [user, load, loadInvites]);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setMade(null);
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return setError("Please enter a valid e-mail.");
    setBusy(true);
    const r = await sendJson<{ invite: Invite }>("/api/admin/invites", "POST", { email: form.email.trim(), role: form.role });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setMade(r.data.invite);
    setForm({ name: "", email: "", password: "", role: form.role });
    void loadInvites();
  };
  const resend = async (i: Invite) => {
    setError(null);
    const r = await sendJson<{ invite: Invite }>(`/api/admin/invites/${i.id}/resend`, "POST");
    if (!r.ok) return setError(r.message);
    setMade(r.data.invite);
    void loadInvites();
  };
  const cancelInvite = async (i: Invite) => {
    if (!window.confirm(`Cancel the invite for ${i.email}? The link stops working.`)) return;
    const r = await sendJson(`/api/admin/invites/${i.id}`, "DELETE");
    if (!r.ok) return setError(r.message);
    void loadInvites();
  };
  const pending = invites.filter((i) => i.status === "pending");

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (form.name.trim().length < 2) return setError("Please enter the member's name.");
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return setError("Please enter a valid e-mail.");
    if (form.password.length < 10) return setError("Password must be at least 10 characters.");
    setBusy(true);
    try {
      const res = await apiFetch("/api/admin/users", { method: "POST", body: JSON.stringify({ ...form, name: form.name.trim(), email: form.email.trim() }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(body?.error?.message ?? "Could not add the member.");
      setMembers((m) => [...(m ?? []), body.user]);
      setNotice(`${body.user.name} can now sign in with ${body.user.email} and the password you set.`);
      setForm({ name: "", email: "", password: "", role: form.role });
    } catch {
      setError("Server not reachable. Is the backend running?");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (m: Member) => {
    if (!window.confirm(`Remove ${m.name} (${m.email}) from the team?`)) return;
    setRemoving(m.id);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(m.id)}`, { method: "DELETE" });
      if (res.ok) setMembers((list) => (list ?? []).filter((x) => x.id !== m.id));
      else setError((await res.json().catch(() => ({})))?.error?.message ?? "Could not remove the member.");
    } finally {
      setRemoving(null);
    }
  };

  const signOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const inputCls =
    "h-11 w-full rounded-xl border border-line bg-canvas/60 px-3.5 text-[14px] text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20";

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-[32px] font-medium leading-tight text-ink-900 lg:text-[38px]">Team</h1>
          <p className="mt-1 flex items-center gap-1.5 text-[14px] text-ink-500">
            <Building2 className="h-4 w-4" />
            {user?.organizationName ?? "Your company"} · members who can sign in and work on your projects
          </p>
        </div>
        <button onClick={signOut} className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-[13px] font-semibold text-ink-700 hover:border-ink-300 hover:text-ink-900">
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* ---------- Members ---------- */}
        <section className="min-w-0 rounded-panel border border-line bg-surface shadow-soft">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900">
              <Users className="h-4 w-4 text-accent-400" /> Members
            </h2>
            <span className="text-[12px] text-ink-500">{members ? `${members.length} total` : ""}</span>
          </div>

          {loadError ? (
            <p className="px-5 py-8 text-center text-[13px] text-sold">{loadError}</p>
          ) : !members ? (
            <p className="flex items-center justify-center gap-2 px-5 py-8 text-[13px] text-ink-500">
              <Loader className="h-4 w-4 animate-spin" /> Loading team…
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-5 py-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-100 text-[14px] font-bold uppercase text-accent-300">
                    {m.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-ink-900">
                      {m.name} {m.you && <span className="text-[12px] font-medium text-ink-500">(you)</span>}
                    </p>
                    <p className="flex items-center gap-1 truncate text-[12px] text-ink-500">
                      <Mail className="h-3 w-3 shrink-0" /> {m.email}
                    </p>
                  </div>
                  <div className="hidden text-right text-[11px] text-ink-500 sm:block">
                    <p>Joined {fmtDate(m.createdAt)}</p>
                    <p>Last sign-in {fmtDate(m.lastLoginAt)}</p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider", ROLE_STYLE[m.role])}>{ROLE_LABEL[m.role]}</span>
                  {canManage && !m.you && (
                    <button
                      onClick={() => void remove(m)}
                      disabled={removing === m.id}
                      aria-label={`Remove ${m.name}`}
                      title="Remove"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-sold hover:border-sold hover:bg-sold-soft"
                    >
                      {removing === m.id ? <Loader className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canManage && pending.length > 0 && (
            <div className="border-t border-line" data-pending-invites>
              <p className="flex items-center gap-2 px-5 pb-1 pt-4 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-500"><Clock className="h-3.5 w-3.5" /> Waiting to join ({pending.length})</p>
              <ul className="divide-y divide-line">
                {pending.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 px-5 py-3" data-invite={i.email}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-dashed border-ink-300 text-ink-400"><Mail className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-ink-900">{i.email}</p>
                      <p className="text-[12px] text-ink-500">Invited {timeAgo(i.createdAt)}{i.invitedByName ? ` by ${i.invitedByName}` : ""} · link valid until {new Date(i.expiresAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</p>
                    </div>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider", ROLE_STYLE[i.role])}>{ROLE_LABEL[i.role]}</span>
                    <button onClick={() => void resend(i)} aria-label={`New link for ${i.email}`} title="Send a new link" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-ink-600 hover:border-ink-300 hover:text-ink-900"><RefreshCw className="h-4 w-4" /></button>
                    <button onClick={() => void cancelInvite(i)} aria-label={`Cancel invite for ${i.email}`} title="Cancel invite" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-sold hover:border-sold hover:bg-sold-soft"><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* ---------- Add member ---------- */}
        {canManage && (
          <aside className="h-fit rounded-panel border border-line bg-surface p-5 shadow-soft">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900">
              <UserPlus className="h-4 w-4 text-accent-400" /> Add a member
            </h2>
            <div className="mt-3 grid grid-cols-2 rounded-full bg-canvas/60 p-1 ring-1 ring-line" role="tablist" aria-label="How to add">
              {(["invite", "password"] as const).map((m) => (
                <button key={m} role="tab" aria-selected={mode === m} onClick={() => (setMode(m), setError(null), setNotice(null), setMade(null))} className={cn("rounded-full py-1.5 text-[12px] font-semibold transition-colors", mode === m ? "bg-accent-600 text-white" : "text-ink-600 hover:text-ink-900")} data-mode={m}>
                  {m === "invite" ? "Invite by e-mail" : "Set a password"}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-ink-500">{mode === "invite" ? "They get a link, choose their own password and join your company." : "They sign in with this e-mail and password. Share the password with them privately."}</p>

            <form onSubmit={mode === "invite" ? invite : add} noValidate className="mt-4 space-y-3" data-member-form={mode}>
              {mode === "password" && <input className={inputCls} placeholder="Full name" value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Full name" />}
              <input className={inputCls} type="email" placeholder="E-mail" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-label="E-mail" />
              {mode === "password" && (
                <input
                  className={inputCls}
                  type="text"
                  autoComplete="new-password"
                  placeholder="Password (min. 10 characters)"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  aria-label="Password"
                />
              )}
              <fieldset className="space-y-2 pt-1">
                <legend className="mb-1.5 text-[12px] font-semibold text-ink-600">Role</legend>
                {roles.map((r) => (
                  <label
                    key={r}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition-colors",
                      form.role === r ? "border-accent-500 bg-accent-600/10" : "border-line hover:border-ink-300"
                    )}
                  >
                    <input type="radio" name="role" value={r} checked={form.role === r} onChange={() => setForm({ ...form, role: r })} className="mt-1 accent-[#3a7f8a]" />
                    <span>
                      <span className="block text-[13px] font-semibold text-ink-900">{ROLE_LABEL[r]}</span>
                      <span className="block text-[11px] text-ink-500">{ROLE_HINT[r]}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              {error && <p role="alert" className="rounded-xl border border-sold/30 bg-sold-soft px-3 py-2 text-[12px] text-sold">{error}</p>}
              {notice && <p className="rounded-xl border border-available/30 bg-available-soft px-3 py-2 text-[12px] text-available">{notice}</p>}

              <button type="submit" disabled={busy} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent-600 text-[14px] font-semibold text-white hover:bg-accent-700 disabled:opacity-60">
                {busy ? <Loader className="h-4 w-4 animate-spin" /> : mode === "invite" ? <Send className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {busy ? "Working…" : mode === "invite" ? "Send invite" : "Add member"}
              </button>
            </form>
            {made?.link && <InviteLink email={made.email} link={made.link} emailed={made.emailed} />}
          </aside>
        )}
      </div>
    </div>
  );
}
