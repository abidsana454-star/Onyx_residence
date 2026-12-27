import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Eye, RotateCcw, Rotate3d } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import { HouseScene, type BuildingSpec, type Pick, type Tone } from "@/utils/house3d/HouseScene";
import { roomArea, roomName, type RoomLabels } from "@/utils/house3d/plan3d";
import { UnitPlanMini } from "@/components/plan/UnitPlanMini";
import { StatusDot } from "@/components/ui/StatusBadge";
import { cn } from "@/utils/cn";
import { formatArea } from "@/lib/format";
import { BACKDROPS, SceneBackdrop, useBackdrop, type BackdropKey } from "./SceneBackdrop";
import { useExplorerSync } from "@/store/explorerSync";
import { orientationAz } from "@/components/units/useLocateUnit";

type Props = {
  className?: string;
  style?: React.CSSProperties;
  buildings: BuildingSpec[];
  projectKey: string;
  selectedBuilding: string | null;
  selectedFloor: number | null;
  selectedUnitId: string | null;
  tones: Record<string, Tone>;
  available: Record<string, number>;
  controlsBottom: number;
  onSelectBuilding: (b: string | null) => void;
  onSelectFloor: (b: string, f: number) => void;
  onSelectUnit: (id: string) => void;
  children?: ReactNode;
};

type Hover = { pick: Pick; x: number; y: number } | null;
const VIEWS = [
  { key: "v3.front", az: 0 },
  { key: "v3.right", az: Math.PI / 2 },
  { key: "v3.back", az: Math.PI },
  { key: "v3.left", az: -Math.PI / 2 },
] as const;

/** Interactive 3D model: drag to rotate, hover a storey to preview its plan, click to open it. */
export function House3D(p: Props) {
  const { t } = useI18n();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<HouseScene | null>(null);
  const pinRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [hover, setHover] = useState<Hover>(null);
  const [auto, setAuto] = useState(false);
  const [failed, setFailed] = useState(false);
  const [backdrop, setBackdrop] = useBackdrop();
  const backdropRef = useRef(backdrop);
  backdropRef.current = backdrop;
  const cb = useRef(p);
  cb.current = p;
  const match = useExplorerSync((s) => s.match);
  const matchRef = useRef<Set<string> | null>(null);
  matchRef.current = match?.floors ?? null;

  const labels: RoomLabels = useMemo(
    () => ({ living: t("fp.living"), kitchen: t("fp.kitchen"), bedroom: t("fp.bedroom"), bath: t("fp.bath"), terrace: t("fp.terrace"), core: t("fp.core") }),
    [t]
  );
  const labelsRef = useRef(labels);
  labelsRef.current = labels;

  // project the camera was last framed for (reset for every new scene, see below)
  const lastProject = useRef("");

  // create the scene once
  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    let scene: HouseScene;
    try {
      scene = new HouseScene(canvas, {
        onHover: (pick, x, y) => {
          setHover(pick.type === "none" ? null : { pick, x, y });
          // Day 88: storey / unit hovered in 3D → highlight its cards in the list
          const st = useExplorerSync.getState();
          if (pick.type === "floor") st.setHover({ unitId: null, building: pick.b, floor: pick.f, source: "viewer" });
          else if (pick.type === "room") st.setHover({ unitId: pick.room.unit.id, building: pick.b, floor: pick.f, source: "viewer" });
          else if (st.hover?.source === "viewer") st.setHover(null);
        },
        onClick: (pick) => {
          const c = cb.current;
          if (pick.type === "floor") c.onSelectFloor(pick.b, pick.f);
          else if (pick.type === "roof") c.onSelectBuilding(pick.b);
          else if (pick.type === "room") c.onSelectUnit(pick.room.unit.id);
          else c.onSelectBuilding(null);
        },
        onFrame: (pins) => {
          for (const [id, pt] of Object.entries(pins)) {
            const el = pinRefs.current[id];
            if (el) el.style.transform = `translate(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px)`;
          }
        },
      });
    } catch {
      setFailed(true);
      return;
    }
    sceneRef.current = scene;
    // A fresh scene has never been framed (React dev mode creates the scene twice).
    lastProject.current = "";
    scene.setLabels(labelsRef.current);
    scene.setBackdrop(BACKDROPS[backdropRef.current].ground, BACKDROPS[backdropRef.current].fog);
    const ro = new ResizeObserver(() => scene.resize(wrap.clientWidth, wrap.clientHeight));
    ro.observe(wrap);
    scene.resize(wrap.clientWidth, wrap.clientHeight);
    return () => {
      ro.disconnect();
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // rebuild the model when the project / its structure changes
  useEffect(() => {
    sceneRef.current?.setData(p.buildings, lastProject.current !== p.projectKey);
    // Only count the project as framed once it has buildings — units often arrive a moment later,
    // and the camera must be placed when they do (otherwise it stays stuck between the buildings).
    if (p.buildings.length) lastProject.current = p.projectKey;
    sceneRef.current?.setState({ selectedBuilding: p.selectedBuilding, selectedFloor: p.selectedFloor, selectedUnitId: p.selectedUnitId, tones: p.tones, match: matchRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.buildings, p.projectKey]);

  useEffect(() => {
    sceneRef.current?.setState({ selectedBuilding: p.selectedBuilding, selectedFloor: p.selectedFloor, selectedUnitId: p.selectedUnitId, tones: p.tones, match: match?.floors ?? null });
  }, [p.selectedBuilding, p.selectedFloor, p.selectedUnitId, p.tones, match]);

  useEffect(() => {
    sceneRef.current?.setLabels(labels);
  }, [labels]);

  useEffect(() => {
    sceneRef.current?.setBackdrop(BACKDROPS[backdrop].ground, BACKDROPS[backdrop].fog);
  }, [backdrop]);

  // 👁 locate (day 86): the storey opens through the selection (zoom + plan with the unit highlighted);
  // here the camera turns to the side the unit faces, so its windows are in view.
  const locate = useExplorerSync((s) => s.locate);
  // Day 88: a card hovered in the list → light up its storey
  const listHover = useExplorerSync((s) => (s.hover?.source === "list" ? `${s.hover.building}:${s.hover.floor}` : null));
  useEffect(() => {
    if (!listHover) return sceneRef.current?.setExternalHover(null);
    const [b, f] = listHover.split(":");
    sceneRef.current?.setExternalHover({ b, f: Number(f) });
  }, [listHover]);
  useEffect(() => {
    if (!locate || !sceneRef.current || !p.buildings.some((b) => b.id === locate.building)) return;
    const az = orientationAz(locate.orientation);
    setAuto(false);
    if (az != null) sceneRef.current.setView(az);
    useExplorerSync.setState({ locate: null });
  }, [locate, p.buildings]);

  const view = (az: number) => {
    setAuto(false);
    sceneRef.current?.setView(az);
  };

  /* ---------- hover cards ---------- */
  const w = wrapRef.current?.clientWidth ?? 0;
  const h = wrapRef.current?.clientHeight ?? 0;
  let card: ReactNode = null;
  if (hover) {
    const pos = (cw: number, ch: number): React.CSSProperties => ({
      left: hover.x + 18 + cw > w ? Math.max(8, hover.x - 18 - cw) : hover.x + 18,
      top: hover.y + 18 + ch > h ? Math.max(8, hover.y - 18 - ch) : hover.y + 18,
    });
    const pk = hover.pick;
    if (pk.type === "floor" && pk.b === p.selectedBuilding && pk.f === p.selectedFloor) {
      card = null;
    } else if (pk.type === "floor") {
      const b = p.buildings.find((x) => x.id === pk.b);
      const fl = b?.floors.find((x) => x.n === pk.f);
      const us = [...(fl?.units ?? [])].sort((a, c) => a.code.localeCompare(c.code)).slice(0, 2);
      const av = us.filter((u) => u.status === "available").length;
      card = (
        <div className="pointer-events-none absolute z-30 w-[300px] rounded-2xl border border-line bg-surface/95 p-3 shadow-lift backdrop-blur" style={pos(300, 190)}>
          <p className="text-[13px] font-semibold text-ink-900">
            {t("mp.building", { b: pk.b })} · {t("list.floor", { n: pk.f })}
          </p>
          <p className="mb-2 text-[11px] text-ink-500">{us.length ? t("mp.availableOf", { a: av, n: us.length }) : t("pop.noUnits")}</p>
          {us.length > 0 && (
            <div className="bg-blueprint flex items-center justify-center gap-2 rounded-xl p-2 ring-1 ring-line">
              {us.map((u, i) => (
                <div key={u.id} className={cn("flex w-[110px] flex-col items-center", i === 1 && "order-3")}>
                  <UnitPlanMini unit={u} className="h-[84px] w-auto" />
                  <span className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-ink-600">
                    <StatusDot status={u.status} className="h-1.5 w-1.5" />
                    {u.code}
                  </span>
                </div>
              ))}
              <div className="order-2 h-[84px] w-3 rounded bg-ink-100" />
            </div>
          )}
          <p className="mt-2 text-[10.5px] text-ink-400">{t("v3.clickOpen")}</p>
        </div>
      );
    } else if (pk.type === "room") {
      card = (
        <div className="pointer-events-none absolute z-30 rounded-xl border border-line bg-surface/95 px-3 py-2 shadow-lift backdrop-blur" style={pos(180, 60)}>
          <p className="whitespace-nowrap text-[13px] font-semibold text-ink-900">{roomName(pk.room.room, pk.room.unit, labels)}</p>
          <p className="flex items-center gap-1.5 whitespace-nowrap text-[12px] text-ink-500">
            <StatusDot status={pk.room.unit.status} />
            {pk.room.unit.code} · {formatArea(roomArea(pk.room))}
          </p>
        </div>
      );
    } else if (pk.type === "roof") {
      card = (
        <div className="pointer-events-none absolute z-30 rounded-xl border border-line bg-surface/95 px-3 py-2 shadow-lift backdrop-blur" style={pos(170, 50)}>
          <p className="whitespace-nowrap text-[13px] font-semibold text-ink-900">{t("mp.building", { b: pk.b })}</p>
          <p className="whitespace-nowrap text-[12px] text-ink-500">{t("v3.clickBuilding")}</p>
        </div>
      );
    }
  }

  if (failed) {
    return (
      <div className={cn("flex items-center justify-center p-6 text-center text-[13px] text-ink-500", p.className)} style={p.style}>
        {t("v3.noWebgl")}
      </div>
    );
  }

  return (
    <div ref={wrapRef} className={cn("overflow-hidden", p.className)} style={p.style}>
      <SceneBackdrop preset={backdrop} />
      <canvas ref={canvasRef} className="relative block h-full w-full touch-none outline-none" />

      {/* building pins (follow the model while it rotates) */}
      {p.buildings.map((b) => {
        const sel = p.selectedBuilding === b.id;
        const n = p.available[b.id] ?? 0;
        return (
          <div key={b.id} ref={(el) => void (pinRefs.current[b.id] = el)} className="pointer-events-none absolute left-0 top-0 z-10 will-change-transform">
            <span className={cn("absolute left-0 top-0 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white", sel ? "bg-accent-600" : "bg-ink-700")} />
            <span className={cn("absolute left-0 -translate-x-1/2 border-l border-dashed", sel ? "border-accent-600" : "border-ink-500")} style={{ top: -26, height: 26 }} />
            <button
              type="button"
              aria-label={t("mp.building", { b: b.id })}
              aria-pressed={sel}
              onClick={() => p.onSelectBuilding(sel ? null : b.id)}
              className={cn(
                "pointer-events-auto absolute left-0 flex h-[30px] w-[30px] -translate-x-1/2 -translate-y-full items-center justify-center rounded-full border-2 border-white text-[13px] font-bold text-white shadow-lift transition-colors before:absolute before:-inset-2 before:content-[''] hover:scale-110",
                sel ? "bg-accent-500" : "bg-accent-600"
              )}
              style={{ top: -26 }}
            >
              {b.id}
              {n > 0 && (
                <span className="absolute -right-2.5 -top-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-[1.5px] border-white bg-available px-1 text-[9px] font-bold leading-none text-white">
                  {n}
                </span>
              )}
            </button>
          </div>
        );
      })}

      {card}

      {/* rotate controls */}
      <div className="absolute inset-x-0 z-20 flex justify-center px-2" style={{ bottom: p.controlsBottom }}>
        <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-line bg-surface/90 p-1 shadow-soft backdrop-blur">
          <Eye className="ml-2 mr-0.5 hidden h-4 w-4 shrink-0 text-accent-600 sm:block" />
          {VIEWS.map((v) => (
            <button key={v.key} onClick={() => view(v.az)} className="shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold text-ink-600 transition-colors hover:bg-accent-600 hover:text-white">
              {t(v.key)}
            </button>
          ))}
          <span className="mx-0.5 h-4 w-px shrink-0 bg-line" />
          <button
            onClick={() => {
              const v = !auto;
              setAuto(v);
              sceneRef.current?.setAutoRotate(v);
            }}
            aria-pressed={auto}
            aria-label={t("v3.auto")}
            title={t("v3.auto")}
            className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors", auto ? "bg-accent-600 text-white" : "text-ink-600 hover:bg-ink-50")}
          >
            <Rotate3d className="h-4 w-4" />
          </button>
          <button
            onClick={() => {
              setAuto(false);
              sceneRef.current?.goHome();
            }}
            aria-label={t("v3.reset")}
            title={t("v3.reset")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-600 transition-colors hover:bg-ink-50"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <span className="mx-0.5 h-4 w-px shrink-0 bg-line" />
          {(Object.keys(BACKDROPS) as BackdropKey[]).map((k) => {
            const { icon: Icon, label } = BACKDROPS[k];
            return (
              <button
                key={k}
                onClick={() => setBackdrop(k)}
                aria-pressed={backdrop === k}
                aria-label={`${label} background`}
                title={`${label} background`}
                className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors", backdrop === k ? "bg-accent-600 text-white" : "text-ink-600 hover:bg-ink-50")}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>
      </div>
      {p.children}
    </div>
  );
}
