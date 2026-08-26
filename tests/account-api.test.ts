import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Account lifecycle API regressions:
 *
 *   TEST 4   delete requires deliberate typed confirmation
 *   TEST 5   repeated delete is idempotent (auth user gone → token dies)
 *   TEST 6   unauthenticated destructive requests are rejected
 *   TEST 7   forged UID / status in the body are ignored (token UID only)
 *   TEST 8/9/11  deletion sequence: photo → audits → profile → Firebase Auth
 *   TEST 12  destructive endpoints are distributed-rate-limited (fail-closed)
 *   plus: server-side recent-login enforcement via the token auth_time claim.
 */

const NOW = Date.now();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({ fake: true }),
  isProductionDeployment: () => false,
  isAdminConfigured: () => true,
  FirebaseAdminUnavailableError: class extends Error {
    name = "FirebaseAdminUnavailableError";
    constructor(cause?: unknown) {
      super("unavailable");
      void cause;
    }
  },
  verifyAuthToken: vi.fn(),
  deleteAuthAccount: vi.fn(),
}));

vi.mock("@/lib/firebase/firestore-repo", () => ({
  FirestoreUnavailableError: class extends Error {},
  consumeRateLimit: vi.fn(),
  deactivateAccount: vi.fn(),
  reactivateAccount: vi.fn(),
  beginAccountDeletion: vi.fn(async () => ({ changed: true })),
  getUserPhotoPath: vi.fn(),
  deleteOwnedAudits: vi.fn(),
  deleteUserProfile: vi.fn(),
  recordCleanupTask: vi.fn(),
  resolveCleanupTask: vi.fn(),
}));

vi.mock("@vercel/blob", () => ({
  put: vi.fn(),
  del: vi.fn(async () => ({})),
}));

import { POST as deactivatePOST } from "../src/app/api/account/deactivate/route";
import { POST as reactivatePOST } from "../src/app/api/account/reactivate/route";
import { POST as deletePOST } from "../src/app/api/account/delete/route";
import { verifyAuthToken, deleteAuthAccount } from "@/lib/firebase/admin";
import {
  consumeRateLimit,
  deactivateAccount,
  reactivateAccount,
  beginAccountDeletion,
  getUserPhotoPath,
  deleteOwnedAudits,
  deleteUserProfile,
  recordCleanupTask,
} from "@/lib/firebase/firestore-repo";

function req(path: string, body: unknown, token = "Bearer fresh"): NextRequest {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token) headers.authorization = token;
  return new NextRequest(`http://localhost:3000${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

/** Verified-token context with a controllable last-login time. */
function ctx(authAgeMs = 60_000, uid = "user-real") {
  return {
    uid,
    email: "u@example.com",
    name: null,
    picture: null,
    provider: "password",
    authTime: NOW - authAgeMs,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.BLOB_READ_WRITE_TOKEN = "test-blob-token";
  vi.mocked(verifyAuthToken).mockResolvedValue(ctx());
  vi.mocked(consumeRateLimit).mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  vi.mocked(getUserPhotoPath).mockResolvedValue(null);
  vi.mocked(deleteOwnedAudits).mockResolvedValue({ deleted: 3, complete: true });
  vi.mocked(deactivateAccount).mockResolvedValue({ changed: true });
  vi.mocked(reactivateAccount).mockResolvedValue({ changed: true });
});

describe("authentication & identity (TEST 6/7)", () => {
  it("TEST 6: all lifecycle endpoints reject unauthenticated requests", async () => {
    vi.mocked(verifyAuthToken).mockResolvedValue(null);
    for (const [path, handler] of [
      ["/api/account/deactivate", deactivatePOST],
      ["/api/account/reactivate", reactivatePOST],
      ["/api/account/delete", deletePOST],
    ] as const) {
      const res = await handler(req(path, {}));
      expect(res.status, path).toBe(401);
    }
    expect(deactivateAccount).not.toHaveBeenCalled();
    expect(deleteUserProfile).not.toHaveBeenCalled();
  });

  it("TEST 7: a forged uid/status in the body is ignored — token UID is authoritative", async () => {
    const res = await deactivatePOST(
      req("/api/account/deactivate", { uid: "victim-uid", accountStatus: "active" })
    );
    expect(res.status).toBe(200);
    // Operation applied to the VERIFIED uid only:
    expect(deactivateAccount).toHaveBeenCalledWith("user-real");
    expect(JSON.stringify(vi.mocked(deactivateAccount).mock.calls)).not.toContain("victim-uid");
  });
});

describe("recent-authentication enforcement (server-side)", () => {
  it("stale sessions get REAUTH_REQUIRED even with a valid token", async () => {
    vi.mocked(verifyAuthToken).mockResolvedValue(ctx(2 * 60 * 60 * 1000)); // signed in 2h ago
    const res = await deactivatePOST(req("/api/account/deactivate", {}));
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.error).toBe("REAUTH_REQUIRED");
    expect(deactivateAccount).not.toHaveBeenCalled();

    // Deletion uses the stricter window too.
    const delRes = await deletePOST(
      req("/api/account/delete", { confirmation: "DELETE MY ACCOUNT" })
    );
    expect(delRes.status).toBe(403);
  });

  it("a fresh sign-in satisfies recency without any client flag", async () => {
    const res = await deactivatePOST(req("/api/account/deactivate", {}));
    expect(res.status).toBe(200);
  });
});

describe("deactivation flow (TEST 1)", () => {
  it("deactivates and reports status; idempotent repeat succeeds quietly", async () => {
    const first = await deactivatePOST(req("/api/account/deactivate", {}));
    expect(first.status).toBe(200);
    expect((await first.json()).accountStatus).toBe("deactivated");

    vi.mocked(deactivateAccount).mockResolvedValue({ changed: false }); // already deactivated
    const second = await deactivatePOST(req("/api/account/deactivate", {}));
    expect(second.status).toBe(200);
    expect((await second.json()).alreadyDeactivated).toBe(true);
  });

  it("reactivation returns active state", async () => {
    const res = await reactivatePOST(req("/api/account/reactivate", {}));
    expect(res.status).toBe(200);
    expect((await res.json()).accountStatus).toBe("active");
    expect(reactivateAccount).toHaveBeenCalledWith("user-real");
  });
});

describe("permanent deletion flow (TEST 4/5/8/9/11)", () => {
  it("TEST 4: wrong or missing confirmation is rejected BEFORE any destruction", async () => {
    for (const confirmation of ["", "delete my account", "YES", "confirmed"]) {
      const res = await deletePOST(req("/api/account/delete", { confirmation }));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe("INVALID_CONFIRMATION");
    }
    expect(deleteOwnedAudits).not.toHaveBeenCalled();
    expect(deleteUserProfile).not.toHaveBeenCalled();
    expect(deleteAuthAccount).not.toHaveBeenCalled();

    // Checkbox-style boolean proves nothing.
    const res = await deletePOST(req("/api/account/delete", { confirmed: true }));
    expect(res.status).toBe(400);
  });

  it("happy path removes photo blob → owned audits → profile → Firebase Auth user", async () => {
    vi.mocked(getUserPhotoPath).mockResolvedValue("avatars/user-real/123-abc.png");

    const res = await deletePOST(
      req("/api/account/delete", { confirmation: "DELETE MY ACCOUNT" })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.deleted).toBe(true);

    // The server-controlled "deleting" state is entered BEFORE destruction.
    expect(beginAccountDeletion).toHaveBeenCalledWith("user-real");

    const { del } = await import("@vercel/blob");
    expect(del).toHaveBeenCalledWith("avatars/user-real/123-abc.png", expect.anything()); // server-stored path
    expect(deleteOwnedAudits).toHaveBeenCalledWith("user-real");
    expect(deleteUserProfile).toHaveBeenCalledWith("user-real"); // TEST 9
    expect(deleteAuthAccount).toHaveBeenCalledWith("user-real"); // TEST 8
  });

  it("TEST 5: a repeated delete after success cannot re-run destruction (token dead → 401)", async () => {
    await deletePOST(req("/api/account/delete", { confirmation: "DELETE MY ACCOUNT" }));
    expect(deleteAuthAccount).toHaveBeenCalledTimes(1);

    // The Firebase Auth account no longer exists → every issued token fails
    // verification, so a replayed request never reaches cleanup again.
    vi.mocked(verifyAuthToken).mockResolvedValue(null);
    const replay = await deletePOST(req("/api/account/delete", { confirmation: "DELETE MY ACCOUNT" }));
    expect(replay.status).toBe(401);
    expect(deleteAuthAccount).toHaveBeenCalledTimes(1); // still exactly once
  });

  it("an incomplete audit pass aborts BEFORE profile/auth removal (retryable)", async () => {
    vi.mocked(deleteOwnedAudits).mockResolvedValueOnce({ deleted: 250, complete: false });

    const res = await deletePOST(
      req("/api/account/delete", { confirmation: "DELETE MY ACCOUNT" })
    );
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe("DELETION_INCOMPLETE");
    expect(deleteUserProfile).not.toHaveBeenCalled(); // safe retry point
    expect(deleteAuthAccount).not.toHaveBeenCalled();
  });

  it("TEST 11: failed blob cleanup is recorded as a recoverable task, never silent", async () => {
    vi.mocked(getUserPhotoPath).mockRejectedValue(new Error("storage down"));
    const res = await deletePOST(
      req("/api/account/delete", { confirmation: "DELETE MY ACCOUNT" })
    );
    // Deletion still completes, but the orphan is tracked server-side for the
    // recoverable cleanup pass — never silently dropped.
    expect(res.status).toBe(200);
    expect((await res.json()).deleted).toBe(true);
    expect(recordCleanupTask).toHaveBeenCalledWith("user-real", expect.objectContaining({ type: "photo-blob" }));
  });
});

describe("rate limiting (TEST 12)", () => {
  it("destructive endpoints answer 429 when the window is exhausted", async () => {
    vi.mocked(consumeRateLimit).mockResolvedValue({ allowed: false, retryAfterSeconds: 3600 });
    for (const [path, handler] of [
      ["/api/account/deactivate", deactivatePOST],
      ["/api/account/reactivate", reactivatePOST],
      ["/api/account/delete", deletePOST],
    ] as const) {
      const body = path === "/api/account/delete" ? { confirmation: "DELETE MY ACCOUNT" } : {};
      const res = await handler(req(path, body));
      expect(res.status, path).toBe(429);
      expect(res.headers.get("Retry-After")).toBe("3600");
    }
  });

  it("fails CLOSED when the limiter infrastructure is unavailable", async () => {
    vi.mocked(consumeRateLimit).mockResolvedValue(null);
    const res = await deactivatePOST(req("/api/account/deactivate", {}));
    expect(res.status).toBe(503);
    expect(deactivateAccount).not.toHaveBeenCalled();
  });
});
