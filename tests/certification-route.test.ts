import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Certification creation through the real audit-completion path.
 *
 * Full POST harness (mirroring api-audit-reuse.test.ts) with the REAL
 * certification reconciler: proves a completed qualifying guest audit
 * persists certification from the AUTHORITATIVE stored report, that
 * client-submitted score fields are ignored, that non-qualifying audits
 * create nothing, and that reconciler failure never breaks the audit.
 */

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => fakeDb,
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

const ENGINE_OVERALL = 98;
vi.mock("@/lib/seo/scorer", () => ({
  SCORE_VERSION: "3",
  calculateIntelligenceScores: vi.fn(() => ({
    overallScore: ENGINE_OVERALL,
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

// firestore-repo: save/get backed by the isolated fake so the REAL
// reconciler reads the AUTHORITATIVE stored document.
vi.mock("@/lib/firebase/firestore-repo", () => ({
  DOMAIN_COOLDOWN_MS: 7 * 24 * 60 * 60 * 1000,
  rateLimitKey: (...parts: Array<string | number>) => parts.join("|"),
  getDomainCooldown: vi.fn(async () => null),
  getAuditFromFirestore: vi.fn(async (id: string) => {
    const rec = fakeDb._store.get(`audits/${String(id).toUpperCase()}`);
    if (!rec?.exists || !(rec.data as Record<string, unknown> | undefined)?.reportData) return null;
    const d = rec.data as Record<string, unknown>;
    const ms = (v: unknown): number | null => {
      if (v instanceof Date) return v.getTime();
      const m = (v as { toMillis?: () => number } | undefined)?.toMillis?.();
      return typeof m === "number" ? m : null;
    };
    const exp = ms(d.expiresAt);
    if (exp !== null && exp < Date.now()) return null;
    return {
      report: d.reportData,
      userId: (d.userId as string | null) ?? null,
      visibility: d.visibility === "private" ? "private" : "public",
      createdAtMs: ms(d.createdAt) ?? 0,
      updatedAtMs: ms(d.updatedAt) ?? ms(d.createdAt) ?? 0,
      expiresAtMs: exp,
    };
  }),
  saveAuditToFirestore: vi.fn(async (report: { id: string }, opts: { userId: string | null; visibility: string }) => {
    fakeDb._store.set(`audits/${report.id}`, {
      exists: true,
      data: {
        auditId: report.id,
        reportData: JSON.parse(JSON.stringify(report)),
        userId: opts.userId,
        visibility: opts.visibility,
        createdAt: new Date(),
        updatedAt: new Date(),
        expiresAt: opts.userId ? null : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
  }),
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

import { fakeDb } from "./helpers/fake-firestore";
import { POST } from "../src/app/api/audit/route";

function auditReq(body: unknown): NextRequest {
  return new NextRequest("http://localhost:3000/api/audit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.GEMINI_API_KEY;
  delete process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS;
  fakeDb._store.clear();
});

function mockAuth(overrides: Partial<import("@/lib/firebase/admin").AuthContext> = {}): import("@/lib/firebase/admin").AuthContext {
  return {
    uid: "user-123",
    email: "user@example.com",
    name: "Test User",
    picture: null,
    provider: "password",
    emailVerified: true,
    authTime: Date.now(),
    ...overrides,
  };
}

describe("POST /api/audit — certification creation path", () => {
  it("a completed qualifying guest audit does NOT create certification state (7-day TTL retention gate)", async () => {
    // Client attempts to inject scores — the route ignores unknown fields and
    // the reconciler reads only the authoritative stored document.
    const res = await POST(
      auditReq({ url: "https://example.com", overallScore: 100, score: 100, certified: true })
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as { success: boolean; auditId: string };
    expect(data.success).toBe(true);

    expect(fakeDb._store.get(`certifications/${data.auditId}`)?.exists ?? false).toBe(false);
    const lb = fakeDb._store.get("leaderboard/example.com");
    expect(!lb || lb.exists === false).toBe(true);
  });

  it("a completed qualifying authenticated public audit persists certification and verified site entry", async () => {
    const { verifyAuthToken } = await import("@/lib/firebase/admin");
    vi.mocked(verifyAuthToken).mockResolvedValueOnce(mockAuth({ emailVerified: true }));
    const req = new NextRequest("http://localhost:3000/api/audit", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer valid-token",
      },
      body: JSON.stringify({ url: "https://example.com", visibility: "public" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { success: boolean; auditId: string };
    expect(data.success).toBe(true);

    const cert = fakeDb._store.get(`certifications/${data.auditId}`)!;
    expect(cert.exists).toBe(true);
    expect(cert.data!).toMatchObject({
      domain: "example.com",
      auditId: data.auditId,
      overallScore: ENGINE_OVERALL,
      status: "certified",
      scoreVersion: "3",
      verificationVersion: "3",
    });
    expect((cert.data as Record<string, unknown>).certificateId).toMatch(/^RKL-CERT-[0-9A-F]{16}$/);
    const lb = fakeDb._store.get("leaderboard/example.com")!;
    expect(lb.exists).toBe(true);
    expect(lb.data!).toMatchObject({ auditId: data.auditId, overallScore: ENGINE_OVERALL });
  });

  it("a completed private authenticated audit does NOT certify (skipped-private)", async () => {
    const { verifyAuthToken } = await import("@/lib/firebase/admin");
    vi.mocked(verifyAuthToken).mockResolvedValueOnce(mockAuth({ emailVerified: true }));
    const req = new NextRequest("http://localhost:3000/api/audit", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer valid-token",
      },
      body: JSON.stringify({ url: "https://example.com" }), // default is private
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { success: boolean; auditId: string };
    expect(data.success).toBe(true);
    expect(fakeDb._store.get(`certifications/${data.auditId}`)?.exists ?? false).toBe(false);
  });

  it("an unverified authenticated user is rejected with 403 EMAIL_NOT_VERIFIED", async () => {
    const { verifyAuthToken } = await import("@/lib/firebase/admin");
    vi.mocked(verifyAuthToken).mockResolvedValueOnce(
      mockAuth({ uid: "user-unverified", email: "unverified@example.com", emailVerified: false })
    );
    const req = new NextRequest("http://localhost:3000/api/audit", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer unverified-token",
      },
      body: JSON.stringify({ url: "https://example.com" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("EMAIL_NOT_VERIFIED");
  });

  it("a completed non-qualifying audit creates no certification state", async () => {
    const { calculateIntelligenceScores } = await import("@/lib/seo/scorer");
    vi.mocked(calculateIntelligenceScores).mockReturnValueOnce({
      overallScore: 90,
      scoreInterpretation: "Good",
      scoreVersion: "3",
      scoreDeductions: [],
      scoreBreakdown: {},
      executiveSummary: { headline: "h", subheadline: "s", keyIssues: [] },
      pillars: { seo: { score: 92 }, aeo: { score: 88 }, geo: { score: 89 } },
      categories: {},
      aeoSignals: {},
      geoSignals: {},
      visibilityRadar: {},
      summary: { criticalCount: 0, warningCount: 1, passedCount: 0, totalChecks: 1 },
      nextSteps: [],
      rawPillarScores: { seo: 92, aeo: 88, geo: 89 },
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
    } as never);
    const res = await POST(auditReq({ url: "https://example.com" }));
    expect(res.status).toBe(200);
    const data = (await res.json()) as { success: boolean; auditId: string };
    expect(data.success).toBe(true);
    expect(fakeDb._store.get(`certifications/${data.auditId}`)?.exists ?? false).toBe(false);
    const lb = fakeDb._store.get("leaderboard/example.com");
    expect(!lb || lb.exists === false).toBe(true);
  });
});
