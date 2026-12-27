import Link from "next/link";
import type { ReactNode } from "react";
import type { UnitStatus } from "@/data/units";
import { brand, project } from "@/config/brand";
import { cn } from "@/utils/cn";
import { Logo } from "@/components/ui/Logo";

/** Light, server-rendered chrome for SEO pages (no client store needed). */
export function PublicHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/masterplan" aria-label={`${brand.name} home`}>
          <Logo />
        </Link>
        <nav className="flex items-center gap-1 text-[13px] font-semibold">
          <Link href="/units" className="rounded-full px-3 py-2 text-ink-600 hover:bg-ink-50 hover:text-ink-900">
            All units
          </Link>
          <Link href="/masterplan" className="rounded-full bg-accent-600 px-4 py-2 text-white hover:bg-accent-700">
            Open 3D explorer
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-surface text-ink-500">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <Logo />
        </div>
        <p className="text-[13px]">
          {project.name} · {project.city} — Interactive sales platform by {brand.name}. {brand.tagline}
        </p>
      </div>
    </footer>
  );
}

const pill: Record<UnitStatus, string> = {
  available: "bg-available-soft text-available",
  reserved: "bg-reserved-soft text-reserved",
  sold: "bg-sold-soft text-sold",
};
export function StatusPill({ status, className }: { status: UnitStatus; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide", pill[status], className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

export function PublicPage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">{children}</main>
      <PublicFooter />
    </div>
  );
}
