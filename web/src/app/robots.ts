import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/projects", "/admin", "/login", "/signup", "/design-system", "/loading", "/error", "/crash"] }],
    sitemap: `${brand.siteUrl}/sitemap.xml`,
  };
}
