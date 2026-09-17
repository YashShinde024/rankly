import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";

let db = makeFakeFirestore();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => db,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    profile: null,
    profileLoading: false,
    signOutUser: vi.fn(),
    getIdToken: vi.fn(async () => null),
  }),
}));

import { makeFakeFirestore } from "./helpers/fake-firestore";
import {
  certificateIdForAudit,
  reconcileCertificationForAudit,
} from "@/lib/certification/records";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import type { SeoAuditReport } from "@/types/audit";

import { AuditHeader } from "@/components/audit/audit-header";
import VerifiedPage from "@/app/verified/page";
import CertificatePage from "@/app/certificate/[id]/page";
import CertificatePrintPage from "@/app/certificate/[id]/print/page";
import { renderCertificateDocumentHtml } from "@/components/certificate/certificate-document";
import { GET as getBadge } from "@/app/api/badge/[id]/route";

const NOW = Date.now();
const ID1 = "RKL-111122223333";
const ID2 = "RKL-444455556666";
const DOMAIN = "acme-corp.com";

const CLEAN_CHECKS = (DEMO_AUDIT.checks ?? []).map((c) => ({
  ...c,
  status: "pass" as const,
  severity: "info" as const,
}));

function seedAudit(
  id: string,
  opts: {
    report?: Partial<SeoAuditReport>;
    visibility?: "public" | "private";
    createdAtMs?: number;
    expiresAtMs?: number | null;
    domain?: string;
  } = {}
) {
  const rep: SeoAuditReport = {
    ...DEMO_AUDIT,
    id,
    domain: opts.domain ?? DOMAIN,
    url: `https://${opts.domain ?? DOMAIN}/`,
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
    ...opts.report,
  } as SeoAuditReport;

  const doc: Record<string, unknown> = {
    auditId: id,
    reportData: JSON.parse(JSON.stringify(rep)),
    userId: opts.expiresAtMs === undefined ? "owner-uid" : null,
    visibility: opts.visibility ?? "public",
    createdAt: new Date(opts.createdAtMs ?? NOW),
    updatedAt: new Date(opts.createdAtMs ?? NOW),
  };
  if (opts.expiresAtMs !== undefined && opts.expiresAtMs !== null) {
    doc.expiresAt = new Date(opts.expiresAtMs);
  }
  db._store.set(`audits/${id}`, { exists: true, data: doc });
  return rep;
}

beforeEach(() => {
  db = makeFakeFirestore();
});

describe("Rankly Comprehensive End-to-End Certification Tests (17 Requirements)", () => {
  // 1. Report CTA renders certificate action correctly
  it("1. Report CTA renders 'View & Verify Certificate' when certified", () => {
    const certifiedReport = seedAudit(ID1);
    const html = renderToStaticMarkup(
      React.createElement(AuditHeader, {
        report: certifiedReport,
        activeTab: "overview",
      })
    );
    expect(html).toContain("Rankly Certified");
    expect(html).toContain("View &amp; Verify Certificate");
    expect(html).toContain(`/certificate/${ID1}`);
  });

  it("1b. Report CTA does NOT render certificate action when not certified", () => {
    const uncertifiedReport: SeoAuditReport = {
      ...DEMO_AUDIT,
      id: ID1,
      overallScore: 85,
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 85 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 85 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 85 },
      },
    } as SeoAuditReport;
    const html = renderToStaticMarkup(
      React.createElement(AuditHeader, {
        report: uncertifiedReport,
        activeTab: "overview",
      })
    );
    expect(html).not.toContain("View &amp; Verify Certificate");
  });

  // 2. Verified Sites offers View Certificate
  it("2. Verified Sites offers View Certificate", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);
    const certId = certificateIdForAudit(ID1);

    const html = renderToStaticMarkup((await VerifiedPage()) as never);
    expect(html).toContain("View Certificate");
    expect(html).toContain(`/certificate/${certId}`);
  });

  // 3. Verified Sites offers Download Certificate
  it("3. Verified Sites offers Download Certificate", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);

    const html = renderToStaticMarkup((await VerifiedPage()) as never);
    expect(html).toContain("Download");
    expect(html).toContain(`/certificate/${ID1}/print`);
  });

  // 4. Valid certificate page renders
  it("4. Valid certificate page renders credential details and actions", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);
    const certId = certificateIdForAudit(ID1);

    const html = renderToStaticMarkup(
      (await CertificatePage({ params: Promise.resolve({ id: certId }) })) as never
    );
    expect(html).toContain("CURRENTLY CERTIFIED");
    expect(html).toContain("Certificate of Exceptional Web Visibility");
    expect(html).toContain(DOMAIN);
    expect(html).toContain(certId);
    expect(html).toContain("Download Certificate");
    expect(html).toContain("Print Certificate");
    expect(html).toContain("Get Website Badge");
    expect(html).toContain("Open Public Audit");
    expect(html).toContain("Rankly by Nyxen");
    expect(html).toContain("Yash Shinde · Founder, Nyxen");
  });

  // 5. Printable certificate renders
  it("5. Printable certificate renders without error", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);
    const certId = certificateIdForAudit(ID1);

    const res = await CertificatePrintPage({ params: Promise.resolve({ id: certId }) });
    const html = renderToStaticMarkup(res as never);
    expect(html).toContain("Certificate of Exceptional Web Visibility");
    expect(html).toContain(DOMAIN);
  });

  // 6. Printable certificate contains: Rankly logo, Rankly seal, Yash Shinde signature & title, Nyxen issuer identity
  it("6. Printable certificate contains all required credential marks and identities", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    const cert = await getVerifiedCertification(ID1);
    expect(cert).not.toBeNull();

    const html = renderCertificateDocumentHtml(cert!);
    expect(html).toContain("Certificate of Exceptional Web Visibility");
    expect(html).toContain(DOMAIN);
    expect(html).toContain("Rankly by Nyxen");
    expect(html).toContain("RANKLY CERTIFIED &#x2022; EXCEPTIONAL VISIBILITY &#x2022;");
    expect(html).toContain("Nyxen Product Issuer Official Seal");
    expect(html).toContain("Yash Shinde");
    expect(html).toContain("Founder, Nyxen");
    expect(html).toContain("Yash Shinde — Founder, Nyxen");
    expect(html).toContain(`https://rankly.nyxen.in/certificate/${cert!.certificateId}`);
  });

  // 7. Only one Rankly primary logo is rendered
  it("7. Only one Rankly primary logo is rendered in the certificate document", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);
    const { getVerifiedCertification } = await import("@/lib/certification/records");
    const cert = await getVerifiedCertification(ID1);
    const html = renderCertificateDocumentHtml(cert!);

    // Count occurrences of brand logo image
    const imgLogoMatches = (html.match(/class="rkl-brand-logo"/g) || []).length;
    const wordmarkMatches = (html.match(/class="rkl-wordmark"/g) || []).length;
    expect(imgLogoMatches + wordmarkMatches).toBe(1);
  });

  // 8. Valid certificate → valid badge
  it("8. Valid certificate resolves to a valid signed certified badge", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);
    const certId = certificateIdForAudit(ID1);

    const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`);
    const res = await getBadge(req, { params: Promise.resolve({ id: `${certId}.svg` }) });

    expect(res.status).toBe(200);
    const svg = await res.text();
    expect(svg).toContain("RANKLY CERTIFIED");
    expect(svg).toContain("Exceptional Web Visibility");
    expect(svg).toContain(DOMAIN);
    expect(svg).toContain("99");
    expect(svg).toContain("&#x2713; VERIFIED BY RANKLY");
  });

  // 9. Invalid certificate → explicit 404 + inactive fallback
  it("9. Invalid certificate renders inactive badge", async () => {
    const req = new NextRequest("https://rankly.nyxen.in/api/badge/RKL-CERT-00000000.svg");
    const res = await getBadge(req, { params: Promise.resolve({ id: "RKL-CERT-00000000.svg" }) });

    expect(res.status).toBe(404);
    const svg = await res.text();
    expect(svg).toContain("CERTIFICATION UNAVAILABLE");
    expect(svg).not.toContain("&#x2713; VERIFIED BY RANKLY");
  });

  // 10. Missing BADGE_SIGNING_SECRET → safe failure
  it("10. Missing BADGE_SIGNING_SECRET in production returns safe 503", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);
    const certId = certificateIdForAudit(ID1);

    const env = process.env as Record<string, string | undefined>;
    const prevNodeEnv = env.NODE_ENV;
    const prevSecret = env.BADGE_SIGNING_SECRET;
    env.NODE_ENV = "production";
    delete env.BADGE_SIGNING_SECRET;

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`);
      const res = await getBadge(req, { params: Promise.resolve({ id: `${certId}.svg` }) });

      expect(res.status).toBe(503);
      const svg = await res.text();
      expect(svg).toContain("CERTIFICATION UNAVAILABLE");
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("SIGNING_SECRET_MISSING"));
    } finally {
      errorSpy.mockRestore();
      if (prevNodeEnv !== undefined) env.NODE_ENV = prevNodeEnv;
      else delete env.NODE_ENV;
      if (prevSecret !== undefined) env.BADGE_SIGNING_SECRET = prevSecret;
    }
  });

  // 11. Certificate/audit score mismatch → badge invalid
  it("11. Certificate/audit score mismatch renders inactive badge", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);

    // Tamper with underlying audit score
    const auditDoc = db._store.get(`audits/${ID1}`)!;
    (auditDoc.data!.reportData as SeoAuditReport).overallScore = 98; // Mismatch with certified 99

    const certId = certificateIdForAudit(ID1);
    const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`);
    const res = await getBadge(req, { params: Promise.resolve({ id: `${certId}.svg` }) });

    expect(res.status).toBe(404);
    const svg = await res.text();
    expect(svg).toContain("CERTIFICATION UNAVAILABLE");
  });

  // 12. Legacy version → invalid
  it("12. Legacy version in certification record renders inactive badge", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);

    // Set legacy scoreVersion on stored certificate
    const certDoc = db._store.get(`certifications/${ID1}`)!;
    certDoc.data!.scoreVersion = "2";

    const certId = certificateIdForAudit(ID1);
    const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`);
    const res = await getBadge(req, { params: Promise.resolve({ id: `${certId}.svg` }) });

    expect(res.status).toBe(404);
    const svg = await res.text();
    expect(svg).toContain("CERTIFICATION UNAVAILABLE");
  });

  // 13. Superseded certification → invalid
  it("13. Superseded certification renders superseded inactive badge", async () => {
    seedAudit(ID1, { createdAtMs: NOW });
    await reconcileCertificationForAudit(ID1);

    // Newer audit supersedes ID1
    seedAudit(ID2, { createdAtMs: NOW + 5000, report: { overallScore: 100 } });
    await reconcileCertificationForAudit(ID2);

    const oldCertId = certificateIdForAudit(ID1);
    const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${oldCertId}.svg`);
    const res = await getBadge(req, { params: Promise.resolve({ id: `${oldCertId}.svg` }) });

    expect(res.status).toBe(409);
    const svg = await res.text();
    expect(svg).toContain("CERTIFICATION NO LONGER VALID");
  });

  // 14. Expired audit → invalid
  it("14. Expired audit renders expired inactive badge", async () => {
    seedAudit(ID1, { createdAtMs: NOW - 2000, expiresAtMs: NOW + 10000 });
    await reconcileCertificationForAudit(ID1);

    // Expire audit
    const auditDoc = db._store.get(`audits/${ID1}`)!;
    auditDoc.data!.expiresAt = new Date(NOW - 100);

    const certId = certificateIdForAudit(ID1);
    const req = new NextRequest(`https://rankly.nyxen.in/api/badge/${certId}.svg`);
    const res = await getBadge(req, { params: Promise.resolve({ id: `${certId}.svg` }) });

    expect(res.status).toBe(410);
    const svg = await res.text();
    expect(svg).toContain("CERTIFICATION EXPIRED");
  });

  // 15. Current valid certification → Verified Sites entry
  it("15. Current valid certification appears in Verified Sites directory", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);

    const html = renderToStaticMarkup((await VerifiedPage()) as never);
    expect(html).toContain(DOMAIN);
    expect(html).toContain("Overall 99");
  });

  // 16. Verified Sites entry → certificate page
  it("16. Verified Sites entry links directly to the certificate verification page", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);
    const certId = certificateIdForAudit(ID1);

    const html = renderToStaticMarkup((await VerifiedPage()) as never);
    expect(html).toContain(`href="/certificate/${certId}"`);
  });

  // 17. Verified Sites entry → printable certificate
  it("17. Verified Sites entry links directly to the printable certificate download", async () => {
    seedAudit(ID1);
    await reconcileCertificationForAudit(ID1);

    const html = renderToStaticMarkup((await VerifiedPage()) as never);
    expect(html).toContain(`href="/certificate/${ID1}/print"`);
  });
});
