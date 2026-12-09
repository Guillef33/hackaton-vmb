import type { NextConfig } from "next";

// Security headers applied to every response.
//
// The CSP intentionally sets only the directives we can enforce without
// breaking Next.js, Leaflet or Three.js: frame-ancestors, base-uri and
// object-src. A full script-src policy needs nonces and is a separate step.
const securityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
];

const nextConfig: NextConfig = {
  // Do not advertise the framework in responses.
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    // El tenant histórico VMB pasó a llamarse 3D.
    return [
      { source: "/empresas/vmb", destination: "/empresas/3d", permanent: false },
      {
        source: "/empresas/vmb/:path*",
        destination: "/empresas/3d/:path*",
        permanent: false,
      },
      // La demo del centro de distribución pasó a ser la home.
      { source: "/centro", destination: "/", permanent: true },
    ];
  },
};

export default nextConfig;
