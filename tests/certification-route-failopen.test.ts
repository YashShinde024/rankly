import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Certification is fail-open: even if reconciliation throws, a completed
 * audit must still succeed with its report intact.
 */

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: vi.fn(() => ({ fake: true })),
  isProductionDeployment: () => false,
  isAdminConfigured: () => true,
  FirebaseAdminUnavailableError: class extends Error {},
  verifyAuthToken: vi.fn(async () => null),
}));

vi.mock("@/lib/security/rate-limiter", () => ({
  antiAbuse: {
    extractClientIp: () => "203.0.113.9",
    peekIpLimit: vi.fn(() => ({ allowed: true, remaining: 5, retryAfterSeconds: 0 })),
    consumeIpLimit: vi.fn(() => ({ allowed: true, retryAfterSeconds: 0 })),
    refundIpLimit: vi.fn(),
    checkIpLimit: vi.fn(() => ({ allowed: true, remaining: 4, retryAfterSeconds: 0 })),
    acquireConcurrency: vi.fn(() => true),
    releaseConcurrency: vi.fn(),
    checkDomainCooldown: vi.fn(async () => ({ allowed: true, cooldownActive: false, cooldownRemainingSeconds: 0 })),
    recordDomainAudit: vi.fn(async () => {}),
    reset: vi.fn(),
  },
}));

vi.mock("@/lib/seo/fetcher", () => ({
  FetchError: class extends Error {},
  fetchWebsite: vi.fn(async () => ({
    url: "https://example.com/",
    finalUrl: "https://example.com/",
    html: "<html></html>",
    status: 200,
    statusText: "OK",
    headers: {},
    isHttps: true,
    responseTimeMs: 42,
    contentType: "text/html",
    contentLength: 100,
    redirectCount: 0,
  })),
  fetchAuxiliaryFile: vi.fn(async (url: string) => ({ url, status: 200, content: "ok", exists: true })),
}));

vi.mock("@/lib/seo/parser", () => ({
  parseHtml: vi.fn(() => ({
    title: "Example Site Title That Is Long Enough Here",
    metaDescription: "A comfortably long meta description sitting inside the ideal window for search snippets.",
    h1s: ["Example"],
    h2s: ["A", "B"],
    h3s: [],
    h4s: [],
    images: [],
    internalLinks: [],
    externalLinks: [],
    jsonLdBlocks: [],
    schemaTypes: [],
    ogTitle: "og",
    ogImage: "https://example.com/og.png",
    twitterCard: "summary_large_image",
    wordCount: 500,
    headingTree: [],
    canonicalUrl: "https://example.com/",
    viewport: "width=device-width",
    robotsMeta: null,
  })),
}));

vi.mock("@/lib/seo/page-classifier", () => ({
  detectPageType: vi.fn(() => "Homepage"),
}));

vi.mock("@/lib/seo/analyzer", () => ({
  analyzeSeo: vi.fn(() => []),
}));

vi.mock("@/lib/seo/intelligence", () => ({
  buildPageIntelligence: vi.fn(() => ({})),
}));

vi.mock("@/lib/seo/scorer", () => ({
  SCORE_VERSION: "3",
  calculateIntelligenceScores: vi.fn(() => ({
    overallScore: 98,
    scoreInterpretation: "Exceptional — elite tier",
    scoreVersion: "3",
    scoreDeductions: [],
    scoreBreakdown: {},
    executiveSummary: { headline: "h", subheadline: "s", keyIssues: [] },
    pillars: { seo: { score: 99 }, aeo: { score: 99 }, geo: { score: 99 } },
    categories: {},
    aeoSignals: {},
    geoSignals: {},
    visibilityRadar: {},
    summary: { criticalCount: 0, warningCount: 0, passedCount: 1, totalChecks: 1 },
    nextSteps: [],
    rawPillarScores: { seo: 99, aeo: 99, geo: 99 },
    scoreCeilings: [],
    pillarBreakdown: {},
    auditConfidence: {
      percent: 100, htmlFetched: true, robotsChecked: true, sitemapChecked: true,
      structuredDataParsed: true, notes: [],
    },
    whyNotHigher: [],
    signalMatrix: [],
    couldntVerify: [],
    quickWins: [],
    deepFixes: [],
    milestones: [],
  })),
}));

vi.mock("@/lib/ai/gemini", () => ({
  analyzeWithGemini: vi.fn(async () => ({
    aiInsight: { isAvailable: true, overview: "AI", strengths: [], topPriorities: [] },
    recommendations: [],
  })),
  generateDeterministicAiFallback: vi.fn(() => ({
    aiInsight: { isAvailable: false, overview: "", strengths: [], topPriorities: [] },
    recommendations: [],
  })),
}));

vi.mock("@/lib/firebase/firestore-repo", () => ({
  DOMAIN_COOLDOWN_MS: 7 * 24 * 60 * 60 * 1000,
  rateLimitKey: (...parts: Array<string | number>) => parts.join("|"),
  getDomainCooldown: vi.fn(async () => null),
  getAuditFromFirestore: vi.fn(async (id: string) => ({
    report: { id, domain: "example.com", overallScore: 98 } as never,
    userId: null,
    visibility: "public",
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
    expiresAtMs: null,
  })),
  saveAuditToFirestore: vi.fn(async () => {}),
  recordDomainAuditInFirestore: vi.fn(async () => {}),
  tryClaimDomainCooldown: vi.fn(async () => ({ claimed: true, previous: null })),
  releaseDomainClaim: vi.fn(async () => {}),
  tryClaimGuestAudit: vi.fn(async () => ({ claimed: true })),
  finalizeGuestAudit: vi.fn(async () => true),
  releaseGuestClaim: vi.fn(async () => {}),
  refundRateLimit: vi.fn(async () => {}),
  consumeRateLimit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })),
  peekRateLimit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })),
  reserveRateLimits: vi.fn(async () => ({ ok: true as const, reserved: [] })),
  getUserProfileSubset: vi.fn(async () => null),
  getAccountStatus: vi.fn(async () => "active"),
}));

vi.mock("@/lib/certification/records", () => ({
  reconcileCertificationForAudit: vi.fn(async () => {
    throw new Error("simulated certification outage");
  }),
  enqueueCertificationReconciliationRetry: vi.fn(async () => {}),
}));

import { POST } from "../src/app/api/audit/route";
import { reconcileCertificationForAudit } from "@/lib/certification/records";

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.GEMINI_API_KEY;
  delete process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS;
});

describe("POST /api/audit — certification fail-open", () => {
  it("a reconciler outage still returns a successful audit with its report", async () => {
    const res = await POST(
      new NextRequest("http://localhost:3000/api/audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "https://example.com" }),
      })
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as { success: boolean; report: { overallScore: number } };
    expect(data.success).toBe(true);
    expect(data.report.overallScore).toBe(98);
    expect(reconcileCertificationForAudit).toHaveBeenCalledTimes(1);
  });
});
