import type { Metadata, Viewport } from "next";
import { OnyxTeamOnly } from "@/components/auth/OnyxTeamOnly";
import { MagnoliaProject } from "@/views/MagnoliaProject";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Magnolia Trace Townhomes — Alexandria, Louisiana",
  description: "65 single-storey townhomes on Ansley Blvd: interactive site plan, Plan A (3 bed) and Plan B (2 bed) floor plans and a 3D model of the community.",
};

export const viewport: Viewport = { themeColor: "#114046" };

export default function Page() {
  return (
    <OnyxTeamOnly name="Magnolia Trace">
      <MagnoliaProject />
    </OnyxTeamOnly>
  );
}
