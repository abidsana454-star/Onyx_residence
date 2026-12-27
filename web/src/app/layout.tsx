import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { brand, project } from "@/config/brand";
import { accentCss } from "@/config/pilot";
import "@/index.css";

const inter = localFont({ src: "./fonts/inter-latin-wght-normal.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });
const montserrat = localFont({ src: "./fonts/montserrat-latin-wght-normal.woff2", weight: "100 900", variable: "--font-montserrat", display: "swap" });
/** Editorial serif for the luxury look (headlines, statements). */
const cormorant = localFont({
  src: [
    { path: "./fonts/cormorant-garamond-latin-wght-normal.woff2", weight: "300 700", style: "normal" },
    { path: "./fonts/cormorant-garamond-latin-wght-italic.woff2", weight: "300 700", style: "italic" },
  ],
  variable: "--font-cormorant",
  display: "swap",
});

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
