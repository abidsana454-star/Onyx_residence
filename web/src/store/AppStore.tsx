import type { Unit } from "@/data/units";
import { generateUnits, units as demoUnits } from "@/data/units";
import { villaUnits } from "@/data/villaPlans";
import { DEFAULT_LAYOUT_VERSION, DEFAULT_PROJECT, DEFAULT_PROJECT_ID, RENDERED, VILLA_BLOCKS, type Project } from "@/data/projects";
import { MAGNOLIA_ID, MAGNOLIA_PROJECT, magnoliaUnits } from "@/data/magnolia";
import { ONYX_VILLA_ID, ONYX_VILLA_PROJECT, onyxVillaUnits } from "@/data/villa";
import { applyOverrides, fetchOverrides, OVERRIDES_EVENT, type Overrides } from "@/lib/overridesApi";
import { fetchUnits } from "@/api/units";
import { deleteProjectRemote, fetchProjects, saveProjectRemote } from "@/lib/projectsApi";
import { apiFetch, AUTH_EVENT, getToken } from "@/lib/auth";
import { fetchMyOrg, getPublicOrg } from "@/lib/publicOrg";
import { track } from "@/lib/analytics";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

type SaveResult = { ok: true; id: string } | { ok: false; error: string };

type AppStore = {
  /** Units of the ACTIVE project only (every page reads this). */
  units: Unit[];
  unitsLoading: boolean;
  unitsError: string | null;
  /** Saved unit ids (this browser). Never pruned automatically — a unit may just be hidden right now. */
  favorites: string[];
  /** Saved units that exist in the loaded projects, newest first. */
  favoriteUnits: Unit[];
  /** Header counter: saved units that can be shown (all saved ids while data is still loading). */
  favoriteCount: number;
  clearFavorites: () => void;
  /** Every loaded unit of every project (favourites page). */
  allUnits: Unit[];
  isFavorite: (id: string) => boolean;
  toggleFavorite: (id: string) => void;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  panelCollapsed: boolean;
  setPanelCollapsed: (v: boolean) => void;
  menuOpen: boolean;
  setMenuOpen: (v: boolean) => void;
  showFavoritesOnly: boolean;
  setShowFavoritesOnly: (v: boolean) => void;
  selectedBuilding: string | null;
  selectedFloor: number | null;
  selectBuilding: (b: string | null, floor?: number | null) => void;
  setSelectedFloor: (f: number | null) => void;

  /* ---- Projects ---- */
  projects: Project[];
  activeProject: Project;
  setActiveProject: (id: string) => void;
  unitCount: (projectId: string) => number;
  /** Built-in project → this browser; every other project → saved on the server (needs sign-in). */
  saveProject: (p: Project) => Promise<SaveResult>;
  deleteProject: (id: string) => Promise<{ ok: boolean; error?: string }>;
  /** false while the server's project list is still loading. */
  projectsReady: boolean;
};

const Ctx = createContext<AppStore | null>(null);
const FAV_KEY = "aurelia.favorites";
const PROJECTS_KEY = "aurelia.projects.v1";
const CUSTOM_UNITS_KEY = "aurelia.units.custom.v1";
const ACTIVE_KEY = "aurelia.activeProject";

type StoredProjects = { custom: Project[]; builtin: (Partial<Project> & { layout?: number }) | null };

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function loadProjects(): Project[] {
  const stored = readJson<StoredProjects>(PROJECTS_KEY, { custom: [], builtin: null });
  // A saved copy of the built-in project only counts if it was made with the current pin layout.
  const ov = stored.builtin && stored.builtin.layout === DEFAULT_LAYOUT_VERSION ? stored.builtin : null;
  const builtin: Project = { ...DEFAULT_PROJECT, ...(ov ?? {}), id: DEFAULT_PROJECT_ID, builtin: true };
  return [builtin, ...(stored.custom ?? [])];
}

function persist(projects: Project[], customUnits: Unit[]) {
  const builtin = projects.find((p) => p.builtin);
  const stored: StoredProjects = {
    custom: projects.filter((p) => !p.builtin),
    // The bundled image is already in the app — only store the image if the user replaced it.
    builtin: builtin
      ? {
          layout: DEFAULT_LAYOUT_VERSION,
          name: builtin.name,
          hotspots: builtin.hotspots,
          updatedAt: builtin.updatedAt,
          ...(builtin.image !== DEFAULT_PROJECT.image ? { image: builtin.image } : {}),
        }
      : null,
  };
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(stored));
  localStorage.setItem(CUSTOM_UNITS_KEY, JSON.stringify(customUnits));
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [apiUnits, setApiUnits] = useState<Unit[]>([]);
  const [unitsLoading, setUnitsLoading] = useState(true);
  const [unitsError, setUnitsError] = useState<string | null>(null);

  // Built-in project + older projects that were only saved in this browser
  const [localProjects, setLocalProjects] = useState<Project[]>(loadProjects);
  const [customUnits, setCustomUnits] = useState<Unit[]>(() => readJson<Unit[]>(CUSTOM_UNITS_KEY, []));
  // Projects saved on the server (null = not loaded / backend not reachable)
  const [remoteProjects, setRemoteProjects] = useState<Project[] | null>(null);
  const [projectsReady, setProjectsReady] = useState(false);
  // Privacy: another company's members, and guests who came through another company's link (/c/<slug>),
  // see only that company's projects (not the Onyx Renders demo or this browser's drafts)
  const [otherCompany, setOtherCompany] = useState(false);
  // Onyx team = SUPER_ADMIN or a member of the home company: the only people who see the clients' bundled projects
  const [onyxTeam, setOnyxTeam] = useState(false);
  // The saved id is checked against the project list on use (server projects arrive a moment later).
  const [activeId, setActiveId] = useState<string>(() => readJson<string>(ACTIVE_KEY, DEFAULT_PROJECT_ID));

  // Load the server's projects now and again whenever someone signs in / out (each member sees their own).
  useEffect(() => {
    let run = 0;
    const load = () => {
      const mine = ++run;
      setProjectsReady(false);
      const home = process.env.NEXT_PUBLIC_HOME_ORG ?? "onyx-renders";
      // signed in → the member's own company; guest → the company whose link they opened
      const company = getToken() ? fetchMyOrg().then((o) => o?.slug ?? null) : Promise.resolve(getPublicOrg());
      const role = getToken()
        ? apiFetch("/api/auth/me")
            .then((r) => (r.ok ? r.json() : null))
            .then((b: { user?: { role?: string } } | null) => b?.user?.role ?? null)
            .catch(() => null)
        : Promise.resolve(null);
      Promise.all([fetchProjects(), company, role]).then(([list, org, r]) => {
        if (mine !== run) return;
        setOtherCompany(!!org && org !== home);
        setOnyxTeam(r === "SUPER_ADMIN" || (!!r && org === home));
        setRemoteProjects(list);
        setProjectsReady(true);
      });
    };
    load();
    window.addEventListener(AUTH_EVENT, load);
    return () => {
      run++;
      window.removeEventListener(AUTH_EVENT, load);
    };
  }, []);

  const projects = useMemo(() => {
    const remote = remoteProjects ?? [];
    const ids = new Set(remote.map((p) => p.id));
    const [builtin, ...local] = localProjects;
    // the built-in demo and this browser's drafts belong to Onyx Renders — not shown on another company's link
    if (otherCompany && remote.length > 0) return remote;
    // the clients' bundled projects (Magnolia Trace, Onyx Villa) are private: Onyx team only
    const clients = onyxTeam ? [MAGNOLIA_PROJECT, ONYX_VILLA_PROJECT] : [];
    return [builtin, ...clients, ...remote, ...local.filter((p) => !ids.has(p.id) && p.id !== MAGNOLIA_ID && p.id !== ONYX_VILLA_ID)];
  }, [localProjects, remoteProjects, otherCompany, onyxTeam]);

  useEffect(() => {
    let cancelled = false;
    let loaded = false;
    const load = () =>
      fetchUnits()
        .then((data) => {
          if (!cancelled) setApiUnits(data);
          loaded = true;
        })
        .catch((err: unknown) => {
          // Backend not reachable (not running / no .env): fall back to built-in demo units
          // so the masterplan pins, counts and popups still work. (A failed refresh keeps the last data.)
          if (loaded || cancelled) return;
          console.warn("API unavailable, using demo units:", err instanceof Error ? err.message : err);
          setApiUnits(demoUnits.map((u) => ({ ...u })));
          setUnitsError(null);
        })
        .finally(() => {
          if (!cancelled) setUnitsLoading(false);
        });
    void load();
    // Admin edits (status, price, area, imports) reach open pages within a minute — and right away when the tab is focused again.
    const timer = window.setInterval(() => document.visibilityState === "visible" && void load(), 60_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
    } catch {
      return [];
    }
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [selectedBuilding, setSelectedBuilding] = useState<string | null>(null);
  const [selectedFloor, setSelectedFloor] = useState<number | null>(null);

  const selectBuilding = useCallback((b: string | null, floor: number | null = null) => {
    setSelectedBuilding(b);
    setSelectedFloor(b ? floor : null);
  }, []);

  useEffect(() => {
    try {
      if (localStorage.getItem(FAV_KEY) !== JSON.stringify(favorites)) localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
    } catch {
      /* ignore */
    }
  }, [favorites]);
  // Another tab changed the favourites → follow it (same browser, same list)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== FAV_KEY) return;
      try {
        setFavorites(JSON.parse(e.newValue || "[]"));
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const clearFavorites = useCallback(() => setFavorites([]), []);

  // (allUnits is defined further down; the ref lets this stable callback describe the unit in analytics)
  const unitsRef = useRef<Unit[]>([]);
  const favRef = useRef(favorites);
  favRef.current = favorites;
  const toggleFavorite = useCallback((id: string) => {
    // analytics outside the state updater (React may run updaters twice in development)
    const on = !favRef.current.includes(id);
    const u = unitsRef.current.find((x) => x.id === id);
    track(on ? "favorite_added" : "favorite_removed", { unit_code: u?.code ?? id, building: u?.building, project: u?.projectId ?? "aurelia", favorites: favRef.current.length + (on ? 1 : -1) });
    setFavorites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  }, []);
  const isFavorite = useCallback((id: string) => favorites.includes(id), [favorites]);

  /* ---------------- Projects ---------------- */
  const activeProject = projects.find((p) => p.id === activeId) ?? projects[0];

  // Server projects: demo units (2 per floor) generated from their pins, same ids on every device.
  const remoteUnits = useMemo(
    () =>
      (remoteProjects ?? []).flatMap((p) => {
        const list = generateUnits(p.id, Array.from(new Set(p.hotspots.map((h) => h.building))), p.floors);
        // Project settings → "Show prices" off: buyers see "Price on request"
        return p.showPrices === false ? list.map((u) => ({ ...u, price: null })) : list;
      }),
    [remoteProjects]
  );

  // All units, tagged with their project (backend units belong to the built-in project).
  const builtinPins = localProjects.find((p) => p.builtin)?.hotspots;
  const builtinFloors = localProjects.find((p) => p.builtin)?.floors ?? 4;
  // Buildings of the built-in project that the backend has no units for (D–J, mansion) get demo units.
  const extraBuiltinUnits = useMemo(() => {
    if (unitsLoading || !builtinPins) return [];
    const have = new Set(apiUnits.map((u) => u.building));
    const missing = builtinPins.map((h) => h.building).filter((b) => !have.has(b));
    // Rendered buildings (masterplan Tower / Villa views) get demo units until the backend has real ones.
    const rendered = RENDERED.filter((r) => !have.has(r.code)).flatMap((r) => (r.code === "V" ? villaUnits(DEFAULT_PROJECT_ID) : generateUnits(DEFAULT_PROJECT_ID, [r.code], r.floors)));
    const blocks = VILLA_BLOCKS.filter((b) => !have.has(b.code)).flatMap((b) => generateUnits(DEFAULT_PROJECT_ID, [b.code], b.floors));
    return [...generateUnits(DEFAULT_PROJECT_ID, missing, builtinFloors), ...rendered, ...blocks];
  }, [apiUnits, unitsLoading, builtinPins, builtinFloors]);

  // Magnolia Trace: status + price set by an admin (saved in the backend), refreshed when an admin saves
  const [mtOverrides, setMtOverrides] = useState<Overrides>({});
  useEffect(() => {
    const load = () => fetchOverrides(MAGNOLIA_ID).then(setMtOverrides);
    load();
    window.addEventListener(OVERRIDES_EVENT, load);
    return () => window.removeEventListener(OVERRIDES_EVENT, load);
  }, []);
  const magnoliaWithOverrides = useMemo(() => applyOverrides(magnoliaUnits, mtOverrides, "USD"), [mtOverrides]);
  const allUnits = useMemo(
    () => [
      ...apiUnits.map((u) => ({ ...u, projectId: DEFAULT_PROJECT_ID })),
      ...extraBuiltinUnits,
      // the clients' bundled projects: their units only for the Onyx team (privacy)
      ...(onyxTeam ? [...magnoliaWithOverrides, ...onyxVillaUnits] : []),
      ...remoteUnits,
      ...customUnits,
    ],
    [apiUnits, extraBuiltinUnits, magnoliaWithOverrides, remoteUnits, customUnits, onyxTeam]
  );
  const units = useMemo(() => allUnits.filter((u) => u.projectId === activeProject.id), [allUnits, activeProject.id]);
  unitsRef.current = allUnits;
  const unitCount = useCallback((projectId: string) => allUnits.filter((u) => u.projectId === projectId).length, [allUnits]);

  const setActiveProject = useCallback((id: string) => {
    setActiveId(id);
    setSelectedId(null);
    setSelectedBuilding(null);
    setSelectedFloor(null);
    setShowFavoritesOnly(false);
    try {
      localStorage.setItem(ACTIVE_KEY, JSON.stringify(id));
    } catch {
      /* ignore */
    }
  }, []);

  /** Built-in project: only its pins / name / image change, kept in this browser. */
  const saveBuiltin = useCallback(
    (incoming: Project): SaveResult => {
      const next: Project = { ...incoming, updatedAt: Date.now(), builtin: true };
      const nextLocal = localProjects.map((p) => (p.builtin ? next : p));
      try {
        persist(nextLocal, customUnits);
      } catch {
        return { ok: false, error: "storage" };
      }
      setLocalProjects(nextLocal);
      return { ok: true, id: next.id };
    },
    [localProjects, customUnits]
  );

  const saveProject = useCallback(
    async (incoming: Project): Promise<SaveResult> => {
      if (incoming.builtin) return saveBuiltin(incoming);
      const onServer = !!remoteProjects?.some((p) => p.id === incoming.id);
      const res = await saveProjectRemote(incoming, !onServer);
      if (!res.ok) return res;
      const saved = res.project;
      setRemoteProjects((list) => {
        const cur = list ?? [];
        return cur.some((p) => p.id === saved.id) ? cur.map((p) => (p.id === saved.id ? saved : p)) : [...cur, saved];
      });
      // An older browser-only project that was just uploaded: drop the local copy.
      if (!onServer && localProjects.some((p) => p.id === incoming.id && !p.builtin)) {
        const nextLocal = localProjects.filter((p) => p.id !== incoming.id);
        const nextUnits = customUnits.filter((u) => u.projectId !== incoming.id);
        try {
          persist(nextLocal, nextUnits);
        } catch {
          /* ignore */
        }
        setLocalProjects(nextLocal);
        setCustomUnits(nextUnits);
        if (activeId === incoming.id) setActiveId(saved.id);
      }
      return { ok: true, id: saved.id };
    },
    [saveBuiltin, remoteProjects, localProjects, customUnits, activeId]
  );

  const deleteProject = useCallback(
    async (id: string) => {
      const target = projects.find((p) => p.id === id);
      if (!target || target.builtin) return { ok: false };
      if (target.remote) {
        const res = await deleteProjectRemote(id);
        if (!res.ok) return res;
        setRemoteProjects((list) => (list ?? []).filter((p) => p.id !== id));
      } else {
        const nextLocal = localProjects.filter((p) => p.id !== id);
        const nextUnits = customUnits.filter((u) => u.projectId !== id);
        try {
          persist(nextLocal, nextUnits);
        } catch {
          /* ignore */
        }
        setLocalProjects(nextLocal);
        setCustomUnits(nextUnits);
      }
      if (activeId === id) setActiveProject(DEFAULT_PROJECT_ID);
      return { ok: true };
    },
    [projects, localProjects, customUnits, activeId, setActiveProject]
  );

  // Favourites are NOT pruned automatically (day 85): after sign-in the project list is scoped to the user's company,
  // and while the backend is slow or down units are missing — deleting "unknown" ids lost real favourites.
  // Unknown ids are only hidden; the favourites page lets the buyer remove them.
  const favoriteUnits = useMemo(() => {
    const byId = new Map(allUnits.map((u) => [u.id, u]));
    return [...favorites].reverse().flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  }, [favorites, allUnits]);
  const favoriteCount = unitsLoading || !projectsReady ? favorites.length : favoriteUnits.length;

  const value = useMemo(
    () => ({
      units,
      unitsLoading,
      unitsError,
      favorites,
      favoriteUnits,
      favoriteCount,
      clearFavorites,
      allUnits,
      isFavorite,
      toggleFavorite,
      selectedId,
      setSelectedId,
      panelCollapsed,
      setPanelCollapsed,
      menuOpen,
      setMenuOpen,
      showFavoritesOnly,
      setShowFavoritesOnly,
      selectedBuilding,
      selectedFloor,
      selectBuilding,
      setSelectedFloor,
      projects,
      activeProject,
      setActiveProject,
      unitCount,
      saveProject,
      deleteProject,
      projectsReady,
    }),
    [
      units, unitsLoading, unitsError, favorites, favoriteUnits, favoriteCount, clearFavorites, allUnits, isFavorite, toggleFavorite, selectedId, panelCollapsed, menuOpen,
      showFavoritesOnly, selectedBuilding, selectedFloor, selectBuilding, projects, activeProject, setActiveProject,
      unitCount, saveProject, deleteProject, projectsReady,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAppStore must be used within AppStoreProvider");
  return ctx;
}
