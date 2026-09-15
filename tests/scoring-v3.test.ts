import { describe, it, expect } from "vitest";
import { parseHtml } from "../src/lib/seo/parser";
import { analyzeSeo } from "../src/lib/seo/analyzer";
import { calculateIntelligenceScores, getScoreInterpretation, SCORE_VERSION } from "../src/lib/seo/scorer";
import type { RawFetchResult, AuxiliaryFetchResult } from "@/types/audit";

/**
 * SCORING RUBRIC v3 — quality-based tightening, high-score gates/ceilings,
 * arithmetic invariants, page-type awareness, and boundary behavior.
 *
 * These tests pin the contract: 100 requires a genuinely complete page,
 * weak signals no longer earn full credit, and every gate is deterministic.
 */

const BASE = "https://v2.example.com";
const ROBOTS_OK: AuxiliaryFetchResult = { url: `${BASE}/robots.txt`, status: 200, content: "User-agent: *", exists: true };
const SITEMAP_OK: AuxiliaryFetchResult = { url: `${BASE}/sitemap.xml`, status: 200, content: "<urlset></urlset>", exists: true };

function fetchResult(overrides: Partial<RawFetchResult> = {}): RawFetchResult {
  return {
    url: `${BASE}/`,
    finalUrl: `${BASE}/`,
    status: 200,
    statusText: "OK",
    headers: {},
    html: "<html></html>",
    responseTimeMs: 120,
    redirectCount: 0,
    isHttps: true,
    contentType: "text/html",
    contentLength: 1000,
    ...overrides,
  };
}

function run(html: string, overrides: Partial<RawFetchResult> = {}, pageType: Parameters<typeof analyzeSeo>[4] = "Homepage") {
  const doc = parseHtml(html, overrides.finalUrl ?? `${BASE}/`);
  const checks = analyzeSeo(fetchResult(overrides), doc, ROBOTS_OK, SITEMAP_OK, pageType);
  const result = calculateIntelligenceScores(checks, doc, pageType, {
    htmlFetched: true,
    robotsVerified: true,
    sitemapVerified: true,
  });
  return { result, doc, checks };
}

const ORG_SCHEMA = `<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "V2 Test",
  url: BASE,
  logo: `${BASE}/logo.png`,
  description: "Organization fixture for deterministic scoring tests.",
  founder: { "@type": "Person", name: "Jane Doe" },
  sameAs: ["https://x.com/v2test", "https://github.com/v2test"],
})}</script>`;

const FAQ_Q1 = "What is V2 Test?";
const FAQ_A1 = "V2 Test is a deterministic website visibility auditor that evaluates SEO, AEO, and GEO signals from public pages without machine learning.";
const FAQ_Q2 = "How does V2 Test calculate scores?";
const FAQ_A2 = "V2 Test applies transparent TypeScript rules to measured signals like metadata, headings, and structured data validity.";
const FAQ_SCHEMA = `<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    { "@type": "Question", name: FAQ_Q1, acceptedAnswer: { "@type": "Answer", text: FAQ_A1 } },
    { "@type": "Question", name: FAQ_Q2, acceptedAnswer: { "@type": "Answer", text: FAQ_A2 } },
  ],
})}</script>`;

/** Every quality gate satisfied — the only page allowed to reach 100. */
function strongPage(opts: {
  title?: string;
  description?: string;
  internalLinks?: number;
  body?: string;
} = {}): string {
  const links = Array.from({ length: opts.internalLinks ?? 5 }, (_, i) => `<a href="/page-${i}">Descriptive destination link number ${i + 1}</a>`).join("");
  const filler = "Deterministic audits measure real signals from public markup. ".repeat(24);
  return `<!DOCTYPE html><html lang="en"><head>` +
    `<title>${opts.title ?? "V2 Test — Deterministic Website Visibility Audits"}</title>` +
    `<meta name="description" content="${opts.description ?? "V2 Test measures website visibility across traditional search engines, answer engines, and generative AI models with deterministic rules."}" />` +
    `<link rel="canonical" href="${BASE}/" />` +
    `<meta name="viewport" content="width=device-width, initial-scale=1.0" />` +
    `<meta property="og:title" content="V2 Test Deterministic Website Visibility" />` +
    `<meta property="og:description" content="V2 Test audits website visibility with deterministic rules and evidence-based scoring." />` +
    `<meta property="og:image" content="${BASE}/og.png" />` +
    `<meta property="og:url" content="${BASE}/" />` +
    `<meta property="og:site_name" content="V2 Test" />` +
    `<meta name="twitter:card" content="summary_large_image" />` +
    `<meta name="twitter:title" content="V2 Test Deterministic Website Visibility" />` +
    ORG_SCHEMA +
    FAQ_SCHEMA +
    `</head><body>` +
    `<h1>V2 Test deterministic website audits</h1>` +
    `<h2>What does V2 Test measure?</h2><p>V2 Test measures deterministic website visibility signals from public markup without machine learning, and this direct answer paragraph comfortably exceeds the eighty character extraction threshold.</p>` +
    `<h2>How does scoring work?</h2><p>Scoring applies fixed TypeScript rules to measured signals like metadata, headings, and structured data validity, with every deduction referencing real deterministic evidence.</p>` +
    `<h2>Methodology section</h2><p>${filler}</p>` +
    `<h3>Sub-point one</h3><p>Supporting detail for the methodology section of the page.</p>` +
    `<h3>Sub-point two</h3><p>Additional supporting detail for the methodology section.</p>` +
    links +
    `<section id="faq"><h2>Frequently asked questions.</h2>` +
    `<div><h3>${FAQ_Q1}</h3><p>${FAQ_A1}</p></div>` +
    `<div><h3>${FAQ_Q2}</h3><p>${FAQ_A2}</p></div>` +
    `</section>` +
    (opts.body ?? `<img src="/dashboard.png" alt="V2 Test dashboard illustration" width="800" height="500" />`) +
    `</body></html>`;
}

describe("rubric v3: quality-based tightening (binary easy-passes removed)", () => {
  it("a 30-39 char title now WARNS (previously passed on length alone)", () => {
    const html = strongPage({ title: "Short title" }); // 11 chars
    const { checks } = run(html);
    expect(checks.find((c) => c.id === "onpage-title")?.status).toBe("warning");
  });

  it("a generic keyword-stuffed title warns even at ideal length", () => {
    const html = strongPage({ title: "Cheap Cheap Cheap Deals Deals Online Store Cheap Prices Here" });
    const { checks } = run(html);
    expect(checks.find((c) => c.id === "onpage-title")?.status).toBe("warning");
  });

  it("a description under 80 characters warns (was closer to pass)", () => {
    const html = strongPage({ description: "Too short." });
    const { checks } = run(html);
    expect(checks.find((c) => c.id === "onpage-meta-desc")?.status).toBe("warning");
  });

  it("a description that duplicates the title verbatim warns", () => {
    const html = strongPage({
      description: "V2 Test — Deterministic Website Visibility Audits",
    });
    const { checks } = run(html);
    expect(checks.find((c) => c.id === "onpage-meta-desc")?.status).toBe("warning");
  });

  it("flat heading structure (no H2 sections) warns", () => {
    const html = strongPage().replace(/<h2>.*<\/h2>/g, "");
    const { checks } = run(html);
    expect(checks.find((c) => c.id === "onpage-hierarchy")?.status).toBe("warning");
  });

  it("fewer than 5 internal links no longer earns full link credit", () => {
    const html = strongPage({ internalLinks: 3 });
    const { checks } = run(html);
    expect(checks.find((c) => c.id === "onpage-links-internal")?.status).toBe("warning");
  });

  it("content under 300 words warns even when above the old 150-word bar", () => {
    const thin = `<!DOCTYPE html><html lang="en"><head><title>V2 Test — Thin Content Page For Threshold Verification</title>` +
      `<meta name="description" content="A moderately sized description that is inside the passing quality window for snippets." />` +
      `<link rel="canonical" href="${BASE}/" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />` +
      `<meta property="og:title" content="V2 Test thin content page" /><meta property="og:description" content="Description text long enough to be meaningful." />` +
      `<meta property="og:image" content="${BASE}/og.png" /><meta property="og:url" content="${BASE}/" />` +
      `<meta name="twitter:card" content="summary_large_image" />${ORG_SCHEMA}</head>` +
      `<body><h1>Thin page</h1><h2>Section one</h2><p>${"Some words here. ".repeat(20)}</p><h2>Section two</h2><p>${"More words. ".repeat(12)}</p>` +
      `<a href="/a">Descriptive destination one</a><a href="/b">Descriptive destination two</a><a href="/c">Descriptive destination three</a><a href="/d">Descriptive destination four</a><a href="/e">Descriptive destination five</a></body></html>`;
    const { checks } = run(thin);
    expect(checks.find((c) => c.id === "content-word-count")?.status).toBe("warning");
  });

  it("a single sameAs reference no longer counts as corroboration", () => {
    const html = strongPage().replace(
      '"sameAs":["https://x.com/v2test","https://github.com/v2test"]',
      '"sameAs":["https://x.com/v2test"]'
    );
    const { checks } = run(html);
    expect(checks.find((c) => c.id === "geo-entity-corroboration")?.status).toBe("warning");
  });

  it("a bare entity stub (name only) warns on entity-graph depth", () => {
    const stubSchema = `<script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "V2 Test",
    })}</script>`;
    const html = strongPage().replace(ORG_SCHEMA, stubSchema);
    const { checks } = run(html);
    expect(checks.find((c) => c.id === "geo-entity-depth")?.status).toBe("warning");
  });

  it("pages with no declared identity no longer earn identity points for free", () => {
    const html = strongPage().replace(ORG_SCHEMA, "").replace(`<meta property="og:site_name" content="V2 Test" />`, "");
    const { checks } = run(html);
    expect(checks.find((c) => c.id === "geo-identity-consistency")?.status).toBe("warning");
  });

  it("relative og:image URLs warn (absolute URLs required for full credit)", () => {
    const html = strongPage().replace(`<meta property="og:image" content="${BASE}/og.png" />`, `<meta property="og:image" content="/og.png" />`);
    const { checks } = run(html);
    expect(checks.find((c) => c.id === "social-og-image")?.status).toBe("warning");
  });

  it("TTFB between 600-1200ms warns instead of passing", () => {
    const { checks } = run(strongPage(), { responseTimeMs: 900 });
    expect(checks.find((c) => c.id === "tech-response-time")?.status).toBe("warning");
  });

  it("a cross-page canonical on the same host warns (dedup signal)", () => {
    const html = strongPage().replace(`<link rel="canonical" href="${BASE}/" />`, `<link rel="canonical" href="${BASE}/other-page" />`);
    const { checks } = run(html);
    expect(checks.find((c) => c.id === "tech-canonical")?.status).toBe("warning");
  });
});

describe("rubric v3: high-score gates and ceilings", () => {
  it("unresolved critical findings cap the overall score at 72", () => {
    const html = strongPage().replace('<html lang="en">', '<html lang="en"><meta name="robots" content="noindex" />');
    const { result } = run(html);
    expect(result.scoreCeilings.some((c) => c.code === "gate-critical-findings")).toBe(true);
    expect(result.overallScore).toBeLessThanOrEqual(72);
  });

  it("a missing canonical caps the SEO pillar at 90 (broken canonical strategy)", () => {
    const html = strongPage().replace(`<link rel="canonical" href="${BASE}/" />`, "");
    const { result, checks } = run(html);
    expect(checks.find((c) => c.id === "tech-canonical")?.status).toBe("warning");
    expect(result.pillars.seo.score).toBeLessThanOrEqual(90);
  });

  it("invalid JSON-LD caps GEO (structured-data inconsistency gate)", () => {
    const html = strongPage().replace(
      "</head>",
      `<script type="application/ld+json">{ broken json !!! }</script></head>`
    );
    const { result } = run(html);
    const gate = result.scoreCeilings.find((c) => c.code === "geo-broken-structured-data");
    expect(gate).toBeDefined();
    expect(result.pillars.geo.score).toBeLessThanOrEqual(gate!.ceiling);
  });

  it("the score milestone diagnostics explain the 90/95/98/100 bands", () => {
    const { result } = run(strongPage({ internalLinks: 3 }));
    expect(result.milestones.map((m) => m.threshold)).toEqual([90, 95, 98, 100]);
    const firstGap = result.milestones.find((m) => m.gap > 0);
    expect(firstGap).toBeDefined();
    expect(firstGap!.gap).toBe(firstGap!.threshold - result.overallScore);
    // Blockers reference real check IDs or gate codes.
    const validIds = new Set(result.whyNotHigher.map((f) => f.checkId));
    for (const b of firstGap!.blockers) {
      expect(validIds.has(b.checkId) || b.checkId.startsWith("gate-") || b.checkId.includes("-blocked")).toBe(true);
    }
  });

  it("the perfect page reports a 100-milestone gap of zero", () => {
    const { result } = run(strongPage());
    expect(result.overallScore).toBe(100);
    const perfect = result.milestones.find((m) => m.threshold === 100)!;
    expect(perfect.gap).toBe(0);
  });
});

describe("rubric v3: page-type awareness", () => {
  /** Strip FAQ sources AND rename the main Q&A headings to plain topics. */
  const noQaHtml = () =>
    strongPage()
      .replace(FAQ_SCHEMA, "")
      .replace(/<section id="faq">[\s\S]*<\/section>/, "")
      .replace("What does V2 Test measure?", "Measurement scope")
      .replace("How does scoring work?", "Scoring methodology");

  it("missing Q&A structure softens to warning for Portfolio pages", () => {
    const { checks } = run(noQaHtml(), {}, "Portfolio");
    expect(checks.find((c) => c.id === "aeo-qa-structure")?.status).toBe("warning");
    expect(checks.find((c) => c.id === "aeo-answer-blocks")?.status).toBe("warning");
    expect(checks.find((c) => c.id === "aeo-qa-structure")?.severity).not.toBe("high");
  });

  it("Homepage pages still error on missing Q&A structure (high severity)", () => {
    const { checks } = run(noQaHtml(), {}, "Homepage");
    expect(checks.find((c) => c.id === "aeo-qa-structure")?.status).toBe("error");
    expect(checks.find((c) => c.id === "aeo-qa-structure")?.severity).toBe("high");
  });
});

describe("rubric v3: arithmetic invariants", () => {
  it("every pillar's breakdown rows sum to exactly 100", () => {
    const { result } = run(strongPage());
    for (const p of ["seo", "aeo", "geo"] as const) {
      const b = result.pillarBreakdown[p];
      expect(b.rows.reduce((a, r) => a + r.max, 0)).toBe(100);
      expect(b.rows.reduce((a, r) => a + r.earned, 0)).toBe(b.raw);
      expect(b.final).toBeLessThanOrEqual(b.raw);
    }
  });

  it("overall equals round(SEO×0.5 + AEO×0.25 + GEO×0.25) exactly", () => {
    const { result } = run(strongPage());
    const expected = Math.round(
      result.pillars.seo.score * 0.5 + result.pillars.aeo.score * 0.25 + result.pillars.geo.score * 0.25
    );
    expect(result.overallScore).toBe(expected);
  });

  it("a 100 score has zero non-pass checks, zero ceilings, and full confidence", () => {
    const { result, checks } = run(strongPage());
    expect(result.overallScore).toBe(100);
    expect(result.scoreCeilings).toHaveLength(0);
    expect(result.auditConfidence.percent).toBe(100);
    expect(result.whyNotHigher).toHaveLength(0);
    expect(result.scoreDeductions).toHaveLength(0);
    expect(checks.filter((c) => c.status !== "pass" && !c.notVerified)).toHaveLength(0);
    expect(result.scoreVersion).toBe(SCORE_VERSION);
    expect(SCORE_VERSION).toBe("3");
  });

  it("score boundaries map to the documented bands", () => {
    expect(getScoreInterpretation(100)).toBe("Flawless — top of the elite tier");
    expect(getScoreInterpretation(98)).toBe("Exceptional — elite tier");
    expect(getScoreInterpretation(95)).toBe("Excellent, but short of certification");
    expect(getScoreInterpretation(90)).toBe("Exceptional foundation");
    expect(getScoreInterpretation(80)).toBe("Strong, with room to refine");
    expect(getScoreInterpretation(70)).toBe("Good, but important gaps remain");
    expect(getScoreInterpretation(50)).toBe("Needs focused improvement");
    expect(getScoreInterpretation(30)).toBe("Several important issues need attention");
    expect(getScoreInterpretation(10)).toBe("Major improvements recommended");
  });

  it("deductions remain deduplicated with descending point losses", () => {
    const { result } = run(strongPage({ internalLinks: 2 }));
    const ids = result.whyNotHigher.map((f) => f.checkId);
    expect(new Set(ids).size).toBe(ids.length);
    for (let i = 1; i < result.whyNotHigher.length; i++) {
      expect(result.whyNotHigher[i - 1].pointsLost).toBeGreaterThanOrEqual(result.whyNotHigher[i].pointsLost);
    }
    expect(result.scoreDeductions.length).toBe(result.whyNotHigher.length);
  });
});
