import { getUnitBySlug, normalizeSlug } from "@/lib/server/units";
import { unitBrochurePdf } from "@/lib/server/brochure";
import { brand } from "@/config/brand";

/** GET /units/<slug>/brochure → A4 PDF brochure of the unit (P5 day 100). */
export const runtime = "nodejs";
export const revalidate = 60;

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { unit, all } = await getUnitBySlug(normalizeSlug(slug));
  if (!unit) return new Response("Unit not found", { status: 404 });
  // the address the page was really opened on (localhost, Vercel, a domain) — same rule as the share buttons
  const origin = (() => {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    const proto = req.headers.get("x-forwarded-proto") ?? "http";
    return host ? `${proto}://${host}` : brand.siteUrl;
  })();
  const pdf = await unitBrochurePdf(unit, all, `${origin}/units/${normalizeSlug(slug)}`);
  const name = `${brand.name.replace(/\s+/g, "-")}-${unit.code.replace(/\./g, "-")}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "public, max-age=60, s-maxage=60",
    },
  });
}
