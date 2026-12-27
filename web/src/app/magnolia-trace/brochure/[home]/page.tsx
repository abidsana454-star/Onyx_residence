import MagnoliaBrochure from "@/views/MagnoliaBrochure";

export const metadata = { title: "Magnolia Trace — home brochure" };

export default async function Page({ params }: { params: Promise<{ home: string }> }) {
  const { home } = await params;
  return <MagnoliaBrochure home={Number(home)} />;
}
