import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Circle, Document, G, Image, Line, Page, Path, Rect, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { Unit } from "@/data/units";
import { brand, project } from "@/config/brand";
import { formatArea, formatPrice, formatRate } from "@/lib/format";
import { buildingName, floorSlot, ORIENT_DEG, ORIENT_NAME, roomSchedule, TERRACE_H, unitDims } from "@/lib/unitDetail";
import { unitTypeCode, unitTypeName } from "@/lib/unitFilters";
import { UW, UH } from "@/utils/planLayout";
import { planLayout } from "@/components/plan/VillaPlanSvg";

/**
 * A4 unit brochure (P5 day 100) — drawn in code with react-pdf (vector, prints sharp, ~30 KB):
 * brand header, title + status + price (only if the project setting allows), the plan with numbered rooms,
 * room legend, spec table, floor key plan, compass, contact block and page link.
 * Built-in PDF fonts (Helvetica / Times) → no font downloads on the server.
 */

const TEAL = "#223f45";
const TEAL_LIGHT = "#4a959f";
const INK = "#0c1a1c";
const MUTED = "#5f6b6c";
const LINE = "#d9dedd";
const SAND = "#f4f1ea";

const FILL: Record<string, string> = {
  living: "#e6efee",
  kitchen: "#efece4",
  dining: "#efece4",
  bedroom: "#e3eaf1",
  bath: "#dceef0",
  outdoor: "#e3efe2",
  porch: "#ececec",
  service: "#eceeee",
  stair: "#e9ecec",
};

const s = StyleSheet.create({
  page: { paddingBottom: 54, fontFamily: "Helvetica", fontSize: 9, color: INK, backgroundColor: "#ffffff" },
  header: { backgroundColor: TEAL, paddingHorizontal: 36, paddingVertical: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brandRow: { flexDirection: "row", alignItems: "center" },
  brandName: { color: "#ffffff", fontFamily: "Helvetica-Bold", fontSize: 13, letterSpacing: 4 },
  brandSub: { color: "#9dd0d6", fontSize: 7, letterSpacing: 5, marginTop: 2 },
  headRight: { color: "#d4e6e8", fontSize: 8, textAlign: "right" },
  body: { paddingHorizontal: 36, paddingTop: 22 },
  eyebrow: { fontSize: 7.5, letterSpacing: 2.5, color: TEAL_LIGHT, fontFamily: "Helvetica-Bold" },
  title: { fontFamily: "Times-Roman", fontSize: 30, marginTop: 4, color: INK },
  sub: { fontSize: 10, color: MUTED, marginTop: 3 },
  priceBox: { alignItems: "flex-end" },
  price: { fontFamily: "Helvetica-Bold", fontSize: 18, color: INK, marginTop: 3 },
  pill: { fontSize: 7.5, fontFamily: "Helvetica-Bold", letterSpacing: 1.5, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8 },
  h2: { fontFamily: "Times-Roman", fontSize: 15, marginBottom: 6, color: INK },
  row: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 0.6, borderBottomColor: LINE, paddingVertical: 3.2 },
  k: { color: MUTED },
  v: { fontFamily: "Helvetica-Bold" },
  card: { borderWidth: 0.8, borderColor: LINE, borderRadius: 6, padding: 10 },
  footer: { position: "absolute", left: 36, right: 36, bottom: 22, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: MUTED, borderTopWidth: 0.6, borderTopColor: LINE, paddingTop: 6 },
});

const STATUS: Record<string, { bg: string; fg: string; t: string }> = {
  available: { bg: "#dff3e8", fg: "#11673d", t: "AVAILABLE" },
  reserved: { bg: "#f8edd3", fg: "#7a5408", t: "RESERVED" },
  sold: { bg: "#f6dede", fg: "#8a1d1d", t: "SOLD" },
};

function ApartmentPlan({ unit }: { unit: Unit }) {
  const sch = roomSchedule(unit);
  const pad = 30;
  const hasTerrace = sch.rooms.some((r) => r.kind === "outdoor");
  const H = UH + (hasTerrace ? TERRACE_H : 0);
  const { w, d } = unitDims(unit);
  return (
    <Svg viewBox={`${-pad} ${-pad} ${UW + pad * 2} ${H + pad * 2}`} style={{ width: "100%", height: 250 }}>
      {sch.rooms.map((r) => {
        const b = r.rect!;
        return (
          <G key={r.no}>
            <Rect x={b.x} y={b.y} width={b.w} height={b.h} fill={FILL[r.kind]} stroke={r.kind === "outdoor" ? TEAL_LIGHT : "#9aa5a6"} strokeWidth={r.kind === "outdoor" ? 1.6 : 2} strokeDasharray={r.kind === "outdoor" ? "8 5" : undefined} />
            <Circle cx={b.x + b.w / 2} cy={b.y + b.h / 2} r={12} fill={TEAL} />
            <Text x={b.x + b.w / 2 - (r.no >= 10 ? 7 : 3.6)} y={b.y + b.h / 2 + 4.5} style={{ fontSize: 12, fontFamily: "Helvetica-Bold" }} fill="#ffffff">
              {String(r.no)}
            </Text>
          </G>
        );
      })}
      <Rect x={0} y={0} width={UW} height={UH} fill="none" stroke={INK} strokeWidth={6} />
      <Line x1={UW} y1={UH - 70} x2={UW} y2={UH - 34} stroke="#ffffff" strokeWidth={8} />
      <Path d={`M${UW} ${UH - 34} A36 36 0 0 0 ${UW + 36} ${UH - 70}`} fill="none" stroke="#9aa5a6" strokeWidth={1.4} />
      <Line x1={0} y1={-16} x2={UW} y2={-16} stroke="#9aa5a6" strokeWidth={1} />
      <Text x={UW / 2 - 22} y={-21} style={{ fontSize: 11 }} fill={MUTED}>
        {`${w.toFixed(1)} m`}
      </Text>
      <Line x1={-16} y1={0} x2={-16} y2={UH} stroke="#9aa5a6" strokeWidth={1} />
      <Text x={-27} y={UH / 2 + 30} style={{ fontSize: 11 }} fill={MUTED} transform={`rotate(-90 -27 ${UH / 2 + 30})`}>
        {`${d.toFixed(1)} m`}
      </Text>
    </Svg>
  );
}

function VillaPlans({ unit }: { unit: Unit }) {
  const sch = roomSchedule(unit);
  const plan = sch.villa!;
  const groundN = plan.ground.length;
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      {(["ground", "first"] as const).map((level) => {
        const { out, fp } = planLayout(plan, level);
        const list = level === "ground" ? plan.ground : plan.first;
        const W = plan.plot.w, D = plan.plot.d;
        return (
          <View key={level} style={{ flex: 1, alignItems: "center" }}>
            <Svg viewBox={`-2 -2 ${W + 4} ${D + 4}`} style={{ width: "100%", height: Math.max(150, 196 - Math.max(0, plan.ground.length + plan.first.length - 18) * 9) }}>
              <Rect x={0} y={0} width={W} height={D} fill="#f3f5f1" stroke="#b9c2bf" strokeWidth={W / 260} strokeDasharray={`${W / 60} ${W / 90}`} />
              {out.map(({ room, r }) => {
                const no = list.indexOf(room) + (level === "ground" ? 1 : groundN + 1);
                const k = room.kind === "bed" ? "bedroom" : room.kind;
                const rad = Math.min(W / 26, r.w / 3, r.h / 3);
                return (
                  <G key={`${room.name}-${no}`}>
                    <Rect x={r.x} y={r.y} width={r.w} height={r.h} fill={FILL[k] ?? "#eeeeee"} stroke="#8e9a9b" strokeWidth={W / 240} />
                    <Circle cx={r.x + r.w / 2} cy={r.y + r.h / 2} r={rad} fill={TEAL} />
                    <Text x={r.x + r.w / 2 - rad * (no >= 10 ? 0.62 : 0.32)} y={r.y + r.h / 2 + rad * 0.4} style={{ fontSize: rad * 1.1, fontFamily: "Helvetica-Bold" }} fill="#ffffff">
                      {String(no)}
                    </Text>
                  </G>
                );
              })}
              <Rect x={fp.x} y={fp.y} width={fp.w} height={fp.h} fill="none" stroke={INK} strokeWidth={W / 110} />
            </Svg>
            <Text style={{ fontSize: 7.5, letterSpacing: 2, color: MUTED, marginTop: 3 }}>{level === "ground" ? "GROUND FLOOR" : "FIRST FLOOR"}</Text>
          </View>
        );
      })}
    </View>
  );
}

function FloorKey({ unit, all }: { unit: Unit; all: Unit[] }) {
  const { index, count, codes } = floorSlot(unit, all);
  const W = 200, H = 96, core = 26, left = Math.ceil(count / 2), right = count - left, half = (W - core) / 2;
  return (
    <Svg viewBox={`-4 -4 ${W + 8} ${H + 8}`} style={{ width: "100%", height: 64 }}>
      <Rect x={0} y={0} width={W} height={H} fill="#f6f7f6" stroke="#9aa5a6" strokeWidth={1.4} />
      <Rect x={half} y={0} width={core} height={H} fill="#e3e6e5" />
      {codes.map((code, i) => {
        const onLeft = i < left, n = onLeft ? left : right, k = onLeft ? i : i - left;
        const x = onLeft ? 0 : half + core, y = (H / n) * k, h = H / n;
        const on = i === index;
        return <Rect key={code} x={x + 2} y={y + 2} width={half - 4} height={h - 4} fill={on ? TEAL_LIGHT : "#ffffff"} stroke={on ? TEAL : "#c3cbca"} strokeWidth={on ? 2 : 1} />;
      })}
    </Svg>
  );
}

function CompassMark({ orientation }: { orientation: string }) {
  const deg = ORIENT_DEG[orientation] ?? 180;
  const rad = (deg * Math.PI) / 180;
  const tx = Math.sin(rad) * 19, ty = -Math.cos(rad) * 19;
  return (
    <Svg viewBox="-40 -40 80 80" style={{ width: 60, height: 60 }}>
      <Circle cx={0} cy={0} r={36} fill="#f6f7f6" stroke="#9aa5a6" strokeWidth={1.2} />
      <Text x={-3.2} y={-27.5} style={{ fontSize: 8, fontFamily: "Helvetica-Bold" }} fill={TEAL}>
        N
      </Text>
      <Line x1={0} y1={0} x2={tx} y2={ty} stroke={TEAL_LIGHT} strokeWidth={4} />
      <Circle cx={tx} cy={ty} r={4} fill={TEAL_LIGHT} />
      <Circle cx={0} cy={0} r={3} fill={INK} />
    </Svg>
  );
}

function Brochure({ unit, all, logo, pageUrl }: { unit: Unit; all: Unit[]; logo: Buffer | null; pageUrl: string }) {
  const villa = unit.building === "V";
  const kind = villa ? "Villa" : "Apartment";
  const sch = roomSchedule(unit);
  const showPrice = project.showPrices && !!unit.price;
  const st = STATUS[unit.status];
  const type = unitTypeCode(unit);
  const specs: [string, string][] = [
    ["Unit", unit.code],
    ["Section", buildingName(unit.building)],
    ["Floor", villa ? "Ground + first" : String(unit.floor)],
    ["Type", `${type} · ${unitTypeName(type)}`],
    [villa ? "Bedrooms" : "Rooms", String(unit.rooms)],
    ["Indoor area", formatArea(unit.area)],
    [villa ? "Lawn / porch" : "Terrace", formatArea(unit.terrace)],
    ["Total area", formatArea(unit.area + unit.terrace)],
    ["Orientation", ORIENT_NAME[unit.orientation] ?? unit.orientation],
    ["Status", unit.status[0].toUpperCase() + unit.status.slice(1)],
    ...(showPrice ? ([["Price per sq ft", formatRate(unit.price! / unit.area)]] as [string, string][]) : []),
  ];
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <Document title={`${kind} ${unit.code} — ${project.name}`} author={brand.name} subject="Unit brochure" creator={brand.name} producer={brand.name}>
      <Page size="A4" style={s.page}>
        <View style={s.header} fixed>
          <View style={s.brandRow}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {logo && <Image src={logo} style={{ width: 34, height: 34, marginRight: 10 }} />}
            <View>
              <Text style={s.brandName}>ONYX</Text>
              <Text style={s.brandSub}>RENDERS</Text>
            </View>
          </View>
          <View>
            <Text style={[s.headRight, { fontFamily: "Helvetica-Bold", color: "#ffffff", fontSize: 10 }]}>{project.name}</Text>
            <Text style={s.headRight}>{project.city} · unit brochure</Text>
          </View>
        </View>

        <View style={s.body}>
          {/* title row */}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
            <View>
              <Text style={s.eyebrow}>{`${buildingName(unit.building).toUpperCase()} · ${villa ? "VILLA" : `FLOOR ${unit.floor}`}`}</Text>
              <Text style={s.title}>{`${kind} ${unit.code}`}</Text>
              <Text style={s.sub}>{`${unit.rooms} ${villa ? "bedrooms" : unit.rooms === 1 ? "room" : "rooms"} · ${formatArea(unit.area)} · faces ${ORIENT_NAME[unit.orientation] ?? unit.orientation}`}</Text>
            </View>
            <View style={s.priceBox}>
              <Text style={[s.pill, { backgroundColor: st.bg, color: st.fg }]}>{st.t}</Text>
              <Text style={s.price}>{showPrice ? formatPrice(unit.price!) : unit.status === "sold" ? "Sold" : "Price on request"}</Text>
            </View>
          </View>

          {/* plan */}
          <View style={[s.card, { marginTop: 14, backgroundColor: "#fbfcfb" }]}>
            {villa ? <VillaPlans unit={unit} /> : <ApartmentPlan unit={unit} />}
          </View>

          {/* rooms + specs */}
          <View style={{ flexDirection: "row", gap: 18, marginTop: 14 }}>
            <View style={{ flex: villa ? 1.7 : 1 }}>
              <Text style={s.h2}>Rooms</Text>
              {villa ? (
                <View style={{ flexDirection: "row", gap: 12 }}>
                  {(["ground", "first"] as const).map((level) => (
                    <View key={level} style={{ flex: 1 }}>
                      <Text style={{ fontSize: 6.5, letterSpacing: 1.6, color: MUTED, marginBottom: 2 }}>{level === "ground" ? "GROUND FLOOR" : "FIRST FLOOR"}</Text>
                      {sch.rooms
                        .filter((r) => r.level === level)
                        .map((r) => (
                          <View key={r.no} style={[s.row, { paddingVertical: sch.rooms.length > 20 ? 1.4 : 2.1 }]}>
                            <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 1 }}>
                              <Text style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: TEAL, color: "#fff", fontSize: 6, fontFamily: "Helvetica-Bold", textAlign: "center", paddingTop: 3, marginRight: 4 }}>{String(r.no)}</Text>
                              <Text style={{ fontSize: 8 }}>{r.name}</Text>
                            </View>
                            <Text style={[s.v, { fontSize: 8 }]}>{formatArea(r.m2)}</Text>
                          </View>
                        ))}
                    </View>
                  ))}
                </View>
              ) : null}
              {!villa && sch.rooms.map((r) => (
                <View key={r.no} style={s.row}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <Text style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: TEAL, color: "#fff", fontSize: 7, fontFamily: "Helvetica-Bold", textAlign: "center", paddingTop: 3.4, marginRight: 6 }}>{String(r.no)}</Text>
                    <Text>{r.name}</Text>
                  </View>
                  <Text style={s.v}>{formatArea(r.m2)}</Text>
                </View>
              ))}
              <View style={[s.row, { borderBottomWidth: 0 }]}>
                <Text style={s.k}>{villa ? "Rooms total (excl. walls)" : "Indoor total"}</Text>
                <Text style={s.v}>{formatArea(sch.indoor)}</Text>
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.h2}>Specifications</Text>
              {specs.map(([k, v]) => (
                <View key={k} style={s.row}>
                  <Text style={s.k}>{k}</Text>
                  <Text style={s.v}>{v}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* key plan + compass + contact */}
          <View style={{ flexDirection: "row", gap: 14, marginTop: 14 }} wrap={false}>
            {!villa && (
              <View style={[s.card, { flex: 1.2 }]}>
                <Text style={s.eyebrow}>FLOOR KEY PLAN</Text>
                <View style={{ marginTop: 6 }}>
                  <FloorKey unit={unit} all={all} />
                </View>
                <Text style={{ fontSize: 7.5, color: MUTED, marginTop: 4 }}>{`Floor ${unit.floor} · ${unit.code} highlighted`}</Text>
              </View>
            )}
            <View style={[s.card, { width: 92, alignItems: "center" }]}>
              <Text style={s.eyebrow}>FACES</Text>
              <CompassMark orientation={unit.orientation} />
              <Text style={{ fontSize: 8, fontFamily: "Helvetica-Bold" }}>{ORIENT_NAME[unit.orientation] ?? unit.orientation}</Text>
            </View>
            <View style={[s.card, { flex: 1.4, backgroundColor: SAND, borderColor: SAND }]}>
              <Text style={s.eyebrow}>SALES</Text>
              <Text style={{ fontFamily: "Times-Roman", fontSize: 14, marginTop: 4 }}>Book a visit or a call</Text>
              <Text style={{ marginTop: 6 }}>{brand.supportEmail}</Text>
              {brand.whatsapp ? <Text style={{ marginTop: 2 }}>{`WhatsApp +${brand.whatsapp}`}</Text> : null}
              <Text style={{ marginTop: 6, color: TEAL, fontSize: 7.5 }}>{pageUrl}</Text>
            </View>
          </View>
        </View>

        <View style={s.footer} fixed>
          <Text>{`${brand.name} · ${project.name} · ${today}`}</Text>
          <Text>Indicative layout and areas — final plans and prices from the sales team.</Text>
        </View>
      </Page>
    </Document>
  );
}

let logoCache: Promise<Buffer | null> | null = null;

export async function unitBrochurePdf(unit: Unit, all: Unit[], pageUrl: string): Promise<Buffer> {
  logoCache ??= readFile(path.join(process.cwd(), "public/brand/onyx-mark.png")).catch(() => null);
  const logo = await logoCache;
  return renderToBuffer(<Brochure unit={unit} all={all} logo={logo} pageUrl={pageUrl} />);
}
