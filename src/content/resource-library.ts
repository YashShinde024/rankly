/**
 * RANKLY RESOURCE LIBRARY — a small, highly curated collection of trustworthy
 * free resources for Search, Answers, AI visibility, technical quality and
 * website improvement.
 *
 * Curation rules (enforced by tests):
 *  - every entry is real, official or authoritative, and reachable at its URL;
 *  - freeStatus is honest: "Free" only when fully free, "Free tier" otherwise;
 *  - `official: true` only when published by the platform/standards body itself;
 *  - descriptions are original summaries (never copied third-party content);
 *  - no duplicates, no invented resources, no runtime fetching.
 */

export type LibraryCategory =
  | "seo"
  | "aeo"
  | "geo"
  | "performance"
  | "accessibility";

export type LibraryType =
  | "Free tool"
  | "Official guide"
  | "Guide"
  | "Standard"
  | "Reference"
  | "Checklist";

export interface LibraryResource {
  id: string;
  title: string;
  /** Publisher shown as the source line. */
  source: string;
  description: string;
  url: string;
  category: LibraryCategory;
  type: LibraryType;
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
    | "nyxen";
  tags: string[];
  /** Original Rankly framing for the detail page. */
  whyItMatters: string;
  whatItHelps: string[];
  /** Featured START HERE ordering (1–4). */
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
  { id: "performance", label: "Performance" },
  { id: "accessibility", label: "Accessibility" },
];

export const RESOURCE_LIBRARY: LibraryResource[] = [
  /* ── SEO / Search ─────────────────────────────────────────────────── */
  {
    id: "google-search-central",
    title: "Google Search Central",
    source: "Google",
    description:
      "The complete official reference for how Google discovers, renders, indexes and surfaces websites.",
    url: "https://developers.google.com/search",
    category: "seo",
    type: "Reference",
    freeStatus: "Free",
    official: true,
    mark: "google-search",
    tags: ["documentation", "guidelines", "search"],
    whyItMatters:
      "When you want to know how Google treats a topic, this is the primary source — everything else paraphrases it.",
    whatItHelps: [
      "Understanding crawling, indexing and ranking fundamentals",
      "Following official guidelines before acting on third-party advice",
    ],
    featuredOrder: 1,
  },
  {
    id: "google-seo-starter-guide",
    title: "SEO Starter Guide",
    source: "Google Search Central",
    description:
      "Google's own beginner walkthrough of how search works and the basics of showing up in results.",
    url: "https://developers.google.com/search/docs/fundamentals/seo-starter-guide",
    category: "seo",
    type: "Official guide",
    freeStatus: "Free",
    official: true,
    mark: "google-search",
    tags: ["fundamentals", "beginner", "on-page"],
    whyItMatters:
      "It covers the foundations without vendor bias, which makes it the cleanest first read on search visibility.",
    whatItHelps: [
      "Getting the vocabulary and mental model of how search works",
      "Setting up titles, descriptions, structure and sitemaps correctly",
    ],
  },
  {
    id: "google-search-console",
    title: "Google Search Console",
    source: "Google",
    description:
      "See how Google crawls, indexes and serves your website — including the queries people actually used.",
    url: "https://search.google.com/search-console",
    category: "seo",
    type: "Free tool",
    freeStatus: "Free",
    official: true,
    mark: "search-console",
    tags: ["monitoring", "indexing", "queries"],
    whyItMatters:
      "It is measurement from the source itself: indexing problems and query data you cannot get anywhere else.",
    whatItHelps: [
      "Spotting indexing errors and submitting sitemaps",
      "Tracking which queries bring impressions and clicks",
    ],
    featuredOrder: 2,
  },
  {
    id: "bing-webmaster-tools",
    title: "Bing Webmaster Tools",
    source: "Bing",
    description:
      "Indexing, keyword and site-health reporting for Bing, including its AI-powered search surfaces.",
    url: "https://www.bing.com/webmasters",
    category: "seo",
    type: "Free tool",
    freeStatus: "Free",
    official: true,
    mark: "bing",
    tags: ["monitoring", "bing", "indexing"],
    whyItMatters:
      "Bing feeds several AI answer experiences, so its webmaster signals matter beyond Bing search itself.",
    whatItHelps: [
      "Verifying how Bing crawlers see your site",
      "Importing sites managed in Search Console for quick setup",
    ],
  },
  {
    id: "robots-exclusion-rfc9309",
    title: "Robots Exclusion Protocol (RFC 9309)",
    source: "IETF",
    description:
      "The actual internet standard defining robots.txt — what directives mean and how crawlers must treat them.",
    url: "https://www.rfc-editor.org/rfc/rfc9309.html",
    category: "seo",
    type: "Standard",
    freeStatus: "Free",
    official: false,
    mark: "w3c",
    tags: ["robots.txt", "standard", "crawling"],
    whyItMatters:
      "Reading the specification clears up most robots.txt misconceptions faster than any second-hand summary.",
    whatItHelps: [
      "Writing correct crawl directives for search and AI bots",
      "Understanding precedence, grouping and matching rules",
    ],
  },
  {
    id: "w3c-nu-html-checker",
    title: "Nu HTML Checker",
    source: "W3C",
    description:
      "Validate your markup against the HTML standard — malformed HTML degrades every downstream parser of your pages.",
    url: "https://validator.w3.org/nu/",
    category: "seo",
    type: "Free tool",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["html", "validation", "markup"],
    whyItMatters:
      "Valid markup is the quiet baseline: crawlers, assistive tech and AI parsers all depend on well-formed structure.",
    whatItHelps: [
      "Catching unclosed tags, invalid nesting and obsolete attributes",
      "Keeping templates honest after refactors",
    ],
  },

  /* ── AEO / Answers ────────────────────────────────────────────────── */
  {
    id: "schema-org",
    title: "Schema.org",
    source: "Schema.org",
    description:
      "The shared structured-data vocabulary used by search engines and answer systems to understand page content.",
    url: "https://schema.org/",
    category: "aeo",
    type: "Standard",
    freeStatus: "Free",
    official: true,
    mark: "schema",
    tags: ["structured data", "vocabulary", "schema"],
    whyItMatters:
      "Every honest schema implementation starts here — the vocabulary defines what you can truthfully state about a page.",
    whatItHelps: [
      "Choosing correct schema types for your content",
      "Reading property definitions and expected value formats",
    ],
  },
  {
    id: "google-rich-results-test",
    title: "Rich Results Test",
    source: "Google",
    description:
      "Validate your structured data against Google's own parsers and preview eligible rich results.",
    url: "https://search.google.com/test/rich-results",
    category: "aeo",
    type: "Free tool",
    freeStatus: "Free",
    official: true,
    mark: "search-console",
    tags: ["validation", "testing", "rich results"],
    whyItMatters:
      "Structured data that fails validation silently forfeits rich results — this catches errors before they ship.",
    whatItHelps: [
      "Testing live URLs or code snippets against Google's parser",
      "Seeing which rich result features a page qualifies for",
    ],
    featuredOrder: 3,
  },
  {
    id: "google-structured-data-guidelines",
    title: "Structured Data Guidelines",
    source: "Google Search Central",
    description:
      "Google's official documentation on implementing structured data and staying eligible for rich results.",
    url: "https://developers.google.com/search/docs/appearance/structured-data",
    category: "aeo",
    type: "Official guide",
    freeStatus: "Free",
    official: true,
    mark: "google-search",
    tags: ["schema", "guidelines", "json-ld"],
    whyItMatters:
      "Eligibility rules change; the official guideline page is where those rules are stated authoritatively.",
    whatItHelps: [
      "Implementing supported structured data types correctly",
      "Avoiding markup practices that void rich-result eligibility",
    ],
  },
  {
    id: "json-ld-spec",
    title: "JSON-LD 1.1",
    source: "W3C",
    description:
      "The linked-data specification behind modern structured data — the syntax search engines prefer.",
    url: "https://www.w3.org/TR/json-ld11/",
    category: "aeo",
    type: "Standard",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["json-ld", "standard", "linked data"],
    whyItMatters:
      "Knowing the syntax makes template-level schema maintainable instead of copy-pasted cargo cult.",
    whatItHelps: [
      "Understanding @context, @type and graph structures",
      "Debugging malformed JSON-LD blocks quickly",
    ],
  },
  {
    id: "google-helpful-content",
    title: "Creating Helpful, People-First Content",
    source: "Google Search Central",
    description:
      "Google's own guidance on what makes content useful and reliable — the closest official answer-readiness philosophy.",
    url: "https://developers.google.com/search/docs/fundamentals/creating-helpful-content",
    category: "aeo",
    type: "Reference",
    freeStatus: "Free",
    official: true,
    mark: "google-search",
    tags: ["content quality", "people-first", "eeat"],
    whyItMatters:
      "Answer engines extract content that demonstrates genuine usefulness; this document defines that bar.",
    whatItHelps: [
      "Self-assessing content against official quality questions",
      "Aligning editorial standards with how success is evaluated",
    ],
  },

  /* ── GEO / Generative ─────────────────────────────────────────────── */
  {
    id: "google-ai-features",
    title: "AI Features and Your Website",
    source: "Google Search Central",
    description:
      "How Google's AI-powered search experiences interact with websites, including crawler controls for inclusion.",
    url: "https://developers.google.com/search/docs/appearance/ai-features",
    category: "geo",
    type: "Official guide",
    freeStatus: "Free",
    official: true,
    mark: "google-search",
    tags: ["ai overviews", "crawlers", "policy"],
    whyItMatters:
      "This is the official statement on how AI Overviews select and surface content — and how to opt in or out precisely.",
    whatItHelps: [
      "Configuring crawler directives for AI experiences deliberately",
      "Understanding what makes content citable in AI answers",
    ],
  },
  {
    id: "rankly-ai-discoverability-checklist",
    title: "AI-Discoverability Checklist",
    source: "Rankly",
    description:
      "Rankly's practical checks for whether AI systems can access, parse and attribute your content.",
    url: "/resources/geo/ai-discoverability-checklist",
    category: "geo",
    type: "Checklist",
    freeStatus: "Free",
    official: false,
    mark: "rankly",
    tags: ["generative", "checklist", "attribution"],
    whyItMatters:
      "Generative engines must fetch, render and trust your pages before citing them; this walks through each prerequisite.",
    whatItHelps: [
      "Auditing access, parseability and attribution readiness",
      "Fixing mechanical blockers before writing new content",
    ],
  },
  {
    id: "rankly-entity-clarity-guide",
    title: "Entity Clarity Guide",
    source: "Rankly",
    description:
      "Make it unambiguous who you are and what you offer, so AI systems describe you accurately.",
    url: "/resources/geo/entity-clarity-guide",
    category: "geo",
    type: "Guide",
    freeStatus: "Free",
    official: false,
    mark: "rankly",
    tags: ["entities", "brand", "consistency"],
    whyItMatters:
      "Models reason over entities; inconsistent naming and facts across the web reduce their confidence in describing you.",
    whatItHelps: [
      "Stating identity and relationships consistently everywhere",
      "Disambiguating your brand from similar names",
    ],
  },
  {
    id: "nyxen-seo-geo-aeo-visibility-triad",
    title: "SEO, GEO & AEO: The Triad of Modern Website Visibility in the AI Era",
    source: "Nyxen",
    description:
      "A deep dive into how classical search optimization, generative AI citations, and direct-answer extraction form a unified discoverability flywheel.",
    url: "https://nyxen.in/blog/seo-geo-aeo-modern-website-visibility",
    category: "geo",
    type: "Guide",
    freeStatus: "Free",
    official: true,
    mark: "nyxen",
    tags: ["geo", "aeo", "seo", "ai visibility", "citations", "rag"],
    whyItMatters:
      "Explains why website discoverability now spans three concurrent paradigms — traditional ranking, generative AI synthesis, and direct answer extraction.",
    whatItHelps: [
      "Understanding how SEO, GEO, and AEO reinforce one another",
      "Structuring content for LLM retrieval and direct snippet extraction",
      "Building a complete modern visibility roadmap for the AI search era",
    ],
  },

  /* ── Performance ──────────────────────────────────────────────────── */
  {
    id: "pagespeed-insights",
    title: "PageSpeed Insights",
    source: "Google",
    description:
      "Real-user field data and lab diagnostics for any URL — the Core Web Vitals numbers behind speed signals.",
    url: "https://pagespeed.web.dev/",
    category: "performance",
    type: "Free tool",
    freeStatus: "Free",
    official: true,
    mark: "chrome",
    tags: ["core web vitals", "speed", "diagnostics"],
    whyItMatters:
      "It combines real-world user measurements with lab audits, so you see both actual experience and fixable causes.",
    whatItHelps: [
      "Measuring LCP, INP and CLS for any public URL",
      "Prioritizing performance fixes by measured impact",
    ],
    featuredOrder: 4,
  },
  {
    id: "lighthouse",
    title: "Lighthouse",
    source: "Chrome DevTools",
    description:
      "Open-source auditing for performance, accessibility, SEO and best practices — built into Chrome and CI.",
    url: "https://developer.chrome.com/docs/lighthouse/overview",
    category: "performance",
    type: "Free tool",
    freeStatus: "Free",
    official: true,
    mark: "chrome",
    tags: ["audits", "ci", "quality"],
    whyItMatters:
      "Lighthouse explains WHY a page scores the way it does, with prioritized opportunities you can act on locally.",
    whatItHelps: [
      "Running detailed audits from DevTools or the CLI",
      "Wiring automated quality gates into your build pipeline",
    ],
  },
  {
    id: "core-web-vitals",
    title: "Core Web Vitals",
    source: "web.dev (Google)",
    description:
      "The official definitions of the speed and stability metrics Google uses to evaluate real-world page experience.",
    url: "https://web.dev/articles/vitals",
    category: "performance",
    type: "Reference",
    freeStatus: "Free",
    official: true,
    mark: "chrome",
    tags: ["lcp", "inp", "cls"],
    whyItMatters:
      "Optimizing blind wastes effort — these definitions tell you exactly what is measured, at what thresholds.",
    whatItHelps: [
      "Understanding LCP, INP and CLS precisely",
      "Choosing the right metric to optimize for each page type",
    ],
  },
  {
    id: "webdev-learn",
    title: "Learn Web Development",
    source: "web.dev (Google)",
    description:
      "Structured courses on semantic HTML, CSS, performance and best practices from the Chrome team.",
    url: "https://web.dev/learn",
    category: "performance",
    type: "Reference",
    freeStatus: "Free",
    official: true,
    mark: "chrome",
    tags: ["html", "css", "best practices"],
    whyItMatters:
      "Every discovery system depends on sound front-end fundamentals; this is a rigorous, free way to build them.",
    whatItHelps: [
      "Strengthening semantic HTML and accessible structure",
      "Learning performance techniques from first principles",
    ],
  },

  /* ── Accessibility ────────────────────────────────────────────────── */
  {
    id: "wave-tool",
    title: "WAVE",
    source: "WebAIM",
    description:
      "Visual accessibility evaluation — overlays errors and contrast issues directly onto your rendered page.",
    url: "https://wave.webaim.org/",
    category: "accessibility",
    type: "Free tool",
    freeStatus: "Free tier",
    official: false,
    mark: "wave",
    tags: ["a11y", "evaluation", "contrast"],
    whyItMatters:
      "Seeing accessibility failures in place makes them concrete; the browser extension evaluates authenticated pages too.",
    whatItHelps: [
      "Locating missing alt text, labels and heading problems visually",
      "Checking colour contrast in context",
    ],
  },
  {
    id: "wai-intro-accessibility",
    title: "Introduction to Web Accessibility",
    source: "W3C Web Accessibility Initiative",
    description:
      "The essential orientation: what web accessibility is, who it serves, and the business case behind it.",
    url: "https://www.w3.org/WAI/fundamentals/accessibility-intro/",
    category: "accessibility",
    type: "Reference",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["a11y", "fundamentals", "standards"],
    whyItMatters:
      "Accessible structure and machine-readable meaning are the same discipline — and both help AI interpret your site.",
    whatItHelps: [
      "Building shared vocabulary across design and engineering",
      "Making the case for accessibility work internally",
    ],
  },
  {
    id: "wcag-22",
    title: "WCAG 2.2",
    source: "W3C",
    description:
      "The Web Content Accessibility Guidelines — the standard most accessibility laws and audits reference.",
    url: "https://www.w3.org/TR/WCAG22/",
    category: "accessibility",
    type: "Standard",
    freeStatus: "Free",
    official: true,
    mark: "w3c",
    tags: ["wcag", "standard", "compliance"],
    whyItMatters:
      "When someone says 'accessible', this document is what they mean — knowing its structure demystifies audits.",
    whatItHelps: [
      "Mapping requirements to concrete success criteria",
      "Understanding A, AA and AAA conformance levels",
    ],
  },
  {
    id: "mdn-accessibility",
    title: "MDN: Accessibility",
    source: "MDN Web Docs",
    description:
      "Developer-focused guidance on building accessible websites — semantics, ARIA, keyboard and CSS considerations.",
    url: "https://developer.mozilla.org/en-US/docs/Learn/Accessibility",
    category: "accessibility",
    type: "Reference",
    freeStatus: "Free",
    official: false,
    mark: "mdn",
    tags: ["aria", "semantics", "keyboard"],
    whyItMatters:
      "MDN translates accessibility standards into the HTML, CSS and JS decisions developers make daily.",
    whatItHelps: [
      "Writing semantic markup that assistive tech understands",
      "Using ARIA correctly — and knowing when not to",
    ],
  },
];

/** The four highlighted START HERE entries, in presentation order. */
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
    if (category !== "all" && r.category !== category) return false;
    if (!q) return true;
    return (
      r.title.toLowerCase().includes(q) ||
      r.source.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q) ||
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
