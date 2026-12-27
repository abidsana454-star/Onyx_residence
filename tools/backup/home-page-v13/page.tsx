import "@fontsource-variable/jost";
import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { applySiteValues, loadSiteValues } from "@/lib/siteContent";
import { content } from "@/components/company/content";
import { Nav } from "@/components/company/v6/Nav";
import { StudioHero } from "@/components/company/v6/StudioHero";
import { Locked } from "@/components/company/v6/Locked";
import { HowItWorks } from "@/components/company/v6/HowItWorks";
import { Intro } from "@/components/company/v6/Intro";
import { Trust } from "@/components/company/v6/Trust";
import { Services } from "@/components/company/v6/Services";
import { BHero } from "@/components/company/v6/BHero";
import { FeatureWipe } from "@/components/company/v6/FeatureWipe";
import { NightHero } from "@/components/company/v6/NightHero";
import { WhatsAppFloat } from "@/components/company/v6/WhatsAppFloat";
import { SoundToggle } from "@/components/company/v6/SoundToggle";
import { Room360 } from "@/components/company/v6/Room360";
import { Visit } from "@/components/company/v6/Visit";
import { Pricing } from "@/components/company/v6/Pricing";
import { Footer } from "@/components/company/v6/Footer";

/*
 * Onyx Renders website (v13, Dec 2026) — white + Onyx teal (brand palette PDF). Opening sketch → night film hero (living room → out over the city, plays by itself)
 * (page scroll drives the Blender film: street → lobby → Floor 29 apartment → pool → dusk) → studio statement, client
 * logos and numbers → sketch-to-render film → services →
 * our work (renders + 360° tour) → studio map + enquiry form → pricing → footer.
 * All text: src/content/company.json → v6. Only our demo project is shown — client projects stay private.
 * Older versions: tools/backup/home-page-v1 … v5.
 */
export const revalidate = 15;

const SEO_TITLE = `${content.brand} — 3D architectural rendering, walk-through films & 360° tours`;
const SEO_TEXT =
  "Onyx Renders is a 3D visualization studio in Lahore, Pakistan: 2D AutoCAD drafting, 3D modeling, photoreal interior and exterior renders, walk-through films and 360° tours for architects and developers worldwide.";
const OG = { url: "/brand/og-onyx-renders.jpg", width: 1200, height: 630, alt: "Onyx Renders — we render homes before they're built" };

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
  ],
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: content.brand, title: SEO_TITLE, description: SEO_TEXT, url: "/", images: [OG], locale: "en_US" },
  twitter: { card: "summary_large_image", title: SEO_TITLE, description: SEO_TEXT, images: [OG.url] },
};

/** Tells Google who we are (business card for search results). */
function StudioJsonLd() {
  const c = content.contact as { phone?: string; owner?: string; city?: string };
  const data = {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name: content.brand,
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
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}

export default async function Home() {
  // the owner's changes from Admin → Website (texts, prices, contact, renders) laid over company.json
  const c = applySiteValues(content, await loadSiteValues());
  const v = c.v6;
  return (
    <div className="v6 min-h-screen bg-white font-sans text-[#374151] antialiased" data-company-site data-v6>
      <StudioJsonLd />
      <a
        href="#work"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-[#114046] focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to our work
      </a>
      <Intro />
      <Nav items={v.nav} />
      <main>
        <NightHero {...v.nightHero} />
        <BHero {...v.bhero} tiles={v.work.tabs[0].items} section />
        <Trust {...v.trust} logos={v.logos.items} />
        <FeatureWipe {...v.interiors} />
        <Room360 {...v.room360} />
        <StudioHero {...v.studioHero} section />
        <Services {...v.services} />
        <Locked {...v.locked} />
        <HowItWorks {...v.how} />
        <Pricing {...v.pricing} />
        <Visit
          {...v.visit}
          whatsapp={c.contact.whatsapp}
          whatsappText={c.contact.whatsappText}
          email={c.contact.email || brand.supportEmail}
          owner={c.contact.owner}
          phone={c.contact.phone}
        />
      </main>
      <SoundToggle />
      <WhatsAppFloat number={c.contact.whatsapp} text={c.contact.whatsappText} name="Awais Khalid" />
      <Footer
        {...v.footer}
        nav={v.nav}
        services={v.services.items.map((s) => s.title)}
        email={c.contact.email || brand.supportEmail}
        whatsapp={c.contact.whatsapp}
        address={v.visit.address}
      />
    </div>
  );
}
