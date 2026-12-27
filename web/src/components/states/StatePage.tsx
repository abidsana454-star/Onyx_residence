import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";

/** Shared full-page layout for 404 / error states. */
export function StatePage({ code, title, body, actions, extra }: { code: ReactNode; title: string; body: string; actions: ReactNode; extra?: ReactNode }) {
  return (
    <div className="h-app pt-safe pb-safe flex flex-col overflow-y-auto bg-canvas">
      <header className="flex h-16 shrink-0 items-center border-b border-line bg-surface px-5 lg:px-8">
        <a href="/masterplan" aria-label="Home">
          <Logo />
        </a>
      </header>
      <main className="bg-blueprint relative flex flex-1 items-center justify-center px-6 py-12">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_20%,var(--color-canvas)_90%)]" />
        <div className="relative flex w-full max-w-xl animate-rise flex-col items-center text-center">
          <div className="font-display text-[110px] font-medium leading-none tracking-tighter text-ink-900 sm:text-[150px] 2xl:text-[190px]">{code}</div>
          <h1 className="mt-4 font-display text-[26px] font-medium tracking-tight text-ink-900 sm:text-[32px]">{title}</h1>
          <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-500">{body}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">{actions}</div>
          {extra}
        </div>
      </main>
    </div>
  );
}

export const primaryBtn =
  "inline-flex items-center justify-center gap-2 rounded-full bg-accent-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-700";
export const secondaryBtn =
  "inline-flex items-center justify-center gap-2 rounded-full border border-line bg-surface px-6 py-3 text-sm font-semibold text-ink-800 transition-colors hover:border-ink-300";
