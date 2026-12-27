import type { RoomSchedule } from "@/lib/unitDetail";
import { formatArea } from "@/lib/format";
import { cn } from "@/utils/cn";

/**
 * Room legend (P5 day 93): the same numbers as the badges on the plan, each room's area, and totals.
 * Areas come from the same schedule that draws the plan, so legend and plan can never disagree.
 */
export function RoomLegend({ schedule }: { schedule: RoomSchedule }) {
  const outdoorKinds = new Set(["outdoor", "porch"]);
  const groups = schedule.villa
    ? (["ground", "first"] as const).map((level) => ({ title: level === "ground" ? "Ground floor" : "First floor", rooms: schedule.rooms.filter((r) => r.level === level) }))
    : [{ title: "", rooms: schedule.rooms }];
  return (
    <div data-room-legend>
      {groups.map((g) => (
        <div key={g.title || "unit"} className="mb-3 last:mb-0">
          {g.title && <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">{g.title}</p>}
          <ol className="grid gap-x-6 sm:grid-cols-2">
            {g.rooms.map((r) => (
              <li key={r.no} data-legend-room={r.no} data-m2={r.m2} className="flex items-center gap-2.5 border-b border-line/70 py-2 text-[14px]">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-500 text-[11px] font-bold text-white">{r.no}</span>
                <span className={cn("min-w-0 flex-1 truncate", outdoorKinds.has(r.kind) ? "text-ink-500" : "text-ink-800")}>{r.name}</span>
                <span className="shrink-0 font-semibold tabular-nums text-ink-900">{formatArea(r.m2)}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
        <div className="flex gap-1.5">
          <dt className="text-ink-500">{schedule.villa ? "Rooms total (excl. walls)" : "Indoor total"}</dt>
          <dd className="font-semibold text-ink-900" data-indoor-total={schedule.indoor}>
            {formatArea(schedule.indoor)}
          </dd>
        </div>
        {schedule.outdoor > 0 && (
          <div className="flex gap-1.5">
            <dt className="text-ink-500">{schedule.villa ? "Lawn / porch" : "Terrace"}</dt>
            <dd className="font-semibold text-ink-900">{formatArea(schedule.outdoor)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
