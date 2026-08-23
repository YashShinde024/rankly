/**
 * Curated EXTERNAL resource directory — real, stable, authoritative,
 * free (or clearly labelled free-tier) resources. No affiliate links,
 * no invented titles, no runtime fetching.
 *
 * Every URL here is a long-lived official documentation/tool endpoint.
 * lastVerified is internal maintenance metadata only — never shown to users
 * as a freshness claim.
 */

export type DirectoryCategory = "seo" | "aeo" | "geo" | "tool";
export type DirectoryType =
  | "OFFICIAL GUIDE"
  | "FREE TOOL"
  | "CHECKLIST"
  | "STANDARD"
  | "REFERENCE"
  | "GUIDE";

export interface DirectoryResource {
  id: string;
  category: DirectoryCategory;
  type: DirectoryType;
  title: string;
  source: string;
  description: string;
  url: string;
  /** "Free" or "Free tier" — accurate labelling, nothing else. */
  freeLabel: string;
  tags: string[];
  /** Internal maintenance field — intentionally not rendered. */
  lastVerified: string;
}

export const EXTERNAL_RESOURCES: DirectoryResource[] = [
  // ─── SEO ────────────────────────────────────────────────────────────
  {
    id: "google-seo-starter-guide",
    category: "seo",
    type: "OFFICIAL GUIDE",
    title: "SEO Starter Guide",
    source: "Google Search Central",
    description:
      "Google's own starting point for how search works — crawling, indexing, and the fundamentals of showing up in results.",
    url: "https://developers.google.com/search/docs/fundamentals/seo-starter-guide",
    freeLabel: "Free",
    tags: ["crawling", "indexing", "fundamentals"],
    lastVerified: "2026-08",
  },
  {
    id: "search-central-docs",
    category: "seo",
    type: "REFERENCE",
    title: "Search Central documentation",
    source: "Google Search Central",
    description:
      "The complete official reference for how Google Search discovers, renders, and ranks websites.",
    url: "https://developers.google.com/search",
    freeLabel: "Free",
    tags: ["documentation", "ranking", "guidelines"],
    lastVerified: "2026-08",
  },
  {
    id: "search-console",
    category: "seo",
    type: "FREE TOOL",
    title: "Google Search Console",
    source: "Google",
    description:
      "Monitor how your site appears in Google Search: indexing status, queries, and issues straight from the source.",
    url: "https://search.google.com/search-console",
    freeLabel: "Free",
    tags: ["monitoring", "indexing", "queries"],
    lastVerified: "2026-08",
  },
  {
    id: "bing-webmaster",
    category: "seo",
    type: "FREE TOOL",
    title: "Bing Webmaster Tools",
    source: "Bing",
    description:
      "The equivalent of Search Console for Bing — indexing, keywords, and site health from Microsoft's crawler.",
    url: "https://www.bing.com/webmasters",
    freeLabel: "Free",
    tags: ["monitoring", "bing", "indexing"],
    lastVerified: "2026-08",
  },
  {
    id: "robots-rfc9309",
    category: "seo",
    type: "STANDARD",
    title: "Robots Exclusion Protocol (RFC 9309)",
    source: "IETF",
    description:
      "The actual standard defining robots.txt. Reading it clears up most misconceptions about what the file can and cannot do.",
    url: "https://www.rfc-editor.org/rfc/rfc9309.html",
    freeLabel: "Free",
    tags: ["robots.txt", "standard", "crawling"],
    lastVerified: "2026-08",
  },
  {
    id: "pagespeed-insights",
    category: "seo",
    type: "FREE TOOL",
    title: "PageSpeed Insights",
    source: "Google",
    description:
      "Field and lab performance data for any URL — the Core Web Vitals numbers behind the speed signals.",
    url: "https://pagespeed.web.dev/",
    freeLabel: "Free",
    tags: ["performance", "core web vitals"],
    lastVerified: "2026-08",
  },

  // ─── AEO ────────────────────────────────────────────────────────────
  {
    id: "schema-org",
    category: "aeo",
    type: "STANDARD",
    title: "Schema.org",
    source: "Schema.org (W3C-hosted vocabulary)",
    description:
      "The shared structured-data vocabulary used by search and answer systems. The foundation of every honest schema implementation.",
    url: "https://schema.org/",
    freeLabel: "Free",
    tags: ["structured data", "vocabulary", "schema"],
    lastVerified: "2026-08",
  },
  {
    id: "google-structured-data",
    category: "aeo",
    type: "OFFICIAL GUIDE",
    title: "Structured data guidelines",
    source: "Google Search Central",
    description:
      "How structured data enables rich results and answer surfaces — including the rules that keep implementations eligible.",
    url: "https://developers.google.com/search/docs/appearance/structured-data",
    freeLabel: "Free",
    tags: ["schema", "rich results", "guidelines"],
    lastVerified: "2026-08",
  },
  {
    id: "rich-results-test",
    category: "aeo",
    type: "FREE TOOL",
    title: "Rich Results Test",
    source: "Google",
    description:
      "Validate your structured data against Google's parsers before shipping it — errors surface here first.",
    url: "https://search.google.com/test/rich-results",
    freeLabel: "Free",
    tags: ["validation", "schema", "testing"],
    lastVerified: "2026-08",
  },
  {
    id: "json-ld-spec",
    category: "aeo",
    type: "STANDARD",
    title: "JSON-LD 1.1",
    source: "W3C",
    description:
      "The linked-data format behind modern structured data. Understanding the syntax makes template maintenance far easier.",
    url: "https://www.w3.org/TR/json-ld/",
    freeLabel: "Free",
    tags: ["json-ld", "standard", "linked data"],
    lastVerified: "2026-08",
  },
  {
    id: "helpful-content",
    category: "aeo",
    type: "REFERENCE",
    title: "Creating helpful, reliable, people-first content",
    source: "Google Search Central",
    description:
      "Google's own guidance on what makes content useful — the closest thing to an official answer-readiness philosophy.",
    url: "https://developers.google.com/search/docs/fundamentals/creating-helpful-content",
    freeLabel: "Free",
    tags: ["content quality", "people-first", "guidance"],
    lastVerified: "2026-08",
  },

  // ─── GEO ────────────────────────────────────────────────────────────
  {
    id: "ai-features-docs",
    category: "geo",
    type: "OFFICIAL GUIDE",
    title: "AI features and your website",
    source: "Google Search Central",
    description:
      "Google's documentation on how AI-generated search experiences interact with websites — including crawler controls.",
    url: "https://developers.google.com/search/docs/appearance/ai-features",
    freeLabel: "Free",
    tags: ["ai overviews", "crawlers", "policy"],
    lastVerified: "2026-08",
  },
  {
    id: "web-dev-learn",
    category: "geo",
    type: "REFERENCE",
    title: "Learn web development",
    source: "web.dev (Google Chrome team)",
    description:
      "Structured courses on semantic HTML, performance, and best practices — the technical literacy that every discovery system depends on.",
    url: "https://web.dev/learn",
    freeLabel: "Free",
    tags: ["semantic html", "performance", "best practices"],
    lastVerified: "2026-08",
  },
  {
    id: "wai-intro",
    category: "geo",
    type: "REFERENCE",
    title: "Introduction to Web Accessibility",
    source: "W3C Web Accessibility Initiative",
    description:
      "Accessible structure and machine-readable meaning are the same discipline — and both make content easier for AI systems to interpret.",
    url: "https://www.w3.org/WAI/fundamentals/accessibility-intro/",
    freeLabel: "Free",
    tags: ["accessibility", "semantics", "standards"],
    lastVerified: "2026-08",
  },
  {
    id: "w3c-validator",
    category: "geo",
    type: "FREE TOOL",
    title: "W3C Markup Validator",
    source: "W3C",
    description:
      "Validate your HTML against the standard — malformed markup degrades every downstream interpretation of your pages.",
    url: "https://validator.w3.org/",
    freeLabel: "Free",
    tags: ["html", "validation", "standard"],
    lastVerified: "2026-08",
  },
];
