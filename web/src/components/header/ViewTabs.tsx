import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { NavLink } from "@/lib/router";
import { FILTER_KEYS } from "@/lib/unitFilters";
import { LayoutDashboard, Map, Layers, Box } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import { cn } from "@/utils/cn";

export const viewTabs = [
  { to: "/masterplan", key: "tabs.masterplan", icon: Map },
  { to: "/dashboard", key: "tabs.dashboard", icon: LayoutDashboard },
  { to: "/floor-plans", key: "tabs.floorplans", icon: Layers },
  // "Villa Plans" tab removed from the menu (Sana, 10-Dec); the page still opens from the villa card on the Masterplan
  { to: "/3d-model", key: "tabs.model", icon: Box },
] as const;

type TabsProps = { className?: string; fullWidth?: boolean; labelClassName?: string };

/** Params that travel with the tabs, so the unit list keeps its filters (and the URL stays shareable). */
const KEEP = [...FILTER_KEYS, "fav", "b", "f"];

function WithFilters(props: TabsProps) {
  const sp = useSearchParams();
  const keep = new URLSearchParams();
  sp.forEach((v, k) => KEEP.includes(k) && keep.append(k, v));
  const qs = keep.toString();
  return <Tabs {...props} search={qs ? `?${qs}` : ""} />;
}

export function ViewTabs(props: TabsProps) {
  return (
    <Suspense fallback={<Tabs {...props} search="" />}>
      <WithFilters {...props} />
    </Suspense>
  );
}

function Tabs({ className, fullWidth, labelClassName, search }: TabsProps & { search: string }) {
  const { t } = useI18n();
  return (
    <nav aria-label="Views" className={cn("rounded-full bg-ink-50 p-1 ring-1 ring-inset ring-line", className)}>
      <ul className={cn("flex items-center gap-1", fullWidth && "w-full")}>
        {viewTabs.map(({ to, key, icon: Icon }) => (
          <li key={to} className={cn(fullWidth && "flex-1")}>
            <NavLink
              to={to + search}
              className={({ isActive }) =>
                cn(
                  "flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-semibold transition-all duration-200",
                  fullWidth && "gap-1.5 px-1 text-[12px] min-[430px]:px-2 min-[430px]:text-[13px]",
                  isActive ? "bg-white text-[#061214] shadow-soft" : "text-ink-500 hover:text-ink-900"
                )
              }
            >
              <Icon className={cn("h-4 w-4 shrink-0", fullWidth && "hidden min-[430px]:block")} strokeWidth={1.8} />
              <span className={cn("truncate", labelClassName)}>{t(key)}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
