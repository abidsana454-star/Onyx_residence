"use client";

import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { AlertTriangle, CheckCircle2, Loader, Lock } from "lucide-react";
import type { Role } from "@/lib/auth";
import type { AdminProject } from "@/lib/adminApi";
import { useAdmin } from "./AdminShell";
import { cn } from "@/utils/cn";

/** Small shared building blocks for the admin pages — one look everywhere. */

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-accent-400">{eyebrow}</p>}
        <h1 className="mt-1 font-serif text-[30px] leading-tight text-ink-900 lg:text-[34px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, icon, actions, children, className, bodyClassName, ...rest }: { title?: ReactNode; icon?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string; [data: `data-${string}`]: string | boolean | undefined }) {
  return (
    <section className={cn("min-w-0 rounded-panel border border-line bg-surface shadow-soft", className)} {...rest}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink-900">
            {icon}
            {title}
          </h2>
          {actions}
        </div>
      )}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md"; busy?: boolean; icon?: ReactNode };
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = "secondary", size = "md", busy, icon, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || busy}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-[12px]" : "h-10 px-4 text-[13px]",
        variant === "primary" && "bg-accent-600 text-white hover:bg-accent-700",
        variant === "secondary" && "border border-line bg-surface text-ink-800 hover:border-ink-300 hover:text-ink-900",
        variant === "ghost" && "text-ink-600 hover:bg-ink-50 hover:text-ink-900",
        variant === "danger" && "border border-sold/40 text-sold hover:bg-sold-soft",
        className
      )}
      {...rest}
    >
      {busy ? <Loader className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

export const inputCls =
  "h-10 w-full rounded-xl border border-line bg-canvas/60 px-3 text-[14px] text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20 disabled:opacity-60";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input({ className, invalid, ...rest }, ref) {
  return <input ref={ref} aria-invalid={invalid || undefined} className={cn(inputCls, invalid && "border-sold/70 focus:border-sold focus:ring-sold/20", className)} {...rest} />;
});

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(inputCls, "pr-8", className)} {...rest}>
      {children}
    </select>
  );
}

export function Field({ label, hint, error, children, htmlFor, className }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[12px] font-semibold text-ink-600">
        {label}
      </label>
      {children}
      {error ? <p className="mt-1 text-[12px] text-sold">{error}</p> : hint ? <p className="mt-1 text-[12px] text-ink-500">{hint}</p> : null}
    </div>
  );
}

export function Notice({ tone = "info", children, className }: { tone?: "info" | "ok" | "warn" | "error"; children: ReactNode; className?: string }) {
  const Icon = tone === "ok" ? CheckCircle2 : AlertTriangle;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed",
        tone === "info" && "bg-accent-50 text-ink-700 ring-1 ring-accent-200",
        tone === "ok" && "bg-available-soft text-available",
        tone === "warn" && "bg-reserved-soft text-reserved",
        tone === "error" && "bg-sold-soft text-sold",
        className
      )}
    >
      {tone !== "info" && <Icon className="mt-0.5 h-4 w-4 shrink-0" />}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "available" | "reserved" | "sold" | "accent"; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        tone === "neutral" && "bg-ink-100 text-ink-700",
        tone === "available" && "bg-available-soft text-available",
        tone === "reserved" && "bg-reserved-soft text-reserved",
        tone === "sold" && "bg-sold-soft text-sold",
        tone === "accent" && "bg-accent-100 text-accent-300",
        className
      )}
    >
      {children}
    </span>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-ink-500">
      <Loader className="h-4 w-4 animate-spin" /> {label}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon && <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-accent-50 text-accent-400">{icon}</div>}
      <p className="text-[15px] font-semibold text-ink-900">{title}</p>
      {children && <div className="mt-1.5 max-w-md text-[13px] text-ink-500">{children}</div>}
    </div>
  );
}

/** Page only for some roles: everyone else gets a clear message instead of a broken page. */
export function RoleGate({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAdmin();
  if (!user) return <Spinner />;
  if (!roles.includes(user.role))
    return (
      <EmptyState icon={<Lock className="h-5 w-5" />} title="This page isn't available for your role">
        Ask an admin of your company if you need access.
      </EmptyState>
    );
  return <>{children}</>;
}

/** Project switcher used by the inventory pages (remembers the choice). */
export function ProjectPicker({ projects, value, onChange }: { projects: AdminProject[]; value: string | null; onChange: (id: string) => void }) {
  if (projects.length <= 1) return projects[0] ? <Badge tone="accent">{projects[0].name}</Badge> : null;
  return (
    <Select value={value ?? ""} onChange={(e) => onChange(e.target.value)} aria-label="Project" className="h-9 w-auto min-w-[200px] rounded-full text-[13px]" data-project-picker>
      {projects.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </Select>
  );
}

export const STATUS_TONE = { available: "available", reserved: "reserved", sold: "sold" } as const;
export const STATUS_DOT = { available: "bg-available", reserved: "bg-reserved", sold: "bg-sold" } as const;
