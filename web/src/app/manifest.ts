import type { MetadataRoute } from "next";
import { brand, project } from "@/config/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${project.name} — ${brand.name}`,
    short_name: brand.name,
    start_url: "/masterplan",
    display: "standalone",
    background_color: brand.colors.navyDeep,
    theme_color: brand.colors.navy,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
