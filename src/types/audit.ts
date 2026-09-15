export type CheckStatus = "pass" | "warning" | "error";

export type FindingSeverity = "critical" | "high" | "medium" | "low" | "info";

export type PillarArea = "SEO" | "AEO" | "GEO";

export type AuditCategory = "technical" | "onpage" | "content" | "social" | "aeo" | "geo";

export interface HeadingItem {
  tag: "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  text: string;
  level: number;
}

/** One question/answer pair — from FAQ JSON-LD or from visible FAQ markup. */
export interface FaqQaEntry {
  question: string;
  answer: string;
}

export interface AuditCheck {
  id: string;
  category: AuditCategory;
  area?: PillarArea;
  title: string;
  description: string;
  status: CheckStatus;
  severity: FindingSeverity;
  value?: string | number | boolean | null;
  expected?: string;
  /** What Rankly actually detected — paired with `expected` as evidence. */
  actual?: string;
  details?: string;
  codeSnippet?: string;
  recommendation?: string;
  impact: "high" | "medium" | "low";
  /**
   * Deterministic effort taxonomy (LOW / MEDIUM / HIGH) used to split
   * recommendations into QUICK WINS vs DEEP FIXES. Set by the analyzer —
   * never guessed at display time.
   */
  effort?: "low" | "medium" | "high";
  /**
   * True when Rankly could not collect reliable evidence for this check
   * (e.g. sitemap fetch blocked). NOT-VERIFIED signals are excluded from
   * scoring and surfaced in the COULDN'T VERIFY section instead.
   */
  notVerified?: boolean;
}

/**
 * A foundational structural failure that caps a pillar score — or, with
 * pillar "Overall", the weighted overall score itself. Overall-level gates
 * (foundational failures, unresolved critical/high findings, non-passed
 * checks) MUST use "Overall": recording an overall-derived cap value under a
 * pillar name misattributes the math in every consumer.
 */
export interface ScoreCeiling {
  pillar: PillarArea | "Overall";
  /** Applied ceiling (0–100). Final score = min(pre-ceiling value, ceiling). */
  ceiling: number;
  /** Human-readable reason shown in the SCORE CEILING UI. */
  reason: string;
  /** Stable machine identifier, e.g. "seo-indexability-blocked". */
  code: string;
}

/**
 * Audit confidence describes how COMPLETE the evidence collection was.
 * This is NOT a quality score and says nothing about the audited website.
 */
export interface AuditConfidence {
  /** 0–100 deterministic evidence-coverage percentage. */
  percent: number;
  htmlFetched: boolean;
  robotsChecked: boolean;
  sitemapChecked: boolean;
  structuredDataParsed: boolean;
  /** Short human notes for anything that reduced coverage. */
  notes: string[];
}

export type SignalStatus = "PASS" | "WARN" | "FAIL" | "NOT_VERIFIED";

export interface SignalMatrixEntry {
  signal: string;
  pillar: PillarArea;
  status: SignalStatus;
  impact: "high" | "medium" | "low";
  /** Deterministic evidence from the corresponding audit check. */
  evidence: string;
  /** Empty for passing signals; otherwise the check's specific remediation. */
  recommendation?: string;
}

/** Something Rankly genuinely could not inspect — trust section. */
export interface UnverifiedItem {
  item: string;
  reason: string;
}

/** One entry of the deterministic "WHY YOUR SCORE ISN'T HIGHER" list. */
export interface ScoreImpactFactor {
  checkId: string;
  title: string;
  pillar: PillarArea;
  category: AuditCategory;
  /** Points lost, derived directly from the scoring engine (never guessed). */
  pointsLost: number;
  severity: FindingSeverity;
  reason: string;
}

/**
 * One score milestone diagnostic band (90 / 95 / 98 / 100), derived from
 * deterministic scoring math — never certification eligibility.
 */
export interface ScoreMilestone {
  threshold: number;
  label: string;
  /** Missing points between the current score and this milestone. */
  gap: number;
  /** Highest-impact factors blocking this milestone (deterministic order). */
  blockers: Array<{ checkId: string; title: string; lost: number; reason: string }>;
  /** Short statement of what the milestone would require. */
  summary: string;
}

/** Effort/impact-tagged remediation split into QUICK WINS and DEEP FIXES. */
export interface RemediationItem {
  id: string;
  title: string;
  pillar: PillarArea;
  reason: string;
  recommendation: string;
  effort: "low" | "medium" | "high";
  impact: "high" | "medium" | "low";
  pointsLost: number;
}

/** Ordered next-steps roadmap derived from impact/severity/effort. */
export interface PriorityStep {
  rank: number;
  title: string;
  pillar: PillarArea;
  pointsLost: number;
  severity: FindingSeverity;
  effort: "low" | "medium" | "high";
  rationale: string;
}

export interface CategoryScore {
  category: AuditCategory;
  name: string;
  score: number;
  passedCount: number;
  warningCount: number;
  errorCount: number;
  summary: string;
}

export interface PillarScore {
  area: PillarArea;
  name: string;
  score: number;
  verdict: string;
  summary: string;
  signalsCount: number;
}

export interface AiRecommendation {
  id: string;
  title: string;
  findingSummary: string;
  whyItMatters: string;
  actionableFix: string;
  codeExample?: string;
  suggestedCopy?: string;
  priority: "critical" | "important" | "recommended";
  estimatedEffort: "quick" | "moderate" | "involved";
  affectedCategory: AuditCategory;
  area?: PillarArea;
}

export interface AuditSnapshot {
  domain: string;
  title: string;
  titleLength: number;
  metaDescriptionPresent: boolean;
  metaDescriptionLength: number;
  h1Count: number;
  h1Text?: string;
  totalImages: number;
  imagesMissingAlt: number;
  internalLinksCount: number;
  externalLinksCount: number;
  hasSchemaJsonLd: boolean;
  schemaTypesCount: number;
  schemaTypes: string[];
  hasOpenGraph: boolean;
  hasTwitterCard: boolean;
  wordCount: number;
  isHttps: boolean;
  httpStatus: number;
  responseTimeMs: number;
  contentType: string;
  headingCounts: {
    h1: number;
    h2: number;
    h3: number;
    h4: number;
  };
}

export interface AeoSignals {
  questionOrientedHeadings: number;
  clearAnswerSections: number;
  faqStructureDetected: boolean;
  structuredDataDetected: boolean;
  conciseAnswerBlocks: number;
  score: number;
  verdict: string;
  summary: string;
}

export interface GeoSignals {
  semanticStructure: "Strong" | "Moderate" | "Weak";
  entityClarity: "Strong" | "Moderate" | "Weak";
  structuredData: "Strong" | "Moderate" | "Weak";
  authorInfoDetected: boolean;
  topicalHierarchy: "Strong" | "Moderate" | "Weak";
  citationFriendlySections: "Strong" | "Moderate" | "Weak";
  score: number;
  verdict: string;
  summary: string;
}

export interface VisibilityRadarMetrics {
  technical: number;
  onpage: number;
  content: number;
  social: number;
  aeo: number;
  geo: number;
}

export type PageType =
  | "Homepage"
  | "Product / SaaS"
  | "Blog / Article"
  | "Portfolio"
  | "E-commerce"
  | "Documentation"
  | "Unknown";

export interface ScoreDeduction {
  checkId: string;
  category: AuditCategory;
  area: PillarArea;
  impact: number;
  reason: string;
}

/** One scored subcategory inside a pillar breakdown row. */
export interface BreakdownRow {
  key: string;
  label: string;
  earned: number;
  max: number;
}

/**
 * Canonical score accounting: every final number reconstructable from raw
 * values, explicit unearned points, and ceiling/gate effects. A ceiling is
 * NOT a deduction — deductions explain points missing from raw; ceilings and
 * gates cap the score afterwards. Derived in exactly one place (the scoring
 * engine); every consumer renders it verbatim.
 */
export interface PillarAccounting {
  /** Earned rubric points before any ceiling. */
  raw: number;
  /** Rubric maximum (100 for every pillar). */
  max: number;
  /** Points left on the table inside raw (Σ max−earned, explained per check). */
  unearnedTotal: number;
  unearned: Array<{ checkId: string; title: string; lost: number }>;
  /** Pillar-level ceilings only (overall gates live under overall.gates). */
  ceilings: Array<{ code: string; ceiling: number; reason: string }>;
  /** min(raw, ceilings…) — the canonical pillar final. */
  final: number;
}

export interface ScoreAccounting {
  seo: PillarAccounting;
  aeo: PillarAccounting;
  geo: PillarAccounting;
  overall: {
    /** round(SEO×0.5 + AEO×0.25 + GEO×0.25) from canonical pillar finals. */
    weighted: number;
    /** Overall-level gates only (never pillar ceilings). */
    gates: Array<{ code: string; cap: number; reason: string }>;
    /** min(weighted, gates…) — the canonical overall score. */
    final: number;
  };
}

/** Machine-readable per-pillar breakdown (comparison-ready). */
export interface PillarScoreBreakdown {
  seo: { rows: BreakdownRow[]; raw: number; final: number };
  aeo: { rows: BreakdownRow[]; raw: number; final: number };
  geo: { rows: BreakdownRow[]; raw: number; final: number };
}

/* ------------------------------------------------------------------ */
/*  PAGE INTELLIGENCE (deterministic, evidence-derived)                */
/* ------------------------------------------------------------------ */

/** Image-quality signals measured on the fetched page ONLY. */
export interface ImageQualitySignals {
  total: number;
  /** Images with NO alt attribute at all. */
  missingAlt: number;
  /** Images with alt="" (decorative marker — distinct from missing). */
  emptyAlt: number;
  imagesWithDimensions: number;
  imagesWithoutDimensions: number;
  /** Format counts derived from src extensions (.jpg/.png/.webp/…). */
  formats: Record<string, number>;
}

/** Page-level link-graph signals (single page fetched — never a site crawl). */
export interface LinkGraphSignals {
  internalCount: number;
  externalCount: number;
  /**
   * Internal links whose anchor text is generic ("click here", "read more"…)
   * or empty — weak for both crawlers and answer engines.
   */
  weakAnchorCount: number;
  /** Up to five trimmed examples of weak anchor text, deterministic order. */
  weakAnchorExamples: string[];
  emptyAnchorCount: number;
}

/** Structured-data profile with per-type detection + consistency signals. */
export interface StructuredDataProfile {
  validBlocks: number;
  invalidBlocks: number;
  schemaTypes: string[];
  /** How many @type values appear in more than one JSON-LD block. */
  duplicateTypeCount: number;
  organization: boolean;
  website: boolean;
  breadcrumb: boolean;
  faq: boolean;
  article: boolean;
}

/** Entity identity corroboration (GEO readiness evidence). */
export interface EntityIdentityProfile {
  /** og:site_name / meta site name when present. */
  metaSiteName: string | null;
  /** Organization/WebSite name declared inside JSON-LD when present. */
  schemaName: string | null;
  /** true = agree · false = conflict · null = fewer than two sources. */
  namesAgree: boolean | null;
  sameAsCount: number;
  hasAuthorSignals: boolean;
  /** Canonical host matches the fetched host (domain consistency). */
  canonicalHostConsistent: boolean | null;
}

/**
 * AEO answer metrics. answerCoveragePercent is mathematically defined as
 * round(100 × questionHeadingsWithAnswer ÷ questionHeadings) and is null
 * (NOT VERIFIED) when the page exposes zero question headings.
 */
export interface AeoAnswerMetrics {
  questionHeadings: number;
  questionHeadingsWithAnswer: number;
  answerCoveragePercent: number | null;
  faqLikePatterns: boolean;
  faqSchemaPresent: boolean;
  /** Visible FAQ content WITHOUT matching FAQ schema — consistency issue. */
  visibleFaqWithoutSchema: boolean | null;
  /** Specific question headings identified as lacking direct self-contained answers. */
  uncoveredQuestions?: string[];
}

/**
 * Content freshness. Populated ONLY from dates the page itself publishes
 * trustworthily (article:* metas or JSON-LD datePublished/dateModified).
 * Never inferred from the crawl date.
 */
export interface ContentFreshness {
  publishedAt: string | null;
  modifiedAt: string | null;
  /** Which trustworthy source supplied the dates ("meta" | "jsonld"). */
  source: string | null;
}

/**
 * Deterministic page intelligence: measurable facts about THE FETCHED PAGE,
 * computed by the engine and rendered verbatim. AI never writes these.
 * Anything Rankly cannot measure is reported as NOT VERIFIED (null), never
 * invented.
 */
export interface PageIntelligence {
  content: {
    wordCount: number;
    headingDistribution: { h1: number; h2: number; h3: number; h4plus: number };
    paragraphCount: number;
    /** Images per 100 words (null when the page has no words to ratio against). */
    imagesPer100Words: number | null;
    ogCoverage: { title: boolean; description: boolean; image: boolean };
    twitterCoverage: { card: boolean; title: boolean; image: boolean };
  };
  links: LinkGraphSignals;
  images: ImageQualitySignals;
  structuredData: StructuredDataProfile;
  entity: EntityIdentityProfile;
  aeo: AeoAnswerMetrics;
  freshness: ContentFreshness;
}

export interface SeoAuditReport {
  id: string; // e.g. "RKL-8F31A2"
  url: string;
  domain: string;
  title: string;
  pageType?: PageType;
  timestamp: string;
  formattedDate: string;
  overallScore: number;
  /**
   * Deterministic scoring-rubric version that produced this report's scores.
   * Bumped ONLY when the rubric changes in a way that makes old scores
   * incomparable. Certification requires the current supported version;
   * older reports keep rendering but can never certify.
   */
  scoreVersion?: string;
  scoreInterpretation: string;
  scoreDeductions?: ScoreDeduction[];
  executiveSummary: {
    headline: string;
    subheadline: string;
    keyIssues: string[];
  };
  pillars: {
    seo: PillarScore;
    aeo: PillarScore;
    geo: PillarScore;
  };
  categories: Record<AuditCategory, CategoryScore>;
  summary: {
    criticalCount: number;
    warningCount: number;
    passedCount: number;
    totalChecks: number;
  };
  snapshot: AuditSnapshot;
  headingTree: HeadingItem[];
  aeoSignals: AeoSignals;
  geoSignals: GeoSignals;
  visibilityRadar: VisibilityRadarMetrics;
  checks: AuditCheck[];
  aiInsight: {
    isAvailable: boolean;
    overview: string;
    strengths: string[];
    topPriorities: string[];
  };
  recommendations: AiRecommendation[];
  nextSteps: Array<{
    stepNumber: number;
    title: string;
    rationale: string;
    area: PillarArea;
  }>;
  technicalDetails: {
    protocol: string;
    httpStatus: number;
    responseTimeMs: number;
    contentType: string;
    contentLengthBytes: number;
    redirectCount: number;
    canonicalUrl?: string;
    robotsTxtStatus: string;
    sitemapStatus: string;
    viewport?: string;
    robotsMeta?: string;
  };

  /* ------------------------------------------------------------------ */
  /*  Report intelligence (v2 — all optional so legacy saved reports     */
  /*  without these fields keep rendering unchanged).                    */
  /* ------------------------------------------------------------------ */

  /** Raw pillar scores BEFORE foundational ceilings were applied. */
  rawPillarScores?: { seo: number; aeo: number; geo: number };
  /** Foundational failures that capped one or more pillars (or overall). */
  scoreCeilings?: ScoreCeiling[];
  /**
   * Canonical score accounting (raw → unearned → ceilings/gates → final).
   * Optional so legacy saved reports keep rendering unchanged.
   */
  scoreAccounting?: ScoreAccounting;
  /** Per-pillar subcategory breakdown (machine-readable, comparison-ready). */
  pillarBreakdown?: PillarScoreBreakdown;
  /** Evidence-collection completeness (NOT a quality score). */
  auditConfidence?: AuditConfidence;
  /** Largest score-impacting factors, derived from the scoring engine. */
  whyNotHigher?: ScoreImpactFactor[];
  /** Compact signal status matrix for the report UI. */
  signalMatrix?: SignalMatrixEntry[];
  /** Things Rankly genuinely could not inspect. Never fabricated. */
  couldntVerify?: UnverifiedItem[];
  /** LOW-effort / high-impact remediations. */
  quickWins?: RemediationItem[];
  /** HIGH/MEDIUM-effort strategic remediations. */
  deepFixes?: RemediationItem[];
  /**
   * Deterministic page intelligence (measurable facts about the fetched
   * page). Optional so legacy saved reports keep rendering unchanged.
   * AI never writes any of these values.
   */
  pageIntelligence?: PageIntelligence;
  /**
   * Deterministic score milestone diagnostics, derived from scoring math.
   * They are not certification thresholds; optional for legacy reports.
   */
  milestones?: ScoreMilestone[];
}


export interface RawFetchResult {
  url: string;
  finalUrl: string;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  html: string;
  responseTimeMs: number;
  redirectCount: number;
  isHttps: boolean;
  contentType: string;
  contentLength: number;
}

export interface AuxiliaryFetchResult {
  url: string;
  status: number;
  content: string;
  exists: boolean;
}

export interface ParsedSeoDoc {
  title?: string;
  metaDescription?: string;
  canonicalUrl?: string;
  viewport?: string;
  robotsMeta?: string;
  h1s: string[];
  h2s: string[];
  h3s: string[];
  h4s: string[];
  h5s: string[];
  h6s: string[];
  allHeadingsInOrder: { tag: string; text: string }[];
  headingTree: HeadingItem[];
  images: {
    src?: string;
    alt?: string;
    hasAlt: boolean;
    hasDimensions: boolean;
  }[];
  internalLinks: { href: string; text: string; isEmpty: boolean }[];
  externalLinks: { href: string; text: string; rel?: string; target?: string }[];
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogUrl?: string;
  twitterCard?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
  jsonLdBlocks: Record<string, unknown>[];
  schemaTypes: string[];
  /** JSON-LD scripts that failed to parse — evidence of broken structured data. */
  invalidJsonLdCount: number;
  faviconUrl?: string;
  lang?: string;
  wordCount: number;
  rawTextLength: number;
  questionHeadingsCount: number;
  faqDetected: boolean;
  /** FAQPage / QAPage schema detected in JSON-LD. */
  faqSchemaDetected: boolean;
  /**
   * Question/answer pairs declared in FAQPage/QAPage JSON-LD (all blocks,
   * including @graph members and top-level arrays). Used ONLY to verify
   * that structured FAQ data faithfully mirrors visible FAQ content —
   * never to invent findings.
   */
  faqSchemaEntries: FaqQaEntry[];
  /**
   * Question/answer pairs extracted from visible FAQ markup (FAQ sections
   * and details/summary accordions). Paired with `faqSchemaEntries` for
   * the FAQ schema-consistency check.
   */
  visibleFaqEntries: FaqQaEntry[];  /**
   * Visible FAQ/Q&A content detected WITHOUT matching FAQ schema — the
   * "schema exists ≠ answerable" distinction required for rigorous AEO.
   */
  visibleFaqOnly: boolean;
  /** Number of question headings immediately followed by an answer-like paragraph. */
  answerBlocksCount: number;
  /** Specific question headings identified as lacking direct self-contained answers. */
  uncoveredQuestions: string[];
  hasAuthor: boolean;
  /** Organization / WebSite entity schemas explicitly present. */
  hasOrganizationSchema: boolean;
  hasWebSiteSchema: boolean;
  /** sameAs arrays detected inside JSON-LD (entity corroboration). */
  sameAsCount: number;
  /** <meta name="...site_name..." > or og:site_name value. */
  siteName?: string;
  /** Number of <p> elements present at parse time (content density signal). */
  paragraphCount: number;
  /**
   * Trustworthy freshness dates — populated ONLY from article:* metas or
   * JSON-LD datePublished/dateModified (never guessed from crawl time).
   * `dateSource` names which source supplied them ("meta" | "jsonld").
   */
  publishedAt?: string;
  modifiedAt?: string;
  dateSource?: "meta" | "jsonld";
  /** BreadcrumbList schema detected in JSON-LD. */
  hasBreadcrumbSchema: boolean;
  /** Article/BlogPosting/NewsArticle schema detected in JSON-LD. */
  hasArticleSchema: boolean;
}
