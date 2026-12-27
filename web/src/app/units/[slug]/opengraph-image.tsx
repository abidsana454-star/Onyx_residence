import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { brand, project } from "@/config/brand";
import { getUnitBySlug, getUnits, unitSlug } from "@/lib/server/units";
import { formatArea, formatPrice } from "@/lib/format";
import { buildingName, roomSchedule, TERRACE_H } from "@/lib/unitDetail";
import { UW, UH } from "@/utils/planLayout";
import { planLayout } from "@/components/plan/VillaPlanSvg";

/**
 * Open Graph image per unit (P5 day 91) — the card WhatsApp, Facebook, LinkedIn, Slack and X show when the
 * unit link is pasted: brand, unit code, rooms · area · floor, price, status and the unit's own plan.
 * 1200 × 630 PNG, generated at build time for every unit (and on demand for new ones), cached by Next.
 */
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = `${brand.name} — apartment details`;
export const revalidate = 60;

export async function generateStaticParams() {
  const units = await getUnits();
  return units.map((u) => ({ slug: unitSlug(u.code) }));
}

const STATUS = {
  available: { label: "Available", bg: "#0f3d2e", fg: "#5ee0a8" },
  reserved: { label: "Reserved", bg: "#3d300f", fg: "#f5c76a" },
  sold: { label: "Sold", bg: "#3d1a1d", fg: "#f59a9a" },
} as const;

let logo: Promise<string> | null = null;
const logoData = () =>
  (logo ??= readFile(path.join(process.cwd(), "public/brand/onyx-mark.png")).then((b) => `data:image/png;base64,${b.toString("base64")}`));

/** The unit's plan as a small SVG (data URI) — satori draws it as an image. */
function planSvg(unit: Parameters<typeof roomSchedule>[0]) {
  const s = roomSchedule(unit);
  const rects: string[] = [];
  let vb: string;
  if (s.villa) {
    const { out, fp } = planLayout(s.villa, "ground");
    const { w, d } = s.villa.plot;
    vb = `-2 -2 ${w + 4} ${d + 4}`;
    rects.push(`<rect x="0" y="0" width="${w}" height="${d}" fill="#0f2023" stroke="#435558" stroke-width="${w / 200}" stroke-dasharray="${w / 60} ${w / 90}"/>`);
    for (const { room, r } of out) {
      const fill = room.kind === "outdoor" ? "#163a24" : room.kind === "bed" ? "#17283a" : room.kind === "bath" ? "#123d45" : "#1d3236";
      rects.push(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${fill}" stroke="#788c8f" stroke-width="${w / 220}"/>`);
    }
    rects.push(`<rect x="${fp.x}" y="${fp.y}" width="${fp.w}" height="${fp.h}" fill="none" stroke="#d4dfe0" stroke-width="${w / 90}"/>`);
  } else {
    vb = `-8 -8 ${UW + 16} ${UH + TERRACE_H + 16}`;
    for (const r of s.rooms) {
      const b = r.rect!;
      const fill = r.kind === "outdoor" ? "#163a24" : r.kind === "bedroom" ? "#17283a" : r.kind === "bath" ? "#123d45" : "#1d3236";
      rects.push(
        `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${fill}" stroke="${r.kind === "outdoor" ? "#4a959f" : "#5a6e71"}" stroke-width="3" ${r.kind === "outdoor" ? 'stroke-dasharray="10 7"' : ""}/>`,
        `<circle cx="${b.x + b.w / 2}" cy="${b.y + b.h / 2}" r="13" fill="#4a959f"/>`
      );
    }
    rects.push(`<rect x="0" y="0" width="${UW}" height="${UH}" fill="none" stroke="#d4dfe0" stroke-width="8"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${rects.join("")}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { unit } = await getUnitBySlug(slug);
  const mark = await logoData();

  if (!unit) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#061214", color: "#fff", fontSize: 56 }}>
          {brand.name}
        </div>
      ),
      size
    );
  }

  const st = STATUS[unit.status];
  const villa = unit.building === "V";
  const price = unit.price && project.showPrices ? formatPrice(unit.price) : unit.status === "sold" ? "Sold" : "Price on request";
  const facts = villa
    ? [`${unit.rooms} bedrooms`, formatArea(unit.area), buildingName(unit.building)]
    : [`${unit.rooms} ${unit.rooms === 1 ? "room" : "rooms"}`, formatArea(unit.area), `Floor ${unit.floor}`, buildingName(unit.building)];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "linear-gradient(135deg, #061214 0%, #0c2226 55%, #16353a 100%)",
          color: "#eef4f4",
          fontFamily: "sans-serif",
          padding: 56,
        }}
      >
        {/* left: text */}
        <div style={{ display: "flex", flexDirection: "column", flex: 1, paddingRight: 40 }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <img src={mark} width={64} height={64} alt="" />
            <div style={{ display: "flex", flexDirection: "column", marginLeft: 16 }}>
              <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: 8 }}>ONYX</span>
              <span style={{ fontSize: 14, letterSpacing: 10, color: "#9dd0d6" }}>RENDERS</span>
            </div>
          </div>

          <div style={{ display: "flex", marginTop: 54 }}>
            <span style={{ display: "flex", background: st.bg, color: st.fg, fontSize: 22, fontWeight: 700, padding: "8px 18px", borderRadius: 999 }}>{st.label}</span>
          </div>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 700, marginTop: 18, lineHeight: 1 }}>{villa ? `Villa ${unit.code}` : `Apartment ${unit.code}`}</div>
          <div style={{ display: "flex", fontSize: 28, color: "#b3c3c5", marginTop: 18 }}>{facts.join("  ·  ")}</div>

          <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
            <span style={{ fontSize: 20, color: "#93a6a9", letterSpacing: 4 }}>PRICE</span>
            <span style={{ fontSize: 54, fontWeight: 700, color: "#ffffff" }}>{price}</span>
            <span style={{ fontSize: 20, color: "#788c8f", marginTop: 6 }}>
              {project.name} · {project.city}
            </span>
          </div>
        </div>

        {/* right: the unit's plan */}
        <div style={{ display: "flex", width: 430, alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.04)", borderRadius: 28, border: "2px solid rgba(157,208,214,0.18)", padding: 28 }}>
          <img src={planSvg(unit)} width={374} height={villa ? 500 : 420} style={{ objectFit: "contain" }} alt="" />
        </div>
      </div>
    ),
    size
  );
}
