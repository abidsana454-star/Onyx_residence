/**
 * Reads the node / mesh names out of a GLB without loading the geometry:
 * a GLB starts with a 12-byte header and a JSON chunk — only that chunk is needed.
 * Names that look like unit codes (A-1-01, A.1.01, A_01_01, B-G-02) are what the 3D viewer links to units.
 */
export function glbJsonLength(head: Buffer): number | null {
  if (head.length < 20 || head.toString("ascii", 0, 4) !== "glTF") return null;
  if (head.readUInt32LE(16) !== 0x4e4f534a) return null; // "JSON"
  return head.readUInt32LE(12);
}

export function glbNames(head: Buffer): { names: string[]; meshes: number; nodes: number } | null {
  const len = glbJsonLength(head);
  if (len === null || head.length < 20 + len) return null;
  try {
    const json = JSON.parse(head.toString("utf8", 20, 20 + len)) as { nodes?: { name?: string }[]; meshes?: { name?: string }[] };
    const names = new Set<string>();
    for (const n of json.nodes ?? []) if (n.name) names.add(n.name);
    for (const m of json.meshes ?? []) if (m.name) names.add(m.name);
    return { names: [...names], meshes: json.meshes?.length ?? 0, nodes: json.nodes?.length ?? 0 };
  } catch {
    return null;
  }
}

/** "a.1.01" / "A_01_01" / "A-1-01_glass" → "A-1-01"; ground floor "G" → 0. null if the name isn't a unit. */
export function unitCodeFromName(raw: string): string | null {
  const m = raw.toUpperCase().match(/(?:^|[^A-Z0-9])([A-Z]{1,3})[.\-_ ]?(G|\d{1,2})[.\-_ ](\d{1,3})(?![0-9])/);
  if (!m) return null;
  const floor = m[2] === "G" ? 0 : Number(m[2]);
  return `${m[1]}-${floor}-${m[3].padStart(2, "0")}`;
}
