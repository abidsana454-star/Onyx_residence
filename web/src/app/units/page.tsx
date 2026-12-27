import type { Metadata } from "next";
import Link from "next/link";
import { project } from "@/config/brand";
import { getUnits, unitSlug } from "@/lib/server/units";
import { formatArea, formatPrice } from "@/lib/format";
import { PublicPage, StatusPill } from "@/components/public/PublicChrome";
import { RememberList } from "@/components/unit/BackToUnits";

export const revalidate = 60;

export const metadata: Metadata = {
  title: `Apartments for Sale — ${project.name}, ${project.city}`,
  description: `All apartments at ${project.name} with live availability, size in sq ft and prices in PKR.`,
  alternates: { canonical: "/units" },
};

export default async function UnitsIndex() {
  const units = await getUnits();
  const available = units.filter((u) => u.status === "available").length;
  const sorted = [...units].sort((a, b) => a.building.localeCompare(b.building) || a.floor - b.floor || a.code.localeCompare(b.code));
  return (
    <PublicPage>
      <RememberList />
      <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-accent-600">{project.city}</p>
      <h1 className="mt-2 font-display text-[32px] font-semibold tracking-tight text-ink-900 sm:text-[42px]">Apartments at {project.name}</h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-500">
        {available} of {units.length} apartments available. Prices in PKR, sizes in sq ft. Open the 3D explorer to see each unit in its building.
      </p>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((u) => (
          <li key={u.id}>
            <Link
              href={`/units/${unitSlug(u.code)}`}
              className="flex h-full flex-col rounded-card border border-line bg-surface p-4 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-[18px] font-semibold text-ink-900">{u.code}</span>
                <StatusPill status={u.status} />
              </div>
              <p className="mt-1 text-[13px] text-ink-500">
                Building {u.building} · Floor {u.floor} · {u.rooms} {u.rooms === 1 ? "room" : "rooms"} · {formatArea(u.area)}
              </p>
              <p className="mt-3 text-[16px] font-semibold text-ink-900">{u.price && project.showPrices ? formatPrice(u.price) : u.status === "sold" ? "Sold" : "Price on request"}</p>
            </Link>
          </li>
        ))}
      </ul>
    </PublicPage>
  );
}
