import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The preview hostname changes between sessions. Allow the preview origins
  // so the app can also be opened in a normal browser tab during development.
  allowedDevOrigins: ["*.agent37.app", "*.freebuff.site", "*.style.dev"],
  experimental: {
    // Tree-shakes large icon and chart packages down to the icons in use.
    optimizePackageImports: ["lucide-react", "recharts", "framer-motion"],
    // Keep recently visited routes in the client router cache so a back or
    // repeat navigation renders at once instead of waiting on the server.
    staleTimes: { dynamic: 30, static: 180 },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
        ],
      },
    ];
  },
};

export default nextConfig;
