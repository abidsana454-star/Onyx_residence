"use client";

import { useEffect, useMemo, useRef } from "react";
import { ArrowRight, Heart, HeartOff, Map as MapIcon, Trash2 } from "lucide-react";
import type { Unit } from "@/data/units";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { Link, useNavigate } from "@/lib/router";
import { formatPrice } from "@/lib/format";
import { UnitCardView } from "@/components/units/UnitCard";
import { useLocateUnit } from "@/components/units/useLocateUnit";
import { DEFAULT_PROJECT_ID } from "@/data/projects";
import { track } from "@/lib/analytics";

/**
 * Favourites page (roadmap day 85): every saved unit of every project, grouped by project.
 * Saved in this browser (localStorage `aurelia.favorites`), so they survive refresh and sign-in.
 */
export default function FavoritesPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const { favorites, favoriteUnits, clearFavorites, toggleFavorite, selectedId, setSelectedId, projects, setActiveProject, unitsLoading, projectsReady } = useAppStore();
  const loading = unitsLoading || !projectsReady;
  const locate = useLocateUnit();
  const seen = useRef(false);
  useEffect(() => {
    if (loading || seen.current) return;
    seen.current = true;
    track("favorites_page_viewed", { favorites: favoriteUnits.length });
  }, [loading, favoriteUnits.length]);

  const groups = useMemo(() => {
    const byProject = new Map<string, Unit[]>();
    for (const u of favoriteUnits) {
      const pid = u.projectId ?? DEFAULT_PROJECT_ID;
      byProject.set(pid, [...(byProject.get(pid) ?? []), u]);
    }
    return projects.filter((p) => byProject.has(p.id)).map((p) => ({ project: p, units: byProject.get(p.id)! }));
  }, [favoriteUnits, projects]);
  const hidden = loading ? 0 : favorites.length - favoriteUnits.length;

  const openProject = (pid: string, unitId?: string) => {
    setActiveProject(pid);
    if (unitId) setSelectedId(unitId);
    navigate("/masterplan?fav=1");
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 font-serif text-[32px] font-medium leading-tight text-ink-900 lg:text-[38px]">
            <Heart className="h-7 w-7 fill-current text-accent-400" /> {t("fav.title")}
          </h1>
          <p className="mt-1 text-[14px] text-ink-500">{loading ? t("fav.loading") : t("fav.subtitle", { n: favoriteUnits.length })}</p>
        </div>
        {favorites.length > 0 && (
          <button
            type="button"
            onClick={() => window.confirm(t("fav.clearConfirm")) && clearFavorites()}
            className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-[13px] font-semibold text-ink-700 hover:border-sold hover:text-sold"
          >
            <Trash2 className="h-4 w-4" /> {t("fav.clear")}
          </button>
        )}
      </div>

      {!loading && favoriteUnits.length === 0 ? (
        <div role="status" className="flex flex-col items-center rounded-panel border border-dashed border-line px-6 py-16 text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.05] text-ink-400">
            <HeartOff className="h-6 w-6" />
          </span>
          <p className="text-[16px] font-semibold text-ink-900">{t("list.emptyFav")}</p>
          <p className="mt-1 max-w-sm text-[13px] text-ink-500">{t("list.emptyFavHint")}</p>
          <Link to="/masterplan" className="mt-5 inline-flex items-center gap-2 rounded-full bg-accent-600 px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-accent-700">
            {t("fav.browse")} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map(({ project: p, units }) => {
            const prices = units.filter((u) => u.price != null && u.status !== "sold").map((u) => u.price!);
            return (
              <section key={p.id} aria-label={p.name} data-fav-group={p.id}>
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-serif text-[24px] font-medium leading-tight text-ink-900">
                    {p.builtin ? t("fav.builtin") : p.name}
                    <span className="ml-2 text-[13px] font-medium text-ink-500">
                      {t("fav.count", { n: units.length })}
                      {prices.length > 0 && ` · ${formatPrice(Math.min(...prices), lang)}${Math.max(...prices) > Math.min(...prices) ? ` – ${formatPrice(Math.max(...prices), lang)}` : ""}`}
                    </span>
                  </h2>
                  <button type="button" onClick={() => openProject(p.id)} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent-300 hover:text-accent-200">
                    <MapIcon className="h-4 w-4" /> {t("fav.onMasterplan")}
                  </button>
                </div>
                <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {units.map((u) => (
                    <UnitCardView key={u.id} unit={u} fav selected={selectedId === u.id} onToggleFavorite={toggleFavorite} onSelect={(id) => (id ? openProject(p.id, id) : setSelectedId(null))}
                      onLocate={(u) => {
                        setActiveProject(p.id);
                        locate(u, { builtinProject: !!p.builtin });
                      }}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
          {hidden > 0 && (
            <p className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-[13px] text-ink-500">
              {t("fav.hidden", { n: hidden })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
