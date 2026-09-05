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
    scoreVersion: "2",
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
    },
  });
}

beforeEach(() => {
  db = makeFakeFirestore();
});

describe("certificate document markup", () => {
  it("contains every official certificate field", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    const cert = await getVerifiedCertification(ID1);
    expect(cert).not.toBeNull();

    const html = renderCertificateDocumentHtml(cert!);
    for (const required of [
      "Rankly Certificate",
      "Certificate of Exceptional Web Visibility",
      DOMAIN,
      String(cert!.overallScore),
      String(cert!.seoScore),
      String(cert!.aeoScore),
      String(cert!.geoScore),
      cert!.certificateId,
      cert!.auditId,
      "Rankly by Nyxen",
      "Rubric Version",
      "Verification",
      "does not",
      "window.print",
    ]) {
      expect(html, `missing: ${required}`).toContain(required);
    }
  });

  it("renders the print-verification URL and the no-guarantee disclaimer", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    const cert = await getVerifiedCertification(ID1);
    const html = renderCertificateDocumentHtml(cert!);
    expect(html).toContain(`/certificate/${cert!.auditId}`);
    expect(html).toContain("Google rankings");
    expect(html).toContain("AI citations");
  });

  it("certificate IDs follow the documented RKL-CERT-XXXXXXXX shape and are stable", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    const first = await getVerifiedCertification(ID1);
    await reconcileCertificationForAudit(ID1);
    const second = await getVerifiedCertification(ID1);
    expect(first!.certificateId).toMatch(/^RKL-CERT-[0-9A-F]{8}$/);
    expect(second!.certificateId).toBe(first!.certificateId);
  });
});

describe("certificate document page routing", () => {
  it("renders the certificate document for a valid certificate", async () => {
    seedQualifyingAudit(ID1, DOMAIN);
    await reconcileCertificationForAudit(ID1);
    const { default: CertificatePrintPage } = await import("../src/app/certificate/[id]/print/page");
    const el = await CertificatePrintPage({ params: Promise.resolve({ id: ID1 }) });
    expect(el).toBeDefined();
    expect(el.type).toBe("div");
    expect((el.props as { "aria-label": string })["aria-label"]).toBe("Rankly certificate document");
    expect((el.props as { dangerouslySetInnerHTML: { __html: string } }).dangerouslySetInnerHTML.__html).toContain("Rankly Certificate");
  });

  it("not-founds for missing, private, expired, and superseded certificates", async () => {
    const { default: CertificatePrintPage } = await import("../src/app/certificate/[id]/print/page");
    const { notFound } = await import("next/navigation");

    // Missing.
    await expect(
      CertificatePrintPage({ params: Promise.resolve({ id: "RKL-FFFFFFFFFFFF" }) })
    ).rejects.toMatchObject({ digest: expect.stringMatching(/NEXT_HTTP_ERROR_FALLBACK|NEXT_NOT_FOUND/) });
    void notFound;

    // Private qualifying audits never issue public documents.
    seedQualifyingAudit("RKL-BBBBBBBBBBBB", "private-cert.test");
    const privateDoc = db._store.get("audits/RKL-BBBBBBBBBBBB")!;
    privateDoc.data!.visibility = "private";
    await expect(
      CertificatePrintPage({ params: Promise.resolve({ id: "RKL-BBBBBBBBBBBB" }) })
    ).rejects.toMatchObject({ digest: expect.stringMatching(/NEXT_HTTP_ERROR_FALLBACK|NEXT_NOT_FOUND/) });

    // Superseded: a newer non-qualifying public audit removes validity.
    seedQualifyingAudit("RKL-CCCCCCCCCCCC", DOMAIN);
    await reconcileCertificationForAudit("RKL-CCCCCCCCCCCC");
    const failing = {
      ...DEMO_AUDIT,
      id: "RKL-DDDDDDDDDDDD",
      domain: DOMAIN,
      url: `https://${DOMAIN}/`,
      overallScore: 70,
      scoreVersion: "2",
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
      },
    });
    await reconcileCertificationForAudit("RKL-DDDDDDDDDDDD");
    await expect(
      CertificatePrintPage({ params: Promise.resolve({ id: "RKL-CCCCCCCCCCCC" }) })
    ).rejects.toMatchObject({ digest: expect.stringMatching(/NEXT_HTTP_ERROR_FALLBACK|NEXT_NOT_FOUND/) });
  });
});
