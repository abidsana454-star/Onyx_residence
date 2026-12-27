import type { Metadata } from "next";
import { project } from "@/config/brand";
import DashboardPage from "@/views/DashboardPage";

export const metadata: Metadata = {
  title: `Availability & Prices — ${project.name}`,
  description: `Live sales dashboard for ${project.name}: availability, price ranges, price per sq ft and unit mix.`,
  alternates: { canonical: "/dashboard" },
};

export default function Page() {
  return <DashboardPage />;
}
