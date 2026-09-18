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
  getAdminDb: vi.fn(() => ({ fake: true })),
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
  // Read-only preview: default allows everything (individual tests may override).
  peekRateLimit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })),
  // REAL reservation semantics on top of the consumeRateLimit/refund mocks:
  // reserves each window; rolls earlier ones back when a later one rejects.
  reserveRateLimits: vi.fn(async (windows: Array<{ key: string; max: number; windowMs: number; limitType?: string }>) => {
    const reserved: Array<{ key: string; max: number; windowMs: number; limitType?: string }> = [];
    for (const w of windows) {
      const result = await consumeRateLimit(w.key, w.max, w.windowMs);
      if (result === null) {
        for (const r of reserved) await refundRateLimit(r.key);
        return { ok: false as const, kind: "infra" as const };
      }
      if (!result.allowed) {
        for (const r of reserved) await refundRateLimit(r.key);
        return {
          ok: false as const,
          kind: "limited" as const,
          retryAfterSeconds: result.retryAfterSeconds,
          limitType: w.limitType,
        };
      }
      reserved.push(w);
    }
    return { ok: true as const, reserved };
  }),
  getUserProfileSubset: vi.fn(async () => null),
  getAccountStatus: vi.fn(async () => "active"),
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
  generateDeterministicAiFallback: vi.fn(() => ({
    aiInsight: { isAvailable: false, overview: "", strengths: [], topPriorities: [] },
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
  peekRateLimit,
} from "@/lib/firebase/firestore-repo";
import { analyzeWithGemini } from "@/lib/ai/gemini";
import { fetchWebsite, FetchError } from "@/lib/seo/fetcher";
import { getAdminDb, verifyAuthToken } from "@/lib/firebase/admin";

function auditReq(body: unknown): NextRequest {
  return new NextRequest("http://localhost:3000/api/audit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const GUEST_DAILY_KEY = "guest-audit-ip|203.0.113.9";
const IP_HOURLY_KEY = "audit-ip|203.0.113.9";
const IP_PACING_KEY = "audit-pacing-ip|203.0.113.9";

beforeEach(() => {
  vi.clearAllMocks();
  process.env.GEMINI_API_KEY = "test-gemini-key";
  delete process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  vi.mocked(getAdminDb).mockReturnValue({ fake: true } as never);
  vi.mocked(verifyAuthToken).mockResolvedValue(null);
  vi.mocked(getDomainCooldown).mockResolvedValue(null);
  vi.mocked(consumeRateLimit).mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  vi.mocked(peekRateLimit).mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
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
      expiresAtMs: null,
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
      expiresAtMs: null,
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
      expiresAtMs: null,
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
          expiresAtMs: null,
        };
      }
      return {
        report: { id, domain: "example.com", overallScore: DEMO_OVERALL } as never,
        userId: null,
        visibility: "public",
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
        expiresAtMs: null,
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
      expiresAtMs: null,
    }));

    await POST(auditReq({ url: "https://example.com" }));

    const cooldownOrder = vi.mocked(getDomainCooldown).mock.invocationCallOrder[0];
    const geminiOrder = vi.mocked(analyzeWithGemini).mock.invocationCallOrder[0];
    expect(cooldownOrder).toBeLessThan(geminiOrder);
  });

  it("allows a fresh audit for an exact allowlisted hostname with a recent report", async () => {
    const now = Date.now();
    process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS = "rankly.nyxen.in";
    vi.mocked(getDomainCooldown).mockResolvedValue({
      latestAuditId: "RKL-RECENTBYPASS",
      lastAuditAtMs: now - 60 * 60 * 1000,
      nextAllowedAtMs: now + 6 * 24 * 60 * 60 * 1000,
    });

    const res = await POST(auditReq({ url: "https://rankly.nyxen.in" }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.reused).toBeFalsy();
    expect(fetchWebsite).toHaveBeenCalledTimes(1);
    expect(tryClaimDomainCooldown).toHaveBeenCalledWith(
      "rankly.nyxen.in",
      expect.objectContaining({ bypassCooldown: true })
    );
  });

  it("still returns 429 for an allowlisted domain when the UID quota is exhausted", async () => {
    process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS = "rankly.nyxen.in";
    vi.mocked(verifyAuthToken).mockResolvedValue({ uid: "limited-user", emailVerified: true } as never);
    vi.mocked(peekRateLimit).mockImplementation(async (key: string) =>
      key === "audit-uid|limited-user"
        ? { allowed: false, retryAfterSeconds: 60 }
        : { allowed: true, retryAfterSeconds: 0 }
    );

    const res = await POST(auditReq({ url: "https://rankly.nyxen.in" }));

    expect(res.status).toBe(429);
    expect(fetchWebsite).not.toHaveBeenCalled();
  });

  it("still returns 429 for an allowlisted domain when the IP quota is exhausted", async () => {
    process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS = "rankly.nyxen.in";
    vi.mocked(peekRateLimit).mockImplementation(async (key: string) =>
      key === IP_HOURLY_KEY
        ? { allowed: false, retryAfterSeconds: 60 }
        : { allowed: true, retryAfterSeconds: 0 }
    );

    const res = await POST(auditReq({ url: "https://rankly.nyxen.in" }));

    expect(res.status).toBe(429);
    expect(fetchWebsite).not.toHaveBeenCalled();
  });

  it("still rejects an allowlisted domain after the guest quota is exhausted", async () => {
    process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS = "rankly.nyxen.in";
    vi.mocked(tryClaimGuestAudit).mockResolvedValue({ claimed: false, used: true });

    const res = await POST(auditReq({ url: "https://rankly.nyxen.in" }));
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.error).toBe("GUEST_LIMIT_REACHED");
    expect(fetchWebsite).not.toHaveBeenCalled();
  });

  it("fails closed for an allowlisted domain when Firestore is unavailable", async () => {
    process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS = "rankly.nyxen.in";
    process.env.BLOB_READ_WRITE_TOKEN = "test-blob-token";
    vi.mocked(getAdminDb).mockReturnValue(null);

    const res = await POST(auditReq({ url: "https://rankly.nyxen.in" }));
    const data = await res.json();

    expect(res.status).toBe(503);
    expect(data.error).toBe("FIRESTORE_ERROR");
    expect(getDomainCooldown).not.toHaveBeenCalled();
    expect(fetchWebsite).not.toHaveBeenCalled();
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

    // EVERY window reserved for this audit is refunded on failure — the guest
    // daily allowance AND the hourly IP window (no partial quota consumption).
    const refundedKeys = vi.mocked(refundRateLimit).mock.calls.map((c) => c[0] as string);
    expect(refundedKeys).toContain(GUEST_DAILY_KEY);
    expect(refundedKeys).toContain(IP_HOURLY_KEY);

    expect(releaseDomainClaim).toHaveBeenCalledWith("example.com", null, expect.any(String));
  });

  it("TEST 13: a successful guest audit consumes its quota exactly once", async () => {
    vi.mocked(tryClaimDomainCooldown).mockResolvedValue({ claimed: true, previous: null });
    vi.mocked(tryClaimGuestAudit).mockResolvedValue({ claimed: true });

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    // Reservation consumes each window exactly once, AFTER both atomic claims:
    // the hourly IP window + the 24h anti-cookie-clearing guest window + 2min pacing.
    // Plus the two configured Gemini safety windows (hourly + daily).
    expect(consumeRateLimit).toHaveBeenCalledTimes(5);
    const hourly = vi
      .mocked(consumeRateLimit)
      .mock.calls.find((c) => c[0] === IP_HOURLY_KEY);
    const dailyCalls = vi
      .mocked(consumeRateLimit)
      .mock.calls.filter((c) => c[0] === GUEST_DAILY_KEY);
    const pacingCalls = vi
      .mocked(consumeRateLimit)
      .mock.calls.filter((c) => c[0] === IP_PACING_KEY);
    expect(hourly).toBeDefined();
    expect(hourly![1]).toBe(2); // guests: 2 audits / IP / hour
    expect(dailyCalls).toHaveLength(1); // exactly once
    expect(dailyCalls[0][1]).toBe(2); // guests: 2 audits / 24 hours
    expect(dailyCalls[0][2]).toBe(24 * 60 * 60 * 1000);
    expect(pacingCalls).toHaveLength(1); // 2-min pacing
    expect(pacingCalls[0][1]).toBe(1);
    expect(pacingCalls[0][2]).toBe(2 * 60 * 1000);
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
describe("POST /api/audit — structured 429 contract & pacing regression (reported bug)", () => {
  const UID_HOURLY_KEY = "audit-uid|auth-user";
  const UID_PACING_KEY = "audit-pacing-uid|auth-user";

  /**
   * Auth fixture: verifiable UID + active account. Guest claims are cleared so
   * per-window consumption counts belong to the authenticated windows only.
   */
  function authUser() {
    vi.mocked(verifyAuthToken).mockResolvedValue({ uid: "auth-user", emailVerified: true } as never);
    vi.mocked(tryClaimGuestAudit).mockClear();
    vi.mocked(finalizeGuestAudit).mockClear();
  }

  it("AUDIT-1: one successful authenticated audit consumes exactly one slot per window", async () => {
    authUser();
    vi.mocked(tryClaimDomainCooldown).mockResolvedValue({ claimed: true, previous: null });

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);

    // Exactly ONE reservation per window — never two.
    const uidCalls = vi.mocked(consumeRateLimit).mock.calls.filter((c) => c[0] === UID_HOURLY_KEY);
    const ipCalls = vi.mocked(consumeRateLimit).mock.calls.filter((c) => c[0] === IP_HOURLY_KEY);
    const pacingCalls = vi.mocked(consumeRateLimit).mock.calls.filter((c) => c[0] === UID_PACING_KEY);
    expect(uidCalls).toHaveLength(1);
    expect(uidCalls[0][1]).toBe(5); // 5 audits / hour
    expect(ipCalls).toHaveLength(1);
    expect(ipCalls[0][1]).toBe(10); // 10 audits / hour (IP)
    expect(pacingCalls).toHaveLength(1);
    expect(pacingCalls[0][1]).toBe(1); // 1 audit / 2 minutes
    expect(pacingCalls[0][2]).toBe(2 * 60 * 1000);
    expect(refundRateLimit).not.toHaveBeenCalled();
  });

  it("AUDIT-2: an immediate second audit is rejected by the 2-minute pacing window — NOT mislabelled as 5/hour", async () => {
    authUser();
    // Pacing preview reflects the audit that just completed: window full.
    vi.mocked(peekRateLimit).mockImplementation(async (key: string) =>
      key === UID_PACING_KEY
        ? { allowed: false, retryAfterSeconds: 110 }
        : { allowed: true, retryAfterSeconds: 0 }
    );

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(429);
    expect(data.error).toBe("RATE_LIMITED");
    expect(data.limitType).toBe("audit-pacing");
    expect(data.retryAfter).toBe(110);
    expect(data.message).toContain("2 minutes");
    // The 5/hour story must never be attached to a pacing rejection.
    expect(data.message).not.toContain("5 audits per hour");

    // Rejected BEFORE any claim → zero quota touched anywhere.
    expect(consumeRateLimit).not.toHaveBeenCalled();
    expect(refundRateLimit).not.toHaveBeenCalled();
    expect(tryClaimDomainCooldown).not.toHaveBeenCalled();
    expect(fetchWebsite).not.toHaveBeenCalled();
  });

  it("AUDIT-3: after the pacing interval elapses, the next audit proceeds (hourly permitting)", async () => {
    authUser();
    vi.mocked(peekRateLimit).mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
    vi.mocked(tryClaimDomainCooldown).mockResolvedValue({ claimed: true, previous: null });

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(vi.mocked(consumeRateLimit).mock.calls.filter((c) => c[0] === UID_PACING_KEY)).toHaveLength(1);
    expect(vi.mocked(consumeRateLimit).mock.calls.filter((c) => c[0] === UID_HOURLY_KEY)).toHaveLength(1);
  });
it("AUDIT-4: an exhausted hourly UID window returns uid-hourly with the real Retry-After", async () => {
    authUser();
    vi.mocked(peekRateLimit).mockImplementation(async (key: string) =>
      key === UID_HOURLY_KEY
        ? { allowed: false, retryAfterSeconds: 3540 }
        : { allowed: true, retryAfterSeconds: 0 }
    );

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(429);
    expect(data.limitType).toBe("uid-hourly");
    expect(data.retryAfter).toBe(3540);
    expect(res.headers.get("Retry-After")).toBe("3540");
    expect(consumeRateLimit).not.toHaveBeenCalled();
  });

  it("AUDIT-5: an exhausted IP window returns ip-hourly independently of the UID quota", async () => {
    authUser();
    vi.mocked(peekRateLimit).mockImplementation(async (key: string) =>
      key === IP_HOURLY_KEY
        ? { allowed: false, retryAfterSeconds: 1740 }
        : { allowed: true, retryAfterSeconds: 0 }
    );

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(429);
    expect(data.limitType).toBe("ip-hourly");
    expect(data.retryAfter).toBe(1740);
  });

  it("AUDIT-6: reservation-time pacing rejection refunds every earlier window and still identifies audit-pacing", async () => {
    authUser();
    // Preview passes (races resolve at reservation time), but the atomic
    // reservation rejects on the pacing window.
    vi.mocked(peekRateLimit).mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
    vi.mocked(consumeRateLimit).mockImplementation(async (key: string) =>
      key === UID_PACING_KEY
        ? { allowed: false, retryAfterSeconds: 95 }
        : { allowed: true, retryAfterSeconds: 0 }
    );
    vi.mocked(tryClaimDomainCooldown).mockResolvedValue({ claimed: true, previous: null });

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(429);
    expect(data.limitType).toBe("audit-pacing");
    expect(data.retryAfter).toBe(95);

    // The earlier windows (UID hourly + IP hourly) were refunded by the
    // atomic reservation — no phantom quota survives a failed reservation.
    const refunded = vi.mocked(refundRateLimit).mock.calls.map((c) => c[0] as string);
    expect(refunded).toContain(UID_HOURLY_KEY);
    expect(refunded).toContain(IP_HOURLY_KEY);
  });

  it("AUDIT-7: a coexisting IP-hourly exhaustion is reported as ip-hourly, never uid-hourly", async () => {
    authUser();
    // UID quota fine; IP window exhausted.
    vi.mocked(peekRateLimit).mockImplementation(async (key: string) =>
      key === UID_HOURLY_KEY
        ? { allowed: true, retryAfterSeconds: 0 }
        : key === IP_HOURLY_KEY
        ? { allowed: false, retryAfterSeconds: 2100 }
        : { allowed: true, retryAfterSeconds: 0 }
    );

    const res = await POST(auditReq({ url: "https://example.com" }));
    const data = await res.json();

    expect(res.status).toBe(429);
    expect(data.limitType).toBe("ip-hourly");
    expect(data.retryAfter).toBe(2100);
  });
});
