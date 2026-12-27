import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowUpRight, Box } from "lucide-react";
import { brand, market, project } from "@/config/brand";
import { getUnitBySlug, getUnits, unitSlug, normalizeSlug } from "@/lib/server/units";
import { formatArea, formatPrice, formatRate } from "@/lib/format";
import { PublicPage, StatusPill } from "@/components/public/PublicChrome";
import { buildingName, roomSchedule, similarUnits } from "@/lib/unitDetail";
import { unitTypeCode, unitTypeName } from "@/lib/unitFilters";
import { facadeShot } from "@/lib/server/facade";
import { UnitPlanDetailed } from "@/components/unit/UnitPlanDetailed";
import { PlanViewer } from "@/components/unit/PlanViewer";
import { RoomLegend } from "@/components/unit/RoomLegend";
import { Compass, FloorKeyPlan, SiteKeyPlan } from "@/components/unit/KeyPlans";
import { FacadeView } from "@/components/unit/FacadeView";
import { LayoutFacadeToggle } from "@/components/unit/LayoutFacadeToggle";
import { ShareBar } from "@/components/unit/ShareBar";
import { UnitActions } from "@/components/unit/UnitActions";
import { BackToUnits } from "@/components/unit/BackToUnits";
import { InteriorTourButton } from "@/components/unit/InteriorTour";

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const units = await getUnits();
  return units.map((u) => ({ slug: unitSlug(u.code) }));
}

const roomsText = (n: number, building?: string) => (building === "V" ? `${n} ${n === 1 ? "bedroom" : "bedrooms"}` : `${n} ${n === 1 ? "room" : "rooms"}`);
const kindText = (u: { building: string }) => (u.building === "V" ? "Villa" : "Apartment");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { unit } = await getUnitBySlug(slug);
  if (!unit) return { title: "Unit not found", robots: { index: false } };
  const price = unit.price && project.showPrices ? formatPrice(unit.price) : unit.status === "sold" ? "Sold" : "Price on request";
  const kind = kindText(unit);
  // ≤ 60 chars where possible (Google cuts longer titles); the description ≤ ~155 chars
  const title = `${kind} ${unit.code} · ${roomsText(unit.rooms, unit.building)}, ${formatArea(unit.area)} | ${brand.name}`;
  const where = unit.building === "V" ? buildingName(unit.building) : `floor ${unit.floor}, ${buildingName(unit.building)}`;
  const size = unit.building === "V" ? `${unit.rooms}-bedroom` : `${unit.rooms}-room`;
  const state = unit.status === "sold" ? "Sold" : unit.status === "reserved" ? `${price} · reserved` : `${price} · available`;
  const description = `${size} ${kind.toLowerCase()} ${unit.building === "V" ? "in" : "on"} ${where}, ${project.city}. ${formatArea(unit.area)}${unit.terrace ? ` + ${formatArea(unit.terrace)} ${unit.building === "V" ? "lawn" : "terrace"}` : ""}, ${unit.orientation}-facing. ${state}.`;
  const url = `/units/${slug}`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    // The share image comes from ./opengraph-image.tsx (Next adds og:image, its size and type automatically).
    openGraph: {
      type: "website",
      url,
      siteName: brand.name,
      title,
      description,
      locale: "en_PK",
    },
    twitter: { card: "summary_large_image", title, description },
    robots: { index: true, follow: true },
  };
}

export default async function UnitPage({ params }: Props) {
  const { slug } = await params;
  // typed addresses like /units/A.1.01 → the clean one (/units/a-1-01)
  if (slug !== normalizeSlug(slug)) permanentRedirect(`/units/${normalizeSlug(slug)}`);
  const { unit, all } = await getUnitBySlug(slug);
  if (!unit) notFound();

  const url = `${brand.siteUrl}/units/${slug}`;
  const kind = kindText(unit);
  const villa = unit.building === "V";
  const schedule = roomSchedule(unit);
  const shot = await facadeShot(unit);
  const similar = similarUnits(unit, all, 4);
  const showPrice = project.showPrices && !!unit.price;
  const priceText = showPrice ? formatPrice(unit.price!) : unit.status === "sold" ? "Sold" : "Price on request";
  const type = unitTypeCode(unit);
  const beds = villa ? unit.rooms : Math.max(unit.rooms - 1, 0);
  const baths = villa ? (schedule.villa?.baths ?? schedule.rooms.filter((r) => r.kind === "bath").length) : schedule.rooms.filter((r) => r.kind === "bath").length;
  const unitNo = unit.code.split(".").pop();

  // Info panel spec table (P5 day 97) — price rows only when the project setting allows
  const specs: [string, string][] = [
    ["Unit number", villa ? unit.code : `${unitNo} (${unit.code})`],
    ["Section", buildingName(unit.building)],
    ["Floor", villa ? "Ground + first" : String(unit.floor)],
    ["Type", `${type} · ${unitTypeName(type)}`],
    [villa ? "Bedrooms" : "Rooms", String(unit.rooms)],
    ...(!villa && beds ? ([["Bedrooms", String(beds)]] as [string, string][]) : []),
    ["Bathrooms", String(baths || 1)],
    ["Indoor area", formatArea(unit.area)],
    [villa ? "Lawn / porch" : "Terrace", formatArea(unit.terrace)],
    ["Total area", formatArea(unit.area + unit.terrace)],
    ["Orientation", unit.orientation],
    ["Status", unit.status[0].toUpperCase() + unit.status.slice(1)],
    ...(showPrice ? ([["Price per sq ft", formatRate(unit.price! / unit.area)]] as [string, string][]) : []),
  ];

  // Structured data so Google can show price / availability in results.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": villa ? "SingleFamilyResidence" : "Apartment",
    name: `${kind} ${unit.code} — ${project.name}`,
    url,
    image: `${url}/opengraph-image`,
    numberOfRooms: unit.rooms,
    floorLevel: String(unit.floor),
    floorSize: { "@type": "QuantitativeValue", value: Math.round(unit.area * 10.7639), unitCode: "FTK" },
    address: { "@type": "PostalAddress", addressLocality: project.city, addressCountry: project.country },
    containedInPlace: { "@type": "ApartmentComplex", name: project.name },
    ...(showPrice
      ? {
          offers: {
            "@type": "Offer",
            price: unit.price,
            priceCurrency: "PKR",
            availability: unit.status === "available" ? "https://schema.org/InStock" : "https://schema.org/LimitedAvailability",
            seller: { "@type": "Organization", name: brand.name },
          },
        }
      : {}),
  };
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "All units", item: `${brand.siteUrl}/units` },
      { "@type": "ListItem", position: 2, name: buildingName(unit.building) },
      { "@type": "ListItem", position: 3, name: unit.code, item: url },
    ],
  };

  const panel = "rounded-panel border border-line bg-surface p-4 shadow-soft sm:p-6";
  const h2 = "mb-4 font-serif text-[24px] font-medium text-ink-950";

  return (
    <PublicPage>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([jsonLd, breadcrumbLd]).replace(/</g, "\\u003c") }} />
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-[13px] text-ink-500">
        <BackToUnits className="inline-flex items-center gap-1.5 font-medium hover:text-ink-900" />
        <span className="text-ink-300">/</span>
        <span>{buildingName(unit.building)}</span>
        <span className="text-ink-300">/</span>
        <span className="font-semibold text-ink-900">{unit.code}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-8">
        {/* ---------- left: plan / facade, rooms, key plans ---------- */}
        <div className="flex min-w-0 flex-col gap-6">
          <section className={panel} aria-label="Plan and facade">
            <LayoutFacadeToggle
              unitCode={unit.code}
              layout={
                <PlanViewer label={`Floor plan of ${kind.toLowerCase()} ${unit.code}`} unitCode={unit.code}>
                  <UnitPlanDetailed unit={unit} schedule={schedule} />
                </PlanViewer>
              }
              facade={<FacadeView unit={unit} shot={shot} all={all} />}
            />
            <p className="mt-3 text-center text-[12px] text-ink-400">Indicative layout — final plans available from the sales team.</p>
          </section>

          <section className={panel} aria-labelledby="rooms-h">
            <h2 id="rooms-h" className={h2}>
              Rooms
            </h2>
            <RoomLegend schedule={schedule} />
          </section>

          <section className={panel} aria-labelledby="key-h">
            <h2 id="key-h" className={h2}>
              Where it is
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-[1fr_1fr_120px] sm:items-start">
              {villa ? (
                <div className="flex flex-col justify-center rounded-xl border border-line p-4 text-[13px] text-ink-500" data-floor-key="villa">
                  <span className="font-semibold text-ink-800">Independent villa</span>
                  <span>Ground + first floor, own plot — see the plans above.</span>
                </div>
              ) : (
                <FloorKeyPlan unit={unit} all={all} />
              )}
              <SiteKeyPlan unit={unit} />
              <div className="col-span-2 sm:col-span-1">
                <Compass orientation={unit.orientation} />
              </div>
            </div>
          </section>
        </div>

        {/* ---------- right: info panel (P5 day 97) ---------- */}
        <section className="order-first min-w-0 lg:order-none lg:sticky lg:top-24 lg:self-start" aria-label="Unit information" data-info-panel>
          <div className="overflow-hidden rounded-panel border border-line bg-gradient-to-b from-[#0c2226] to-surface shadow-soft">
            <div className="p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="eyebrow text-accent-300">
                  {buildingName(unit.building)} · {villa ? "Villa" : `Floor ${unit.floor}`}
                </p>
                <StatusPill status={unit.status} />
              </div>
              <h1 className="mt-4 font-serif text-[40px] font-medium leading-[1.05] tracking-tight text-ink-950 sm:text-[52px]">
                {kind} {unit.code}
              </h1>
              <p className="mt-3 text-[15px] text-ink-600">
                {roomsText(unit.rooms, unit.building)} · {formatArea(unit.area)} · faces {unit.orientation}
              </p>

              <div className="mt-6 border-t border-white/10 pt-5" data-price={showPrice ? "shown" : "hidden"}>
                <p className="eyebrow text-ink-500">Price</p>
                <p className="mt-1 font-display text-[30px] font-light tracking-tight text-ink-950 sm:text-[34px]">{priceText}</p>
                {showPrice ? (
                  <p className="mt-1 text-[13px] text-ink-500">
                    ≈ {formatPrice(unit.price!, undefined, { currency: "USD" })} at {market.usdPkrRate} PKR/USD
                  </p>
                ) : unit.status !== "sold" ? (
                  <p className="mt-1 text-[13px] text-ink-500">Ask the sales team for the current price and payment plan.</p>
                ) : null}
              </div>

              <div className="mt-6">
                <UnitActions unitId={unit.id} unitCode={unit.code} kind={kind} sold={unit.status === "sold"} pdfHref={`/units/${slug}/brochure`} />
                {/* interior 360° rooms for this unit type (only shown when the project has them) */}
                <InteriorTourButton slug={project.slug} unit={{ code: unit.code, rooms: unit.rooms, type: unit.type, building: unit.building }} className="mt-2 w-full" />
              </div>
            </div>

            <table className="w-full border-t border-white/10 text-[14px]" data-spec-table>
              <caption className="sr-only">Specifications of {unit.code}</caption>
              <tbody>
                {specs.map(([k, v]) => (
                  <tr key={k} className="border-b border-white/[0.06] last:border-0">
                    <th scope="row" className="w-[45%] px-5 py-2.5 text-left font-normal text-ink-500 sm:px-7">
                      {k}
                    </th>
                    <td className="px-5 py-2.5 text-right font-semibold text-ink-900 sm:px-7">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-4 sm:px-7">
              <ShareBar
                url={url}
                unitCode={unit.code}
                title={`${kind} ${unit.code} — ${brand.name}`}
                text={`${kind} ${unit.code} · ${roomsText(unit.rooms, unit.building)}, ${formatArea(unit.area)} · ${priceText}`}
              />
              <Link href="/masterplan" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent-300 hover:text-accent-200">
                <Box className="h-4 w-4" /> View in 3D
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* ---------- similar units (P5 day 101) ---------- */}
      {similar.length > 0 && (
        <section className="mt-16" aria-labelledby="similar-h" data-similar>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow text-accent-300">You may also like</p>
              <h2 id="similar-h" className="mt-2 font-serif text-[32px] font-medium text-ink-950">
                Similar {villa ? "villas" : "homes"}
              </h2>
            </div>
            <BackToUnits className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-500 hover:text-ink-900" />
          </div>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {similar.map(({ unit: u, reasons }) => (
              <li key={u.id} data-similar-unit={u.code}>
                <Link href={`/units/${unitSlug(u.code)}`} className="group flex h-full flex-col rounded-card border border-line bg-surface p-5 transition-colors hover:border-accent-500/50">
                  <div className="flex items-center justify-between">
                    <span className="font-serif text-[24px] font-medium text-ink-950">{u.code}</span>
                    <ArrowUpRight className="h-4 w-4 text-ink-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink-900" />
                  </div>
                  <p className="mt-1 text-[13px] text-ink-500">
                    {buildingName(u.building)} · {u.building === "V" ? roomsText(u.rooms, "V") : `floor ${u.floor}`} · {formatArea(u.area)}
                  </p>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {reasons.map((r) => (
                      <li key={r} className="rounded-full border border-accent-500/30 bg-accent-500/10 px-2.5 py-0.5 text-[11px] font-medium text-accent-300">
                        {r}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-auto pt-4 text-[16px] font-semibold text-ink-900">{u.price && project.showPrices ? formatPrice(u.price) : "Price on request"}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PublicPage>
  );
}
