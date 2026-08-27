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
    title: "Why We Built Rankly: Rethinking Website Visibility for Search, Answers, and AI",
    description:
      "The web has changed from simple keyword indexing to complex answer extraction and generative AI synthesis. Here is why we built Rankly to give builders deterministic, actionable visibility intelligence.",
    date: "2026-08-27",
    readingMinutes: 7,
    tag: "product",
    author: {
      name: "Yash Shinde",
      role: "Lead Engineer, Rankly",
    },
    blocks: [
      {
        type: "p",
        text: "For decades, website visibility followed a straightforward playbook: publish crawlable content, optimize for relevant keyword phrases, earn backlinks, and compete for one of ten organic slots on a search results page. That paradigm still drives significant traffic, but it is no longer the sole way people discover information on the web.",
      },
      {
        type: "p",
        text: "Today, search journeys increasingly start and finish with direct answers — synthesized by AI Overviews, delivered via conversational interfaces like ChatGPT and Claude, or summarized directly in Perplexity. To navigate this landscape without chasing ephemeral hacks, web builders need a clear mental model of how traditional SEO, Answer Engine Optimization (AEO), and Generative Engine Optimization (GEO) interact.",
      },
      {
        type: "h2",
        id: "the-shift-to-multi-engine-visibility",
        text: "The Shift to Multi-Engine Visibility",
      },
      {
        type: "p",
        text: "Modern web discoverability spans three distinct paradigms that every production website must address simultaneously:",
      },
      {
        type: "table",
        headers: ["Paradigm", "Target System", "Key Mechanics", "Primary Metric"],
        rows: [
          [
            "SEO (Search Engine Optimization)",
            "Web crawlers & search indexes (Googlebot, Bingbot)",
            "Crawlability, metadata, internal link topology, site performance, backlink authority",
            "Organic rankings, impressions, and click-throughs",
          ],
          [
            "AEO (Answer Engine Optimization)",
            "Direct answer engines, voice assistants, & featured snippets",
            "Structured JSON-LD schema, question-to-answer heading proximity, concise 40–60 word answer units",
            "Snippet extraction, zero-click answer placement, voice citations",
          ],
          [
            "GEO (Generative Engine Optimization)",
            "LLM RAG context windows, AI Overviews, & generative assistants",
            "Entity disambiguation, semantic corroboration, quotable facts, data tables, public attribution",
            "Inclusion in synthesized answers, brand citation frequency, reference links",
          ],
        ],
      },
      {
        type: "h2",
        id: "why-deterministic-auditing-matters",
        text: "Why Deterministic Auditing Matters",
      },
      {
        type: "p",
        text: "Most SEO tools provide bloated scores based on black-box heuristics or promise guaranteed ranking positions. We built Rankly with a different philosophy: strict deterministic scoring rules, immutable evidence-based findings, and zero false claims.",
      },
      {
        type: "ul",
        items: [
          {
            strong: "Zero Speculative Claims:",
            text: "Rankly measures what is verifiably present in your public DOM, headers, and robots/sitemap directives.",
          },
          {
            strong: "Three-Pillar Analysis:",
            text: "Every audit breaks findings into SEO, AEO, and GEO pillars so engineering and marketing teams know exactly which layer to fix.",
          },
          {
            strong: "Actionable Fixes with Code Snippets:",
            text: "Findings include precise remediation instructions, expected vs actual values, and code examples for Schema.org JSON-LD.",
          },
        ],
      },
      {
        type: "callout",
        title: "Test Your Website Live",
        text: "Inspect your website across SEO, AEO, and GEO signals in under 15 seconds.",
        link: { href: "/website-analyzer", label: "Open Website Analyzer →" },
      },
      {
        type: "h2",
        id: "the-road-ahead",
        text: "The Road Ahead for Modern Web Discovery",
      },
      {
        type: "p",
        text: "As generative search engines evolve, the websites that win will be those that provide clear, unambiguous, machine-readable facts and high-quality human answers. Rankly is designed to be the single source of truth for your technical visibility stack.",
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
    title: "SEO vs AEO vs GEO: A Practical Guide to Modern Website Visibility",
    description:
      "A deep dive into how classical search engines, answer engines, and LLM RAG pipelines transform unstructured web pages into unambiguous entities and citable knowledge.",
    date: "2026-08-27",
    readingMinutes: 8,
    tag: "geo",
    author: {
      name: "Yash Shinde",
      role: "Lead Engineer, Rankly",
    },
    blocks: [
      {
        type: "p",
        text: "When a traditional search bot crawls your website, its primary objective is indexing: tokenizing text, building an inverted index of keywords, following hyperlinks, and calculating PageRank graph scores. When an AI system or Retrieval-Augmented Generation (RAG) pipeline reads your website, its objective is comprehension: parsing entities, resolving relationships, and extracting self-contained factual statements.",
      },
      {
        type: "p",
        text: "Understanding how AI models ingest and reason over web content allows developers and technical writers to build pages that are accurately represented, cited, and referenced across modern search engines and AI assistants.",
      },
      {
        type: "h2",
        id: "entity-clarity-and-disambiguation",
        text: "1. Entity Clarity: Giving Machines an Unambiguous Identity",
      },
      {
        type: "p",
        text: "Large language models organize knowledge into concepts and entities rather than isolated URLs. If your website refers to your company, software, or founders inconsistently across pages, automated systems struggle to establish confident knowledge graph nodes.",
      },
      {
        type: "ul",
        items: [
          {
            strong: "Consistent Naming & Descriptors:",
            text: "Use uniform brand names and concise category definitions across your page titles, meta descriptions, footer identity blocks, and Open Graph tags.",
          },
          {
            strong: "Organization & WebSite Schema:",
            text: "Declare Schema.org JSON-LD blocks with accurate name, url, logo, and sameAs links to official profiles (e.g., GitHub, X, LinkedIn, Wikipedia) to help models corroborate your identity.",
          },
          {
            strong: "Canonical Coherence:",
            text: "Ensure canonical tags resolve to the exact preferred hostname to avoid splitting entity signals across multiple URL variants.",
          },
        ],
      },
      {
        type: "h2",
        id: "answer-ready-content-architecture",
        text: "2. Answer-Ready Content: Structuring Extractable Units",
      },
      {
        type: "p",
        text: "When users ask conversational queries (such as 'How does X authenticate users?' or 'What is the difference between Y and Z?'), AI answer engines scan candidate pages for self-contained answer blocks that can be extracted cleanly without surrounding context.",
      },
      {
        type: "ul",
        items: [
          {
            strong: "Question-Oriented Subheadings:",
            text: "Phrase H2 and H3 headings as clear natural-language questions that mirror user search intent.",
          },
          {
            strong: "Immediate 40–60 Word Summary Paragraphs:",
            text: "Place a concise, direct answer paragraph immediately beneath the heading before expanding into detailed walkthroughs or nuance.",
          },
          {
            strong: "FAQPage Structured Data Consistency:",
            text: "When including a visible FAQ section, pair it with matching FAQPage JSON-LD so answer engines can parse Question and Answer pairs deterministically.",
          },
        ],
      },
      {
        type: "h2",
        id: "structured-context-and-semantic-hierarchy",
        text: "3. Structured Context: Why Semantic HTML Still Matters",
      },
      {
        type: "p",
        text: "Modern web scraping and RAG pipelines strip away decorative CSS and JavaScript to process the underlying DOM tree. Pages that rely entirely on generic unnested <div> elements lose crucial semantic relationships.",
      },
      {
        type: "table",
        headers: ["Semantic Signal", "DOM Element / Markup", "Value for AI Ingestion"],
        rows: [
          [
            "Primary Content Boundary",
            "<main>, <article>",
            "Enables parsers to discard boilerplate navigation and footers when chunking main text.",
          ],
          [
            "Topical Hierarchy",
            "<h1> → <h2> → <h3>",
            "Preserves parent-child context when text is sliced into vector embedding chunks.",
          ],
          [
            "Structured Data Tables",
            "<table>, <thead>, <tbody>",
            "Allows LLMs to perform tabular lookups and comparisons with high precision.",
          ],
          [
            "Factual Assertions",
            "<time>, <code>, <dl>",
            "Provides unambiguous typing for dates, syntax, and key-value definitions.",
          ],
        ],
      },
      {
        type: "h2",
        id: "generative-visibility-readiness",
        text: "4. Generative Visibility Readiness (GEO)",
      },
      {
        type: "p",
        text: "Generative Engine Optimization is not about 'tricking' an AI model into mentioning a brand. It is the discipline of making your proprietary data, technical methodologies, and research findings quotable and verifiable.",
      },
      {
        type: "p",
        text: "When an LLM synthesizes an answer for a user prompt, it prioritizes sources that state facts clearly, provide unambiguous definitions, and maintain clean public accessibility.",
      },
      {
        type: "callout",
        title: "Inspect Your Entity & AI Signals",
        text: "Run a free check on your site's schema structure, question coverage, and generative discoverability signals.",
        link: { href: "/ai-visibility", label: "Explore AI Visibility Concepts →" },
      },
      {
        type: "h2",
        id: "evaluating-your-website",
        text: "Evaluating Your Page Architecture with Rankly",
      },
      {
        type: "p",
        text: "You can measure how clearly your website exposes these structural signals by running a targeted audit on Rankly:",
      },
      {
        type: "ul",
        items: [
          {
            strong: "Generative Discoverability:",
            text: "Audit schema types, sameAs corroboration, and entity signals with the ",
            link: { href: "/geo-analyzer", label: "GEO Analyzer" },
          },
          {
            strong: "Answer Readiness:",
            text: "Check question-formatted headings and direct answer proximity with the ",
            link: { href: "/aeo-analyzer", label: "AEO Analyzer" },
          },
          {
            strong: "Educational Frameworks:",
            text: "Read more about generative search concepts on our dedicated ",
            link: { href: "/ai-visibility", label: "AI Visibility" },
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
