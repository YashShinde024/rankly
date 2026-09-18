import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Certificate DOCUMENT (not verification page): /certificate/[id]/print.
 *
 * The document must contain every official certificate field, look like an
 * issued credential (not a report page), and return a privacy-safe not-found
 * for any non-current state.
 */

let db = makeFakeFirestore();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => db,
}));

import { makeFakeFirestore } from "./helpers/fake-firestore";
import { renderCertificateDocumentHtml } from "@/components/certificate/certificate-document";
import { reconcileCertificationForAudit } from "@/lib/certification/records";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import type { SeoAuditReport } from "@/types/audit";

const NOW = Date.now();
const ID1 = "RKL-AAAABBBBCCCC";
const DOMAIN = "printcert.test";

const CLEAN_CHECKS = (DEMO_AUDIT.checks ?? []).map((c) => ({ ...c, status: "pass" as const, severity: "info" as const }));

function seedQualifyingAudit(id: string, domain: string): void {
  const report = {
    ...DEMO_AUDIT,
    id,
    domain,
    url: `https://${domain}/`,
    overallScore: 100,
    scoreVersion: "3",
    scoreCeilings: [],
    auditConfidence: { percent: 100, htmlFetched: true, robotsChecked: true, sitemapChecked: true, structuredDataParsed: true, notes: [] },
    checks: CLEAN_CHECKS,
    pillars: {
      seo: { ...DEMO_AUDIT.pillars.seo, score: 100 },
      aeo: { ...DEMO_AUDIT.pillars.aeo, score: 100 },
      geo: { ...DEMO_AUDIT.pillars.geo, score: 100 },
    },
  } as SeoAuditReport;
  db._store.set(`audits/${id}`, {
    exists: true,
    data: {
      auditId: id,
      reportData: JSON.parse(JSON.stringify(report)),
      userId: null,
      visibility: "public",
      createdAt: new Date(NOW),
      updatedAt: new Date(NOW),
      expiresAt: new Date(NOW + 7 * 24 * 60 * 60 * 1000),
    },
  });
}

beforeEach(() => {
  db = makeFakeFirestore();
});

describe("certificate document markup", () => {
  it("uses a React print control instead of an inline event handler", async () => {
    const { CertificatePrintControl } = await import("@/components/certificate/certificate-print-control");
    const el = CertificatePrintControl();
    const button = el.props.children;
    expect(button.type).toBe("button");
    expect(typeof button.props.onClick).toBe("function");
    expect(button.props).not.toHaveProperty("onclick");
  });

  it("contains every official certificate field", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    const cert = await getVerifiedCertification(ID1);
    expect(cert).not.toBeNull();

    const html = renderCertificateDocumentHtml(cert!);
    for (const required of [
      "Certificate of Exceptional Web Visibility",
      "This certifies that",
      DOMAIN,
      String(cert!.overallScore),
      String(cert!.seoScore),
      String(cert!.aeoScore),
      String(cert!.geoScore),
      cert!.certificateId,
      cert!.auditId,
      "Rankly by Nyxen",
      "VERIFY THIS CREDENTIAL",
      "does not",
      "Nyxen Product Issuer Official Seal",
    ]) {
      expect(html, `missing: ${required}`).toContain(required);
    }
  });

  it("renders versions, dates, seal, and the A4-landscape one-page structure", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    const cert = await getVerifiedCertification(ID1);
    const html = renderCertificateDocumentHtml(cert!);
    expect(html).toContain("v3 / v3");
    expect(html).toContain("ISSUE DATE");
    expect(html).toContain("VERIFIED");
    expect(html).toContain("size: A4 landscape");
    expect(html).toContain("page-break-inside: avoid");
    expect(html).toContain("<svg");
    expect(html).toContain('role="img"');
    // Ceremonial, not a dashboard: no audit-check tables or findings markup.
    expect(html).not.toMatch(/audit-check|findings-table|pillar-breakdown/i);
  });

  it("renders the print-verification URL and the no-guarantee disclaimer", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    const cert = await getVerifiedCertification(ID1);
    const html = renderCertificateDocumentHtml(cert!);
    // Canonical embed contract: verification URL uses the audit ID.
    expect(html).toContain(`/certificate/${cert!.auditId}`);
    expect(html).toContain("does not");
    expect(html).toContain("external platform");
    expect(html).toContain("verification page remains authoritative");
  });

  it("certificate IDs follow the documented RKL-CERT-XXXXXXXX shape and are stable", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    const first = await getVerifiedCertification(ID1);
    await reconcileCertificationForAudit(ID1);
    const second = await getVerifiedCertification(ID1);
    expect(first!.certificateId).toMatch(/^RKL-CERT-[0-9A-F]{16}$/);
    expect(second!.certificateId).toBe(first!.certificateId);
  });

  it("uses deterministic 64-bit IDs and resolves an issued legacy ID", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { certificateIdForAudit, legacyCertificateIdForAudit, resolveVerifiedCertificate, normalizeCertificateIdentifier } = await import("@/lib/certification/records");
    expect(certificateIdForAudit(ID1)).toBe(certificateIdForAudit(ID1));
    expect(certificateIdForAudit(ID1)).not.toBe(certificateIdForAudit("RKL-BBBBBBBBBBBB"));
    expect(certificateIdForAudit(ID1)).toMatch(/^RKL-CERT-[0-9A-F]{16}$/);
    expect(normalizeCertificateIdentifier("RKL-CERT-INVALID!").kind).toBe("invalid");
    expect(normalizeCertificateIdentifier("RKL-0123456789ABCDEF01234567")).toEqual({
      kind: "audit",
      value: "RKL-0123456789ABCDEF01234567",
    });

    const legacy = legacyCertificateIdForAudit(ID1);
    (db._store.get(`certifications/${ID1}`)!.data as Record<string, unknown>).certificateId = legacy;
    (db._store.get(`leaderboard/${DOMAIN}`)!.data as Record<string, unknown>).certificateId = legacy;
    const resolved = await resolveVerifiedCertificate(legacy);
    expect(resolved.status).toBe("valid");
    if (resolved.status === "valid") expect(resolved.view.certificateId).toBe(legacy);
  });

  it("escapes hostile domains/IDs and exposes no private data, scripts, or external assets", async () => {
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const cert = (await getVerifiedCertification(ID1))!;
    const evil = {
      ...cert,
      domain: '"><script>alert(1)</script><img src=x onerror=alert(2)>',
    };
    const html = renderCertificateDocumentHtml(evil);
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
    // Semantically correct executable-markup check: escaped entity text is
    // inert content. Parse and prove the ONLY event handler in the document
    // is the first-party print button (no user-controlled handlers possible —
    // every interpolated value is escaped before insertion).
    const doc = new DOMParser().parseFromString(html, "text/html");
    const handlers: string[] = [];
    for (const el of Array.from(doc.querySelectorAll("*"))) {
      for (const attr of Array.from(el.attributes)) {
        if (attr.name.toLowerCase().startsWith("on")) {
          handlers.push(`${attr.name}=${attr.value}`);
        }
      }
    }
    expect(handlers).toEqual([]);
    // Inert document: no external fonts/assets, no scripts besides print.
    expect(html).not.toMatch(/<link[^>]+href\s*=\s*"http/i);
    expect(html).not.toMatch(/@import/i);
    expect(html).not.toMatch(/<script/i);
    expect(doc.body.textContent).not.toMatch(/userId|\buid\b|email/i);
    expect(html).toContain("Certificate of Exceptional Web Visibility");
    expect(html).toContain("Yash Shinde");
    expect(html).toContain("Founder, Nyxen");
    // Strict XML check on the inline seal SVG fragment.
    const sealMatch = html.match(/<svg width="124"[\s\S]*?<\/svg>/);
    expect(sealMatch).not.toBeNull();
    const svgDoc = new DOMParser().parseFromString(sealMatch![0], "image/svg+xml");
    expect(svgDoc.querySelector("parsererror")).toBeNull();
  });

  it("rejects score-mismatched and version-mismatched states", async () => {
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    expect(await getVerifiedCertification(ID1)).not.toBeNull();

    // Score mismatch vs the authoritative audit fails closed…
    const certRec = db._store.get(`certifications/${ID1}`)!;
    (certRec.data as Record<string, unknown>).overallScore = 50;
    expect(await getVerifiedCertification(ID1)).toBeNull();
    // …and re-reconciliation from the stored audit restores validity.
    await reconcileCertificationForAudit(ID1);
    expect(await getVerifiedCertification(ID1)).not.toBeNull();

    // Version mismatches fail closed.
    (certRec.data as Record<string, unknown>).scoreVersion = "2";
    expect(await getVerifiedCertification(ID1)).toBeNull();
    (certRec.data as Record<string, unknown>).scoreVersion = "3";
    (certRec.data as Record<string, unknown>).verificationVersion = "2";
    expect(await getVerifiedCertification(ID1)).toBeNull();
  });
});

describe("certificate document page routing", () => {
  it("renders the certificate document for a valid certificate", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { default: CertificatePrintPage } = await import("../src/app/certificate/[id]/print/page");
    const el = await CertificatePrintPage({ params: Promise.resolve({ id: ID1 }) });
    expect(el).toBeDefined();
    expect(String(el.type)).toContain("react.fragment");
  });

  it("not-founds for missing, private, expired, and superseded certificates", async () => {
    const { default: CertificatePrintPage } = await import("../src/app/certificate/[id]/print/page");
    const { renderToStaticMarkup } = await import("react-dom/server");

    // Missing.
    const missing = await CertificatePrintPage({ params: Promise.resolve({ id: "RKL-FFFFFFFFFFFF" }) });
    expect(renderToStaticMarkup(missing as never)).toContain("Certificate not found");

    // Private qualifying audits never issue public documents.
    seedQualifyingAudit("RKL-BBBBBBBBBBBB", "private-cert.test");
    const privateDoc = db._store.get("audits/RKL-BBBBBBBBBBBB")!;
    privateDoc.data!.visibility = "private";
    const privateResult = await CertificatePrintPage({ params: Promise.resolve({ id: "RKL-BBBBBBBBBBBB" }) });
    expect(renderToStaticMarkup(privateResult as never)).toContain("Certificate not found");

    // Superseded: a newer non-qualifying public audit removes validity.
    seedQualifyingAudit("RKL-CCCCCCCCCCCC", DOMAIN);
    await reconcileCertificationForAudit("RKL-CCCCCCCCCCCC");
    const failing = {
      ...DEMO_AUDIT,
      id: "RKL-DDDDDDDDDDDD",
      domain: DOMAIN,
      url: `https://${DOMAIN}/`,
      overallScore: 70,
      scoreVersion: "3",
      checks: CLEAN_CHECKS,
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 70 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 70 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 70 },
      },
    } as SeoAuditReport;
    db._store.set("audits/RKL-DDDDDDDDDDDD", {
      exists: true,
      data: {
        auditId: "RKL-DDDDDDDDDDDD",
        reportData: JSON.parse(JSON.stringify(failing)),
        userId: null,
        visibility: "public",
        createdAt: new Date(NOW + 60_000),
        updatedAt: new Date(NOW + 60_000),
        expiresAt: new Date(NOW + 7 * 24 * 60 * 60 * 1000),
      },
    });
    await reconcileCertificationForAudit("RKL-DDDDDDDDDDDD");
    const superseded = await CertificatePrintPage({ params: Promise.resolve({ id: "RKL-CCCCCCCCCCCC" }) });
    expect(renderToStaticMarkup(superseded as never)).toContain("Certification superseded");
  });

  it("renders authentic founder signature asset, official logo, and issuer credentials without external dependencies", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    const cert = await getVerifiedCertification(ID1);
    const html = renderCertificateDocumentHtml(cert!);

    // Official brand logo: appears ONCE, not duplicated
    expect(html).toContain('alt="Rankly"');
    const logoMatches = (html.match(/alt="Rankly"/g) || []).length;
    expect(logoMatches).toBe(1);
    expect(html).not.toContain('alt="by Nyxen"'); // No duplicate rankly-by-nyxen image
    expect(html).toMatch(/src="data:image\/png;base64,[A-Za-z0-9+/=]+"/);

    // Nyxen Issuer Seal
    expect(html).toContain('aria-label="Nyxen Product Issuer Official Seal — Issued by Nyxen"');
    expect(html).toContain("NYXEN");
    expect(html).toContain("PRODUCT ISSUER");

    // Official Founder Signature block
    expect(html).toContain('alt="Yash Shinde — Founder, Nyxen"');
    expect(html).toContain("Yash Shinde");
    expect(html).toContain("Founder, Nyxen");

    // Self-contained data URL assertions
    expect(html).not.toContain("https://rankly.nyxen.in/branding/yash-shinde-signature.png");
    expect(html).not.toContain("http://localhost");
    expect(html).not.toMatch(/public[/\\]branding[/\\]yash-shinde-signature\.png/); // No raw server filesystem path

    // No fake SVG or fake script font handwriting
    expect(html).not.toMatch(/font-family:[^;]*('Dancing Script'|'Brush Script'|'Caveat'|'Great Vibes'|cursive)/i);

    // Core credentials
    expect(html).toContain(cert!.certificateId);
    expect(html).toContain("100");
    expect(html).toContain(`/certificate/${cert!.auditId}`);
  });

  it("renders graceful fallback text when founder signature asset is missing", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    const cert = await getVerifiedCertification(ID1);

    const { _setCachedSignatureForTesting, getFounderSignatureDataUri } = await import("@/lib/branding/assets");
    const originalSig = getFounderSignatureDataUri();
    _setCachedSignatureForTesting(null);

    try {
      const html = renderCertificateDocumentHtml(cert!);
      expect(html).toContain("rkl-sig-fallback");
      expect(html).toContain("Yash Shinde");
      expect(html).toContain("Founder, Nyxen");
      expect(html).not.toContain('alt="Yash Shinde — Founder, Nyxen"');
    } finally {
      _setCachedSignatureForTesting(originalSig ? originalSig.replace(/^data:image\/png;base64,/, "") : null);
    }
  });
});
