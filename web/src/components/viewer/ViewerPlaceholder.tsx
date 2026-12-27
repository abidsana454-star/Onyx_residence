import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import { SelectedUnitChip } from "./SelectedUnitChip";

type Props = {
  icon: LucideIcon;
  title: string;
  body: string;
  illustration?: ReactNode;
};

/** Empty viewer page used by each tab until the real viewers are implemented. */
export function ViewerPlaceholder({ icon: Icon, title, body, illustration }: Props) {
  const { t } = useI18n();

  return (
    <div className="bg-blueprint relative flex h-full w-full items-center justify-center overflow-hidden p-6">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,var(--color-canvas)_100%)]" />

      <div key={title} className="relative flex max-w-xl animate-rise flex-col items-center text-center">
        {illustration && <div className="mb-6 w-full max-w-[min(560px,80vw)] 2xl:max-w-[720px]">{illustration}</div>}
        {!illustration && (
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-surface text-accent-600 shadow-soft ring-1 ring-line">
            <Icon className="h-7 w-7" strokeWidth={1.5} />
          </div>
        )}
        <span className="mb-3 rounded-full bg-accent-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-accent-700">
          {t("viewer.soon")}
        </span>
        <h1 className="font-display text-[26px] font-medium tracking-tight text-ink-900 lg:text-[34px] 2xl:text-[42px]">{title}</h1>
        <p className="mt-3 max-w-md text-[14px] leading-relaxed text-ink-500 lg:text-[15px]">{body}</p>
      </div>

      <SelectedUnitChip className="absolute right-4 top-4 z-10 max-w-[calc(100%-2rem)] lg:right-6 lg:top-5" />
    </div>
  );
}
