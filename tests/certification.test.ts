import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Rankly certification — eligibility rule, persistence integrity, and
 * verification. Uses an in-memory fake Firestore (same pattern as
 * firestore-repo.test.ts).
 *
 * Canonical rule under test: overallScore > 95 (strict, no rounding).
 */

let db = makeFakeFirestore();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => db,
}));

import { makeFakeFirestore } from "./helpers/fake-firestore";
import { isRanklyCertified } from "@/lib/certification/eligibility";
import { isRanklyCertified as pdfIsRanklyCertified } from "@/lib/pdf/generate-pdf";
import {
  reconcileCertificationForAudit,
  getVerifiedCertification,
  leaderboardDocIdForDomain,
} from "@/lib/certification/records";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import type { SeoAuditReport } from "@/types/audit";

const NOW = Date.now();
const ID1 = "RKL-AAAABBBBCCCC";
const ID2 = "RKL-DDDDEEEEFFFF";
const ID3 = "RKL-111122223333";
const DOMAIN = "example.com";

function storedReport(overrides: Partial<SeoAuditReport> = {}): SeoAuditReport {
  return {
    ...DEMO_AUDIT,
    id: ID1,
    domain: DOMAIN,
    url: `https://${DOMAIN}/`,
    overallScore: 98,
    pillars: {
      seo: { ...DEMO_AUDIT.pillars.seo, score: 99 },
      aeo: { ...DEMO_AUDIT.pillars.aeo, score: 97 },
      geo: { ...DEMO_AUDIT.pillars.geo, score: 98 },
    },
    auditConfidence: { percent: 100, htmlFetched: true, robotsChecked: true, sitemapChecked: true, structuredDataParsed: true, notes: [] },
    ...overrides,
  } as SeoAuditReport;
}

function seedAudit(
  id: string,
  opts: {
    score?: number;
    visibility?: "public" | "private";
    createdAtMs?: number;
    expiresAtMs?: number | null;
    domain?: string;
  } = {}
) {
  const report = storedReport({
    id,
    domain: opts.domain ?? DOMAIN,
    url: `https://${opts.domain ?? DOMAIN}/`,
    overallScore: opts.score ?? 98,
  });
  const doc: Record<string, unknown> = {
    auditId: id,
    reportData: JSON.parse(JSON.stringify(report)),
    userId: null,
    visibility: opts.visibility ?? "public",
    createdAt: new Date(opts.createdAtMs ?? NOW),
    updatedAt: new Date(opts.createdAtMs ?? NOW),
  };
  if (opts.expiresAtMs !== undefined && opts.expiresAtMs !== null) {
    doc.expiresAt = new Date(opts.expiresAtMs);
  }
  db._store.set(`audits/${id}`, { exists: true, data: doc });
}

beforeEach(() => {
  db = makeFakeFirestore();
});

/** Live document data, or undefined when absent/deleted (fake keeps tombstones). */
function liveDoc(key: string): Record<string, unknown> | undefined {
  const rec = db._store.get(key);
  return rec && rec.exists ? rec.data : undefined;
}

function expectGone(key: string) {
  expect(liveDoc(key), `expected ${key} to be absent`).toBeUndefined();
}

function liveKeys(prefix: string): string[] {
  return [...db._store.entries()]
    .filter(([k, v]) => k.startsWith(prefix) && v.exists)
    .map(([k]) => k);
}

describe("certification eligibility rule (overallScore > 95, strict)", () => {
  it.each([
    [96, true],
    [95.1, true],
    [99, true],
    [99.9, true],
    [100, true],
    [95, false],
    [94.9, false],
    [90, false],
    [0, false],
  ])("score %s → certified=%s", (score, expected) => {
    expect(isRanklyCertified({ overallScore: score })).toBe(expected);
  });

  it("rounding can never manufacture certification", () => {
    // 94.96 displays as 95 when rounded, yet it does not exceed 95.
    expect(Math.round(94.96)).toBe(95);
    expect(isRanklyCertified({ overallScore: 94.96 })).toBe(false);
    // 95.04 genuinely exceeds 95, so it certifies on its raw value.
    expect(isRanklyCertified({ overallScore: 95.04 })).toBe(true);
  });

  it("rejects non-numeric and non-finite scores", () => {
    expect(isRanklyCertified({ overallScore: NaN })).toBe(false);
    expect(isRanklyCertified({ overallScore: Infinity })).toBe(false);
    expect(isRanklyCertified({} as { overallScore: number })).toBe(false);
    expect(isRanklyCertified(null as never)).toBe(false);
  });

  it("PDF uses the exact same shared helper (no duplicated rule)", () => {
    for (const score of [94.9, 95, 95.1, 96, 99, 99.9, 100]) {
      expect(pdfIsRanklyCertified({ overallScore: score }), `score ${score}`).toBe(
        isRanklyCertified({ overallScore: score })
      );
    }
  });
});

describe("certification persistence integrity", () => {
  it("a qualifying public audit creates one certification + one leaderboard row with safe fields only", async () => {
    seedAudit(ID1, { score: 98 });
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("certified");

    const cert = db._store.get(`certifications/${ID1}`)!.data!;
    expect(cert).toMatchObject({
      domain: DOMAIN, auditId: ID1, overallScore: 98,
      seoScore: 99, aeoScore: 97, geoScore: 98, confidencePercent: 100,
      status: "certified", verificationVersion: "1",
    });
    // No PII, tokens, findings, or report contents in the public record.
    for (const forbidden of ["userId", "email", "reportData", "checks", "token", "secret", "guestId"]) {
      expect(cert, `leaked field: ${forbidden}`).not.toHaveProperty(forbidden);
    }

    const lb = db._store.get(`leaderboard/${DOMAIN}`)!.data!;
    expect(lb).toMatchObject({ domain: DOMAIN, auditId: ID1, overallScore: 98, status: "certified" });
    expect(lb).not.toHaveProperty("userId");
  });

  it("eligibility derives from the STORED audit — caller-supplied scores cannot certify", async () => {
    // Stored score is 90; reconcile takes only the audit ID, so there is no
    // channel for a client to inject "score": 98.
    seedAudit(ID1, { score: 90 });
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("left-unchanged");
    expectGone(`certifications/${ID1}`);
    expectGone(`leaderboard/${DOMAIN}`);
  });

  it("reprocessing the same audit is idempotent (no duplicates, stable values)", async () => {
    seedAudit(ID1, { score: 98 });
    await reconcileCertificationForAudit(ID1);
    const firstCert = { ...db._store.get(`certifications/${ID1}`)!.data! };
    const firstLb = { ...db._store.get(`leaderboard/${DOMAIN}`)!.data! };
    await reconcileCertificationForAudit(ID1);
    await reconcileCertificationForAudit(ID1);
    expect(db._store.get(`certifications/${ID1}`)!.data!).toEqual(firstCert);
    expect(db._store.get(`leaderboard/${DOMAIN}`)!.data!).toEqual(firstLb);
    expect(liveKeys("certifications/")).toHaveLength(1);
    expect(liveKeys("leaderboard/")).toHaveLength(1);
  });

  it("concurrent duplicate processing converges on single documents", async () => {
    seedAudit(ID1, { score: 98 });
    await Promise.all([
      reconcileCertificationForAudit(ID1),
      reconcileCertificationForAudit(ID1),
      reconcileCertificationForAudit(ID1),
    ]);
    expect(liveKeys("certifications/")).toHaveLength(1);
    expect(liveKeys("leaderboard/")).toHaveLength(1);
    expect(db._store.get(`leaderboard/${DOMAIN}`)!.data!).toMatchObject({ auditId: ID1 });
  });

  it("a newer qualifying audit updates the row and supersedes the old certification", async () => {
    seedAudit(ID1, { score: 96, createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);
    seedAudit(ID2, { score: 99, createdAtMs: NOW + 1000 });
    const res = await reconcileCertificationForAudit(ID2);
    expect(res.action).toBe("certified");
    expect(db._store.get(`leaderboard/${DOMAIN}`)!.data!).toMatchObject({ auditId: ID2, overallScore: 99 });
    expect(db._store.get(`certifications/${ID1}`)!.data!.status).toBe("superseded");
    expect(db._store.get(`certifications/${ID2}`)!.data!.status).toBe("certified");
  });

  it("an older qualifying audit never clobbers the current entry", async () => {
    seedAudit(ID2, { score: 99, createdAtMs: NOW + 1000 });
    await reconcileCertificationForAudit(ID2);
    seedAudit(ID1, { score: 97, createdAtMs: NOW });
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("left-unchanged");
    expect(db._store.get(`leaderboard/${DOMAIN}`)!.data!).toMatchObject({ auditId: ID2 });
    expectGone(`certifications/${ID1}`);
  });

  it("a newer failing audit invalidates the current certification (delete row + supersede)", async () => {
    seedAudit(ID1, { score: 98, createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);
    seedAudit(ID3, { score: 90, createdAtMs: NOW + 1000 });
    const res = await reconcileCertificationForAudit(ID3);
    expect(res.action).toBe("invalidated");
    expectGone(`leaderboard/${DOMAIN}`);
    expect(db._store.get(`certifications/${ID1}`)!.data!.status).toBe("superseded");
    expectGone(`certifications/${ID3}`);
  });

  it("an older failing audit does not disturb a newer certification", async () => {
    seedAudit(ID1, { score: 98, createdAtMs: NOW + 1000 });
    await reconcileCertificationForAudit(ID1);
    seedAudit(ID3, { score: 80, createdAtMs: NOW });
    const res = await reconcileCertificationForAudit(ID3);
    expect(res.action).toBe("left-unchanged");
    expect(db._store.get(`leaderboard/${DOMAIN}`)!.data!).toMatchObject({ auditId: ID1 });
    expect(db._store.get(`certifications/${ID1}`)!.data!.status).toBe("certified");
  });

  it("a private qualifying audit never touches certification state", async () => {
    seedAudit(ID1, { score: 98, createdAtMs: NOW, visibility: "public" });
    await reconcileCertificationForAudit(ID1);
    seedAudit(ID2, { score: 99, createdAtMs: NOW + 1000, visibility: "private" });
    const res = await reconcileCertificationForAudit(ID2);
    expect(res.action).toBe("skipped-private");
    expect(db._store.get(`leaderboard/${DOMAIN}`)!.data!).toMatchObject({ auditId: ID1 });
    expectGone(`certifications/${ID2}`);
  });

  it("an expired audit is never certified", async () => {
    seedAudit(ID1, { score: 99, expiresAtMs: NOW - 1000 });
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("skipped-missing");
    expectGone(`certifications/${ID1}`);
    expectGone(`leaderboard/${DOMAIN}`);
  });

  it("a missing audit is a no-op that cleans dangling references", async () => {
    db._store.set(`leaderboard/${DOMAIN}`, {
      exists: true,
      data: { domain: DOMAIN, auditId: ID1, overallScore: 98, status: "certified" },
    });
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("skipped-missing");
    expectGone(`leaderboard/${DOMAIN}`);
  });

  it("leaderboard doc IDs are deterministic per domain", () => {
    expect(leaderboardDocIdForDomain("Example.COM")).toBe("example.com");
    expect(leaderboardDocIdForDomain("")).toBeNull();
    expect(leaderboardDocIdForDomain("a/b")).toBeNull();
  });
});

describe("certificate verification integrity", () => {
  it("resolves by audit ID and by domain", async () => {
    seedAudit(ID1, { score: 98, createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);
    const byId = await getVerifiedCertification(ID1);
    const byDomain = await getVerifiedCertification(DOMAIN);
    expect(byId).toMatchObject({ auditId: ID1, domain: DOMAIN, overallScore: 98, status: "certified" });
    expect(byDomain).toMatchObject({ auditId: ID1, domain: DOMAIN, overallScore: 98, status: "certified" });
    expect(byId).not.toHaveProperty("reportData");
    expect(byId).not.toHaveProperty("userId");
  });

  it("rejects expired, private, superseded, version-stale, missing, and tampered records", async () => {
    seedAudit(ID1, { score: 98, createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);

    // Expired underlying audit.
    const doc = db._store.get(`audits/${ID1}`)!;
    const wb = db._store.get(`leaderboard/${DOMAIN}`)!;
    expect(await getVerifiedCertification(ID1)).not.toBeNull();

    doc.data!.expiresAt = { toMillis: () => NOW - 1000 };
    expect(await getVerifiedCertification(ID1)).toBeNull();
    delete (doc.data as Record<string, unknown>).expiresAt;

    // Private underlying audit.
    doc.data!.visibility = "private";
    expect(await getVerifiedCertification(ID1)).toBeNull();
    doc.data!.visibility = "public";

    // Superseded certification.
    const cert = db._store.get(`certifications/${ID1}`)!;
    cert.data!.status = "superseded";
    expect(await getVerifiedCertification(ID1)).toBeNull();
    cert.data!.status = "certified";

    // Stale verification version.
    cert.data!.verificationVersion = "0";
    expect(await getVerifiedCertification(ID1)).toBeNull();
    cert.data!.verificationVersion = "1";

    // Tampered stored scores no longer match the authoritative audit.
    cert.data!.overallScore = 97;
    expect(await getVerifiedCertification(ID1)).toBeNull();
    cert.data!.overallScore = 98;

    // Missing audit entirely.
    db._store.delete(`audits/${ID1}`);
    expect(await getVerifiedCertification(ID1)).toBeNull();
    expect(wb).toBeDefined();
  });

  it("returns null for unknown identifiers and garbage input", async () => {
    expect(await getVerifiedCertification("RKL-FFFFFFFFFFFF")).toBeNull();
    expect(await getVerifiedCertification("nosuchdomain.test")).toBeNull();
    expect(await getVerifiedCertification("!!!")).toBeNull();
    expect(await getVerifiedCertification("")).toBeNull();
  });

  it("an audit that no longer qualifies is not presented as certified", async () => {
    seedAudit(ID1, { score: 98, createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);
    expect(await getVerifiedCertification(ID1)).not.toBeNull();
    // Scores in the authoritative audit drop (re-scored/restored older data).
    const doc = db._store.get(`audits/${ID1}`)!;
    (doc.data!.reportData as Record<string, unknown>).overallScore = 90;
    expect(await getVerifiedCertification(ID1)).toBeNull();
  });
});
