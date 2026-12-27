import raw from "@/content/company.json";

export type CompanyContent = typeof raw;
export const content: CompanyContent = raw;

/** Fill {{homes}} / {{available}} / {{buildings}} from live data. */
export function fill(text: string, vars: Record<string, string | number>) {
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? ""));
}
