import type { Metadata } from "next";
import ShowcasePage from "@/views/ShowcasePage";

const API = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function generateMetadata({ params }: { params: Promise<{ org: string }> }): Promise<Metadata> {
  const { org } = await params;
  try {
    const r = await fetch(`${API}/api/showcase/${encodeURIComponent(org)}`, { next: { revalidate: 60 } });
    if (!r.ok) return { title: { absolute: "Projects" }, robots: { index: false } };
    const { company } = (await r.json()) as { company: { name: string } };
    return { title: { absolute: `${company.name} — Projects` }, description: `All projects by ${company.name}`, manifest: null };
  } catch {
    return { title: { absolute: "Projects" } };
  }
}

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  return <ShowcasePage org={org} />;
}
