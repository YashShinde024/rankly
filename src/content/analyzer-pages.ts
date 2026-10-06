import type { Metadata } from "next";

export const RANKLY_SITE_URL = "https://rankly.nyxen.in";

export const ANALYZER_SLUGS = [
  "seo-analyzer",
  "aeo-analyzer",
  "geo-analyzer",
  "website-analyzer",
  "seo-audit",
  "aeo-audit",
  "geo-audit",
  "ai-visibility",
] as const;

export type AnalyzerPageSlug = (typeof ANALYZER_SLUGS)[number];

export interface AnalyzerFaq {
  question: string;
  answer: string;
}

export interface AnalyzerResourceLink {
  href: string;
  title: string;
  description: string;
}

export interface AnalyzerCheckItem {
  title: string;
  description: string;
  detail?: string;
}

export interface AnalyzerMistakeItem {
  mistake: string;
  fix: string;
}

export interface AnalyzerMethodologyItem {
  title: string;
  description: string;
}

export interface AnalyzerPage {
  slug: AnalyzerPageSlug;
  metaTitle: string;
  description: string;
  eyebrow: string;
  h1: string;
  intro: string;
  ctaLabel: string;
  definition: {
    heading: string;
    body: string;
    expanded?: string;
  };
  checksHeading: string;
  checks: AnalyzerCheckItem[];
  methodologyHeading?: string;
  methodology?: AnalyzerMethodologyItem[];
  commonMistakesHeading?: string;
  commonMistakes?: AnalyzerMistakeItem[];
  scoreHeading: string;
  scoreBody: string;
  limitsHeading: string;
  limits: string[];
  stepsHeading: string;
  steps: string[];
  resources: AnalyzerResourceLink[];
  relatedSlugs: AnalyzerPageSlug[];
  faqs: AnalyzerFaq[];
}

const SEO_RESOURCES: AnalyzerResourceLink[] = [
  {
    href: "/resources/seo/technical-seo-checklist",
    title: "Technical SEO checklist",
    description: "Review crawlability, canonical handling, server response behavior, and structural foundations.",
  },
  {
    href: "/resources/seo/metadata-checklist",
    title: "Metadata checklist",
    description: "Keep titles, descriptions, Open Graph, and social previews accurate, descriptive, and distinct.",
  },
  {
    href: "/resources/seo/structured-data-basics",
    title: "Structured data basics",
    description: "Implement Schema.org JSON-LD that accurately describes visible content without making unsupported claims.",
  },
];

const AEO_RESOURCES: AnalyzerResourceLink[] = [
  {
    href: "/resources/aeo/answer-ready-content-checklist",
    title: "Answer-ready content checklist",
    description: "Turn important user questions into direct, self-contained answer paragraphs that are easy for people and parsers to understand.",
  },
  {
    href: "/resources/aeo/faq-content-structure-guide",
    title: "FAQ & content structure guide",
    description: "Design visible FAQ sections paired with matching FAQPage structured data for deterministic parsing.",
  },
  {
    href: "/resources/aeo/question-coverage-checklist",
    title: "Question coverage checklist",
    description: "Map audience intent gaps and format subheadings as natural question-to-answer pairs.",
  },
];

const GEO_RESOURCES: AnalyzerResourceLink[] = [
  {
    href: "/resources/geo/entity-clarity-guide",
    title: "Entity clarity guide",
    description: "Make official organization names, products, sameAs links, and relationships unambiguous across the web.",
  },
  {
    href: "/resources/geo/ai-discoverability-checklist",
    title: "AI-discoverability checklist",
    description: "Audit public access, parseability, attribution foundations, and semantic hierarchy for generative engines.",
  },
  {
    href: "/resources/geo/content-context-guide",
    title: "Content context guide",
    description: "Write factual assertions and data tables that retain their full meaning when extracted by RAG pipelines.",
  },
];

export const ANALYZER_PAGES: Record<AnalyzerPageSlug, AnalyzerPage> = {
  "seo-analyzer": {
    slug: "seo-analyzer",
    metaTitle: "SEO Analyzer — Technical Website Visibility Checker | Rankly",
    description:
      "Analyze public website SEO signals including metadata, canonical tags, indexability, robots directives, sitemaps, heading hierarchy, and structured data with Rankly.",
    eyebrow: "Rankly / SEO analyzer",
    h1: "Inspect the technical SEO signals your page exposes.",
    intro:
      "Rankly is a website visibility analyzer that evaluates Search Engine Optimization (SEO), Answer Engine Optimization (AEO), and Generative Engine Optimization (GEO) signals from publicly accessible pages. Our SEO analyzer inspects the exact on-page and crawlable foundations that search engine bots like Googlebot and Bingbot rely upon.",
    ctaLabel: "Analyze SEO signals",
    definition: {
      heading: "What is an SEO analyzer?",
      body:
        "An SEO analyzer is an automated diagnostic tool that inspects the technical, structural, and metadata signals published on a public web page to evaluate its search engine crawlability and indexability.",
      expanded:
        "Rather than guessing rankings or making unverifiable promises, Rankly performs a read-only fetch of your submitted URL and evaluates explicit technical criteria: HTTP response codes, SSL/TLS transport security, robots.txt exclusions, XML sitemap presence, canonical declarations, Open Graph metadata, semantic heading depth, link topology, image alt-attributes, and Schema.org JSON-LD structured data.",
    },
    checksHeading: "What Rankly checks in an SEO analysis",
    checks: [
      {
        title: "Metadata and social previews",
        description: "Evaluates title tags (length, relevance, duplication), meta descriptions, Open Graph protocol tags, Twitter card declarations, and viewport tags.",
        detail: "Search engines and social sharing platforms rely on accurate metadata to index and summarize your page in search results.",
      },
      {
        title: "Indexability and canonical directives",
        description: "Verifies HTTP status codes, HTTPS enforcement, meta robots directives (noindex/nofollow), canonical URL alignment, robots.txt availability, and XML sitemaps.",
        detail: "Foundational crawl barriers or mismatched canonical tags prevent search engines from discovering and indexing your primary content.",
      },
      {
        title: "Page structure, headings, and links",
        description: "Checks single H1 presence, hierarchical H2/H3 subheadings, internal and external link counts, descriptive anchor text, image elements, and alt-attribute hygiene.",
        detail: "A clear heading hierarchy and descriptive anchor links help search bots understand the semantic structure of your content.",
      },
      {
        title: "Structured data and Schema.org markup",
        description: "Detects JSON-LD script blocks, parses syntax errors, and validates declared Schema.org types including Organization, WebSite, WebPage, Article, and BreadcrumbList.",
        detail: "Valid schema markup provides explicit machine-readable context that helps search engines understand your entities.",
      },
    ],
    methodologyHeading: "How an SEO analyzer differs from an SEO audit",
    methodology: [
      {
        title: "SEO Analyzer: Real-Time Signal Measurement",
        description: "An analyzer performs an instant, interactive measurement of a specific public URL, testing its live DOM, headers, and machine-readable assets to produce an objective baseline score.",
      },
      {
        title: "SEO Audit: Comprehensive Diagnostic Framework",
        description: "An audit interprets analyzer findings in context, identifying root causes, foundational ceilings, technical debt, and prioritizing high-impact remediation workflows over cosmetic tweaks.",
      },
    ],
    commonMistakesHeading: "Common technical SEO mistakes detected",
    commonMistakes: [
      {
        mistake: "Multiple H1 tags or missing primary heading",
        fix: "Ensure each page contains exactly one concise H1 heading describing the primary topic, followed by nested H2 and H3 subheadings.",
      },
      {
        mistake: "Mismatched or missing canonical tags",
        fix: "Always self-reference the canonical URL with absolute HTTPS protocol and preferred host format to prevent duplicate content issues.",
      },
      {
        mistake: "Generic anchor text ('click here', 'read more')",
        fix: "Use descriptive, contextual anchor text that explains the destination page's topic to crawlers and users.",
      },
    ],
    scoreHeading: "Deterministic scoring without artificial inflation",
    scoreBody:
      "Rankly uses a deterministic scoring engine. Every point deduction is tied to verified evidence extracted from your page. If a critical foundational signal (such as an indexability block or HTTPS failure) is detected, a score ceiling is applied to prevent an unindexable page from scoring falsely high. AI is only used to explain verified findings — never to invent scores.",
    limitsHeading: "What this SEO analysis cannot verify",
    limits: [
      "Search keyword ranking positions, impression counts, organic click-through rates, or private Google Search Console metrics.",
      "Domain-wide backlink profiles, third-party authority metrics, or full multi-thousand-page crawl topologies.",
      "Real-user Core Web Vitals field data (Rankly measures server response latency on public fetch, not Chrome UX Report field metrics).",
    ],
    stepsHeading: "How to run and act on an SEO analysis",
    steps: [
      "Submit a public canonical URL in the command bar above to initiate a read-only fetch.",
      "Review the SEO pillar score breakdown, foundational ceilings, and itemized findings with detected evidence.",
      "Fix blocking indexability and canonical issues first, then optimize metadata, heading structure, and Schema.org markup.",
    ],
    resources: SEO_RESOURCES,
    relatedSlugs: ["website-analyzer", "seo-audit", "aeo-analyzer", "geo-analyzer"],
    faqs: [
      {
        question: "What is the difference between an SEO analyzer and a ranking tracker?",
        answer:
          "An SEO analyzer evaluates technical on-page signals, crawlability directives, metadata, and structural code that you control on your website. A ranking tracker monitors third-party search engine result pages (SERPs) for external keyword positions. Rankly focuses on the technical and structural signals exposed directly by your page.",
      },
      {
        question: "Does an SEO analyzer inspect the whole domain or a single URL?",
        answer:
          "Rankly analyzes the specific public URL you submit, along with auxiliary domain-level crawl files like robots.txt and sitemap.xml. Signals such as headings, word count, internal links, images, and schema are evaluated specifically at the page level to provide precise, actionable feedback.",
      },
      {
        question: "How should I prioritize SEO findings from the report?",
        answer:
          "Prioritize foundational issues first: HTTP errors, SSL/TLS transport problems, accidental noindex tags, or canonical mismatches that prevent indexing. Next, address high-impact structural improvements such as missing title tags, weak meta descriptions, broken heading hierarchies, and missing Schema.org markup.",
      },
    ],
  },

  "aeo-analyzer": {
    slug: "aeo-analyzer",
    metaTitle: "AEO Analyzer — Answer Engine Optimization & Question Readiness Checker | Rankly",
    description:
      "Evaluate your website's answer readiness, question-to-answer structure, FAQ schema consistency, and extractability for modern answer engines with Rankly.",
    eyebrow: "Rankly / AEO analyzer",
    h1: "Evaluate your website's answer engine optimization and question readiness.",
    intro:
      "Answer Engine Optimization (AEO) is the discipline of structuring web content so that AI answer engines, featured snippets, voice assistants, and search summarizers can extract clear, accurate, and self-contained answers. Rankly's AEO analyzer measures whether your pages provide unambiguous question-to-answer pairings, answer proximity, and extractable context.",
    ctaLabel: "Analyze AEO readiness",
    definition: {
      heading: "What is Answer Engine Optimization (AEO)?",
      body:
        "Answer Engine Optimization (AEO) is the process of optimizing website content so that algorithmic answer systems—such as Google AI Overviews, Perplexity, ChatGPT search, and featured snippets—can directly identify, extract, and synthesize self-contained answers to specific user questions.",
      expanded:
        "While traditional SEO remains the foundation for search visibility, AEO is a useful content-structure lens for answer-oriented experiences. Rankly operationalizes that lens by measuring question-shaped headings, answer proximity, concise self-contained summaries, and relevant structured data such as Schema.org FAQPage or QAPage markup. The exact heuristics are Rankly's diagnostic choices, not a universal requirement imposed by every search or AI system.",
    },
    checksHeading: "What Rankly evaluates for answer readiness",
    checks: [
      {
        title: "Question-oriented heading coverage",
        description: "Identifies H2 and H3 subheadings structured as explicit natural-language questions (starting with What, Why, How, Can, Where, or ending with a question mark).",
        detail: "Clear question headings signal explicit topical intent to parsers and retrieval systems.",
      },
      {
        title: "Question-to-answer proximity and structure",
        description: "Measures whether question headings are immediately followed by substantive, self-contained answer blocks before subsequent headings.",
        detail: "Answer proximity ensures that crawlers can extract the core response without needing to parse unrelated paragraphs.",
      },
      {
        title: "Visible FAQ patterns & Schema consistency",
        description: "Detects visible FAQ accordions and lists, checks corresponding Schema.org FAQPage JSON-LD, and warns if visible FAQ content lacks matching structured data.",
        detail: "Schema and DOM consistency prevents contradictory signals between what human readers see and what machine parsers ingest.",
      },
      {
        title: "Extractable content depth & semantic hierarchy",
        description: "Evaluates paragraph length, semantic HTML tags (<main>, <article>, <dl>, <table>), and ensures factual answers retain meaning when read outside the page.",
        detail: "Self-contained prose prevents ambiguity when search engines extract and display snippets in zero-click answer cards.",
      },
    ],
    methodologyHeading: "How AEO differs from SEO and GEO",
    methodology: [
      {
        title: "SEO vs AEO: Documents vs Answers",
        description: "SEO optimizes for indexation, authority, and ranking entire pages in organic search listings. AEO optimizes for discrete answer extractability—enabling systems to lift concise, factual units directly from your page.",
      },
      {
        title: "AEO vs GEO: Direct Answers vs Knowledge Entities",
        description: "AEO focuses on question-answer relationships and snippet extraction. GEO (Generative Engine Optimization) focuses on entity disambiguation, multi-source corroboration, author attribution, and LLM training/RAG context windows.",
      },
    ],
    commonMistakesHeading: "Common AEO mistakes that harm answer extraction",
    commonMistakes: [
      {
        mistake: "Burying direct answers beneath lengthy storytelling or fluff",
        fix: "Place a clear, direct answer immediately below each question heading before adding deeper context. Rankly's current rubric uses a concise 40–60 word range as one answer-readiness heuristic; it is not a universal search-engine rule.",
      },
      {
        mistake: "FAQPage schema that does not match visible page content",
        fix: "Ensure all questions and answers declared in JSON-LD FAQPage markup exist verbatim in the visible HTML.",
      },
      {
        mistake: "Vague subheadings that hide the underlying answer topic",
        fix: "Replace generic labels like 'Overview' or 'Details' with explicit questions such as 'What is Answer Engine Optimization?' or 'How does Rankly calculate scores?'.",
      },
    ],
    scoreHeading: "Deterministic answer readiness diagnostics",
    scoreBody:
      "Rankly's AEO pillar calculates an objective answer readiness score based on detected question headings, question-to-answer proximity, paragraph density, and FAQ schema consistency. A strong AEO score confirms that your page provides machine-extractable answer units, not a guarantee that a specific AI engine will cite the page for every query.",
    limitsHeading: "What an AEO analyzer cannot promise",
    limits: [
      "Guaranteed placement in Google AI Overviews, Google Featured Snippets, ChatGPT Search, or Perplexity answers.",
      "Proprietary retrieval algorithms, internal query embeddings, or private LLM weights used by commercial AI companies.",
      "Predicting query volume or specific user search phrasing across conversational AI platforms.",
    ],
    stepsHeading: "How to optimize your content for answer engines",
    steps: [
      "Identify the core questions your target audience asks and format them as clear H2/H3 subheadings.",
      "Write a direct, self-contained answer immediately following each question heading. Where useful, keep the first summary concise; Rankly's current scoring heuristic uses roughly 40–60 words.",
      "Add Schema.org FAQPage structured data that matches the visible text and audit the URL with Rankly's AEO analyzer.",
    ],
    resources: AEO_RESOURCES,
    relatedSlugs: ["website-analyzer", "aeo-audit", "seo-analyzer", "ai-visibility"],
    faqs: [
      {
        question: "What makes content answer-ready for AEO?",
        answer:
          "Content is more answer-ready when an important question is explicitly phrased as a heading (H2/H3) and followed immediately by a concise, factual answer that stands on its own. Rankly's current rubric uses a roughly 40–60 word summary range as one measurable heuristic alongside answer proximity, semantic structure, and FAQ consistency.",
      },
      {
        question: "Does FAQPage schema improve AEO performance?",
        answer:
          "Yes, when implemented correctly. Schema.org FAQPage markup gives search engines machine-readable Question and Answer pairs. However, the schema must accurately reflect visible text on the page; mismatched or hidden schema can result in validation errors and loss of rich result eligibility.",
      },
      {
        question: "How does AEO relate to conversational AI and LLMs?",
        answer:
          "Some conversational and generative search systems use retrieval-augmented workflows to find and synthesize web content. Clear question-to-answer units, semantic headings, and self-contained passages can make relevant information easier for retrieval and extraction systems to interpret, although each platform uses its own pipeline.",
      },
      {
        question: "Can Rankly guarantee my website will appear in AI Overviews?",
        answer:
          "No tool can guarantee placement in AI Overviews or featured snippets, as retrieval decisions depend on real-time query semantics, user location, and proprietary model updates. Rankly evaluates the underlying structural and technical readiness signals that make your content extractable.",
      },
    ],
  },

  "geo-analyzer": {
    slug: "geo-analyzer",
    metaTitle: "GEO Analyzer — Generative Visibility & Entity Clarity Checker | Rankly",
    description:
      "Check entity clarity, Organization schema, sameAs links, author attribution, and structured context for generative visibility readiness with Rankly.",
    eyebrow: "Rankly / GEO analyzer",
    h1: "Check entity clarity and generative visibility readiness.",
    intro:
      "Generative Engine Optimization (GEO) is a term used for practices intended to improve how generative search and AI systems interpret a website's entities, context, and provenance. Rankly focuses on observable public signals—such as entity naming, structured data, attribution, and external profile relationships—rather than claiming to control any model's output or citation decisions.",
    ctaLabel: "Analyze GEO signals",
    definition: {
      heading: "What is Generative Engine Optimization (GEO)?",
      body:
        "Generative Engine Optimization (GEO) commonly focuses on entity clarity, structured context, factual attribution, and corroboration across a website's public presence. Rankly measures these foundations as readiness signals; a strong score does not guarantee how a particular generative system will represent or cite the entity.",
      expanded:
        "Generative systems can combine page content, structured data, retrieved sources, and other signals in platform-specific ways. A useful GEO foundation is to keep your organization name, products, founders, official profiles (sameAs links), and factual claims consistent across visible content, metadata, and Schema.org markup.",
    },
    checksHeading: "What Rankly evaluates for generative visibility readiness",
    checks: [
      {
        title: "Entity clarity and identity consistency",
        description: "Checks consistency between page titles, meta site names, Open Graph site_name, and Schema.org Organization/WebSite declarations.",
        detail: "Uniform entity naming prevents AI models from conflating your organization with unrelated businesses.",
      },
      {
        title: "Corroboration via sameAs profile links",
        description: "Inspects sameAs properties linking to official external profiles such as GitHub, X, LinkedIn, Wikipedia, and verified directories.",
        detail: "sameAs references allow knowledge graph scrapers to corroborate your entity across authoritative web nodes.",
      },
      {
        title: "Author and publisher attribution",
        description: "Verifies visible bylines, author metadata, publisher organizations, and Schema.org Person/Organization attribution markup.",
        detail: "Clear attribution and provenance give automated systems useful context about who published the information and when it was produced or updated.",
      },
      {
        title: "Structured context and semantic hierarchy",
        description: "Analyzes semantic HTML tags, data tables (<table>), definition lists (<dl>), and valid JSON-LD graph structures.",
        detail: "Well-structured tables and definitions make factual relationships easier for parsers and retrieval systems to interpret consistently.",
      },
    ],
    methodologyHeading: "Why generative visibility readiness is the honest approach",
    methodology: [
      {
        title: "Entity Disambiguation over Speculative Hacks",
        description: "Rankly measures observable public signals—Schema.org types, sameAs arrays, canonical coherence, and attribution markers—rather than making unverifiable claims about influencing black-box LLM weights.",
      },
      {
        title: "Context Preservation for Retrieval",
        description: "When retrieval systems segment web pages, clean semantic boundaries (<main>, <article>, <table>) and self-contained passages make relationships and facts easier to interpret than heavily unstructured layouts.",
      },
    ],
    commonMistakesHeading: "Common GEO and entity mistakes",
    commonMistakes: [
      {
        mistake: "Inconsistent brand naming across titles, metadata, and schema",
        fix: "Standardize your official entity name across Schema.org Organization name, meta title branding, and Open Graph site_name.",
      },
      {
        mistake: "Missing sameAs links in Organization structured data",
        fix: "Add sameAs array in JSON-LD linking to your official social profiles, GitHub organization, Crunchbase, or Wikipedia entry.",
      },
      {
        mistake: "Presenting comparative or numerical data in unstructured text",
        fix: "Use semantic HTML <table> elements with proper <thead> and <tbody> for comparative data so parsers can cleanly read tabular facts.",
      },
    ],
    scoreHeading: "Deterministic GEO scoring and evidence",
    scoreBody:
      "The GEO pillar measures verifiable public evidence of entity clarity, structured schema validity, sameAs corroboration, and semantic hierarchy. It never claims to predict or manipulate proprietary AI responses, providing an objective benchmark of your machine-readable entity foundations.",
    limitsHeading: "What Rankly's GEO analysis does not claim",
    limits: [
      "Predicting or guaranteeing citations in ChatGPT, Perplexity, Gemini, Claude, or Google AI Overviews.",
      "Direct access to private model training corpora, proprietary retrieval indices, or vector database embeddings.",
      "Guaranteeing that third-party AI assistants will always generate positive or error-free summaries about an entity.",
    ],
    stepsHeading: "How to build stronger generative visibility readiness",
    steps: [
      "Audit your primary canonical domain page with Rankly's GEO analyzer to inspect entity signals.",
      "Declare complete Organization and WebSite Schema.org JSON-LD with official sameAs profile URLs.",
      "Structure key factual claims, product specifications, and comparisons into semantic HTML tables and definition lists.",
    ],
    resources: GEO_RESOURCES,
    relatedSlugs: ["website-analyzer", "geo-audit", "ai-visibility", "aeo-analyzer"],
    faqs: [
      {
        question: "Can any tool guarantee citations in ChatGPT or Perplexity?",
        answer:
          "No. Generative AI systems use platform-specific retrieval, ranking, context, and generation processes, so no tool can guarantee a citation. You can improve the quality of your public entity signals by providing clear identifiers, legitimate sameAs links, structured data, and unambiguous factual statements.",
      },
      {
        question: "Why are sameAs links important for Generative Engine Optimization?",
        answer:
          "sameAs properties in Schema.org structured data explicitly link your website to your official external profiles (such as GitHub, LinkedIn, X, and Crunchbase). This helps knowledge graph scrapers and AI systems disambiguate your brand from similarly named entities across the web.",
      },
      {
        question: "What is the difference between AEO and GEO?",
        answer:
          "AEO (Answer Engine Optimization) focuses on structuring content into clear question-and-answer units for direct snippet extraction. GEO (Generative Engine Optimization) focuses on establishing entity identity, knowledge graph corroboration, semantic hierarchy, and attribution so AI models understand who you are and trust your context.",
      },
    ],
  },

  "website-analyzer": {
    slug: "website-analyzer",
    metaTitle: "Website Analyzer — SEO, AEO & GEO Visibility Audit | Rankly",
    description:
      "Run a comprehensive website visibility audit across SEO technical health, AEO answer engine readiness, and GEO generative AI discoverability with Rankly.",
    eyebrow: "Rankly / website analyzer",
    h1: "One comprehensive website analysis for Search, Answers, and AI visibility.",
    intro:
      "Modern web discoverability spans three concurrent discovery paradigms: traditional search engines (SEO), direct answer systems (AEO), and generative AI assistants (GEO). Rankly brings all three into one transparent, evidence-backed website audit to show you exactly how search engines, answer engines, and AI systems read your public pages.",
    ctaLabel: "Analyze website visibility",
    definition: {
      heading: "What does a modern website analyzer evaluate?",
      body:
        "A modern website analyzer evaluates how effectively a public page communicates across search engine crawlers, direct answer extractors, and generative AI retrieval pipelines.",
      expanded:
        "Rather than treating website optimization as purely a keyword ranking checklist, Rankly evaluates the complete technical and semantic stack: technical SEO health (crawlability, metadata, canonicals), AEO answer readiness (question-to-answer structures, FAQ alignment), and GEO entity clarity (Schema.org graphs, sameAs corroboration, attribution).",
    },
    checksHeading: "Three visibility pillars in a single audit",
    checks: [
      {
        title: "SEO: Search Engine Optimization foundations",
        description: "Technical crawlability, HTTP status codes, HTTPS enforcement, meta tags, canonicals, robots.txt, sitemaps, heading hierarchy, and link hygiene.",
        detail: "Ensures search engine bots like Googlebot and Bingbot can crawl, parse, and index your pages without technical barriers.",
      },
      {
        title: "AEO: Answer Engine Optimization & extractability",
        description: "Question-formatted headings, concise direct-answer blocks, answer proximity, visible FAQ patterns, and Schema.org FAQPage alignment.",
        detail: "Ensures answer engines and featured snippets can cleanly extract direct factual answers from your content.",
      },
      {
        title: "GEO: Generative Engine Optimization & entity clarity",
        description: "Organization and WebSite schema, sameAs external profile corroboration, author attribution, semantic tables, and structured context.",
        detail: "Helps large language models and RAG pipelines recognize your entity and accurately attribute factual claims.",
      },
      {
        title: "Deterministic scoring & prioritized action plan",
        description: "Transparent raw scores, foundational ceilings, confidence ratings, expected vs detected evidence, quick wins, and deep technical fixes.",
        detail: "Provides engineers and content creators with an unambiguous roadmap of what to repair first.",
      },
    ],
    methodologyHeading: "How the three visibility pillars reinforce each other",
    methodology: [
      {
        title: "1. SEO establishes public discoverability",
        description: "Without valid HTTP status, HTTPS, correct canonicals, and clean robots directives, neither search engines nor AI web crawlers can access your content.",
      },
      {
        title: "2. AEO structures extractable answers",
        description: "Once crawlers access the page, question-oriented headings and adjacent concise answers allow systems to lift exact answers for zero-click and snippet features.",
      },
      {
        title: "3. GEO connects facts to your entity",
        description: "Complete Schema.org graphs and sameAs links ensure that extracted answers are attributed accurately to your verified organization.",
      },
    ],
    commonMistakesHeading: "Common multi-pillar visibility pitfalls",
    commonMistakes: [
      {
        mistake: "Focusing solely on keywords while neglecting technical indexability",
        fix: "Fix crawl barriers, robots.txt disallows, and canonical conflicts before attempting content optimization.",
      },
      {
        mistake: "Creating hundreds of thin question pages instead of deep, structured guides",
        fix: "Consolidate related questions into authoritative pages with explicit H2/H3 question headings and direct answer summaries.",
      },
      {
        mistake: "Claiming an entity without machine-readable corroboration",
        fix: "Declare Organization JSON-LD with verified sameAs profile URLs linking to your official external profiles.",
      },
    ],
    scoreHeading: "Weighted deterministic scoring model",
    scoreBody:
      "Rankly's overall website visibility score is a weighted composite of independent deterministic pillar evaluations: SEO (technical crawlability), AEO (answer readiness), and GEO (entity clarity). Foundational issues apply strict score ceilings, ensuring that serious crawl blocks cannot be hidden behind superficial polish.",
    limitsHeading: "Honest boundaries of a public website analysis",
    limits: [
      "Analyzes the submitted public URL and publicly declared auxiliary files; does not perform private intranet crawls or crawl past login screens.",
      "Does not track private analytics, keyword search volume, conversion funnels, or user session metrics.",
      "Does not promise guaranteed ranking increases, featured snippet placements, or AI model citations.",
    ],
    stepsHeading: "How to use Rankly for your website audit",
    steps: [
      "Enter your public website URL into the analyzer bar above.",
      "Rankly checks for an eligible recent audit or performs a live, read-only fetch in under 15 seconds.",
      "Review the interactive pillar scores, inspect detected evidence, and follow the prioritized action plan.",
    ],
    resources: [SEO_RESOURCES[0], AEO_RESOURCES[0], GEO_RESOURCES[0]],
    relatedSlugs: ["seo-analyzer", "aeo-analyzer", "geo-analyzer", "ai-visibility"],
    faqs: [
      {
        question: "How does Rankly evaluate a website across SEO, AEO, and GEO?",
        answer:
          "Rankly performs a read-only fetch of the public URL, parsing the raw HTML DOM, response headers, robots.txt, XML sitemaps, and Schema.org JSON-LD scripts. It runs dozens of deterministic checks against explicit criteria and groups the findings into three transparent pillar scores.",
      },
      {
        question: "Is Rankly's analysis free to use?",
        answer:
          "Yes. Your first public website audit is completely free without requiring an account. Free registered accounts unlock saved audit history in My Reports, additional scans, and shareable report links.",
      },
      {
        question: "Does Rankly use AI to calculate the audit score?",
        answer:
          "No. All scores, deductions, ceilings, confidence ratings, and evidence assertions are calculated by deterministic TypeScript rules. AI is only used optionally to generate human-readable explanations and prioritize verified findings.",
      },
    ],
  },

  "seo-audit": {
    slug: "seo-audit",
    metaTitle: "SEO Audit — Technical Website Diagnostic & Remediation Guide | Rankly",
    description:
      "Interpret technical SEO audit findings, diagnose crawl ceilings, fix canonical conflicts, and prioritize search visibility repairs with Rankly.",
    eyebrow: "Rankly / SEO audit",
    h1: "A systematic diagnostic framework for technical SEO audits.",
    intro:
      "An effective SEO audit goes beyond generating a checklist of errors—it provides a structured methodology for diagnosing root causes, understanding foundational ceilings, and prioritizing technical repairs. Rankly's SEO audit framework helps developers and site owners resolve crawl barriers, metadata deficiencies, and structural weaknesses systematically.",
    ctaLabel: "Run an SEO audit",
    definition: {
      heading: "What is an SEO audit and how does it differ from an analyzer?",
      body:
        "An SEO audit is a comprehensive diagnostic assessment of a website's technical health, indexability, metadata accuracy, and structural hygiene, designed to establish a prioritized remediation plan.",
      expanded:
        "While an SEO analyzer measures live technical signals at a point in time, an SEO audit interprets those measurements within an architectural framework. It separates critical foundational blocks (such as HTTP errors or noindex directives) from intermediate structural optimizations and low-priority cosmetic tweaks.",
    },
    checksHeading: "Key diagnostic areas inspected in an SEO audit",
    checks: [
      {
        title: "Foundational ceilings & indexability triage",
        description: "Assesses HTTP response status codes, SSL/TLS transport certificates, meta robots noindex tags, robots.txt disallow rules, and canonical URL conflicts.",
        detail: "Foundational issues take priority because they prevent search engines from indexing the page entirely.",
      },
      {
        title: "Metadata and snippet optimization",
        description: "Reviews title tag character length and keyword relevance, meta description clarity, Open Graph social tags, and Twitter summary cards.",
        detail: "Accurate metadata improves click-through rates and ensures proper rendering across search engine result pages and social platforms.",
      },
      {
        title: "Heading hierarchy and semantic content structure",
        description: "Verifies single H1 integrity, logical H2/H3 nesting, absence of skipped heading levels, and sufficient descriptive body text.",
        detail: "Clear heading hierarchies establish topical context for crawlers and improve accessibility for screen readers.",
      },
      {
        title: "Link topology, anchors, and media accessibility",
        description: "Analyzes internal link ratios, external link destinations, descriptive anchor text hygiene, image elements, and alt-text completeness.",
        detail: "Meaningful anchor text and descriptive image alt-attributes provide contextual pathways for search crawlers.",
      },
    ],
    methodologyHeading: "The Rankly SEO audit triage methodology",
    methodology: [
      {
        title: "Phase 1: Clear Foundational Ceilings",
        description: "Resolve any server errors (5xx), client errors (4xx), insecure HTTP redirects, accidental noindex directives, or canonical URL mismatches.",
      },
      {
        title: "Phase 2: Fix High-Impact Structural Issues",
        description: "Correct missing or duplicated H1 tags, rectify missing title tags, write compelling meta descriptions, and repair broken Schema.org markup.",
      },
      {
        title: "Phase 3: Optimize Content and Anchor Signals",
        description: "Replace generic anchor text ('click here') with descriptive phrases, add missing image alt-attributes, and expand thin content sections.",
      },
    ],
    commonMistakesHeading: "Common SEO audit misinterpretations",
    commonMistakes: [
      {
        mistake: "Treating low-impact warnings with the same urgency as crawl-blocking errors",
        fix: "Always prioritize fixing foundational ceilings (indexability, HTTPS, canonicals) before spending time on minor metadata tweaks.",
      },
      {
        mistake: "Over-optimizing title tags with repetitive keyword stuffing",
        fix: "Write concise, human-readable title tags (50–60 characters) that accurately describe the page topic and end with your brand name.",
      },
    ],
    scoreHeading: "Evidence-based audit scoring and verification",
    scoreBody:
      "Rankly's SEO audit report displays raw score, ceiling caps, and final score alongside explicit expected vs detected evidence. Each finding outlines estimated engineering effort, business impact, and confidence so teams can make informed remediation decisions.",
    limitsHeading: "What an automated SEO audit cannot replace",
    limits: [
      "Human editorial review of content quality, originality, and topical relevance.",
      "Comprehensive site-wide multi-million-page log file analysis or server infrastructure audits.",
      "External competitor backlink analysis and off-page reputation research.",
    ],
    stepsHeading: "Recommended audit remediation workflow",
    steps: [
      "Run an audit on your primary canonical landing page using the command bar above.",
      "Review the prioritized findings ordered by impact, severity, and effort in the Rankly report.",
      "Implement the technical fixes in your staging environment, deploy to production, and re-audit after the 7-day domain cooldown.",
    ],
    resources: SEO_RESOURCES,
    relatedSlugs: ["seo-analyzer", "website-analyzer", "aeo-audit", "geo-audit"],
    faqs: [
      {
        question: "What should be fixed first after an SEO audit?",
        answer:
          "Start with foundational ceiling issues: HTTP status errors, missing HTTPS enforcement, accidental noindex directives, or canonical tag contradictions that block indexability. Once the page is crawlable and indexable, resolve high-impact metadata and heading hierarchy issues.",
      },
      {
        question: "Why does Rankly display both a raw score and a score ceiling?",
        answer:
          "If a website has beautiful metadata and schema but is blocked by a noindex directive or HTTP failure, its raw score might appear decent while its actual discoverability is zero. The score ceiling caps the final score to reflect this critical foundational failure honestly.",
      },
      {
        question: "How often should I run an SEO audit on my website?",
        answer:
          "We recommend running an SEO audit after any major code deployment, redesign, CMS migration, or content restructuring. For routine monitoring, a monthly audit is standard practice to catch accidental regressions.",
      },
    ],
  },

  "aeo-audit": {
    slug: "aeo-audit",
    metaTitle: "AEO Audit — Answer Engine Optimization Diagnostic Framework | Rankly",
    description:
      "Audit question-to-answer proximity, answer depth, visible FAQ consistency, and structured data alignment to maximize answer engine readiness with Rankly.",
    eyebrow: "Rankly / AEO audit",
    h1: "Audit the information architecture behind answer-ready content.",
    intro:
      "An AEO audit evaluates whether your content is structured so algorithmic answer engines, featured snippet scrapers, and conversational AI systems can locate and extract concise, accurate answers. Rankly provides an evidence-based diagnostic framework to inspect question headings, direct answer proximity, FAQ patterns, and structured data alignment.",
    ctaLabel: "Run an AEO audit",
    definition: {
      heading: "What does an AEO audit evaluate?",
      body:
        "An AEO audit evaluates a web page's question-to-answer architecture, direct answer proximity, paragraph extractability, visible FAQ patterns, and Schema.org FAQPage structured data alignment.",
      expanded:
        "Rather than evaluating general keyword density, an AEO audit asks: Can an answer-oriented system identify an explicit question and a nearby, self-contained response? Does the page provide enough context for the passage to stand on its own? Does the Schema.org markup match what human readers see without contradictions? Rankly also applies its own concise-answer heuristic when scoring these signals.",
    },
    checksHeading: "AEO audit diagnostic checklist",
    checks: [
      {
        title: "Question heading presence and phrasing",
        description: "Scans for explicit H2 and H3 subheadings phrased as natural-language user questions (What, Why, How, Can, Where, When).",
        detail: "Natural question headings match user conversational search intent in answer engines and AI search bars.",
      },
      {
        title: "Direct answer proximity and summary length",
        description: "Checks that the paragraph immediately following each question heading is a direct, standalone summary and records its proximity and structure.",
        detail: "Snippet extractors prioritize answers placed immediately beneath the corresponding question heading.",
      },
      {
        title: "Visible FAQ vs Schema.org synchronization",
        description: "Compares visible FAQ accordions and lists against declared JSON-LD FAQPage entities, flagging omissions or mismatches.",
        detail: "Synchronized markup ensures that answer engines parse the same factual data that human visitors read.",
      },
      {
        title: "Semantic HTML and content chunking",
        description: "Audits semantic boundaries (<main>, <article>, <section>, <dl>, <table>) to verify that answers retain full meaning when chunked.",
        detail: "Clean semantic nesting prevents RAG pipelines from losing context when dividing text into vector embeddings.",
      },
    ],
    methodologyHeading: "The four pillars of answer readiness",
    methodology: [
      {
        title: "1. Explicit Question Definition",
        description: "Every important concept or decision point should be introduced with a clear question-formatted subheading.",
      },
      {
        title: "2. Immediate Direct Answer",
        description: "The first paragraph below the question must directly answer it in plain, self-contained language before introducing nuance.",
      },
      {
        title: "3. Contextual Elaboration",
        description: "Follow the direct answer with supporting bullet points, data tables, code samples, or step-by-step instructions.",
      },
      {
        title: "4. Structured Data Corroboration",
        description: "Mirror the visible question-and-answer pairs in valid Schema.org FAQPage or QAPage JSON-LD markup.",
      },
    ],
    commonMistakesHeading: "Common AEO audit failures",
    commonMistakes: [
      {
        mistake: "Placing marketing fluff between the question heading and the actual answer",
        fix: "Move introductory filler elsewhere; ensure the first sentence immediately following an H2 question directly answers the query.",
      },
      {
        mistake: "Writing answers that rely on pronouns referencing previous sections ('as mentioned above')",
        fix: "Make each answer self-contained by restating key subject nouns so the passage retains meaning when extracted in isolation.",
      },
    ],
    scoreHeading: "Interpreting your AEO audit score",
    scoreBody:
      "The AEO score reflects how closely your page adheres to structured answer best practices. A high AEO score confirms that your page is technically optimized for snippet extraction and RAG ingestion, providing an objective benchmark for content teams.",
    limitsHeading: "What an AEO audit cannot measure",
    limits: [
      "Real-time proprietary ranking algorithms of Google AI Overviews, Bing Copilot, or ChatGPT search.",
      "Internal query logs, keyword search volume, or conversational prompt distributions of third-party AI platforms.",
      "Predicting exact conversational phrasing chosen by individual end users.",
    ],
    stepsHeading: "How to perform an AEO content overhaul",
    steps: [
      "Audit your key informational or product pages with Rankly's AEO audit tool.",
      "Review question coverage and rewrite generic subheadings into natural user questions.",
      "Add direct answer summaries immediately below important question headings and synchronize FAQPage JSON-LD with the visible content where FAQ markup is appropriate.",
    ],
    resources: AEO_RESOURCES,
    relatedSlugs: ["aeo-analyzer", "website-analyzer", "seo-audit", "geo-audit"],
    faqs: [
      {
        question: "What is the primary goal of an AEO audit?",
        answer:
          "The primary goal of an AEO audit is to verify that your content is structured so algorithmic answer engines can easily locate, parse, and extract direct answers to user queries without ambiguity or contextual loss.",
      },
      {
        question: "How long should an ideal direct answer block be?",
        answer:
          "An ideal direct answer block is typically 40 to 60 words (approximately 250 to 350 characters). It should directly answer the question in the very first sentence, followed by 1–2 sentences of essential context before moving to detailed elaboration.",
      },
      {
        question: "Does having FAQ schema guarantee a featured snippet?",
        answer:
          "No. Schema markup helps search engines parse questions and answers machine-readably, but snippet selection is determined by algorithmic factors including authority, search intent, and answer quality.",
      },
    ],
  },

  "geo-audit": {
    slug: "geo-audit",
    metaTitle: "GEO Audit — Generative Engine Visibility Diagnostic & Entity Framework | Rankly",
    description:
      "Audit entity disambiguation, Organization schema, sameAs corroboration, and publisher attribution signals for generative AI discoverability with Rankly.",
    eyebrow: "Rankly / GEO audit",
    h1: "Audit the entity identity and structured context behind generative visibility.",
    intro:
      "A GEO audit evaluates whether your website clearly communicates who you are, what you offer, and how your claims are corroborated across the web. Rankly inspects Schema.org entity graphs, sameAs external profile links, author and publisher attribution, canonical coherence, and semantic data structures to diagnose your generative visibility readiness.",
    ctaLabel: "Run a GEO audit",
    definition: {
      heading: "What does a GEO audit reveal?",
      body:
        "A GEO audit reveals how clearly an organization's public web presence establishes entity identity, sameAs corroboration, author attribution, and structured context for large language models and knowledge graphs.",
      expanded:
        "Large language models do not read web pages as isolated string documents—they map entities, properties, and relationships. A GEO audit inspects whether your brand has declared unambiguous Organization schema, verified sameAs links, consistent author bylines, and semantic tables that survive RAG vector extraction.",
    },
    checksHeading: "GEO audit diagnostic criteria",
    checks: [
      {
        title: "Entity declaration and name consistency",
        description: "Evaluates Schema.org Organization, WebSite, and WebPage schema, cross-referencing declared brand names against meta tags and visible headers.",
        detail: "Eliminating naming inconsistencies prevents AI knowledge graphs from creating fragmented entity records.",
      },
      {
        title: "sameAs corroboration and external profile links",
        description: "Checks for declared sameAs URLs pointing to verified external nodes (GitHub, LinkedIn, X, Crunchbase, Wikipedia, official registries).",
        detail: "sameAs corroboration provides unambiguous external references that AI search engines use to verify entity identity.",
      },
      {
        title: "Author, publisher, and provenance signals",
        description: "Inspects author bylines, Person schema, publisher Organization declarations, and datePublished/dateModified timestamps.",
        detail: "Clear provenance and freshness signals help AI retrieval models evaluate the authority and currency of source material.",
      },
      {
        title: "Semantic structure, data tables, and definition lists",
        description: "Audits the use of <table>, <dl>, <dt>, <dd>, and structured JSON-LD graphs over unstructured div-based layouts.",
        detail: "Machine-readable data structures allow RAG models to extract factual data points with high accuracy.",
      },
    ],
    methodologyHeading: "The Rankly GEO diagnostic framework",
    methodology: [
      {
        title: "1. Entity Identity Verification",
        description: "Verify that the organization name, logo, URL, and legal identity are declared consistently across metadata, visible footer copy, and Schema.org JSON-LD.",
      },
      {
        title: "2. Knowledge Graph Corroboration",
        description: "Link to authoritative external profiles (social media, open-source repositories, business registries) via sameAs arrays in structured data.",
      },
      {
        title: "3. Semantic Context Structuring",
        description: "Present key comparisons, pricing, technical specifications, and benchmarks in semantic HTML tables rather than generic unstructured prose.",
      },
    ],
    commonMistakesHeading: "Common GEO audit pitfalls",
    commonMistakes: [
      {
        mistake: "Using conflicting organization names across subdomains or page templates",
        fix: "Standardize your primary organization name and URL across all Schema.org blocks, Open Graph tags, and header logos.",
      },
      {
        mistake: "Leaving author and publisher information blank on technical articles",
        fix: "Always include explicit author Person schema with name, role, and sameAs links to official profiles.",
      },
    ],
    scoreHeading: "Objective generative visibility diagnostics",
    scoreBody:
      "Rankly's GEO audit score is derived deterministically from the presence, completeness, and consistency of machine-readable entity signals, schema graphs, and attribution markup. It provides a reliable technical foundation without making speculative claims about black-box AI models.",
    limitsHeading: "What a GEO audit cannot guarantee",
    limits: [
      "Direct inclusion or specific citation frequencies in ChatGPT, Gemini, Claude, or Perplexity answers.",
      "Inspecting private internal knowledge bases or non-public RAG vector indexes.",
      "Guaranteeing that conversational AI summaries will always be entirely accurate or free of hallucinations.",
    ],
    stepsHeading: "How to implement GEO audit recommendations",
    steps: [
      "Audit your primary organization or product pages with Rankly's GEO audit tool.",
      "Add complete Schema.org Organization and WebSite JSON-LD with verified sameAs profile links.",
      "Structure key factual claims, specifications, and data into semantic HTML tables and definition lists.",
    ],
    resources: GEO_RESOURCES,
    relatedSlugs: ["geo-analyzer", "website-analyzer", "ai-visibility", "aeo-audit"],
    faqs: [
      {
        question: "What is entity clarity and why does it matter for GEO?",
        answer:
          "Entity clarity means that your brand, products, founders, and relationships are explicitly and consistently defined across visible text, metadata, and Schema.org structured data. It prevents AI systems from confusing your organization with other companies with similar names.",
      },
      {
        question: "How do sameAs links help with Generative Engine Optimization?",
        answer:
          "sameAs links provide machine-readable connections between your website and authoritative external profiles (such as GitHub, LinkedIn, X, and Crunchbase). Knowledge graph scrapers and AI agents use these links to corroborate your identity across multiple independent sources.",
      },
      {
        question: "Can GEO replace traditional SEO?",
        answer:
          "No. GEO builds on the technical foundations of SEO (crawlability, HTTPS, canonicals, clean HTML). Without strong technical SEO, AI web crawlers and RAG scrapers cannot access or parse your pages effectively.",
      },
    ],
  },

  "ai-visibility": {
    slug: "ai-visibility",
    metaTitle: "AI Visibility — Generative Search, Entity Recognition & Discoverability Guide | Rankly",
    description:
      "Learn how generative search engines and AI assistants discover entities, extract structured context, and attribute sources without speculative hacks with Rankly.",
    eyebrow: "Rankly / AI visibility",
    h1: "Build technical visibility foundations for the generative AI era.",
    intro:
      "AI search visibility is not a magic algorithm switch or a set of keyword stuffing tricks. It is built on verifiable technical foundations: public crawlability, unambiguous entity identity, clean semantic hierarchy, answer-ready content structure, and authoritative attribution. Rankly provides an honest, comprehensive guide to preparing your website for generative discovery.",
    ctaLabel: "Check AI visibility readiness",
    definition: {
      heading: "What does AI visibility mean in practice?",
      body:
        "AI visibility refers to generative visibility readiness: the degree to which a website's technical architecture, entity clarity, structured data, and content formatting enable AI models and RAG pipelines to discover, comprehend, and cite its content.",
      expanded:
        "When conversational AI systems like ChatGPT, Perplexity, Claude, or Google AI Overviews generate responses, they rely on web retrieval pipelines to ingest relevant web pages. Pages that are publicly accessible, semantically structured, clear about their entities, and formatted with direct answers have significantly higher generative visibility readiness.",
    },
    checksHeading: "The core pillars of generative AI visibility",
    checks: [
      {
        title: "1. Public crawlability and technical access",
        description: "Ensures that AI search bots (such as GPTBot, ClaudeBot, PerplexityBot, and Googlebot) can fetch your public HTML without 4xx/5xx errors, blocking robots directives, or infinite redirect loops.",
        detail: "If an AI crawler cannot fetch your clean HTML, your content cannot be ingested into real-time search context windows.",
      },
      {
        title: "2. Entity disambiguation and Schema.org graphs",
        description: "Uses valid Schema.org Organization, WebSite, and Person markup with sameAs arrays to define unambiguous knowledge graph nodes.",
        detail: "Unambiguous entity identification allows AI systems to connect facts directly to your verified brand.",
      },
      {
        title: "3. Answer readiness and question-oriented architecture",
        description: "Structures key sections as explicit question subheadings followed immediately by concise, direct answer summaries (Rankly uses a 40–60 word range as one measurable readiness heuristic).",
        detail: "Direct answer proximity helps extraction pipelines isolate self-contained answers without pulling unrelated narrative text.",
      },
      {
        title: "4. Authoritative provenance and attribution",
        description: "Provides visible author bylines, publisher declarations, publication dates, and original data tables that make claims quotable.",
        detail: "Clear attribution markers give AI synthesis models confidence in referencing your content as a reliable source.",
      },
    ],
    methodologyHeading: "How generative discovery pipelines process web pages",
    methodology: [
      {
        title: "Stage 1: Retrieval & Crawling",
        description: "A user submits a prompt; the AI search engine queries web indices and fetches candidate URLs matching the query embeddings.",
      },
      {
        title: "Stage 2: Chunking & Context Filtering",
        description: "The fetched HTML DOM is stripped of scripts and styles, and main content is divided into semantic text chunks based on heading hierarchies.",
      },
      {
        title: "Stage 3: Vector Re-ranking & Synthesis",
        description: "The most relevant chunks—specifically those with direct answers and clear entity context—are passed into the LLM context window to generate the final response with citations.",
      },
    ],
    commonMistakesHeading: "Common misconceptions about AI visibility",
    commonMistakes: [
      {
        mistake: "Believing that hidden keyword injection or prompt injection will manipulate AI search rankings",
        fix: "Avoid manipulative text hacks; modern RAG models discard unrendered or irrelevant text and penalize spammy structures.",
      },
      {
        mistake: "Assuming traditional SEO is obsolete in the AI era",
        fix: "Understand that AI search pipelines rely on traditional web crawling, canonicals, and indexability as prerequisites for retrieval.",
      },
    ],
    scoreHeading: "Measuring AI visibility readiness with Rankly",
    scoreBody:
      "Rankly evaluates AI visibility through deterministic measurements across technical SEO, AEO answer structure, and GEO entity signals. It provides an honest readiness score that helps engineering and editorial teams build discoverable pages without speculative claims.",
    limitsHeading: "What Rankly will never promise",
    limits: [
      "Guaranteed mentions, positive sentiment, or citations in proprietary AI models.",
      "Manipulating or overriding internal safety filters, alignment protocols, or retrieval rankings of third-party AI systems.",
      "That structured data can compensate for inaccurate, unhelpful, or inaccessible content.",
    ],
    stepsHeading: "Actionable roadmap for modern AI discoverability",
    steps: [
      "Audit your key canonical pages with Rankly's Website Analyzer to check SEO, AEO, and GEO signals.",
      "Implement complete Schema.org Organization and WebSite structured data with official sameAs profile links.",
      "Restructure key topics into question-formatted headings with immediate direct answers and semantic data tables.",
    ],
    resources: [GEO_RESOURCES[0], GEO_RESOURCES[1], AEO_RESOURCES[0]],
    relatedSlugs: ["geo-analyzer", "aeo-analyzer", "website-analyzer", "geo-audit"],
    faqs: [
      {
        question: "Can you optimize specifically for ChatGPT search or Google AI Overviews?",
        answer:
          "You optimize for the underlying technical and structural requirements of AI retrieval systems: fast public access, clear entity definitions, sameAs corroboration, semantic HTML headings, and direct question-to-answer structures. These principles improve visibility across all modern search and AI engines.",
      },
      {
        question: "Does structured data guarantee AI citations?",
        answer:
          "No markup guarantees an AI citation. However, valid Schema.org structured data provides explicit, machine-readable facts that reduce extraction errors and help retrieval systems understand your entities and content context.",
      },
      {
        question: "How does Rankly help improve AI visibility?",
        answer:
          "Rankly inspects your public DOM, metadata, robots directives, and Schema.org markup to verify that your website meets the technical, structural, and entity requirements for search engines, answer engines, and generative AI systems.",
      },
    ],
  },
};

export function getAnalyzerPage(slug: AnalyzerPageSlug): AnalyzerPage {
  return ANALYZER_PAGES[slug];
}

export function analyzerMetadata(slug: AnalyzerPageSlug): Metadata {
  const page = getAnalyzerPage(slug);
  const url = `${RANKLY_SITE_URL}/${page.slug}`;
  return {
    title: page.metaTitle,
    description: page.description,
    alternates: { canonical: `/${page.slug}` },
    openGraph: {
      type: "website",
      title: `${page.metaTitle} | Rankly`,
      description: page.description,
      url,
      siteName: "Rankly",
      images: [
        {
          url: "/branding/og-image.png",
          width: 1200,
          height: 630,
          alt: "Rankly — website intelligence for Search, Answers, and AI",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${page.metaTitle} | Rankly`,
      description: page.description,
      images: ["/branding/og-image.png"],
    },
    robots: { index: true, follow: true },
  };
}
