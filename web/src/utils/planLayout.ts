export const UW = 320; // unit width
export const UH = 290; // unit height

export type RoomKey = "living" | "kitchen" | "bedroom" | "bath";
export type Room = { key: RoomKey; n?: number; x: number; y: number; w: number; h: number };

/** Procedural room layout in local coords; core side is at local x = w. */
export function layoutRooms(rooms: number, w = UW, h = UH): Room[] {
  const beds = Math.max(rooms - 1, 0);
  const topH = Math.round(h * 0.45);
  const bathW = Math.round(w * 0.25);
  if (beds === 0) {
    return [
      { key: "living", x: 0, y: 0, w: w - bathW, h },
      { key: "bath", x: w - bathW, y: 0, w: bathW, h: Math.round(h * 0.42) },
      { key: "kitchen", x: w - bathW, y: Math.round(h * 0.42), w: bathW, h: h - Math.round(h * 0.42) },
    ];
  }
  const out: Room[] = [];
  const topBeds = Math.min(beds, 3);
  const bw = (w - bathW) / topBeds;
  for (let i = 0; i < topBeds; i++) out.push({ key: "bedroom", n: i + 1, x: i * bw, y: 0, w: bw, h: topH });
  out.push({ key: "bath", x: w - bathW, y: 0, w: bathW, h: topH });
  if (beds >= 4) {
    const b4 = Math.round(w * 0.34);
    out.push({ key: "bedroom", n: 4, x: 0, y: topH, w: b4, h: h - topH });
    out.push({ key: "living", x: b4, y: topH, w: w - b4, h: h - topH });
  } else {
    out.push({ key: "living", x: 0, y: topH, w, h: h - topH });
  }
  return out;
}

