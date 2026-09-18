import { describe, it, expect, beforeEach, vi } from "vitest";

let db = makeFakeFirestore();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => db,
}));

import { makeFakeFirestore } from "./helpers/fake-firestore";
import {
  certificateIdForAudit,
  reconcileCertificationForAudit,
} from "@/lib/certification/records";
import {
  BADGE_VERSION,
  signBadgePayload,
  verifyBadgeSignature,
  type CanonicalBadgePayload,
} from "@/lib/certification/badge-signature";
import {
  xmlEscape,
  renderCertifiedBadgeSvg,
  renderInactiveBadgeSvg,
} from "@/lib/certification/badge-svg";
import { GET } from "@/app/api/badge/[id]/route";
import { NextRequest } from "next/server";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import type { SeoAuditReport } from "@/types/audit";

const NOW = Date.now();
const ID1 = "RKL-AAAABBBBCCCC";
const ID2 = "RKL-DDDDEEEEFFFF";
const DOMAIN = "example.com";

const CLEAN_CHECKS = (DEMO_AUDIT.checks ?? []).map((c) => ({
  ...c,
  status: "pass" as const,
  severity: "info" as const,
}));

function storedReport(overrides: Partial<SeoAuditReport> = {}): SeoAuditReport {
  return {
    ...DEMO_AUDIT,
    id: ID1,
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
  const doc: Record<string, unknown> = {
    auditId: id,
    reportData: JSON.parse(JSON.stringify(report)),
    userId: opts.userId !== undefined ? opts.userId : "owner-uid-123",
    visibility: opts.visibility ?? "public",
    createdAt: new Date(opts.createdAtMs ?? NOW),
    updatedAt: new Date(opts.createdAtMs ?? NOW),
  };
  const expiry = opts.expiresAtMs === undefined ? null : opts.expiresAtMs;
  if (expiry !== null) {
    doc.expiresAt = new Date(expiry);
  }
  db._store.set(`audits/${id}`, { exists: true, data: doc });
}

beforeEach(() => {
  db = makeFakeFirestore();
});

describe("Badge Cryptographic Signatures & Anti-Tampering", () => {
  it("generates deterministic HMAC signatures for canonical payloads", () => {
    const payload: CanonicalBadgePayload = {
      certificateId: "RKL-CERT-12345678",
      domain: "Example.COM",
      overallScore: 99,
      seoScore: 99,
      aeoScore: 98,
      geoScore: 100,
      issuedAt: "2026-09-01T00:00:00.000Z",
      scoreVersion: "3",
      verificationVersion: "3",
      badgeVersion: BADGE_VERSION,
    };

    const sig1 = signBadgePayload(payload);
    const sig2 = signBadgePayload(payload);
    expect(sig1).toBe(sig2);
    expect(sig1).toHaveLength(16);
    expect(verifyBadgeSignature(payload, sig1)).toBe(true);
  });

  it("detects tampering when any score or identity field is altered", () => {
    const payload: CanonicalBadgePayload = {
      certificateId: "RKL-CERT-12345678",
      domain: "example.com",
      overallScore: 99,
      seoScore: 99,
      aeoScore: 98,
      geoScore: 100,
      issuedAt: "2026-09-01T00:00:00.000Z",
      scoreVersion: "3",
      verificationVersion: "3",
      badgeVersion: BADGE_VERSION,
    };
    const validSig = signBadgePayload(payload);

    // Tampered overall score
    expect(verifyBadgeSignature({ ...payload, overallScore: 100 }, validSig)).toBe(false);

    // Tampered domain
    expect(verifyBadgeSignature({ ...payload, domain: "attacker.com" }, validSig)).toBe(false);

    // Tampered certificate ID
    expect(verifyBadgeSignature({ ...payload, certificateId: "RKL-CERT-87654321" }, validSig)).toBe(false);

    // Tampered version
    expect(verifyBadgeSignature({ ...payload, scoreVersion: "2" }, validSig)).toBe(false);
  });

  it("xmlEscape sanitizes malicious XML/SVG injection payloads", () => {
    expect(xmlEscape("<script>alert(1)</script>")).toBe("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(xmlEscape('"><circle cx="10" cy="10" r="50"/>')).toBe(
      '&quot;&gt;&lt;circle cx=&quot;10&quot; cy=&quot;10&quot; r=&quot;50&quot;/&gt;'
    );
    expect(xmlEscape("foo & bar")).toBe("foo &amp; bar");
    expect(xmlEscape(null)).toBe("");
  });

  it("verifies signatures with timing-safe comparison and accepts case/whitespace", () => {
    const payload: CanonicalBadgePayload = {
      certificateId: "RKL-CERT-12345678",
      domain: "example.com",
      overallScore: 99,
      seoScore: 99,
      aeoScore: 98,
      geoScore: 100,
      issuedAt: "2026-09-01T00:00:00.000Z",
      scoreVersion: "3",
      verificationVersion: "3",
      badgeVersion: BADGE_VERSION,
    };
    const sig = signBadgePayload(payload);
    expect(verifyBadgeSignature(payload, sig.toUpperCase())).toBe(true);
    expect(verifyBadgeSignature(payload, `  ${sig}  `)).toBe(true);
  });

  it("never throws on malformed signatures — returns false", () => {
    const payload: CanonicalBadgePayload = {
      certificateId: "RKL-CERT-12345678",
      domain: "example.com",
      overallScore: 99,
      seoScore: 99,
      aeoScore: 98,
      geoScore: 100,
      issuedAt: "2026-09-01T00:00:00.000Z",
      scoreVersion: "3",
      verificationVersion: "3",
      badgeVersion: BADGE_VERSION,
    };
    expect(verifyBadgeSignature(payload, "")).toBe(false);
    expect(verifyBadgeSignature(payload, "short")).toBe(false);
    expect(verifyBadgeSignature(payload, "0123456789abcdef00")).toBe(false); // too long
    expect(verifyBadgeSignature(payload, "zzzzzzzzzzzzzzzz")).toBe(false); // non-hex
    expect(verifyBadgeSignature(payload, "0000000000000000")).toBe(false); // wrong value
    expect(verifyBadgeSignature(payload, null as unknown as string)).toBe(false);
    expect(verifyBadgeSignature(payload, undefined as unknown as string)).toBe(false);
    expect(verifyBadgeSignature(payload, 12345 as unknown as string)).toBe(false);
  });

  it("fails closed when the production signing secret is missing", async () => {
    const env = process.env as Record<string, string | undefined>;
    const prevNodeEnv = env.NODE_ENV;
    const prevSecret = env.BADGE_SIGNING_SECRET;
    env.NODE_ENV = "production";
    delete env.BADGE_SIGNING_SECRET;
    try {
      const { signBadgePayload: prodSign, verifyBadgeSignature: prodVerify } =
        await import("@/lib/certification/badge-signature");
      const payload: CanonicalBadgePayload = {
        certificateId: "RKL-CERT-12345678",
        domain: "example.com",
        overallScore: 99,
        seoScore: 99,
        aeoScore: 98,
        geoScore: 100,
        issuedAt: "2026-09-01T00:00:00.000Z",
        scoreVersion: "3",
        verificationVersion: "3",
        badgeVersion: BADGE_VERSION,
      };
      // Must throw a typed error — never fall back to a known constant.
      expect(() => prodSign(payload)).toThrowError("BADGE_SIGNING_UNAVAILABLE");
      expect(prodVerify(payload, "0123456789abcdef")).toBe(false);
    } finally {
      if (prevNodeEnv !== undefined) env.NODE_ENV = prevNodeEnv;
      else delete env.NODE_ENV;
      if (prevSecret !== undefined) env.BADGE_SIGNING_SECRET = prevSecret;
    }
  });
});

describe("Badge SVG Rendering & Variants", () => {
  const mockCert = {
    certificateId: "RKL-CERT-ABCD1234",
    domain: "mysite.com",
    auditId: ID1,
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

  it("renders valid standard badge with official markings and accessibility", () => {
    const svg = renderCertifiedBadgeSvg({
      cert: mockCert,
      signature: "0123456789abcdef",
      variant: "standard",
    });

    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain("RANKLY CERTIFIED");
    expect(svg).toContain("Exceptional Web Visibility");
    expect(svg).toContain("mysite.com");
    expect(svg).toContain("99");
    expect(svg).toContain("&#x2713; VERIFIED BY RANKLY");
    expect(svg).toContain("RKL-CERT-ABCD1234");
    expect(svg).toContain('role="img"');
    expect(svg).toContain("<title>");
    expect(svg).toContain("<desc>");
  });

  it("renders valid compact variant", () => {
    const svg = renderCertifiedBadgeSvg({
      cert: mockCert,
      signature: "0123456789abcdef",
      variant: "compact",
    });

    expect(svg).toContain('viewBox="0 0 170 44"');
    expect(svg).toContain("RANKLY CERTIFIED");
    expect(svg).toContain("99");
    expect(svg).toContain("&#x2713; VERIFIED");
  });

  it("renders valid detailed variant with SEO, AEO, and GEO breakdowns", () => {
    const svg = renderCertifiedBadgeSvg({
      cert: mockCert,
      signature: "0123456789abcdef",
      variant: "detailed",
    });

    expect(svg).toContain('viewBox="0 0 320 150"');
    expect(svg).toContain("mysite.com");
    expect(svg).toContain("SEO");
    expect(svg).toContain("AEO");
    expect(svg).toContain("GEO");
    expect(svg).toContain("99");
    expect(svg).toContain("98");
    expect(svg).toContain("100");
    expect(svg).toContain("rankly.nyxen.in");
  });

  it("renders inactive neutral fallback states properly", () => {
    const expiredSvg = renderInactiveBadgeSvg({ state: "expired", variant: "standard" });
    expect(expiredSvg).toContain("CERTIFICATION EXPIRED");
    expect(expiredSvg).not.toContain("RANKLY CERTIFIED — Exceptional");

    const supersededSvg = renderInactiveBadgeSvg({ state: "superseded", variant: "standard" });
    expect(supersededSvg).toContain("CERTIFICATION NO LONGER VALID");

    const unavailSvg = renderInactiveBadgeSvg({ state: "unavailable", variant: "standard" });
    expect(unavailSvg).toContain("CERTIFICATION UNAVAILABLE");
  });
});

describe("GET /api/badge/[id] Authoritative Verification Endpoint", () => {
  it("resolves certified SVG for valid certificate ID", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);

    const certId = certificateIdForAudit(ID1);
    const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`);
    const res = await GET(req, { params: Promise.resolve({ id: `${certId}.svg` }) });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/svg+xml");
    expect(res.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300, must-revalidate");

    const text = await res.text();
    expect(text.length).toBeLessThan(20_000);
    expect(text).not.toContain("data:image");
    expect(text).toContain("RANKLY CERTIFIED");
    expect(text).toContain(DOMAIN);
    expect(text).toContain("99");
  });

  it("resolves certified SVG for canonical domain identifier", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);

    const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${DOMAIN}.svg?variant=compact`);
    const res = await GET(req, { params: Promise.resolve({ id: `${DOMAIN}.svg` }) });

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("RANKLY CERTIFIED");
    expect(text).toContain("170 44");
  });

  it("ignores any client-provided scores or override query parameters", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);

    const certId = certificateIdForAudit(ID1);
    // Attacker tries query-string poisoning: ?score=100&domain=attacker.com&status=certified
    const req = new NextRequest(
      `https://rankly.nyxen.in/api/badge/${certId}.svg?score=100&domain=attacker.com&status=certified`
    );
    const res = await GET(req, { params: Promise.resolve({ id: `${certId}.svg` }) });

    expect(res.status).toBe(200);
    const text = await res.text();
    // Stored domain and stored score (99) must be rendered, attacker values ignored
    expect(text).toContain(DOMAIN);
    expect(text).toContain("99");
    expect(text).not.toContain("attacker.com");
  });

  it("returns explicit 404 with neutral fallback for invalid or nonexistent certificate ID", async () => {
    const req = new NextRequest("https://rankly.nyxen.in/api/badge/RKL-CERT-UNKNOWN0.svg");
    const res = await GET(req, {
      params: Promise.resolve({ id: "RKL-CERT-UNKNOWN0.svg" }),
    });

    expect(res.status).toBe(404);
    const text = await res.text();
    expect(text).toContain("CERTIFICATION UNAVAILABLE");
    expect(text).not.toContain("✓ VERIFIED BY RANKLY");
  });

  it("rejects traversal and injection characters safely", async () => {
    const req = new NextRequest("https://rankly.nyxen.in/api/badge/../../etc/passwd.svg");
    const res = await GET(req, {
      params: Promise.resolve({ id: "../../etc/passwd.svg" }),
    });

    expect(res.status).toBe(404);
    const text = await res.text();
    expect(text).toContain("CERTIFICATION UNAVAILABLE");
  });

  it("returns EXPIRED state when the underlying audit has expired", async () => {
    seedAudit(ID1, { createdAtMs: NOW - 2000 });
    await reconcileCertificationForAudit(ID1);

    // Expire the underlying audit after certification was granted
    const auditRecord = db._store.get(`audits/${ID1}`);
    if (auditRecord && auditRecord.data) {
      (auditRecord.data as Record<string, unknown>).expiresAt = new Date(NOW - 500);
    }

    const certId = certificateIdForAudit(ID1);
    const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`);
    const res = await GET(req, { params: Promise.resolve({ id: `${certId}.svg` }) });

    expect(res.status).toBe(410);
    const text = await res.text();
    expect(text).toContain("CERTIFICATION EXPIRED");
  });

  it("returns SUPERSEDED state when a newer qualifying audit replaced this certificate", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);

    seedAudit(ID2, { createdAtMs: NOW + 1000, report: { overallScore: 100 } });
    await reconcileCertificationForAudit(ID2);

    const oldCertId = certificateIdForAudit(ID1);
    const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${oldCertId}.svg`);
    const res = await GET(req, { params: Promise.resolve({ id: `${oldCertId}.svg` }) });

    expect(res.status).toBe(409);
    const text = await res.text();
    expect(text).toContain("CERTIFICATION NO LONGER VALID");
  });

  it("returns UNAVAILABLE state if audit is private", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);

    // Underlying audit becomes private
    const auditDoc = db._store.get(`audits/${ID1}`)!;
    auditDoc.data!.visibility = "private";

    const certId = certificateIdForAudit(ID1);
    const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`);
    const res = await GET(req, { params: Promise.resolve({ id: `${certId}.svg` }) });

    // Private audits never leak existence — explicit 404 with neutral fallback.
    expect(res.status).toBe(404);
    const text = await res.text();
    expect(text).toContain("CERTIFICATION UNAVAILABLE");
  });

  it("returns HTTP 503 with neutral badge and logs SIGNING_SECRET_MISSING when production secret is missing", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);

    const env = process.env as Record<string, string | undefined>;
    const prevNodeEnv = env.NODE_ENV;
    const prevSecret = env.BADGE_SIGNING_SECRET;
    env.NODE_ENV = "production";
    delete env.BADGE_SIGNING_SECRET;

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const certId = certificateIdForAudit(ID1);
      const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`);
      const res = await GET(req, { params: Promise.resolve({ id: `${certId}.svg` }) });

      expect(res.status).toBe(503);
      expect(res.headers.get("cache-control")).toContain("no-store");
      const text = await res.text();
      expect(text).toContain("CERTIFICATION UNAVAILABLE");
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("SIGNING_SECRET_MISSING"));
    } finally {
      errorSpy.mockRestore();
      if (prevNodeEnv !== undefined) env.NODE_ENV = prevNodeEnv;
      else delete env.NODE_ENV;
      if (prevSecret !== undefined) env.BADGE_SIGNING_SECRET = prevSecret;
    }
  });

  it("logs diagnostic code for nonexistent certificate ID", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const req = new NextRequest("https://rankly.nyxen.in/api/badge/RKL-CERT-NONEXIST0.svg");
      const res = await GET(req, {
        params: Promise.resolve({ id: "RKL-CERT-NONEXIST0.svg" }),
      });
      expect(res.status).toBe(404);
      expect(await res.text()).toContain("CERTIFICATION UNAVAILABLE");
      expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining("CERTIFICATE_NOT_FOUND"));
    } finally {
      infoSpy.mockRestore();
    }
  });
});
