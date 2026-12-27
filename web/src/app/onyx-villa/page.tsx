import type { Metadata, Viewport } from "next";
import { OnyxTeamOnly } from "@/components/auth/OnyxTeamOnly";
import { VillaShowcase } from "@/views/VillaShowcase";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Onyx Villa — courtyard pool, grand foyer, terraced gardens",
  description: "A two-storey family villa by Onyx Renders: 34 renders of every room and an interactive 3D model.",
};

export const viewport: Viewport = { themeColor: "#071012" };

export default function Page() {
  return (
    <OnyxTeamOnly name="Onyx Villa">
      <VillaShowcase />
    </OnyxTeamOnly>
  );
}
