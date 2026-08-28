/**
 * RANKLY RESOURCE LIBRARY — a curated collection of trustworthy free resources
 * for SEO, AEO, GEO, AI visibility, structured data, accessibility, web performance,
 * and technical website quality.
 *
 * Curation rules (enforced by tests):
 *  - every entry is real, official or authoritative, and reachable at its URL;
 *  - freeStatus is honest: "Free" only when fully free, "Free tier" otherwise;
 *  - trust labels reflect exact provenance (OFFICIAL, STANDARD, EDUCATIONAL, TOOL, VIDEO, FIRST-PARTY);
 *  - `official: true` only when published by the platform/standards body itself;
 *  - descriptions are original summaries (never copied third-party content);
 *  - no duplicates, no invented resources, no runtime fetching.
 */

export type LibraryCategory =
  | "seo"
  | "aeo"
  | "geo"
  | "accessibility"
  | "performance"
  | "structured-data"
  | "tools"
  | "videos";

export type LibraryTrust =
  | "OFFICIAL"
  | "STANDARD"
  | "EDUCATIONAL"
  | "TOOL"
  | "VIDEO"
  | "FIRST-PARTY";

export type LibraryType =
  | "Free tool"
  | "Official guide"
  | "Guide"
  | "Standard"
  | "Reference"
  | "Checklist"
  | "Video"
  | "Course";

export interface LibraryResource {
  id: string;
  title: string;
  /** Publisher shown as the source line. */
  source: string;
  description: string;
  url: string;
  category: LibraryCategory;
  type: LibraryType;
  trust: LibraryTrust;
  /** Honest labelling: fully free vs free-tier only. */
  freeStatus: "Free" | "Free tier";
  /** True only when the publisher IS the platform/standards body. */
  official: boolean;
  /** Icon key resolved by the UI to a lightweight local mark. */
  mark:
    | "google-search"
    | "search-console"
    | "bing"
    | "schema"
    | "chrome"
    | "w3c"
    | "wave"
    | "mdn"
    | "rankly"
    | "nyxen"
    | "youtube"
    | "moz"
    | "ietf"
    | "ogp";
  tags: string[];
  /** Original Rankly framing for the detail page. */
  whyItMatters: string;
  whatItHelps: string[];
  /** Featured START HERE ordering (1–6). */
  featuredOrder?: number;
}

export const LIBRARY_CATEGORIES: Array<{
  id: LibraryCategory | "all";
  label: string;
}> = [
  { id: "all", label: "All" },
  { id: "seo", label: "SEO" },
  { id: "aeo", label: "AEO" },
  { id: "geo", label: "GEO" },
  { id: "accessibility", label: "Accessibility" },
  { id: "performance", label: "Performance" },
  { id: "structured-data", label: "Structured Data" },
  { id: "tools", label: "Tools" },
  { id: "videos", label: "Videos" },
];

export const RESOURCE_LIBRARY: LibraryResource[] = [
  /* ── 1. SEO / Search Foundations ──────────────────────────────────── */
  {
    id: "google-search-central",
    title: "Google Search Central",
    source: "Google",
    description:
      "Google's official documentation for understanding how Search discovers, crawls, renders, and indexes web pages.",
    url: "https://developers.google.com/search",
    category: "seo",
    type: "Reference",
    trust: "OFFICIAL",
    freeStatus: "Free",
    official: true,
    mark: "google-search",
    tags: ["documentation", "guidelines", "crawling", "indexing", "seo"],
    whyItMatters:
      "When you want to know how Google treats a topic, this is the primary source — everything else paraphrases it.",
    whatItHelps: [
      "Understanding crawling, indexing, and ranking fundamentals",
      "Following official guidelines before acting on third-party advice",
    ],
    featuredOrder: 1,
  },
  {
    id: "google-seo-starter-guide",
    title: "Google Search Central — SEO Starter Guide",
    source: "Google Search Central",
    description:
      "Google's own foundational guide to how search engines work and best practices for site structure, titles, and metadata.",
    url: "https://developers.google.com/search/docs/fundamentals/seo-starter-guide",
    category: "seo",
    type: "Official guide",
    trust: "OFFICIAL",
    freeStatus: "Free",
    official: true,
    mark: "google-search",
    tags: ["fundamentals", "beginner", "on-page", "seo", "metadata"],
    whyItMatters:
      "It covers the foundations without vendor bias, providing the cleanest official baseline for search visibility.",
    whatItHelps: [
      "Getting the vocabulary and mental model of how search works",
      "Setting up titles, descriptions, structure, and sitemaps correctly",
    ],
  },
  {
    id: "google-search-console",
    title: "Google Search Console",
    source: "Google",
    description:
      "Google's free webmaster platform for monitoring search performance, indexing status, clicks, impressions, CTR, and average position.",
    url: "https://search.google.com/search-console",
    category: "seo",
    type: "Free tool",
    trust: "TOOL",
    freeStatus: "Free",
    official: true,
    mark: "search-console",
    tags: ["monitoring", "indexing", "queries", "tools", "seo", "performance"],
    whyItMatters:
      "Rankly audits your website's technical signals; Search Console provides Google's real-world indexation and query performance data. They complement each other.",
    whatItHelps: [
      "Spotting indexing errors and submitting XML sitemaps",
      "Tracking which search queries bring organic impressions and clicks",
    ],
    featuredOrder: 2,
  },
  {
    id: "bing-webmaster-tools",
    title: "Bing Webmaster Tools",
    source: "Bing",
    description:
      "Diagnostic and reporting tools for Bing indexation, backlink analysis, and visibility across Bing and Copilot experiences.",
    url: "https://www.bing.com/webmasters",
    category: "seo",
    type: "Free tool",
    trust: "TOOL",
    freeStatus: "Free",
    official: true,
    mark: "bing",
    tags: ["monitoring", "bing", "indexing", "tools", "seo"],
    whyItMatters:
      "Bing feeds several AI answer and conversational search surfaces, making its webmaster signals increasingly relevant.",
    whatItHelps: [
      "Verifying how Bing crawlers see and index your website",
      "Diagnosing URL inspection and crawling issues",
    ],
  },
  {
    id: "sitemaps-org-protocol",
    title: "Sitemaps.org XML Protocol",
    source: "Sitemaps.org",
    description:
      "The official specification for XML sitemaps, detailing URL formatting, lastmod timestamps, and change frequency standards.",
    url: "https://www.sitemaps.org/protocol.html",
    category: "seo",
    type: "Standard",
    trust: "STANDARD",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["sitemaps", "protocol", "standard", "seo", "indexing"],
    whyItMatters:
      "Following the formal XML sitemap standard ensures all search crawlers can parse your manifest without syntax rejections.",
    whatItHelps: [
      "Structuring valid XML sitemaps with proper encoding and tags",
      "Avoiding syntax errors that cause search bots to skip sitemap entries",
    ],
  },
  {
    id: "robots-exclusion-rfc9309",
    title: "Robots Exclusion Protocol (RFC 9309)",
    source: "IETF",
    description:
      "The internet standard specification defining robots.txt syntax, user-agent record matching, and crawler access rules.",
    url: "https://www.rfc-editor.org/rfc/rfc9309.html",
    category: "seo",
    type: "Standard",
    trust: "STANDARD",
    freeStatus: "Free",
    official: true,
    mark: "ietf",
    tags: ["robots.txt", "standard", "crawling", "seo", "technical"],
    whyItMatters:
      "Reading the actual IETF standard resolves common misconceptions regarding path precedence, wildcards, and disallow matching.",
    whatItHelps: [
      "Writing mathematically correct robots.txt crawl directives",
      "Understanding exact matching and precedence rules for search and AI bots",
    ],
  },
  {
    id: "w3c-nu-html-checker",
    title: "W3C Nu HTML Checker",
    source: "W3C",
    description:
      "Official W3C markup validation service to verify HTML conformity against current web standards.",
    url: "https://validator.w3.org/nu/",
    category: "seo",
    type: "Free tool",
    trust: "TOOL",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["html", "validation", "markup", "tools", "standards"],
    whyItMatters:
      "Malformed HTML tags and unclosed elements degrade downstream DOM parsers used by search engines, screen readers, and AI extractors.",
    whatItHelps: [
      "Catching unclosed tags, invalid nesting, and obsolete attributes",
      "Ensuring clean, standard-compliant DOM trees across templates",
    ],
  },

  /* ── 2. AEO / Answer Readiness & Semantic Clarity ─────────────────── */
  {
    id: "mdn-semantic-html",
    title: "MDN Web Docs — Semantic HTML",
    source: "MDN Web Docs",
    description:
      "Mozilla's guide to semantic HTML tags, explaining how meaningful markup provides structure, accessibility, and machine understanding.",
    url: "https://developer.mozilla.org/en-US/docs/Glossary/Semantics",
    category: "aeo",
    type: "Reference",
    trust: "EDUCATIONAL",
    freeStatus: "Free",
    official: false,
    mark: "mdn",
    tags: ["semantic html", "aeo", "structure", "accessibility", "nlp"],
    whyItMatters:
      "Semantic HTML tags (headings, articles, sections, tables) provide the structural boundaries that answer engines and NLP parsers rely on for chunk extraction.",
    whatItHelps: [
      "Using semantic tags (<article>, <section>, <header>, <main>, <nav>) accurately",
      "Structuring content so algorithms can extract self-contained knowledge units",
    ],
  },
  {
    id: "w3c-wai-tutorials",
    title: "W3C Web Accessibility Tutorials",
    source: "W3C WAI",
    description:
      "Practical guidance on structuring accessible headings, data tables, images, forms, and content hierarchies.",
    url: "https://www.w3.org/WAI/tutorials/",
    category: "aeo",
    type: "Guide",
    trust: "STANDARD",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["headings", "tables", "structure", "accessibility", "aeo"],
    whyItMatters:
      "The exact semantic techniques that make web content accessible to screen readers also make it easily parseable by AI answer extractors.",
    whatItHelps: [
      "Designing clean, accessible heading outlines and definition lists",
      "Formatting complex data into semantic HTML tables with proper header markup",
    ],
  },
  {
    id: "w3c-accessibility-foundations",
    title: "W3C Accessibility Foundations Course",
    source: "W3C WAI",
    description:
      "Free educational curriculum covering the foundations of digital accessibility, structured content, and universal design.",
    url: "https://www.w3.org/WAI/fundamentals/foundations-course/",
    category: "aeo",
    type: "Course",
    trust: "EDUCATIONAL",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["education", "a11y", "structure", "foundations", "aeo"],
    whyItMatters:
      "Teaches the fundamentals of semantic structuring and user-centric clarity directly from the world's leading web standards body.",
    whatItHelps: [
      "Understanding how structured information benefits all users and automated parsers",
      "Building a solid architectural foundation for machine-readable content",
    ],
  },
  {
    id: "google-helpful-content",
    title: "Creating Helpful, Reliable, People-First Content",
    source: "Google Search Central",
    description:
      "Google's guidance on content quality, originality, and satisfying user intent without deceptive manipulation.",
    url: "https://developers.google.com/search/docs/fundamentals/creating-helpful-content",
    category: "aeo",
    type: "Reference",
    trust: "OFFICIAL",
    freeStatus: "Free",
    official: true,
    mark: "google-search",
    tags: ["content quality", "people-first", "eeat", "aeo", "guidelines"],
    whyItMatters:
      "Answer engines prioritize content that directly solves user problems with demonstrable first-hand expertise and clarity.",
    whatItHelps: [
      "Self-evaluating content against official quality guidelines",
      "Avoiding thin, generic AI text that fails quality thresholds",
    ],
  },

  /* ── 3. GEO / Generative AI & Entity Clarity ──────────────────────── */
  {
    id: "schema-org",
    title: "Schema.org",
    source: "Schema.org",
    description:
      "The collaborative community standard vocabulary for structured data entities including Organization, WebSite, Article, Person, and Breadcrumbs.",
    url: "https://schema.org/",
    category: "geo",
    type: "Standard",
    trust: "STANDARD",
    freeStatus: "Free",
    official: true,
    mark: "schema",
    tags: ["structured data", "entities", "schema", "geo", "json-ld", "vocabulary"],
    whyItMatters:
      "Every machine-readable entity declaration starts with Schema.org. It provides the unambiguous vocabulary LLM RAG pipelines use to map brand knowledge graphs.",
    whatItHelps: [
      "Defining Organization, Person, Article, and Product entities accurately",
      "Connecting official web properties through sameAs relational links",
    ],
    featuredOrder: 4,
  },
  {
    id: "google-rich-results-test",
    title: "Google Rich Results Test",
    source: "Google Search",
    description:
      "Official Google testing tool to validate structured data markup syntax and verify eligibility for rich search snippets.",
    url: "https://search.google.com/test/rich-results",
    category: "structured-data",
    type: "Free tool",
    trust: "TOOL",
    freeStatus: "Free",
    official: true,
    mark: "search-console",
    tags: ["validation", "testing", "rich results", "structured data", "tools"],
    whyItMatters:
      "Validating JSON-LD blocks against Google's live parser catches syntax errors and missing required fields before deployment.",
    whatItHelps: [
      "Testing live URLs or code snippets against Google's parser",
      "Verifying eligibility for rich cards, breadcrumbs, and article badges",
    ],
    featuredOrder: 3,
  },
  {
    id: "google-structured-data-guidelines",
    title: "Google Structured Data Documentation",
    source: "Google Search Central",
    description:
      "Official technical guidelines on implementing JSON-LD markup and maintaining compliance with Google search features.",
    url: "https://developers.google.com/search/docs/appearance/structured-data",
    category: "structured-data",
    type: "Official guide",
    trust: "OFFICIAL",
    freeStatus: "Free",
    official: true,
    mark: "google-search",
    tags: ["schema", "guidelines", "json-ld", "structured data", "geo"],
    whyItMatters:
      "Provides the official rules for which schema types and properties Google actively parses and displays.",
    whatItHelps: [
      "Implementing supported structured data types without schema drift",
      "Avoiding deceptive markup practices that trigger manual penalties",
    ],
  },
  {
    id: "open-graph-protocol",
    title: "The Open Graph Protocol",
    source: "Open Graph",
    description:
      "The standard metadata specification enabling web pages to become rich objects in social graphs and preview cards.",
    url: "https://ogp.me/",
    category: "geo",
    type: "Standard",
    trust: "STANDARD",
    freeStatus: "Free",
    official: true,
    mark: "ogp",
    tags: ["open graph", "metadata", "social", "identity", "geo"],
    whyItMatters:
      "Open Graph metadata (og:title, og:description, og:image, og:url) establishes canonical identity across social platforms, messaging tools, and web scrapers.",
    whatItHelps: [
      "Configuring standard preview metadata across all web pages",
      "Ensuring consistent entity titles, descriptions, and media assets",
    ],
  },
  {
    id: "json-ld-spec",
    title: "JSON-LD 1.1 Specification",
    source: "W3C",
    description:
      "The official W3C linked-data specification detailing JSON-based graph serialization and @context mechanics.",
    url: "https://www.w3.org/TR/json-ld11/",
    category: "structured-data",
    type: "Standard",
    trust: "STANDARD",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["json-ld", "standard", "linked data", "structured data", "w3c"],
    whyItMatters:
      "Understanding JSON-LD syntax allows developers to write robust, maintainable schema graphs rather than copy-pasting brittle snippets.",
    whatItHelps: [
      "Understanding @context, @type, @id, and nested @graph structures",
      "Debugging malformed linked-data arrays and entity relationships",
    ],
  },
  {
    id: "google-ai-features",
    title: "AI Features and Your Website",
    source: "Google Search Central",
    description:
      "Official Google documentation explaining how AI-powered search features (such as AI Overviews) interact with websites and web crawlers.",
    url: "https://developers.google.com/search/docs/appearance/ai-features",
    category: "geo",
    type: "Official guide",
    trust: "OFFICIAL",
    freeStatus: "Free",
    official: true,
    mark: "google-search",
    tags: ["ai overviews", "crawlers", "policy", "geo", "generative"],
    whyItMatters:
      "The authoritative reference on how Google surfaces web content in AI Overviews and how webmasters control indexing.",
    whatItHelps: [
      "Understanding official policies around AI search inclusion and snippets",
      "Configuring crawler directives deliberately for AI experiences",
    ],
  },
  {
    id: "nyxen-seo-geo-aeo-visibility-triad",
    title: "SEO, GEO & AEO: The Triad of Modern Website Visibility in the AI Era",
    source: "Nyxen",
    description:
      "An authoritative deep-dive article from Nyxen exploring how search optimization, direct answer extraction, and generative AI entity synthesis form a unified visibility framework.",
    url: "https://nyxen.in/blog/seo-geo-aeo-modern-website-visibility",
    category: "geo",
    type: "Guide",
    trust: "FIRST-PARTY",
    freeStatus: "Free",
    official: true,
    mark: "nyxen",
    tags: ["geo", "aeo", "seo", "ai visibility", "citations", "rag", "nyxen"],
    whyItMatters:
      "Provides the foundational conceptual framing for how traditional SEO, answer extraction, and generative AI work together in modern search architecture.",
    whatItHelps: [
      "Understanding the interplay between search engines, answer engines, and LLM RAG pipelines",
      "Designing a multi-engine visibility strategy that avoids isolated optimization traps",
    ],
    featuredOrder: 5,
  },
  {
    id: "rankly-entity-clarity-guide",
    title: "Entity Clarity Guide",
    source: "Rankly",
    description:
      "Rankly's technical guide to declaring unambiguous brand identity, Organization schema, and sameAs link graphs for AI systems.",
    url: "/resources/geo/entity-clarity-guide",
    category: "geo",
    type: "Guide",
    trust: "FIRST-PARTY",
    freeStatus: "Free",
    official: false,
    mark: "rankly",
    tags: ["entities", "brand", "consistency", "geo", "schema"],
    whyItMatters:
      "AI models reason over named entities; inconsistent corporate naming, missing sameAs profiles, or ambiguous descriptions reduce model confidence.",
    whatItHelps: [
      "Stating organization identity and executive relationships consistently",
      "Disambiguating brand entities from similarly named products",
    ],
  },
  {
    id: "rankly-ai-discoverability-checklist",
    title: "AI-Discoverability Checklist",
    source: "Rankly",
    description:
      "A practical checklist covering technical prerequisites for AI bot access, content parseability, and citation attribution.",
    url: "/resources/geo/ai-discoverability-checklist",
    category: "geo",
    type: "Checklist",
    trust: "FIRST-PARTY",
    freeStatus: "Free",
    official: false,
    mark: "rankly",
    tags: ["generative", "checklist", "attribution", "geo", "ai"],
    whyItMatters:
      "Walks through the concrete technical steps required for AI crawlers to access, parse, and attribute your content.",
    whatItHelps: [
      "Verifying robots.txt directives for AI user-agents",
      "Ensuring clean semantic DOM rendering for RAG chunk extractors",
    ],
  },

  /* ── 4. Web Performance & Core Web Vitals ─────────────────────────── */
  {
    id: "pagespeed-insights",
    title: "Google PageSpeed Insights",
    source: "Google",
    description:
      "Real-world Chrome User Experience Report (CrUX) field data and Lighthouse lab diagnostics for measuring Core Web Vitals.",
    url: "https://pagespeed.web.dev/",
    category: "performance",
    type: "Free tool",
    trust: "TOOL",
    freeStatus: "Free",
    official: true,
    mark: "chrome",
    tags: ["core web vitals", "speed", "diagnostics", "performance", "tools"],
    whyItMatters:
      "Combines real-user field measurements with actionable lab audits, showing both actual user experience and fixable bottlenecks.",
    whatItHelps: [
      "Measuring LCP (Largest Contentful Paint), INP (Interaction to Next Paint), and CLS (Cumulative Layout Shift)",
      "Prioritizing performance fixes by measured user impact",
    ],
  },
  {
    id: "lighthouse",
    title: "Chrome DevTools Lighthouse",
    source: "Chrome DevTools",
    description:
      "Open-source automated auditing tool for performance, accessibility, progressive web apps, SEO, and developer best practices.",
    url: "https://developer.chrome.com/docs/lighthouse/overview",
    category: "performance",
    type: "Free tool",
    trust: "TOOL",
    freeStatus: "Free",
    official: true,
    mark: "chrome",
    tags: ["audits", "ci", "quality", "performance", "tools", "accessibility"],
    whyItMatters:
      "Built directly into Chromium and CLI toolchains, Lighthouse provides reproducible, in-depth diagnostic audits for local and staging builds.",
    whatItHelps: [
      "Running automated audits locally or in CI/CD build pipelines",
      "Identifying render-blocking resources and unoptimized assets",
    ],
  },
  {
    id: "core-web-vitals",
    title: "web.dev — Core Web Vitals",
    source: "web.dev (Google)",
    description:
      "Google's official metric definitions and measurement thresholds for Largest Contentful Paint, Interaction to Next Paint, and Cumulative Layout Shift.",
    url: "https://web.dev/articles/vitals",
    category: "performance",
    type: "Reference",
    trust: "OFFICIAL",
    freeStatus: "Free",
    official: true,
    mark: "chrome",
    tags: ["lcp", "inp", "cls", "performance", "web vitals"],
    whyItMatters:
      "Understanding exact metric definitions prevents wasted engineering effort on vanity optimizations.",
    whatItHelps: [
      "Learning how Google measures loading, interactivity, and visual stability",
      "Targeting the exact metric thresholds required for good page experience scores",
    ],
  },
  {
    id: "webdev-learn",
    title: "web.dev — Learn Web Development & Performance",
    source: "web.dev (Google)",
    description:
      "Comprehensive educational courses on semantic HTML, CSS architecture, JavaScript performance, and responsive design from the Chrome team.",
    url: "https://web.dev/learn",
    category: "performance",
    type: "Reference",
    trust: "EDUCATIONAL",
    freeStatus: "Free",
    official: true,
    mark: "chrome",
    tags: ["html", "css", "best practices", "performance", "education"],
    whyItMatters:
      "Provides structured, modern engineering courses on front-end performance fundamentals directly from Chrome engineers.",
    whatItHelps: [
      "Mastering modern asset loading, caching, and rendering strategies",
      "Building resilient web pages that load quickly across global networks",
    ],
  },

  /* ── 5. Web Accessibility (A11y) ──────────────────────────────────── */
  {
    id: "wave-tool",
    title: "WAVE Web Accessibility Evaluation Tool",
    source: "WebAIM",
    description:
      "Visual accessibility assessment suite that overlays contrast errors, missing alt tags, and structural heading issues directly on your live page.",
    url: "https://wave.webaim.org/",
    category: "accessibility",
    type: "Free tool",
    trust: "TOOL",
    freeStatus: "Free tier",
    official: false,
    mark: "wave",
    tags: ["a11y", "evaluation", "contrast", "accessibility", "tools"],
    whyItMatters:
      "Visual in-context error overlays make accessibility regressions immediately understandable for engineering and design teams.",
    whatItHelps: [
      "Auditing heading levels, contrast ratios, and form labels in place",
      "Evaluating authenticated pages via the free browser extension",
    ],
  },
  {
    id: "wai-intro-accessibility",
    title: "W3C WAI — Introduction to Web Accessibility",
    source: "W3C WAI",
    description:
      "The foundational orientation to digital accessibility: principles, user needs, and the business rationale for accessible web development.",
    url: "https://www.w3.org/WAI/fundamentals/accessibility-intro/",
    category: "accessibility",
    type: "Reference",
    trust: "OFFICIAL",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["a11y", "fundamentals", "standards", "accessibility", "w3c"],
    whyItMatters:
      "Accessible structure and machine-readable semantics are two sides of the same coin — both improve human and automated understanding.",
    whatItHelps: [
      "Establishing universal accessibility standards across technical teams",
      "Understanding how assistive technologies interact with semantic web trees",
    ],
  },
  {
    id: "wcag-22",
    title: "W3C Web Content Accessibility Guidelines (WCAG 2.2)",
    source: "W3C",
    description:
      "The internationally recognized technical standard for web accessibility, defining Level A, AA, and AAA success criteria.",
    url: "https://www.w3.org/TR/WCAG22/",
    category: "accessibility",
    type: "Standard",
    trust: "STANDARD",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["wcag", "standard", "compliance", "accessibility", "w3c"],
    whyItMatters:
      "The authoritative benchmark referenced in legal compliance, enterprise audits, and public procurement standards globally.",
    whatItHelps: [
      "Mapping compliance requirements to concrete technical criteria",
      "Evaluating focus management, color contrast, and keyboard navigation",
    ],
  },
  {
    id: "mdn-accessibility",
    title: "MDN Web Docs — Learn Accessibility",
    source: "MDN Web Docs",
    description:
      "Practical, developer-focused guide covering semantic HTML, ARIA patterns, keyboard navigation, and accessible CSS.",
    url: "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Accessibility",
    category: "accessibility",
    type: "Reference",
    trust: "EDUCATIONAL",
    freeStatus: "Free",
    official: false,
    mark: "mdn",
    tags: ["aria", "semantics", "keyboard", "accessibility", "mdn"],
    whyItMatters:
      "Translates formal W3C accessibility specifications into practical code patterns developers can implement daily.",
    whatItHelps: [
      "Writing accessible interactive components with proper ARIA attributes",
      "Testing keyboard navigation flow and screen reader announcements",
    ],
  },

  /* ── 6. Educational Video Resources ───────────────────────────────── */
  {
    id: "google-js-seo-video",
    title: "How Google Search Indexes JavaScript Sites — JavaScript SEO",
    source: "Google Search Central",
    description:
      "Official video tutorial explaining the Googlebot crawling, rendering (WRS), and indexing lifecycle for client-side JavaScript applications.",
    url: "https://www.youtube.com/watch?v=LXF8bM4g-J4",
    category: "videos",
    type: "Video",
    trust: "VIDEO",
    freeStatus: "Free",
    official: true,
    mark: "youtube",
    tags: ["javascript", "rendering", "crawling", "seo", "videos", "google"],
    whyItMatters:
      "Explains the two-wave indexing architecture Googlebot uses for JavaScript rendering, helping developers diagnose hydration and SSR issues.",
    whatItHelps: [
      "Understanding client-side vs server-side rendering trade-offs for SEO",
      "Fixing render-blocking scripts and missing metadata in Single Page Apps",
    ],
    featuredOrder: 6,
  },
  {
    id: "moz-technical-seo-recommendation-video",
    title: "How to Make a Technical SEO Recommendation — Whiteboard Friday",
    source: "Moz",
    description:
      "Educational Whiteboard Friday session on framing, prioritizing, and communicating technical SEO recommendations to engineering teams.",
    url: "https://www.youtube.com/watch?v=yiw1Up3MTXY",
    category: "videos",
    type: "Video",
    trust: "VIDEO",
    freeStatus: "Free",
    official: false,
    mark: "moz",
    tags: ["technical seo", "prioritization", "workflow", "videos", "education"],
    whyItMatters:
      "Technical audits are only effective if engineering teams can prioritize and execute the fixes. This video teaches actionable communication.",
    whatItHelps: [
      "Structuring technical audit findings with clear business impact",
      "Collaborating effectively with developers on core infrastructure fixes",
    ],
  },
  {
    id: "w3c-intro-accessibility-video",
    title: "W3C Video Introduction to Web Accessibility & Standards",
    source: "W3C WAI",
    description:
      "Official W3C video overview exploring how accessibility standards improve web experiences for diverse users and automated systems.",
    url: "https://www.w3.org/WAI/videos/standards-and-benefits/",
    category: "videos",
    type: "Video",
    trust: "VIDEO",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["accessibility", "standards", "videos", "w3c", "education"],
    whyItMatters:
      "A concise, visual introduction to why semantic standards and accessible web design matter for both people and technology.",
    whatItHelps: [
      "Onboarding team members to web accessibility principles",
      "Connecting digital accessibility to broader web quality standards",
    ],
  },
];

/** The curated START HERE entries (1–6), in strict presentation order. */
export const START_HERE: LibraryResource[] = RESOURCE_LIBRARY.filter(
  (r): r is LibraryResource & { featuredOrder: number } =>
    typeof r.featuredOrder === "number"
).sort((a, b) => a.featuredOrder - b.featuredOrder);

/** Detail-page URL for a library entry (external entries get their own page). */
export function libraryHref(r: Pick<LibraryResource, "id">): string {
  return `/resources/library/${r.id}`;
}

/** Pure filter used by the explorer: category tab + case-insensitive query. */
export function filterLibrary(
  resources: LibraryResource[],
  category: LibraryCategory | "all",
  query: string
): LibraryResource[] {
  const q = query.trim().toLowerCase();
  return resources.filter((r) => {
    // Category match
    if (category !== "all") {
      if (category === "tools") {
        const isTool = r.category === "tools" || r.type === "Free tool" || r.trust === "TOOL" || r.tags.includes("tools");
        if (!isTool) return false;
      } else if (category === "videos") {
        const isVideo = r.category === "videos" || r.type === "Video" || r.trust === "VIDEO" || r.url.includes("youtube.com") || r.tags.includes("videos");
        if (!isVideo) return false;
      } else if (category === "structured-data") {
        const isStructuredData =
          r.category === "structured-data" ||
          r.tags.includes("structured data") ||
          r.tags.includes("schema") ||
          r.tags.includes("json-ld") ||
          r.id.includes("schema") ||
          r.id.includes("rich-results");
        if (!isStructuredData) return false;
      } else if (r.category !== category) {
        return false;
      }
    }

    if (!q) return true;
    return (
      r.title.toLowerCase().includes(q) ||
      r.source.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q) ||
      r.type.toLowerCase().includes(q) ||
      r.trust.toLowerCase().includes(q) ||
      r.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
}

export function getLibraryResource(id: string): LibraryResource | null {
  return RESOURCE_LIBRARY.find((r) => r.id === id) ?? null;
}

/** Related entries: same category first, then the rest, excluding self. */
export function relatedResources(r: LibraryResource, n = 3): LibraryResource[] {
  const sameCategory = RESOURCE_LIBRARY.filter(
    (x) => x.id !== r.id && x.category === r.category
  );
  const rest = RESOURCE_LIBRARY.filter(
    (x) => x.id !== r.id && x.category !== r.category
  );
  return [...sameCategory, ...rest].slice(0, n);
}
