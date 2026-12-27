import type { Metadata } from "next";
import SitePage from "@/views/SitePage";

const API = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Title, description and share picture of the project itself (not the Onyx defaults). */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const r = await fetch(`${API}/api/sites/${encodeURIComponent(slug)}`, { next: { revalidate: 60 } });
    if (!r.ok) return { title: { absolute: "Coming soon" }, robots: { index: false } };
    const { project: p } = (await r.json()) as { project: { name: string; tagline: string | null; city: string | null; branding: { shareImageUrl: string | null; faviconUrl: string | null } } };
    const share = p.branding.shareImageUrl?.startsWith("https://") ? p.branding.shareImageUrl : undefined;
    return {
      title: { absolute: p.tagline ? `${p.name} — ${p.tagline}` : p.name },
      description: [p.tagline, p.city].filter(Boolean).join(" · ") || p.name,
      openGraph: { title: p.name, description: p.tagline ?? undefined, siteName: p.name, images: share ? [share] : undefined },
      twitter: { card: "summary_large_image", title: p.name, images: share ? [share] : undefined },
      manifest: null,
    };
  } catch {
    return { title: { absolute: slug } };
  }
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <SitePage slug={slug} />;
}
