import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "@/lib/router";
import { ArrowUpRight, FolderKanban, Inbox, Lock, Bug, UserPlus, Users, CalendarDays, FileWarning, Loader, Palette, X, ClipboardCheck, MapPinned, Tags, LayoutDashboard } from "lucide-react";
import { useAppStore } from "@/store/AppStore";
import { LeadDialog } from "@/components/leads/LeadForm";
import { useI18n } from "@/i18n/I18nProvider";
import { Logo } from "@/components/ui/Logo";
import { IconButton } from "@/components/ui/IconButton";
import { LanguageSwitch } from "./LanguageSwitch";
import { viewTabs } from "./ViewTabs";
import { cn } from "@/utils/cn";

export function MenuDrawer() {
  const { menuOpen, setMenuOpen } = useAppStore();
  const { t } = useI18n();
  const location = useLocation();
  const closeRef = useRef<HTMLButtonElement>(null);

  // Close on route change
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, setMenuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [menuOpen, setMenuOpen]);

  const [booking, setBooking] = useState(false);
  if (!menuOpen) return <LeadDialog open={booking} onClose={() => setBooking(false)} />;

  // Developer pages are only listed in development builds; buyers never see them.
  const isDev = process.env.NODE_ENV !== "production";
  const systemLinks = [
    { to: "/admin", label: "Admin panel", icon: LayoutDashboard },
    { to: "/admin/leads", label: "Leads", icon: Inbox },
    { to: "/admin/qa", label: "Content QA", icon: ClipboardCheck },
    { to: "/admin/prices", label: "Prices & status", icon: Tags },
    { to: "/projects", label: t("tabs.projects"), icon: FolderKanban },
    { to: "/magnolia-trace", label: "Magnolia Trace", icon: MapPinned },
    { to: "/admin/team", label: "Team", icon: Users },
    { to: "/login", label: "Admin login", icon: Lock },
    { to: "/signup", label: "Create account", icon: UserPlus },
    ...(isDev
      ? [
    { to: "/design-system", label: t("menu.designSystem"), icon: Palette },
    { to: "/loading", label: t("menu.loading"), icon: Loader },
    { to: "/this-page-does-not-exist", label: t("menu.notFound"), icon: FileWarning },
    { to: "/error", label: t("menu.error"), icon: FileWarning },
    { to: "/crash", label: t("menu.crash"), icon: Bug },
        ]
      : []),
  ];

  const exploreLinks = [t("menu.project"), t("menu.location"), t("menu.gallery"), t("menu.contact")];

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={t("menu.title")}>
      <div className="absolute inset-0 animate-fade-in bg-black/45 backdrop-blur-[2px]" onClick={() => setMenuOpen(false)} />
      <aside className="pt-safe pb-safe absolute right-0 top-0 flex h-full w-full max-w-[420px] animate-slide-in-right flex-col bg-surface shadow-lift">
        <div className="flex h-16 items-center justify-between border-b border-line px-5">
          <Logo />
          <IconButton ref={closeRef} aria-label={t("menu.close")} onClick={() => setMenuOpen(false)} variant="outline">
            <X className="h-5 w-5" />
          </IconButton>
        </div>

        <div className="scrollbar-thin flex-1 overflow-y-auto px-5 py-6">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-400">{t("menu.explore")}</p>
          <ul className="mb-8 space-y-1">
            {viewTabs.map(({ to, key, icon: Icon }) => (
              <li key={to}>
                <Link
                  to={to}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-3 text-[15px] font-medium transition-colors hover:bg-ink-50",
                    location.pathname === to ? "bg-accent-50 text-ink-900" : "text-ink-700"
                  )}
                >
                  <Icon className="h-5 w-5 text-accent-600" strokeWidth={1.7} />
                  {t(key)}
                </Link>
              </li>
            ))}
          </ul>

          <ul className="mb-8 divide-y divide-line border-y border-line">
            {exploreLinks.map((label) => (
              <li key={label}>
                <a
                  href="#"
                  onClick={(e) => e.preventDefault()}
                  className="group flex items-center justify-between py-4 font-display text-[22px] text-ink-900"
                >
                  {label}
                  <ArrowUpRight className="h-5 w-5 text-ink-300 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent-600" />
                </a>
              </li>
            ))}
          </ul>

          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-400">{t("menu.system")}</p>
          <ul className="grid grid-cols-2 gap-2">
            {systemLinks.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <Link
                  to={to}
                  className="flex h-full items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-[13px] font-medium text-ink-600 transition-colors hover:border-ink-300 hover:text-ink-900"
                >
                  <Icon className="h-4 w-4 shrink-0 text-ink-400" strokeWidth={1.8} />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-line p-5">
          <div className="mb-4 flex items-center justify-between sm:hidden">
            <span className="text-sm text-ink-500">{t("header.language")}</span>
            <LanguageSwitch />
          </div>
          <button onClick={() => { setBooking(true); setMenuOpen(false); }} className="flex w-full items-center justify-center gap-2 rounded-full bg-accent-600 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-accent-700">
            <CalendarDays className="h-4 w-4" />
            {t("menu.cta")}
          </button>
          <p className="mt-2 text-center text-xs text-ink-400">{t("menu.ctaSub")}</p>
        </div>
      </aside>
    </div>
  );
}
