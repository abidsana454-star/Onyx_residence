"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader, Lock, Mail, ShieldCheck } from "lucide-react";
import { Link, useNavigate } from "@/lib/router";
import { login, useSession } from "@/lib/auth";
import { brand, project } from "@/config/brand";
import { AuthShell, authButton, authField } from "@/components/auth/AuthShell";

/** Where to go after signing in: ?next=/some/path (same-site only), otherwise the explorer. */
const DEFAULT_AFTER_LOGIN = "/masterplan";
function nextPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : DEFAULT_AFTER_LOGIN;
}

/**
 * Start screen of the platform — branded sign-in for Onyx Renders staff, client admins and sales agents.
 * New developers create their own account on /signup; buyers can open the explorer as guests.
 */
export default function LoginPage() {
  const navigate = useNavigate();
  const { user } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turning, setTurning] = useState(false);

  // Already signed in (token still valid) → skip the form.
  useEffect(() => {
    if (user && !turning) navigate(nextPath(), { replace: true });
  }, [user, navigate, turning]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return setError("Please enter your e-mail and password.");
    setBusy(true);
    setError(null);
    const r = await login(email.trim(), password);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    // the card turns like a page onto the cream admin sheet, then the dashboard opens
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return navigate(nextPath(), { replace: true });
    setTurning(true);
    window.setTimeout(() => navigate(nextPath(), { replace: true }), 1150);
  };

  return (
    <AuthShell turning={turning}>
      <h1 className="mt-8 font-serif text-[40px] font-medium leading-tight text-ink-950">Welcome back</h1>
      <p className="mt-1.5 text-[14px] text-ink-600">Sign in to manage projects, inventory and leads.</p>

      <form onSubmit={submit} noValidate className="mt-8 space-y-4">
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-[13px] font-medium text-ink-800">
            Work e-mail
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500" />
            <input id="login-email" className={authField} type="email" autoComplete="username" placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </div>
        </div>

        <div>
          <label htmlFor="login-password" className="mb-1.5 block text-[13px] font-medium text-ink-800">
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500" />
            <input
              id="login-password"
              className={authField + " pr-12"}
              type={show ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-ink-500 hover:bg-canvas hover:text-ink-900"
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-sold/30 bg-sold-soft px-3.5 py-2.5 text-[13px] text-sold">
            {error}
          </p>
        )}

        <button type="submit" disabled={busy} className={authButton + " mt-2"}>
          {busy ? <Loader className="h-4 w-4 animate-spin" /> : null}
          {busy ? "Signing in…" : "Sign in"}
          {!busy && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
        </button>
      </form>

      <p className="mt-5 text-center text-[14px] text-ink-600">
        New to {brand.name}?{" "}
        <Link to="/signup" className="font-semibold text-accent-300 hover:text-accent-200">
          Create an account
        </Link>
      </p>

      <div className="my-7 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.2em] text-ink-400">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>

      <Link
        to="/masterplan"
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.03] text-[14px] font-semibold text-white transition hover:border-white/25 hover:bg-white/[0.07]"
      >
        Explore {project.name} as a guest
      </Link>

      <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-[11px] text-ink-500">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-available" /> Encrypted sign-in · session ends after 12 hours
      </p>
      <p className="mt-2 text-center text-[11px] text-ink-500">
        Need help? <a href={`mailto:${brand.supportEmail}`} className="font-semibold text-accent-300 hover:text-accent-200">{brand.supportEmail}</a>
      </p>
    </AuthShell>
  );
}
