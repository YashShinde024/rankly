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
  RemediationItem,
  PriorityStep,
  BreakdownRow,
  PillarScoreBreakdown,
  SignalStatus,
} from "@/types/audit";

/* ================================================================== */
/*  SCORING MODEL v2 — documented, deterministic, testable             */
/* ================================================================== */

/**
 * Pillar composition (all pillars sum to exactly 100 raw points):
 *
 *   SEO (weight in overall: 50%)
 *     · Technical Foundation      25  https 7 · status 6 · response 4 ·
 *                                     content-type 3 · viewport 3 · sitemap 2
 *     · Metadata & On-page        25  title 8 · description 6 · h1 5 ·
 *                                     hierarchy 3 · alt text 3
 *     · Content Depth & Schema    15  word-count 9 · lang 2 · valid JSON-LD 4
 *     · Links & Images            12  internal links 6 · empty anchors 3 ·
 *                                     anchor quality 1 · image dimensions 2
 *     · Indexability & Crawl      10  noindex 7 · robots.txt 3
 *     · Social & Sharing Cards    13  og:title 4 · og:description 2 ·
 *                                     og:image 4 · twitter:card 2 · og:url 1
 *
 *   AEO (25%) — answerability dominates:
 *     · Question headings          30
 *     · Question→answer blocks     35  ← heaviest signal
 *     · FAQ pattern                15
 *     · FAQ/schema consistency     10
 *     · Answer depth               10
 *
 *   GEO (25%) — generative visibility READINESS:
 *     · Entity schema graph        30
 *     · Entity corroboration       20
 *     · Semantic hierarchy         20
 *     · Attribution/provenance     15
 *     · Identity consistency       15
 */

export const CATEGORY_WEIGHTS: Record<AuditCategory, number> = {
  technical: 0.30,
  onpage: 0.30,
  content: 0.20,
  social: 0.10,
  aeo: 0.05,
  geo: 0.05,
};

export const SCORING_WEIGHTS = CATEGORY_WEIGHTS;

const CATEGORY_NAMES: Record<AuditCategory, string> = {
  technical: "Technical SEO",
  onpage: "On-page SEO",
  content: "Content Structure",
  social: "Metadata & Social",
  aeo: "Answer Engine Optimization",
  geo: "Generative Engine Optimization",
};

export function getScoreInterpretation(score: number): string {
  if (score >= 90) return "Exceptional foundation";
  if (score >= 80) return "Strong, with room to refine";
  if (score >= 70) return "Good, but important gaps remain";
  if (score >= 60) return "Needs focused improvement";
  if (score >= 40) return "Several important issues need attention";
  return "Major improvements recommended";
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

type CheckMap = Map<string, AuditCheck>;

function findCheck(map: CheckMap, id: string): AuditCheck | undefined {
  const c = map.get(id);
  // Absent checks are treated as satisfied EXCEPT when they carry notVerified
  // evidence gaps — those award zero and surface as NOT VERIFIED instead.
  return c;
}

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
  if (check.status === "warning") return { earned: rubric.warning ?? 0, max, present: true };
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
  scoreBreakdown: import("@/types/audit").ScoreBreakdown;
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
  /* v2 report intelligence */
  rawPillarScores: { seo: number; aeo: number; geo: number };
  scoreCeilings: ScoreCeiling[];
  pillarBreakdown: PillarScoreBreakdown;
  auditConfidence: AuditConfidence;
  whyNotHigher: ScoreImpactFactor[];
  signalMatrix: SignalMatrixEntry[];
  couldntVerify: UnverifiedItem[];
  quickWins: RemediationItem[];
  deepFixes: RemediationItem[];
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
        { id: "tech-https", label: "HTTPS", rubric: { pass: 7, error: 0 } },
        { id: "tech-status", label: "HTTP status", rubric: { pass: 6, warning: 3, error: 0 } },
        { id: "tech-response-time", label: "Response time", rubric: { pass: 4, warning: 2, error: 0 } },
        { id: "tech-content-type", label: "Content type", rubric: { pass: 3, warning: 1 } },
        { id: "tech-viewport", label: "Mobile viewport", rubric: { pass: 3, warning: 1, error: 0 } },
        { id: "tech-sitemap", label: "XML sitemap", rubric: { pass: 2, warning: 0 } },
      ],
    },
    {
      key: "onpage",
      label: "Metadata & On-page",
      parts: [
        { id: "onpage-title", label: "Title tag", rubric: { pass: 8, warning: 3, error: 0 } },
        { id: "onpage-meta-desc", label: "Meta description", rubric: { pass: 6, warning: 2, error: 0 } },
        { id: "onpage-h1", label: "H1 heading", rubric: { pass: 5, warning: 2, error: 0 } },
        { id: "onpage-hierarchy", label: "Heading hierarchy", rubric: { pass: 3, warning: 1 } },
        { id: "onpage-images-alt", label: "Image alt text", rubric: { pass: 3, warning: 1, error: 0 } },
      ],
    },
    {
      key: "content",
      label: "Content Depth & Schema",
      parts: [
        { id: "content-word-count", label: "Content depth", rubric: { pass: 9, warning: 3 } },
        { id: "content-lang", label: "Language declaration", rubric: { pass: 2, warning: 0 } },
        { id: "content-schema", label: "Valid JSON-LD", rubric: { pass: 4, warning: 2 } },
      ],
    },
    {
      key: "links",
      label: "Links & Images",
      parts: [
        { id: "onpage-links-internal", label: "Internal links", rubric: { pass: 6, warning: 2, error: 0 } },
        { id: "onpage-links-empty", label: "Anchor completeness", rubric: { pass: 3, warning: 0 } },
        { id: "onpage-anchor-quality", label: "Anchor quality", rubric: { pass: 1, warning: 0 } },
        { id: "onpage-images-dimensions", label: "Image dimensions", rubric: { pass: 2, warning: 0 } },
      ],
    },
    {
      key: "indexability",
      label: "Indexability & Crawl",
      parts: [
        { id: "tech-indexability", label: "Index directives", rubric: { pass: 7, error: 0 } },
        { id: "tech-robots", label: "robots.txt", rubric: { pass: 3, warning: 0 } },
      ],
    },
    {
      key: "social",
      label: "Social & Sharing Cards",
      parts: [
        { id: "social-og-title", label: "og:title", rubric: { pass: 4, warning: 0 } },
        { id: "social-og-desc", label: "og:description", rubric: { pass: 2, warning: 0 } },
        { id: "social-og-image", label: "og:image", rubric: { pass: 4, warning: 0 } },
        { id: "social-twitter-card", label: "twitter:card", rubric: { pass: 2, warning: 0 } },
        { id: "social-og-url-consistency", label: "og:url identity", rubric: { pass: 1, warning: 0 } },
      ],
    },
  ]);

  const seoRaw = Math.round(
    seoRows.reduce((acc, r) => acc + r.earned, 0)
  );

  /* ---------------------------------------------------------------- */
  /* 2. AEO pillar                                                    */
  /* ---------------------------------------------------------------- */

  const aeoParts = [
    { id: "aeo-qa-structure", rubric: { pass: 30, warning: 15, error: 0 } },
    { id: "aeo-answer-blocks", rubric: { pass: 35, warning: 12, error: 0 } },
    { id: "aeo-faq-pattern", rubric: { pass: 15, warning: 5 } },
    { id: "aeo-faq-schema-consistency", rubric: { pass: 10, warning: 3 } },
    { id: "aeo-concise-answers", rubric: { pass: 10, warning: 5, error: 0 } },
  ];
  const aeoRows: Row[] = [
    {
      key: "question-coverage",
      label: "Question Coverage",
      earned: earn(checkMap, "aeo-qa-structure", aeoParts[0].rubric).earned,
      max: 30,
      factors: [],
    },
    {
      key: "answerability",
      label: "Answerability",
      earned: earn(checkMap, "aeo-answer-blocks", aeoParts[1].rubric).earned,
      max: 35,
      factors: [],
    },
    {
      key: "faq-pattern",
      label: "FAQ Pattern",
      earned: earn(checkMap, "aeo-faq-pattern", aeoParts[2].rubric).earned,
      max: 15,
      factors: [],
    },
    {
      key: "faq-consistency",
      label: "Schema Consistency",
      earned: earn(checkMap, "aeo-faq-schema-consistency", aeoParts[3].rubric).earned,
      max: 10,
      factors: [],
    },
    {
      key: "answer-depth",
      label: "Answer Depth",
      earned: earn(checkMap, "aeo-concise-answers", aeoParts[4].rubric).earned,
      max: 10,
      factors: [],
    },
  ];
  for (const row of aeoRows) {
    for (const p of aeoParts.slice(0, aeoParts.length)) {
      // attach factor per part matching this row's id
    }
  }
  // Attach loss factors per AEO part deterministically.
  const aeoPartIds = ["aeo-qa-structure", "aeo-answer-blocks", "aeo-faq-pattern", "aeo-faq-schema-consistency", "aeo-concise-answers"];
  for (let i = 0; i < aeoRows.length; i++) {
    const r = earn(checkMap, aeoPartIds[i], aeoParts[i].rubric);
    if (r.max - r.earned > 0 && checkMap.has(aeoPartIds[i]) && !checkMap.get(aeoPartIds[i])!.notVerified) {
      aeoRows[i].factors.push({ checkId: aeoPartIds[i], lost: r.max - r.earned });
    }
  }

  const aeoRaw = Math.round(aeoRows.reduce((acc, r) => acc + r.earned, 0));

  /* ---------------------------------------------------------------- */
  /* 3. GEO pillar                                                    */
  /* ---------------------------------------------------------------- */

  const geoDefs = [
    { id: "geo-structured-data", max: 30, rubric: { pass: 30, warning: 12, error: 0 }, key: "entity-schema", label: "Entity Schema Graph" },
    { id: "geo-entity-corroboration", max: 20, rubric: { pass: 20, warning: 8, error: 0 }, key: "corroboration", label: "Entity Corroboration" },
    { id: "geo-semantic-structure", max: 20, rubric: { pass: 20, warning: 10, error: 0 }, key: "hierarchy", label: "Semantic Hierarchy" },
    { id: "geo-author-provenance", max: 15, rubric: { pass: 15, warning: 6, error: 0 }, key: "provenance", label: "Attribution & Provenance" },
    { id: "geo-identity-consistency", max: 15, rubric: { pass: 15, warning: 5 }, key: "identity", label: "Identity Consistency" },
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

  const indexabilityCheck = findCheck(checkMap, "tech-indexability");
  const canonicalCheck = findCheck(checkMap, "tech-canonical");
  const httpsCheck = findCheck(checkMap, "tech-https");
  const statusCheck = findCheck(checkMap, "tech-status");

  if (indexabilityCheck?.status === "error") {
    scoreCeilings.push({
      pillar: "SEO",
      ceiling: 40,
      reason: "Indexing is blocked by a noindex directive — search engines cannot list this page.",
      code: "seo-indexability-blocked",
    });
  }
  if (
    canonicalCheck?.status === "error"
  ) {
    // Missing canonical is only a warning; an ERROR here means the tag exists
    // but resolves elsewhere or is unparseable — a foundational mismatch.
    scoreCeilings.push({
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

  // AEO: no meaningful answer structure.
  if (doc.questionHeadingsCount === 0 && doc.answerBlocksCount === 0 && !doc.faqDetected) {
    scoreCeilings.push({
      pillar: "AEO",
      ceiling: 50,
      reason: "The page has no question headings, no extractable answers, and no FAQ structure.",
      code: "aeo-no-answer-structure",
    });
  } else if (doc.answerBlocksCount === 0) {
    scoreCeilings.push({
      pillar: "AEO",
      ceiling: 65,
      reason: "No question on this page resolves into an immediately extractable direct answer.",
      code: "aeo-no-extractable-answers",
    });
  }

  // GEO: severely unclear entity identity.
  if (
    doc.jsonLdBlocks.length === 0 &&
    doc.headingTree.length < 3
  ) {
    scoreCeilings.push({
      pillar: "GEO",
      ceiling: 42,
      reason: "No structured entities and almost no semantic structure — generative systems cannot resolve what this page is about or who published it.",
      code: "geo-identity-unresolved",
    });
  } else if (
    !doc.hasOrganizationSchema &&
    !doc.hasWebSiteSchema &&
    doc.sameAsCount === 0 &&
    !doc.hasAuthor
  ) {
    scoreCeilings.push({
      pillar: "GEO",
      ceiling: 60,
      reason: "No corroborated organization identity exists in structured data or attribution signals.",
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
  /* 5. Overall score                                                 */
  /* ---------------------------------------------------------------- */

  let overallScore = Math.round(seoFinal * 0.5 + aeoFinal * 0.25 + geoFinal * 0.25);

  // Global structural failure gate: a page with NO title, NO H1, blocked
  // indexing, or a server error cannot exceed 48 overall regardless of how
  // strong its remaining signals are.
  const titleCheck = findCheck(checkMap, "onpage-title");
  const h1Check = findCheck(checkMap, "onpage-h1");
  if (
    titleCheck?.status === "error" ||
    h1Check?.status === "error" ||
    indexabilityCheck?.status === "error" ||
    statusCheck?.status === "error"
  ) {
    scoreCeilingPush(scoreCeilings, {
      pillar: "SEO",
      ceiling: Math.min(seoFinal, 48),
      reason: "A foundational element (title, H1, indexing, or HTTP status) is critically broken.",
      code: "overall-foundational-failure",
    });
    overallScore = Math.min(overallScore, 48);
  }

  overallScore = Math.max(0, Math.min(100, overallScore));

  /* ---------------------------------------------------------------- */
  /* 6. Legacy-compatible category scores                             */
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
  const indexS = pct([seoRows[4]]);
  const socialS = pct([seoRows[5]]);

  // Legacy categories map onto the new subcategory model:
  // technical = Technical Foundation; onpage = Metadata & On-page blended with
  // Links; content = Content; social = Social cards; aeo/geo = pillar %.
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
      weight: CATEGORY_WEIGHTS.technical,
      passedCount: tG.passed,
      warningCount: tG.warnings,
      errorCount: tG.errors,
      summary: techS >= 85 ? "Robust technical foundation." : "Technical bottlenecks affect crawlability or delivery.",
    },
    onpage: {
      category: "onpage",
      name: CATEGORY_NAMES.onpage,
      score: Math.round(onPageS * 0.7 + linksS * 0.3),
      weight: CATEGORY_WEIGHTS.onpage,
      passedCount: oG.passed,
      warningCount: oG.warnings,
      errorCount: oG.errors,
      summary: onPageS >= 85 ? "Strong on-page and link structure." : "On-page structure needs refinement.",
    },
    content: {
      category: "content",
      name: CATEGORY_NAMES.content,
      score: contentS,
      weight: CATEGORY_WEIGHTS.content,
      passedCount: cG.passed,
      warningCount: cG.warnings,
      errorCount: cG.errors,
      summary: contentS >= 80 ? "Solid content depth and schema coverage." : "Content depth or structured data is incomplete.",
    },
    social: {
      category: "social",
      name: CATEGORY_NAMES.social,
      score: socialS,
      weight: CATEGORY_WEIGHTS.social,
      passedCount: sG.passed,
      warningCount: sG.warnings,
      errorCount: sG.errors,
      summary: socialS >= 80 ? "Complete social sharing cards." : "Social sharing tags are incomplete.",
    },
    aeo: {
      category: "aeo",
      name: CATEGORY_NAMES.aeo,
      score: pct(aeoRows),
      weight: CATEGORY_WEIGHTS.aeo,
      passedCount: aG.passed,
      warningCount: aG.warnings,
      errorCount: aG.errors,
      summary: aeoFinal >= 75 ? "Answer-ready structure present." : "Limited answer-oriented formatting detected.",
    },
    geo: {
      category: "geo",
      name: CATEGORY_NAMES.geo,
      score: pct(geoRows),
      weight: CATEGORY_WEIGHTS.geo,
      passedCount: gg.passed,
      warningCount: gg.warnings,
      errorCount: gg.errors,
      summary: geoFinal >= 75 ? "Clear entity grounding for AI systems." : "Ambiguous entity representation limits AI readiness.",
    },
  };

  /* ---------------------------------------------------------------- */
  /* 7. Legacy scoreBreakdown + new pillarBreakdown                   */
  /* ---------------------------------------------------------------- */

  const accessibilityScore = (() => {
    const alt = findCheck(checkMap, "onpage-images-alt");
    const empty = findCheck(checkMap, "onpage-links-empty");
    const altOk = alt?.status === "pass";
    const emptyOk = empty?.status !== "warning";
    return altOk && emptyOk ? 100 : altOk || emptyOk ? 60 : 30;
  })();

  const scoreBreakdown = {
    technical: { earned: Math.round(categories.technical.score * 0.30), max: 30 },
    onpage: { earned: Math.round(categories.onpage.score * 0.30), max: 30 },
    content: { earned: Math.round(categories.content.score * 0.20), max: 20 },
    social: { earned: Math.round(categories.social.score * 0.10), max: 10 },
    accessibility: { earned: Math.round(accessibilityScore * 0.10), max: 10 },
    totalSeo: { earned: seoFinal, max: 100 },
  };

  const toBreakdownRows = (rows: Row[]): BreakdownRow[] =>
    rows.map((r) => ({ key: r.key, label: r.label, earned: r.earned, max: r.max }));

  const pillarBreakdown: PillarScoreBreakdown = {
    seo: { rows: toBreakdownRows(seoRows), raw: seoRaw, final: seoFinal },
    aeo: { rows: toBreakdownRows(aeoRows), raw: aeoRaw, final: aeoFinal },
    geo: { rows: toBreakdownRows(geoRows), raw: geoRaw, final: geoFinal },
  };

  /* ---------------------------------------------------------------- */
  /* 8. Confidence — deterministic EVIDENCE COVERAGE                  */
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
  /* 9. WHY YOUR SCORE ISN'T HIGHER (derived, no double counting)     */
  /* ---------------------------------------------------------------- */

  const allFactors: ScoreImpactFactor[] = [];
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

  const signalMatrix: SignalMatrixEntry[] = [
    { signal: "HTTPS", status: matrixStatus("tech-https"), impact: "high" },
    { signal: "HTTP status", status: matrixStatus("tech-status"), impact: "high" },
    { signal: "Canonical", status: matrixStatus("tech-canonical"), impact: "high" },
    { signal: "Mobile viewport", status: matrixStatus("tech-viewport"), impact: "high" },
    { signal: "Indexability", status: matrixStatus("tech-indexability"), impact: "high" },
    { signal: "robots.txt", status: matrixStatus("tech-robots"), impact: "medium" },
    { signal: "Sitemap", status: matrixStatus("tech-sitemap"), impact: "medium" },
    { signal: "Title tag", status: matrixStatus("onpage-title"), impact: "high" },
    { signal: "Meta description", status: matrixStatus("onpage-meta-desc"), impact: "medium" },
    { signal: "H1 structure", status: matrixStatus("onpage-h1"), impact: "high" },
    { signal: "Internal links", status: matrixStatus("onpage-links-internal"), impact: "medium" },
    { signal: "Image alt text", status: matrixStatus("onpage-images-alt"), impact: "medium" },
    { signal: "Open Graph", status: matrixStatus("social-og-image"), impact: "medium" },
    { signal: "Twitter card", status: matrixStatus("social-twitter-card"), impact: "low" },
    { signal: "Structured data", status: matrixStatus("geo-structured-data"), impact: "high" },
    { signal: "Organization entity", status: matrixStatus("geo-entity-corroboration"), impact: "high" },
    { signal: "FAQ structure", status: matrixStatus("aeo-faq-pattern"), impact: "medium" },
    { signal: "Answer blocks", status: matrixStatus("aeo-answer-blocks"), impact: "high" },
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
  if (overallScore >= 90) headline = "Your website has an exceptional technical and semantic foundation.";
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
    scoreBreakdown,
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
  };
}

/** Push a ceiling only once per stable code. */
function scoreCeilingPush(list: ScoreCeiling[], ceiling: ScoreCeiling): void {
  if (!list.some((c) => c.code === ceiling.code)) list.push(ceiling);
}
