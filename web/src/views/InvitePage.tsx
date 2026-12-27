"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader, Lock, Mail, User } from "lucide-react";
import { Link, useNavigate } from "@/lib/router";
import { acceptInvite, API_URL } from "@/lib/auth";
import { AuthShell, authButton, authField } from "@/components/auth/AuthShell";

type InviteInfo = { email: string; role: string; roleLabel: string; organisation: string; invitedByName: string | null; expiresAt: string; status: "pending" | "accepted" | "revoked" | "expired" };

/** Accept an invitation (roadmap week 23 — invite flow end to end): choose a name + password, join the company, signed in. */
export default function InvitePage({ token }: { token: string }) {
  const navigate = useNavigate();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/api/invites/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (r) => {
        const b = await r.json().catch(() => ({}));
        if (r.ok) setInfo(b.invite);
        else setLoadError(b?.error?.message ?? "This invite link is not valid.");
      })
      .catch(() => setLoadError("Server not reachable. Please try again in a moment."));
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError("Please enter your full name.");
    if (password.length < 10) return setError("Choose a password of at least 10 characters.");
    setBusy(true);
    const r = await acceptInvite(token, { name: name.trim(), password });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    navigate("/admin", { replace: true });
  };

  const closed = info && info.status !== "pending";
  return (
    <AuthShell>
      {!info && !loadError ? (
        <p className="mt-10 flex items-center gap-2 text-[14px] text-ink-600"><Loader className="h-4 w-4 animate-spin" /> Checking your invite…</p>
      ) : loadError || closed ? (
        <>
          <h1 className="mt-8 font-serif text-[34px] font-medium leading-tight text-ink-950">{info?.status === "accepted" ? "Already joined" : "This link doesn't work"}</h1>
          <p className="mt-2 text-[14px] text-ink-600" data-invite-closed>
            {loadError ??
              (info!.status === "accepted" ? "This invite was already used. Sign in with your e-mail and password." : info!.status === "expired" ? "The invite has expired. Ask your admin to send a new one." : "This invite was cancelled. Ask your admin for a new one.")}
          </p>
          <Link to="/login" className={authButton + " mt-8"}>Go to sign in <ArrowRight className="h-4 w-4" /></Link>
        </>
      ) : (
        <>
          <p className="mt-8 text-[12px] font-semibold uppercase tracking-[0.2em] text-accent-300">You&apos;re invited</p>
          <h1 className="mt-2 font-serif text-[34px] font-medium leading-tight text-ink-950">Join {info!.organisation}</h1>
          <p className="mt-1.5 text-[14px] text-ink-600">
            {info!.invitedByName ? `${info!.invitedByName} invited you` : "You were invited"} as <b className="text-ink-900">{info!.roleLabel}</b>. Choose your password to finish.
          </p>
          <form onSubmit={submit} noValidate className="mt-7 space-y-4" data-accept-invite>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-ink-800">E-mail</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500" />
                <input className={authField + " opacity-80"} value={info!.email} readOnly aria-label="E-mail" />
              </div>
            </div>
            <div>
              <label htmlFor="inv-name" className="mb-1.5 block text-[13px] font-medium text-ink-800">Full name</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500" />
                <input id="inv-name" className={authField} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Your name" maxLength={60} autoFocus />
              </div>
            </div>
            <div>
              <label htmlFor="inv-pass" className="mb-1.5 block text-[13px] font-medium text-ink-800">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500" />
                <input id="inv-pass" className={authField + " pr-11"} type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="At least 10 characters" />
                <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-ink-500 hover:text-ink-800" aria-label={show ? "Hide password" : "Show password"}>
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            {error && <p role="alert" className="rounded-xl border border-sold/30 bg-sold-soft px-3 py-2 text-[13px] text-sold">{error}</p>}
            <button type="submit" disabled={busy} className={authButton}>
              {busy ? <Loader className="h-4 w-4 animate-spin" /> : null} {busy ? "Joining…" : "Join and sign in"} {!busy && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
          <p className="mt-5 text-center text-[12px] text-ink-500">Link valid until {new Date(info!.expiresAt).toLocaleDateString(undefined, { day: "numeric", month: "long" })}.</p>
        </>
      )}
    </AuthShell>
  );
}
