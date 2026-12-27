import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { content } from "@/components/company/content";
import { HomeV7 } from "@/components/company/v7/HomeV7";
import { HOME_V7_MARKUP } from "@/components/company/v7/markup";

/*
 * Onyx Render Studio website (v17, Dec 2026): intro tower → drawing-to-render hero → studio → live 3D model → services →
 * Project Tommy → tilted work cards → walkthrough → process → pricing → clients → contact.
 * Markup: src/components/company/v7/markup.ts · styles: v7/home.css · behaviour: public/v7/home.js · assets: public/v7.
 * The v13 page (NightHero, Room360 …) is kept in tools/backup/home-page-v13 and its components stay in v6/.
 *
 * Previous header: Onyx Renders website (v13, Dec 2026) — white + Onyx teal (brand palette PDF). Opening sketch → night film hero (living room → out over the city, plays by itself)
 * (page scroll drives the Blender film: street → lobby → Floor 29 apartment → pool → dusk) → studio statement, client
 * logos and numbers → sketch-to-render film → services →
 * our work (renders + 360° tour) → studio map + enquiry form → pricing → footer.
 * All text: src/content/company.json → v6. Only our demo project is shown — client projects stay private.
 * Older versions: tools/backup/home-page-v1 … v5.
 */

const STUDIO = "Onyx Render Studio";
const SEO_TITLE = `${STUDIO} — 3D architectural rendering, live 3D models & walk-throughs`;
const SEO_TEXT =
  "Onyx Render Studio is a 3D visualization studio in Lahore, Pakistan: 2D AutoCAD drafting, 3D modeling, photoreal interior and exterior renders, walk-through films and 360° tours for architects and developers worldwide.";
const OG = { url: "/brand/og-onyx-renders.jpg", width: 1200, height: 630, alt: "Onyx Render Studio — see it before it's built" };

export const metadata: Metadata = {
  title: { absolute: SEO_TITLE },
  description: SEO_TEXT,
  keywords: [
    "3D rendering",
    "architectural rendering",
    "architectural visualization",
    "3D rendering Pakistan",
    "3D rendering Lahore",
    "interior rendering",
    "exterior rendering",
    "walk-through animation",
    "360 virtual tour",
    "AutoCAD drafting",
    "3D modeling",
    "Onyx Renders",
    "Onyx Render Studio",
  ],
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: STUDIO, title: SEO_TITLE, description: SEO_TEXT, url: "/", images: [OG], locale: "en_US" },
  twitter: { card: "summary_large_image", title: SEO_TITLE, description: SEO_TEXT, images: [OG.url] },
};

/** Tells Google who we are (business card for search results). */
function StudioJsonLd() {
  const c = content.contact as { phone?: string; owner?: string; city?: string };
  const data = {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name: STUDIO,
    legalName: "Onyx Renders LLC",
    url: brand.siteUrl,
    image: `${brand.siteUrl}${OG.url}`,
    logo: `${brand.siteUrl}/brand/onyx-mark.png`,
    description: SEO_TEXT,
    telephone: c.phone,
    founder: c.owner ? { "@type": "Person", name: c.owner } : undefined,
    address: { "@type": "PostalAddress", addressLocality: "Lahore", addressCountry: "PK" },
    areaServed: "Worldwide",
    priceRange: "Rs 15,000 – Rs 450,000+",
    knowsAbout: ["2D AutoCAD drafting", "3D modeling", "Architectural rendering", "Architectural animation", "360° virtual tours", "AR / VR tours"],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export default function Home() {
  return (
    <>
      <StudioJsonLd />
      <HomeV7 html={HOME_V7_MARKUP} />
    </>
  );
}
