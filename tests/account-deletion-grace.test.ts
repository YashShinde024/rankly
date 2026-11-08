import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * 30-day account deletion grace period: request → grace → cancel | cleanup.
 * Uses REAL repo/guard/cleanup logic against the in-memory Firestore double;
 * only Firebase Auth + Blob are mocked at the boundary.
 */

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

let db = makeFakeFirestore();
const deleteAuthAccount = vi.fn(async (_uid: string) => true);
const verifyAuthToken = vi.fn<(h: string | null) => Promise<unknown>>(async () => null);

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => db,
  deleteAuthAccount: (...args: unknown[]) => deleteAuthAccount(...(args as [string])),
  verifyAuthToken: (...args: unknown[]) => verifyAuthToken(...(args as [string | null])),
  FirebaseAdminUnavailableError: class extends Error {
    name = "FirebaseAdminUnavailableError";
  },
}));

vi.mock("@vercel/blob", () => ({
  put: vi.fn(),
  del: vi.fn(async () => ({})),
}));

import { makeFakeFirestore } from "./helpers/fake-firestore";
import {
  ACCOUNT_DELETION_GRACE_MS,
  requestAccountDeletion,
  cancelAccountDeletion,
  getDeletionSchedule,
  listAccountsDueForDeletion,
  deleteOwnedAudits,
} from "@/lib/firebase/firestore-repo";
import { enforceActiveStatus } from "@/lib/account/guard";
import { permanentlyDeleteAccount } from "@/lib/account/permanent-deletion";
import { resolveCertificationState } from "@/lib/certification/records";
import { reconcileCertificationForAudit } from "@/lib/certification/records";
import { POST as cancelPOST } from "../src/app/api/account/cancel-deletion/route";
import { POST as cronPOST, GET as cronGET } from "../src/app/api/cron/account-cleanup/route";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import type { SeoAuditReport } from "@/types/audit";

const UID = "grace-user-1";

const CLEAN_CHECKS = (DEMO_AUDIT.checks ?? []).map((c) => ({
  ...c,
  status: "pass" as const,
  severity: "info" as const,
}));

function seedUser(status = "active") {
  db._store.set(`users/${UID}`, {
    exists: true,
    data: {
      uid: UID,
      email: "grace@example.com",
      accountStatus: status,
      createdAt: new Date(NOW - 90 * DAY),
      updatedAt: new Date(NOW - 90 * DAY),
    },
  });
}

function seedOwnedAudit(id: string, score = 99) {
  const report = {
    ...DEMO_AUDIT,
    id,
    domain: "owned.test",
    url: "https://owned.test/",
    overallScore: score,
    scoreVersion: "3",
    scoreCeilings: [],
    auditConfidence: {
      percent: 100,
      htmlFetched: true,
      robotsChecked: true,
      sitemapChecked: true,
      structuredDataParsed: true,
      notes: [],
    },
    checks: CLEAN_CHECKS,
    pillars: {
      seo: { ...DEMO_AUDIT.pillars.seo, score },
      aeo: { ...DEMO_AUDIT.pillars.aeo, score },
      geo: { ...DEMO_AUDIT.pillars.geo, score },
    },
  } as SeoAuditReport;
  db._store.set(`audits/${id}`, {
    exists: true,
    data: {
      auditId: id,
      reportData: JSON.parse(JSON.stringify(report)),
      userId: UID,
      visibility: "public",
      createdAt: new Date(NOW - 10 * DAY),
      updatedAt: new Date(NOW - 10 * DAY),
    },
  });
}

function authedReq(path: string, body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer fresh", ...headers },
    body: JSON.stringify(body),
  });
}

function freshCtx(authAgeMs = 60_000) {
  return {
    uid: UID,
    email: "grace@example.com",
    name: null,
    picture: null,
    provider: "password",
    authTime: Date.now() - authAgeMs,
  };
}

beforeEach(() => {
  db = makeFakeFirestore();
  vi.clearAllMocks();
  deleteAuthAccount.mockResolvedValue(true);
  verifyAuthToken.mockResolvedValue(freshCtx());
  process.env.BLOB_READ_WRITE_TOKEN = "test-blob-token";
  process.env.CRON_SECRET = "a".repeat(64);
});

describe("grace-period request", () => {
  it("schedules deletion ~30 days out and locks the account", async () => {
    seedUser("active");
    const schedule = await requestAccountDeletion(UID, { nowMs: NOW });
    expect(schedule.alreadyPending).toBe(false);
    expect(schedule.deletionScheduledFor.getTime() - schedule.deletionRequestedAt.getTime()).toBe(
      ACCOUNT_DELETION_GRACE_MS
    );
    expect(ACCOUNT_DELETION_GRACE_MS).toBe(30 * DAY);

    const stored = await getDeletionSchedule(UID);
    expect(stored?.accountStatus).toBe("deleting");
    expect(stored?.deletionScheduledForMs).toBe(NOW + 30 * DAY);
  });

  it("repeat requests are idempotent — same schedule, never extended", async () => {
    seedUser("active");
    const first = await requestAccountDeletion(UID, { nowMs: NOW });
    const second = await requestAccountDeletion(UID, { nowMs: NOW + 5 * DAY });
    expect(second.alreadyPending).toBe(true);
    expect(second.deletionScheduledFor.getTime()).toBe(first.deletionScheduledFor.getTime());
  });

  it("backfills a schedule for legacy schedule-less deleting records", async () => {
    seedUser("deleting"); // no deletionRequestedAt/deletionScheduledFor
    const schedule = await requestAccountDeletion(UID, { nowMs: NOW });
    expect(schedule.alreadyPending).toBe(true);
    expect(schedule.deletionScheduledFor.getTime()).toBe(NOW + 30 * DAY);
  });

  it("normal product APIs stay blocked during grace", async () => {
    seedUser("active");
    await requestAccountDeletion(UID, { nowMs: NOW });
    const blocked = await enforceActiveStatus(UID);
    expect(blocked).not.toBeNull();
    expect(blocked!.status).toBe(403);
    const body = (await blocked!.json()) as { error: string };
    expect(body.error).toBe("ACCOUNT_DELETING");
  });
});

describe("grace-period cancellation", () => {
  it("restores active status and clears the schedule", async () => {
    seedUser("active");
    await requestAccountDeletion(UID, { nowMs: NOW });
    const result = await cancelAccountDeletion(UID, { nowMs: NOW + DAY });
    expect(result.cancelled).toBe(true);

    const stored = await getDeletionSchedule(UID);
    expect(stored?.accountStatus).toBe("active");
    expect(stored?.deletionScheduledForMs).toBeNull();

    // Product APIs unblocked again.
    expect(await enforceActiveStatus(UID)).toBeNull();
  });

  it("fails when nothing is pending", async () => {
    seedUser("active");
    await expect(cancelAccountDeletion(UID, { nowMs: NOW })).rejects.toThrow("ACCOUNT_NOT_DELETING");
  });

  it("fails after the deadline — cancellation vs permanent deletion stay distinct", async () => {
    seedUser("active");
    await requestAccountDeletion(UID, { nowMs: NOW - 31 * DAY }); // scheduled yesterday
    await expect(cancelAccountDeletion(UID, { nowMs: NOW })).rejects.toThrow("DELETION_WINDOW_EXPIRED");
    expect((await getDeletionSchedule(UID))?.accountStatus).toBe("deleting");
  });

  it("POST /api/account/cancel-deletion: 200 before deadline, 410 after, 401 unauthenticated", async () => {
    seedUser("active");
    await requestAccountDeletion(UID, { nowMs: Date.now() });
    const ok = await cancelPOST(authedReq("/api/account/cancel-deletion", {}));
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { accountStatus: string }).accountStatus).toBe("active");

    // Past deadline → 410.
    await requestAccountDeletion(UID, { nowMs: Date.now() - 31 * DAY });
    const late = await cancelPOST(authedReq("/api/account/cancel-deletion", {}));
    expect(late.status).toBe(410);
    expect(((await late.json()) as { error: string }).error).toBe("DELETION_WINDOW_EXPIRED");

    verifyAuthToken.mockResolvedValue(null);
    const unauth = await cancelPOST(authedReq("/api/account/cancel-deletion", {}));
    expect(unauth.status).toBe(401);
  });
});

describe("scheduled cleanup", () => {
  it("rejects missing/wrong secrets indistinguishably; fails closed when unconfigured (POST & GET)", async () => {
    const noSecretPost = await cronPOST(authedReq("/api/cron/account-cleanup", {}, { authorization: "Bearer wrong" }));
    expect(noSecretPost.status).toBe(404);

    const noSecretGet = await cronGET(authedReq("/api/cron/account-cleanup", {}, { authorization: "Bearer wrong" }));
    expect(noSecretGet.status).toBe(404);

    delete process.env.CRON_SECRET;
    const unconfiguredPost = await cronPOST(
      authedReq("/api/cron/account-cleanup", {}, { authorization: `Bearer ${"a".repeat(64)}` })
    );
    expect(unconfiguredPost.status).toBe(503);

    const unconfiguredGet = await cronGET(
      authedReq("/api/cron/account-cleanup", {}, { authorization: `Bearer ${"a".repeat(64)}` })
    );
    expect(unconfiguredGet.status).toBe(503);
  });

  it("handles GET identically to POST for Vercel Cron compatibility", async () => {
    seedUser("active");
    seedOwnedAudit("RKL-AAAAAAAAAAAA");
    await requestAccountDeletion(UID, { nowMs: NOW - 31 * DAY });

    const res = await cronGET(
      authedReq("/api/cron/account-cleanup", {}, { authorization: `Bearer ${"a".repeat(64)}` })
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { processed: number; deleted: number; incomplete: number; failed: number };
    expect(body).toMatchObject({ processed: 1, deleted: 1, incomplete: 0, failed: 0 });
    expect(db._store.get("users/grace-user-1")?.exists).toBe(false);
  });

  it("returns 503 when Firestore is unavailable during cleanup invocation", async () => {
    const origGetAdminDb = vi.spyOn(await import("@/lib/firebase/firestore-repo"), "listAccountsDueForDeletion");
    const { FirestoreUnavailableError } = await import("@/lib/firebase/firestore-repo");
    origGetAdminDb.mockRejectedValueOnce(new FirestoreUnavailableError("database offline"));

    const res = await cronGET(
      authedReq("/api/cron/account-cleanup", {}, { authorization: `Bearer ${"a".repeat(64)}` })
    );
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.error).toBe("FIRESTORE_UNAVAILABLE");
    origGetAdminDb.mockRestore();
  });

  it("permanently deletes due accounts: audits, certs, directory rows, profile, auth", async () => {
    seedUser("active");
    seedOwnedAudit("RKL-AAAAAAAAAAAA");
    seedOwnedAudit("RKL-BBBBBBBBBBBB");
    await reconcileCertificationForAudit("RKL-AAAAAAAAAAAA");
    // Second audit supersedes the first on the same domain — both cert docs exist.
    await reconcileCertificationForAudit("RKL-BBBBBBBBBBBB");
    await requestAccountDeletion(UID, { nowMs: NOW - 31 * DAY });

    const res = await cronPOST(
      authedReq("/api/cron/account-cleanup", {}, { authorization: `Bearer ${"a".repeat(64)}` })
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { processed: number; deleted: number; incomplete: number; failed: number };
    expect(body).toMatchObject({ processed: 1, deleted: 1, incomplete: 0, failed: 0 });

    expect(db._store.get("audits/RKL-AAAAAAAAAAAA")?.exists).toBe(false);
    expect(db._store.get("audits/RKL-BBBBBBBBBBBB")?.exists).toBe(false);
    expect(db._store.get("users/grace-user-1")?.exists).toBe(false);
    expect(deleteAuthAccount).toHaveBeenCalledWith(UID);
    // No orphaned apparently-valid certifications survive.
    expect((await resolveCertificationState("RKL-AAAAAAAAAAAA")).status).not.toBe("valid");
    expect((await resolveCertificationState("RKL-BBBBBBBBBBBB")).status).not.toBe("valid");
  });

  it("skips accounts still inside grace and is a no-op on repeat runs", async () => {
    seedUser("active");
    await requestAccountDeletion(UID, { nowMs: NOW }); // 30 days left
    expect(await listAccountsDueForDeletion({ nowMs: NOW })).toEqual([]);

    const first = await cronPOST(
      authedReq("/api/cron/account-cleanup", {}, { authorization: `Bearer ${"a".repeat(64)}` })
    );
    expect(((await first.json()) as { processed: number }).processed).toBe(0);
    expect(db._store.get(`users/${UID}`)?.exists).toBe(true);
    expect(deleteAuthAccount).not.toHaveBeenCalled();
  });

  it("auth failure keeps the profile and retries to completion", async () => {
    seedUser("active");
    seedOwnedAudit("RKL-CCCCCCCCCCCC");
    await requestAccountDeletion(UID, { nowMs: NOW - 31 * DAY });

    deleteAuthAccount.mockRejectedValueOnce(new Error("transient auth backend error"));
    const first = await permanentlyDeleteAccount(UID);
    expect(first).toMatchObject({ complete: false, stage: "AUTH" });
    // Profile retained → still discoverable → retry succeeds.
    expect(db._store.get(`users/${UID}`)?.exists).toBe(true);

    deleteAuthAccount.mockResolvedValue(true);
    const second = await permanentlyDeleteAccount(UID);
    expect(second.complete).toBe(true);
    expect(db._store.get(`users/${UID}`)?.exists).toBe(false);
  });

  it("blob failure is recorded as a recoverable task and never blocks completion", async () => {
    seedUser("active");
    const userDoc = db._store.get(`users/${UID}`)!;
    (userDoc.data as Record<string, unknown>).photoPath = "avatars/grace/1.png";
    await requestAccountDeletion(UID, { nowMs: NOW - 31 * DAY });

    const { del } = await import("@vercel/blob");
    vi.mocked(del).mockRejectedValueOnce(new Error("blob down"));
    const result = await permanentlyDeleteAccount(UID);
    expect(result.complete).toBe(true);
    expect(db._store.get(`cleanupQueue/${UID}:photo-blob`)?.exists).toBe(true);
  });

  it("a deleted private audit can never become a public certificate", async () => {
    seedUser("active");
    seedOwnedAudit("RKL-DDDDDDDDDDDD");
    const auditDoc = db._store.get("audits/RKL-DDDDDDDDDDDD")!;
    auditDoc.data!.visibility = "private";
    await reconcileCertificationForAudit("RKL-DDDDDDDDDDDD");
    await requestAccountDeletion(UID, { nowMs: NOW - 31 * DAY });
    await permanentlyDeleteAccount(UID);
    expect((await resolveCertificationState("RKL-DDDDDDDDDDDD")).status).not.toBe("valid");
  });

  it("incomplete audit passes stay retryable", async () => {
    seedUser("active");
    seedOwnedAudit("RKL-EEEEEEEEEEEE");
    await requestAccountDeletion(UID, { nowMs: NOW - 31 * DAY });
    // Force an incomplete pass via a zero batch cap (dry-run semantics).
    const partial = await deleteOwnedAudits(UID, { maxBatches: 0 });
    expect(partial.complete).toBe(false);
    expect(db._store.get("audits/RKL-EEEEEEEEEEEE")?.exists).toBe(true);
    // Full pass finishes.
    const full = await deleteOwnedAudits(UID);
    expect(full).toMatchObject({ deleted: 1, complete: true });
  });
});
