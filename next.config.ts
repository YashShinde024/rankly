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
  // Trim server-startup module load + client bundles for the large icon and
  // animation barrels used across landing/report components. Barrel imports
  // otherwise evaluate hundreds of unused modules per serverless boot.
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  async redirects() {
    return [
      // Legacy/direct legal URLs — keep them alive.
      { source: "/privacy", destination: "/legal?tab=privacy", permanent: true },
      { source: "/terms", destination: "/legal?tab=terms", permanent: true },
      // The ranking product was replaced by the neutral Verified Sites
      // directory — never leave a dead navigation path or break bookmarks.
      { source: "/leaderboard", destination: "/verified", permanent: true },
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
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(), payment=(), usb=()" },
          // NOTE: Content-Security-Policy is intentionally NOT set here.
          // The App Router needs a PER-REQUEST nonce for its inline runtime
          // scripts — a static header value cannot carry one and would block
          // hydration (React error #418). The nonce-based CSP is issued by
          // src/proxy.ts (see src/lib/csp/policy.ts for the policy rationale).
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
