import type { MetadataRoute } from "next";
import { RESOURCES, resourceHref } from "@/content/resources";
import { RESOURCE_LIBRARY, libraryHref } from "@/content/resource-library";
import { BLOG_POSTS } from "@/content/blog";

const SITE_URL = "https://rankly.nyxen.in";

/**
 * Static marketing/informational pages + free resources + editorial blog.
 *
 * Public audit reports (/audit/[id]) are intentionally NOT listed here:
 * they are ephemeral (30-day retention), risk thin/duplicate content at
 * scale, and their canonical value is marginal. Individual report pages
 * remain indexable when discovered organically (e.g., shared links) but
 * are excluded from the sitemap to keep it lean and evergreen. There is
 * deliberately NO public audit index (the former Explore/Rankly Index was
 * removed) — user reports stay private per the security policy.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/website-analyzer`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/seo-analyzer`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/aeo-analyzer`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/geo-analyzer`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/seo-audit`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/aeo-audit`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/geo-audit`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/ai-visibility`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/how-it-works`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/resources`, changeFrequency: "weekly", priority: 0.7 },
    ...RESOURCES.map((r) => ({
      url: `${SITE_URL}${resourceHref(r)}`,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    // The library contains first-party aliases that redirect to canonical
    // /resources destinations. Sitemaps should list canonical URLs only.
    ...RESOURCE_LIBRARY.filter((r) => r.url.startsWith("http")).map((r) => ({
      url: `${SITE_URL}${libraryHref(r)}`,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.6 },
    // Public Verified Sites directory (evergreen). Individual /certificate/[id]
    // pages are intentionally excluded: they resolve per-request against
    // live Firestore state and carry noindex metadata.
    { url: `${SITE_URL}/verified`, changeFrequency: "daily", priority: 0.7 },
    { url: `${SITE_URL}/blog`, changeFrequency: "weekly", priority: 0.6 },
    ...BLOG_POSTS.map((p) => ({
      url: `${SITE_URL}/blog/${p.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    { url: `${SITE_URL}/contact`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${SITE_URL}/legal`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
