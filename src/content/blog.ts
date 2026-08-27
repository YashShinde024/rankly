/**
 * Rankly Editorial Blog.
 *
 * Original educational articles covering search engines, answer systems,
 * generative AI visibility, and website technical foundations.
 */

export interface BlogParagraph {
  type: "p";
  text: string;
}

export interface BlogHeading {
  type: "h2" | "h3";
  id: string;
  text: string;
}

export interface BlogList {
  type: "ul" | "ol";
  items: Array<{
    strong?: string;
    text: string;
    link?: { href: string; label: string };
  }>;
}

export interface BlogCallout {
  type: "callout";
  title: string;
  text: string;
  link?: { href: string; label: string };
}

export interface BlogTable {
  type: "table";
  headers: string[];
  rows: string[][];
}

export type BlogBlock = BlogParagraph | BlogHeading | BlogList | BlogCallout | BlogTable;

export interface BlogPostMeta {
  slug: string;
  title: string;
  description: string;
  date: string; // ISO format (YYYY-MM-DD)
  readingMinutes: number;
  tag: "seo" | "aeo" | "geo" | "product";
  author: {
    name: string;
    role: string;
  };
}

export interface BlogPost extends BlogPostMeta {
  blocks: BlogBlock[];
  relatedAnalyzers: Array<{ href: string; label: string; description: string }>;
  relatedResources: Array<{ href: string; label: string; source: string }>;
}

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "why-we-built-rankly",
    title: "Why We Built Rankly: Rethinking Website Visibility for Search, Answers and AI",
    description:
      "The web has changed from keyword indexing to answer extraction and generative AI synthesis. Here is why we built Rankly to give builders deterministic, actionable visibility intelligence.",
    date: "2026-08-27",
    readingMinutes: 8,
    tag: "product",
    author: {
      name: "Yash Shinde",
      role: "Lead Engineer, Rankly",
    },
    blocks: [
      {
        type: "p",
        text: "For decades, website visibility followed a straightforward playbook: publish crawlable content, optimize for target keywords, build backlinks, and compete for blue links on a search results page. That paradigm still drives substantial traffic, but it is no longer the sole way users discover information on the web.",
      },
      {
        type: "p",
        text: "Today, search journeys frequently start and finish with direct answers — synthesized by Google AI Overviews, conversational assistants like ChatGPT and Claude, or interactive search engines like Perplexity. To help technical teams and content creators navigate this shift without relying on speculative hacks, Nyxen developed Rankly: a deterministic website visibility analyzer that measures how websites perform across traditional search engines, answer engines, and generative AI systems.",
      },
      {
        type: "h2",
        id: "the-limits-of-traditional-seo-tooling",
        text: "The Limits of Traditional SEO Tooling",
      },
      {
        type: "p",
        text: "Most legacy SEO tools were designed around a single assumption: Googlebot crawls your page, matches tokens in its inverted index, and ranks your URL based on backlinks and keyword density. While technical hygiene (like response codes and canonical tags) remains critical, classical tools suffer from three fundamental limitations in the modern AI era:",
      },
      {
        type: "ul",
        items: [
          {
            strong: "Opaque Heuristics & Flattery Scores:",
            text: "Many audit tools give websites inflated '90+ Health Scores' simply because pages return 200 OK, despite having completely unextractable content or missing Schema.org graphs.",
          },
          {
            strong: "Zero Answer Engine Awareness:",
            text: "Traditional crawlers ignore whether your page structures content into direct question-and-answer pairs, leaving you blind to why competitors win featured snippets or voice answers.",
          },
          {
            strong: "Absence of Generative Entity Signals:",
            text: "Legacy tools do not verify whether your entity identity (Organization, WebSite, sameAs profiles) is unambiguous to Large Language Model (LLM) Retrieval-Augmented Generation (RAG) pipelines.",
          },
        ],
      },
      {
        type: "h2",
        id: "the-triad-of-modern-visibility",
        text: "The Three Pillars of Modern Website Visibility",
      },
      {
        type: "p",
        text: "Modern discoverability requires a unified mental model spanning three distinct paradigms:",
      },
      {
        type: "table",
        headers: ["Visibility Pillar", "Target System", "Core Mechanics", "Primary Objective"],
        rows: [
          [
            "SEO (Search Engine Optimization)",
            "Web crawlers & classical search indexes (Googlebot, Bingbot)",
            "Crawlability, HTTPS, canonical consistency, metadata, sitemaps, internal links",
            "Indexation and organic search ranking",
          ],
          [
            "AEO (Answer Engine Optimization)",
            "Direct answer engines, voice assistants, featured snippets",
            "Question subheadings (H2/H3), 40–60 word answer summaries, FAQPage schema",
            "Direct extraction and zero-click answer placement",
          ],
          [
            "GEO (Generative Engine Optimization)",
            "LLM RAG pipelines, AI Overviews, generative search assistants",
            "Organization schema, sameAs links, author attribution, data tables",
            "Accurate entity comprehension and factual brand citations",
          ],
        ],
      },
      {
        type: "h2",
        id: "deterministic-scoring-and-evidence",
        text: "Deterministic Scoring vs. Speculative Guarantees",
      },
      {
        type: "p",
        text: "A core principle at Nyxen is that software tools should be honest. We designed Rankly with strict deterministic scoring rules written in TypeScript. Every point deduction traces directly to an explicit, inspectable check result in your public HTML, HTTP headers, robots.txt, or sitemap.xml.",
      },
      {
        type: "p",
        text: "When Rankly detects a foundational crawl issue — such as a missing canonical tag, invalid robots.txt directive, or noindex header — the engine applies a strict score ceiling. An optional AI layer is used exclusively to explain verified findings in plain language and prioritize fixes; it is never allowed to compute or alter raw scores.",
      },
      {
        type: "h2",
        id: "what-rankly-can-and-cannot-verify",
        text: "What Rankly Can Verify — And What We Never Claim",
      },
      {
        type: "p",
        text: "To maintain technical integrity, we are transparent about what our automated analyzer measures:",
      },
      {
        type: "ul",
        items: [
          {
            strong: "What Rankly Verifies:",
            text: "Technical crawlability, response headers, canonical consistency, robots directives, sitemaps, title and meta lengths, heading hierarchy, link topology, image alt-text, Open Graph previews, question-to-answer proximity, and Schema.org JSON-LD validity.",
          },
          {
            strong: "What Rankly Cannot Verify:",
            text: "Private Google Search Console data, real-time keyword rankings, or guaranteed AI citations in closed proprietary models (like ChatGPT, Claude, or Perplexity).",
          },
        ],
      },
      {
        type: "callout",
        title: "Test Your Website Live",
        text: "Inspect your public website across SEO, AEO, and GEO signals in under 15 seconds.",
        link: { href: "/website-analyzer", label: "Open Website Analyzer →" },
      },
      {
        type: "h2",
        id: "built-by-nyxen",
        text: "Built by Nyxen Studio",
      },
      {
        type: "p",
        text: "Rankly is built by Nyxen, a digital engineering studio focused on creating robust software tools for the modern web. We believe that when technical teams understand the exact criteria evaluated by search engines and AI systems, they can build better, more accessible web experiences.",
      },
    ],
    relatedAnalyzers: [
      {
        href: "/website-analyzer",
        label: "Website Analyzer",
        description: "Full-stack audit across SEO, AEO, and GEO signals.",
      },
      {
        href: "/seo-analyzer",
        label: "SEO Analyzer",
        description: "Inspect technical crawlability, metadata, and HTML structure.",
      },
      {
        href: "/aeo-analyzer",
        label: "AEO Analyzer",
        description: "Measure question-heading coverage and answer extraction readiness.",
      },
      {
        href: "/geo-analyzer",
        label: "GEO Analyzer",
        description: "Review entity signals, schema graphs, and generative discoverability.",
      },
    ],
    relatedResources: [
      {
        href: "/resources/library/nyxen-seo-geo-aeo-visibility-triad",
        label: "SEO, GEO & AEO: The Triad of Modern Website Visibility in the AI Era",
        source: "Nyxen",
      },
      {
        href: "/resources/seo/technical-seo-checklist",
        label: "Technical SEO Checklist",
        source: "Rankly",
      },
      {
        href: "/resources/geo/entity-clarity-guide",
        label: "Entity Clarity Guide",
        source: "Rankly",
      },
    ],
  },
  {
    slug: "seo-vs-aeo-vs-geo-guide",
    title: "SEO, AEO and GEO: A Practical Framework for Modern Website Visibility",
    description:
      "A comprehensive guide to how search engines, answer engines, and LLM RAG pipelines transform unstructured web pages into unambiguous entities and citable knowledge.",
    date: "2026-08-27",
    readingMinutes: 9,
    tag: "geo",
    author: {
      name: "Yash Shinde",
      role: "Lead Engineer, Rankly",
    },
    blocks: [
      {
        type: "p",
        text: "When a classical search bot crawls your website, its primary goal is indexing: tokenizing text, building an inverted index of keywords, following hyperlinks, and updating link graphs. When an AI answer engine or Retrieval-Augmented Generation (RAG) system reads your website, its goal is comprehension: extracting entities, verifying factual claims, and resolving relationships.",
      },
      {
        type: "p",
        text: "Understanding how search algorithms, answer engines, and LLMs process web content allows developers and technical marketers to structure pages that excel across both classical search and AI synthesis.",
      },
      {
        type: "h2",
        id: "where-aeo-fits-in-the-modern-stack",
        text: "Where AEO Fits in the Modern Web Stack",
      },
      {
        type: "p",
        text: "Many practitioners ask how Answer Engine Optimization relates to traditional SEO and Generative Engine Optimization. The three paradigms serve complementary roles:",
      },
      {
        type: "table",
        headers: ["Layer", "Role in the Web Stack", "Mechanism", "Impact on User Discovery"],
        rows: [
          [
            "SEO (Foundational Layer)",
            "Makes content discoverable",
            "Crawlability, clean URLs, canonicals, metadata, server speed",
            "Ensures search bots can fetch and index your pages.",
          ],
          [
            "AEO (Extractability Layer)",
            "Makes useful answers easy to identify",
            "Question headings, 40–60 word answer summaries, FAQPage schema",
            "Powers featured snippets, voice search, and direct conversational answers.",
          ],
          [
            "GEO (Comprehension Layer)",
            "Improves entity context and attribution",
            "Organization schema, sameAs profiles, data tables, author credits",
            "Enables AI models to corroborate facts and cite your brand accurately.",
          ],
        ],
      },
      {
        type: "h2",
        id: "foundational-seo-signals",
        text: "1. Foundational SEO: The Non-Negotiable Baseline",
      },
      {
        type: "p",
        text: "Without solid technical SEO, neither answer engines nor AI crawlers can reliably process your content. A robust foundation requires:",
      },
      {
        type: "ul",
        items: [
          {
            strong: "Strict HTTP and Canonical Health:",
            text: "Serve clean 200 OK responses over HTTPS and declare self-referential canonical tags to prevent duplicate content dilution.",
          },
          {
            strong: "Descriptive, Scannable Metadata:",
            text: "Write unique title tags (30–60 characters) and meta descriptions (120–160 characters) that accurately convey page intent.",
          },
          {
            strong: "Single H1 & Logical Hierarchy:",
            text: "Maintain exactly one <h1> tag per page followed by an orderly heading structure (H2 → H3) without skipping levels.",
          },
        ],
      },
      {
        type: "h2",
        id: "answer-ready-content-architecture",
        text: "2. Answer-Ready Content Architecture (AEO)",
      },
      {
        type: "p",
        text: "Answer Engine Optimization transforms long-form prose into machine-extractable knowledge units. To make your content answer-ready:",
      },
      {
        type: "ul",
        items: [
          {
            strong: "Question-Oriented Subheadings:",
            text: "Frame key section headings as explicit user queries (e.g., 'What is AEO?', 'How does Rankly calculate scores?').",
          },
          {
            strong: "Immediate Direct Answer Summaries:",
            text: "Place a concise, standalone summary (40–60 words) immediately beneath the heading before expanding into technical nuance or code samples.",
          },
          {
            strong: "Synchronized FAQPage Schema:",
            text: "Ensure any Schema.org FAQPage JSON-LD markup matches visible accordion text verbatim, avoiding schema drift.",
          },
        ],
      },
      {
        type: "h2",
        id: "entity-clarity-and-geo",
        text: "3. Entity Clarity and Generative Engine Optimization (GEO)",
      },
      {
        type: "p",
        text: "Large Language Models operate on vector embeddings and knowledge graphs. When an AI model answers a prompt, it looks for verifiable entities and factual corroboration:",
      },
      {
        type: "ul",
        items: [
          {
            strong: "Organization & WebSite Schema:",
            text: "Embed JSON-LD declaring your organization name, official URL, logo, and sameAs links to authoritative public profiles (GitHub, LinkedIn, X).",
          },
          {
            strong: "Structured Semantic Data Tables:",
            text: "Present comparative data in HTML <table> elements with proper <th> and <td> tags, allowing LLMs to parse tabular data without OCR errors.",
          },
          {
            strong: "Author & Publisher Attribution:",
            text: "Clearly attribute technical articles to identifiable authors and organizations, establishing expertise and accountability.",
          },
        ],
      },
      {
        type: "callout",
        title: "Audit Your Website Across All Three Layers",
        text: "Run a free check on your site's SEO fundamentals, question answer readiness, and generative entity clarity.",
        link: { href: "/website-analyzer", label: "Run Full Website Audit →" },
      },
      {
        type: "h2",
        id: "a-practical-remediation-framework",
        text: "A Practical Implementation & Prioritization Framework",
      },
      {
        type: "p",
        text: "When optimizing an existing website for modern multi-engine visibility, prioritize remediation in this sequence:",
      },
      {
        type: "ol",
        items: [
          {
            strong: "Step 1: Fix Foundational Blocker Issues",
            text: "Resolve broken canonical tags, robots.txt blocks, missing titles, and SSL errors that prevent indexing.",
          },
          {
            strong: "Step 2: Restructure Top Pages for Answer Readiness",
            text: "Identify your most visited pages, add question-shaped H2s, and write immediate 40–60 word answer summaries.",
          },
          {
            strong: "Step 3: Enrich Entity & Attribution Metadata",
            text: "Add Schema.org Organization and Article JSON-LD, link sameAs profiles, and format comparisons into semantic tables.",
          },
        ],
      },
    ],
    relatedAnalyzers: [
      {
        href: "/geo-analyzer",
        label: "GEO Analyzer",
        description: "Inspect entity clarity, schema completeness, and citation readiness.",
      },
      {
        href: "/aeo-analyzer",
        label: "AEO Analyzer",
        description: "Evaluate question heading coverage and structured answer blocks.",
      },
      {
        href: "/ai-visibility",
        label: "AI Visibility",
        description: "Understand the core concepts of generative search and entity comprehension.",
      },
    ],
    relatedResources: [
      {
        href: "/resources/geo/entity-clarity-guide",
        label: "Entity Clarity Guide",
        source: "Rankly",
      },
      {
        href: "/resources/aeo/answer-ready-content-checklist",
        label: "Answer-Ready Content Checklist",
        source: "Rankly",
      },
      {
        href: "/resources/library/nyxen-seo-geo-aeo-visibility-triad",
        label: "SEO, GEO & AEO: The Triad of Modern Website Visibility in the AI Era",
        source: "Nyxen",
      },
    ],
  },
];

export function getBlogPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((p) => p.slug === slug);
}
