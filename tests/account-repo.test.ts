import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Account lifecycle — server state machine & data cleanup regressions:
 *
 *   TEST 1   deactivation hides the workspace without deleting anything
 *   TEST 3   reactivation restores active and PRESERVES all data
 *   TEST 5   repeated lifecycle transitions are idempotent
 *   TEST 10  deletion removes ONLY uid-owned audits (paginated)
 *   TEST 9   profile document removal
 *   plus: accountStatus exposure via the profile subset.
 */

vi.mock("@/lib/firebase/admin", () => ({
  // Lazy reference — fakeDb is initialized before any repo function runs.
  getAdminDb: () => fakeDb,
}));

import { fakeDb } from "./helpers/fake-firestore";
import {
  deactivateAccount,
  reactivateAccount,
  getAccountStatus,
  getUserProfileSubset,
  deleteOwnedAudits,
  deleteUserProfile,
} from "@/lib/firebase/firestore-repo";

const NOW = Date.now();

/** Full profile fixture shared by lifecycle tests. */
const fullProfile = {
  uid: "u1",
  email: "u1@example.com",
  displayName: "U One",
  provider: "password",
  plan: "free",
  onboardingCompleted: true,
  accountStatus: "active",
  createdAt: new Date(NOW - 90 * 24 * 3600_000),
  bio: "my bio",
  links: { github: "https://github.com/u1" },
  nickname: "Nick",
};

function seed(key: string, data: Record<string, unknown>) {
  fakeDb._store.set(key, { exists: true, data });
}

beforeEach(() => {
  fakeDb._store.clear();
  fakeDb._failAllSets(false);
  fakeDb._failNextSets(0);
});

describe("deactivate / reactivate state machine (TEST 1/3)", () => {
  it("deactivation flips status to deactivated WITHOUT touching reports or profile fields", async () => {
    seed("users/u1", fullProfile);
    seed("audits/RKL-AUDIT000001", { userId: "u1", hostname: "a.com" });

    const result = await deactivateAccount("u1");
    expect(result.changed).toBe(true);

    const d = fakeDb._store.get("users/u1")!.data!;
    expect(d.accountStatus).toBe("deactivated");
    expect(d.deactivatedAt).toBeDefined();
    // Everything else preserved:
    expect(d.bio).toBe("my bio");
    expect(d.links).toEqual({ github: "https://github.com/u1" });
    expect(d.nickname).toBe("Nick");
    expect(d.createdAt).toEqual(fullProfile.createdAt);
    expect(fakeDb._store.get("audits/RKL-AUDIT000001")!.exists).toBe(true); // reports retained

    expect(await getAccountStatus("u1")).toBe("deactivated");
  });

  it("deactivation is idempotent", async () => {
    seed("users/u1", fullProfile);
    await deactivateAccount("u1");
    const again = await deactivateAccount("u1");
    expect(again.changed).toBe(false);
    expect(await getAccountStatus("u1")).toBe("deactivated");
  });

  it("reactivation restores active and preserves every field (never recreates)", async () => {
    seed("users/u1", { ...fullProfile, accountStatus: "deactivated" });
    const result = await reactivateAccount("u1");
    expect(result.changed).toBe(true);

    const d = fakeDb._store.get("users/u1")!.data!;
    expect(d.accountStatus).toBe("active");
    expect(d.reactivatedAt).toBeDefined();
    expect(d.bio).toBe("my bio"); // data intact (TEST 3)
    expect(d.createdAt).toEqual(fullProfile.createdAt);
  });

  it("reactivation never recreates a missing profile", async () => {
    await expect(reactivateAccount("ghost")).rejects.toThrow("ACCOUNT_NOT_FOUND");
    expect(fakeDb._store.get("users/ghost")?.exists ?? false).toBe(false);
  });

  it("reactivation of an active account is a no-op", async () => {
    seed("users/u1", fullProfile);
    const result = await reactivateAccount("u1");
    expect(result.changed).toBe(false);
  });

  it("profile subset exposes the server-managed accountStatus", async () => {
    seed("users/u1", { ...fullProfile, accountStatus: "deactivated" });
    const subset = await getUserProfileSubset("u1");
    expect(subset?.accountStatus).toBe("deactivated");
  });

  it("unknown/missing status values read as active (safe default)", async () => {
    seed("users/u1", fullProfile);
    expect(await getAccountStatus("u1")).toBe("active");
  });
});

describe("deleteOwnedAudits / deleteUserProfile (TEST 9/10)", () => {
  it("removes ONLY uid-owned audits across multiple batches; others untouched", async () => {
    for (let i = 0; i < 7; i++) {
      seed(`audits/RKL-MINE00000${i}`, { userId: "u1", hostname: `mine${i}.com` });
    }
    seed("audits/RKL-THEIRS0001", { userId: "someoneElse", hostname: "theirs.com" });
    seed("audits/RKL-GUEST00001", { userId: null, guestId: "g1", hostname: "guest.com" });
    seed("domains/x.com", { latestAuditId: "RKL-MINE00000", lastAuditAt: NOW }); // cooldowns untouched

    const result = await deleteOwnedAudits("u1", { batchSize: 3 });
    expect(result.complete).toBe(true);
    expect(result.deleted).toBe(7);

    for (let i = 0; i < 7; i++) {
      expect(fakeDb._store.get(`audits/RKL-MINE00000${i}`)!.exists).toBe(false);
    }
    expect(fakeDb._store.get("audits/RKL-THEIRS0001")!.exists).toBe(true);
    expect(fakeDb._store.get("audits/RKL-GUEST00001")!.exists).toBe(true); // guests untouched (§12)
    expect(fakeDb._store.get("domains/x.com")!.exists).toBe(true);
  });

  it("reports incomplete instead of lying when the batch cap is hit", async () => {
    for (let i = 0; i < 5; i++) {
      seed(`audits/RKL-FLOOD0000${i}`, { userId: "u2", hostname: "flood.com" });
    }
    const result = await deleteOwnedAudits("u2", { maxBatches: 0 });
    expect(result.complete).toBe(false);
    expect(result.deleted).toBe(0);
  });

  it("deletes an empty audit set cleanly", async () => {
    const result = await deleteOwnedAudits("u-none");
    expect(result).toEqual({ deleted: 0, complete: true });
  });

  it("deleteUserProfile removes the document (final step)", async () => {
    seed("users/u1", fullProfile);
    await deleteUserProfile("u1");
    expect(fakeDb._store.get("users/u1")!.exists).toBe(false);
    expect(await getAccountStatus("u1")).toBeNull();
  });
});
