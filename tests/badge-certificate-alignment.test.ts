import { describe, it, expect, beforeEach, vi } from "vitest";

let db = makeFakeFirestore();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => db,
}));

import { makeFakeFirestore } from "./helpers/fake-firestore";
import {
  certificateIdForAudit,
  reconcileCertificationForAudit,
  resolveVerifiedCertificate,
  getVerifiedCertification,
  normalizeCertificateIdentifier,
  diagnoseCertificateBadge,
  enqueueCertificationReconciliationRetry,
  processCertificationReconciliationRetries,
} from "@/lib/certification/records";
import { GET } from "@/app/api/badge/[id]/route";
import { GET as healthGET } from "@/app/api/admin/badge-health/route";
import { NextRequest } from "next/server";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import type { SeoAuditReport } from "@/types/audit";
import {
  renderCertifiedBadgeSvg,
  renderInactiveBadgeSvg,
} from "@/lib/certification/badge-svg";

const NOW = Date.now();
const AUDIT_ID = "RKL-ABCDEF123456";
const DOMAIN = "example.com";

const CLEAN_CHECKS = (DEMO_AUDIT.checks ?? []).map((c) => ({
  ...c,
  status: "pass" as const,
  severity: "info" as const,
}));

function qualifyingReport(overrides: Partial<SeoAuditReport> = {}): SeoAuditReport {
  return {
    ...DEMO_AUDIT,
    id: AUDIT_ID,
    domain: DOMAIN,
    url: `https://${DOMAIN}/`,
    overallScore: 99,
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
      seo: { ...DEMO_AUDIT.pillars.seo, score: 99 },
      aeo: { ...DEMO_AUDIT.pillars.aeo, score: 99 },
      geo: { ...DEMO_AUDIT.pillars.geo, score: 99 },
    },
    ...overrides,
  } as SeoAuditReport;
}

function seedQualifyingAudit(opts: { createdAtMs?: number; expiresAtMs?: number | null; userId?: string | null } = {}) {
  const report = qualifyingReport({ id: AUDIT_ID });
  const doc: Record<string, unknown> = {
    auditId: AUDIT_ID,
    reportData: JSON.parse(JSON.stringify(report)),
    userId: opts.userId !== undefined ? opts.userId : "owner-uid-123",
    visibility: "public",
    createdAt: new Date(opts.createdAtMs ?? NOW),
    updatedAt: new Date(opts.createdAtMs ?? NOW),
  };
  const expiry = opts.expiresAtMs === undefined ? null : opts.expiresAtMs;
  if (expiry !== null) {
    doc.expiresAt = new Date(expiry);
  }
  db._store.set(`audits/${AUDIT_ID}`, { exists: true, data: doc });
}

beforeEach(() => {
  db = makeFakeFirestore();
});

describe("CRITICAL end-to-end: qualifying public audit → certified badge", () => {
  it("reconcile → certId → verification → print → badge 200 certified SVG with signature metadata", async () => {
    seedQualifyingAudit();
    // 1. reconciliation creates the record
    const reconciled = await reconcileCertificationForAudit(AUDIT_ID);
    expect(reconciled.action).toBe("certified");
    // 2. certificate ID is generated
    const certId = certificateIdForAudit(AUDIT_ID);
    expect(certId).toMatch(/^RKL-CERT-[0-9A-F]{16}$/);
    // 3. certificate verification resolves (page path)
    const verified = await getVerifiedCertification(certId);
    expect(verified).not.toBeNull();
    expect(verified!.certificateId).toBe(certId);
    // 4. canonical resolver resolves (print path uses the same view)
    const canonical = await resolveVerifiedCertificate(certId);
    expect(canonical.status).toBe("valid");
    // 5. badge endpoint using certificate ID resolves
    const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`);
    const res = await GET(req, { params: Promise.resolve({ id: `${certId}.svg` }) });
    // 6/7. signing succeeds, certified SVG returned with 200
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/svg+xml");
    const svg = await res.text();
    // 8-12. content assertions
    expect(svg).toContain("RANKLY CERTIFIED");
    expect(svg).toContain(DOMAIN);
    expect(svg).toContain("99");
    expect(svg).toContain(certId);
    expect(svg).toMatch(/sig: [0-9a-f]{16}/);
  });

  it("wrong certificate fails, expired fails, superseded fails", async () => {
    seedQualifyingAudit();
    await reconcileCertificationForAudit(AUDIT_ID);
    const certId = certificateIdForAudit(AUDIT_ID);

    // 13. wrong/missing certificate → 404
    const wrong = await GET(
      new NextRequest("https://rankly.nyxen.in/api/badge/RKL-CERT-00000000.svg"),
      { params: Promise.resolve({ id: "RKL-CERT-00000000.svg" }) }
    );
    expect(wrong.status).toBe(404);
    expect(await wrong.text()).toContain("CERTIFICATION UNAVAILABLE");

    // 14. expired certificate → 410
    const auditRec = db._store.get(`audits/${AUDIT_ID}`);
    (auditRec!.data as Record<string, unknown>).expiresAt = new Date(NOW - 1000);
    const expiredRes = await GET(
      new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`),
      { params: Promise.resolve({ id: `${certId}.svg` }) }
    );
    expect(expiredRes.status).toBe(410);
    expect(await expiredRes.text()).toContain("CERTIFICATION EXPIRED");
    delete (auditRec!.data as Record<string, unknown>).expiresAt;

    // 15. superseded certificate → 409
    const certRec = db._store.get(`certifications/${AUDIT_ID}`);
    (certRec!.data as Record<string, unknown>).status = "superseded";
    const supRes = await GET(
      new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`),
      { params: Promise.resolve({ id: `${certId}.svg` }) }
    );
    expect(supRes.status).toBe(409);
    expect(await supRes.text()).toContain("CERTIFICATION NO LONGER VALID");
  });
});

describe("EXACT REGRESSION: certificate-id badge resolution stays aligned with certificate verification", () => {
  it("certificate page VALID ⇒ badge endpoint 200 certified SVG (never 200 + CERTIFICATION UNAVAILABLE)", async () => {
    seedQualifyingAudit();
    await reconcileCertificationForAudit(AUDIT_ID);
    const certId = certificateIdForAudit(AUDIT_ID);

    // certificate page path
    const pageView = await getVerifiedCertification(certId);
    expect(pageView).not.toBeNull();
    expect(pageView!.status).toBe("certified");

    // badge URL path — must use the SAME canonical resolver
    const canonical = await resolveVerifiedCertificate(certId);
    expect(canonical.status).toBe("valid");

    const res = await GET(
      new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`),
      { params: Promise.resolve({ id: `${certId}.svg` }) }
    );
    const svg = await res.text();
    // THE regression assertion: a valid certificate must never hide behind
    // "HTTP 200 + CERTIFICATION UNAVAILABLE".
    expect(res.status).toBe(200);
    expect(svg).toContain("RANKLY CERTIFIED");
    expect(svg).not.toContain("CERTIFICATION UNAVAILABLE");
  });
});

describe("certification reconciliation retry leases", () => {
  it("drains a pending task only after claiming it with a worker lease", async () => {
    seedQualifyingAudit();
    await enqueueCertificationReconciliationRetry(AUDIT_ID);

    const result = await processCertificationReconciliationRetries(1);

    expect(result).toEqual({ processed: 1, completed: 1, failed: 0 });
    expect(db._store.get(`certificationReconciliationQueue/${AUDIT_ID}`)?.exists).toBe(false);
    expect(db._store.get(`certifications/${AUDIT_ID}`)?.exists).toBe(true);
  });

  it("does not execute a task while another worker holds an unexpired lease", async () => {
    seedQualifyingAudit();
    db._store.set(`certificationReconciliationQueue/${AUDIT_ID}`, {
      exists: true,
      data: {
        auditId: AUDIT_ID,
        attempts: 0,
        status: "processing",
        leaseId: "other-worker",
        leaseExpiresAt: new Date(Date.now() + 60_000),
      },
    });

    const result = await processCertificationReconciliationRetries(1);

    expect(result).toEqual({ processed: 0, completed: 0, failed: 0 });
    expect(db._store.get(`certificationReconciliationQueue/${AUDIT_ID}`)!.data).toMatchObject({
      status: "processing",
      leaseId: "other-worker",
    });
    expect(db._store.get(`certifications/${AUDIT_ID}`)).toBeUndefined();
  });
});

describe("identifier parity: all inputs resolve to the same authoritative certificate", () => {
  it("certificateId / auditId / domain resolve identically (page + badge)", async () => {
    seedQualifyingAudit();
    await reconcileCertificationForAudit(AUDIT_ID);
    const certId = certificateIdForAudit(AUDIT_ID);

    const byCert = await resolveVerifiedCertificate(certId);
    const byAudit = await resolveVerifiedCertificate(AUDIT_ID);
    const byDomain = await resolveVerifiedCertificate(DOMAIN);
    expect(byCert.status).toBe("valid");
    expect(byAudit.status).toBe("valid");
    expect(byDomain.status).toBe("valid");
    if (byCert.status === "valid" && byAudit.status === "valid" && byDomain.status === "valid") {
      expect(byAudit.view.certificateId).toBe(byCert.view.certificateId);
      expect(byDomain.view.certificateId).toBe(byCert.view.certificateId);
      expect(byDomain.view.overallScore).toBe(byCert.view.overallScore);
    }

    for (const identifier of [certId, AUDIT_ID, DOMAIN]) {
      const res = await GET(
        new NextRequest(`https://rankly.nyxen.in/api/badge/${identifier}.svg`),
        { params: Promise.resolve({ id: `${identifier}.svg` }) }
      );
      expect(res.status).toBe(200);
      expect(await res.text()).toContain("RANKLY CERTIFIED");
    }
    // Domain case/format variants resolve identically
    for (const variant of ["Example.com", "EXAMPLE.COM", "https://example.com/", "www.example.com"]) {
      const r = await resolveVerifiedCertificate(variant);
      expect(r.status).toBe("valid");
    }
    expect(normalizeCertificateIdentifier("Example.com")).toMatchObject({
      kind: "domain",
      value: "example.com",
    });
  });
});

describe("signing secret behavior", () => {
  it("production + missing secret → 503 SIGNING_SECRET_MISSING", async () => {
    seedQualifyingAudit();
    await reconcileCertificationForAudit(AUDIT_ID);
    const certId = certificateIdForAudit(AUDIT_ID);
    const env = process.env as Record<string, string | undefined>;
    const prevNodeEnv = env.NODE_ENV;
    const prevSecret = env.BADGE_SIGNING_SECRET;
    env.NODE_ENV = "production";
    delete env.BADGE_SIGNING_SECRET;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await GET(
        new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`),
        { params: Promise.resolve({ id: `${certId}.svg` }) }
      );
      expect(res.status).toBe(503);
      expect(res.headers.get("cache-control")).toContain("no-store");
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("SIGNING_SECRET_MISSING"));
    } finally {
      errorSpy.mockRestore();
      if (prevNodeEnv !== undefined) env.NODE_ENV = prevNodeEnv;
      else delete env.NODE_ENV;
      if (prevSecret !== undefined) env.BADGE_SIGNING_SECRET = prevSecret;
    }
  });

  it("production + short secret → 503", async () => {
    seedQualifyingAudit();
    await reconcileCertificationForAudit(AUDIT_ID);
    const certId = certificateIdForAudit(AUDIT_ID);
    const env = process.env as Record<string, string | undefined>;
    const prevNodeEnv = env.NODE_ENV;
    const prevSecret = env.BADGE_SIGNING_SECRET;
    env.NODE_ENV = "production";
    env.BADGE_SIGNING_SECRET = "too-short";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await GET(
        new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`),
        { params: Promise.resolve({ id: `${certId}.svg` }) }
      );
      expect(res.status).toBe(503);
    } finally {
      errorSpy.mockRestore();
      if (prevNodeEnv !== undefined) env.NODE_ENV = prevNodeEnv;
      else delete env.NODE_ENV;
      if (prevSecret !== undefined) env.BADGE_SIGNING_SECRET = prevSecret;
      else delete env.BADGE_SIGNING_SECRET;
    }
  });

  it("production + valid secret → 200 certified SVG (test-only key never reaches production)", async () => {
    seedQualifyingAudit();
    await reconcileCertificationForAudit(AUDIT_ID);
    const certId = certificateIdForAudit(AUDIT_ID);
    const env = process.env as Record<string, string | undefined>;
    const prevNodeEnv = env.NODE_ENV;
    const prevSecret = env.BADGE_SIGNING_SECRET;
    env.NODE_ENV = "production";
    env.BADGE_SIGNING_SECRET = "x".repeat(64);
    try {
      const res = await GET(
        new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`),
        { params: Promise.resolve({ id: `${certId}.svg` }) }
      );
      expect(res.status).toBe(200);
      expect(await res.text()).toContain("RANKLY CERTIFIED");
    } finally {
      if (prevNodeEnv !== undefined) env.NODE_ENV = prevNodeEnv;
      else delete env.NODE_ENV;
      if (prevSecret !== undefined) env.BADGE_SIGNING_SECRET = prevSecret;
      else delete env.BADGE_SIGNING_SECRET;
    }
  });
});

describe("SVG validation for every badge variant", () => {
  const mockCert = {
    certificateId: "RKL-CERT-ABCD1234",
    domain: "mysite.com",
    auditId: AUDIT_ID,
    overallScore: 99,
    seoScore: 99,
    aeoScore: 98,
    geoScore: 100,
    confidencePercent: 100,
    certifiedAt: "2026-09-01T00:00:00.000Z",
    status: "certified" as const,
    scoreVersion: "3",
    verificationVersion: "3",
  };
  const dims: Record<string, string> = {
    compact: 'viewBox="0 0 170 44"',
    standard: 'viewBox="0 0 280 92"',
    detailed: 'viewBox="0 0 320 150"',
  };
  for (const variant of ["compact", "standard", "detailed"] as const) {
    it(`${variant}: valid XML/SVG, correct headers shape, escaped, no script, no external deps`, () => {
      const svg = renderCertifiedBadgeSvg({ cert: mockCert, signature: "0123456789abcdef", variant });
      expect(svg.trim().startsWith("<?xml")).toBe(true);
      expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(svg).toContain(dims[variant]);
      expect(svg).toContain('role="img"');
      expect(svg).not.toContain("<script");
      // No external resource dependency: no remote href/src — only the
      // xmlns namespace URI and inline data: assets are allowed.
      expect(svg).not.toContain('href="http');
      expect(svg).not.toContain('src="http');
      expect(svg).not.toContain("data:image");
      expect(svg.length).toBeLessThan(variant === "compact" ? 15_000 : variant === "standard" ? 20_000 : 30_000);
      // No unescaped injection: renderer escapes domain/cert values.
      // (compact carries no domain/certId by design — escaping is asserted
      // on standard/detailed which embed them.)
      if (variant !== "compact") {
        const evil = renderCertifiedBadgeSvg({
          cert: { ...mockCert, domain: '"><script>alert(1)</script>', certificateId: "RKL-CERT-XSS0000" },
          signature: "0123456789abcdef",
          variant,
        });
        expect(evil).not.toContain("<script>alert");
        expect(evil).toContain("&lt;script&gt;");
      }
    });
  }

  it("inactive fallbacks are valid SVGs without certified markings", () => {
    for (const variant of ["compact", "standard", "detailed"] as const) {
      for (const state of ["expired", "superseded", "unavailable"] as const) {
        const svg = renderInactiveBadgeSvg({ state, variant });
        expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
        expect(svg).not.toContain("RANKLY CERTIFIED — Exceptional");
        expect(svg).not.toContain("<script");
      }
    }
  });

  it("badge endpoint serves correct Content-Type + cache semantics per state", async () => {
    seedQualifyingAudit();
    await reconcileCertificationForAudit(AUDIT_ID);
    const certId = certificateIdForAudit(AUDIT_ID);
    const valid = await GET(
      new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`),
      { params: Promise.resolve({ id: `${certId}.svg` }) }
    );
    expect(valid.headers.get("content-type")).toContain("image/svg+xml");
    expect(valid.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300, must-revalidate");

    const missing = await GET(
      new NextRequest("https://rankly.nyxen.in/api/badge/RKL-CERT-00000000.svg"),
      { params: Promise.resolve({ id: "RKL-CERT-00000000.svg" }) }
    );
    expect(missing.status).toBe(404);
    expect(missing.headers.get("content-type")).toContain("image/svg+xml");
    expect(missing.headers.get("cache-control")).toContain("max-age=30");
  });
});

describe("concurrent badge stress: repeated requests against one valid certificate", () => {
  it("N parallel badge + verification resolutions are identical, signed consistently, with no duplicate state", async () => {
    seedQualifyingAudit();
    await reconcileCertificationForAudit(AUDIT_ID);
    const certId = certificateIdForAudit(AUDIT_ID);

    const N = 25;
    const badgeReqs = Array.from({ length: N }, () =>
      GET(
        new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg?variant=standard`),
        { params: Promise.resolve({ id: `${certId}.svg` }) }
      ).then(async (res) => ({ status: res.status, svg: await res.text() }))
    );
    const verifyReqs = Array.from({ length: N }, () => resolveVerifiedCertificate(certId));
    const [badgeResults, verifyResults] = await Promise.all([
      Promise.all(badgeReqs),
      Promise.all(verifyReqs),
    ]);

    // No unexpected failures, no inconsistent output.
    for (const r of badgeResults) {
      expect(r.status).toBe(200);
      expect(r.svg).toContain("RANKLY CERTIFIED");
    }
    const firstSvg = badgeResults[0].svg;
    for (const r of badgeResults) {
      expect(r.svg).toBe(firstSvg);
    }
    // Signing is deterministic for the same canonical payload.
    const sigs = badgeResults.map((r) => r.svg.match(/sig: ([0-9a-f]{16})/)?.[1]);
    expect(new Set(sigs).size).toBe(1);

    for (const v of verifyResults) {
      expect(v.status).toBe("valid");
      if (v.status === "valid" && verifyResults[0].status === "valid") {
        expect(v.view).toEqual(verifyResults[0].view);
      }
    }
    // No duplicate Firestore state after concurrent reads.
    const certKeys = [...db._store.entries()].filter(
      ([k, v]) => k.startsWith("certifications/") && v.exists
    );
    expect(certKeys).toHaveLength(1);
  });
});

describe("observability: typed diagnostics matrix", () => {
  it("every required diagnostic code maps to its explicit HTTP status", async () => {
    const { diagnosticHttpStatus } = await import("@/lib/certification/records");
    const matrix: Array<[string, number]> = [
      ["VALID", 200],
      ["CERTIFICATE_NOT_FOUND", 404],
      ["CERTIFICATE_RECORD_MISSING", 404],
      ["AUDIT_NOT_FOUND", 404],
      ["AUDIT_EXPIRED", 410],
      ["AUDIT_PRIVATE", 404],
      ["CERTIFICATION_SUPERSEDED", 409],
      ["CERTIFICATE_SUPERSEDED", 409],
      ["SCORE_MISMATCH", 404],
      ["ELIGIBILITY_FAILED", 404],
      ["SCORE_VERSION_MISMATCH", 404],
      ["VERIFICATION_VERSION_MISMATCH", 404],
      ["SIGNING_SECRET_MISSING", 503],
      ["BADGE_RENDER_FAILED", 500],
    ];
    for (const [code, status] of matrix) {
      expect(
        diagnosticHttpStatus(code as never).httpStatus,
        `diagnostic ${code}`
      ).toBe(status);
    }
  });

  it("live resolver emits the distinguished diagnostics (not a single generic bucket)", async () => {
    seedQualifyingAudit();
    await reconcileCertificationForAudit(AUDIT_ID);
    const certId = certificateIdForAudit(AUDIT_ID);

    expect((await resolveVerifiedCertificate(certId)).diagnostic).toBe("VALID");
    expect((await resolveVerifiedCertificate("RKL-CERT-00000000")).diagnostic).toBe(
      "CERTIFICATE_NOT_FOUND"
    );

    // Score-version vs verification-version mismatches are distinguished.
    const certRec = db._store.get(`certifications/${AUDIT_ID}`)!;
    (certRec.data as Record<string, unknown>).scoreVersion = "2";
    expect((await resolveVerifiedCertificate(certId)).diagnostic).toBe("SCORE_VERSION_MISMATCH");
    (certRec.data as Record<string, unknown>).scoreVersion = "3";
    (certRec.data as Record<string, unknown>).verificationVersion = "1";
    expect((await resolveVerifiedCertificate(certId)).diagnostic).toBe(
      "VERIFICATION_VERSION_MISMATCH"
    );
    (certRec.data as Record<string, unknown>).verificationVersion = "3";

    // Private audit existence never leaks: 404-class diagnostic, never the record.
    const auditRec = db._store.get(`audits/${AUDIT_ID}`)!;
    (auditRec.data as Record<string, unknown>).visibility = "private";
    const priv = await resolveVerifiedCertificate(certId);
    expect(priv.status).toBe("invalid");
    if (priv.status === "invalid") {
      expect(priv.diagnostic).toBe("AUDIT_PRIVATE");
      expect(priv.httpStatus).toBe(404);
    }
  });
});

describe("operator diagnostics", () => {
  it("diagnoseCertificateBadge reports first failing stage; health route is operator-gated", async () => {
    seedQualifyingAudit();
    await reconcileCertificationForAudit(AUDIT_ID);
    const certId = certificateIdForAudit(AUDIT_ID);
    const ok = await diagnoseCertificateBadge(certId);
    expect(ok.ok).toBe(true);
    expect(ok.diagnostic).toBe("VALID");

    const bad = await diagnoseCertificateBadge("RKL-CERT-00000000");
    expect(bad.ok).toBe(false);
    expect(bad.firstFailure).not.toBeNull();

    // Health route without secret → 401/503, never internals.
    const anon = await healthGET(
      new NextRequest(`http://localhost/api/admin/badge-health?id=${certId}`)
    );
    expect([404, 503]).toContain(anon.status);

    const prev = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "h".repeat(64);
    try {
      const authed = await healthGET(
        new NextRequest(`http://localhost/api/admin/badge-health?id=${certId}`, {
          headers: { authorization: `Bearer ${"h".repeat(64)}` },
        })
      );
      expect(authed.status).toBe(200);
      const body = await authed.json();
      expect(body.diagnostic).toBe("VALID");
      expect(Array.isArray(body.stages)).toBe(true);
    } finally {
      if (prev !== undefined) process.env.CRON_SECRET = prev;
      else delete process.env.CRON_SECRET;
    }
  });
});
