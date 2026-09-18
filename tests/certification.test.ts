import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Rankly certification — eligibility rule, persistence integrity, and
 * verification. Uses an in-memory fake Firestore (same pattern as
 * firestore-repo.test.ts).
 *
 * Canonical policy under test (rubric v3): ALL gates must pass —
 * overall >= 97, every pillar >= 97, confidence >= 95, zero critical
 * findings, zero high-severity findings, no active ceiling, and the
 * current scoreVersion. Exact comparisons; no rounding.
 */

let db = makeFakeFirestore();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => db,
}));

import { makeFakeFirestore } from "./helpers/fake-firestore";
import {
  isRanklyCertified,
  evaluateCertificationEligibility,
  CERTIFICATION_MIN_OVERALL,
  CERTIFICATION_MIN_PILLAR,
  CERTIFICATION_MIN_CONFIDENCE,
  CERTIFICATION_VERIFICATION_VERSION,
} from "@/lib/certification/eligibility";
import { isRanklyCertified as pdfIsRanklyCertified } from "@/lib/pdf/generate-pdf";
import {
  reconcileCertificationForAudit,
  reconcileUserAudits,
  getVerifiedCertification,
  verifiedSiteDocIdForDomain,
  certificateIdForAudit,
} from "@/lib/certification/records";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import type { SeoAuditReport } from "@/types/audit";

const NOW = Date.now();
const ID1 = "RKL-AAAABBBBCCCC";
const ID2 = "RKL-DDDDEEEEFFFF";
const ID3 = "RKL-111122223333";
const DOMAIN = "example.com";

const CLEAN_CHECKS = (DEMO_AUDIT.checks ?? []).map((c) => ({ ...c, status: "pass" as const, severity: "info" as const }));

/** A fully gate-passing baseline report — tests override single gates. */
function storedReport(overrides: Partial<SeoAuditReport> = {}): SeoAuditReport {
  return {
    ...DEMO_AUDIT,
    id: ID1,
    domain: DOMAIN,
    url: `https://${DOMAIN}/`,
    overallScore: 99,
    scoreVersion: "3",
    scoreCeilings: [],
    auditConfidence: { percent: 100, htmlFetched: true, robotsChecked: true, sitemapChecked: true, structuredDataParsed: true, notes: [] },
    checks: CLEAN_CHECKS,
    pillars: {
      seo: { ...DEMO_AUDIT.pillars.seo, score: 99 },
      aeo: { ...DEMO_AUDIT.pillars.aeo, score: 99 },
      geo: { ...DEMO_AUDIT.pillars.geo, score: 99 },
    },
    ...overrides,
  } as SeoAuditReport;
}

function seedAudit(
  id: string,
  opts: {
    report?: Partial<SeoAuditReport>;
    visibility?: "public" | "private";
    createdAtMs?: number;
    expiresAtMs?: number | null;
    domain?: string;
    userId?: string | null;
  } = {}
) {
  const report = storedReport({
    id,
    domain: opts.domain ?? DOMAIN,
    url: `https://${opts.domain ?? DOMAIN}/`,
    ...opts.report,
  });
  const userId = opts.userId !== undefined ? opts.userId : "user-seed-123";
  const doc: Record<string, unknown> = {
    auditId: id,
    reportData: JSON.parse(JSON.stringify(report)),
    userId,
    visibility: opts.visibility ?? "public",
    createdAt: new Date(opts.createdAtMs ?? NOW),
    updatedAt: new Date(opts.createdAtMs ?? NOW),
  };
  const expiry = opts.expiresAtMs !== undefined
    ? opts.expiresAtMs
    : (userId ? null : NOW + 7 * 24 * 60 * 60 * 1000);
  if (expiry !== null) {
    doc.expiresAt = new Date(expiry);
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

describe("certification eligibility (rubric v3 multi-gate)", () => {
  it.each([
    [100, true],
    [99.9, true],
    [99, true],
    [98, true],
    [97, true],
    [96.9, false],
    [96, false],
    [95, false],
    [90, false],
    [0, false],
  ])("overall %s → certified=%s (other gates passing)", (score, expected) => {
    const report = storedReport({ overallScore: score });
    expect(isRanklyCertified(report)).toBe(expected);
  });

  it("constants are the documented v3 values", () => {
    expect(CERTIFICATION_MIN_OVERALL).toBe(97);
    expect(CERTIFICATION_MIN_PILLAR).toBe(97);
    expect(CERTIFICATION_MIN_CONFIDENCE).toBe(95);
    expect(CERTIFICATION_VERIFICATION_VERSION).toBe("3");
  });

  it("no rounding exploits: 96.99 fails, 97 exactly passes", () => {
    expect(isRanklyCertified(storedReport({ overallScore: 96.99 }))).toBe(false);
    expect(isRanklyCertified(storedReport({ overallScore: 97 }))).toBe(true);
  });

  it("explicit threshold regressions (96 not certified, 97 certified, 98 certified, 100 certified)", () => {
    expect(isRanklyCertified(storedReport({ overallScore: 96 }))).toBe(false);
    expect(isRanklyCertified(storedReport({ overallScore: 97 }))).toBe(true);
    expect(isRanklyCertified(storedReport({ overallScore: 98 }))).toBe(true);
    expect(isRanklyCertified(storedReport({ overallScore: 100 }))).toBe(true);
  });

  it("overall 97 with failing pillar is NOT certified", () => {
    const report = storedReport({
      overallScore: 97,
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 96 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 98 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 98 },
      },
    });
    expect(isRanklyCertified(report)).toBe(false);
  });

  it("overall 97 with high-severity finding is NOT certified", () => {
    const report = storedReport({
      overallScore: 97,
      checks: [
        ...CLEAN_CHECKS,
        { id: "y", category: "onpage", title: "Severe warning", description: "", status: "warning", severity: "high", impact: "high" },
      ],
    });
    expect(isRanklyCertified(report)).toBe(false);
  });

  it("overall 97 with active ceiling is NOT certified", () => {
    const report = storedReport({
      overallScore: 97,
      scoreCeilings: [{ pillar: "SEO", ceiling: 55, reason: "canonical mismatch", code: "seo-canonical-mismatch" }],
    });
    expect(isRanklyCertified(report)).toBe(false);
  });

  it("strong overall but weak AEO pillar fails", () => {
    const report = storedReport({
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 99 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 95 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 99 },
      },
    });
    const gates = evaluateCertificationEligibility(report);
    expect(gates.pillarsOk).toBe(false);
    expect(gates.eligible).toBe(false);
    expect(gates.failures.some((f) => f.includes("Pillar"))).toBe(true);
  });

  it("strong overall but weak GEO pillar fails", () => {
    const report = storedReport({
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 99 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 99 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 90 },
      },
    });
    expect(isRanklyCertified(report)).toBe(false);
  });

  it("weak SEO pillar fails even at overall 100", () => {
    const report = storedReport({
      overallScore: 100,
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 96 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 100 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 100 },
      },
    });
    expect(isRanklyCertified(report)).toBe(false);
  });

  it("a critical finding fails even with perfect scores", () => {
    const report = storedReport({
      overallScore: 100,
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 100 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 100 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 100 },
      },
      checks: [...CLEAN_CHECKS, { id: "x", category: "technical", title: "Broken", description: "", status: "error", severity: "critical", impact: "high" }],
    });
    const gates = evaluateCertificationEligibility(report);
    expect(gates.noCriticalFindings).toBe(false);
    expect(gates.eligible).toBe(false);
  });

  it("a high-severity warning-tier finding fails certification", () => {
    const report = storedReport({
      checks: [...CLEAN_CHECKS, { id: "y", category: "onpage", title: "Severe warning", description: "", status: "warning", severity: "high", impact: "high" }],
    });
    const gates = evaluateCertificationEligibility(report);
    expect(gates.noHighSeverityFindings).toBe(false);
    expect(gates.eligible).toBe(false);
  });

  it("low confidence fails certification", () => {
    const report = storedReport({
      auditConfidence: { percent: 85, htmlFetched: true, robotsChecked: false, sitemapChecked: false, structuredDataParsed: true, notes: ["x"] },
    });
    const gates = evaluateCertificationEligibility(report);
    expect(gates.confidenceOk).toBe(false);
    expect(gates.eligible).toBe(false);
  });

  it("an active score ceiling fails certification", () => {
    const report = storedReport({
      scoreCeilings: [{ pillar: "SEO", ceiling: 55, reason: "canonical mismatch", code: "seo-canonical-mismatch" }],
    });
    const gates = evaluateCertificationEligibility(report);
    expect(gates.noActiveCeiling).toBe(false);
    expect(gates.eligible).toBe(false);
  });

  it("legacy reports without current rubric fields fail closed", () => {
    const legacy = storedReport() as unknown as Record<string, unknown>;
    delete legacy.scoreVersion;
    delete legacy.scoreCeilings;
    delete legacy.auditConfidence;
    delete legacy.checks;
    expect(isRanklyCertified(legacy as unknown as SeoAuditReport)).toBe(false);
  });

  it("stale scoreVersion fails certification", () => {
    expect(isRanklyCertified(storedReport({ scoreVersion: "1" }))).toBe(false);
  });

  it("failures list explains every failed gate", () => {
    const report = storedReport({
      overallScore: 50,
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 50 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 50 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 50 },
      },
      auditConfidence: { percent: 0, htmlFetched: false, robotsChecked: false, sitemapChecked: false, structuredDataParsed: false, notes: [] },
    });
    const gates = evaluateCertificationEligibility(report);
    expect(gates.eligible).toBe(false);
    expect(gates.failures.length).toBeGreaterThanOrEqual(3);
  });

  it("PDF uses the exact same shared helper (no duplicated rule)", () => {
    for (const score of [90, 95, 97.9, 98, 99, 99.9, 100]) {
      const report = storedReport({ overallScore: score });
      expect(pdfIsRanklyCertified(report), `score ${score}`).toBe(
        isRanklyCertified(report)
      );
    }
  });

  it("rejects non-numeric and non-finite scores", () => {
    expect(isRanklyCertified({ overallScore: NaN } as SeoAuditReport)).toBe(false);
    expect(isRanklyCertified({ overallScore: Infinity } as SeoAuditReport)).toBe(false);
    expect(isRanklyCertified({} as SeoAuditReport)).toBe(false);
    expect(isRanklyCertified(null)).toBe(false);
  });
});

describe("certification persistence integrity", () => {
  it("a fully gate-passing public audit creates certification + verified-sites row with certificate ID and safe fields", async () => {
    seedAudit(ID1);
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("certified");

    const cert = db._store.get(`certifications/${ID1}`)!.data!;
    expect(cert).toMatchObject({
      domain: DOMAIN, auditId: ID1, overallScore: 99,
      seoScore: 99, aeoScore: 99, geoScore: 99, confidencePercent: 100,
      status: "certified", scoreVersion: "3", verificationVersion: "3",
    });
    expect(cert.certificateId).toMatch(/^RKL-CERT-[0-9A-F]{16}$/);
    // No PII, tokens, findings, or report contents in the public record.
    for (const forbidden of ["userId", "email", "reportData", "checks", "token", "secret", "guestId"]) {
      expect(cert, `leaked field: ${forbidden}`).not.toHaveProperty(forbidden);
    }

    const lb = db._store.get(`leaderboard/${DOMAIN}`)!.data!;
    expect(lb).toMatchObject({ domain: DOMAIN, auditId: ID1, overallScore: 99, status: "certified" });
    expect(lb.certificateId).toMatch(/^RKL-CERT-[0-9A-F]{16}$/);
    expect(lb).not.toHaveProperty("userId");
  });

  it("certificate IDs are deterministic and stable per audit", () => {
    expect(certificateIdForAudit(ID1)).toBe(certificateIdForAudit(ID1));
    expect(certificateIdForAudit(ID1)).toMatch(/^RKL-CERT-[0-9A-F]{16}$/);
    expect(certificateIdForAudit(ID1)).not.toBe(certificateIdForAudit(ID2));
  });

  it("eligibility derives from the STORED audit — caller-supplied scores cannot certify", async () => {
    seedAudit(ID1, {
      report: {
        overallScore: 90,
        pillars: {
          seo: { ...DEMO_AUDIT.pillars.seo, score: 90 },
          aeo: { ...DEMO_AUDIT.pillars.aeo, score: 90 },
          geo: { ...DEMO_AUDIT.pillars.geo, score: 90 },
        },
      },
    });
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("left-unchanged");
    expectGone(`certifications/${ID1}`);
    expectGone(`leaderboard/${DOMAIN}`);
  });

  it("a high-severity finding in the stored audit never certifies", async () => {
    seedAudit(ID1, {
      report: {
        checks: [...CLEAN_CHECKS, { id: "z", category: "onpage", title: "Severe", description: "", status: "warning", severity: "high", impact: "high" }],
      },
    });
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("left-unchanged");
  });

  it("reprocessing the same audit is idempotent (no duplicates, stable values)", async () => {
    seedAudit(ID1);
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
    seedAudit(ID1);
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
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);
    seedAudit(ID2, { createdAtMs: NOW + 1000, report: { overallScore: 100 } });
    const res = await reconcileCertificationForAudit(ID2);
    expect(res.action).toBe("certified");
    expect(db._store.get(`leaderboard/${DOMAIN}`)!.data!).toMatchObject({ auditId: ID2, overallScore: 100 });
    expect(db._store.get(`certifications/${ID1}`)!.data!.status).toBe("superseded");
    expect(db._store.get(`certifications/${ID2}`)!.data!.status).toBe("certified");
  });

  it("an older qualifying audit never clobbers the current entry", async () => {
    seedAudit(ID2, { createdAtMs: NOW + 1000, report: { overallScore: 100 } });
    await reconcileCertificationForAudit(ID2);
    seedAudit(ID1, { createdAtMs: NOW });
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("left-unchanged");
    expect(db._store.get(`leaderboard/${DOMAIN}`)!.data!).toMatchObject({ auditId: ID2 });
    expectGone(`certifications/${ID1}`);
  });

  it("a newer failing audit invalidates the current certification (delete row + supersede)", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);
    seedAudit(ID3, { createdAtMs: NOW + 1000, report: { overallScore: 90 } });
    const res = await reconcileCertificationForAudit(ID3);
    expect(res.action).toBe("invalidated");
    expectGone(`leaderboard/${DOMAIN}`);
    expect(db._store.get(`certifications/${ID1}`)!.data!.status).toBe("superseded");
    expectGone(`certifications/${ID3}`);
  });

  it("an older failing audit does not disturb a newer certification", async () => {
    seedAudit(ID1, { createdAtMs: NOW + 1000 });
    await reconcileCertificationForAudit(ID1);
    seedAudit(ID3, { createdAtMs: NOW, report: { overallScore: 80 } });
    const res = await reconcileCertificationForAudit(ID3);
    expect(res.action).toBe("left-unchanged");
    expect(db._store.get(`leaderboard/${DOMAIN}`)!.data!).toMatchObject({ auditId: ID1 });
    expect(db._store.get(`certifications/${ID1}`)!.data!.status).toBe("certified");
  });

  it("a private qualifying audit never touches certification state", async () => {
    seedAudit(ID1, { createdAtMs: NOW, visibility: "public" });
    await reconcileCertificationForAudit(ID1);
    seedAudit(ID2, { createdAtMs: NOW + 1000, visibility: "private", report: { overallScore: 100 } });
    const res = await reconcileCertificationForAudit(ID2);
    expect(res.action).toBe("skipped-private");
    expect(db._store.get(`leaderboard/${DOMAIN}`)!.data!).toMatchObject({ auditId: ID1 });
    expectGone(`certifications/${ID2}`);
  });

  it("an expired audit is never certified", async () => {
    seedAudit(ID1, { expiresAtMs: NOW - 1000 });
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("skipped-missing");
    expectGone(`certifications/${ID1}`);
    expectGone(`leaderboard/${DOMAIN}`);
  });

  it("a guest audit with 7-day TTL does NOT create certification state or verified-site row", async () => {
    seedAudit(ID1, { userId: null });
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("left-unchanged");
    expectGone(`certifications/${ID1}`);
    expectGone(`leaderboard/${DOMAIN}`);
  });

  it("an authenticated audit with non-null expiresAt does NOT create certification state", async () => {
    seedAudit(ID1, { userId: "user-123", expiresAtMs: NOW + 30 * 24 * 60 * 60 * 1000 });
    const res = await reconcileCertificationForAudit(ID1);
    expect(res.action).toBe("left-unchanged");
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

  it("verified-sites doc IDs are deterministic per domain", () => {
    expect(verifiedSiteDocIdForDomain("Example.COM")).toBe("example.com");
    expect(verifiedSiteDocIdForDomain("")).toBeNull();
    expect(verifiedSiteDocIdForDomain("a/b")).toBeNull();
  });
});

describe("certificate verification integrity", () => {
  it("resolves by audit ID and by domain with certificate ID present", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);
    const byId = await getVerifiedCertification(ID1);
    const byDomain = await getVerifiedCertification(DOMAIN);
    expect(byId).toMatchObject({ auditId: ID1, domain: DOMAIN, overallScore: 99, status: "certified", scoreVersion: "3", verificationVersion: "3" });
    expect(byId!.certificateId).toMatch(/^RKL-CERT-[0-9A-F]{16}$/);
    expect(byDomain).toMatchObject({ auditId: ID1, certificateId: byId!.certificateId });
    expect(byId).not.toHaveProperty("reportData");
    expect(byId).not.toHaveProperty("userId");
  });

  it("rejects expired, private, superseded, version-stale, missing, and tampered records", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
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
    cert.data!.verificationVersion = "1";
    expect(await getVerifiedCertification(ID1)).toBeNull();
    cert.data!.verificationVersion = "3";

    // Tampered stored scores no longer match the authoritative audit.
    cert.data!.overallScore = 97;
    expect(await getVerifiedCertification(ID1)).toBeNull();
    cert.data!.overallScore = 99;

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
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);
    expect(await getVerifiedCertification(ID1)).not.toBeNull();
    // Scores in the authoritative audit drop (re-scored/restored older data).
    const doc = db._store.get(`audits/${ID1}`)!;
    (doc.data!.reportData as Record<string, unknown>).overallScore = 90;
    expect(await getVerifiedCertification(ID1)).toBeNull();
  });

  it("Test A: 97 overall, 97 SEO, 100 AEO, 100 GEO, 95+ confidence, zero warnings/errors -> CERTIFIED", () => {
    const report = storedReport({
      overallScore: 97,
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 97 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 100 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 100 },
      },
      auditConfidence: { percent: 96, htmlFetched: true, robotsChecked: true, sitemapChecked: true, structuredDataParsed: true, notes: [] },
      scoreCeilings: [],
      scoreVersion: "3",
      checks: CLEAN_CHECKS,
    });
    const gate = evaluateCertificationEligibility(report);
    expect(gate.eligible).toBe(true);
    expect(isRanklyCertified(report)).toBe(true);
  });

  it("Test B: 97 overall with active gate-nonpassed-ceiling -> NOT CERTIFIED", () => {
    const report = storedReport({
      overallScore: 97,
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 97 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 100 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 100 },
      },
      auditConfidence: { percent: 96, htmlFetched: true, robotsChecked: true, sitemapChecked: true, structuredDataParsed: true, notes: [] },
      scoreCeilings: [
        {
          pillar: "Overall",
          ceiling: 97,
          reason: "1 unresolved check(s) with warnings or errors prevent reaching certification tier.",
          code: "gate-nonpassed-ceiling",
        },
      ],
      scoreVersion: "3",
      checks: [
        ...CLEAN_CHECKS.slice(1),
        { id: "warn-check", category: "technical", title: "Non-critical warning", description: "", status: "warning", severity: "low", impact: "low" },
      ],
    });
    const gate = evaluateCertificationEligibility(report);
    expect(gate.noActiveCeiling).toBe(false);
    expect(gate.eligible).toBe(false);
    expect(isRanklyCertified(report)).toBe(false);
    expect(gate.failures.some((f) => f.includes("gate-nonpassed-ceiling"))).toBe(true);
  });

  it("Test C: 97 overall but one pillar at 96 -> NOT CERTIFIED", () => {
    const report = storedReport({
      overallScore: 97,
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 96 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 98 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 98 },
      },
    });
    expect(isRanklyCertified(report)).toBe(false);
  });

  it("Test D: 97 overall but confidence at 94% -> NOT CERTIFIED", () => {
    const report = storedReport({
      overallScore: 97,
      auditConfidence: { percent: 94, htmlFetched: true, robotsChecked: true, sitemapChecked: true, structuredDataParsed: true, notes: [] },
    });
    expect(isRanklyCertified(report)).toBe(false);
  });

  it("Test E: 97 overall but legacy scoreVersion -> NOT CERTIFIED", () => {
    const report = storedReport({
      overallScore: 99,
      scoreVersion: "2",
    });
    expect(isRanklyCertified(report)).toBe(false);
  });

  it("Test H: modified stored score in certification doc fails verification", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);
    const cert = db._store.get(`certifications/${ID1}`)!;
    cert.data!.overallScore = 100; // Altered stored score
    expect(await getVerifiedCertification(ID1)).toBeNull();
  });

  it("Test I: modified certificate ID in stored record fails verification", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);
    const cert = db._store.get(`certifications/${ID1}`)!;
    cert.data!.certificateId = "RKL-CERT-FORGED12";
    expect(await getVerifiedCertification(ID1)).toBeNull();
  });

  it("Test L: repeated reconciliation of same audit produces zero duplicate records and identical data", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    const res1 = await reconcileCertificationForAudit(ID1);
    const res2 = await reconcileCertificationForAudit(ID1);
    expect(res1.action).toBe("certified");
    expect(res2.action).toBe("certified");
    expect(res1.certificateId).toBe(res2.certificateId);
  });

  describe("reconcileUserAudits (Post-verification reconciliation)", () => {
    it("reconciles qualifying public audits owned by a verified user", async () => {
      const userUid = "verified-user-456";
      seedAudit("RKL-A1B2C3D4E5F6", {
        userId: userUid,
        visibility: "public",
        expiresAtMs: null,
        domain: "user-qualifying.com",
      });
      seedAudit("RKL-A2B2C2D2E2F2", {
        userId: userUid,
        visibility: "public",
        expiresAtMs: null,
        domain: "user-failing.com",
        report: { overallScore: 80 },
      });
      seedAudit("RKL-A3B3C3D3E3F3", {
        userId: userUid,
        visibility: "private",
        expiresAtMs: null,
        domain: "user-private.com",
      });

      const summary = await reconcileUserAudits(userUid);
      expect(summary.scanned).toBe(3);
      expect(summary.reconciled).toBe(2);

      const cert1 = await getVerifiedCertification("RKL-A1B2C3D4E5F6");
      expect(cert1).not.toBeNull();
      expect(cert1?.status).toBe("certified");

      const cert2 = await getVerifiedCertification("RKL-A2B2C2D2E2F2");
      expect(cert2).toBeNull();

      const cert3 = await getVerifiedCertification("RKL-A3B3C3D3E3F3");
      expect(cert3).toBeNull();
    });

    it("is idempotent on repeated runs", async () => {
      const userUid = "verified-user-idempotent";
      seedAudit("RKL-123456ABCDEF", {
        userId: userUid,
        visibility: "public",
        expiresAtMs: null,
        domain: "user-idempotent.com",
      });

      const run1 = await reconcileUserAudits(userUid);
      expect(run1.reconciled).toBe(1);

      const run2 = await reconcileUserAudits(userUid);
      expect(run2.reconciled).toBe(1);

      const cert = await getVerifiedCertification("RKL-123456ABCDEF");
      expect(cert).not.toBeNull();
      expect(cert?.status).toBe("certified");
    });
  });
});
