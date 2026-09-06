import { describe, it, expect } from "vitest";
import { parseHtml } from "../src/lib/seo/parser";
import { analyzeSeo } from "../src/lib/seo/analyzer";
import { calculateIntelligenceScores } from "../src/lib/seo/scorer";
import type { RawFetchResult, AuxiliaryFetchResult } from "@/types/audit";

/**
 * Rankly self-audit regressions: the engine must legitimately return
 * 100/100/100/100 for production-equivalent markup.
 *
 * Guardrails (these tests must keep holding):
 *  - Scoring rubrics/weights/thresholds are unchanged — only the
 *    documented pass states (whose rubric values already existed) are
 *    exercised, plus genuine markup fixes.
 *  - Mismatched, hidden, or bot-only FAQ schema never passes.
 *  - aria-label alone never satisfies the anchor-text parser.
 */

const BASE = "https://perfect.example.com";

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

function fetchResult(html: string): RawFetchResult {
  return {
    url: `${BASE}/`,
    finalUrl: `${BASE}/`,
    status: 200,
    statusText: "OK",
    headers: {},
    html,
    responseTimeMs: 120,
    redirectCount: 0,
    isHttps: true,
    contentType: "text/html; charset=utf-8",
    contentLength: html.length,
  };
}

function runFull(html: string, pageType: "Homepage" | "Unknown" = "Homepage") {
  const doc = parseHtml(html, `${BASE}/`);
  const checks = analyzeSeo(fetchResult(html), doc, ROBOTS_OK, SITEMAP_OK, pageType);
  const result = calculateIntelligenceScores(checks, doc, pageType, {
    htmlFetched: true,
    robotsVerified: true,
    sitemapVerified: true,
  });
  return { doc, checks, result };
}

const SOCIAL_ANCHOR_HREFS = [
  "https://www.youtube.com/@buildnyxen",
  "https://www.instagram.com/buildnyxen",
  "https://x.com/buildnyxen",
];

/** Exact pre-fix footer social markup: icon-only + aria-label, no text. */
function socialAnchorOld(href: string, label: string): string {
  return `<a href="${href}" target="_blank" rel="noopener noreferrer" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M0 0h24v24H0z"/></svg></a>`;
}

/** Post-fix markup: identical visuals plus a real sr-only text name. */
function socialAnchorNew(href: string, label: string): string {
  return `<a href="${href}" target="_blank" rel="noopener noreferrer" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M0 0h24v24H0z"/></svg><span class="sr-only">${label}</span></a>`;
}

describe("SEO: icon-only social anchors", () => {
  it("aria-label alone does NOT satisfy the parser — the 3 old anchors are empty", () => {
    const html = `<html><body>${SOCIAL_ANCHOR_HREFS.map((h, i) => socialAnchorOld(h, `Label ${i}`)).join("")}</body></html>`;
    const doc = parseHtml(html, BASE);
    const empties = doc.externalLinks.filter((l) => !l.text);
    expect(empties.map((l) => l.href)).toEqual(SOCIAL_ANCHOR_HREFS);
    expect(empties).toHaveLength(3);
  });

  it("sr-only text names fix the 3 anchors without changing visuals", () => {
    const labels = ["Nyxen on YouTube", "Nyxen on Instagram", "Nyxen on X"];
    const html = `<html><body>${SOCIAL_ANCHOR_HREFS.map((h, i) => socialAnchorNew(h, labels[i])).join("")}</body></html>`;
    const doc = parseHtml(html, BASE);
    expect(doc.externalLinks.filter((l) => !l.text)).toHaveLength(0);
    expect(doc.externalLinks.map((l) => l.text)).toEqual(labels);
  });
});

describe("SEO: image dimensions + anchor quality pass states", () => {
  const shell = (body: string): string =>
    `<!DOCTYPE html><html lang="en"><head><title>A Perfectly Fine Page Title Here Yes</title>` +
    `<meta name="description" content="A description comfortably inside the ideal window for search snippets, long enough to pass validation checks." />` +
    `<link rel="canonical" href="${BASE}/" /><meta name="viewport" content="width=device-width, initial-scale=1" />` +
    `<meta property="og:title" content="Perfectly descriptive social title" /><meta property="og:description" content="Descriptive social preview text long enough for quality checks." />` +
    `<meta property="og:image" content="${BASE}/og.png" /><meta property="og:url" content="${BASE}/" />` +
    `<meta name="twitter:card" content="summary_large_image" /></head><body>${body}</body></html>`;

  it("images with declared dimensions pass (was: absent, 0/2)", () => {
    const { checks } = runFull(
      shell(`<h1>Sized images</h1><img src="/a.png" alt="Alpha" width="10" height="10" /><img src="/b.png" alt="Beta" width="10" height="10" />` +
        `<a href="/x">Descriptive destination one</a><a href="/y">Descriptive destination two</a><a href="/z">Descriptive destination three</a>`.repeat(1) +
        `<p>${"Body copy sentence. ".repeat(40)}</p>`),
      "Unknown"
    );
    const dims = checks.find((c) => c.id === "onpage-images-dimensions");
    expect(dims?.status).toBe("pass");
  });

  it("images mostly missing dimensions still warn exactly as before", () => {
    const { checks } = runFull(
      shell(`<h1>Unsized images</h1><img src="/a.png" alt="Alpha" /><img src="/b.png" alt="Beta" /><img src="/c.png" alt="Gamma" />` +
        `<a href="/x">Descriptive destination one</a><a href="/y">Descriptive destination two</a><a href="/z">Descriptive destination three</a>` +
        `<p>${"Body copy sentence. ".repeat(40)}</p>`),
      "Unknown"
    );
    const dims = checks.find((c) => c.id === "onpage-images-dimensions");
    expect(dims?.status).toBe("warning");
  });

  it("descriptive anchors pass anchor quality (was: absent, 0/1)", () => {
    const { checks } = runFull(
      shell(`<h1>Good anchors</h1><a href="/features">Features overview</a><a href="/pricing">Pricing plans</a><a href="/docs">Documentation index</a>` +
        `<p>${"Body copy sentence. ".repeat(40)}</p>`),
      "Unknown"
    );
    expect(checks.find((c) => c.id === "onpage-anchor-quality")?.status).toBe("pass");
  });

  it("two generic anchors still warn exactly as before", () => {
    const { checks } = runFull(
      shell(`<h1>Weak anchors</h1><a href="/a">click here</a><a href="/b">read more</a><a href="/c">Third descriptive link</a>` +
        `<p>${"Body copy sentence. ".repeat(40)}</p>`),
      "Unknown"
    );
    expect(checks.find((c) => c.id === "onpage-anchor-quality")?.status).toBe("warning");
  });
});

describe("AEO: FAQ schema consistency verification", () => {
  const faqSection = (qs: Array<[string, string]>): string =>
    `<section id="faq"><h2>Frequently asked questions.</h2>` +
    qs.map(([q, a]) => `<div><h3>${q}</h3><div><p>${a}</p></div></div>`).join("") +
    `</section>`;
  const faqSchema = (qs: Array<[string, string]>): string =>
    `<script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: qs.map(([q, a]) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
    })}</script>`;
  const shell = (head: string, body: string): string =>
    `<!DOCTYPE html><html lang="en"><head><title>A Perfectly Fine Page Title Here Yes</title>${head}</head>` +
    `<body><h1>Guide</h1><h2>Background context section</h2><p>${"Body copy sentence. ".repeat(60)}</p>${body}</body></html>`;

  const QA: Array<[string, string]> = [
    ["What is the product?", "The product is a deterministic website visibility auditor with transparent scoring rules."],
    ["How does scoring work?", "Scoring applies fixed TypeScript rules to measured signals without any machine learning inference."],
  ];

  it("visible FAQ + faithfully matching schema earns pass (9/9)", () => {
    const { checks, result } = runFull(shell(faqSchema(QA), faqSection(QA)));
    expect(checks.find((c) => c.id === "aeo-faq-schema-consistency")?.status).toBe("pass");
    expect(result.pillarBreakdown.aeo.rows.find((r) => r.key === "faq-consistency")?.earned).toBe(9);
  });

  it("mismatched answers do NOT pass — they warn", () => {
    const MüM = "Mismatched answer text that differs from the visible paragraph content entirely.";
    const { checks } = runFull(shell(faqSchema([[QA[0][0], MüM], QA[1]]), faqSection(QA)));
    expect(checks.find((c) => c.id === "aeo-faq-schema-consistency")?.status).toBe("warning");
  });

  it("invented extra schema entries do NOT pass", () => {
    const extra: Array<[string, string]> = [...QA, ["Is there a hidden bonus?", "This question is not visible anywhere on the page."]];
    const { checks } = runFull(shell(faqSchema(extra), faqSection(QA)));
    expect(checks.find((c) => c.id === "aeo-faq-schema-consistency")?.status).toBe("warning");
  });

  it("schema with NO visible FAQ never passes (hidden-for-bots gains nothing)", () => {
    const { checks } = runFull(shell(faqSchema(QA), `<p>${"Body copy sentence. ".repeat(60)}</p>`));
    expect(checks.find((c) => c.id === "aeo-faq-schema-consistency")).toBeUndefined();
  });

  it("visible FAQ with no schema still warns exactly as before", () => {
    const { checks } = runFull(shell("", faqSection(QA)));
    expect(checks.find((c) => c.id === "aeo-faq-schema-consistency")?.status).toBe("warning");
  });

  it("neither visible FAQ nor schema leaves the check absent", () => {
    const { checks } = runFull(shell("", `<p>${"Body copy sentence. ".repeat(60)}</p>`));
    expect(checks.find((c) => c.id === "aeo-faq-schema-consistency")).toBeUndefined();
  });
});

describe("GEO: entity graph + corroboration", () => {
  it("top-level JSON-LD arrays are parsed for types and sameAs (compat)", () => {
    const html = `<!DOCTYPE html><html><head><script type="application/ld+json">${JSON.stringify([
      { "@context": "https://schema.org", "@type": "WebApplication", name: "Rankly" },
      { "@context": "https://schema.org", "@type": "Organization", name: "Rankly", sameAs: ["https://x.com/a", "https://b.example"] },
      { "@context": "https://schema.org", "@type": "WebSite", name: "Rankly" },
    ])}</script></head><body><h1>Hi</h1></body></html>`;
    const doc = parseHtml(html, BASE);
    expect(doc.schemaTypes.map((t: string) => t.toLowerCase())).toEqual(
      expect.arrayContaining(["webapplication", "organization", "website"])
    );
    expect(doc.hasOrganizationSchema).toBe(true);
    expect(doc.hasWebSiteSchema).toBe(true);
    expect(doc.sameAsCount).toBe(2);
  });

  it("@graph Organization/WebSite with sameAs passes entity checks", () => {
    const graph = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": `${BASE}/#organization`,
          name: "Acme",
          url: BASE,
          sameAs: ["https://x.com/acme", "https://www.instagram.com/acme"],
        },
        { "@type": "WebSite", "@id": `${BASE}/#website`, name: "Acme", url: BASE, publisher: { "@id": `${BASE}/#organization` } },
      ],
    };
    const html = `<!DOCTYPE html><html lang="en"><head><title>Acme Page Title That Is Long Enough</title>` +
      `<script type="application/ld+json">${JSON.stringify(graph)}</script></head>` +
      `<body><h1>Acme</h1><h2>First section</h2><h2>Second section</h2><a href="https://external.example">Partner site</a></body></html>`;
    const { checks } = runFull(html, "Unknown");
    expect(checks.find((c) => c.id === "geo-structured-data")?.status).toBe("pass");
    expect(checks.find((c) => c.id === "geo-entity-corroboration")?.status).toBe("pass");
  });
});

describe("full pipeline: production-equivalent perfect page scores 100/100/100/100", () => {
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

  it("earns SEO 100, AEO 100, GEO 100, overall 100 with zero warnings/errors", () => {
    const { checks, result, doc } = runFull(PERFECT_HTML);
    expect(result.pillars.seo.score).toBe(100);
    expect(result.pillars.aeo.score).toBe(100);
    expect(result.pillars.geo.score).toBe(100);
    expect(result.overallScore).toBe(100);
    expect(result.scoreCeilings).toHaveLength(0);
    expect(result.auditConfidence.percent).toBe(100);
    const nonPass = checks.filter((c) => c.status !== "pass" || c.notVerified);
    expect(nonPass.map((c) => `${c.id}:${c.status}`)).toEqual([]);
    expect(doc.sameAsCount).toBe(3);
    expect(doc.hasOrganizationSchema).toBe(true);
    expect(doc.hasWebSiteSchema).toBe(true);
  });
});

describe("AEO: verification-scope answer coverage (production regression)", () => {
  /**
   * Faithful replica of the production "What Rankly Verifies Automatically"
   * card AFTER the fix: the question heading is immediately followed by a
   * visible 40-word direct-answer paragraph inside the same header block,
   * then the detailed list. The parser walks h3 next-siblings, so the answer
   * must be a direct sibling — content nested elsewhere on the card does not
   * count (see the pre-fix test below).
   */
  const VERIFIES_ANSWER =
    "Rankly automatically verifies technical SEO signals, answer-engine structure, and " +
    "generative-visibility readiness for any public URL. Rankly checks transport security, " +
    "metadata, canonical declarations, robots directives, sitemaps, heading hierarchy, links, " +
    "images, question coverage, FAQ synchronization, entity graphs, sameAs corroboration, and " +
    "attribution markers.";

  const cardFixed = (answer: string): string =>
    `<div class="border bg-white"><div class="flex items-center gap-2 flex-wrap">` +
    `<h3>What Rankly Verifies Automatically</h3><p>${answer}</p></div>` +
    `<ul><li><strong>Technical SEO signals:</strong> HTTP response codes, SSL transport, meta titles, canonicals, robots directives, sitemaps, headings, links, images.</li></ul></div>`;

  /** Exact pre-fix shape: h3 is the last child of its header block, so the
   *  list that follows the block is invisible to the question→answer walk. */
  const cardBroken =
    `<div class="border bg-white"><div class="flex items-center gap-2">` +
    `<h3>What Rankly Verifies Automatically</h3></div>` +
    `<ul><li><strong>Technical SEO signals:</strong> HTTP response codes, SSL transport, meta titles, canonicals, robots directives, sitemaps, headings, links, images.</li></ul></div>`;

  it("the production answer paragraph is 40–60 words, direct, and self-contained", () => {
    const words = VERIFIES_ANSWER.split(/\s+/).filter(Boolean);
    expect(words.length).toBeGreaterThanOrEqual(40);
    expect(words.length).toBeLessThanOrEqual(60);
    expect(VERIFIES_ANSWER).toMatch(/Rankly/);
    // No vague stand-ins that force readers to hunt for the subject.
    expect(VERIFIES_ANSWER).not.toMatch(/\b(it|this|the platform)\b/i);
  });

  it("fixed card shape: the question resolves into a direct answer", () => {
    const doc = parseHtml(`<html><body>${cardFixed(VERIFIES_ANSWER)}</body></html>`, BASE);
    expect(doc.questionHeadingsCount).toBe(1);
    expect(doc.answerBlocksCount).toBe(1);
    expect(doc.uncoveredQuestions ?? []).toEqual([]);
  });

  it("pre-fix card shape stays uncovered — a revert is caught, not silently passed", () => {
    const doc = parseHtml(`<html><body>${cardBroken}</body></html>`, BASE);
    expect(doc.questionHeadingsCount).toBe(1);
    expect(doc.answerBlocksCount).toBe(0);
    expect(doc.uncoveredQuestions ?? []).toEqual(["What Rankly Verifies Automatically"]);
  });

  it("10/10 directly answered questions earn full answer-completeness (12/12)", () => {
    const pairs = Array.from(
      { length: 10 },
      (_, i) =>
        `<div><h3>How does feature ${i} work?</h3><p>Feature ${i} works by applying deterministic TypeScript rules to measured public signals without any inference step at all.</p></div>`
    ).join("");
    const { checks, result, doc } = runFull(
      `<!DOCTYPE html><html lang="en"><head><title>Ten Questions Page Title Here</title></head>` +
        `<body><h1>Guide</h1><h2>Overview section</h2><p>${"Body copy sentence. ".repeat(60)}</p>${pairs}</body></html>`
    );
    expect(doc.questionHeadingsCount).toBe(10);
    expect(doc.answerBlocksCount).toBe(10);
    expect(doc.uncoveredQuestions ?? []).toEqual([]);
    expect(checks.find((c) => c.id === "aeo-answer-coverage")?.status).toBe("pass");
    expect(result.pillarBreakdown.aeo.rows.find((r) => r.key === "answer-completeness")?.earned).toBe(12);
  });

  it("9/10 coverage still warns exactly as before (no rule change)", () => {
    const pairs = Array.from(
      { length: 9 },
      (_, i) =>
        `<div><h3>How does feature ${i} work?</h3><p>Feature ${i} works by applying deterministic TypeScript rules to measured public signals without any inference step at all.</p></div>`
    ).join("");
    const { checks, result } = runFull(
      `<!DOCTYPE html><html lang="en"><head><title>Nine Questions Page Title Here</title></head>` +
        `<body><h1>Guide</h1><h2>Overview section</h2><p>${"Body copy sentence. ".repeat(60)}</p>${pairs}` +
        `<div><div><h3>What remains uncovered here?</h3></div></div></body></html>`
    );
    expect(checks.find((c) => c.id === "aeo-answer-coverage")?.status).toBe("warning");
    expect(result.pillarBreakdown.aeo.rows.find((r) => r.key === "answer-completeness")?.earned).toBe(6);
  });
});

describe("Score-rule pins: versions and response-time tiers are unchanged", () => {
  it("SCORE_VERSION is 3 and certification verification is version 3", async () => {
    const { SCORE_VERSION } = await import("../src/lib/seo/scorer");
    const { CERTIFICATION_VERIFICATION_VERSION } = await import("@/lib/certification/eligibility");
    expect(SCORE_VERSION).toBe("3");
    expect(CERTIFICATION_VERIFICATION_VERSION).toBe("3");
  });

  it("response-time tiers are exactly as documented (803→weak/1pt, 550→strong/3pts, 399→pass/4pts)", () => {
    const probe = (ms: number) => {
      const html = `<!DOCTYPE html><html lang="en"><head><title>Tier Probe Page Title Here Yes</title></head><body><h1>Hi</h1></body></html>`;
      const doc = parseHtml(html, BASE);
      const fr = fetchResult(html);
      (fr as { responseTimeMs: number }).responseTimeMs = ms;
      const checks = analyzeSeo(fr, doc, ROBOTS_OK, SITEMAP_OK, "Unknown");
      return { checks, result: calculateIntelligenceScores(checks, doc, "Unknown") };
    };
    expect(probe(803).checks.find((c) => c.id === "tech-response-time")).toMatchObject({
      status: "warning",
      severity: "medium",
    });
    expect(probe(550).checks.find((c) => c.id === "tech-response-time")).toMatchObject({
      status: "warning",
      severity: "low",
    });
    expect(probe(399).checks.find((c) => c.id === "tech-response-time")?.status).toBe("pass");
  });
});
