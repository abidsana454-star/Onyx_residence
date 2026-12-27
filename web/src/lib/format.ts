import { market, type AreaUnit, type Currency } from "@/config/brand";

/**
 * Money + area formatting for Pakistan / US buyers.
 * Prices are stored in PKR, areas in m² (database values). Display follows the viewer's
 * preferences (PKR or USD, sq ft or m²), set once by the PrefsProvider.
 */
export const SQFT_PER_M2 = 10.7639;

let prefs: { currency: Currency; areaUnit: AreaUnit } = {
  currency: market.defaultCurrency,
  areaUnit: market.defaultAreaUnit,
};

export function setFormatPrefs(next: Partial<typeof prefs>) {
  prefs = { ...prefs, ...next };
}
export function getFormatPrefs() {
  return prefs;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const int = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 });

function trim(n: number, digits: number) {
  return n.toFixed(digits).replace(/\.?0+$/, "");
}

/** PKR amount in Pakistani style: 3.25 Crore, 45.5 Lakh, 28,450. */
export function formatPKR(pkr: number, compact = true) {
  if (compact && pkr >= 1e7) return `PKR ${trim(pkr / 1e7, 2)} Crore`;
  if (compact && pkr >= 1e5) return `PKR ${trim(pkr / 1e5, 1)} Lakh`;
  return `PKR ${int.format(Math.round(pkr))}`;
}

/** Converts a PKR amount to the viewer's currency and formats it. `_lang` kept for old call sites. */
export function formatPrice(pkr: number, _lang?: unknown, opts: { compact?: boolean; currency?: Currency } = {}) {
  const currency = opts.currency ?? prefs.currency;
  if (currency === "USD") return usd.format(pkr / market.usdPkrRate);
  return formatPKR(pkr, opts.compact ?? true);
}

/** Short form for chart labels: 3.3Cr / 45L / $116k. */
export function formatPriceShort(pkr: number) {
  if (prefs.currency === "USD") {
    const v = pkr / market.usdPkrRate;
    return v >= 1e6 ? `$${trim(v / 1e6, 2)}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`;
  }
  if (pkr >= 1e7) return `${trim(pkr / 1e7, 2)}Cr`;
  if (pkr >= 1e5) return `${trim(pkr / 1e5, 1)}L`;
  if (pkr >= 1e3) return `${trim(pkr / 1e3, 1)}k`;
  return String(Math.round(pkr));
}

/** Area label for the current unit. */
export function areaLabel(unit: AreaUnit = prefs.areaUnit) {
  return unit === "sqft" ? "sq ft" : "m²";
}

/** m² → number in the viewer's unit (rounded). */
export function toArea(m2: number) {
  return Math.round(prefs.areaUnit === "sqft" ? m2 * SQFT_PER_M2 : m2);
}

/** "1,076 sq ft" / "100 m²" */
export function formatArea(m2: number) {
  return `${int.format(toArea(m2))} ${areaLabel()}`;
}

/** Price per m² (PKR) → per current area unit, in current currency: "PKR 28,450/sq ft". */
export function rateValue(pkrPerM2: number) {
  return prefs.areaUnit === "sqft" ? pkrPerM2 / SQFT_PER_M2 : pkrPerM2;
}
export function formatRate(pkrPerM2: number, withUnit = true) {
  const v = rateValue(pkrPerM2);
  const money = formatPrice(v, undefined, { compact: false });
  return withUnit ? `${money}/${areaLabel()}` : money;
}
