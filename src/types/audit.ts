export type CheckStatus = "pass" | "warning" | "error";

export type FindingSeverity = "critical" | "high" | "medium" | "low" | "info";

export type PillarArea = "SEO" | "AEO" | "GEO";

export type AuditCategory = "technical" | "onpage" | "content" | "social" | "aeo" | "geo";

export interface HeadingItem {
  tag: "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  text: string;
  level: number;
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

/** A foundational structural failure that caps a pillar score. */
export interface ScoreCeiling {
  pillar: PillarArea;
  /** Applied ceiling (0–100). Final pillar score = min(raw, ceiling). */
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
  status: SignalStatus;
  impact: "high" | "medium" | "low";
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
  weight: number;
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

export interface ScoreBreakdown {
  technical: { earned: number; max: number };
  onpage: { earned: number; max: number };
  content: { earned: number; max: number };
  social: { earned: number; max: number };
  accessibility: { earned: number; max: number };
  totalSeo: { earned: number; max: number };
}

/** One scored subcategory inside a pillar breakdown row. */
export interface BreakdownRow {
  key: string;
  label: string;
  earned: number;
  max: number;
}

/** Machine-readable per-pillar breakdown (comparison-ready). */
export interface PillarScoreBreakdown {
  seo: { rows: BreakdownRow[]; raw: number; final: number };
  aeo: { rows: BreakdownRow[]; raw: number; final: number };
  geo: { rows: BreakdownRow[]; raw: number; final: number };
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
  scoreInterpretation: string;
  scoreDeductions?: ScoreDeduction[];
  scoreBreakdown?: ScoreBreakdown;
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
  /** Foundational failures that capped one or more pillars. */
  scoreCeilings?: ScoreCeiling[];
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
   * Visible FAQ/Q&A content detected WITHOUT matching FAQ schema — the
   * "schema exists ≠ answerable" distinction required for rigorous AEO.
   */
  visibleFaqOnly: boolean;
  /** Number of question headings immediately followed by an answer-like paragraph. */
  answerBlocksCount: number;
  hasAuthor: boolean;
  /** Organization / WebSite entity schemas explicitly present. */
  hasOrganizationSchema: boolean;
  hasWebSiteSchema: boolean;
  /** sameAs arrays detected inside JSON-LD (entity corroboration). */
  sameAsCount: number;
  /** <meta name="...site_name..." > or og:site_name value. */
  siteName?: string;
}
