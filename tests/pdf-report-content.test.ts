import { describe, it, expect } from "vitest";
import { generateAuditPdfHtml, isRanklyCertified, renderCertificationSeal } from "../src/lib/pdf/generate-pdf";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import type { AuditCheck, SeoAuditReport } from "@/types/audit";

/**
 * Full-detailed PDF export regressions.
 *
 * The PDF must be a COMPLETE representation of the web audit report —
 * every evaluated check, every intelligence section, AI interpretation
 * (or its deterministic fallback), and technical details. Certification
 * ("Rankly Certified") is rendered ONLY for an exact overallScore of 100.
 */

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

const NOT_VERIFIED_CHECK: AuditCheck = {
  id: "tech-sitemap-probe",
  category: "technical",
  area: "SEO",
  title: "Legacy Sitemap Probe",
  description: "Attempts to fetch the legacy sitemap endpoint.",
  status: "pass",
  severity: "info",
  impact: "low",
  notVerified: true,
};

/** DEMO_AUDIT enriched with every optional (v2) report-intelligence field. */
const CLEAN_CHECKS = (DEMO_AUDIT.checks ?? []).map((c) => ({
  ...c,
  status: "pass" as const,
  severity: "info" as const,
}));

const FULL_REPORT: SeoAuditReport = {
  ...DEMO_AUDIT,
  scoreVersion: "3",
  scoreCeilings: [],
  checks: [...CLEAN_CHECKS, NOT_VERIFIED_CHECK],
  summary: { ...DEMO_AUDIT.summary, passedCount: 19, totalChecks: 23, criticalCount: 0, warningCount: 0 },
  pillars: {
    seo: { ...DEMO_AUDIT.pillars.seo, score: 99 },
    aeo: { ...DEMO_AUDIT.pillars.aeo, score: 99 },
    geo: { ...DEMO_AUDIT.pillars.geo, score: 99 },
  },
  rawPillarScores: { seo: 84, aeo: 72, geo: 80 },
  pillarBreakdown: {
    seo: {
      rows: [
        { key: "technical", label: "Technical Foundation", earned: 20, max: 22 },
        { key: "onpage", label: "Metadata & On-page", earned: 24, max: 24 },
      ],
      raw: 84,
      final: 82,
    },
    aeo: {
      rows: [{ key: "answerability", label: "Answerability", earned: 20, max: 30 }],
      raw: 72,
      final: 72,
    },
    geo: {
      rows: [{ key: "entity-schema", label: "Entity Schema Graph", earned: 22, max: 24 }],
      raw: 86,
      final: 80,
    },
  },
  scoreAccounting: {
    seo: {
      raw: 84,
      max: 100,
      unearnedTotal: 4,
      unearned: [{ checkId: "tech-response-time", title: "Server Response Time", lost: 4 }],
      ceilings: [],
      final: 82,
    },
    aeo: { raw: 72, max: 100, unearnedTotal: 0, unearned: [], ceilings: [], final: 72 },
    geo: { raw: 86, max: 100, unearnedTotal: 0, unearned: [], ceilings: [], final: 80 },
    overall: { weighted: 80, gates: [], final: 80 },
  },
  auditConfidence: {
    percent: 95,
    htmlFetched: true,
    robotsChecked: true,
    sitemapChecked: true,
    structuredDataParsed: true,
    notes: ["Sitemap check fell back to the standard location."],
  },
  whyNotHigher: [
    {
      checkId: "onpage-meta-desc",
      title: "Meta Description Tag",
      pillar: "SEO",
      category: "onpage",
      pointsLost: 8,
      severity: "high",
      reason: "Meta description length suboptimal (only 34 chars).",
    },
    {
      checkId: "aeo-qa-structure",
      title: "Question & Answer Heading Structure",
      pillar: "AEO",
      category: "aeo",
      pointsLost: 10,
      severity: "medium",
      reason: "Answers embedded deep in multi-paragraph sections.",
    },
  ],
  signalMatrix: [
    {
      signal: "HTTPS transport",
      pillar: "SEO",
      status: "PASS",
      impact: "high",
      evidence: "Valid TLS 1.3 certificate detected.",
    },
    {
      signal: "Meta description length",
      pillar: "SEO",
      status: "WARN",
      impact: "high",
      evidence: "Only 34 characters detected.",
      recommendation: "Expand to 140-155 characters.",
    },
    {
      signal: "Legacy feed endpoint",
      pillar: "SEO",
      status: "NOT_VERIFIED",
      impact: "low",
      evidence: "Endpoint unreachable from the audit network.",
    },
  ],
  couldntVerify: [
    { item: "Legacy RSS feed", reason: "Endpoint returned no parseable content." },
    { item: "Staging robots rules", reason: "Staging host is outside the audit scope." },
  ],
  quickWins: [
    {
      id: "qw-meta-desc",
      title: "Expand the meta description",
      pillar: "SEO",
      reason: "Short snippet wastes search real estate.",
      recommendation: "Rewrite to 140-155 characters with a call to action.",
      effort: "low",
      impact: "high",
      pointsLost: 8,
    },
  ],
  deepFixes: [
    {
      id: "df-entity-graph",
      title: "Strengthen entity corroboration",
      pillar: "GEO",
      reason: "Single-source entity claims limit citation confidence.",
      recommendation: "Add Organization sameAs profile links.",
      effort: "high",
      impact: "medium",
      pointsLost: 4,
    },
  ],
  pageIntelligence: {
    content: {
      wordCount: 1240,
      headingDistribution: { h1: 1, h2: 4, h3: 8, h4plus: 2 },
      paragraphCount: 31,
      imagesPer100Words: 1.1,
      ogCoverage: { title: true, description: true, image: true },
      twitterCoverage: { card: true, title: true, image: true },
    },
    links: {
      internalCount: 28,
      externalCount: 6,
      weakAnchorCount: 0,
      weakAnchorExamples: [],
      emptyAnchorCount: 1,
    },
    images: {
      total: 14,
      missingAlt: 3,
      emptyAlt: 1,
      imagesWithDimensions: 9,
      imagesWithoutDimensions: 5,
      formats: { png: 8, jpg: 4, svg: 2 },
    },
    structuredData: {
      validBlocks: 2,
      invalidBlocks: 0,
      schemaTypes: ["Organization", "WebSite"],
      duplicateTypeCount: 0,
      organization: true,
      website: true,
      breadcrumb: false,
      faq: false,
      article: false,
    },
    entity: {
      metaSiteName: "Example",
      schemaName: "Example",
      namesAgree: true,
      sameAsCount: 3,
      hasAuthorSignals: true,
      canonicalHostConsistent: true,
    },
    aeo: {
      questionHeadings: 3,
      questionHeadingsWithAnswer: 2,
      answerCoveragePercent: 67,
      faqLikePatterns: true,
      faqSchemaPresent: false,
      visibleFaqWithoutSchema: true,
    },
    freshness: { publishedAt: null, modifiedAt: null, source: null },
  },
};

describe("full detailed PDF export", () => {
  it("includes all major report sections", () => {
    const html = generateAuditPdfHtml(FULL_REPORT);
    for (const section of [
      "Executive Summary",
      "Pillar Overview",
      "Why Not Higher",
      "Visual Diagnostics",
      "Pillar Breakdown",
      "GEO Diagnostics",
      "Signal Matrix",
      "Page Health Snapshot",
      "Page Intelligence",
      "Detailed Checks",
      "Couldn&#039;t Verify",
      "Quick Wins",
      "Deep Fixes",
      "AI Interpretation",
      "Action Plan",
      "Technical Details",
      "Report contents",
    ]) {
      expect(html, `missing section: ${section}`).toContain(section);
    }
  });

  it("does not silently drop any evaluated check (pass, warning, error, not-verified)", () => {
    const html = generateAuditPdfHtml(FULL_REPORT);
    for (const check of FULL_REPORT.checks) {
      expect(html, `dropped check: ${check.id}`).toContain(esc(check.title));
    }
    // Spot-check: a passing check, a warning check, and the NOT VERIFIED entry.
    expect(html).toContain(esc("HTTPS & SSL Encryption"));
    expect(html).toContain(esc("Meta Description Tag"));
    expect(html).toContain("Legacy Sitemap Probe");
    expect(html).toContain("NOT VERIFIED");
    // Check evidence is preserved, not just titles.
    expect(html).toContain(esc("120-160 characters"));
    expect(html).toContain("User-agent: *");
  });

  it("includes AEO/GEO signals and the heading hierarchy", () => {
    const html = generateAuditPdfHtml(FULL_REPORT);
    expect(html).toContain("Question-oriented headings");
    expect(html).toContain("Concise answer blocks");
    expect(html).toContain("Semantic structure");
    expect(html).toContain("Citation-friendly sections");
    expect(html).toContain("Accelerate your engineering workflow");
    expect(html).toContain(esc("What is the difference between SEO, AEO, and GEO?"));
    expect(html).toContain("10 headings analyzed");
  });

  it("includes deductions, breakdown math, confidence, why-not-higher, and milestones", () => {
    const html = generateAuditPdfHtml(FULL_REPORT);
    // No ceilings on the gate-passing fixture — the "none applied" note shows.
    expect(html).toContain("No score ceilings applied");
    expect(html).toContain("Score deductions applied");
    expect(html).toContain(esc("Meta description length suboptimal (only 34 chars)"));
    expect(html).toContain("How each pillar score was earned");
    expect(html).toContain("Technical Foundation");
    expect(html).toContain("unearned −4");
    expect(html).toContain("Audit confidence");
    expect(html).toContain("95%");
    expect(html).toContain(esc("Sitemap check fell back to the standard location."));
    expect(html).toContain("Answerability");
    // Milestones section renders when points remain to the next band.
    expect(html).toContain("Milestones");
  });

  it("includes AI recommendations with full detail when Gemini content is available", () => {
    const html = generateAuditPdfHtml(FULL_REPORT);
    expect(html).toContain("Improve the meta description");
    expect(html).toContain("Add descriptive alternative text to 3 images");
    expect(html).toContain("Structure direct 1-sentence answer blocks");
    expect(html).toContain("Suggested copy to deploy");
    expect(html).toContain("Code snippet adjustment");
    expect(html).toContain("Fast TTFB (84ms)");
    expect(html).not.toContain("Deterministic mode");
  });

  it("preserves the deterministic fallback wording when Gemini is unavailable", () => {
    const fallbackReport: SeoAuditReport = {
      ...FULL_REPORT,
      aiInsight: { ...FULL_REPORT.aiInsight, isAvailable: false },
    };
    const html = generateAuditPdfHtml(fallbackReport);
    expect(html).toContain("Deterministic mode");
    expect(html).toContain("AI recommendations are currently operating in deterministic rule mode.");
    // Fallback insight content itself is still included.
    expect(html).toContain(esc(fallbackReport.aiInsight.overview));
  });

  it("includes the complete technical details section", () => {
    const html = generateAuditPdfHtml(FULL_REPORT);
    for (const label of [
      "Protocol &amp; encryption",
      "HTTP status",
      "Server response time",
      "Content type",
      "HTML payload size",
      "Redirect hops",
      "Canonical URL",
      "robots.txt status",
      "XML sitemap status",
      "Viewport",
      "Robots meta",
    ]) {
      expect(html, `missing technical row: ${label}`).toContain(label);
    }
    expect(html).toContain("https://example.com/");
    expect(html).toContain("Valid XML (42 URLs)");
  });

  it("includes quick wins, deep fixes, could-not-verify, and the full action plan", () => {
    const html = generateAuditPdfHtml(FULL_REPORT);
    expect(html).toContain("Expand the meta description");
    expect(html).toContain("Strengthen entity corroboration");
    expect(html).toContain("Legacy RSS feed");
    expect(html).toContain("Staging host is outside the audit scope.");
    expect(html).toContain("Add an expanded meta description");
    expect(html).toContain("Provide concise 1-sentence answers under question headings");
    expect(html).toContain("HTTPS transport");
    expect(html).toContain("Meta description length");
    expect(html).toContain("Endpoint unreachable from the audit network.");
  });
});

describe("Rankly certification eligibility", () => {
  const perfect: SeoAuditReport = { ...FULL_REPORT, overallScore: 100 };

  it("renders the certification section and cover mark for a 100/100 score", () => {
    expect(isRanklyCertified(perfect)).toBe(true);
    const html = generateAuditPdfHtml(perfect);
    expect(html).toContain("RANKLY CERTIFIED");
    expect(html).toContain("Certified for Exceptional Web Visibility");
    expect(html).toContain("Rankly by Nyxen");
    expect(html).toContain("perfect 100/100 Rankly evaluation");
    expect(html).toContain("does not guarantee");
    expect(html).toContain("rkl-seal-arc");
    expect(html).toContain("Rankly Certification");
  });

  it("certifies a report scoring 99 when all rubric gates pass", () => {
    const report = { ...FULL_REPORT, overallScore: 99 };
    expect(isRanklyCertified(report)).toBe(true);
    const html = generateAuditPdfHtml(report);
    expect(html).toContain("RANKLY CERTIFIED");
    expect(html).toContain("99/100");
    // 98-99 must NOT be called perfect.
    expect(html).not.toContain("perfect 100/100");
  });

  it("certifies a report scoring 99.9 when all rubric gates pass (no rounding)", () => {
    const report = { ...FULL_REPORT, overallScore: 99.9 };
    expect(isRanklyCertified(report)).toBe(true);
    expect(generateAuditPdfHtml(report)).toContain("RANKLY CERTIFIED");
  });

  it("does NOT certify a report scoring 95.1 or 97.9 — below the 98 gate", () => {
    expect(isRanklyCertified({ ...FULL_REPORT, overallScore: 95.1 })).toBe(false);
    expect(isRanklyCertified({ ...FULL_REPORT, overallScore: 97.9 })).toBe(false);
  });

  it("does NOT certify when a high-severity finding is unresolved", () => {
    const report: SeoAuditReport = {
      ...FULL_REPORT,
      overallScore: 100,
      checks: [
        ...CLEAN_CHECKS,
        { id: "x", category: "onpage", title: "Severe warning", description: "", status: "warning", severity: "high", impact: "high" },
      ],
    };
    expect(isRanklyCertified(report)).toBe(false);
    expect(generateAuditPdfHtml(report)).not.toContain("RANKLY CERTIFIED");
  });

  it("does NOT certify legacy reports missing the current rubric fields (fail closed)", () => {
    const legacy = { ...FULL_REPORT, overallScore: 100 } as Record<string, unknown>;
    delete legacy.scoreVersion;
    expect(isRanklyCertified(legacy as unknown as SeoAuditReport)).toBe(false);
  });

  it("does NOT certify a report scoring exactly 95", () => {
    const report = { ...FULL_REPORT, overallScore: 95 };
    expect(isRanklyCertified(report)).toBe(false);
    const html = generateAuditPdfHtml(report);
    expect(html).not.toContain("RANKLY CERTIFIED");
    expect(html).not.toContain("Certified for Exceptional");
    expect(html).not.toContain("Rankly Certification");
    expect(html).not.toContain("rkl-seal-arc");
  });

  it("certification text and mark are absent from ordinary non-qualifying reports", () => {
    const html = generateAuditPdfHtml(FULL_REPORT); // overallScore 78
    expect(html).not.toContain("RANKLY CERTIFIED");
    expect(html).not.toContain("Certified for Exceptional");
    expect(html).not.toContain("Rankly Certification");
    expect(html).not.toContain("rkl-seal-arc");
  });

  it("the seal is a self-contained inline SVG with no remote assets", () => {
    const seal = renderCertificationSeal(120);
    expect(seal).toContain("<svg");
    expect(seal).toContain("100/100");
    // No remote references: no external images, stylesheets, fonts, or links.
    // (The xmlns namespace URI is an XML identifier, not a fetched asset.)
    for (const remote of ['href="http', "src=\"http", "url(http", "xlink:href=\"http", "@import"]) {
      expect(seal, `remote asset reference: ${remote}`).not.toContain(remote);
    }
  });
});

describe("legacy report compatibility", () => {
  it("renders without crashing when newer optional fields are missing", () => {
    const legacy = JSON.parse(JSON.stringify(DEMO_AUDIT)) as Record<string, unknown>;
    for (const key of [
      "rawPillarScores",
      "scoreCeilings",
      "pillarBreakdown",
      "scoreAccounting",
      "auditConfidence",
      "whyNotHigher",
      "signalMatrix",
      "couldntVerify",
      "quickWins",
      "deepFixes",
      "pageIntelligence",
      "scoreDeductions",
      "pageType",
    ]) {
      delete legacy[key];
    }
    const snapshot = legacy.snapshot as Record<string, unknown>;
    delete snapshot.h1Text;
    const technical = (legacy as { technicalDetails: Record<string, unknown> }).technicalDetails;
    delete technical.viewport;
    delete technical.robotsMeta;
    delete technical.canonicalUrl;

    let html = "";
    expect(() => {
      html = generateAuditPdfHtml(legacy as unknown as SeoAuditReport);
    }).not.toThrow();
    expect(html).toContain("example.com");
    expect(html).toContain("Executive Summary");
    expect(html).toContain("Detailed Checks");
    expect(html).toContain("Technical Details");
    expect(html).toContain("Page Health Snapshot");
    expect(html).not.toContain("RANKLY CERTIFIED");
  });
});
