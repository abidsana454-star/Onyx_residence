import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // P8: try project addresses locally as magnolia.localhost:3000 (dev server only)
  allowedDevOrigins: ["*.localhost"],
  // react-pdf runs on the server only (unit PDF brochure) — keep it out of the bundle
  serverExternalPackages: ["@react-pdf/renderer"],
  images: { formats: ["image/avif", "image/webp"] },
  // Unit pages read these from /public on the server (facade masks, logo in the share image). On Vercel the
  // server functions only get files that are traced, so list them explicitly.
  outputFileTracingIncludes: {
    "/units/[slug]": ["./public/renders/*/masks.json"],
    "/units/[slug]/opengraph-image": ["./public/brand/onyx-mark.png"],
    "/units/[slug]/twitter-image": ["./public/brand/onyx-mark.png"],
    "/units/[slug]/brochure": ["./public/brand/onyx-mark.png"],
  },
  async headers() {
    return [
      // every page except the website widget (/embed/*) — that one may be framed by the client's site (see src/middleware.ts)
      { source: "/:path((?!embed/).*)", headers: securityHeaders },
      { source: "/embed/:path*", headers: securityHeaders.filter((h) => h.key !== "X-Frame-Options") },
      // 3D models, render frames, decoders, brand images: long browser/CDN cache (rename the file when it changes)
      { source: "/models/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/renders/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/decoders/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/brand/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // P9: plan pictures and project pictures keep their names when replaced → 1 day, then check again in the background
      { source: "/floor-plans/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/projects/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
};

export default nextConfig;
