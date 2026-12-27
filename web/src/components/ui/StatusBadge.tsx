import type { UnitStatus } from "@/data/units";
import { useI18n } from "@/i18n/I18nProvider";
import { cn } from "@/utils/cn";

const styles: Record<UnitStatus, string> = {
  available: "bg-available-soft text-available",
  reserved: "bg-reserved-soft text-reserved",
  sold: "bg-sold-soft text-sold",
};
const dots: Record<UnitStatus, string> = {
  available: "bg-available",
  reserved: "bg-reserved",
  sold: "bg-sold",
};

export function StatusDot({ status, className }: { status: UnitStatus; className?: string }) {
  return <span className={cn("inline-block h-2 w-2 rounded-full", dots[status], className)} />;
}

export function StatusBadge({ status, className }: { status: UnitStatus; className?: string }) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
        styles[status],
        className
      )}
    >
      <StatusDot status={status} className="h-1.5 w-1.5" />
      {t(`list.${status}`)}
    </span>
  );
}
