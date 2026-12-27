import { Link, useLocation } from "@/lib/router";
import { FolderKanban, Inbox, Lock, Menu, Users } from "lucide-react";
import { getToken } from "@/lib/auth";
import { useAppStore } from "@/store/AppStore";
import { useI18n } from "@/i18n/I18nProvider";
import { Logo } from "@/components/ui/Logo";
import { IconButton } from "@/components/ui/IconButton";
import { LanguageSwitch } from "./LanguageSwitch";
import { FavoritesButton } from "./FavoritesButton";
import { ViewTabs } from "./ViewTabs";

export function Header({ logoSrc }: { logoSrc?: string }) {
  const { setMenuOpen } = useAppStore();
  const { t } = useI18n();
  const { pathname } = useLocation(); // re-check the session on every page change (after login / logout)
  const signedIn = !!getToken();

  return (
    <header className="pt-safe relative z-40 shrink-0 border-b border-white/5 bg-[#061214]/90 backdrop-blur-xl">
      <div className="flex h-14 items-center gap-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] short:h-12 lg:h-16 lg:px-6 2xl:px-8">
        {/* Logo slot */}
        <div className="flex min-w-0 flex-1 basis-0 items-center">
          <Link to="/masterplan" className="rounded-lg" aria-label="Home">
            <Logo src={logoSrc} textClassName="short:max-md:hidden" />
          </Link>
        </div>

        {/* Inline tabs — desktop + landscape phones */}
        <ViewTabs className="hidden short:block lg:block" labelClassName="short:max-md:sr-only" />

        {/* Actions */}
        <div className="flex flex-1 basis-0 items-center justify-end gap-1">
          <LanguageSwitch className="hidden sm:block" />
          <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
          <FavoritesButton />
          {/* Always visible: signed-out visitors are sent to sign-in and come back here */}
          <Link
            to="/projects"
            aria-current={pathname.startsWith("/projects") ? "page" : undefined}
            className="ml-1 inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 text-[13px] font-semibold text-ink-900 hover:border-accent-500 hover:bg-accent-600/20 aria-[current=page]:border-accent-500 aria-[current=page]:bg-accent-600/25 sm:px-4"
          >
            <FolderKanban className="h-4 w-4" />
            <span className="hidden sm:inline">{t("tabs.projects")}</span>
          </Link>
          {signedIn && (
            <Link
              to="/admin/team"
              aria-label="Team"
              title="Team"
              aria-current={pathname.startsWith("/admin/team") ? "page" : undefined}
              className="ml-1 hidden h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-ink-900 hover:border-accent-500 hover:bg-accent-600/20 aria-[current=page]:border-accent-500 aria-[current=page]:bg-accent-600/25 sm:inline-flex"
            >
              <Users className="h-4 w-4" />
            </Link>
          )}
          <Link
            to={signedIn ? "/admin/leads" : "/login"}
            className="ml-1 inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 text-[13px] font-semibold text-ink-900 hover:border-accent-500 hover:bg-accent-600/20 sm:px-4"
          >
            {signedIn ? <Inbox className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            <span className="hidden sm:inline">{signedIn ? "Leads" : "Login"}</span>
          </Link>
          <IconButton aria-label={t("header.menu")} onClick={() => setMenuOpen(true)} className="ml-1" variant="solid">
            <Menu className="h-[18px] w-[18px]" strokeWidth={2} />
          </IconButton>
        </div>
      </div>

      {/* Mobile portrait tabs */}
      <div className="px-3 pb-2.5 short:hidden lg:hidden">
        <ViewTabs fullWidth />
      </div>
    </header>
  );
}
