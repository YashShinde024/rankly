import { describe, it, expect, beforeEach, vi } from "vitest";
import { FieldValue } from "firebase-admin/firestore";

/**
 * Repository-level regression tests against an in-memory fake Firestore:
 *
 *   TEST 7   profile bio update persists AFTER onboarding completion
 *   TEST 8   profile links update persists AFTER onboarding completion
 *   TEST 14  guest finalization is verified (no silent success)
 *   TEST 15  expired reports are unavailable (read-time expiry authoritative)
 *   plus: viewer-aware domain claim override, My Reports expiry filtering,
 *         guest linking never revives expired reports.
 */

vi.mock("@/lib/firebase/admin", () => ({
  // Lazy reference: getAdminDb is invoked at test runtime, after the shared
  // singleton below is initialized.
  getAdminDb: () => fakeDb,
}));

import { fakeDb } from "./helpers/fake-firestore";
import {
  ensureUserProfile,
  finalizeGuestAudit,
  releaseGuestClaim,
  tryClaimDomainCooldown,
  releaseDomainClaim,
  getAuditFromFirestore,
  getUserAudits,
  linkGuestAudits,
  saveAuditToFirestore,
  RETENTION_POLICY,
  getUserProfileSubset,
  setUserPhoto,
} from "@/lib/firebase/firestore-repo";
import { DEMO_AUDIT } from "../src/lib/demo-data";

const NOW = Date.now();
const ts = (ms: number) => ({ toMillis: () => ms });

function seed(key: string, data: Record<string, unknown>) {
  fakeDb._store.set(key, { exists: true, data });
}

beforeEach(() => {
  fakeDb._store.clear();
  fakeDb._failAllSets(false);
  fakeDb._failNextSets(0);
});

describe("profile photo source-of-truth", () => {
  it("never stores a provider photo — new profiles start with initials", async () => {
    await ensureUserProfile({ uid: "photo-new", displayName: null, email: null, photoURL: "https://google.test/a.png", provider: "google.com" });
    const d = fakeDb._store.get("users/photo-new")!.data!;
    expect(d.photoURL).toBeNull();
    expect(d.photoSource ?? null).toBeNull();
    const profile = await getUserProfileSubset("photo-new");
    expect(profile).toMatchObject({ photoURL: null, photoSource: null });
  });

  it("never overwrites a Rankly-managed custom photo during a later auth sync", async () => {
    seed("users/photo-custom", { uid: "photo-custom", photoURL: "/api/profile-photo/photo-custom?v=old", photoPath: "avatars/photo-custom/old.png", photoSource: "custom" });
    await ensureUserProfile({ uid: "photo-custom", displayName: null, email: null, photoURL: "https://google.test/new.png", provider: "google.com" }, { markLogin: true });
    const d = fakeDb._store.get("users/photo-custom")!.data!;
    expect(d.photoURL).toBe("/api/profile-photo/photo-custom?v=old");
    expect(d.photoSource).toBe("custom");
  });

  it("persists intentional removal so provider metadata is not restored on sync", async () => {
    seed("users/photo-removed", { uid: "photo-removed", photoURL: "/api/profile-photo/photo-removed?v=old", photoPath: "avatars/photo-removed/old.png", photoSource: "custom" });
    await setUserPhoto("photo-removed", null);
    await ensureUserProfile({ uid: "photo-removed", displayName: null, email: null, photoURL: "https://google.test/a.png", provider: "google.com" }, { markLogin: true });
    const profile = await getUserProfileSubset("photo-removed");
    expect(profile).toMatchObject({ photoURL: null, photoSource: "removed" });
  });

  it("marks replacement as custom and exposes its new source", async () => {
    seed("users/photo-replace", { uid: "photo-replace" });
    await setUserPhoto("photo-replace", { url: "/api/profile-photo/photo-replace?v=new", path: "avatars/photo-replace/new.png" });
    const profile = await getUserProfileSubset("photo-replace");
    expect(profile).toMatchObject({ photoURL: "/api/profile-photo/photo-replace?v=new", photoSource: "custom" });
  });
});

describe("ensureUserProfile — post-onboarding updates (TEST 7/8)", () => {
  it("TEST 7: bio persists after onboarding is completed", async () => {
    seed("users/u1", {
      uid: "u1",
      email: "u1@example.com",
      nickname: "OldNick",
      onboardingCompleted: true,
      plan: "free",
    });

    await ensureUserProfile(
      { uid: "u1", displayName: null, email: "u1@example.com", photoURL: null, provider: "password" },
      { bio: "Freshly updated bio" }
    );

    const d = fakeDb._store.get("users/u1")!.data!;
    expect(d.bio).toBe("Freshly updated bio");
    expect(d.onboardingCompleted).toBe(true); // never regresses
    expect(d.nickname).toBe("OldNick"); // untouched unless requested
  });

  it("empty bio explicitly clears the stored bio", async () => {
    seed("users/u1", { uid: "u1", onboardingCompleted: true, bio: "old bio" });
    await ensureUserProfile(
      { uid: "u1", displayName: null, email: null, photoURL: null, provider: "password" },
      { bio: "" }
    );
    const d = fakeDb._store.get("users/u1")!.data!;
    expect(d.bio === undefined || FieldValue.delete().isEqual(d.bio as never)).toBe(true);
  });

  it("TEST 8: links persist after onboarding completion; empty links clear them", async () => {
    seed("users/u1", {
      uid: "u1",
      onboardingCompleted: true,
      links: { github: "https://github.com/old", linkedin: "https://linkedin.com/in/old" },
    });

    await ensureUserProfile(
      { uid: "u1", displayName: null, email: null, photoURL: null, provider: "password" },
      { links: { github: "https://github.com/new" } }
    );
    let d = fakeDb._store.get("users/u1")!.data!;
    expect(d.links).toEqual({ github: "https://github.com/new" });

    await ensureUserProfile(
      { uid: "u1", displayName: null, email: null, photoURL: null, provider: "password" },
      { links: {} }
    );
    d = fakeDb._store.get("users/u1")!.data!;
    expect(d.links === undefined || FieldValue.delete().isEqual(d.links as never)).toBe(true);
  });

  it("post-onboarding syncs never regress onboarding state or write wizard drafts", async () => {
    seed("users/u1", { uid: "u1", onboardingCompleted: true, onboardingStep: 5 });
    await ensureUserProfile(
      { uid: "u1", displayName: null, email: null, photoURL: null, provider: "password" },
      { bio: "x", onboarding: { websiteType: "saas" }, onboardingStep: 2 }
    );
    const d = fakeDb._store.get("users/u1")!.data!;
    expect(d.onboardingCompleted).toBe(true);
    expect(d.onboardingStep).toBe(5);
    expect(d.onboarding).toBeUndefined();
  });

  it("bio/links also persist on the normal (not-yet-completed) path", async () => {
    seed("users/u2", { uid: "u2", onboardingCompleted: false });
    await ensureUserProfile(
      { uid: "u2", displayName: null, email: null, photoURL: null, provider: "password" },
      { bio: "pre-onboarding bio", links: { x: "https://x.com/handle" } }
    );
    const d = fakeDb._store.get("users/u2")!.data!;
    expect(d.bio).toBe("pre-onboarding bio");
    expect(d.links).toEqual({ x: "https://x.com/handle" });
  });
});

describe("finalizeGuestAudit — verified consumption (TEST 13/14)", () => {
  it("returns true and records auditUsed after a verified write", async () => {
    seed("guests/g1", { pendingClaim: true, auditUsed: false, pendingSince: ts(NOW) });
    const ok = await finalizeGuestAudit("g1", "RKL-AA11BB22CC33");
    expect(ok).toBe(true);
    const d = fakeDb._store.get("guests/g1")!.data!;
    expect(d.auditUsed).toBe(true);
    expect(d.pendingClaim).toBe(false);
    expect(d.auditId).toBe("RKL-AA11BB22CC33");
  });

  it("recovers from a transient write failure via retry", async () => {
    seed("guests/g2", { pendingClaim: true, auditUsed: false });
    fakeDb._failNextSets(1);
    const ok = await finalizeGuestAudit("g2", "RKL-AA11BB22CC34");
    expect(ok).toBe(true);
    expect(fakeDb._store.get("guests/g2")!.data!.auditUsed).toBe(true);
  });

  it("returns FALSE when consumption can never be verified (no silent success)", async () => {
    seed("guests/g3", { pendingClaim: true, auditUsed: false });
    fakeDb._failAllSets(true);
    const ok = await finalizeGuestAudit("g3", "RKL-AA11BB22CC35");
    expect(ok).toBe(false);
  });
});

describe("tryClaimDomainCooldown — viewer-aware reuse (TEST 1/2/3 server core)", () => {
  const recentAudit = {
    reportData: DEMO_AUDIT,
    userId: null,
    visibility: "public",
    createdAt: ts(NOW - 3600_000),
  };

  it("reuses a public report inside the cooldown", async () => {
    seed("domains/example.com", { latestAuditId: "RKL-PUB12345678", lastAuditAt: ts(NOW - 3600_000), pendingClaim: false });
    seed("audits/RKL-PUB12345678", recentAudit);

    const result = await tryClaimDomainCooldown("example.com", { viewerUid: null });
    expect(result).toEqual({ claimed: false, existingAuditId: "RKL-PUB12345678" });
  });

  it("allows a fresh claim for an allowlisted-domain cooldown bypass", async () => {
    seed("domains/nyxen.in", { latestAuditId: "RKL-PUB12345678", lastAuditAt: ts(NOW - 3600_000), pendingClaim: false });
    seed("audits/RKL-PUB12345678", recentAudit);

    const result = await tryClaimDomainCooldown("nyxen.in", { viewerUid: null, bypassCooldown: true });
    expect(result.claimed).toBe(true);
  });

  it("keeps a fresh pending claim locked even when cooldown bypass is enabled", async () => {
    seed("domains/nyxen.in", { lastAuditAt: ts(NOW - 1000), pendingClaim: true, pendingSince: ts(NOW) });

    const result = await tryClaimDomainCooldown("nyxen.in", { viewerUid: null, bypassCooldown: true });
    expect(result).toEqual({ claimed: false, existingAuditId: null });
  });

  it("overrides the cooldown when the existing report is another user's private report", async () => {
    seed("domains/example.com", { latestAuditId: "RKL-PRV12345678", lastAuditAt: ts(NOW - 3600_000) });
    seed("audits/RKL-PRV12345678", { ...recentAudit, visibility: "private", userId: "victim-uid" });

    const result = await tryClaimDomainCooldown("example.com", { viewerUid: "requester-uid" });
    expect(result.claimed).toBe(true);
  });

  it("serves a private report to its verified owner", async () => {
    seed("domains/example.com", { latestAuditId: "RKL-OWN12345678", lastAuditAt: ts(NOW - 3600_000) });
    seed("audits/RKL-OWN12345678", { ...recentAudit, visibility: "private", userId: "owner-uid" });

    const result = await tryClaimDomainCooldown("example.com", { viewerUid: "owner-uid" });
    expect(result).toEqual({ claimed: false, existingAuditId: "RKL-OWN12345678" });
  });

  it("overrides an expired guest report inside the cooldown window", async () => {
    seed("domains/example.com", { latestAuditId: "RKL-EXP12345678", lastAuditAt: ts(NOW - 3600_000) });
    seed("audits/RKL-EXP12345678", {
      ...recentAudit,
      userId: null,
      expiresAt: ts(NOW - 1000), // expired
    });

    const result = await tryClaimDomainCooldown("example.com", { viewerUid: null });
    expect(result.claimed).toBe(true);
  });

  it("recovers a dangling latestAuditId reference", async () => {
    seed("domains/example.com", { latestAuditId: "RKL-GONE12345678", lastAuditAt: ts(NOW - 3600_000) });
    // audits/RKL-GONE12345678 intentionally missing

    const result = await tryClaimDomainCooldown("example.com", { viewerUid: null });
    expect(result.claimed).toBe(true);
  });

  it("treats a fresh concurrent pending claim as AUDIT_IN_PROGRESS", async () => {
    seed("domains/example.com", { lastAuditAt: ts(NOW - 3600_000), pendingClaim: true, pendingSince: ts(NOW) });

    const result = await tryClaimDomainCooldown("example.com", { viewerUid: null });
    expect(result).toEqual({ claimed: false, existingAuditId: null });
  });

  it("releaseDomainClaim restores the previous cooldown state", async () => {
    await releaseDomainClaim("example.com", { latestAuditId: "RKL-PREV12345678", lastAuditAtMs: NOW - 3600_000 });
    const d = fakeDb._store.get("domains/example.com")!.data!;
    expect(d.latestAuditId).toBe("RKL-PREV12345678");
    expect(d.pendingClaim).toBe(false);
  });
});

describe("getAuditFromFirestore — read-time expiry (TEST 15)", () => {
  it("expired guest report is unavailable", async () => {
    seed("audits/RKL-EXP12345679", {
      reportData: DEMO_AUDIT,
      userId: null,
      visibility: "public",
      createdAt: ts(NOW - 8 * 24 * 3600_000),
      expiresAt: ts(NOW - 1000),
    });
    expect(await getAuditFromFirestore("RKL-EXP12345679")).toBeNull();
  });

  it("unexpired guest report is served with authoritative createdAt", async () => {
    const createdMs = NOW - 3600_000;
    seed("audits/RKL-GOOD12345678", {
      reportData: DEMO_AUDIT,
      userId: null,
      visibility: "public",
      createdAt: ts(createdMs),
      expiresAt: ts(NOW + 6 * 24 * 3600_000),
    });
    const rec = await getAuditFromFirestore("RKL-GOOD12345678");
    expect(rec).not.toBeNull();
    expect(rec!.createdAtMs).toBe(createdMs);
  });

  it("authenticated report without expiresAt is served (guest-only retention default)", async () => {
    expect(RETENTION_POLICY).toBe("guest-7d");
    seed("audits/RKL-USER12345678", {
      reportData: DEMO_AUDIT,
      userId: "u1",
      visibility: "private",
      createdAt: ts(NOW - 30 * 24 * 3600_000), // a month old — still valid
    });
    const rec = await getAuditFromFirestore("RKL-USER12345678");
    expect(rec).not.toBeNull();
  });

  it("saveAuditToFirestore stamps expiry per the active retention policy", async () => {
    await saveAuditToFirestore(
      { ...DEMO_AUDIT, id: "RKL-SAVE12345678" },
      { userId: null, guestId: "g1", visibility: "public", websiteType: "saas", analysisType: "all" }
    );
    const d = fakeDb._store.get("audits/RKL-SAVE12345678")!.data!;
    // The fake now emulates Firestore's storage encoding: Dates are stored as
    // Timestamp-like values ({toMillis}); the repo's readers accept both.
    const expiresMs = (d.expiresAt as { toMillis?: () => number }).toMillis?.();
    expect(typeof expiresMs).toBe("number");
    expect(expiresMs!).toBeGreaterThan(NOW);
    expect(d.retention).toBe("guest-7d");

    await saveAuditToFirestore(
      { ...DEMO_AUDIT, id: "RKL-SAVEUSER678" },
      { userId: "u1", guestId: null, visibility: "private", websiteType: "saas", analysisType: "all" }
    );
    const du = fakeDb._store.get("audits/RKL-SAVEUSER678")!.data!;
    expect(du.expiresAt).toBeUndefined(); // authenticated reports never expire under guest-7d
  });

  it("refuses to overwrite an existing audit when an ID collision occurs", async () => {
    seed("audits/RKL-COLLIDE1234", {
      auditId: "RKL-COLLIDE1234",
      userId: "owner-a",
      visibility: "private",
      reportData: { sentinel: "original" },
    });

    await expect(
      saveAuditToFirestore(
        { ...DEMO_AUDIT, id: "RKL-COLLIDE1234" },
        { userId: "owner-b", visibility: "private", websiteType: "saas", analysisType: "all" }
      )
    ).rejects.toThrow("already exists");

    expect(fakeDb._store.get("audits/RKL-COLLIDE1234")!.data).toMatchObject({
      userId: "owner-a",
      visibility: "private",
      reportData: { sentinel: "original" },
    });
  });
});

describe("getUserAudits / linkGuestAudits — expiry-aware listing & linking", () => {
  it("My Reports excludes expired reports", async () => {
    seed("audits/RKL-KEEP12345678", {
      auditId: "RKL-KEEP12345678",
      hostname: "keep.com",
      userId: "u1",
      scores: { overall: 80, seo: 80, aeo: 80, geo: 80 },
      createdAt: ts(NOW - 1000),
    });
    seed("audits/RKL-GONE12345678", {
      auditId: "RKL-GONE12345678",
      hostname: "gone.com",
      userId: "u1",
      scores: { overall: 70, seo: 70, aeo: 70, geo: 70 },
      createdAt: ts(NOW - 2000),
      expiresAt: ts(NOW - 100), // expired
    });

    const rows = await getUserAudits("u1");
    expect(rows.map((r) => r.auditId)).toEqual(["RKL-KEEP12345678"]);
  });

  it("My Reports orders server-side, newest first (no arbitrary first page)", async () => {
    // Seeded deliberately OUT of order — Firestore's orderBy(createdAt desc)
    // must determine the sequence, never insertion order.
    seed("audits/RKL-OLDEST1234567", {
      auditId: "RKL-OLDEST1234567",
      hostname: "old.com",
      userId: "u2",
      scores: { overall: 50, seo: 50, aeo: 50, geo: 50 },
      createdAt: ts(NOW - 9000),
    });
    seed("audits/RKL-NEWEST1234567", {
      auditId: "RKL-NEWEST1234567",
      hostname: "new.com",
      userId: "u2",
      scores: { overall: 90, seo: 90, aeo: 90, geo: 90 },
      createdAt: ts(NOW - 1000),
    });
    seed("audits/RKL-MIDDLE1234567", {
      auditId: "RKL-MIDDLE1234567",
      hostname: "mid.com",
      userId: "u2",
      scores: { overall: 70, seo: 70, aeo: 70, geo: 70 },
      createdAt: ts(NOW - 5000),
    });

    const rows = await getUserAudits("u2");
    expect(rows.map((r) => r.auditId)).toEqual([
      "RKL-NEWEST1234567",
      "RKL-MIDDLE1234567",
      "RKL-OLDEST1234567",
    ]);
  });

  it("guest linking never revives expired guest reports", async () => {
    seed("audits/RKL-FRESH1234567", {
      auditId: "RKL-FRESH1234567",
      guestId: "g9",
      userId: null,
      expiresAt: ts(NOW + 24 * 3600_000),
    });
    seed("audits/RKL-STALE1234567", {
      auditId: "RKL-STALE1234567",
      guestId: "g9",
      userId: null,
      expiresAt: ts(NOW - 1000),
    });

    const linked = await linkGuestAudits("g9", "u1");
    expect(linked).toBe(1);
    expect(fakeDb._store.get("audits/RKL-FRESH1234567")!.data!.userId).toBe("u1");
    expect(fakeDb._store.get("audits/RKL-STALE1234567")!.data!.userId).toBeNull();
  });

  it("guest linking reports linked audit IDs for derived-state refresh", async () => {
    seed("audits/RKL-LINK11234567", {
      auditId: "RKL-LINK11234567",
      guestId: "g8",
      userId: null,
      expiresAt: ts(NOW + 24 * 3600_000),
    });
    const seen: string[] = [];
    const linked = await linkGuestAudits("g8", "u1", {
      onLinked: (id) => {
        seen.push(id);
      },
    });
    expect(linked).toBe(1);
    expect(seen).toEqual(["RKL-LINK11234567"]);
  });
});

describe("claim ownership after stale recovery", () => {
  it("cannot finalize or release a guest claim recovered by another worker", async () => {
    seed("guests/g4", {
      pendingClaim: true,
      auditUsed: false,
      claimId: "new-worker",
      pendingSince: ts(NOW),
    });

    await expect(finalizeGuestAudit("g4", "RKL-AA11BB22CC36", "old-worker")).resolves.toBe(false);
    await releaseGuestClaim("g4", "old-worker");

    expect(fakeDb._store.get("guests/g4")!.data).toMatchObject({
      pendingClaim: true,
      auditUsed: false,
      claimId: "new-worker",
    });
  });

  it("does not let a stale worker release a newer domain claim", async () => {
    seed("domains/example.com", {
      hostname: "example.com",
      latestAuditId: null,
      pendingClaim: true,
      pendingSince: ts(NOW),
      claimId: "new-worker",
      pendingAuditId: "RKL-NEW123456789",
    });

    await releaseDomainClaim("example.com", null, "old-worker");

    expect(fakeDb._store.get("domains/example.com")!.data).toMatchObject({
      pendingClaim: true,
      claimId: "new-worker",
      pendingAuditId: "RKL-NEW123456789",
    });
  });

  it("does not let a stale worker persist an audit against a newer domain claim", async () => {
    seed("domains/example.com", {
      hostname: "example.com",
      latestAuditId: null,
      pendingClaim: true,
      pendingSince: ts(NOW),
      claimId: "new-worker",
    });

    await expect(
      saveAuditToFirestore(
        { ...DEMO_AUDIT, id: "RKL-STALE1234567" },
        {
          userId: null,
          guestId: "g1",
          visibility: "public",
          websiteType: "saas",
          analysisType: "all",
          domainAudit: { hostname: "example.com", when: new Date(), claimId: "old-worker" },
        }
      )
    ).rejects.toThrow("DOMAIN_CLAIM_LOST");

    expect(fakeDb._store.get("audits/RKL-STALE1234567")?.exists).not.toBe(true);
    expect(fakeDb._store.get("domains/example.com")!.data).toMatchObject({ claimId: "new-worker" });
  });
});
