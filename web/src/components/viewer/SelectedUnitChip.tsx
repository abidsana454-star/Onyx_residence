import { FileText, MapPin, X } from "lucide-react";
import { Link } from "@/lib/router";
import { rememberListForBack } from "@/components/unit/BackToUnits";
import { unitPageHref } from "@/lib/unitDetail";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatPrice } from "@/components/units/UnitCard";
import { cn } from "@/utils/cn";
import { formatArea } from "@/lib/format";

export function SelectedUnitChip({ className }: { className?: string }) {
  const { t, lang } = useI18n();
  const { selectedId, setSelectedId, units } = useAppStore();
  const selected = units.find((u) => u.id === selectedId);
  if (!selected) return null;

  return (
    <div
      className={cn(
        "flex animate-rise items-center gap-3 rounded-2xl border border-line bg-surface/95 py-2.5 pl-4 pr-2 shadow-lift backdrop-blur",
        className
      )}
    >
      <MapPin className="h-4 w-4 shrink-0 text-accent-600" />
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-400">{t("viewer.selected")}</p>
        <p className="truncate text-sm font-semibold text-ink-900">
          {selected.code} · {formatArea(selected.area)} · {selected.price ? formatPrice(selected.price, lang) : t("list.onRequest")}
        </p>
      </div>
      <StatusBadge status={selected.status} className="hidden sm:inline-flex" />
      {unitPageHref(selected) && (
        <Link
          to={unitPageHref(selected)!}
          data-unit-page-link
            onClick={rememberListForBack}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-accent-700"
        >
          <FileText className="h-3.5 w-3.5" /> Details
        </Link>
      )}
      <button
        onClick={() => setSelectedId(null)}
        aria-label="Clear selection"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-ink-50 hover:text-ink-800"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
