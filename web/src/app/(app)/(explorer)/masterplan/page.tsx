import type { Metadata } from "next";
import { project } from "@/config/brand";
import MasterplanPage from "@/views/MasterplanPage";

export const metadata: Metadata = {
  title: `Interactive Masterplan — ${project.name}`,
  description: `Explore ${project.name} in 3D: pick a building and floor, see live availability and prices in PKR or USD.`,
  alternates: { canonical: "/masterplan" },
};

export default function Page() {
  return <MasterplanPage />;
}
