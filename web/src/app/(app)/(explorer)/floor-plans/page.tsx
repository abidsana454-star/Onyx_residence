import type { Metadata } from "next";
import { project } from "@/config/brand";
import FloorPlansPage from "@/views/FloorPlansPage";

export const metadata: Metadata = {
  title: `Floor Plans — ${project.name}`,
  description: `Clickable floor plans for every building and floor of ${project.name}, with room schedules and prices.`,
  alternates: { canonical: "/floor-plans" },
};

export default function Page() {
  return <FloorPlansPage />;
}
