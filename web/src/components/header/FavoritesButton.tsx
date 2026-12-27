import { Heart } from "lucide-react";
import { Link, useLocation } from "@/lib/router";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { cn } from "@/utils/cn";

/** Header ❤️ with the saved-units counter — opens the favourites page (day 85). */
export function FavoritesButton() {
  const { favoriteCount: count } = useAppStore();
  const { t } = useI18n();
  const { pathname } = useLocation();
  const active = pathname === "/favorites";

  return (
    <Link
      to="/favorites"
      aria-label={`${t("header.favorites")} (${count})`}
      aria-current={active ? "page" : undefined}
      title={t("header.favorites")}
      data-fav-count={count}
      className={cn(
        "relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-white/5 hover:text-ink-950",
        active && "bg-accent-100 text-accent-300"
      )}
    >
      <Heart className={cn("h-[19px] w-[19px]", count > 0 && "fill-current text-accent-400")} strokeWidth={1.8} />
      {count > 0 && (
        <span
          key={count}
          className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] animate-rise items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-bold text-white ring-2 ring-surface"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
