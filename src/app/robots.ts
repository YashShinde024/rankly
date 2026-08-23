import type { MetadataRoute } from "next";

/**
 * Allow public marketing/informational pages (including /resources); keep
 * ephemeral app surfaces (onboarding, API routes) out of crawlers. Audit
 * report pages (/audit/[id]) remain indexable when discovered via shared
 * links — they carry unique per-domain content — but are excluded from the
 * sitemap to avoid thin-content scaling. There is no public audit index.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Private application areas + infrastructure. Public content
        // (/, /how-it-works, /about, /resources, /contact, /legal, /blog)
        // remains fully crawlable.
        disallow: ["/api/", "/onboarding", "/account", "/my-reports", "/login", "/signup", "/forgot-password"],
      },
    ],
    sitemap: "https://rankly.nyxen.in/sitemap.xml",
  };
}
