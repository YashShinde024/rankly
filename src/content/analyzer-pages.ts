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
  };
  checksHeading: string;
  checks: Array<{ title: string; description: string }>;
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
    description: "Review crawlability, canonical handling, server behavior, and structural foundations.",
  },
  {
    href: "/resources/seo/metadata-checklist",
    title: "Metadata checklist",
    description: "Keep titles, descriptions, Open Graph, and social previews accurate and distinct.",
  },
  {
    href: "/resources/seo/structured-data-basics",
    title: "Structured data basics",
    description: "Use schema that describes visible content without making unsupported claims.",
  },
];

const AEO_RESOURCES: AnalyzerResourceLink[] = [
  {
    href: "/resources/aeo/answer-ready-content-checklist",
    title: "Answer-ready content checklist",
    description: "Turn important questions into direct, self-contained answers.",
  },
  {
    href: "/resources/aeo/faq-content-structure-guide",
    title: "FAQ & content structure guide",
    description: "Design visible FAQ sections for people first and parsers second.",
  },
  {
    href: "/resources/aeo/question-coverage-checklist",
    title: "Question coverage checklist",
    description: "Map gaps across the questions a visitor needs answered.",
  },
];

const GEO_RESOURCES: AnalyzerResourceLink[] = [
  {
    href: "/resources/geo/entity-clarity-guide",
    title: "Entity clarity guide",
    description: "Make your official name, offering, and relationships consistent across the web.",
  },
  {
    href: "/resources/geo/ai-discoverability-checklist",
    title: "AI-discoverability checklist",
    description: "Check public access, parseability, and attribution foundations before pursuing visibility claims.",
  },
  {
    href: "/resources/geo/content-context-guide",
    title: "Content context guide",
    description: "Write statements that remain understandable when read outside their original page.",
  },
];

export const ANALYZER_PAGES: Record<AnalyzerPageSlug, AnalyzerPage> = {
  "seo-analyzer": {
    slug: "seo-analyzer",
    metaTitle: "SEO Analyzer: Check Search Visibility Signals",
    description:
      "Analyze a public page for measurable SEO signals including metadata, indexability, canonical tags, headings, links, images, schema, crawl directives, and social previews.",
    eyebrow: "Rankly / SEO analyzer",
    h1: "See the SEO signals your page actually exposes.",
    intro:
      "Rankly fetches one public URL and turns its measurable search signals into an evidence-backed report. It is designed for the practical question behind an SEO analysis: what can a crawler see, and what should you fix first?",
    ctaLabel: "Analyze your website",
    definition: {
      heading: "What is an SEO analyzer?",
      body:
        "An SEO analyzer inspects the on-page and crawl-related signals a website publishes. Rankly checks the exact URL you submit, so the result is a page-level diagnostic rather than a promise about a whole domain.",
    },
    checksHeading: "What Rankly checks for SEO",
    checks: [
      {
        title: "Metadata and social previews",
        description: "Title, description, Open Graph, Twitter card, and viewport signals that help describe the page in search and sharing contexts.",
      },
      {
        title: "Indexability and canonical signals",
        description: "HTTPS, HTTP response, robots meta, canonical URL, robots.txt, sitemap availability, redirects, and the fetched final URL.",
      },
      {
        title: "Page structure and links",
        description: "Heading hierarchy, word count, page-level internal and external links, weak anchors, images, and alt-text hygiene.",
      },
      {
        title: "Structured context",
        description: "JSON-LD blocks, parse errors, detected schema types, and common entity or breadcrumb signals.",
      },
    ],
    scoreHeading: "How the SEO score works",
    scoreBody:
      "The SEO score comes from deterministic checks. Rankly shows the raw score, any foundational ceiling, the final score, and the findings responsible for lost points. AI may explain a verified finding, but it never changes the score or evidence.",
    limitsHeading: "What this analysis cannot verify",
    limits: [
      "Search rankings, impressions, traffic, backlinks, or a site-wide crawl.",
      "Core Web Vitals or a page-speed score; Rankly records the public fetch response time, not lab or field performance metrics.",
      "Whether a crawler will index a page or rank it for a specific query.",
    ],
    stepsHeading: "How to analyze a website",
    steps: [
      "Enter a public URL.",
      "Rankly first checks whether a recent report can be reused without a new crawl.",
      "For a new audit, review the score breakdown, evidence, and highest-impact fixes.",
    ],
    resources: SEO_RESOURCES,
    relatedSlugs: ["website-analyzer", "seo-audit", "aeo-analyzer", "geo-analyzer"],
    faqs: [
      {
        question: "Does an SEO analyzer check rankings?",
        answer:
          "No. Rankly evaluates signals exposed by the submitted page. It does not connect to search-console data, track keyword positions, or claim ranking outcomes.",
      },
      {
        question: "Is this a site-wide SEO audit?",
        answer:
          "No. Rankly fetches one public URL plus relevant public crawl files. Link, image, and content signals are clearly labeled as page-level.",
      },
      {
        question: "Can I use the report to prioritize fixes?",
        answer:
          "Yes. Each major finding includes detected evidence, expected state, impact, effort, confidence, and its deterministic score effect where applicable.",
      },
    ],
  },
  "aeo-analyzer": {
    slug: "aeo-analyzer",
    metaTitle: "AEO Analyzer: Check Answer Engine Readiness",
    description:
      "Analyze question-to-answer structure, direct answer depth, FAQ patterns, visible/schema consistency, headings, and structured answer support on a public page.",
    eyebrow: "Rankly / AEO analyzer",
    h1: "Find out whether your content is ready to answer clearly.",
    intro:
      "Answer engine optimization starts with usable source material: a real question, a direct answer, enough context, and structure a parser can follow. Rankly measures those page-level signals without claiming an answer-engine placement.",
    ctaLabel: "Analyze for AEO",
    definition: {
      heading: "What is an AEO analyzer?",
      body:
        "An AEO analyzer evaluates whether a page helps answer systems locate and extract direct answers. It focuses on clarity and structure, not on promises that a specific engine will select the page.",
    },
    checksHeading: "What Rankly checks for answer readiness",
    checks: [
      {
        title: "Question detection",
        description: "Question-shaped headings such as what, how, why, can, or headings ending with a question mark.",
      },
      {
        title: "Question-to-answer structure",
        description: "Whether a question heading is followed by a substantive, direct answer block before the next heading.",
      },
      {
        title: "FAQ patterns",
        description: "Visible FAQ-like structure, FAQPage schema, and a deterministic warning when visible FAQ content lacks matching FAQ schema.",
      },
      {
        title: "Extractable context",
        description: "Heading hierarchy, paragraph structure, word count, semantic markup, and structured-data signals that help answers retain context.",
      },
    ],
    scoreHeading: "AEO readiness is not a ranking guarantee",
    scoreBody:
      "Rankly derives answer-readiness findings from the fetched HTML. A direct answer after a question is a useful measurable signal, not evidence that an answer engine will quote, rank, or cite the page.",
    limitsHeading: "What Rankly does not claim",
    limits: [
      "Guaranteed answer-engine rankings, featured snippets, or citations.",
      "Question demand, competitor coverage, or data from a proprietary answer engine.",
      "A quality judgment about information Rankly could not retrieve or parse.",
    ],
    stepsHeading: "How to use an AEO analysis",
    steps: [
      "Start with a public page that answers an important customer or reader question.",
      "Review question headings, direct-answer evidence, and FAQ consistency in the report.",
      "Improve the most important answer in place before creating duplicate question pages.",
    ],
    resources: AEO_RESOURCES,
    relatedSlugs: ["website-analyzer", "aeo-audit", "seo-analyzer", "ai-visibility"],
    faqs: [
      {
        question: "What makes an answer extractable?",
        answer:
          "A clear question heading followed by a self-contained, substantive answer is easier to parse than an answer scattered across unrelated sections.",
      },
      {
        question: "Do I need FAQPage schema for every question?",
        answer:
          "No. FAQPage markup should only describe genuine, visible FAQs. It does not replace writing a direct answer in the page itself.",
      },
      {
        question: "Does AEO replace SEO?",
        answer:
          "No. AEO depends on many of the same technical and semantic foundations as SEO, but adds an explicit focus on answer structure and clarity.",
      },
    ],
  },
  "geo-analyzer": {
    slug: "geo-analyzer",
    metaTitle: "GEO Analyzer: Check Generative Visibility Readiness",
    description:
      "Evaluate public entity clarity, identity consistency, sameAs links, author and publisher signals, semantic hierarchy, canonical context, and structured data for generative visibility readiness.",
    eyebrow: "Rankly / GEO analyzer",
    h1: "Make your website easier for generative systems to identify.",
    intro:
      "Generative visibility starts with an understandable entity and a page whose context survives extraction. Rankly evaluates public signals that make content easier for generative systems to identify, understand, and attribute.",
    ctaLabel: "Analyze for GEO",
    definition: {
      heading: "What is a GEO analyzer?",
      body:
        "A GEO analyzer checks generative visibility readiness: whether a page exposes consistent identity, structured context, attribution signals, and a usable semantic hierarchy. It cannot prove future AI citations or rankings.",
    },
    checksHeading: "What Rankly checks for generative visibility readiness",
    checks: [
      {
        title: "Entity clarity",
        description: "Organization and WebSite schema, declared entity names, meta site name, and agreement between available identity sources.",
      },
      {
        title: "Corroboration and attribution",
        description: "sameAs links, author or publisher signals, canonical host consistency, and public labels that help attribute a page correctly.",
      },
      {
        title: "Structured context",
        description: "JSON-LD validity, detected schema types, semantic headings, page type, and content structure that give a system context around a claim.",
      },
      {
        title: "Access foundations",
        description: "The public response, HTTPS, robots directives, and sitemap availability that determine what Rankly itself was able to fetch.",
      },
    ],
    scoreHeading: "Generative visibility readiness, not an AI ranking score",
    scoreBody:
      "The GEO pillar measures deterministic public evidence about identity and context. It is deliberately separate from an AI interpretation layer and never claims that Rankly can predict, guarantee, or observe AI citations.",
    limitsHeading: "What Rankly cannot verify",
    limits: [
      "Whether ChatGPT, Google AI features, Perplexity, or another system will cite a page.",
      "The complete entity graph beyond the public HTML and linked structured data Rankly fetched.",
      "Model training data, retrieval sources, or proprietary generative ranking systems.",
    ],
    stepsHeading: "How to use a GEO analysis",
    steps: [
      "Analyze a public canonical page where your organization, product, or expertise is clearly represented.",
      "Compare declared names, schema, attribution, and sameAs links for contradictions or omissions.",
      "Fix identity consistency across the source pages you control, then re-audit after the domain cooldown.",
    ],
    resources: GEO_RESOURCES,
    relatedSlugs: ["website-analyzer", "geo-audit", "ai-visibility", "aeo-analyzer"],
    faqs: [
      {
        question: "Can Rankly guarantee AI citations?",
        answer:
          "No. Rankly evaluates public signals that support generative visibility readiness. It does not guarantee citations, answer placement, or any outcome from an AI system.",
      },
      {
        question: "Why do sameAs links matter?",
        answer:
          "Official profile links can corroborate an entity across sources. Rankly counts declared sameAs links but does not claim to validate every external profile.",
      },
      {
        question: "Is GEO separate from content quality?",
        answer:
          "GEO focuses on identity, context, and attribution readiness. Clear answer structure and useful content remain important complementary foundations.",
      },
    ],
  },
  "website-analyzer": {
    slug: "website-analyzer",
    metaTitle: "Website Analyzer for SEO, AEO & GEO Visibility",
    description:
      "Run one public website analysis across measurable SEO, answer-engine readiness, generative visibility readiness, technical health, content structure, links, images, and schema signals.",
    eyebrow: "Rankly / website analyzer",
    h1: "One website analysis for Search, Answers, and AI visibility.",
    intro:
      "A website rarely has one discoverability problem. Rankly brings technical SEO, answer readiness, and generative visibility readiness into one transparent analysis of the page you submit.",
    ctaLabel: "Analyze your website",
    definition: {
      heading: "What does a website analyzer reveal?",
      body:
        "A website analyzer gives a practical view of what a public page exposes to discovery systems. Rankly separates SEO, AEO, and GEO signals so a strong result in one area does not hide a problem in another.",
    },
    checksHeading: "Three visibility systems, one evidence-backed report",
    checks: [
      {
        title: "SEO: search foundations",
        description: "Metadata, indexability, canonical handling, crawl directives, headings, links, images, structured data, and social sharing signals.",
      },
      {
        title: "AEO: answer readiness",
        description: "Question headings, direct answer blocks, FAQ patterns, visible/schema consistency, and clear extractable structure.",
      },
      {
        title: "GEO: generative visibility readiness",
        description: "Entity identity, schema, sameAs links, author or publisher signals, attribution context, and semantic hierarchy.",
      },
      {
        title: "Actionable evidence",
        description: "Raw, ceiling, and final pillar scores; confidence; expected versus detected evidence; quick wins; and deeper fixes.",
      },
    ],
    scoreHeading: "Why Rankly shows more than one number",
    scoreBody:
      "The overall score is a weighted result of separate deterministic pillars. Rankly also exposes raw scores, foundational ceilings, final scores, audit confidence, and the specific losses behind a lower result.",
    limitsHeading: "The boundaries of a public website analysis",
    limits: [
      "Rankly analyzes one URL and selected public auxiliary files, not every page on a domain.",
      "It does not measure traffic, search positions, backlinks, conversion, or Core Web Vitals.",
      "It does not promise indexing, answer-engine placement, or AI citations.",
    ],
    stepsHeading: "How a Rankly analysis works",
    steps: [
      "Submit a public website URL.",
      "Rankly reuses an eligible recent report before it starts a new audit.",
      "For a new audit, it fetches public signals, runs deterministic checks, and saves the report before it opens.",
    ],
    resources: [SEO_RESOURCES[0], AEO_RESOURCES[0], GEO_RESOURCES[0]],
    relatedSlugs: ["seo-analyzer", "aeo-analyzer", "geo-analyzer", "ai-visibility"],
    faqs: [
      {
        question: "What is the difference between SEO, AEO, and GEO?",
        answer:
          "SEO concerns search visibility foundations. AEO concerns whether content answers questions clearly. GEO concerns public entity, context, and attribution signals that support generative visibility readiness.",
      },
      {
        question: "Does Rankly use AI to generate the score?",
        answer:
          "No. Deterministic checks control scores, severity, evidence, deductions, ceilings, and confidence. AI can only explain verified findings and prioritize them in human-readable language.",
      },
      {
        question: "Can I analyze without signing up?",
        answer:
          "Yes. The first public audit is available without an account, subject to the product's server-side limits and cooldown rules.",
      },
    ],
  },
  "seo-audit": {
    slug: "seo-audit",
    metaTitle: "SEO Audit: Interpret Search Visibility Findings",
    description:
      "Learn what a practical SEO audit reveals, how to interpret technical, metadata, indexability, links, images, schema, and crawl findings, and how Rankly prioritizes measured fixes.",
    eyebrow: "Rankly / SEO audit",
    h1: "Turn SEO findings into a focused repair plan.",
    intro:
      "An SEO audit is not just a list of checks. It connects measurable page signals to the decisions you should make next: fix a blocking technical issue, strengthen weak page descriptions, or resolve an ambiguous canonical before polishing anything else.",
    ctaLabel: "Run an SEO audit",
    definition: {
      heading: "What does an SEO audit reveal?",
      body:
        "An SEO audit reveals which crawl, indexability, metadata, structural, and social signals the submitted page publishes. Rankly makes the evidence visible so you can distinguish a confirmed issue from a signal it could not verify.",
    },
    checksHeading: "How to interpret a Rankly SEO audit",
    checks: [
      {
        title: "Start with foundational losses",
        description: "HTTP failures, insecure transport, indexability blocks, or canonical mismatches can cap a pillar even when other elements look polished.",
      },
      {
        title: "Read expected versus detected",
        description: "Each major finding explains the intended condition, what the crawler detected, effort, impact, confidence, and score effect where applicable.",
      },
      {
        title: "Use page-level link and image evidence correctly",
        description: "Counts, anchors, alt text, and dimensions describe the fetched page only. They are not a claim about a complete site crawl.",
      },
      {
        title: "Separate repair urgency from decoration",
        description: "Quick wins surface lower-effort improvements; deep fixes capture strategic work that deserves planning rather than a cosmetic patch.",
      },
    ],
    scoreHeading: "Why a score may be capped",
    scoreBody:
      "Rankly does not silently smooth over foundational failures. The report shows raw, ceiling, and final pillar scores so you can see when a serious issue limits an otherwise stronger set of signals.",
    limitsHeading: "What an SEO audit does not substitute for",
    limits: [
      "A site-wide crawl, log-file analysis, backlink audit, keyword research, or Search Console review.",
      "A promise that a fix will produce a ranking increase.",
      "Performance lab data or real-user Core Web Vitals.",
    ],
    stepsHeading: "A sensible audit workflow",
    steps: [
      "Run an audit on the canonical public page you want people to discover.",
      "Fix blocking or highest-impact deterministic losses before low-risk polish.",
      "Keep a record of the report date and compare later reports only with the same hostname.",
    ],
    resources: SEO_RESOURCES,
    relatedSlugs: ["seo-analyzer", "website-analyzer", "aeo-audit", "geo-audit"],
    faqs: [
      {
        question: "What should I fix first in an SEO audit?",
        answer:
          "Start with the highest-impact deterministic losses, especially foundational ceilings and blocked indexability or canonical signals. The report's action plan is ordered by impact, severity, effort, and confidence.",
      },
      {
        question: "Why is a crawler signal marked not verified?",
        answer:
          "Rankly marks a signal not verified when it could not reliably retrieve or parse the necessary evidence. That reduces audit confidence rather than scoring the site down for an unknown condition.",
      },
      {
        question: "Can a strong SEO audit score guarantee rankings?",
        answer:
          "No. It means the fetched page meets more of the measured technical and structural signals. Ranking depends on many factors outside this public audit.",
      },
    ],
  },
  "aeo-audit": {
    slug: "aeo-audit",
    metaTitle: "AEO Audit: Interpret Answer Readiness Findings",
    description:
      "Understand what an AEO audit reveals about question headings, direct answer depth, FAQ patterns, structured answer support, and clear content architecture without promising answer-engine rankings.",
    eyebrow: "Rankly / AEO audit",
    h1: "Audit the structure behind a useful answer.",
    intro:
      "An AEO audit helps you inspect whether a page gives readers and parsers an unambiguous path from a real question to a complete answer. It is a content-structure review grounded in the public HTML, not a claim about answer-engine placement.",
    ctaLabel: "Run an AEO audit",
    definition: {
      heading: "What does an AEO audit reveal?",
      body:
        "An AEO audit reveals where questions are visible, where direct answers follow them, and whether FAQ and structured-data patterns agree with the page. It turns fuzzy advice about being answer-ready into inspectable evidence.",
    },
    checksHeading: "How to read an answer-readiness audit",
    checks: [
      {
        title: "Treat question count as a map, not a target",
        description: "More question headings are not automatically better. The useful signal is whether an important question is followed by a substantive answer.",
      },
      {
        title: "Look for answer depth",
        description: "Rankly identifies question headings followed by enough direct prose to stand on their own before the next heading.",
      },
      {
        title: "Check FAQ consistency",
        description: "Visible FAQ patterns and FAQPage schema are reported separately so markup never substitutes for content readers can see.",
      },
      {
        title: "Use the surrounding structure",
        description: "Heading depth, paragraphs, schema, and page clarity affect whether a passage keeps its meaning when extracted from its original scroll position.",
      },
    ],
    scoreHeading: "Use the AEO score as a diagnostic",
    scoreBody:
      "The AEO score is based on deterministic checks in the audited page. It should guide editing and information architecture, not be treated as a percentage chance of appearing in an answer engine.",
    limitsHeading: "What this audit cannot tell you",
    limits: [
      "Which questions users ask most often or which answer source an engine will choose.",
      "Whether a page will appear in a featured snippet, AI overview, or conversational answer.",
      "Whether content hidden from the public fetch is useful or complete.",
    ],
    stepsHeading: "A practical AEO audit workflow",
    steps: [
      "Choose a page with a clear audience question or decision to support.",
      "Read direct-answer evidence before changing schema or adding more FAQ headings.",
      "Improve the clearest existing page, then link to deeper material instead of repeating the same answer across many URLs.",
    ],
    resources: AEO_RESOURCES,
    relatedSlugs: ["aeo-analyzer", "website-analyzer", "seo-audit", "geo-audit"],
    faqs: [
      {
        question: "What is a question-to-answer pair?",
        answer:
          "In Rankly's report, it is a question-style heading followed by a substantive answer-like paragraph before the next heading. The relationship is derived from the fetched HTML.",
      },
      {
        question: "Why does FAQ schema consistency matter?",
        answer:
          "Structured data should describe visible content. A mismatch can make the page harder to maintain and gives users and parsers conflicting signals about what is actually available.",
      },
      {
        question: "Should every section be written as a question?",
        answer:
          "No. Use questions where they help a reader navigate a real decision. Forcing question phrasing onto every topic produces weaker, less natural content.",
      },
    ],
  },
  "geo-audit": {
    slug: "geo-audit",
    metaTitle: "GEO Audit: Interpret Generative Visibility Readiness",
    description:
      "Understand a GEO audit for entity clarity, Organization and WebSite signals, sameAs profiles, authorship, attribution, semantic hierarchy, and structured context without claiming AI rankings or citations.",
    eyebrow: "Rankly / GEO audit",
    h1: "Audit the identity signals behind generative visibility readiness.",
    intro:
      "A GEO audit helps you evaluate whether a public page says who it belongs to, what it is about, and how it should be attributed. The goal is a more coherent source for generative systems to understand—not an unverifiable AI ranking claim.",
    ctaLabel: "Run a GEO audit",
    definition: {
      heading: "What does a GEO audit reveal?",
      body:
        "A GEO audit reveals measurable public evidence of entity identity, corroboration, attribution, structured context, and semantic hierarchy. Rankly labels it generative visibility readiness because no public audit can promise what a closed AI system will retrieve.",
    },
    checksHeading: "How to interpret a GEO audit",
    checks: [
      {
        title: "Confirm the entity first",
        description: "Compare the meta site name, Organization or WebSite schema name, canonical host, and the relationship between the page and its owner.",
      },
      {
        title: "Review corroboration signals",
        description: "sameAs links and author or publisher data can support attribution when they are truthfully declared in public structured data.",
      },
      {
        title: "Inspect the hierarchy around claims",
        description: "Headings, paragraphs, schema types, and content context make it easier to identify what a page is asserting and who is asserting it.",
      },
      {
        title: "Resolve contradictions instead of adding decoration",
        description: "Identity consistency is usually more valuable than another generic schema block. Fix the sources you control so names and relationships agree.",
      },
    ],
    scoreHeading: "A readiness score with visible evidence",
    scoreBody:
      "Rankly's GEO pillar is deterministic. It reports the data it found, the confidence of the audit, and the exact score losses. An AI layer may clarify the remediation, but cannot create entity facts or revise the result.",
    limitsHeading: "What a GEO audit cannot prove",
    limits: [
      "That a generative system has recognized, trained on, retrieved, or will cite an entity.",
      "That every third-party profile or external statement about the entity is correct.",
      "A complete assessment of the entity across the entire web from one page fetch.",
    ],
    stepsHeading: "A practical GEO audit workflow",
    steps: [
      "Audit a public page that should clearly represent the organization, product, author, or topic.",
      "Fix missing or conflicting entity, publisher, canonical, and sameAs signals where you control the source.",
      "Use the report's evidence and confidence labels to avoid treating unknowns as failures.",
    ],
    resources: GEO_RESOURCES,
    relatedSlugs: ["geo-analyzer", "website-analyzer", "ai-visibility", "aeo-audit"],
    faqs: [
      {
        question: "What is entity clarity?",
        answer:
          "Entity clarity means a page consistently identifies its organization, product, author, or subject through visible copy, metadata, structured data, and official relationship signals.",
      },
      {
        question: "Does Organization schema prove authority?",
        answer:
          "No. It is one machine-readable identity signal. Rankly reports its presence and consistency without claiming it proves authority or visibility.",
      },
      {
        question: "Why is attribution important?",
        answer:
          "A useful source should make it clear who published a claim and what page it belongs to. Stable names, authorship, publishers, canonical URLs, and context support that interpretation.",
      },
    ],
  },
  "ai-visibility": {
    slug: "ai-visibility",
    metaTitle: "AI Visibility: Build Generative Visibility Readiness",
    description:
      "Learn the public foundations of AI visibility: entity clarity, extractable content, attribution, answer readiness, semantic hierarchy, and truthful structured context—without claims of guaranteed AI citations.",
    eyebrow: "Rankly / AI visibility",
    h1: "Build visibility foundations before chasing AI citations.",
    intro:
      "AI visibility is not a single ranking switch. It begins with a page that is public, structurally clear, attributable, and consistent with the entity it represents. Rankly helps inspect those foundations without overstating what a generative system will do.",
    ctaLabel: "Check AI visibility readiness",
    definition: {
      heading: "What does AI visibility mean in practice?",
      body:
        "For Rankly, AI visibility means generative visibility readiness: public signals that make content easier for systems to access, identify, understand, and attribute. It is not a claim that a brand is already visible in, or guaranteed to appear in, AI answers.",
    },
    checksHeading: "The foundations Rankly can measure",
    checks: [
      {
        title: "Entity clarity",
        description: "Consistent organization and site identity, schema names, sameAs links, authorship, publisher information, and canonical context.",
      },
      {
        title: "Content extractability",
        description: "Semantic headings, paragraphs, direct answers, visible FAQ patterns, and self-contained context that a parser can follow.",
      },
      {
        title: "Attribution readiness",
        description: "Stable URLs, titles, canonical handling, publisher or author signals, and structured data that can help label a source accurately.",
      },
      {
        title: "Technical access",
        description: "HTTPS, public response behavior, robots directives, sitemap availability, and the exact evidence Rankly could retrieve.",
      },
    ],
    scoreHeading: "Why readiness is a more honest frame",
    scoreBody:
      "Generative systems change, use private retrieval methods, and may not disclose why a source was selected. Rankly therefore keeps its claim narrow: deterministic public evidence can reveal better or weaker readiness, but not guaranteed AI visibility.",
    limitsHeading: "What Rankly will not promise",
    limits: [
      "Guaranteed AI citations, mentions, recommendations, rankings, or training-data inclusion.",
      "A direct measurement of a proprietary model's retrieval or synthesis decisions.",
      "That structured data alone can compensate for unclear, inaccessible, or unhelpful content.",
    ],
    stepsHeading: "A disciplined path to stronger readiness",
    steps: [
      "Make the most important page publicly accessible and technically coherent.",
      "State identity, authorship, offering, and relationships consistently in visible copy and truthful structured data.",
      "Answer real questions clearly, keep claims contextual, and use an audit to verify the signals you can measure.",
    ],
    resources: [GEO_RESOURCES[0], GEO_RESOURCES[1], AEO_RESOURCES[0]],
    relatedSlugs: ["geo-analyzer", "aeo-analyzer", "website-analyzer", "geo-audit"],
    faqs: [
      {
        question: "Can AI visibility be measured exactly?",
        answer:
          "Not from a single public crawl. Rankly measures the accessible identity, structure, attribution, and answer-readiness signals that support generative visibility readiness.",
      },
      {
        question: "Does structured data guarantee an AI citation?",
        answer:
          "No. Structured data can make facts clearer when it truthfully matches visible content, but no markup guarantees retrieval or citation by an AI system.",
      },
      {
        question: "Where should I start?",
        answer:
          "Start with one canonical public page. Ensure the entity is clear, important claims have context, and readers can find direct answers before expanding into more pages.",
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
