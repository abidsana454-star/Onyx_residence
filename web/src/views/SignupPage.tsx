"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Building2, Eye, EyeOff, Loader, Lock, Mail, ShieldCheck, User } from "lucide-react";
import { Link, useNavigate } from "@/lib/router";
import { register, useSession } from "@/lib/auth";
import { AuthShell, authButton, authField } from "@/components/auth/AuthShell";
import { cn } from "@/utils/cn";

type Field = "name" | "company" | "email" | "password";

/**
 * Sign-up for a new member (real-estate developer / agency). Creates their own organisation,
 * makes them its admin and takes them straight to "Add project".
 */
export default function SignupPage() {
  const navigate = useNavigate();
  const { user } = useSession();
  const [form, setForm] = useState<Record<Field, string>>({ name: "", company: "", email: "", password: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});

  useEffect(() => {
    if (user) navigate("/projects", { replace: true });
  }, [user, navigate]);

  const set = (k: Field) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setFieldErrors((fe) => ({ ...fe, [k]: undefined }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fe: Partial<Record<Field, string>> = {};
    if (form.name.trim().length < 2) fe.name = "Please enter your name.";
    if (form.company.trim().length < 2) fe.company = "Please enter your company name.";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) fe.email = "Please enter a valid e-mail.";
    if (form.password.length < 10) fe.password = "Use at least 10 characters.";
    setFieldErrors(fe);
    if (Object.keys(fe).length) return setError(null);
    setBusy(true);
    setError(null);
    const r = await register({ name: form.name.trim(), company: form.company.trim(), email: form.email.trim(), password: form.password });
    setBusy(false);
    if (!r.ok) {
      setFieldErrors((r.fields ?? {}) as Partial<Record<Field, string>>);
      return setError(r.error);
    }
    navigate("/projects/new", { replace: true });
  };

  const input = (k: Field, label: string, icon: React.ReactNode, props: React.InputHTMLAttributes<HTMLInputElement>, extra?: React.ReactNode) => (
    <div>
      <label htmlFor={`su-${k}`} className="mb-1.5 block text-[13px] font-medium text-ink-800">
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-500">{icon}</span>
        <input
          id={`su-${k}`}
          className={cn(authField, extra && "pr-12", fieldErrors[k] && "border-sold/60")}
          value={form[k]}
          onChange={set(k)}
          aria-invalid={!!fieldErrors[k]}
          {...props}
        />
        {extra}
      </div>
      {fieldErrors[k] && <p className="mt-1 text-[12px] text-sold">{fieldErrors[k]}</p>}
    </div>
  );

  return (
    <AuthShell>
      <h1 className="mt-10 font-serif text-[40px] font-medium leading-tight text-ink-950">Create your account</h1>
      <p className="mt-1.5 text-[14px] text-ink-600">Add your projects, invite your team and start selling in 3D.</p>

      <form onSubmit={submit} noValidate className="mt-8 space-y-4">
        {input("name", "Your name", <User className="h-4 w-4" />, { autoComplete: "name", placeholder: "Ali Khan", autoFocus: true, maxLength: 60 })}
        {input("company", "Company / developer", <Building2 className="h-4 w-4" />, { autoComplete: "organization", placeholder: "Khan Builders", maxLength: 80 })}
        {input("email", "Work e-mail", <Mail className="h-4 w-4" />, { type: "email", autoComplete: "email", placeholder: "name@company.com" })}
        {input(
          "password",
          "Password",
          <Lock className="h-4 w-4" />,
          { type: show ? "text" : "password", autoComplete: "new-password", placeholder: "At least 10 characters" },
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-ink-500 hover:bg-canvas hover:text-ink-900"
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}

        {error && (
          <p role="alert" className="rounded-xl border border-sold/30 bg-sold-soft px-3.5 py-2.5 text-[13px] text-sold">
            {error}
          </p>
        )}

        <button type="submit" disabled={busy} className={authButton + " mt-2"}>
          {busy ? <Loader className="h-4 w-4 animate-spin" /> : null}
          {busy ? "Creating account…" : "Create account"}
          {!busy && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
        </button>
      </form>

      <p className="mt-6 text-center text-[14px] text-ink-600">
        Already have an account?{" "}
        <Link to="/login" className="font-semibold text-accent-300 hover:text-accent-200">
          Sign in
        </Link>
      </p>
      <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-[11px] text-ink-500">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-available" /> Your projects and leads are private to your company
      </p>
    </AuthShell>
  );
}
