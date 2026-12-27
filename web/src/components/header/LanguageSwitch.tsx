"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Banknote } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import type { AreaUnit, Currency } from "@/config/brand";
import { cn } from "@/utils/cn";

const CURRENCIES: { code: Currency; label: string }[] = [
  { code: "PKR", label: "Pakistani Rupee" },
  { code: "USD", label: "US Dollar" },
];
const AREAS: { code: AreaUnit; label: string }[] = [
  { code: "sqft", label: "Square feet (sq ft)" },
  { code: "m2", label: "Square metres (m²)" },
];

/** Currency + area-unit picker (English-only launch, so this replaces the language menu). */
export function PrefsSwitch({ className }: { className?: string }) {
  const { currency, setCurrency, areaUnit, setAreaUnit, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const row = (active: boolean) =>
    cn(
      "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-ink-50",
      active ? "font-semibold text-ink-900" : "text-ink-600"
    );

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("header.prefs")}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-ink-700 transition-colors hover:bg-ink-50 hover:text-ink-900"
      >
        <Banknote className="h-4 w-4" strokeWidth={1.8} />
        <span>{currency}</span>
        <span className="text-ink-300">·</span>
        <span>{areaUnit === "sqft" ? "sq ft" : "m²"}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-[calc(100%+6px)] z-50 w-60 animate-rise overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-lift">
          <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">{t("header.currency")}</p>
          {CURRENCIES.map((c) => (
            <button key={c.code} role="menuitemradio" aria-checked={c.code === currency} onClick={() => setCurrency(c.code)} className={row(c.code === currency)}>
              <span className="flex items-center gap-2.5">
                <span className="w-8 text-[11px] font-bold tracking-wide text-ink-400">{c.code}</span>
                {c.label}
              </span>
              {c.code === currency && <Check className="h-4 w-4 text-accent-600" />}
            </button>
          ))}
          <div className="my-1 h-px bg-line" />
          <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">{t("header.area")}</p>
          {AREAS.map((a) => (
            <button key={a.code} role="menuitemradio" aria-checked={a.code === areaUnit} onClick={() => setAreaUnit(a.code)} className={row(a.code === areaUnit)}>
              <span>{a.label}</span>
              {a.code === areaUnit && <Check className="h-4 w-4 text-accent-600" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Old name kept so existing imports keep working. */
export const LanguageSwitch = PrefsSwitch;
