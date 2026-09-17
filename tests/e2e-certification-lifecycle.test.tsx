import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * END-TO-END lifecycle verification (mocked Firestore, real code paths):
 *
 *  1. high-quality qualifying audit completes
 *  2. certification is persisted
 *  3. Verified-sites row is created
 *  4. /verified renders WITHOUT authentication
 *  5. certificate verification page resolves
 *  6. printable certificate document renders
 *  7. certificate document carries all official fields
 *  8. newer NON-qualifying public audit completes
 *  9. old certification is no longer current
 * 10. Verified-sites row is removed
 * 11. historical record remains, marked superseded
 * 12. private audits never affect public state
 */

let db = makeFakeFirestore();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => db,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ user: null, loading: false, profile: null, profileLoading: false, signOutUser: vi.fn() }),
}));

import { makeFakeFirestore } from "./helpers/fake-firestore";
import {
  reconcileCertificationForAudit,
  listVerifiedSites,
  getVerifiedCertification,
  certificateIdForAudit,
} from "@/lib/certification/records";
import VerifiedPage from "../src/app/verified/page";
import CertificatePage from "../src/app/certificate/[id]/page";
import CertificatePrintPage from "../src/app/certificate/[id]/print/page";
import { GET as verifiedApi } from "../src/app/api/verified/route";
import { renderToStaticMarkup } from "react-dom/server";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import type { SeoAuditReport } from "@/types/audit";

const NOW = Date.now();
const GOOD_ID = "RKL-AAAAAAAAAAAA";
const BAD_ID = "RKL-BBBBBBBBBBBB";
const PRIVATE_ID = "RKL-CCCCCCCCCCCC";
const DOMAIN = "e2e-lifecycle.test";

const CLEAN_CHECKS = (DEMO_AUDIT.checks ?? []).map((c) => ({ ...c, status: "pass" as const, severity: "info" as const }));

/**
 * A realistic gate-passing audit as the real pipeline would persist it:
 * every check passes, complete evidence, all pillars at 100.
 */
function qualifyingReport(id: string, domain: string): SeoAuditReport {
  return {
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
}

function persistAudit(id: string, domain: string, report: SeoAuditReport, opts: { visibility?: "public" | "private"; createdAtMs?: number } = {}): void {
  db._store.set(`audits/${id}`, {
    exists: true,
    data: {
      auditId: id,
      reportData: JSON.parse(JSON.stringify(report)),
      userId: opts.visibility === "private" ? "owner-uid" : null,
      visibility: opts.visibility ?? "public",
      createdAt: new Date(opts.createdAtMs ?? NOW),
      updatedAt: new Date(opts.createdAtMs ?? NOW),
      ...(opts.visibility === "private" ? {} : { expiresAt: new Date(NOW + 7 * 24 * 60 * 60 * 1000) }),
    },
  });
}

beforeEach(() => {
  db = makeFakeFirestore();
});

describe("E2E: certification + verified-sites + certificate lifecycle", () => {
  it("walks the complete 12-step lifecycle", async () => {
    /* 1-2. Qualifying public audit completes → certification persisted. */
    persistAudit(GOOD_ID, DOMAIN, qualifyingReport(GOOD_ID, DOMAIN), { createdAtMs: NOW });
    const reconcile = await reconcileCertificationForAudit(GOOD_ID);
    expect(reconcile.action).toBe("certified");
    const certDoc = db._store.get(`certifications/${GOOD_ID}`)!.data!;
    expect(certDoc).toMatchObject({
      auditId: GOOD_ID,
      domain: DOMAIN,
      overallScore: 100,
      status: "certified",
      scoreVersion: "3",
      verificationVersion: "3",
    });
    const certificateId = certificateIdForAudit(GOOD_ID);
    expect(certDoc.certificateId).toBe(certificateId);

    /* 3. Verified-sites row created. */
    const rows = await listVerifiedSites(50);
    expect(rows.map((r) => r.domain)).toEqual([DOMAIN]);

    /* 4. /verified renders WITHOUT authentication. */
    const lbHtml = renderToStaticMarkup(await VerifiedPage());
    expect(lbHtml).toContain(DOMAIN);
    expect(lbHtml).toContain(`href="/certificate/${certificateId}"`);
    expect(lbHtml).toContain(`href="/certificate/RKL-AAAAAAAAAAAA/print"`);
    expect(lbHtml).not.toContain("Sign in to view");

    /* 5. Certificate verification page resolves (audit ID and domain). */
    const verifyHtml = renderToStaticMarkup(await CertificatePage({ params: Promise.resolve({ id: GOOD_ID }) }));
    expect(verifyHtml).toContain("CURRENTLY CERTIFIED");
    expect(verifyHtml).toContain(certificateId);
    expect(verifyHtml).toContain("Download Certificate");
    expect(verifyHtml).toContain("Print Certificate");
    const byDomainHtml = renderToStaticMarkup(await CertificatePage({ params: Promise.resolve({ id: DOMAIN }) }));
    expect(byDomainHtml).toContain("CURRENTLY CERTIFIED");

    /* 6-7. Printable certificate document renders with all official fields. */
    const docEl = await CertificatePrintPage({ params: Promise.resolve({ id: GOOD_ID }) });
    const docRoot = docEl.props.children[1];
    const docHtml = docRoot.props.dangerouslySetInnerHTML.__html as string;
    for (const field of [
      "Rankly Certification",
      "Certificate of Exceptional Web Visibility",
      DOMAIN,
      "100",
      certificateId,
      GOOD_ID,
      "Rankly by Nyxen",
      "RUBRIC / VERIF.",
      "does not",
    ]) {
      expect(docHtml, `certificate document missing: ${field}`).toContain(field);
    }

    /* 8. Newer NON-qualifying public audit completes. */
    const failing = {
      ...qualifyingReport(BAD_ID, DOMAIN),
      id: BAD_ID,
      overallScore: 85,
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 85 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 85 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 85 },
      },
      checks: (DEMO_AUDIT.checks ?? []).map((c) => ({ ...c, status: "warning" as const, severity: "medium" as const })),
    } as SeoAuditReport;
    persistAudit(BAD_ID, DOMAIN, failing, { createdAtMs: NOW + 60_000 });
    const reconcileBad = await reconcileCertificationForAudit(BAD_ID);
    expect(reconcileBad.action).toBe("invalidated");

    /* 9. Old certification no longer current. */
    expect(await getVerifiedCertification(GOOD_ID)).toBeNull();
    expect(await getVerifiedCertification(DOMAIN)).toBeNull();
    const verifyAfterHtml = renderToStaticMarkup(await CertificatePage({ params: Promise.resolve({ id: GOOD_ID }) }));
    expect(verifyAfterHtml).toContain("CERTIFICATION SUPERSEDED");

    /* 10. Verified-sites row removed. */
    expect(await listVerifiedSites(50)).toEqual([]);
    const lbAfterHtml = renderToStaticMarkup(await VerifiedPage());
    expect(lbAfterHtml).toContain("No verified websites yet");
    expect(lbAfterHtml).not.toContain(DOMAIN);

    /* 11. Historical record remains, marked superseded (auditability). */
    const historical = db._store.get(`certifications/${GOOD_ID}`)!.data!;
    expect(historical.status).toBe("superseded");
    expect(historical.overallScore).toBe(100); // score data retained for audit

    /* 12. Private audits never affect public state. */
    persistAudit(PRIVATE_ID, DOMAIN, qualifyingReport(PRIVATE_ID, DOMAIN), {
      visibility: "private",
      createdAtMs: NOW + 120_000,
    });
    const reconcilePrivate = await reconcileCertificationForAudit(PRIVATE_ID);
    expect(reconcilePrivate.action).toBe("skipped-private");
    expect(db._store.get(`certifications/${PRIVATE_ID}`) === undefined ||
      db._store.get(`certifications/${PRIVATE_ID}`)!.exists === false).toBe(true);
    // A private audit cannot resurrect the Verified-sites row.
    expect(await listVerifiedSites(50)).toEqual([]);

    /* Public API reflects the same state without auth. */
    const apiRes = await verifiedApi();
    expect(apiRes.status).toBe(200);
    const apiBody = (await apiRes.json()) as { entries: unknown[] };
    expect(apiBody.entries).toEqual([]);
  });

  it("a newer qualifying audit restores the verified-sites entry with a fresh certificate", async () => {
    persistAudit(GOOD_ID, DOMAIN, qualifyingReport(GOOD_ID, DOMAIN), { createdAtMs: NOW });
    await reconcileCertificationForAudit(GOOD_ID);

    const failing = {
      ...qualifyingReport(BAD_ID, DOMAIN),
      id: BAD_ID,
      overallScore: 85,
      pillars: {
        seo: { ...DEMO_AUDIT.pillars.seo, score: 85 },
        aeo: { ...DEMO_AUDIT.pillars.aeo, score: 85 },
        geo: { ...DEMO_AUDIT.pillars.geo, score: 85 },
      },
    } as SeoAuditReport;
    persistAudit(BAD_ID, DOMAIN, failing, { createdAtMs: NOW + 60_000 });
    await reconcileCertificationForAudit(BAD_ID);
    expect(await listVerifiedSites(50)).toEqual([]);

    // Recovery: an even newer audit qualifies again.
    const RECOVERY_ID = "RKL-DDDDDDDDDDDD";
    persistAudit(RECOVERY_ID, DOMAIN, qualifyingReport(RECOVERY_ID, DOMAIN), { createdAtMs: NOW + 120_000 });
    const res = await reconcileCertificationForAudit(RECOVERY_ID);
    expect(res.action).toBe("certified");

    const rows = await listVerifiedSites(50);
    expect(rows.map((r) => r.auditId)).toEqual([RECOVERY_ID]);
    expect(rows[0].certificateId).toBe(certificateIdForAudit(RECOVERY_ID));
    // The superseded history is preserved.
    expect(db._store.get(`certifications/${GOOD_ID}`)!.data!.status).toBe("superseded");
  });
});
