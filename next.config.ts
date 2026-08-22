import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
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
