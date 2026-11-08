import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { enforceEmailVerified, requireVerifiedEmailUser } from "@/lib/account/guard";
import type { AuthContext } from "@/lib/firebase/admin";

vi.mock("@/lib/firebase/admin", () => ({
  verifyAuthToken: vi.fn(),
  getAdminDb: vi.fn(() => null),
  isProductionDeployment: () => false,
  isAdminConfigured: () => true,
  FirebaseAdminUnavailableError: class extends Error {},
}));

vi.mock("@/lib/firebase/firestore-repo", () => ({
  getAccountStatus: vi.fn(async () => "active"),
  getUserProfileSubset: vi.fn(async (uid: string) => ({
    uid,
    nickname: "Tester",
    email: "test@example.com",
    onboarding: { websiteType: "saas", website: "example.com", goals: "all", step: 6 },
    onboardingCompleted: false,
    photoURL: null,
    accountStatus: "active",
  })),
  ensureUserProfile: vi.fn(async () => {}),
  getUserReports: vi.fn(async () => []),
  consumeRateLimit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })),
  getUserPhotoSnapshot: vi.fn(async () => ({ url: null, path: null, source: null })),
  getUserPhotoPath: vi.fn(async () => null),
  setUserPhoto: vi.fn(async () => {}),
  recordCleanupTask: vi.fn(async () => {}),
  linkGuestAudits: vi.fn(async () => 0),
}));

vi.mock("@/lib/auth/guest", () => ({
  readGuestId: vi.fn((req: NextRequest) => {
    const raw = req.cookies.get("rankly_guest")?.value;
    return raw ? "guest-uuid-12345" : null;
  }),
}));

function mockAuth(overrides: Partial<AuthContext> = {}): AuthContext {
  return {
    uid: "user-123",
    email: "test@example.com",
    name: "Test User",
    picture: null,
    provider: "password",
    emailVerified: true,
    authTime: Date.now(),
    ...overrides,
  };
}

describe("Email Verification Server-Side Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("enforceEmailVerified allows unauthenticated (guest) contexts", () => {
    expect(enforceEmailVerified(null)).toBeNull();
    expect(enforceEmailVerified(undefined)).toBeNull();
  });

  it("enforceEmailVerified allows verified authenticated users", () => {
    const verifiedCtx = mockAuth({ emailVerified: true });
    expect(enforceEmailVerified(verifiedCtx)).toBeNull();
  });

  it("enforceEmailVerified rejects unverified authenticated users with 403 EMAIL_NOT_VERIFIED", async () => {
    const unverifiedCtx = mockAuth({ emailVerified: false });
    const res = enforceEmailVerified(unverifiedCtx);
    expect(res).not.toBeNull();
    expect(res?.status).toBe(403);
    const body = await res?.json();
    expect(body).toEqual({
      success: false,
      stage: "EMAIL_NOT_VERIFIED",
      error: "EMAIL_NOT_VERIFIED",
      message: "Please verify your email address to access this feature.",
      emailVerified: false,
    });
  });

  describe("requireVerifiedEmailUser", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(null);

      const req = new NextRequest("http://localhost:3000/api/test");
      const result = await requireVerifiedEmailUser(req);
      expect("res" in result).toBe(true);
      if ("res" in result) {
        expect(result.res.status).toBe(401);
      }
    });

    it("rejects unverified users with 403 EMAIL_NOT_VERIFIED", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(mockAuth({ emailVerified: false }));

      const req = new NextRequest("http://localhost:3000/api/test", {
        headers: { authorization: "Bearer unverified-token" },
      });
      const result = await requireVerifiedEmailUser(req);
      expect("res" in result).toBe(true);
      if ("res" in result) {
        expect(result.res.status).toBe(403);
        const body = await result.res.json();
        expect(body.error).toBe("EMAIL_NOT_VERIFIED");
        expect(body.emailVerified).toBe(false);
      }
    });

    it("allows verified active users and returns their AuthContext", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(mockAuth({ emailVerified: true }));

      const req = new NextRequest("http://localhost:3000/api/test", {
        headers: { authorization: "Bearer verified-token" },
      });
      const result = await requireVerifiedEmailUser(req);
      expect("ctx" in result).toBe(true);
      if ("ctx" in result) {
        expect(result.ctx.uid).toBe("user-123");
        expect(result.ctx.emailVerified).toBe(true);
      }
    });

    it("rejects deactivated accounts with 403 ACCOUNT_DEACTIVATED", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      const { getAccountStatus } = await import("@/lib/firebase/firestore-repo");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(mockAuth({ emailVerified: true }));
      vi.mocked(getAccountStatus).mockResolvedValueOnce("deactivated");

      const req = new NextRequest("http://localhost:3000/api/test", {
        headers: { authorization: "Bearer deactivated-token" },
      });
      const result = await requireVerifiedEmailUser(req);
      expect("res" in result).toBe(true);
      if ("res" in result) {
        expect(result.res.status).toBe(403);
        const body = await result.res.json();
        expect(body.error).toBe("ACCOUNT_DEACTIVATED");
      }
    });
  });

  describe("Protected Product Route Guards", () => {
    it("POST /api/me/onboarding-complete returns 403 EMAIL_NOT_VERIFIED when unverified", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(
        mockAuth({ uid: "user-123", email: "unverified@example.com", emailVerified: false })
      );

      const { POST } = await import("@/app/api/me/onboarding-complete/route");
      const req = new NextRequest("http://localhost:3000/api/me/onboarding-complete", {
        method: "POST",
        headers: { authorization: "Bearer token" },
      });
      const res = await POST(req);
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toBe("EMAIL_NOT_VERIFIED");
    });

    it("POST /api/me/photo returns 403 EMAIL_NOT_VERIFIED when unverified", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(
        mockAuth({ uid: "user-123", email: "unverified@example.com", emailVerified: false })
      );

      const { POST } = await import("@/app/api/me/photo/route");
      const req = new NextRequest("http://localhost:3000/api/me/photo", {
        method: "POST",
        headers: { authorization: "Bearer token" },
      });
      const res = await POST(req);
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toBe("EMAIL_NOT_VERIFIED");
    });

    it("DELETE /api/me/photo returns 403 EMAIL_NOT_VERIFIED when unverified", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(
        mockAuth({ uid: "user-123", email: "unverified@example.com", emailVerified: false })
      );

      const { DELETE } = await import("@/app/api/me/photo/route");
      const req = new NextRequest("http://localhost:3000/api/me/photo", {
        method: "DELETE",
        headers: { authorization: "Bearer token" },
      });
      const res = await DELETE(req);
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toBe("EMAIL_NOT_VERIFIED");
    });

    it("GET /api/me/reports returns 403 EMAIL_NOT_VERIFIED when unverified", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(
        mockAuth({ uid: "user-123", email: "unverified@example.com", emailVerified: false })
      );

      const { GET } = await import("@/app/api/me/reports/route");
      const req = new NextRequest("http://localhost:3000/api/me/reports", {
        method: "GET",
        headers: { authorization: "Bearer token" },
      });
      const res = await GET(req);
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toBe("EMAIL_NOT_VERIFIED");
    });
  });

  describe("Bootstrap / Sync Routes Not Blocked", () => {
    it("GET /api/me/profile allows unverified user to read profile state", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(
        mockAuth({ uid: "user-123", email: "unverified@example.com", emailVerified: false })
      );

      const { GET } = await import("@/app/api/me/profile/route");
      const req = new NextRequest("http://localhost:3000/api/me/profile", {
        method: "GET",
        headers: { authorization: "Bearer token" },
      });
      const res = await GET(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.profile.nickname).toBe("Tester");
    });
  });

  describe("Guest Linking Certification Alignment", () => {
    it("POST /api/audits/link-guest links audit for unverified user but does NOT call reconcileCertification", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(
        mockAuth({ uid: "user-unverified", email: "unverified@example.com", emailVerified: false })
      );

      const recordsMod = await import("@/lib/certification/records");
      const reconcileSpy = vi.spyOn(recordsMod, "reconcileCertificationForAudit");

      const repoMod = await import("@/lib/firebase/firestore-repo");
      vi.spyOn(repoMod, "linkGuestAudits").mockImplementationOnce(async (_gid, _uid, opts) => {
        opts?.onLinked?.("RKL-TESTLINK1234");
        return 1;
      });

      const { POST } = await import("@/app/api/audits/link-guest/route");
      const req = new NextRequest("http://localhost:3000/api/audits/link-guest", {
        method: "POST",
        headers: {
          authorization: "Bearer token",
          cookie: "rankly_guest=valid-cookie-val",
        },
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.linked).toBe(1);

      // Certification reconciliation MUST NOT be triggered for unverified user
      expect(reconcileSpy).not.toHaveBeenCalled();
      reconcileSpy.mockRestore();
    });

    it("POST /api/audits/link-guest reconciles certification immediately if user is already verified", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(
        mockAuth({ uid: "user-verified", email: "verified@example.com", emailVerified: true })
      );

      const recordsMod = await import("@/lib/certification/records");
      const reconcileSpy = vi.spyOn(recordsMod, "reconcileCertificationForAudit").mockResolvedValueOnce({
        action: "certified",
        certificateId: "RKL-CERT-123",
      });

      const repoMod = await import("@/lib/firebase/firestore-repo");
      vi.spyOn(repoMod, "linkGuestAudits").mockImplementationOnce(async (_gid, _uid, opts) => {
        opts?.onLinked?.("RKL-TESTLINK5678");
        return 1;
      });

      const { POST } = await import("@/app/api/audits/link-guest/route");
      const req = new NextRequest("http://localhost:3000/api/audits/link-guest", {
        method: "POST",
        headers: {
          authorization: "Bearer token",
          cookie: "rankly_guest=valid-cookie-val",
        },
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.linked).toBe(1);

      // Certification reconciliation MUST be triggered for verified user
      expect(reconcileSpy).toHaveBeenCalledWith("RKL-TESTLINK5678");
      reconcileSpy.mockRestore();
    });

    it("POST /api/audits/link-guest enqueues retry if reconcileCertificationForAudit fails", async () => {
      const { verifyAuthToken } = await import("@/lib/firebase/admin");
      vi.mocked(verifyAuthToken).mockResolvedValueOnce(
        mockAuth({ uid: "user-verified-retry", email: "verified@example.com", emailVerified: true })
      );

      const recordsMod = await import("@/lib/certification/records");
      const reconcileSpy = vi.spyOn(recordsMod, "reconcileCertificationForAudit").mockRejectedValueOnce(
        new Error("simulated firestore outage")
      );
      const enqueueRetrySpy = vi.spyOn(recordsMod, "enqueueCertificationReconciliationRetry").mockResolvedValueOnce();

      const repoMod = await import("@/lib/firebase/firestore-repo");
      vi.spyOn(repoMod, "linkGuestAudits").mockImplementationOnce(async (_gid, _uid, opts) => {
        opts?.onLinked?.("RKL-FAILRETRY1234");
        return 1;
      });

      const { POST } = await import("@/app/api/audits/link-guest/route");
      const req = new NextRequest("http://localhost:3000/api/audits/link-guest", {
        method: "POST",
        headers: {
          authorization: "Bearer token",
          cookie: "rankly_guest=valid-cookie-val",
        },
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.linked).toBe(1);

      // Verify enqueueCertificationReconciliationRetry was called with the linked audit ID
      expect(enqueueRetrySpy).toHaveBeenCalledWith("RKL-FAILRETRY1234");
      reconcileSpy.mockRestore();
      enqueueRetrySpy.mockRestore();
    });
  });
});
