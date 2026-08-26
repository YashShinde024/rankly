import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * ACCOUNT LIFECYCLE ENFORCEMENT (requireActiveUser):
 * every authenticated PRODUCT API must reject non-active accounts with a
 * stable application error, while lifecycle routes (deactivate/reactivate/
 * delete) stay reachable so state can be recovered.
 *
 *   G1  deactivated → 403 ACCOUNT_DEACTIVATED on all product APIs
 *   G2  deleting    → 403 ACCOUNT_DELETING on product APIs
 *   G3  missing profile → 404 (safe failure), except sync (allowMissing)
 *   G4  guests (no token) are unaffected
 *   G5  lifecycle routes still work for a deactivated account
 */

const NOW = Date.now();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({ fake: true }),
  isProductionDeployment: () => false,
  isAdminConfigured: () => true,
  FirebaseAdminUnavailableError: class extends Error {},
  verifyAuthToken: vi.fn(),
  deleteAuthAccount: vi.fn(),
}));

const statusById = new Map<string, string>();

vi.mock("@/lib/firebase/firestore-repo", async () => {
  const actual = await vi.importActual<typeof import("@/lib/firebase/firestore-repo")>(
    "@/lib/firebase/firestore-repo"
  ).catch(() => null);
  void actual;
  return {
    DOMAIN_COOLDOWN_MS: 7 * 24 * 60 * 60 * 1000,
    FirestoreUnavailableError: class extends Error {},
    consumeRateLimit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })),
    getAccountStatus: vi.fn(async (uid: string) => statusById.get(uid) ?? null),
    getUserAudits: vi.fn(async () => []),
    ensureUserProfile: vi.fn(async () => {}),
    verifyUserProfileWrite: vi.fn(async () => {}),
    linkGuestAudits: vi.fn(async () => 0),
    getUserProfileSubset: vi.fn(async () => null),
    setUserPhoto: vi.fn(async () => {}),
    getUserPhotoPath: vi.fn(async () => null),
    deactivateAccount: vi.fn(async () => ({ changed: true })),
    reactivateAccount: vi.fn(async () => ({ changed: true })),
    beginAccountDeletion: vi.fn(async () => ({ changed: true })),
    deleteOwnedAudits: vi.fn(async () => ({ deleted: 0, complete: true })),
    deleteUserProfile: vi.fn(async () => {}),
    recordCleanupTask: vi.fn(async () => {}),
    resolveCleanupTask: vi.fn(async () => {}),
    rateLimitKey: (...p: string[]) => p.join("|"),
    peekRateLimit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })),
    reserveRateLimits: vi.fn(async (windows: unknown[]) => ({ ok: true as const, reserved: windows })),
    saveAuditToFirestore: vi.fn(async () => {}),
    recordDomainAuditInFirestore: vi.fn(async () => {}),
    getDomainCooldown: vi.fn(async () => null),
    getAuditFromFirestore: vi.fn(async () => null),
    tryClaimDomainCooldown: vi.fn(async () => ({ claimed: true, previous: null })),
    releaseDomainClaim: vi.fn(async () => {}),
    tryClaimGuestAudit: vi.fn(async () => ({ claimed: true })),
    finalizeGuestAudit: vi.fn(async () => true),
    releaseGuestClaim: vi.fn(async () => {}),
    refundRateLimit: vi.fn(async () => {}),
    markOnboardingComplete: vi.fn(async () => {}),
  };
});

vi.mock("@/vercel/blob", () => ({}));
vi.mock("@vercel/blob", () => ({
  put: vi.fn(async () => ({ url: "https://blob.test/x" })),
  del: vi.fn(async () => ({})),
}));
vi.mock("@/lib/security/rate-limiter", () => ({
  antiAbuse: {
    extractClientIp: () => "203.0.113.5",
    peekIpLimit: vi.fn(() => ({ allowed: true, remaining: 5, retryAfterSeconds: 0 })),
    consumeIpLimit: vi.fn(() => ({ allowed: true, retryAfterSeconds: 0 })),
    refundIpLimit: vi.fn(),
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
    finalUrl: "https://example.com/", html: "<html></html>", status: 200,
    isHttps: true, responseTimeMs: 10, contentType: "text/html",
    contentLength: 10, redirectCount: 0,
  })),
  fetchAuxiliaryFile: vi.fn(async () => ({ exists: false, status: 404 })),
}));
vi.mock("@/lib/seo/parser", () => ({
  parseHtml: vi.fn(() => ({
    title: "t", metaDescription: "d", h1s: [], h2s: [], h3s: [], h4s: [],
    images: [], internalLinks: [], externalLinks: [], jsonLdBlocks: [],
    schemaTypes: [], wordCount: 400, headingTree: [],
  })),
}));
vi.mock("@/lib/seo/analyzer", () => ({ analyzeSeo: vi.fn(() => []) }));
vi.mock("@/lib/seo/page-classifier", () => ({ detectPageType: vi.fn(() => "Unknown") }));
vi.mock("@/lib/seo/scorer", () => ({
  calculateIntelligenceScores: vi.fn(() => ({
    overallScore: 70, scoreInterpretation: "Good", scoreDeductions: [],
    scoreBreakdown: {}, executiveSummary: { headline: "", subheadline: "", keyIssues: [] },
    pillars: { seo: { area: "SEO", name: "s", score: 70, verdict: "v", summary: "s", signalsCount: 1 }, aeo: { area: "AEO", name: "a", score: 70, verdict: "v", summary: "s", signalsCount: 1 }, geo: { area: "GEO", name: "g", score: 70, verdict: "v", summary: "s", signalsCount: 1 } },
    categories: {}, aeoSignals: {}, geoSignals: {}, visibilityRadar: {},
    summary: { criticalCount: 0, warningCount: 0, passedCount: 0, totalChecks: 0 },
    nextSteps: [],
    rawPillarScores: { seo: 70, aeo: 70, geo: 70 },
    scoreCeilings: [], pillarBreakdown: {}, auditConfidence: { percent: 100, htmlFetched: true, robotsChecked: true, sitemapChecked: true, structuredDataParsed: true, notes: [] },
    whyNotHigher: [], signalMatrix: [], couldntVerify: [], quickWins: [], deepFixes: [],
  })),
}));
vi.mock("@/lib/ai/gemini", () => ({
  analyzeWithGemini: vi.fn(async () => ({
    aiInsight: { isAvailable: false, overview: "x", strengths: [], topPriorities: [] },
    recommendations: [],
  })),
}));

import { POST as auditPOST } from "../src/app/api/audit/route";
import { GET as reportsGET } from "../src/app/api/me/reports/route";
import { GET as profileGET } from "../src/app/api/me/profile/route";
import { POST as photoPOST } from "../src/app/api/me/photo/route";
import { POST as syncPOST } from "../src/app/api/users/sync/route";
import { POST as linkGuestPOST } from "../src/app/api/audits/link-guest/route";
import { POST as onboardingCompletePOST } from "../src/app/api/me/onboarding-complete/route";
import { POST as reactivatePOST } from "../src/app/api/account/reactivate/route";
import { POST as deactivatePOST } from "../src/app/api/account/deactivate/route";
import { verifyAuthToken } from "@/lib/firebase/admin";

function authedReq(path: string, init: { method?: string; body?: unknown } = {}): NextRequest {
  const headers: Record<string, string> = {
    authorization: "Bearer valid-token",
    "content-type": "application/json",
  };
  const method = init.method ?? (init.body !== undefined ? "POST" : "GET");
  return new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers,
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
}

function ctx(uid = "user-uid") {
  return { uid, email: "u@example.com", name: null, picture: null, provider: "password", authTime: NOW - 60_000 };
}

/** A guest request carries NO Authorization header. */
function guestReq(): NextRequest {
  return new NextRequest("http://localhost:3000/api/audit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "https://example.com" }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  statusById.clear();
  process.env.BLOB_READ_WRITE_TOKEN = "test-token";
});

describe("G1: deactivated accounts are blocked on product APIs", () => {
  beforeEach(() => {
    statusById.set("user-uid", "deactivated");
    vi.mocked(verifyAuthToken).mockResolvedValue(ctx());
  });

  it("blocks /api/audit", async () => {
    const res = await auditPOST(authedReq("/api/audit", { body: { url: "https://example.com" } }));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("ACCOUNT_DEACTIVATED");
  });

  it("blocks /api/me/reports", async () => {
    const res = await reportsGET(authedReq("/api/me/reports"));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("ACCOUNT_DEACTIVATED");
  });

  it("blocks /api/me/profile", async () => {
    const res = await profileGET(authedReq("/api/me/profile"));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("ACCOUNT_DEACTIVATED");
  });

  it("blocks /api/me/photo upload", async () => {
    const form = new FormData();
    form.append("photo", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "a.jpg"));
    const req = new NextRequest("http://localhost:3000/api/me/photo", {
      method: "POST",
      headers: { authorization: "Bearer valid-token" },
      body: form,
    });
    const res = await photoPOST(req);
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("ACCOUNT_DEACTIVATED");
  });

  it("blocks /api/users/sync", async () => {
    const res = await syncPOST(authedReq("/api/users/sync", { body: { nickname: "x" } }));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("ACCOUNT_DEACTIVATED");
  });

  it("blocks /api/audits/link-guest and /api/me/onboarding-complete", async () => {
    const lg = await linkGuestPOST(authedReq("/api/audits/link-guest", { method: "POST", body: {} }));
    expect(lg.status).toBe(403);
    const oc = await onboardingCompletePOST(authedReq("/api/me/onboarding-complete", { method: "POST" }));
    expect(oc.status).toBe(403);
  });
});

describe("G2/G3/G4: deleting, missing profile, guests", () => {
  it("a deleting account is rejected with ACCOUNT_DELETING", async () => {
    statusById.set("user-uid", "deleting");
    vi.mocked(verifyAuthToken).mockResolvedValue(ctx());
    const res = await reportsGET(authedReq("/api/me/reports"));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("ACCOUNT_DELETING");
  });

  it("a missing profile fails safe with PROFILE_NOT_FOUND — except first sync", async () => {
    vi.mocked(verifyAuthToken).mockResolvedValue(ctx());
    const rep = await reportsGET(authedReq("/api/me/reports"));
    expect(rep.status).toBe(404);
    expect((await rep.json()).error).toBe("PROFILE_NOT_FOUND");

    // Sync CREATES profiles — must not be blocked by a missing doc.
    const sync = await syncPOST(authedReq("/api/users/sync", { body: { nickname: "x" } }));
    expect(sync.status).toBe(200);
  });

  it("guests (no token) are never subject to the account-status guard", async () => {
    vi.mocked(verifyAuthToken).mockResolvedValue(null);
    const res = await auditPOST(guestReq());
    // The request proceeds past the guard (it reaches domain-claim logic).
    expect(res.status).not.toBe(403);
  });
});

describe("G5: lifecycle routes remain reachable for recovery", () => {
  it("reactivation works while the stored status is deactivated", async () => {
    statusById.set("user-uid", "deactivated");
    vi.mocked(verifyAuthToken).mockResolvedValue(ctx());
    const res = await reactivatePOST(authedReq("/api/account/reactivate", { method: "POST", body: {} }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, accountStatus: "active" });
  });

  it("deactivation itself does not require an active status either", async () => {
    statusById.set("user-uid", "active");
    vi.mocked(verifyAuthToken).mockResolvedValue(ctx());
    const res = await deactivatePOST(authedReq("/api/account/deactivate", { method: "POST", body: {} }));
    expect(res.status).toBe(200);
  });
});
