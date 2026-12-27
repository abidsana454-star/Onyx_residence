"use client";

import { TOWER } from "@/data/projects";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { dictionaries, type Dict, type Lang } from "./dictionaries";
import { market, type AreaUnit, type Currency } from "@/config/brand";
import { areaLabel, setFormatPrefs } from "@/lib/format";

type I18nCtx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: keyof Dict, vars?: Record<string, string | number>) => string;
  /** Display currency (prices are stored in PKR). */
  currency: Currency;
  setCurrency: (c: Currency) => void;
  /** Display area unit (areas are stored in m²). */
  areaUnit: AreaUnit;
  setAreaUnit: (u: AreaUnit) => void;
};

const Ctx = createContext<I18nCtx | null>(null);
const STORAGE_KEY = "onyx.lang";
const PREFS_KEY = "onyx.prefs";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode / blocked storage */
  }
}

/** Language + money/area preferences. Rendered client-side only (see ClientRoot). */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = read<string>(STORAGE_KEY, "en");
    return saved in dictionaries ? (saved as Lang) : "en";
  });
  const [prefs, setPrefs] = useState(() =>
    read<{ currency: Currency; areaUnit: AreaUnit }>(PREFS_KEY, { currency: market.defaultCurrency, areaUnit: market.defaultAreaUnit })
  );

  // Formatting helpers are plain functions — keep them in sync before children render.
  setFormatPrefs(prefs);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    write(STORAGE_KEY, l);
  }, []);
  const setCurrency = useCallback((currency: Currency) => {
    setPrefs((p) => {
      const next = { ...p, currency };
      write(PREFS_KEY, next);
      return next;
    });
  }, []);
  const setAreaUnit = useCallback((areaUnit: AreaUnit) => {
    setPrefs((p) => {
      const next = { ...p, areaUnit };
      write(PREFS_KEY, next);
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback<I18nCtx["t"]>(
    (key, vars) => {
      // building code "M" is the mansion — show its name instead of "Building M" / "Option M"
      if ((key === "mp.building" || key === "pop.option") && vars?.b === "M") key = "mp.mansion";
      if (key === "mp.building" && vars?.b === TOWER.code) return TOWER.name;
      if (key === "mp.building" && vars?.b === "V") return "Onyx Villa";
      if (key === "mp.building" && typeof vars?.b === "string" && /^P[A-E]$/.test(vars.b)) return `Pine Residences ${vars.b[1]}`;
      let str: string = dictionaries[lang][key] ?? dictionaries.en[key] ?? String(key);
      // singular: "1 room"
      if (key === "list.rooms" && Number(vars?.n) === 1) return `1 room`;
      if (vars) for (const [k, v] of Object.entries(vars)) str = str.replace(`{${k}}`, String(v));
      return str.replace("{area}", areaLabel(prefs.areaUnit));
    },
    [lang, prefs.areaUnit]
  );

  const value = useMemo(
    () => ({ lang, setLang, t, currency: prefs.currency, setCurrency, areaUnit: prefs.areaUnit, setAreaUnit }),
    [lang, setLang, t, prefs, setCurrency, setAreaUnit]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
