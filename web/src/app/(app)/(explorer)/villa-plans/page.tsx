import type { Metadata } from "next";
import VillaPlansPage from "@/views/VillaPlansPage";

export const metadata: Metadata = {
  title: "Villa Plans — 5 Marla to 2 Kanal",
  description: "15 villa plans with ground and first floor layouts, bedrooms, covered area and prices in PKR.",
  alternates: { canonical: "/villa-plans" },
};

export default function Page() {
  return <VillaPlansPage />;
}
