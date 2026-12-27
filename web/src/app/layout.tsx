import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Cormorant_Garamond, Inter, Montserrat } from "next/font/google";
import { brand, project } from "@/config/brand";
import { accentCss } from "@/config/pilot";
import "@/index.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const montserrat = Montserrat({ subsets: ["latin"], weight: ["200", "300", "400", "500", "600", "700", "800"], variable: "--font-montserrat", display: "swap" });
/** Editorial serif for the luxury look (headlines, statements). */
const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--font-cormorant", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(brand.siteUrl),
  title: {
    default: `${project.name} — Interactive 3D Sales Platform | ${brand.name}`,
    template: `%s | ${brand.name}`,
  },
  description: `${project.description} Powered by ${brand.name}.`,
  applicationName: brand.name,
  keywords: [
    "apartments for sale",
    "real estate Pakistan",
    "Lahore apartments",
    "interactive masterplan",
    "3D property viewer",
    "floor plans",
    project.name,
    brand.name,
  ],
  openGraph: {
    type: "website",
    siteName: brand.name,
    title: `${project.name} — Interactive 3D Sales Platform`,
    description: project.description,
    images: [{ url: "/images/aurelia-house.jpg", width: 1600, height: 1000, alt: project.name }],
    locale: "en_US",
  },
  twitter: { card: "summary_large_image", title: project.name, description: project.description, images: ["/images/aurelia-house.jpg"] },
  robots: { index: true, follow: true },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: brand.colors.navy,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${montserrat.variable} ${cormorant.variable}`}>
      {/* pilot client's accent colour (src/config/pilot.json); nothing when not set */}
      {accentCss() && (
        <head>
          <style id="pilot-accent">{accentCss()}</style>
        </head>
      )}
      <body>{children}</body>
    </html>
  );
}
