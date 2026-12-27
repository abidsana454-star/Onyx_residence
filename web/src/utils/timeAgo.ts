import type { Dict } from "@/i18n/dictionaries";

type T = (key: keyof Dict, vars?: Record<string, string | number>) => string;

/** "just now" / "12 min ago" / "3 h ago" / "2 d ago" (localised through the dictionary). */
export function timeAgo(ts: number, t: T): string {
  const min = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (min < 1) return t("prj.now");
  if (min < 60) return t("prj.minAgo", { n: min });
  const h = Math.floor(min / 60);
  if (h < 24) return t("prj.hAgo", { n: h });
  return t("prj.dAgo", { n: Math.floor(h / 24) });
}
