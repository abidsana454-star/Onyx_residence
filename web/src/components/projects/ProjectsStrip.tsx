import { Link, useNavigate } from "@/lib/router";
import { ChevronDown, Plus } from "lucide-react";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { timeAgo } from "@/utils/timeAgo";
import { cn } from "@/utils/cn";

export const STRIP_OPEN_H = 148;
export const STRIP_CLOSED_H = 44;

/** "My Projects" bar at the bottom of the masterplan: switch project or add a new one. */
export function ProjectsStrip({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { projects, activeProject, setActiveProject, unitCount } = useAppStore();

  return (
    <section
      aria-label={t("prj.myProjects")}
      className="absolute inset-x-3 bottom-0 z-20 overflow-hidden rounded-t-2xl border border-b-0 border-line bg-surface/95 shadow-sheet backdrop-blur transition-[height] duration-500 ease-[var(--ease-out-expo)] lg:inset-x-5"
      style={{ height: open ? STRIP_OPEN_H : STRIP_CLOSED_H }}
    >
      <div className="flex h-11 items-center justify-between gap-3 px-4">
        <button onClick={onToggle} aria-expanded={open} className="flex items-center gap-2 font-display text-[18px] font-medium tracking-tight text-ink-900">
          {t("prj.myProjects")}
          <ChevronDown className={cn("h-4 w-4 text-ink-400 transition-transform duration-300", !open && "rotate-180")} />
        </button>
        <Link to="/projects" className="text-[13px] font-medium text-ink-500 transition-colors hover:text-ink-900">
          {t("prj.viewAll")}
        </Link>
      </div>

      <div className="no-scrollbar flex touch-pan-x gap-3 overflow-x-auto px-4 pb-4">
        {projects.map((p) => {
          const active = p.id === activeProject.id;
          return (
            <button
              key={p.id}
              onClick={() => setActiveProject(p.id)}
              aria-pressed={active}
              className={cn(
                "flex w-[260px] shrink-0 items-center gap-3 rounded-xl border bg-surface p-2 text-left transition-all",
                active ? "border-accent-500 ring-1 ring-accent-500" : "border-line hover:border-ink-300 hover:shadow-soft"
              )}
            >
              <img src={p.image} alt="" className="h-[60px] w-[84px] shrink-0 rounded-lg bg-ink-50 object-cover" draggable={false} />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold text-ink-900">{p.name}</span>
                <span className="block text-[12px] text-ink-500">{t("prj.units", { n: unitCount(p.id) })}</span>
                <span className="block truncate text-[11px] text-ink-400">{t("prj.updated", { when: timeAgo(p.updatedAt, t) })}</span>
              </span>
            </button>
          );
        })}

        <button
          onClick={() => navigate("/projects/new")}
          className="flex w-[220px] shrink-0 items-center justify-center gap-2.5 rounded-xl border border-dashed border-ink-200 bg-surface/60 px-4 text-[14px] font-semibold text-ink-700 transition-colors hover:border-accent-500 hover:bg-accent-50 hover:text-ink-900"
        >
          <Plus className="h-5 w-5" strokeWidth={1.8} />
          {t("prj.add")}
        </button>
      </div>
    </section>
  );
}
