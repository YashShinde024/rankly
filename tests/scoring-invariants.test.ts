import { describe, it, expect } from "vitest";
import { parseHtml } from "../src/lib/seo/parser";
import { analyzeSeo } from "../src/lib/seo/analyzer";
import {
  calculateIntelligenceScores,
  SCORE_VERSION,
} from "../src/lib/seo/scorer";
import * as scorerModule from "../src/lib/seo/scorer";
import type { RawFetchResult, AuxiliaryFetchResult } from "@/types/audit";

/**
 * Scoring invariants: one canonical pipeline, every number reconcilable.
 *
 * Guardrails:
 *  - overall derives ONLY from canonical pillar finals + recorded gates
 *  - ceilings are never deductions (separate representation, separate math)
 *  - status (pass/warning/error) and severity (info/low/medium/high/critical)
 *    are distinct concepts end to end
 *  - no v2 scoring constants, weights, or rescale models remain
 */

const BASE = "https://invariant.example.com";
const ROBOTS_OK: AuxiliaryFetchResult = {
  url: `${BASE}/robots.txt`,
  status: 200,
  content: "User-agent: *\nAllow: /",
  exists: true,
};
const SITEMAP_OK: AuxiliaryFetchResult = {
  url: `${BASE}/sitemap.xml`,
  status: 200,
  content: "<urlset></urlset>",
  exists: true,
};

function fetchResult(html: string, responseTimeMs = 120): RawFetchResult {
  return {
    url: `${BASE}/`,
    finalUrl: `${BASE}/`,
    status: 200,
    statusText: "OK",
    headers: {},
    html,
    responseTimeMs,
    redirectCount: 0,
    isHttps: true,
    contentType: "text/html; charset=utf-8",
    contentLength: html.length,
  };
}

const filler = "Deterministic audits measure real signals from public markup. ".repeat(22);

const PERFECT_HTML =
  `<!DOCTYPE html><html lang="en"><head>` +
  `<title>Acme — Website Audit for SEO, AEO and GEO Visibility</title>` +
  `<meta name="description" content="Acme audits website visibility across traditional search engines, answer engines, and generative AI models with fixes." />` +
  `<link rel="canonical" href="${BASE}/" />` +
  `<meta name="viewport" content="width=device-width, initial-scale=1" />` +
  `<meta property="og:title" content="Acme Website Audit — SEO, AEO and GEO Visibility" /><meta property="og:description" content="Acme audits website visibility across search engines, answer engines, and generative AI models." />` +
  `<meta property="og:image" content="${BASE}/og.png" /><meta property="og:url" content="${BASE}/" />` +
  `<meta property="og:site_name" content="Acme" /><meta name="twitter:card" content="summary_large_image" />` +
  `<meta name="twitter:title" content="Acme Website Audit" />` +
  `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${BASE}/#organization`,
        name: "Acme",
        url: BASE,
        logo: `${BASE}/logo.png`,
        description: "Acme website intelligence platform.",
        founder: { "@type": "Person", name: "Jane Doe", url: "https://jane.example" },
        parentOrganization: { "@type": "Organization", name: "Acme Inc", url: "https://acme.example" },
        sameAs: ["https://x.com/acme", "https://www.instagram.com/acme", "https://acme.example"],
      },
      {
        "@type": "WebSite",
        "@id": `${BASE}/#website`,
        name: "Acme",
        url: BASE,
        publisher: { "@id": `${BASE}/#organization` },
      },
    ],
  })}</script>` +
  `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      { "@type": "Question", name: "What is Acme?", acceptedAnswer: { "@type": "Answer", text: "Acme is a deterministic website visibility auditor that evaluates SEO, AEO, and GEO signals from public pages." } },
      { "@type": "Question", name: "How does Acme calculate scores?", acceptedAnswer: { "@type": "Answer", text: "Acme applies transparent TypeScript rules to measured signals like metadata, headings, and structured data validity." } },
    ],
  })}</script>` +
  `</head><body>` +
  `<h1>Acme website intelligence</h1>` +
  `<h2>Platform overview section</h2><p>${filler}</p>` +
  `<h2>Methodology section</h2><p>${filler}</p>` +
  `<a href="/features">Features overview</a><a href="/pricing">Pricing plans</a><a href="/docs">Documentation index</a>` +
  `<a href="/methodology">Methodology explained</a><a href="/changelog">Product changelog</a>` +
  `<a href="https://partner.example">Partner organization website</a>` +
  `<img src="/a.png" alt="Dashboard illustration" width="800" height="500" />` +
  `<img src="/b.png" alt="Report illustration" width="800" height="500" />` +
  `<section id="faq"><h2>Frequently asked questions.</h2>` +
  `<div><h3>What is Acme?</h3><div><p>Acme is a deterministic website visibility auditor that evaluates SEO, AEO, and GEO signals from public pages.</p></div></div>` +
  `<div><h3>How does Acme calculate scores?</h3><div><p>Acme applies transparent TypeScript rules to measured signals like metadata, headings, and structured data validity.</p></div></div>` +
  `</section>` +
  `</body></html>`;

function runFull(html: string, responseTimeMs = 120, pageType: "Homepage" | "Unknown" = "Homepage") {
  const doc = parseHtml(html, `${BASE}/`);
  const checks = analyzeSeo(fetchResult(html, responseTimeMs), doc, ROBOTS_OK, SITEMAP_OK, pageType);
  const result = calculateIntelligenceScores(checks, doc, pageType, {
    htmlFetched: true,
    robotsVerified: true,
    sitemapVerified: true,
  });
  return { doc, checks, result };
}

describe("overall derives from canonical pillar finals (never inherits a pillar)", () => {
  it("perfect page: weighted math reconciles exactly", () => {
    const { result } = runFull(PERFECT_HTML);
    const { seo, aeo, geo } = result.pillarBreakdown;
    expect(result.overallScore).toBe(100);
    expect(result.scoreAccounting.overall.weighted).toBe(
      Math.round(seo.final * 0.5 + aeo.final * 0.25 + geo.final * 0.25)
    );
    expect(result.scoreAccounting.overall.gates).toEqual([]);
    expect(result.scoreAccounting.overall.final).toBe(result.overallScore);
  });

  it("reported self-audit scenario: SEO raw 96, AEO/GEO 100, overall 82 via the Overall high gate", () => {
    const doc = parseHtml(PERFECT_HTML, `${BASE}/`);
    // Inject the measured slow-response finding exactly as the analyzer emits
    // it (status error, severity high) with a 1351ms observed value.
    const checks = analyzeSeo(fetchResult(PERFECT_HTML, 1351), doc, ROBOTS_OK, SITEMAP_OK, "Homepage").map(
      (c) =>
        c.id === "tech-response-time"
          ? { ...c, status: "error" as const, severity: "high" as const, value: "1351ms", actual: "1351ms" }
          : c
    );
    const result = calculateIntelligenceScores(checks, doc, "Homepage", {
      htmlFetched: true,
      robotsVerified: true,
      sitemapVerified: true,
    });

    // SEO loses only the 4 response-time points: raw 96, NO pillar ceiling.
    expect(result.pillarBreakdown.seo.raw).toBe(96);
    expect(result.pillarBreakdown.seo.final).toBe(96);
    expect(result.scoreAccounting.seo.ceilings).toEqual([]);
    expect(result.scoreAccounting.seo.unearnedTotal).toBe(4);
    // Overall is min(weighted 98, high gate 82) — recorded under Overall.
    expect(result.scoreAccounting.overall.weighted).toBe(98);
    expect(result.scoreAccounting.overall.gates).toEqual(
      expect.arrayContaining([{ code: "gate-high-severity-findings", cap: 82, reason: expect.any(String) }])
    );
    expect(result.overallScore).toBe(82);
    // The gate must NOT be misattributed to the SEO pillar.
    expect(
      result.scoreCeilings.filter((c) => c.code === "gate-high-severity-findings").map((c) => c.pillar)
    ).toEqual(["Overall"]);
  });

  it("overall cannot accidentally equal one pillar unless the math says so", () => {
    const { result } = runFull(PERFECT_HTML);
    const weighted = Math.round(
      result.pillarBreakdown.seo.final * 0.5 +
        result.pillarBreakdown.aeo.final * 0.25 +
        result.pillarBreakdown.geo.final * 0.25
    );
    const caps = result.scoreAccounting.overall.gates.map((g) => g.cap);
    expect(result.overallScore).toBe(Math.min(weighted, ...caps));
    expect(Number.isInteger(result.overallScore)).toBe(true);
  });
});

describe("raw, deductions, ceilings, and finals reconcile", () => {
  it("pillar final equals min(raw, pillar ceilings) and deductions are separate", () => {
    const { result } = runFull(PERFECT_HTML);
    for (const key of ["seo", "aeo", "geo"] as const) {
      const acct = result.scoreAccounting[key];
      const caps = acct.ceilings.map((c) => c.ceiling);
      expect(acct.final).toBe(Math.min(acct.raw, ...caps));
      expect(acct.unearnedTotal).toBe(acct.unearned.reduce((a, u) => a + u.lost, 0));
      // Ceiling codes never appear as deduction entries and vice versa.
      const ceilingCodes = new Set(acct.ceilings.map((c) => c.code));
      for (const u of acct.unearned) {
        expect(u.lost).toBeGreaterThan(0);
        expect(ceilingCodes.has(u.checkId)).toBe(false);
      }
    }
  });

  it("score values stay bounded 0–100", () => {
    const { result } = runFull(PERFECT_HTML);
    const values = [
      result.overallScore,
      result.pillarBreakdown.seo.final,
      result.pillarBreakdown.aeo.final,
      result.pillarBreakdown.geo.final,
      result.pillarBreakdown.seo.raw,
      result.scoreAccounting.overall.weighted,
    ];
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it("changing one SEO check cannot move AEO/GEO finals", () => {
    const base = runFull(PERFECT_HTML).result;
    const doc = parseHtml(PERFECT_HTML, `${BASE}/`);
    const checks = analyzeSeo(fetchResult(PERFECT_HTML), doc, ROBOTS_OK, SITEMAP_OK, "Homepage").map((c) =>
      c.id === "tech-viewport" ? { ...c, status: "warning" as const, severity: "low" as const } : c
    );
    const altered = calculateIntelligenceScores(checks, doc, "Homepage", {
      htmlFetched: true,
      robotsVerified: true,
      sitemapVerified: true,
    });
    expect(altered.pillarBreakdown.aeo.final).toBe(base.pillarBreakdown.aeo.final);
    expect(altered.pillarBreakdown.geo.final).toBe(base.pillarBreakdown.geo.final);
    expect(altered.pillarBreakdown.seo.final).toBeLessThan(base.pillarBreakdown.seo.final);
  });
});

describe("milestones derive from the canonical displayed overall", () => {
  it("milestone gaps equal threshold minus overall, with gate blockers", () => {
    const doc = parseHtml(PERFECT_HTML, `${BASE}/`);
    const checks = analyzeSeo(fetchResult(PERFECT_HTML, 1351), doc, ROBOTS_OK, SITEMAP_OK, "Homepage").map(
      (c) =>
        c.id === "tech-response-time"
          ? { ...c, status: "error" as const, severity: "high" as const, value: "1351ms", actual: "1351ms" }
          : c
    );
    const { result } = (() => {
      const r = calculateIntelligenceScores(checks, doc, "Homepage", {
        htmlFetched: true,
        robotsVerified: true,
        sitemapVerified: true,
      });
      return { result: r };
    })();
    expect(result.overallScore).toBe(82);
    for (const m of result.milestones) {
      expect(m.gap).toBe(Math.max(0, m.threshold - result.overallScore));
    }
    const m98 = result.milestones.find((m) => m.threshold === 98)!;
    expect(m98.gap).toBe(16);
    expect(m98.blockers.some((b) => b.checkId === "gate-high-severity-findings")).toBe(true);
  });
});

describe("status and severity stay distinct concepts", () => {
  it("response-time failure carries status error with severity high (never 'critical' status)", () => {
    const doc = parseHtml(PERFECT_HTML, `${BASE}/`);
    const checks = analyzeSeo(fetchResult(PERFECT_HTML, 1351), doc, ROBOTS_OK, SITEMAP_OK, "Homepage");
    const rt = checks.find((c) => c.id === "tech-response-time")!;
    // Analyzer emits error/high at >1200ms; the UI must render both facets.
    expect(rt.status).toBe("error");
    expect(rt.severity).toBe("high");
    expect(rt.status).not.toBe("critical");
    expect(["info", "low", "medium", "high", "critical"]).toContain(rt.severity);
  });

  it("response-time tier boundaries are exact and deterministic", () => {
    const at = (ms: number) => {
      const doc = parseHtml(PERFECT_HTML, `${BASE}/`);
      return analyzeSeo(fetchResult(PERFECT_HTML, ms), doc, ROBOTS_OK, SITEMAP_OK, "Homepage").find(
        (c) => c.id === "tech-response-time"
      )!;
    };
    expect(at(400).status).toBe("pass");
    expect(at(401)).toMatchObject({ status: "warning", severity: "low" });
    expect(at(600).status).toBe("warning");
    expect(at(601)).toMatchObject({ status: "warning", severity: "medium" });
    expect(at(800).status).toBe("warning");
    expect(at(801)).toMatchObject({ status: "warning", severity: "medium" });
    expect(at(1200).status).toBe("warning");
    expect(at(1201)).toMatchObject({ status: "error", severity: "high" });
  });
});

describe("no v2 scoring constants, weights, or rescale models remain", () => {
  it("SCORE_VERSION is 3 and no legacy scoring exports exist", () => {
    expect(SCORE_VERSION).toBe("3");
    expect("CATEGORY_WEIGHTS" in scorerModule).toBe(false);
    expect("SCORING_WEIGHTS" in scorerModule).toBe(false);
    expect("ScoreBreakdown" in scorerModule).toBe(false);
  });
});

describe("certification consumes canonical values", () => {
  it("the 82-gated report fails certification on gates, not on invented math", async () => {
    const { evaluateCertificationEligibility } = await import("../src/lib/certification/eligibility");
    const doc = parseHtml(PERFECT_HTML, `${BASE}/`);
    const checks = analyzeSeo(fetchResult(PERFECT_HTML, 1351), doc, ROBOTS_OK, SITEMAP_OK, "Homepage").map(
      (c) =>
        c.id === "tech-response-time"
          ? { ...c, status: "error" as const, severity: "high" as const, value: "1351ms", actual: "1351ms" }
          : c
    );
    const result = calculateIntelligenceScores(checks, doc, "Homepage", {
      htmlFetched: true,
      robotsVerified: true,
      sitemapVerified: true,
    });
    const report = {
      overallScore: result.overallScore,
      pillars: {
        seo: { score: result.pillarBreakdown.seo.final },
        aeo: { score: result.pillarBreakdown.aeo.final },
        geo: { score: result.pillarBreakdown.geo.final },
      },
      auditConfidence: { percent: 100 },
      checks,
      scoreCeilings: result.scoreCeilings,
      scoreVersion: result.scoreVersion,
    };
    const evalResult = evaluateCertificationEligibility(report as never);
    expect(evalResult.eligible).toBe(false);
    expect(evalResult.overallOk).toBe(false); // 82 < 97 on the canonical overall
    expect(evalResult.noHighSeverityFindings).toBe(false);
  });
});
