import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export const revalidate = 3600;

/** Only the public website is listed — the 3D map, units and dashboard need a sign-in (Dec 2026). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return [{ url: `${brand.siteUrl}/`, lastModified: new Date(), changeFrequency: "daily", priority: 1 }];
}
