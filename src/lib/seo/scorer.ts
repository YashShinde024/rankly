import {
  AuditCategory,
  AuditCheck,
  CategoryScore,
  PillarArea,
  PillarScore,
  AeoSignals,
  GeoSignals,
  VisibilityRadarMetrics,
  ParsedSeoDoc,
  PageType,
  ScoreCeiling,
  AuditConfidence,
  SignalMatrixEntry,
  UnverifiedItem,
  ScoreImpactFactor,
  ScoreMilestone,
  RemediationItem,
  PriorityStep,
  BreakdownRow,
  PillarScoreBreakdown,
  SignalStatus,
  ScoreAccounting,
} from "@/types/audit";

/* ================================================================== */
/*  SCORING MODEL v3 — documented, deterministic, testable             */
/* ================================================================== */

/**
 * RUBRIC VERSION — bump ONLY when the deterministic rubric changes in a way
 * that makes older scores incomparable. Persisted on every report and on
 * certification records; verification refuses stale versions.
 */
export const SCORE_VERSION = "3";

/**
 * Pillar composition (all pillars sum to exactly 100 raw points):
 *
 *   SEO — six documented subcategories (weights in overall: 50%):
 *     · Technical Foundation      22  https 6 · status 5 · response 4 ·
 *                                     content-type 2 · viewport 3 · sitemap 2
 *     · Metadata & On-page        24  title 7 · description 5 · h1 4 ·
 *                                     hierarchy 4 · alt 4 (quality-based)
 *     · Content Depth & Schema    16  word-count 7 · lang 2 · valid typed
 *                                     JSON-LD 3 · paragraph structure 4
 *     · Links & Images            12  internal links 5 · empty anchors 2 ·
 *                                     anchor quality 2 · image dimensions 3
 *     · Indexability & Crawl       9  noindex 6 · robots.txt 3
 *     · Social & Sharing Cards    17  og:title 4 · og:description 2 ·
 *                                     og:image 5 · twitter:card 3 ·
 *                                     og:url identity 1 · twitter:title 2
 *
 *   AEO (25%) — answerability + coverage dominate:
 *     · Question headings          22
 *     · Question→answer blocks     30  ← heaviest signal
 *     · Answer coverage           12  ← every question answered
 *     · FAQ pattern                12
 *     · FAQ/schema consistency      9
 *     · Answer depth               15
 *
 *   GEO (25%) — generative visibility READINESS:
 *     · Entity schema graph        24
 *     · Entity corroboration       18
 *     · Entity graph depth         12
 *     · Semantic hierarchy         16
 *     · Attribution/provenance     15
 *     · Identity consistency       15
 */

const CATEGORY_NAMES: Record<AuditCategory, string> = {
  technical: "Technical SEO",
  onpage: "On-page SEO",
  content: "Content Structure",
  social: "Metadata & Social",
  aeo: "Answer Engine Optimization",
  geo: "Generative Engine Optimization",
};

export function getScoreInterpretation(score: number): string {
  // v3 calibration — deliberately harder than v1.
  if (score >= 100) return "Flawless — top of the elite tier";
  if (score >= 98) return "Exceptional — elite tier";
  if (score >= 95) return "Excellent, but short of certification";
  if (score >= 90) return "Exceptional foundation";
  if (score >= 80) return "Strong, with room to refine";
  if (score >= 70) return "Good, but important gaps remain";
  if (score >= 50) return "Needs focused improvement";
  if (score >= 25) return "Several important issues need attention";
  return "Major improvements recommended";
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

type CheckMap = Map<string, AuditCheck>;

/** Points earned for a specific check id under a strict rubric. */
function earn(
  map: CheckMap,
  id: string,
  rubric: { pass?: number; warning?: number; error?: number }
): { earned: number; max: number; present: boolean } {
  const check = map.get(id);
  const max = rubric.pass ?? 0;
  if (!check || check.notVerified) {
    // Missing or unverifiable evidence earns nothing but is NOT counted as a
    // hard failure when the check itself was never collected.
    return { earned: 0, max, present: Boolean(check) };
  }
  if (check.status === "pass") return { earned: max, max, present: true };
  if (check.status === "warning") {
    // Deterministic tiered scoring for response time:
    // <400ms: pass (4)
    // 400-600ms: warning / low severity -> 3 pts
    // 600-800ms: warning / medium severity (acceptable) -> 2 pts
    // 800-1200ms: warning / medium severity (weak) -> 1 pt
    if (id === "tech-response-time") {
      if (check.severity === "low") return { earned: 3, max, present: true };
      const ms = typeof check.actual === "string" ? parseInt(check.actual.replace(/[^0-9]/g, ""), 10) : 0;
      if (ms > 0 && ms <= 800) return { earned: 2, max, present: true };
      return { earned: 1, max, present: true };
    }
    return { earned: rubric.warning ?? 0, max, present: true };
  }
  return { earned: rubric.error ?? 0, max, present: true };
}

const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
};

const EFFORT_ORDER: Record<string, number> = { low: 0, medium: 1, high: 2 };

export interface ScoringEvidence {
  /** The main HTML document was fetched and parsed. */
  htmlFetched: boolean;
  /** The robots.txt probe produced a DEFINITIVE result (found or confirmed absent). */
  robotsVerified: boolean;
  /** The sitemap.xml probe produced a DEFINITIVE result. */
  sitemapVerified: boolean;
}

export function calculateIntelligenceScores(
  checks: AuditCheck[],
  doc: ParsedSeoDoc,
  pageType: PageType = "Unknown",
  evidence: ScoringEvidence = {
    htmlFetched: true,
    robotsVerified: true,
    sitemapVerified: true,
  }
): {
  overallScore: number;
  scoreInterpretation: string;
  scoreDeductions: import("@/types/audit").ScoreDeduction[];
  scoreAccounting: import("@/types/audit").ScoreAccounting;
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
  aeoSignals: AeoSignals;
  geoSignals: GeoSignals;
  visibilityRadar: VisibilityRadarMetrics;
  summary: {
    criticalCount: number;
    warningCount: number;
    passedCount: number;
    totalChecks: number;
  };
  nextSteps: Array<{
    stepNumber: number;
    title: string;
    rationale: string;
    area: PillarArea;
  }>;
  /* v3 report intelligence */
  rawPillarScores: { seo: number; aeo: number; geo: number };
  scoreCeilings: ScoreCeiling[];
  pillarBreakdown: PillarScoreBreakdown;
  auditConfidence: AuditConfidence;
  whyNotHigher: ScoreImpactFactor[];
  signalMatrix: SignalMatrixEntry[];
  couldntVerify: UnverifiedItem[];
  quickWins: RemediationItem[];
  deepFixes: RemediationItem[];
  /* v3 scoring model */
  scoreVersion: string;
  milestones: ScoreMilestone[];
} {
  const checkMap: CheckMap = new Map();
  const categoryGroups: Record<AuditCategory, AuditCheck[]> = {
    technical: [],
    onpage: [],
    content: [],
    social: [],
    aeo: [],
    geo: [],
  };

  let criticalCount = 0;
  let warningCount = 0;
  let passedCount = 0;

  for (const check of checks) {
    if (!checkMap.has(check.id)) checkMap.set(check.id, check);
    if (categoryGroups[check.category]) categoryGroups[check.category].push(check);
    if (check.notVerified) continue; // unverifiable evidence never affects counts
    if (check.status === "error") criticalCount++;
    else if (check.status === "warning") warningCount++;
    else passedCount++;
  }

  /* ---------------------------------------------------------------- */
  /* 1. SEO pillar — six documented subcategories                     */
  /* ---------------------------------------------------------------- */

  interface Row {
    key: string;
    label: string;
    earned: number;
    max: number;
    factors: { checkId: string; lost: number }[];
  }

  const mkRows = (defs: Array<{ key: string; label: string; parts: Array<{ id: string; label: string; rubric: { pass: number; warning?: number; error?: number } }> }>): Row[] =>
    defs.map(({ key, label, parts }) => {
      let earned = 0;
      let max = 0;
      const factors: { checkId: string; lost: number }[] = [];
      for (const p of parts) {
        const r = earn(checkMap, p.id, p.rubric);
        earned += r.earned;
        max += r.max;
        const lost = r.max - r.earned;
        if (lost > 0 && checkMap.has(p.id) && !checkMap.get(p.id)!.notVerified) {
          factors.push({ checkId: p.id, lost });
        }
      }
      return { key, label, earned, max, factors };
    });

  const seoRows = mkRows([
    {
      key: "technical",
      label: "Technical Foundation",
      parts: [
        { id: "tech-https", label: "HTTPS", rubric: { pass: 6, error: 0 } },
        { id: "tech-status", label: "HTTP status", rubric: { pass: 5, warning: 2, error: 0 } },
        { id: "tech-response-time", label: "Response time", rubric: { pass: 4, warning: 2, error: 0 } },
        { id: "tech-content-type", label: "Content type", rubric: { pass: 2, warning: 1 } },
        { id: "tech-viewport", label: "Mobile viewport", rubric: { pass: 3, warning: 1, error: 0 } },
        { id: "tech-sitemap", label: "XML sitemap", rubric: { pass: 2, warning: 0 } },
      ],
    },
    {
      key: "onpage",
      label: "Metadata & On-page",
      parts: [
        { id: "onpage-title", label: "Title tag", rubric: { pass: 7, warning: 3, error: 0 } },
        { id: "onpage-meta-desc", label: "Meta description", rubric: { pass: 5, warning: 2, error: 0 } },
        { id: "onpage-h1", label: "H1 heading", rubric: { pass: 4, warning: 2, error: 0 } },
        { id: "onpage-hierarchy", label: "Heading hierarchy", rubric: { pass: 4, warning: 2 } },
        { id: "onpage-images-alt", label: "Image alt text", rubric: { pass: 4, warning: 2, error: 0 } },
      ],
    },
    {
      key: "content",
      label: "Content Depth & Schema",
      parts: [
        { id: "content-word-count", label: "Content depth", rubric: { pass: 7, warning: 3 } },
        { id: "content-lang", label: "Language declaration", rubric: { pass: 2, warning: 0 } },
        { id: "content-schema", label: "Valid JSON-LD", rubric: { pass: 3, warning: 1 } },
        { id: "content-paragraph-structure", label: "Paragraph structure", rubric: { pass: 4, warning: 2 } },
      ],
    },
    {
      key: "links",
      label: "Links & Images",
      parts: [
        { id: "onpage-links-internal", label: "Internal links", rubric: { pass: 5, warning: 2, error: 0 } },
        { id: "onpage-links-empty", label: "Anchor completeness", rubric: { pass: 2, warning: 0 } },
        { id: "onpage-anchor-quality", label: "Anchor quality", rubric: { pass: 2, warning: 0 } },
        { id: "onpage-images-dimensions", label: "Image dimensions", rubric: { pass: 3, warning: 0 } },
      ],
    },
    {
      key: "indexability",
      label: "Indexability & Crawl",
      parts: [
        { id: "tech-indexability", label: "Index directives", rubric: { pass: 6, error: 0 } },
        { id: "tech-robots", label: "robots.txt", rubric: { pass: 3, warning: 0 } },
      ],
    },
    {
      key: "social",
      label: "Social & Sharing Cards",
      parts: [
        { id: "social-og-title", label: "og:title", rubric: { pass: 4, warning: 1, error: 0 } },
        { id: "social-og-desc", label: "og:description", rubric: { pass: 2, warning: 0 } },
        { id: "social-og-image", label: "og:image", rubric: { pass: 5, warning: 2, error: 0 } },
        { id: "social-twitter-card", label: "twitter:card", rubric: { pass: 3, warning: 1 } },
        { id: "social-og-url-consistency", label: "og:url identity", rubric: { pass: 1, warning: 0 } },
        { id: "social-twitter-title", label: "twitter:title", rubric: { pass: 2, warning: 0 } },
      ],
    },
  ]);

  const seoRaw = Math.round(
    seoRows.reduce((acc, r) => acc + r.earned, 0)
  );

  /* ---------------------------------------------------------------- */
  /* 2. AEO pillar                                                    */
  /* ---------------------------------------------------------------- */

  const aeoRubrics: Record<string, { pass: number; warning?: number; error?: number }> = {
    "aeo-qa-structure": { pass: 22, warning: 9, error: 0 },
    "aeo-answer-blocks": { pass: 30, warning: 10, error: 0 },
    "aeo-answer-coverage": { pass: 12, warning: 6 },
    "aeo-faq-pattern": { pass: 12, warning: 5 },
    "aeo-faq-schema-consistency": { pass: 9, warning: 3 },
    "aeo-concise-answers": { pass: 15, warning: 7, error: 0 },
  };

  const aeoRows: Row[] = [
    { key: "question-coverage", label: "Question Coverage", id: "aeo-qa-structure", max: 22 },
    { key: "answerability", label: "Answerability", id: "aeo-answer-blocks", max: 30 },
    { key: "answer-completeness", label: "Answer Completeness", id: "aeo-answer-coverage", max: 12 },
    { key: "faq-pattern", label: "FAQ Pattern", id: "aeo-faq-pattern", max: 12 },
    { key: "faq-consistency", label: "Schema Consistency", id: "aeo-faq-schema-consistency", max: 9 },
    { key: "answer-depth", label: "Answer Depth", id: "aeo-concise-answers", max: 15 },
  ].map((r) => {
    const res = earn(checkMap, r.id, aeoRubrics[r.id]);
    const factors: { checkId: string; lost: number }[] = [];
    if (res.max - res.earned > 0 && checkMap.has(r.id) && !checkMap.get(r.id)!.notVerified) {
      factors.push({ checkId: r.id, lost: res.max - res.earned });
    }
    return { key: r.key, label: r.label, earned: res.earned, max: r.max, factors };
  });

  const aeoRaw = Math.round(aeoRows.reduce((acc, r) => acc + r.earned, 0));

  /* ---------------------------------------------------------------- */
  /* 3. GEO pillar                                                    */
  /* ---------------------------------------------------------------- */

  const geoDefs = [
    { id: "geo-structured-data", max: 24, rubric: { pass: 24, warning: 10, error: 0 }, key: "entity-schema", label: "Entity Schema Graph" },
    { id: "geo-entity-corroboration", max: 18, rubric: { pass: 18, warning: 8, error: 0 }, key: "corroboration", label: "Entity Corroboration" },
    { id: "geo-entity-depth", max: 12, rubric: { pass: 12, warning: 6 }, key: "entity-depth", label: "Entity Graph Depth" },
    { id: "geo-semantic-structure", max: 16, rubric: { pass: 16, warning: 8, error: 0 }, key: "hierarchy", label: "Semantic Hierarchy" },
    { id: "geo-author-provenance", max: 15, rubric: { pass: 15, warning: 6, error: 0 }, key: "provenance", label: "Attribution & Provenance" },
    { id: "geo-identity-consistency", max: 15, rubric: { pass: 15, warning: 6 }, key: "identity", label: "Identity Consistency" },
  ];
  const geoRows: Row[] = geoDefs.map((d) => {
    const r = earn(checkMap, d.id, d.rubric);
    const factors: { checkId: string; lost: number }[] = [];
    if (r.max - r.earned > 0 && checkMap.has(d.id) && !checkMap.get(d.id)!.notVerified) {
      factors.push({ checkId: d.id, lost: r.max - r.earned });
    }
    return { key: d.key, label: d.label, earned: r.earned, max: d.max, factors };
  });

  const geoRaw = Math.round(geoRows.reduce((acc, r) => acc + r.earned, 0));

  /* ---------------------------------------------------------------- */
  /* 4. Foundational failures → SCORE CEILINGS                        */
  /* ---------------------------------------------------------------- */

  const scoreCeilings: ScoreCeiling[] = [];
  const seoFinalBase = seoRaw;
  const aeoFinalBase = aeoRaw;
  const geoFinalBase = geoRaw;

  const findCheck = (id: string): AuditCheck | undefined => checkMap.get(id);
  const indexabilityCheck = findCheck("tech-indexability");
  const canonicalCheck = findCheck("tech-canonical");
  const httpsCheck = findCheck("tech-https");
  const statusCheck = findCheck("tech-status");
  const brokenSchema = doc.invalidJsonLdCount > 0;
  const hasAnyEntitySchema = doc.hasOrganizationSchema || doc.hasWebSiteSchema;
  const hasIdentitySignal = hasAnyEntitySchema || doc.sameAsCount >= 1 || doc.siteName !== undefined;

  // SEO ceilings — foundational crawl/index failures.
  if (indexabilityCheck?.status === "error") {
    scoreCeilingPush(scoreCeilings, {
      pillar: "SEO",
      ceiling: 40,
      reason: "Indexing is blocked by a noindex directive — search engines cannot list this page.",
      code: "seo-indexability-blocked",
    });
  }
  if (canonicalCheck?.status === "error") {
    // Missing canonical is only a warning; an ERROR here means the tag exists
    // but resolves elsewhere or is unparseable — a foundational mismatch.
    scoreCeilingPush(scoreCeilings, {
      pillar: "SEO",
      ceiling: 55,
      reason: "The canonical tag points away from this hostname, telling search engines another page is authoritative.",
      code: "seo-canonical-mismatch",
    });
  }
  if (httpsCheck?.status === "error") {
    scoreCeilingPush(scoreCeilings, {
      pillar: "SEO",
      ceiling: 60,
      reason: "The site is served over insecure HTTP without TLS encryption.",
      code: "seo-insecure-transport",
    });
  }
  if (statusCheck?.status === "error") {
    scoreCeilingPush(scoreCeilings, {
      pillar: "SEO",
      ceiling: 45,
      reason: "The page does not return a successful HTTP 200 response.",
      code: "seo-server-error",
    });
  }
  if (doc.canonicalUrl === undefined) {
    // Broken canonical strategy: with no canonical, duplicate-URL variants
    // (parameters, trailing slashes, http/https) all compete for indexing.
    scoreCeilingPush(scoreCeilings, {
      pillar: "SEO",
      ceiling: 90,
      reason: "No canonical tag is declared, so duplicate URL variants compete for indexing instead of consolidating signals.",
      code: "seo-canonical-strategy",
    });
  }

  // AEO ceilings — no meaningful answer structure. Page-type aware: a
  // Portfolio or E-commerce page legitimately carries no Q&A structure, so
  // the hard ceilings are not applied there (the analyzer already softened
  // the checks to warnings, and the raw rubric math keeps such pages low).
  const aeoOptionalPageType = pageType === "Portfolio" || pageType === "E-commerce";
  if (!aeoOptionalPageType) {
    if (doc.questionHeadingsCount === 0 && doc.answerBlocksCount === 0 && !doc.faqDetected) {
      scoreCeilingPush(scoreCeilings, {
        pillar: "AEO",
        ceiling: 50,
        reason: "The page has no question headings, no extractable answers, and no FAQ structure.",
        code: "aeo-no-answer-structure",
      });
    } else if (doc.answerBlocksCount === 0) {
      scoreCeilingPush(scoreCeilings, {
        pillar: "AEO",
        ceiling: 65,
        reason: "No question on this page resolves into an immediately extractable direct answer.",
        code: "aeo-no-extractable-answers",
      });
    }
  }

  // GEO ceilings — severely unclear or broken entity identity.
  if (brokenSchema) {
    scoreCeilingPush(scoreCeilings, {
      pillar: "GEO",
      ceiling: 60,
      reason: "Structured data failed to parse — generative systems cannot trust the declared entities.",
      code: "geo-broken-structured-data",
    });
  }
  if (!hasIdentitySignal) {
    scoreCeilingPush(scoreCeilings, {
      pillar: "GEO",
      ceiling: 55,
      reason: "No organization identity, site name, or entity reference exists anywhere in the page's signals.",
      code: "geo-entity-uncorroborated",
    });
  }

  const applyCeiling = (raw: number, pillar: PillarArea): number => {
    let final = raw;
    for (const c of scoreCeilings) {
      if (c.pillar === pillar && c.ceiling < final) final = c.ceiling;
    }
    return Math.max(0, Math.min(100, final));
  };

  const seoFinal = applyCeiling(seoFinalBase, "SEO");
  const aeoFinal = applyCeiling(aeoFinalBase, "AEO");
  const geoFinal = applyCeiling(geoFinalBase, "GEO");

  /* ---------------------------------------------------------------- */
  /* 5. Confidence — deterministic EVIDENCE COVERAGE                  */
  /* ---------------------------------------------------------------- */

  const confidenceNotes: string[] = [];
  let confidencePercent = 100;
  if (!evidence.htmlFetched) {
    confidencePercent -= 60;
    confidenceNotes.push("The main page could not be fetched.");
  }
  if (!evidence.robotsVerified) {
    confidencePercent -= 15;
    confidenceNotes.push("robots.txt could not be verified.");
  }
  if (!evidence.sitemapVerified) {
    confidencePercent -= 15;
    confidenceNotes.push("sitemap.xml could not be verified.");
  }
  if (doc.invalidJsonLdCount > 0) {
    confidencePercent -= Math.min(10, doc.invalidJsonLdCount * 5);
    confidenceNotes.push(`${doc.invalidJsonLdCount} structured-data block(s) failed to parse.`);
  }
  confidencePercent = Math.max(0, Math.min(100, confidencePercent));

  const auditConfidence: AuditConfidence = {
    percent: confidencePercent,
    htmlFetched: evidence.htmlFetched,
    robotsChecked: evidence.robotsVerified,
    sitemapChecked: evidence.sitemapVerified,
    structuredDataParsed: evidence.htmlFetched,
    notes: confidenceNotes,
  };

  /* ---------------------------------------------------------------- */
  /* 6. Overall score                                                 */
  /* ---------------------------------------------------------------- */

  let overallScore = Math.round(seoFinal * 0.5 + aeoFinal * 0.25 + geoFinal * 0.25);

  // Global structural failure gate: a page with NO title, NO H1, blocked
  // indexing, or a server error cannot exceed 48 overall regardless of how
  // strong its remaining signals are. Overall-level gates are recorded under
  // pillar "Overall" — never under a pillar name — so every consumer can tell
  // a weighted-overall cap apart from a pillar ceiling.
  const titleCheck = findCheck("onpage-title");
  const h1Check = findCheck("onpage-h1");
  if (
    titleCheck?.status === "error" ||
    h1Check?.status === "error" ||
    indexabilityCheck?.status === "error" ||
    statusCheck?.status === "error"
  ) {
    scoreCeilingPush(scoreCeilings, {
      pillar: "Overall",
      ceiling: Math.min(overallScore, 48),
      reason: "A foundational element (title, H1, indexing, or HTTP status) is critically broken.",
      code: "overall-foundational-failure",
    });
    overallScore = Math.min(overallScore, 48);
  }

  // v3 HIGH-SEVERITY GATES — a page with an unresolved high-severity finding
  // cannot reach the exceptional tier. Each gate is deterministic and visible
  // in the report's ceiling list as an overall-level gate.
  const criticalFindings = checks.filter(
    (c) => c.status === "error" && !c.notVerified && c.severity === "critical"
  );
  const highFindings = checks.filter(
    (c) => c.status === "error" && !c.notVerified && c.severity === "high"
  );

  if (criticalFindings.length > 0) {
    scoreCeilingPush(scoreCeilings, {
      pillar: "Overall",
      ceiling: Math.min(overallScore, 72),
      reason: `${criticalFindings.length} critical finding${criticalFindings.length > 1 ? "s" : ""} remain unresolved (${criticalFindings.slice(0, 3).map((c) => c.title).join("; ")}).`,
      code: "gate-critical-findings",
    });
    overallScore = Math.min(overallScore, 72);
  } else if (highFindings.length > 0) {
    scoreCeilingPush(scoreCeilings, {
      pillar: "Overall",
      ceiling: Math.min(overallScore, 82),
      reason: `${highFindings.length} high-severity finding${highFindings.length > 1 ? "s" : ""} remain unresolved (${highFindings.slice(0, 3).map((c) => c.title).join("; ")}).`,
      code: "gate-high-severity-findings",
    });
    overallScore = Math.min(overallScore, 82);
  }

  // v3 SCORE SATURATION & CEILINGS
  // Any unresolved non-pass check (warning or error) prevents reaching the
  // near-perfect 98-point score milestone. Certification eligibility is owned
  // exclusively by evaluateCertificationEligibility().
  const nonPassedFindings = checks.filter((c) => c.status !== "pass" && !c.notVerified);
  if (nonPassedFindings.length > 0) {
    scoreCeilingPush(scoreCeilings, {
      pillar: "Overall",
      ceiling: Math.min(overallScore, 97),
      reason: `${nonPassedFindings.length} unresolved check(s) with warnings or errors prevent reaching the near-perfect 98-point score milestone (not the certification threshold).`,
      code: "gate-nonpassed-ceiling",
    });
    overallScore = Math.min(overallScore, 97);
  }

  // Perfect 100 is exceptionally rare:
  // Requires: zero critical, zero high, zero warnings, zero active ceilings, and confidence >= 95%
  // Recorded as an explicit overall gate in scoreAccounting (but NOT as a
  // scoreCeilings entry: certification's no-active-ceiling rule intentionally
  // ignores this guard, and pushing it would change eligibility behavior).
  let perfectGuardApplied = false;
  if (overallScore === 100) {
    const unearnedLost = seoRaw < 100 || aeoRaw < 100 || geoRaw < 100;
    if (criticalCount > 0 || warningCount > 0 || scoreCeilings.length > 0 || confidencePercent < 95 || unearnedLost) {
      overallScore = 98;
      perfectGuardApplied = true;
    }
  }

  overallScore = Math.max(0, Math.min(100, overallScore));

  /* ---------------------------------------------------------------- */
  /* 6b. Canonical score accounting (single source of truth for every  */
  /*     consumer: report, UI, API, PDF, milestones, certification)    */
  /* ---------------------------------------------------------------- */
  // Derived ONLY from values computed above — no re-scoring, no new math:
  // raw earned sums, per-check unearned points, recorded ceilings/gates,
  // and the finals they produce. A ceiling is never a deduction.

  // NOTE: ceilings are recorded per pillar at push time, so attribute each
  // pillar's list by matching that pillar exactly (overall gates excluded).
  const ceilingsFor = (pillar: "SEO" | "AEO" | "GEO") =>
    scoreCeilings
      .filter((c) => c.pillar === pillar)
      .map((c) => ({ code: c.code, ceiling: c.ceiling, reason: c.reason }));

  const unearnedFor = (rows: Row[]) =>
    rows.flatMap((r) =>
      r.factors.map((f) => ({
        checkId: f.checkId,
        title: checkMap.get(f.checkId)?.title ?? f.checkId,
        lost: f.lost,
      }))
    );

  const mkPillarAccounting = (
    rows: Row[],
    raw: number,
    final: number,
    pillar: "SEO" | "AEO" | "GEO"
  ): ScoreAccounting["seo"] => {
    const unearned = unearnedFor(rows);
    return {
      raw,
      max: 100,
      unearnedTotal: unearned.reduce((a, u) => a + u.lost, 0),
      unearned,
      ceilings: ceilingsFor(pillar),
      final,
    };
  };

  const scoreAccounting: ScoreAccounting = {
    seo: mkPillarAccounting(seoRows, seoRaw, seoFinal, "SEO"),
    aeo: mkPillarAccounting(aeoRows, aeoRaw, aeoFinal, "AEO"),
    geo: mkPillarAccounting(geoRows, geoRaw, geoFinal, "GEO"),
    overall: {
      weighted: Math.round(seoFinal * 0.5 + aeoFinal * 0.25 + geoFinal * 0.25),
      gates: [
        ...scoreCeilings
          .filter((c) => c.pillar === "Overall")
          .map((c) => ({ code: c.code, cap: c.ceiling, reason: c.reason })),
        ...(perfectGuardApplied
          ? [
              {
                code: "perfect-score-guard",
                cap: 98,
                reason:
                  "A perfect 100 requires every scored signal to pass with complete evidence; near-perfect results cap at 98.",
              },
            ]
          : []),
      ],
      final: overallScore,
    },
  };

  /* ---------------------------------------------------------------- */
  /* 7. Category scores (informational percentages, NOT overall inputs) */
  /* ---------------------------------------------------------------- */

  const pct = (rows: Row[]): number =>
    rows.length === 0 ? 0 : Math.round((rows.reduce((a, r) => a + r.earned, 0) / rows.reduce((a, r) => a + r.max, 0)) * 100);

  const groupStats = (cat: AuditCategory) => {
    const g = categoryGroups[cat];
    return {
      passed: g.filter((c) => c.status === "pass" && !c.notVerified).length,
      warnings: g.filter((c) => c.status === "warning" && !c.notVerified).length,
      errors: g.filter((c) => c.status === "error" && !c.notVerified).length,
    };
  };

  const techS = pct([seoRows[0]]);
  const onPageS = pct([seoRows[1]]);
  const contentS = pct([seoRows[2]]);
  const linksS = pct([seoRows[3]]);
  const socialS = pct([seoRows[5]]);

  const tG = groupStats("technical");
  const oG = groupStats("onpage");
  const cG = groupStats("content");
  const sG = groupStats("social");
  const aG = groupStats("aeo");
  const gg = groupStats("geo");

  const categories: Record<AuditCategory, CategoryScore> = {
    technical: {
      category: "technical",
      name: CATEGORY_NAMES.technical,
      score: techS,
      
      passedCount: tG.passed,
      warningCount: tG.warnings,
      errorCount: tG.errors,
      summary: techS >= 85 ? "Robust technical foundation." : "Technical bottlenecks affect crawlability or delivery.",
    },
    onpage: {
      category: "onpage",
      name: CATEGORY_NAMES.onpage,
      score: Math.round(onPageS * 0.7 + linksS * 0.3),
      
      passedCount: oG.passed,
      warningCount: oG.warnings,
      errorCount: oG.errors,
      summary: onPageS >= 85 ? "Strong on-page and link structure." : "On-page structure needs refinement.",
    },
    content: {
      category: "content",
      name: CATEGORY_NAMES.content,
      score: contentS,
      
      passedCount: cG.passed,
      warningCount: cG.warnings,
      errorCount: cG.errors,
      summary: contentS >= 80 ? "Solid content depth and schema coverage." : "Content depth or structured data is incomplete.",
    },
    social: {
      category: "social",
      name: CATEGORY_NAMES.social,
      score: socialS,
      
      passedCount: sG.passed,
      warningCount: sG.warnings,
      errorCount: sG.errors,
      summary: socialS >= 80 ? "Complete social sharing cards." : "Social sharing tags are incomplete.",
    },
    aeo: {
      category: "aeo",
      name: CATEGORY_NAMES.aeo,
      score: pct(aeoRows),
      
      passedCount: aG.passed,
      warningCount: aG.warnings,
      errorCount: aG.errors,
      summary: aeoFinal >= 75 ? "Answer-ready structure present." : "Limited answer-oriented formatting detected.",
    },
    geo: {
      category: "geo",
      name: CATEGORY_NAMES.geo,
      score: pct(geoRows),
      
      passedCount: gg.passed,
      warningCount: gg.warnings,
      errorCount: gg.errors,
      summary: geoFinal >= 75 ? "Clear entity grounding for AI systems." : "Ambiguous entity representation limits AI readiness.",
    },
  };

  /* ---------------------------------------------------------------- */
  /* 8. Overall + pillar rollups for display                           */
  /* ---------------------------------------------------------------- */

  const toBreakdownRows = (rows: Row[]): BreakdownRow[] =>
    rows.map((r) => ({ key: r.key, label: r.label, earned: r.earned, max: r.max }));

  const pillarBreakdown: PillarScoreBreakdown = {
    seo: { rows: toBreakdownRows(seoRows), raw: seoRaw, final: seoFinal },
    aeo: { rows: toBreakdownRows(aeoRows), raw: aeoRaw, final: aeoFinal },
    geo: { rows: toBreakdownRows(geoRows), raw: geoRaw, final: geoFinal },
  };


  /* ---------------------------------------------------------------- */
  /* 9. WHY YOUR SCORE ISN'T HIGHER (derived, no double counting)     */
  /* ---------------------------------------------------------------- */

  const allFactors: ScoreImpactFactor[] = [];
  for (const row of seoRows) {
    for (const f of row.factors) {
      const c = checkMap.get(f.checkId);
      if (!c || c.notVerified) continue;
      allFactors.push({
        checkId: c.id,
        title: c.title,
        pillar: "SEO",
        category: c.category,
        pointsLost: f.lost,
        severity: c.severity,
        reason: c.recommendation ?? c.details ?? c.description,
      });
    }
  }
  const pushFactors = (rows: Row[], pillar: PillarArea, cat: AuditCategory) => {
    for (const row of rows) {
      for (const f of row.factors) {
        const c = checkMap.get(f.checkId);
        if (!c || c.notVerified) continue;
        allFactors.push({
          checkId: c.id,
          title: c.title,
          pillar,
          category: cat,
          pointsLost: f.lost,
          severity: c.severity,
          reason: c.recommendation ?? c.details ?? c.description,
        });
      }
    }
  };
  pushFactors(aeoRows, "AEO", "aeo");
  pushFactors(geoRows, "GEO", "geo");

  // De-duplicate by checkId keeping the largest loss (each check appears once).
  const byId = new Map<string, ScoreImpactFactor>();
  for (const f of allFactors) {
    const prev = byId.get(f.checkId);
    if (!prev || f.pointsLost > prev.pointsLost) byId.set(f.checkId, f);
  }
  const whyNotHigher = [...byId.values()]
    .sort((a, b) => b.pointsLost - a.pointsLost || SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
    .slice(0, 6);

  // Legacy deductions mirror the same math (negative pillar-point losses).
  const scoreDeductions = whyNotHigher.map((f) => ({
    checkId: f.checkId,
    category: f.category,
    area: f.pillar,
    impact: -f.pointsLost,
    reason: f.reason,
  }));

  /* ---------------------------------------------------------------- */
  /* 9b. Milestones — what prevented 90 / 95 / 98 / 100               */
  /* ---------------------------------------------------------------- */

  const topFactorsAll = [...byId.values()]
    .filter((f) => f.pointsLost > 0)
    .sort((a, b) => b.pointsLost - a.pointsLost);

  const pillarShortfalls = (target: number): Array<{ pillar: PillarArea; missing: number }> => [
    { pillar: "SEO", missing: Math.max(0, target - seoFinal) },
    { pillar: "AEO", missing: Math.max(0, target - aeoFinal) },
    { pillar: "GEO", missing: Math.max(0, target - geoFinal) },
  ];

  const buildMilestone = (threshold: number, label: string, summary: string): ScoreMilestone => {
    const activeCeilings = scoreCeilings.filter(
      (c) =>
        c.ceiling <= threshold &&
        (c.pillar === "Overall"
          ? overallScore <= threshold
          : c.pillar === "SEO"
            ? seoFinal <= threshold
            : c.pillar === "AEO"
              ? aeoFinal <= threshold
              : geoFinal <= threshold)
    );
    const shortfalls = pillarShortfalls(threshold).filter((s) => s.missing > 0);
    const shortfallPillars = shortfalls.map((s) => `${s.pillar} +${s.missing}`);
    const ceilingBlockers = activeCeilings
      .slice()
      .sort((a, b) => a.ceiling - b.ceiling)
      .map((c) => ({
        checkId: c.code,
        title: `${c.pillar} ceiling: ${c.ceiling}`,
        lost: 0,
        reason: c.reason,
      }));
    const topFactors = topFactorsAll.slice(0, 3).map((f) => ({
      checkId: f.checkId,
      title: f.title,
      lost: f.pointsLost,
      reason: f.reason,
    }));
    return {
      threshold,
      label,
      gap: Math.max(0, threshold - overallScore),
      blockers: activeCeilings.length > 0 ? [...ceilingBlockers, ...topFactors].slice(0, 5) : topFactors,
      summary:
        shortfalls.length > 0
          ? `Requires ${shortfallPillars.join(", ")} pillar points (deterministic shortfalls). ${summary}`
          : summary,
    };
  };

  const milestones: ScoreMilestone[] = [
    buildMilestone(90, "Strong (90)", "Reaching 90 requires closing the largest remaining deductions."),
    buildMilestone(95, "Excellent (95)", "Reaching 95 requires near-flawless execution across all three pillars."),
    buildMilestone(98, "Near-perfect (98)", "This is a 98-point score milestone, not the certification threshold. Certification eligibility is evaluated separately."),
    buildMilestone(100, "Perfect (100)", "100 requires every scored signal to pass, every applicable quality gate cleared, and no ceiling applied."),
  ];

  /* ---------------------------------------------------------------- */
  /* 10. SIGNAL MATRIX                                                */
  /* ---------------------------------------------------------------- */

  const matrixStatus = (id: string): SignalStatus => {
    const c = checkMap.get(id);
    if (!c) return "NOT_VERIFIED";
    if (c.notVerified) return "NOT_VERIFIED";
    if (c.status === "pass") return "PASS";
    if (c.status === "warning") return "WARN";
    return "FAIL";
  };

  const matrixEntry = (signal: string, id: string, impact: "high" | "medium" | "low"): SignalMatrixEntry => {
    const check = checkMap.get(id);
    const status = matrixStatus(id);
    return {
      signal,
      pillar: check?.area ?? "SEO",
      status,
      impact,
      evidence: check?.actual ?? check?.details ?? "Rankly could not collect reliable evidence for this signal.",
      ...(status === "PASS" || !check?.recommendation ? {} : { recommendation: check.recommendation }),
    };
  };
  const signalMatrix: SignalMatrixEntry[] = [
    matrixEntry("HTTPS", "tech-https", "high"), matrixEntry("HTTP status", "tech-status", "high"),
    matrixEntry("Canonical", "tech-canonical", "high"), matrixEntry("Mobile viewport", "tech-viewport", "high"),
    matrixEntry("Indexability", "tech-indexability", "high"), matrixEntry("robots.txt", "tech-robots", "medium"),
    matrixEntry("Sitemap", "tech-sitemap", "medium"), matrixEntry("Title tag", "onpage-title", "high"),
    matrixEntry("Meta description", "onpage-meta-desc", "medium"), matrixEntry("H1 structure", "onpage-h1", "high"),
    matrixEntry("Internal links", "onpage-links-internal", "medium"), matrixEntry("Image alt text", "onpage-images-alt", "medium"),
    matrixEntry("Open Graph", "social-og-image", "medium"), matrixEntry("Twitter card", "social-twitter-card", "low"),
    matrixEntry("Structured data", "geo-structured-data", "high"), matrixEntry("Organization entity", "geo-entity-corroboration", "high"),
    matrixEntry("FAQ structure", "aeo-faq-pattern", "medium"), matrixEntry("Answer blocks", "aeo-answer-blocks", "high"),
  ];

  /* ---------------------------------------------------------------- */
  /* 11. COULDN'T VERIFY                                              */
  /* ---------------------------------------------------------------- */

  const couldntVerify: UnverifiedItem[] = [
    {
      item: "Authenticated pages",
      reason: "Rankly analyzes publicly reachable pages only; sign-in-gated content was not crawled.",
    },
    {
      item: "Server configuration",
      reason: "Hosting, CMS settings, and analytics configuration are not externally inspectable.",
    },
    {
      item: "Non-linked resources",
      reason: "Only the submitted URL was analyzed — linked subpages were not crawled in this audit.",
    },
  ];
  if (!evidence.sitemapVerified) {
    couldntVerify.push({
      item: "Sitemap",
      reason: "sitemap.xml did not respond during this audit, so its presence could not be confirmed.",
    });
  }
  if (!evidence.robotsVerified) {
    couldntVerify.push({
      item: "robots.txt",
      reason: "robots.txt did not respond during this audit, so crawl directives could not be confirmed.",
    });
  }
  const unverifiedChecks = checks.filter((c) => c.notVerified);
  for (const c of unverifiedChecks) {
    couldntVerify.push({ item: c.title, reason: c.details ?? "Evidence could not be collected during this audit." });
  }

  /* ---------------------------------------------------------------- */
  /* 12. QUICK WINS / DEEP FIXES + PRIORITY ROADMAP                    */
  /* ---------------------------------------------------------------- */

  const remediationCandidates: RemediationItem[] = [];
  for (const f of byId.values()) {
    const c = checkMap.get(f.checkId)!;
    remediationCandidates.push({
      id: c.id,
      title: c.title,
      pillar: f.pillar,
      reason: c.details ?? c.description,
      recommendation: c.recommendation ?? `Resolve ${c.title.toLowerCase()}.`,
      effort: c.effort ?? (SEVERITY_ORDER[c.severity] <= 1 ? "medium" : "low"),
      impact: c.impact,
      pointsLost: f.pointsLost,
    });
  }

  const quickWins = remediationCandidates
    .filter((r) => r.effort === "low")
    .sort((a, b) => b.pointsLost - a.pointsLost)
    .slice(0, 5);

  const deepFixes = remediationCandidates
    .filter((r) => r.effort === "medium" || r.effort === "high")
    .sort((a, b) =>
      EFFORT_ORDER[a.effort] - EFFORT_ORDER[b.effort] ||
      b.pointsLost - a.pointsLost
    )
    .slice(0, 5);

  const prioritySteps: PriorityStep[] = remediationCandidates
    .slice()
    .sort(
      (a, b) =>
        b.pointsLost - a.pointsLost ||
        SEVERITY_ORDER[(byId.get(b.id)?.severity ?? "info")] -
          SEVERITY_ORDER[(byId.get(a.id)?.severity ?? "info")] ||
        EFFORT_ORDER[a.effort] - EFFORT_ORDER[b.effort]
    )
    .slice(0, 5)
    .map((r, idx) => ({
      rank: idx + 1,
      title: r.title,
      pillar: r.pillar,
      pointsLost: r.pointsLost,
      severity: byId.get(r.id)?.severity ?? "medium",
      effort: r.effort,
      rationale: r.recommendation,
    }));

  /* ---------------------------------------------------------------- */
  /* 13. Pillar objects + radar                                       */
  /* ---------------------------------------------------------------- */

  const pillars = {
    seo: {
      area: "SEO" as PillarArea,
      name: "Search Optimization",
      score: seoFinal,
      verdict: seoFinal >= 80 ? "Strong Search Baseline" : seoFinal >= 60 ? "Moderate Search Visibility" : "Critical Search Bottlenecks",
      summary: "Evaluates crawlability, HTTP performance, canonicalization, metadata depth, and semantic markup.",
      signalsCount: categoryGroups.technical.length + categoryGroups.onpage.length + categoryGroups.content.length + categoryGroups.social.length,
    },
    aeo: {
      area: "AEO" as PillarArea,
      name: "Answer Engine Readiness",
      score: aeoFinal,
      verdict: aeoFinal >= 80 ? "High Answer Readiness" : aeoFinal >= 60 ? "Moderate Answer Readiness" : "Limited Answer Structure",
      summary: "Evaluates question coverage, extractable answers, and FAQ consistency for answer engines.",
      signalsCount: categoryGroups.aeo.length,
    },
    geo: {
      area: "GEO" as PillarArea,
      name: "Generative Readiness",
      score: geoFinal,
      verdict: geoFinal >= 80 ? "Strong Generative Clarity" : geoFinal >= 60 ? "Moderate Generative Clarity" : "Weak Generative Structure",
      summary: "Measures generative visibility readiness: entity clarity, corroboration, and citation-friendly structure.",
      signalsCount: categoryGroups.geo.length,
    },
  };

  const visibilityRadar: VisibilityRadarMetrics = {
    technical: categories.technical.score,
    onpage: categories.onpage.score,
    content: categories.content.score,
    social: categories.social.score,
    aeo: pillars.aeo.score,
    geo: pillars.geo.score,
  };

  const aeoSignals: AeoSignals = {
    questionOrientedHeadings: doc.questionHeadingsCount,
    clearAnswerSections: doc.answerBlocksCount,
    faqStructureDetected: doc.faqDetected,
    structuredDataDetected: doc.faqSchemaDetected || doc.jsonLdBlocks.length > 0,
    conciseAnswerBlocks: Math.max(0, Math.min(12, Math.floor(doc.wordCount / 120))),
    score: pillars.aeo.score,
    verdict: pillars.aeo.verdict,
    summary:
      doc.answerBlocksCount >= 2
        ? `${doc.answerBlocksCount} questions resolve into direct extractable answers.`
        : doc.questionHeadingsCount >= 2
        ? "Questions exist but most lack immediate extractable answers."
        : "The page lacks question-formatted headings paired with direct answers.",
  };

  const geoSignals: GeoSignals = {
    semanticStructure: doc.h1s.length === 1 && doc.h2s.length >= 2 ? "Strong" : doc.h1s.length === 1 ? "Moderate" : "Weak",
    entityClarity:
      (doc.hasOrganizationSchema || doc.hasWebSiteSchema) && doc.sameAsCount > 0
        ? "Strong"
        : doc.jsonLdBlocks.length > 0
        ? "Moderate"
        : "Weak",
    structuredData: doc.jsonLdBlocks.length > 0 ? "Strong" : "Weak",
    authorInfoDetected: doc.hasAuthor,
    topicalHierarchy: doc.headingTree.length >= 4 ? "Strong" : doc.headingTree.length >= 2 ? "Moderate" : "Weak",
    citationFriendlySections: doc.wordCount >= 400 ? "Strong" : doc.wordCount >= 200 ? "Moderate" : "Weak",
    score: pillars.geo.score,
    verdict: pillars.geo.verdict,
    summary:
      doc.jsonLdBlocks.length > 0
        ? "Structured JSON-LD provides explicit entity definitions that generative models can anchor to."
        : "Without structured schemas, AI engines must infer brand entities solely from unstructured body text.",
  };

  /* ---------------------------------------------------------------- */
  /* 14. Executive summary                                            */
  /* ---------------------------------------------------------------- */

  const nonPassedIssues = checks.filter((c) => c.status !== "pass" && !c.notVerified);
  const topKeyIssues = nonPassedIssues.slice(0, 3).map((i) => i.title);

  let headline = "";
  if (overallScore >= 95) headline = "Your website demonstrates elite-tier visibility readiness across search, answer, and generative signals.";
  else if (overallScore >= 90) headline = "Your website has an exceptional technical and semantic foundation.";
  else if (overallScore >= 80) headline = "Your website demonstrates a strong baseline, with focused opportunities for refinement.";
  else if (overallScore >= 70) headline = "Your website has a good baseline, but important visibility gaps remain.";
  else if (overallScore >= 60) headline = "Your website needs focused improvements across technical and semantic signals.";
  else if (overallScore >= 40) headline = "Several important technical and on-page issues require attention.";
  else headline = "Your website has major technical and structural bottlenecks affecting search and AI discovery.";

  const subheadline =
    nonPassedIssues.length === 0
      ? "All evaluated signals across traditional search, answer engines, and generative AI meet rigorous visibility standards."
      : `Addressing ${nonPassedIssues.length} identified signal${nonPassedIssues.length > 1 ? "s" : ""} will directly improve organic search indexability, snippet eligibility, and generative visibility readiness.`;

  const nextSteps = prioritySteps.map((p) => ({
    stepNumber: p.rank,
    title: p.title,
    rationale: p.rationale,
    area: p.pillar,
  }));
  if (nextSteps.length === 0) {
    nextSteps.push({
      stepNumber: 1,
      title: "Maintain continuous technical hygiene & sitemap freshness",
      rationale: "Ongoing health monitoring protects organic search visibility and keeps AI knowledge graphs synchronized.",
      area: "SEO" as PillarArea,
    });
  }

  return {
    overallScore,
    scoreInterpretation: getScoreInterpretation(overallScore),
    scoreDeductions,
    scoreAccounting,
    executiveSummary: {
      headline,
      subheadline,
      keyIssues: topKeyIssues.length > 0 ? topKeyIssues : ["All evaluated signals meeting standards"],
    },
    pillars,
    categories,
    aeoSignals,
    geoSignals,
    visibilityRadar,
    summary: {
      criticalCount,
      warningCount,
      passedCount,
      totalChecks: checks.length,
    },
    nextSteps,
    rawPillarScores: { seo: seoRaw, aeo: aeoRaw, geo: geoRaw },
    scoreCeilings,
    pillarBreakdown,
    auditConfidence,
    whyNotHigher,
    signalMatrix,
    couldntVerify,
    quickWins,
    deepFixes,
    scoreVersion: SCORE_VERSION,
    milestones,
  };
}

/** Push a ceiling only once per stable code. */
function scoreCeilingPush(list: ScoreCeiling[], ceiling: ScoreCeiling): void {
  if (!list.some((c) => c.code === ceiling.code)) list.push(ceiling);
}
