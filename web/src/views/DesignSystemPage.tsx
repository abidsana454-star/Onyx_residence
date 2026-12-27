"use client";

import type { ReactNode } from "react";
import { Link } from "@/lib/router";
import { ArrowLeft, Heart, Menu } from "lucide-react";
import { units } from "@/data/units";
import { Logo } from "@/components/ui/Logo";
import { IconButton } from "@/components/ui/IconButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { UnitCard } from "@/components/units/UnitCard";
import { ViewTabs } from "@/components/header/ViewTabs";
import { LanguageSwitch } from "@/components/header/LanguageSwitch";
import { primaryBtn, secondaryBtn } from "@/components/states/StatePage";

const palettes: { name: string; swatches: [string, string][] }[] = [
  {
    name: "Ink — primary (Onyx deep teal)",
    swatches: [
      ["950", "#040914"], ["900", "#0c2226"], ["800", "#13203f"], ["700", "#1f2e52"], ["600", "#33446a"],
      ["500", "#4e5f84"], ["400", "#7887a6"], ["300", "#a7b2c8"], ["200", "#d2d9e6"], ["100", "#e8ecf3"], ["50", "#f3f5f9"],
    ],
  },
  {
    name: "Onyx teal — accent",
    swatches: [
      ["700", "#1550b8"], ["600", "#2f6f78"], ["500", "#3b8bf0"], ["400", "#5fa8f5"], ["300", "#9dd0d6"],
      ["200", "#c3defc"], ["100", "#e3effe"], ["50", "#f1f7ff"],
    ],
  },
  {
    name: "Status & surfaces",
    swatches: [
      ["available", "#2f9e6b"], ["reserved", "#d99a22"], ["sold", "#c9473f"], ["canvas", "#f3f5f9"], ["surface", "#ffffff"], ["line", "#e2e7ef"],
    ],
  },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-10">
      <h2 className="mb-6 text-[11px] font-semibold uppercase tracking-[0.24em] text-ink-400">{title}</h2>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  return (
    <div className="h-app overflow-y-auto bg-canvas">
      <header className="pt-safe sticky top-0 z-10 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Logo />
          <Link to="/masterplan" className={secondaryBtn + " !py-2"}>
            <ArrowLeft className="h-4 w-4" /> App
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-24">
        <div className="py-12">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.24em] text-accent-600">v0.1 · Foundations</p>
          <h1 className="font-serif text-[48px] font-medium leading-tight text-ink-900 sm:text-[60px]">Onyx Renders Design System</h1>
          <p className="mt-3 max-w-2xl text-ink-500">
            Tokens, typography and core components for the Onyx Renders sales platform. Defined as Tailwind v4 theme variables in
            <code className="mx-1 rounded bg-ink-50 px-1.5 py-0.5 text-[13px]">src/index.css</code>.
          </p>
        </div>

        <Section title="Color">
          <div className="space-y-8">
            {palettes.map((p) => (
              <div key={p.name}>
                <p className="mb-3 text-sm font-semibold text-ink-800">{p.name}</p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-11">
                  {p.swatches.map(([n, hex]) => (
                    <div key={n} className="overflow-hidden rounded-xl border border-line bg-surface">
                      <div className="h-14" style={{ background: hex }} />
                      <div className="px-2 py-1.5">
                        <p className="text-[12px] font-semibold text-ink-800">{n}</p>
                        <p className="font-mono text-[10px] uppercase text-ink-400">{hex}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Typography">
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-4">
              <p className="text-[12px] text-ink-400">Display — Montserrat</p>
              <p className="font-display text-[56px] font-medium leading-none tracking-tight">Aa Residences</p>
              <p className="font-display text-[34px] font-medium tracking-tight">Heading XL · 34</p>
              <p className="font-display text-[22px] font-medium tracking-tight">Heading M · 22</p>
            </div>
            <div className="space-y-4">
              <p className="text-[12px] text-ink-400">Interface — Inter</p>
              <p className="text-[15px] font-semibold">Title · 15 / Semibold</p>
              <p className="text-[14px] text-ink-600">Body · 14 / Regular — The quick brown fox jumps over the lazy dog.</p>
              <p className="text-[12px] text-ink-500">Caption · 12 / Regular</p>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-400">Overline · 11 / Tracking 0.2em</p>
            </div>
          </div>
        </Section>

        <Section title="Radius · Shadow · Breakpoints">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-card bg-surface p-5 shadow-soft">
              <p className="font-semibold">Card</p>
              <p className="text-sm text-ink-500">radius 14 · shadow-soft</p>
            </div>
            <div className="rounded-panel bg-surface p-5 shadow-lift">
              <p className="font-semibold">Panel</p>
              <p className="text-sm text-ink-500">radius 20 · shadow-lift</p>
            </div>
            <div className="rounded-panel bg-surface p-5 shadow-sheet">
              <p className="font-semibold">Sheet</p>
              <p className="text-sm text-ink-500">radius 24 top · shadow-sheet</p>
            </div>
          </div>
          <ul className="mt-6 grid gap-2 text-sm text-ink-600 sm:grid-cols-3">
            <li className="rounded-xl border border-line bg-surface p-4"><b className="text-ink-900">&lt; 1024px</b> — Mobile: viewer + bottom sheet</li>
            <li className="rounded-xl border border-line bg-surface p-4"><b className="text-ink-900">1024 – 1279px</b> — Compact split</li>
            <li className="rounded-xl border border-line bg-surface p-4"><b className="text-ink-900">1280 – 2560px</b> — Split, panel clamp(340, 24vw, 480)</li>
          </ul>
        </Section>

        <Section title="Components">
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-6">
              <div>
                <p className="mb-3 text-[12px] text-ink-400">Buttons</p>
                <div className="flex flex-wrap items-center gap-3">
                  <button className={primaryBtn}>Primary</button>
                  <button className={secondaryBtn}>Secondary</button>
                  <IconButton variant="solid" aria-label="menu"><Menu className="h-[18px] w-[18px]" /></IconButton>
                  <IconButton variant="outline" aria-label="fav"><Heart className="h-[18px] w-[18px]" /></IconButton>
                  <IconButton aria-label="ghost"><Heart className="h-[18px] w-[18px]" /></IconButton>
                </div>
              </div>
              <div>
                <p className="mb-3 text-[12px] text-ink-400">Status badges</p>
                <div className="flex gap-2">
                  <StatusBadge status="available" />
                  <StatusBadge status="reserved" />
                  <StatusBadge status="sold" />
                </div>
              </div>
              <div>
                <p className="mb-3 text-[12px] text-ink-400">View tabs</p>
                <ViewTabs className="inline-block" />
              </div>
              <div>
                <p className="mb-3 text-[12px] text-ink-400">Language switch · Logo</p>
                <div className="flex items-center gap-6">
                  <LanguageSwitch />
                  <Logo />
                  <span className="rounded-xl bg-accent-600 p-2"><Logo variant="light" /></span>
                </div>
              </div>
            </div>
            <div>
              <p className="mb-3 text-[12px] text-ink-400">Unit card</p>
              <ul className="space-y-2">
                {units.slice(0, 3).map((u) => (
                  <UnitCard key={u.id} unit={u} />
                ))}
              </ul>
            </div>
          </div>
        </Section>
      </main>
    </div>
  );
}
