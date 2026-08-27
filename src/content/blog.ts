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
    slug: "seo-vs-aeo-vs-geo-optimization",
    title: "SEO vs AEO vs GEO: What Should a Website Optimize for?",
    description:
      "A practical comparison of classical search, answer engine extraction, and generative AI discoverability — and how to build a coherent optimization strategy across all three.",
    date: "2026-08-27",
    readingMinutes: 7,
    tag: "geo",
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
        id: "understanding-the-three-paradigms",
        text: "Understanding the Three Discovery Systems",
      },
      {
        type: "p",
        text: "Each optimization discipline addresses a different mechanism in how automated systems parse and present your website's knowledge:",
      },
      {
        type: "table",
        headers: ["System", "Primary Target", "Core Mechanism", "Primary Metric"],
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
        id: "where-the-signals-overlap",
        text: "Where the Signals Overlap: The Technical Bedrock",
      },
      {
        type: "p",
        text: "It is tempting to treat SEO, AEO, and GEO as isolated strategies handled by different teams. In practice, they share a common dependency chain: no AI system can cite a page that crawler bots cannot access or parse.",
      },
      {
        type: "ul",
        items: [
          {
            strong: "Crawlability & HTML Hygiene:",
            text: "Clean semantic HTML, valid response status codes (HTTP 200), canonical consistency, and permissive robots.txt rules are mandatory across all three systems.",
          },
          {
            strong: "Semantic Heading Architecture:",
            text: "Organized H1 → H2 → H3 hierarchy helps search engines understand topical relevance while allowing answer engines and LLM parsers to chunk text into coherent sub-topics.",
          },
          {
            strong: "Structured Data Validation:",
            text: "Schema.org JSON-LD blocks (Organization, WebSite, Article, FAQPage) provide deterministic context that eliminates ambiguity for both traditional indexers and RAG pipelines.",
          },
        ],
      },
      {
        type: "h2",
        id: "what-should-you-optimize-for",
        text: "What Should Your Website Prioritize?",
      },
      {
        type: "p",
        text: "Prioritization depends on your website's primary function and how visitors seek solutions in your domain:",
      },
      {
        type: "ul",
        items: [
          {
            strong: "Informational & Editorial Sites:",
            text: "Balance classic SEO for discovery with AEO and GEO formatting. Place clear summary answers beneath question headings so both human readers and automated parsers extract the key takeaways instantly.",
          },
          {
            strong: "SaaS & Product Companies:",
            text: "Focus heavily on GEO entity clarity and structured schema. Ensure your brand name, core capabilities, integrations, and target use-cases are unambiguously defined across your homepage, documentation, and external references.",
          },
          {
            strong: "Documentation & Developer Portals:",
            text: "Emphasize AEO structure: step-by-step procedures, parameter definition tables, and concise code snippets with explicit prerequisites.",
          },
        ],
      },
      {
        type: "callout",
        title: "Deterministic Auditing",
        text: "Rather than guessing how search and AI systems evaluate your pages, run a deterministic audit to inspect your actual public signals.",
        link: { href: "/website-analyzer", label: "Open Website Analyzer →" },
      },
      {
        type: "h2",
        id: "how-to-audit-your-foundations",
        text: "How to Measure Your Current Readiness",
      },
      {
        type: "p",
        text: "Before investing in specialized content campaigns, verify that your technical foundation is sound. Check for canonical mismatches, missing or invalid schema blocks, slow server response timings, and heading gaps that prevent clean text chunking.",
      },
      {
        type: "p",
        text: "Rankly's audit suite breaks these checks into explicit, measurable findings across each domain:",
      },
      {
        type: "ul",
        items: [
          {
            strong: "Technical & On-Page SEO:",
            text: "Inspect metadata, canonical URLs, headings, image alt attributes, and crawl directives with the ",
            link: { href: "/seo-analyzer", label: "SEO Analyzer" },
          },
          {
            strong: "Question & Answer Readiness:",
            text: "Evaluate question-oriented headings and direct paragraph proximity with the ",
            link: { href: "/aeo-analyzer", label: "AEO Analyzer" },
          },
          {
            strong: "Entity Clarity & Generative Discoverability:",
            text: "Check Organization identity, schema completeness, and citation readiness with the ",
            link: { href: "/geo-analyzer", label: "GEO Analyzer" },
          },
        ],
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
    slug: "how-ai-systems-understand-websites",
    title: "How AI Systems Understand a Website: Entity, Answers and Context",
    description:
      "A deep dive into how large language models, retrieval pipelines, and answer engines transform unstructured web pages into unambiguous entities and citable knowledge.",
    date: "2026-08-27",
    readingMinutes: 6,
    tag: "aeo",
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
