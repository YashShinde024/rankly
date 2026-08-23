import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  // firebase-admin (and its jwks-rsa/jose chain) must be resolved by Node at
  // runtime, not bundled into serverless routes. Bundling it breaks the
  // CommonJS/ESM interop and produces ERR_REQUIRE_ESM on Vercel.
  // undici powers the DNS-pinned SSRF dispatcher and is likewise externalized.
  serverExternalPackages: ["firebase-admin", "firebase", "jwks-rsa", "jose", "undici"],
  async redirects() {
    return [
      // Legacy/direct legal URLs — keep them alive.
      { source: "/privacy", destination: "/legal?tab=privacy", permanent: true },
      { source: "/terms", destination: "/legal?tab=terms", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        // Firebase Google popup auth needs opener access across origins.
        // `same-origin` (browser default for cross-origin popups context)
        // produces "COOP would block window.closed" warnings; the
        // allow-popups variant is the Firebase-documented compatible value.
        source: "/:path*",
        headers: [
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
