import { describe, it, expect } from "vitest";
import { parseHtml } from "../src/lib/seo/parser";
import { analyzeSeo } from "../src/lib/seo/analyzer";
import { calculateIntelligenceScores } from "../src/lib/seo/scorer";
import type { RawFetchResult, AuxiliaryFetchResult } from "@/types/audit";

/**
 * REPORT ENGINE v2 regressions — score ceilings, derived deductions,
 * breakdown math, confidence, remediation split, and signal matrix.
 */

const ROBOTS_OK: AuxiliaryFetchResult = { url: "https://example.com/robots.txt", status: 200, content: "User-agent: *", exists: true };
const SITEMAP_MISSING: AuxiliaryFetchResult = { url: "https://example.com/sitemap.xml", status: 404, content: "", exists: false };
const SITEMAP_UNREACHABLE: AuxiliaryFetchResult = { url: "https://example.com/sitemap.xml", status: 0, content: "", exists: false };

function fetchResult(overrides: Partial<RawFetchResult> = {}): RawFetchResult {
  return {
    url: "https://example.com",
    finalUrl: "https://example.com/",
    status: 200,
    statusText: "OK",
    headers: {},
    html: "<html></html>",
    responseTimeMs: 200,
    redirectCount: 0,
    isHttps: true,
    contentType: "text/html",
    contentLength: 1000,
    ...overrides,
  };
}

function run(html: string, overrides: Partial<RawFetchResult> = {}, sitemap = SITEMAP_MISSING as AuxiliaryFetchResult) {
  const doc = parseHtml(html, overrides.finalUrl ?? "https://example.com/");
  const checks = analyzeSeo(fetchResult(overrides), doc, ROBOTS_OK, sitemap);
  const result = calculateIntelligenceScores(checks, doc, "Homepage", {
    htmlFetched: true,
    robotsVerified: true,
    sitemapVerified: sitemap.exists || sitemap.status >= 400,
  });
  return { result, doc, checks };
}

const SOLID_HTML = `
<!DOCTYPE html>
<html lang="en">
<head>
  <title>Example — Solid Site For Visibility Testing</title>
  <meta name="description" content="A description long enough to fall inside the ideal window for search snippets and click-through." />
  <link rel="canonical" href="https://example.com/" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta property="og:title" content="Example" />
  <meta property="og:description" content="desc" />
  <meta property="og:image" content="https://example.com/og.png" />
  <meta name="twitter:card" content="summary_large_image" />
</head>
<body>
  <h1>Solid site</h1>
  <h2>What is this site about?</h2>
  <p>This paragraph directly answers the heading question with more than eighty characters of extractable standalone answer text.</p>
  <h2>How does the product work?</h2>
  <p>The product works by analyzing deterministic signals across search engines, answer engines, and generative AI systems today.</p>
  <a href="/features">Features</a><a href="/pricing">Pricing</a><a href="/docs">Docs</a>
</body>
</html>`;

describe("score ceilings (foundational failures)", () => {
  it("noindex caps SEO at 40 and the overall score at 48", () => {
    const html = SOLID_HTML.replace('<meta name="viewport"', '<meta name="robots" content="noindex, follow" /><meta name="viewport"');
    const { result } = run(html);
    const seoCeiling = result.scoreCeilings.find((c) => c.code === "seo-indexability-blocked");
    expect(seoCeiling).toBeDefined();
    expect(result.pillars.seo.score).toBeLessThanOrEqual(40);
    expect(result.overallScore).toBeLessThanOrEqual(48);
    expect(result.rawPillarScores.seo).toBeGreaterThanOrEqual(result.pillars.seo.score);
  });

  it("insecure HTTP caps SEO at 60", () => {
    const { result } = run(SOLID_HTML, { isHttps: false });
    expect(result.scoreCeilings.some((c) => c.code === "seo-insecure-transport")).toBe(true);
    expect(result.pillars.seo.score).toBeLessThanOrEqual(60);
  });

  it("cross-host canonical caps SEO at 55", () => {
    const html = SOLID_HTML.replace(
      '<link rel="canonical" href="https://example.com/" />',
      '<link rel="canonical" href="https://other-site.net/page" />'
    );
    const { result } = run(html);
    expect(result.scoreCeilings.some((c) => c.code === "seo-canonical-mismatch")).toBe(true);
    expect(result.pillars.seo.score).toBeLessThanOrEqual(55);
  });

  it("non-200 status caps SEO at 45", () => {
    const { result } = run(SOLID_HTML, { status: 500, statusText: "Internal Server Error" });
    expect(result.scoreCeilings.some((c) => c.code === "seo-server-error")).toBe(true);
    expect(result.pillars.seo.score).toBeLessThanOrEqual(45);
  });

  it("no extractable answers caps AEO at 65", () => {
    const html = SOLID_HTML.replace(/<p>[^<]*<\/p>/g, "");
    const { result } = run(html);
    const aeoCeiling = result.scoreCeilings.find((c) => c.pillar === "AEO");
    expect(aeoCeiling).toBeDefined();
    expect(result.pillars.aeo.score).toBeLessThanOrEqual(aeoCeiling!.ceiling);
  });

  it("a strong page has NO pillar-specific ceilings applied", () => {
    const { result } = run(SOLID_HTML);
    // The solid fixture declares no Organization/sameAs entity → GEO may be
    // ceiling-capped, but SEO and AEO must be untouched by pillar ceilings.
    // Overall severity gates (gate-*) may still apply for unresolved
    // high-severity findings (this fixture's content is too thin) — those are
    // global, not pillar-specific.
    expect(
      result.scoreCeilings.filter(
        (c) => c.pillar !== "GEO" && !c.code.startsWith("gate-")
      )
    ).toHaveLength(0);
  });

  it("unresolved high-severity findings cap the overall score at 82", () => {
    // The solid fixture's content is far below 150 words → the AEO answer
    // depth check errors (high severity) → the overall gate applies.
    const { result } = run(SOLID_HTML);
    const gate = result.scoreCeilings.find((c) => c.code === "gate-high-severity-findings");
    expect(gate).toBeDefined();
    expect(result.overallScore).toBeLessThanOrEqual(82);
  });
});

describe("derived deductions & why-not-higher", () => {
  it("deductions derive from scoring math with no double counting", () => {
    const html = SOLID_HTML.replace(/<meta name="description"[^>]*\/>/, "");
    const { result, checks } = run(html);
    const ids = result.whyNotHigher.map((f) => f.checkId);
    expect(new Set(ids).size).toBe(ids.length); // each check appears at most once
    // Every factor's check exists in the emitted checks.
    const checkIds = new Set(checks.map((c) => c.id));
    for (const id of ids) expect(checkIds.has(id)).toBe(true);
    // Sorted descending by points lost.
    for (let i = 1; i < result.whyNotHigher.length; i++) {
      expect(result.whyNotHigher[i - 1].pointsLost).toBeGreaterThanOrEqual(result.whyNotHigher[i].pointsLost);
    }
    // Legacy deductions mirror the same factors.
    expect(result.scoreDeductions.length).toBe(result.whyNotHigher.length);
  });

  it("missing meta description appears as a scored loss", () => {
    // A page that is strong everywhere EXCEPT the missing description: the
    // meta-description loss must surface in the deterministic factor list.
    const strongMissingDesc = `<!DOCTYPE html><html lang="en"><head>` +
      `<title>Example — Strong Page Missing Only Its Description</title>` +
      `<link rel="canonical" href="https://example.com/" />` +
      `<meta name="viewport" content="width=device-width, initial-scale=1.0" />` +
      `<meta property="og:title" content="Example strong page title here" />` +
      `<meta property="og:description" content="A social description long enough to be meaningful for sharing previews." />` +
      `<meta property="og:image" content="https://example.com/og.png" />` +
      `<meta property="og:url" content="https://example.com/" />` +
      `<meta name="twitter:card" content="summary_large_image" />` +
      `<meta name="twitter:title" content="Example strong page title here" />` +
      `<script type="application/ld+json">${JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "Example",
        url: "https://example.com",
        logo: "https://example.com/logo.png",
        description: "Example organization used for deterministic scoring tests.",
        founder: { "@type": "Person", name: "Jane Doe" },
        sameAs: ["https://x.com/example", "https://github.com/example"],
      })}</script></head><body>` +
      `<h1>Strong page</h1>` +
      `<h2>What is deterministic scoring?</h2><p>Deterministic scoring applies fixed TypeScript rules to measured signals without any machine learning, and this paragraph exceeds eighty characters.</p>` +
      `<h2>How does the engine stay auditable?</h2><p>Every deduction references a real check with deterministic evidence, so the score is fully explainable and testable end to end.</p>` +
      `<h2>Depth section</h2><p>${"Additional depth sentence for content. ".repeat(50)}</p>` +
      `<h3>Sub-point one</h3><p>More supporting depth.</p>` +
      `<h3>Sub-point two</h3><p>Even more supporting depth.</p>` +
      `<a href="/a">First internal link</a><a href="/b">Second internal link</a><a href="/c">Third internal link</a><a href="/d">Fourth internal link</a><a href="/e">Fifth internal link</a>` +
      `<section id="faq"><h2>Frequently asked questions.</h2></section>` +
      `</body></html>`;
    const doc = parseHtml(strongMissingDesc, "https://example.com/");
    const checks = analyzeSeo(fetchResult(), doc, ROBOTS_OK, SITEMAP_MISSING);
    const result = calculateIntelligenceScores(checks, doc, "Homepage", {
      htmlFetched: true,
      robotsVerified: true,
      sitemapVerified: true,
    });
    expect(result.whyNotHigher.some((f) => f.checkId === "onpage-meta-desc")).toBe(true);
    // No <meta name="description"> exists; the parser falls back to the short
    // og:description (72 chars < 80) → warning tier loses exactly (5 − 2) = 3.
    expect(result.whyNotHigher.find((f) => f.checkId === "onpage-meta-desc")?.pointsLost).toBe(3);
  });
});

describe("pillar breakdown & overall math", () => {
  it("subcategory rows sum to documented maxima and final scores respect ceilings", () => {
    const { result } = run(SOLID_HTML);
    for (const p of ["seo", "aeo", "geo"] as const) {
      const b = result.pillarBreakdown[p];
      const maxSum = b.rows.reduce((a, r) => a + r.max, 0);
      const earnedSum = b.rows.reduce((a, r) => a + r.earned, 0);
      expect(maxSum).toBe(100);
      expect(earnedSum).toBe(b.raw);
      expect(b.final).toBeLessThanOrEqual(b.raw);
      if (!result.scoreCeilings.some((c) => c.pillar.toUpperCase() === p.toUpperCase())) {
        expect(b.final).toBe(b.raw);
      }
    }
    // Overall = weighted pillars of FINAL scores.
    const expectedOverall = Math.round(
      result.pillars.seo.score * 0.5 + result.pillars.aeo.score * 0.25 + result.pillars.geo.score * 0.25
    );
    expect(result.overallScore).toBe(expectedOverall);
  });
});

describe("audit confidence", () => {
  it("unverifiable sitemap lowers confidence and never scores the site down", () => {
    const good = run(SOLID_HTML, {}, SITEMAP_MISSING);
    const unverifiable = run(SOLID_HTML, {}, SITEMAP_UNREACHABLE);

    expect(good.result.auditConfidence.percent).toBe(100);
    expect(unverifiable.result.auditConfidence.sitemapChecked).toBe(false);
    expect(unverifiable.result.auditConfidence.percent).toBeLessThan(good.result.auditConfidence.percent);

    // NOT-VERIFIED signals are excluded from scoring: pillar scores identical.
    expect(unverifiable.result.pillars.seo.score).toBe(good.result.pillars.seo.score);
    // …and surfaced honestly in the matrix + couldn't-verify list.
    const sitemapRow = unverifiable.result.signalMatrix.find((s) => s.signal === "Sitemap");
    expect(sitemapRow?.status).toBe("NOT_VERIFIED");
    expect(unverifiable.result.couldntVerify.some((u) => u.item === "Sitemap")).toBe(true);
  });
});

describe("quick wins / deep fixes / priorities", () => {
  it("splits remediations by effort taxonomy without overlap", () => {
    const weakHtml = `<html><head><title>x</title></head><body><img src="/a.png"></body></html>`;
    const { result } = run(weakHtml);
    const quickIds = new Set(result.quickWins.map((q) => q.id));
    for (const d of result.deepFixes) expect(quickIds.has(d.id)).toBe(false);
    for (const w of result.quickWins) expect(w.effort).toBe("low");
    for (const d of result.deepFixes) expect(["medium", "high"]).toContain(d.effort);
  });

  it("priority roadmap ranks by impact first", () => {
    const { result } = run(SOLID_HTML);
    expect(result.nextSteps.length).toBeGreaterThan(0);
    expect(result.nextSteps[0].stepNumber).toBe(1);
  });
});

describe("signal matrix", () => {
  it("maps statuses faithfully", () => {
    const { result } = run(SOLID_HTML);
    const bySignal = Object.fromEntries(result.signalMatrix.map((s) => [s.signal, s.status]));
    expect(bySignal["HTTPS"]).toBe("PASS");
    expect(bySignal["HTTP status"]).toBe("PASS");
    expect(bySignal["Sitemap"]).toBe("WARN"); // definitively absent
    const sitemap = result.signalMatrix.find((s) => s.signal === "Sitemap");
    expect(sitemap?.pillar).toBe("SEO");
    expect(sitemap?.evidence.length).toBeGreaterThan(0);
    expect(sitemap?.recommendation).toBeTruthy();
  });
});
