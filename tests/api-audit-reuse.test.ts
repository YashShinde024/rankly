import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Regression tests for the Firestore-first audit decision flow:
 *
 *   TEST 1  existing domain + valid recent report → reused, Gemini NOT called
 *   TEST 2  existing domain + expired cooldown     → new analysis allowed
 *   TEST 3  existing domain + other user's private report → not exposed
 *   TEST 4  fresh audit: Gemini only AFTER Firestore confirms no reuse
 *   TEST 11 guest failed audit → guest slot restored
 *   TEST 12 guest failed audit → IP quota restored
 *   TEST 13 guest successful audit → quota consumed exactly once
 *   TEST 14 guest finalization failure → no free-audit bypass
 */

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({ fake: true }),
  isProductionDeployment: () => false,
  isAdminConfigured: () => true,
  FirebaseAdminUnavailableError: class extends Error {},
  verifyAuthToken: vi.fn(async () => null),
}));

vi.mock("@/lib/firebase/firestore-repo", () => ({
  DOMAIN_COOLDOWN_MS: 7 * 24 * 60 * 60 * 1000,
  rateLimitKey: (...parts: string[]) => parts.join("|"),
  getDomainCooldown: vi.fn(),
  getAuditFromFirestore: vi.fn(),
  saveAuditToFirestore: vi.fn(async () => {}),
  recordDomainAuditInFirestore: vi.fn(async () => {}),
  tryClaimDomainCooldown: vi.fn(),
  releaseDomainClaim: vi.fn(async () => {}),
  tryClaimGuestAudit: vi.fn(),
  finalizeGuestAudit: vi.fn(async () => true),
  releaseGuestClaim: vi.fn(async () => {}),
  refundRateLimit: vi.fn(async () => {}),
  consumeRateLimit: vi.fn(),
  getUserProfileSubset: vi.fn(async () => null),
}));

vi.mock("@/lib/security/rate-limiter", () => ({
  antiAbuse: {
    extractClientIp: () => "203.0.113.9",
    checkIpLimit: vi.fn(() => ({ allowed: true, remaining: 4, retryAfterSeconds: 0 })),
    acquireConcurrency: vi.fn(() => true),
    releaseConcurrency: vi.fn(),
    checkDomainCooldown: vi.fn(async () => ({ allowed: true, cooldownActive: false, cooldownRemainingSeconds: 0 })),
    recordDomainAudit: vi.fn(async () => {}),
    reset: vi.fn(),
  },
}));

vi.mock("@/lib/seo/fetcher", () => {
  class FetchError extends Error {
    internalCode = "DNS_FAILURE";
    statusCode = 422;
    userMessage = "The website couldn't be reached.";
    constructor(message: string) {
      super(message);
    }
  }
  return {
    FetchError,
    fetchWebsite: vi.fn(async () => ({
      finalUrl: "https://example.com/",
      html: "<html></html>",
      status: 200,
      isHttps: true,
      responseTimeMs: 42,
      contentType: "text/html",
      contentLength: 100,
      redirectCount: 0,
    })),
    fetchAuxiliaryFile: vi.fn(async () => ({ exists: false, status: 404 })),
  };
});

vi.mock("@/lib/seo/parser", () => ({
  parseHtml: vi.fn(() => ({
    title: "Example Site",
    metaDescription: "desc",
    h1s: ["H1"],
    h2s: [],
    h3s: [],
    h4s: [],
    images: [{ hasAlt: true }],
    internalLinks: ["a"],
    externalLinks: [],
    jsonLdBlocks: [],
    schemaTypes: [],
    ogTitle: "og",
    ogImage: null,
    twitterCard: null,
    wordCount: 100,
    headingTree: [],
    canonicalUrl: null,
    viewport: "width=device-width",
    robotsMeta: null,
  })),
}));

vi.mock("@/lib/seo/page-classifier", () => ({
  detectPageType: vi.fn(() => "general"),
}));

vi.mock("@/lib/seo/analyzer", () => ({
  analyzeSeo: vi.fn(() => []),
}));

const DEMO_OVERALL = 78;
vi.mock("@/lib/seo/scorer", () => ({
  calculateIntelligenceScores: vi.fn(() => ({
    overallScore: DEMO_OVERALL,
    scoreInterpretation: "Good",
    scoreDeductions: [],
    scoreBreakdown: {},
    executiveSummary: "",
    pillars: { seo: { score: 80 }, aeo: { score: 76 }, geo: { score: 74 } },
    categories: {},
    aeoSignals: {},
    geoSignals: {},
    visibilityRadar: {},
    summary: [],
    nextSteps: [],
  })),
}));

vi.mock("@/lib/ai/gemini", () => ({
  analyzeWithGemini: vi.fn(async () => ({
    aiInsight: { isAvailable: true, overview: "AI", strengths: [], topPriorities: [] },
    recommendations: [],
  })),
}));

import { POST } from "../src/app/api/audit/route";
import {
  getDomainCooldown,
  getAuditFromFirestore,
  saveAuditToFirestore,
  tryClaimDomainCooldown,
  releaseDomainClaim,
  tryClaimGuestAudit,
  finalizeGuestAudit,
  releaseGuestClaim,
  refundRateLimit,
  consumeRateLimit,
} from "@/lib/firebase/firestore-repo";
import { analyzeWithGemini } from "@/lib/ai/gemini";
import { fetchWebsite, FetchError } from "@/lib/seo/fetcher";
import { verifyAuthToken } from "@/lib/firebase/admin";

function auditReq(body: unknown): NextRequest {
  return new NextRequest("http://localhost:3000/api/audit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(verifyAuthToken).mockResolvedValue(null);
  vi.mocked(consumeRateLimit).mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  vi.mocked(finalizeGuestAudit).mockResolvedValue(true);
  // Defaults so a plain guest request can traverse the whole happy path.
  // Individual tests override these BEFORE calling POST.
  vi.mocked(tryClaimDomainCooldown).mockResolvedValue({ claimed: true, previous: null });
  vi.mocked(tryClaimGuestAudit).mockResolvedValue({ claimed: true });
  vi.mocked(fetchWebsite).mockResolvedValue({
    finalUrl: "https://example.com/",
    html: "<html></html>",
    status: 200,
    isHttps: true,
    responseTimeMs: 42,
    contentType: "text/html",
    contentLength: 100,
    redirectCount: 0,
  } as never);
  // Read-back echo: whatever auditId is requested resolves as the saved copy
  // (scores come from the mocked scorer, so persistence verification passes).
  vi.mocked(getAuditFromFirestore).mockImplementation(async (id: string) => ({
    report: { id, domain: "example.com", overallScore: DEMO_OVERALL } as never,
    userId: null,
    visibility: "public",
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  }));
});

describe("POST /api/audit — Firestore-first decision & guest accounting", () => {
  it("TEST 1: recent accessible report is reused — no crawl, no Gemini, no quota consumed", async () => {
    const existingId = "RKL-AAAA1111BBBB";
    const now = Date.now();
    vi.mocked(getDomainCooldown).mockResolvedValue({
      latestAuditId: existingId,
      lastAuditAtMs: now - 60 * 60 * 1000,
      nextAllowedAtMs: now + 6 * 24 * 60 * 60 * 1000,
    });
    vi.mocked(getAuditFromFirestore).mockResolvedValue({
      report: { id: existingId, domain: "example.com", overallScore: 90 } as never,
      userId: null,
      visibility: "public",
      createdAtMs: now - 60 * 60 * 1000,
      updatedAtMs: now - 60 * 60 * 1000,
    });

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.reused).toBe(true);
    expect(data.auditId).toBe(existingId);
    expect(data.report).toBeDefined();
    expect(typeof data.analyzedAt).toBe("string");
    expect(typeof data.nextAllowedAt).toBe("string");

    // Nothing downstream may run or be consumed for a reuse.
    expect(fetchWebsite).not.toHaveBeenCalled();
    expect(analyzeWithGemini).not.toHaveBeenCalled();
    expect(saveAuditToFirestore).not.toHaveBeenCalled();
    expect(consumeRateLimit).not.toHaveBeenCalled();
    expect(tryClaimDomainCooldown).not.toHaveBeenCalled();
    expect(refundRateLimit).not.toHaveBeenCalled();
  });

  it("TEST 2: expired cooldown allows a fresh analysis", async () => {
    const now = Date.now();
    vi.mocked(getDomainCooldown).mockResolvedValue({
      latestAuditId: "RKL-OLDOLDOLDOLD",
      lastAuditAtMs: now - 8 * 24 * 60 * 60 * 1000,
      nextAllowedAtMs: now - 24 * 60 * 60 * 1000,
    });
    vi.mocked(tryClaimDomainCooldown).mockResolvedValue({ claimed: true, previous: null });
    vi.mocked(getAuditFromFirestore).mockImplementation(async (id: string) => ({
      report: { id, domain: "example.com", overallScore: DEMO_OVERALL } as never,
      userId: null,
      visibility: "public",
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    }));

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.reused).toBeFalsy();
    expect(saveAuditToFirestore).toHaveBeenCalledTimes(1);
    expect(analyzeWithGemini).toHaveBeenCalledTimes(1);
  });

  it("TEST 3: another user's private report is never exposed — a fresh audit runs instead", async () => {
    const victimId = "RKL-VICTIM12345";
    const now = Date.now();
    vi.mocked(getDomainCooldown).mockResolvedValue({
      latestAuditId: victimId,
      lastAuditAtMs: now - 60 * 60 * 1000,
      nextAllowedAtMs: now + 6 * 24 * 60 * 60 * 1000,
    });
    vi.mocked(getAuditFromFirestore).mockImplementation(async (id: string) => {
      if (id === victimId) {
        return {
          report: { id: victimId, domain: "example.com", title: "VICTIM-PRIVATE-TITLE" } as never,
          userId: "victim-uid",
          visibility: "private",
          createdAtMs: now,
          updatedAtMs: now,
        };
      }
      return {
        report: { id, domain: "example.com", overallScore: DEMO_OVERALL } as never,
        userId: null,
        visibility: "public",
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
    });
    vi.mocked(tryClaimDomainCooldown).mockResolvedValue({ claimed: true, previous: null });

    const res = await POST(auditReq({ url: "https://example.com" }));
    const raw = JSON.stringify(await res.json());

    expect(res.status).toBe(200);
    expect(raw).not.toContain(victimId);
    expect(raw).not.toContain("VICTIM-PRIVATE-TITLE");
    expect(raw).not.toContain("victim-uid");
    // Claim proceeds viewer-aware so the requester gets their own fresh audit.
    expect(tryClaimDomainCooldown).toHaveBeenCalledWith(
      "example.com",
      expect.objectContaining({ viewerUid: null })
    );
  });

  it("TEST 4: Gemini runs only AFTER Firestore confirmed there is nothing to reuse", async () => {
    vi.mocked(getDomainCooldown).mockResolvedValue(null);
    vi.mocked(tryClaimDomainCooldown).mockResolvedValue({ claimed: true, previous: null });
    vi.mocked(getAuditFromFirestore).mockImplementation(async (id: string) => ({
      report: { id, domain: "example.com", overallScore: DEMO_OVERALL } as never,
      userId: null,
      visibility: "public",
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    }));

    await POST(auditReq({ url: "https://example.com" }));

    const cooldownOrder = vi.mocked(getDomainCooldown).mock.invocationCallOrder[0];
    const geminiOrder = vi.mocked(analyzeWithGemini).mock.invocationCallOrder[0];
    expect(cooldownOrder).toBeLessThan(geminiOrder);
  });

  it("TEST 11 + 12: a failed guest audit restores BOTH the guest slot and the IP daily quota", async () => {
    vi.mocked(tryClaimDomainCooldown).mockResolvedValue({ claimed: true, previous: null });
    vi.mocked(tryClaimGuestAudit).mockResolvedValue({ claimed: true });
    vi.mocked(fetchWebsite).mockRejectedValue(
      Object.assign(new FetchError("dns"), { internalCode: "DNS_FAILURE", statusCode: 422, userMessage: "unreachable" })
    );

    const res = await POST(auditReq({ url: "https://example.com" }));
    expect(res.status).toBe(422);

    expect(releaseGuestClaim).toHaveBeenCalledTimes(1);
    const releasedGuestId = vi.mocked(releaseGuestClaim).mock.calls[0][0] as string;
    expect(releasedGuestId).toMatch(/^[0-9a-f]{32}$/);

    expect(refundRateLimit).toHaveBeenCalledTimes(1);
    expect(refundRateLimit).toHaveBeenCalledWith("guest-audit-ip|203.0.113.9");

    expect(releaseDomainClaim).toHaveBeenCalledWith("example.com", null);
  });

  it("TEST 13: a successful guest audit consumes its quota exactly once", async () => {
    vi.mocked(tryClaimDomainCooldown).mockResolvedValue({ claimed: true, previous: null });
    vi.mocked(tryClaimGuestAudit).mockResolvedValue({ claimed: true });

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(consumeRateLimit).toHaveBeenCalledTimes(2); // hourly IP window + daily guest-IP window
    const dailyCalls = vi
      .mocked(consumeRateLimit)
      .mock.calls.filter((c) => c[0] === "guest-audit-ip|203.0.113.9");
    expect(dailyCalls).toHaveLength(1); // exactly once
    expect(dailyCalls[0][1]).toBe(3);
    expect(dailyCalls[0][2]).toBe(24 * 60 * 60 * 1000);
    expect(finalizeGuestAudit).toHaveBeenCalledTimes(1);
    expect(refundRateLimit).not.toHaveBeenCalled();
    expect(releaseGuestClaim).not.toHaveBeenCalled();
  });

  it("TEST 14: unverifiable guest finalization fails safely WITHOUT minting a free bypass", async () => {
    vi.mocked(tryClaimDomainCooldown).mockResolvedValue({ claimed: true, previous: null });
    vi.mocked(tryClaimGuestAudit).mockResolvedValue({ claimed: true });
    vi.mocked(finalizeGuestAudit).mockResolvedValue(false);

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(503);
    expect(data.error).toBe("GUEST_FINALIZATION_FAILED");
    expect(data.reportPersisted).toBe(true);
    expect(typeof data.auditId).toBe("string");

    // The report itself WAS persisted…
    expect(saveAuditToFirestore).toHaveBeenCalledTimes(1);
    // …but the free-audit state is NEVER released or refunded (no bypass),
    // and the outcome is not reported as an ordinary success.
    expect(releaseGuestClaim).not.toHaveBeenCalled();
    expect(refundRateLimit).not.toHaveBeenCalled();
    expect(data.success).toBe(false);
  });
});
