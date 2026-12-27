"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  BellRing, Building2, GalleryHorizontalEnd, Cog, DatabaseZap, FileDown, HardDrive, Images, Wand2, Camera, Code2, Gauge, Globe, FolderKanban, ClipboardCheck, ExternalLink, FileSpreadsheet, FileText, History, Inbox, Layers, Layers3, LayoutDashboard, LayoutGrid, LogOut,
  Menu, Palette, Settings2, Shapes, Tags, Type, Users, X, Globe2, type LucideIcon,
} from "lucide-react";
import { Link, NavLink, useLocation, useNavigate } from "@/lib/router";
import { logout, useSession, type Role, type SessionUser } from "@/lib/auth";
import { LogoMark, Wordmark } from "@/components/ui/Logo";
import { ROLE_LABEL } from "@/lib/adminApi";
import { cn } from "@/utils/cn";

type NavItem = { to: string; label: string; icon: LucideIcon; roles?: Role[]; end?: boolean };
const ADMINS: Role[] = ["SUPER_ADMIN", "CLIENT_ADMIN"];

/** Sidebar: grouped, and filtered by role (agents only see what they can use). */
export const ADMIN_NAV: { group: string; items: NavItem[] }[] = [
  { group: "", items: [{ to: "/admin", label: "Overview", icon: LayoutDashboard, end: true }] },
  { group: "Website", items: [{ to: "/admin/website", label: "Home page", icon: Globe2, roles: ["SUPER_ADMIN"] }] },
  {
    group: "Inventory",
    items: [
      { to: "/admin/units", label: "Units", icon: LayoutGrid },
      { to: "/admin/unit-types", label: "Unit types", icon: Shapes, roles: ADMINS },
      { to: "/admin/import", label: "Import & export", icon: FileSpreadsheet, roles: ADMINS },
      { to: "/admin/prices", label: "Magnolia prices", icon: Tags, roles: ADMINS },
    ],
  },
  {
    group: "Media",
    items: [
      { to: "/admin/views", label: "Camera views", icon: Camera, roles: ADMINS },
      { to: "/admin/masks", label: "Masks", icon: Layers3, roles: ADMINS },
      { to: "/admin/mask-pipeline", label: "Mask pipeline", icon: Wand2, roles: ADMINS },
      { to: "/admin/plans", label: "Plans", icon: FileText, roles: ADMINS },
    ],
  },
  {
    group: "Project",
    items: [
      { to: "/admin/settings", label: "Project settings", icon: Settings2, roles: ADMINS },
      { to: "/admin/structure", label: "Structure", icon: Layers, roles: ADMINS },
      { to: "/admin/branding", label: "Branding", icon: Palette, roles: ADMINS },
      { to: "/admin/content", label: "Content", icon: Type, roles: ADMINS },
      { to: "/admin/notifications", label: "Notifications", icon: BellRing, roles: ADMINS },
    ],
  },
  {
    group: "Website",
    items: [
      { to: "/admin/showcase", label: "Showcase", icon: GalleryHorizontalEnd, roles: ADMINS },
      { to: "/admin/domains", label: "Domains & intro", icon: Globe, roles: ADMINS },
      { to: "/admin/embed", label: "Website widget", icon: Code2, roles: ADMINS },
      { to: "/admin/usage", label: "Usage", icon: Gauge, roles: ADMINS },
    ],
  },
  {
    group: "Automation",
    items: [
      { to: "/admin/jobs", label: "Background jobs", icon: Cog, roles: ADMINS },
      { to: "/admin/images", label: "Picture sizes", icon: Images, roles: ADMINS },
      { to: "/admin/pdf-sheets", label: "PDF unit sheets", icon: FileDown, roles: ADMINS },
      { to: "/admin/data-sync", label: "Data sync", icon: DatabaseZap, roles: ADMINS },
      { to: "/admin/storage", label: "Storage cleanup", icon: HardDrive, roles: ADMINS },
    ],
  },
  { group: "Sales", items: [{ to: "/admin/leads", label: "Leads", icon: Inbox }] },
  {
    group: "Company",
    items: [
      { to: "/admin/team", label: "Team & invites", icon: Users, roles: ADMINS },
      { to: "/admin/projects-index", label: "All projects", icon: FolderKanban, roles: ["SUPER_ADMIN"] },
      { to: "/admin/organisations", label: "Organisations", icon: Building2, roles: ["SUPER_ADMIN"] },
      { to: "/admin/audit", label: "Audit log", icon: History, roles: ADMINS },
      { to: "/admin/qa", label: "Content QA", icon: ClipboardCheck, roles: ADMINS },
    ],
  },
];

type Ctx = { user: SessionUser | null; refresh: () => Promise<void> };
const AdminCtx = createContext<Ctx>({ user: null, refresh: async () => {} });
/** Signed-in admin for every page inside the shell (one /auth/me call for the whole panel). */
export const useAdmin = () => useContext(AdminCtx);

export function navFor(role: Role | undefined) {
  return ADMIN_NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.roles || (role && i.roles.includes(role))) })).filter((g) => g.items.length);
}

/**
 * Admin layout (roadmap week 23): sidebar + top bar, protected (signed-in only), menu based on role.
 * Mobile: top bar with a menu button that opens the same sidebar as a drawer.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const { user, refresh } = useSession();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (user === null) navigate(`/login?next=${encodeURIComponent(pathname)}`, { replace: true });
  }, [user, pathname, navigate]);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const groups = navFor(user?.role);
  const current = groups.flatMap((g) => g.items).find((i) => (i.end ? pathname === i.to : pathname === i.to || pathname.startsWith(i.to + "/")));

  const signOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  if (!user)
    return (
      <div className="h-app grid place-items-center bg-canvas text-[13px] text-ink-500" data-admin-checking>
        Checking access…
      </div>
    );

  // sidebar entrance order: every heading and link one step after the previous one
  const starts = groups.reduce<number[]>((acc, _g, k) => [...acc, k ? acc[k - 1] + groups[k - 1].items.length + 1 : 2], []);
  const order = (gi: number, ii: number) => starts[gi] + 1 + ii;
  const total = groups.reduce((n, g) => n + g.items.length + 1, 2);
  const sidebar = (
    <nav aria-label="Admin" className="flex h-full flex-col">
      <Link to="/admin" className="side-in flex items-center gap-2.5 px-5 pb-5 pt-5" style={{ ["--i" as string]: 0 }}>
        <LogoMark className="h-9" />
        <Wordmark variant="dark" />
      </Link>
      <div className="side-in mx-4 mb-3 rounded-xl border border-line bg-canvas/50 px-3 py-2" style={{ ["--i" as string]: 1 }}>
        <p className="truncate text-[12px] font-semibold text-ink-900">{user.organizationName ?? "Onyx Renders"}</p>
        <p className="text-[11px] text-ink-500">{ROLE_LABEL[user.role]}</p>
      </div>
      <div className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-4">
        {groups.map((g, gi) => (
          <div key={g.group || "top"} className="mt-3 first:mt-0">
            {g.group && (
              <p className="side-in px-3 pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-400" style={{ ["--i" as string]: order(gi, -1) }}>
                {g.group}
              </p>
            )}
            <ul className="space-y-0.5">
              {g.items.map(({ to, label, icon: Icon, end }, ii) => (
                <li key={to} className="side-in" style={{ ["--i" as string]: order(gi, ii) }}>
                  <NavLink
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      cn(
                        "side-link relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors duration-300",
                        isActive ? "bg-accent-100 text-ink-950" : "text-ink-600 hover:bg-ink-50 hover:text-ink-900"
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span aria-hidden className="side-bar absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-accent-400" />}
                        <Icon className={cn("side-icon h-[18px] w-[18px] shrink-0", isActive ? "text-accent-300" : "text-ink-400")} strokeWidth={1.8} />
                        {label}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="side-in border-t border-line p-3" style={{ ["--i" as string]: total + 2 }}>
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-600 text-[13px] font-bold uppercase text-white">{(user.name ?? user.email).slice(0, 1)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-ink-900">{user.name ?? user.email}</p>
            <p className="truncate text-[11px] text-ink-500">{user.email}</p>
          </div>
          <button onClick={signOut} className="grid h-8 w-8 place-items-center rounded-full text-ink-500 hover:bg-ink-50 hover:text-ink-900" aria-label="Sign out" title="Sign out" data-sign-out>
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </nav>
  );

  return (
    <AdminCtx.Provider value={{ user, refresh }}>
      <div className="h-app flex overflow-hidden bg-canvas" data-admin-shell>
        {/* desktop sidebar */}
        <aside className="hidden w-[256px] shrink-0 border-r border-line bg-surface lg:block">{sidebar}</aside>

        {/* mobile drawer */}
        {open && (
          <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
            <div className="absolute inset-0 animate-fade-in bg-black/50" onClick={() => setOpen(false)} />
            <aside className="pt-safe absolute left-0 top-0 h-full w-[84%] max-w-[300px] animate-slide-in-left bg-surface shadow-lift">
              <button onClick={() => setOpen(false)} className="absolute right-3 top-4 grid h-9 w-9 place-items-center rounded-full text-ink-500 hover:bg-ink-50" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
              {sidebar}
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* top bar */}
          <header className="pt-safe flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface/80 px-4 backdrop-blur lg:px-8" data-admin-topbar>
            <button onClick={() => setOpen(true)} className="grid h-9 w-9 place-items-center rounded-full text-ink-700 hover:bg-ink-50 lg:hidden" aria-label="Open admin menu" data-admin-menu>
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="min-w-0 flex-1 truncate text-[13px] text-ink-500">
              <Link to="/admin" className="hover:text-ink-900">Admin</Link>
              {current && current.to !== "/admin" && (
                <>
                  <span className="mx-2 text-ink-300">/</span>
                  <span className="font-semibold text-ink-900">{current.label}</span>
                </>
              )}
            </nav>
            <Link to="/" className="hidden items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink-700 hover:border-ink-300 hover:text-ink-900 sm:inline-flex">
              View website <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <span className="grid h-8 w-8 place-items-center rounded-full bg-accent-600 text-[12px] font-bold uppercase text-white lg:hidden" title={user.email}>
              {(user.name ?? user.email).slice(0, 1)}
            </span>
          </header>
          <main className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain" data-admin-main>
            {children}
          </main>
        </div>
      </div>
    </AdminCtx.Provider>
  );
}

/** Standard page width + padding inside the shell. */
export function AdminPage({ children, wide }: { children: ReactNode; wide?: boolean }) {
  // admin-anim: the page header and each block below float in one after another (src/index.css)
  return <div className={cn("admin-anim mx-auto w-full px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pt-8", wide ? "max-w-[1440px]" : "max-w-[1200px]")}>{children}</div>;
}
