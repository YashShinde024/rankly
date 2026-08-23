/**
 * Rankly Resources — free, practical guides and checklists for SEO, AEO
 * and GEO. Static content, no CMS. Every resource listed here MUST have a
 * full body so /resources/[category]/[slug] never renders a placeholder.
 *
 * Content rules: educational only — no fabricated statistics, rankings,
 * dates, or guarantees.
 */

export type ResourceCategory = "seo" | "aeo" | "geo";
export type ResourceType = "Guide" | "Checklist" | "Template" | "Tool";

export interface ResourceSection {
  heading: string;
  /** Each item may be a plain statement or a checklist line. */
  items: string[];
}

export interface Resource {
  slug: string;
  category: ResourceCategory;
  type: ResourceType;
  title: string;
  /** One-sentence summary shown on cards. */
  description: string;
  /** Intro paragraph for the detail page. */
  intro: string;
  sections: ResourceSection[];
}

export const CATEGORY_LABELS: Record<ResourceCategory, string> = {
  seo: "SEO",
  aeo: "AEO",
  geo: "GEO",
};

export function resourceHref(r: Pick<Resource, "category" | "slug">): string {
  return `/resources/${r.category}/${r.slug}`;
}

const SEO_TECHNICAL: Resource = {
  slug: "technical-seo-checklist",
  category: "seo",
  type: "Checklist",
  title: "Technical SEO checklist",
  description:
    "A practical checklist for reviewing the crawlability, speed and structural fundamentals search engines rely on.",
  intro:
    "Technical SEO is the foundation everything else sits on. If pages are hard to crawl, slow to render, or ambiguous to parse, even excellent content underperforms. Work through this list top to bottom when auditing any site.",
  sections: [
    {
      heading: "Crawlability & indexing",
      items: [
        "Every important page is reachable through internal links, not just sitemaps.",
        "robots.txt doesn't accidentally block CSS/JS or key directories.",
        "No unintended noindex tags on indexable pages.",
        "One version of each page is canonical; www/apex, trailing slash and HTTP→HTTPS variants redirect consistently.",
        "XML sitemap exists, is valid, lists only canonical 200-OK URLs, and is referenced in robots.txt.",
      ],
    },
    {
      heading: "Site architecture",
      items: [
        "URL structure is readable, stable and describes the page content.",
        "Navigation depth stays shallow — important pages within a few clicks of the homepage.",
        "Broken internal links and redirect chains are fixed.",
        "Pagination and filtered views don't create infinite URL combinations.",
      ],
    },
    {
      heading: "Performance & mobile",
      items: [
        "Core Web Vitals pass on real devices, especially on mobile.",
        "Images are compressed, sized correctly and lazy-loaded below the fold.",
        "Render-blocking scripts are minimized; fonts load without layout shift.",
        "The layout has no horizontal overflow at small viewport widths.",
      ],
    },
    {
      heading: "Server & security",
      items: [
        "HTTPS is enforced site-wide with a valid certificate.",
        "Custom 404 page helps users recover.",
        "HSTS and sane cache headers are configured.",
      ],
    },
  ],
};

const SEO_METADATA: Resource = {
  slug: "metadata-checklist",
  category: "seo",
  type: "Checklist",
  title: "Metadata checklist",
  description:
    "Titles, descriptions, Open Graph and social metadata that describe each page accurately and completely.",
  intro:
    "Metadata is how you introduce a page to crawlers, social platforms and readers deciding what to click. It should be accurate, specific and unique per page — never stuffed or duplicated.",
  sections: [
    {
      heading: "Title tags",
      items: [
        "Every indexable page has a unique, descriptive title.",
        "The primary topic appears naturally near the beginning.",
        "Length fits typical display limits without truncating the meaningful part.",
        "No boilerplate repetition across templates (e.g., identical titles on every product).",
      ],
    },
    {
      heading: "Meta descriptions",
      items: [
        "Each important page has a hand-written meta description that summarizes its actual content.",
        "Descriptions read like honest ad copy — they set expectations the page fulfills.",
        "Auto-generated fallbacks exist for long-tail pages rather than duplicating others.",
      ],
    },
    {
      heading: "Social & rich previews",
      items: [
        "Open Graph title/description/image are present and render correctly in link previews.",
        "Twitter card markup mirrors Open Graph where relevant.",
        "Preview images have sensible dimensions and legible content.",
      ],
    },
    {
      heading: "Hygiene",
      items: [
        "Canonical tags point at the preferred URL self-consistently.",
        "Headings follow one H1 per page with logical H2/H3 structure.",
        "Language/region annotations are correct for multilingual sites.",
      ],
    },
  ],
};

const SEO_SITEMAP_ROBOTS: Resource = {
  slug: "sitemap-and-robots-guide",
  category: "seo",
  type: "Guide",
  title: "Sitemap and robots guide",
  description:
    "How to write a clean robots.txt and maintain an XML sitemap that helps crawlers instead of confusing them.",
  intro:
    "robots.txt and XML sitemaps are the two files where sites most often quietly sabotage themselves. This guide covers what each file should contain, common mistakes, and how they work together.",
  sections: [
    {
      heading: "What robots.txt is for",
      items: [
        "It instructs well-behaved crawlers which paths they shouldn't request — it is NOT an access-control mechanism.",
        "Keep it minimal: disallow only what genuinely shouldn't be crawled (admin areas, API endpoints, infinite parameter spaces).",
        "Never rely on robots.txt to hide private content; anything sensitive must be protected by authentication.",
        "Blocking a URL in robots.txt prevents crawling but not indexing of its URL — use noindex (crawlable) if a page must leave the index.",
      ],
    },
    {
      heading: "Writing a healthy sitemap",
      items: [
        "Include only canonical, indexable URLs that return 200 OK.",
        "Exclude redirects, soft-404s, duplicates and parameterized variants.",
        "Keep each sitemap within protocol size limits and split large sites by section.",
        "Update it automatically when content changes, and reference it from robots.txt.",
      ],
    },
    {
      heading: "Common mistakes",
      items: [
        "Disallowing CSS/JS directories, which breaks rendering-based analysis.",
        "Listing redirected or 404 URLs in the sitemap 'because they used to exist'.",
        "Conflicting signals: a URL allowed in robots.txt but marked noindex inconsistently across variants.",
        "Stale lastmod values that make freshness signals meaningless.",
      ],
    },
  ],
};

const SEO_STRUCTURED_DATA: Resource = {
  slug: "structured-data-basics",
  category: "seo",
  type: "Guide",
  title: "Structured data basics",
  description:
    "An introduction to schema markup: what it expresses, where it belongs, and how to keep it honest.",
  intro:
    "Structured data lets you state explicitly what your content IS — a product, an article, an FAQ — instead of hoping parsers infer it. Used honestly, it unlocks richer results; used decoratively, it risks penalties.",
  sections: [
    {
      heading: "Start here",
      items: [
        "Pick schema types that match visible page content exactly — markup must describe what users can actually see.",
        "Implement JSON-LD in the page head/body; it's the format engines prefer and the easiest to maintain.",
        "Validate every template change with a structured-data testing tool before shipping.",
      ],
    },
    {
      heading: "High-value types to consider",
      items: [
        "Organization + WebSite on the homepage, including official name and logo.",
        "Article/BlogPosting for editorial content with author and dates.",
        "FAQPage only for genuine question/answer content visible on the page.",
        "Product/Offer for commerce pages; BreadcrumbList for nested navigation.",
      ],
    },
    {
      heading: "Rules that keep you safe",
      items: [
        "Never mark up content that isn't rendered to users.",
        "Don't fabricate reviews, ratings or availability.",
        "Keep markup synchronized with the DOM — stale JSON-LD is worse than none.",
        "Fix validation errors promptly; warnings deserve review too.",
      ],
    },
  ],
};

const AEO_ANSWER_READY: Resource = {
  slug: "answer-ready-content-checklist",
  category: "aeo",
  type: "Checklist",
  title: "Answer-ready content checklist",
  description:
    "Structure content so answer engines can extract complete, quotable passages directly from your pages.",
  intro:
    "Answer engines reward content that answers a question completely and concisely near where the question is asked. This checklist turns that principle into concrete editing passes.",
  sections: [
    {
      heading: "Question-first structure",
      items: [
        "Each major section is framed around one real question your audience asks.",
        "A direct answer appears immediately after the question heading — before elaboration.",
        "Answers stand alone: someone reading only that passage gets the full point.",
      ],
    },
    {
      heading: "Extractability",
      items: [
        "Use short paragraphs (2–4 sentences) around key facts.",
        "Prefer declarative sentences over marketing hedging.",
        "Define terms on first use; avoid pronoun-heavy chains that lose context out of order.",
        "Summarize multi-step processes as ordered lists alongside the prose.",
      ],
    },
    {
      heading: "Completeness & trust",
      items: [
        "Cover the obvious follow-up questions on the same page.",
        "Date-stamp content that changes over time and keep it current.",
        "Attribute expertise clearly — who wrote/reviewed this and why that's credible.",
      ],
    },
  ],
};

const AEO_FAQ_STRUCTURE: Resource = {
  slug: "faq-content-structure-guide",
  category: "aeo",
  type: "Guide",
  title: "FAQ & content structure guide",
  description:
    "Design FAQ sections and page layouts that serve humans first and remain machine-extractable.",
  intro:
    "A good FAQ is not a keyword dump. It anticipates real decisions and objections, phrased the way customers actually ask them, structured so both people and parsers can navigate it.",
  sections: [
    {
      heading: "Choosing questions",
      items: [
        "Source questions from support tickets, sales calls and onboarding friction — not from keyword tools alone.",
        "Group by intent: pre-purchase, usage, troubleshooting, policy.",
        "One question per entry; split compound questions.",
      ],
    },
    {
      heading: "Writing answers",
      items: [
        "Answer in the first sentence; add nuance after.",
        "Keep each answer self-contained enough to be quoted out of context.",
        "Link deeper pages for detail instead of bloating the answer.",
        "Avoid duplicating identical answers across many pages — consolidate and canonicalize.",
      ],
    },
    {
      heading: "Page-level structure",
      items: [
        "Place FAQs where the related decision happens (product, pricing, docs) rather than one giant dumping-ground page.",
        "Use semantic HTML — real headings and definition-style structure, not accordion-only content hidden from non-JS clients.",
        "Mark genuine FAQ content with FAQPage structured data only where questions/answers are visible on the page.",
      ],
    },
  ],
};

const AEO_QUESTION_COVERAGE: Resource = {
  slug: "question-coverage-checklist",
  category: "aeo",
  type: "Checklist",
  title: "Question coverage checklist",
  description:
    "Audit whether your site answers the full journey of questions around your product or topic.",
  intro:
    "Answer visibility compounds when your domain reliably answers adjacent questions, not just head terms. Use this checklist to map coverage gaps across the whole journey.",
  sections: [
    {
      heading: "Map the journey",
      items: [
        "Awareness: do we answer the problems our product solves, independent of our product?",
        "Comparison: do we address alternatives and honest trade-offs?",
        "Decision: pricing, requirements, limitations, and who it's NOT for?",
        "Usage & retention: setup, troubleshooting, best practices?",
      ],
    },
    {
      heading: "Audit each stage",
      items: [
        "For every stage, list the ten questions a thoughtful buyer would ask.",
        "Mark each as: answered fully / answered thinly / missing.",
        "'Thinly answered' pages get expanded before new pages get created.",
      ],
    },
    {
      heading: "Close the gaps deliberately",
      items: [
        "Prioritize questions closest to conversion decisions.",
        "Prefer consolidating into strong existing pages over spawning near-duplicates.",
        "Re-audit quarterly; question spaces shift as products evolve.",
      ],
    },
  ],
};

const GEO_ENTITY_CLARITY: Resource = {
  slug: "entity-clarity-guide",
  category: "geo",
  type: "Guide",
  title: "Entity clarity guide",
  description:
    "Make it unambiguous who you are, what you offer, and how you relate to other entities AI systems encounter.",
  intro:
    "Generative systems reason over entities — organizations, products, people — and their relationships. If your brand's name, offering, and boundaries are stated inconsistently across the web, models have less confidence describing you.",
  sections: [
    {
      heading: "State the basics everywhere, identically",
      items: [
        "One official name, spelled the same way in your footer, about page, profiles and structured data.",
        "A concise 'what we do' sentence repeated verbatim where appropriate — consistency beats creativity for entity grounding.",
        "Explicit relationships: parent company, sister products, regions served.",
      ],
    },
    {
      heading: "Disambiguate deliberately",
      items: [
        "If your name collides with other brands or common words, provide distinguishing context early and often.",
        "Maintain a consistent author identity for content, with credentials on a linked bio page.",
        "Claim and align external profiles so third-party references corroborate your own statements.",
      ],
    },
    {
      heading: "Boundaries build confidence",
      items: [
        "Say plainly what you are not and do not offer.",
        "Keep terminology stable: renaming things frequently fragments your entity footprint.",
      ],
    },
  ],
};

const GEO_AI_DISCOVERABILITY: Resource = {
  slug: "ai-discoverability-checklist",
  category: "geo",
  type: "Checklist",
  title: "AI-discoverability checklist",
  description:
    "Practical checks for whether AI systems can access, parse, and attribute your content.",
  intro:
    "Before generative engines can cite you, they must be able to fetch your pages, render them, and understand them. This checklist covers the mechanical prerequisites most sites get wrong.",
  sections: [
    {
      heading: "Access",
      items: [
        "Decide your policy on AI crawler user-agents and reflect it accurately in robots.txt — neither blanket-blocking what you want included nor allowing what you don't.",
        "Key content is server-rendered or progressively enhanced, not locked behind client-side-only rendering.",
        "Pages return proper status codes; soft-404s and JS-only error states confuse retrieval.",
      ],
    },
    {
      heading: "Parseability",
      items: [
        "Semantic HTML: real headings, lists, tables — meaning carried by structure, not divs.",
        "Important statements appear as text, not baked into images.",
        "Structured data matches visible content and validates cleanly.",
      ],
    },
    {
      heading: "Attribution readiness",
      items: [
        "Clear titles and bylines so citations can be labeled correctly.",
        "Stable URLs for evergreen claims.",
        "Publish date and update dates exposed in metadata.",
      ],
    },
  ],
};

const GEO_CONTENT_CONTEXT: Resource = {
  slug: "content-context-guide",
  category: "geo",
  type: "Guide",
  title: "Content context guide",
  description:
    "Write passages that survive being lifted out of your page — context-complete sentences and definitions.",
  intro:
    "Generative answers assemble passages from many sources. Sentences that depend on the surrounding scroll for meaning get skipped. This guide trains a simple discipline: every key claim carries its own context.",
  sections: [
    {
      heading: "Self-contained statements",
      items: [
        "Name the subject inside each claim: 'Rankly audits websites' beats 'We audit them'.",
        "Replace vague quantifiers with precise ones you can stand behind.",
        "Introduce acronyms once, then prefer the full term in headings.",
      ],
    },
    {
      heading: "Definitions and framing",
      items: [
        "Open topical pages with a two-sentence definition of the subject.",
        "Contrast related concepts explicitly ('X differs from Y in that…') — models resolve relationships from such passages.",
        "Give examples concrete nouns: industries, scenarios, inputs/outputs.",
      ],
    },
    {
      heading: "Consistency",
      items: [
        "Keep facts synchronized across pages; contradictions reduce confidence in all of them.",
        "When something changes, update every page that asserts it, or remove the assertion.",
      ],
    },
  ],
};

const GEO_STRUCTURED_INFORMATION: Resource = {
  slug: "structured-information-guide",
  category: "geo",
  type: "Guide",
  title: "Structured information guide",
  description:
    "Organize specs, comparisons and processes so both people and generative systems can reuse them faithfully.",
  intro:
    "Well-structured information — tables, ordered procedures, explicit criteria — survives summarization far better than prose. Structure forces completeness and makes omissions visible.",
  sections: [
    {
      heading: "Tables for anything comparable",
      items: [
        "Specs, plans and feature comparisons belong in HTML tables with header cells, not screenshots.",
        "One row per item; one column per attribute; no merged-cell ambiguity.",
        "State units and conditions next to numbers.",
      ],
    },
    {
      heading: "Procedures as sequences",
      items: [
        "Numbered steps for anything sequential; each step starts with a verb and names its target.",
        "State prerequisites and expected outcomes at the start and end.",
        "Keep branching logic explicit ('If X, do Y; otherwise Z') rather than implied.",
      ],
    },
    {
      heading: "Criteria made explicit",
      items: [
        "Turn vague guidance ('choose what suits you') into checkable criteria.",
        "List constraints and edge cases — these are exactly what synthesis tools need to answer follow-ups accurately.",
      ],
    },
  ],
};

export const RESOURCES: Resource[] = [
  SEO_TECHNICAL,
  SEO_METADATA,
  SEO_SITEMAP_ROBOTS,
  SEO_STRUCTURED_DATA,
  AEO_ANSWER_READY,
  AEO_FAQ_STRUCTURE,
  AEO_QUESTION_COVERAGE,
  GEO_ENTITY_CLARITY,
  GEO_AI_DISCOVERABILITY,
  GEO_CONTENT_CONTEXT,
  GEO_STRUCTURED_INFORMATION,
];

/** Category order used by tabs and grouping on the index page. */
export const CATEGORY_ORDER: ResourceCategory[] = ["seo", "aeo", "geo"];

export function getResource(category: string, slug: string): Resource | null {
  if (!CATEGORY_ORDER.includes(category as ResourceCategory)) return null;
  return RESOURCES.find((r) => r.category === category && r.slug === slug) ?? null;
}

export function resourcesByCategory(category: ResourceCategory): Resource[] {
  return RESOURCES.filter((r) => r.category === category);
}
