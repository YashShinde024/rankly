import type { MetadataRoute } from "next";

/**
 * Public marketing/editorial/resource pages remain crawlable.
 * Private application surfaces and infrastructure stay out of crawler
 * frontiers so search and AI retrieval systems can focus on indexable content.
 */
export default function robots(): MetadataRoute.Robots {
  const crawlDisallow = [
    "/api/",
    "/onboarding",
    "/account",
    "/my-reports",
    "/login",
    "/signup",
    "/forgot-password",
  ];

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: crawlDisallow,
      },
      // Explicit AI-search access. Keep the same private-path boundaries.
      {
        userAgent: "OAI-SearchBot",
        allow: "/",
        disallow: crawlDisallow,
      },
      {
        userAgent: "PerplexityBot",
        allow: "/",
        disallow: crawlDisallow,
      },
      {
        userAgent: "ClaudeBot",
        allow: "/",
        disallow: crawlDisallow,
      },
      // Google-Extended is a robots.txt control token for Gemini training /
      // grounding decisions; it does not affect Google Search crawling.
      {
        userAgent: "Google-Extended",
        allow: "/",
        disallow: crawlDisallow,
      },
    ],
    sitemap: "https://rankly.nyxen.in/sitemap.xml",
  };
}
