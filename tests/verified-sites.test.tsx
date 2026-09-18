import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Verified Sites directory: listing/ordering, public APIs, page states,
 * privacy guarantees, and the absence of any ranking/leaderboard surface.
 */

let db = makeFakeFirestore();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => db,
  FirebaseAdminUnavailableError: class FirebaseAdminUnavailableError extends Error {},
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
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
  resolveCertificationState,
  listVerifiedSites,
  validateDirectoryRow,
} from "@/lib/certification/records";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import type { SeoAuditReport } from "@/types/audit";

const NOW = Date.now();
let seq = 0;
const nextId = () => `RKL-${(++seq).toString(16).padStart(12, "0").toUpperCase()}`;

const CLEAN_CHECKS = (DEMO_AUDIT.checks ?? []).map((c) => ({ ...c, status: "pass" as const, severity: "info" as const }));

function seedAudit(
  id: string,
  domain: string,
  score: number,
  opts: { createdAtMs?: number; visibility?: "public" | "private"; expiresAtMs?: number | null } = {}
) {
  const report = {
    ...DEMO_AUDIT,
    id,
    domain,
    url: `https://${domain}/`,
    overallScore: score,
    scoreVersion: "3",
    scoreCeilings: [],
    auditConfidence: { percent: 100, htmlFetched: true, robotsChecked: true, sitemapChecked: true, structuredDataParsed: true, notes: [] },
    checks: CLEAN_CHECKS,
    pillars: {
      seo: { ...DEMO_AUDIT.pillars.seo, score: Math.min(100, score + 1) },
      aeo: { ...DEMO_AUDIT.pillars.aeo, score: score >= 97 ? score : Math.max(0, score - 1) },
      geo: { ...DEMO_AUDIT.pillars.geo, score },
    },
  } as SeoAuditReport;
  const doc: Record<string, unknown> = {
    auditId: id,
    reportData: JSON.parse(JSON.stringify(report)),
    userId: "owner-uid",
    visibility: opts.visibility ?? "public",
    createdAt: new Date(opts.createdAtMs ?? NOW),
    updatedAt: new Date(opts.createdAtMs ?? NOW),
  };
  if (opts.expiresAtMs !== undefined && opts.expiresAtMs !== null) {
    doc.expiresAt = new Date(opts.expiresAtMs);
  }
  db._store.set(`audits/${id}`, { exists: true, data: doc });
  return id;
}

beforeEach(() => {
  db = makeFakeFirestore();
  seq = 0;
});

describe("verified-sites listing", () => {
  it("orders newest certification first with a deterministic domain tie-break (no score ranking)", async () => {
    const older = seedAudit(nextId(), "older.test", 98, { createdAtMs: NOW });
    const newer = seedAudit(nextId(), "newer.test", 98, { createdAtMs: NOW + 2000 });
    await reconcileCertificationForAudit(older);
    await reconcileCertificationForAudit(newer);
    const entries = await listVerifiedSites(50);
    // Newest first even though scores tie — position implies recency, not quality.
    expect(entries.map((e) => e.domain)).toEqual(["newer.test", "older.test"]);
  });

  it("breaks certifiedAt ties deterministically by domain", async () => {
    const b = seedAudit(nextId(), "b-tie.test", 99, { createdAtMs: NOW });
    const a = seedAudit(nextId(), "a-tie.test", 99, { createdAtMs: NOW });
    await reconcileCertificationForAudit(b);
    await reconcileCertificationForAudit(a);
    const again = await listVerifiedSites(50);
    expect(again.map((e) => e.domain)).toEqual(["a-tie.test", "b-tie.test"]);
    expect(await listVerifiedSites(50)).toEqual(again);
  });

  it("exposes only safe public fields including certificateId", async () => {
    const id = seedAudit(nextId(), "safe.test", 99);
    await reconcileCertificationForAudit(id);
    const entries = await listVerifiedSites(50);
    expect(entries).toHaveLength(1);
    const keys = Object.keys(entries[0]).sort();
    expect(keys).toEqual(
      ["aeoScore", "auditId", "certificateId", "certifiedAt", "confidencePercent", "domain", "geoScore", "overallScore", "seoScore", "scoreVersion", "status", "verificationVersion"].sort()
    );
    expect(entries[0].certificateId).toMatch(/^RKL-CERT-[0-9A-F]{16}$/);
  });

  it("a 97-score audit qualifies but a 96-score audit does not", async () => {
    const ok = seedAudit(nextId(), "qualifies.test", 97, { createdAtMs: NOW });
    const low = seedAudit(nextId(), "below.test", 96, { createdAtMs: NOW + 1000 });
    await reconcileCertificationForAudit(ok);
    await reconcileCertificationForAudit(low);
    const entries = await listVerifiedSites(50);
    expect(entries.map((e) => e.domain)).toEqual(["qualifies.test"]);
  });

  it("excludes expired, private, and failing entries", async () => {
    const ok = seedAudit(nextId(), "ok.test", 99, { createdAtMs: NOW });
    seedAudit(nextId(), "expired.test", 99, { createdAtMs: NOW - 1000, expiresAtMs: NOW - 500 });
    seedAudit(nextId(), "priv.test", 99, { createdAtMs: NOW - 2000, visibility: "private" });
    seedAudit(nextId(), "low.test", 80, { createdAtMs: NOW - 3000 });
    await reconcileCertificationForAudit(ok);
    const entries = await listVerifiedSites(50);
    expect(entries.map((e) => e.domain)).toEqual(["ok.test"]);
  });

  it("drops rows whose denormalized expiry has passed (TTL path) without reading the audit", async () => {
    const id = seedAudit(nextId(), "gone.test", 99);
    await reconcileCertificationForAudit(id);
    expect(await listVerifiedSites(50)).toHaveLength(1);
    // Simulate wall-clock advance past the denormalized retention deadline:
    // the directory excludes the row via pure index validation — and cleans it.
    const row = db._store.get("leaderboard/gone.test")!;
    (row.data as Record<string, unknown>).auditExpiresAtMs = NOW - 1000;
    expect(await listVerifiedSites(50)).toEqual([]);
    const rec = db._store.get("leaderboard/gone.test");
    expect(rec == null || rec.exists === false).toBe(true);
  });

  it("duplicate domains cannot create duplicate directory entries", async () => {
    const first = seedAudit(nextId(), "dup.test", 98, { createdAtMs: NOW });
    await reconcileCertificationForAudit(first);
    const second = seedAudit(nextId(), "dup.test", 99, { createdAtMs: NOW + 5000 });
    await reconcileCertificationForAudit(second);
    const entries = await listVerifiedSites(50);
    expect(entries.filter((e) => e.domain === "dup.test")).toHaveLength(1);
    expect(entries[0]).toMatchObject({ domain: "dup.test", overallScore: 99 });
  });

  it("purges rows for hard-deleted audits on next reconcile (no orphaned rows)", async () => {
    const id = seedAudit(nextId(), "purged.test", 99);
    await reconcileCertificationForAudit(id);
    expect(await listVerifiedSites(50)).toHaveLength(1);
    db._store.delete(`audits/${id}`);
    // Out-of-band deletion is reconciled explicitly (the same path account
    // cleanup uses) — the directory never serves the orphan afterwards.
    await reconcileCertificationForAudit(id);
    expect(await listVerifiedSites(50)).toEqual([]);
  });

  it("rejects and cleans an otherwise valid index row when its audit disappears", async () => {
    const id = seedAudit(nextId(), "resolver-guard.test", 99);
    await reconcileCertificationForAudit(id);
    expect(await listVerifiedSites(50)).toHaveLength(1);

    // Simulate an out-of-band retention/deletion cleanup that has not yet
    // reached the denormalized index. The directory must use the same
    // authoritative resolver as /certificate/[id], not advertise the row.
    db._store.delete(`audits/${id}`);
    expect(await listVerifiedSites(50)).toEqual([]);
    expect(db._store.get("leaderboard/resolver-guard.test")?.exists).toBe(false);
  });

  it("throws FirebaseAdminUnavailableError without a database instead of returning empty list", async () => {
    db = null as never;
    await expect(listVerifiedSites(10)).rejects.toThrow();
  });

  it("50 stale rows cannot hide a valid row below them", async () => {
    for (let i = 0; i < 50; i++) {
      db._store.set(`leaderboard/stale-${i}.test`, {
        exists: true,
        data: {
          certificateId: `RKL-CERT-STALE${String(i).padStart(4, "0")}`,
          domain: `stale-${i}.test`,
          auditId: `RKL-STALE${String(i).padStart(6, "0")}`,
          overallScore: 100,
          seoScore: 100,
          aeoScore: 100,
          geoScore: 100,
          confidencePercent: 100,
          certifiedAt: new Date(NOW + 60_000),
          auditCreatedAt: new Date(NOW - 1000),
          updatedAt: new Date(NOW - 1000),
          status: "certified",
          scoreVersion: "3",
          verificationVersion: "3",
        },
      });
    }
    const valid = seedAudit(nextId(), "buried-valid.test", 98, { createdAtMs: NOW });
    await reconcileCertificationForAudit(valid);

    const entries = await listVerifiedSites(10);
    expect(entries.map((e) => e.domain)).toContain("buried-valid.test");
    expect(db._store.get("leaderboard/stale-0.test")?.exists).toBe(false);
  });

  it("collects up to the requested limit across pages", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 55; i++) {
      ids.push(seedAudit(nextId(), `bulk-${String(i).padStart(2, "0")}.test`, 98, { createdAtMs: NOW + i }));
    }
    for (const id of ids) await reconcileCertificationForAudit(id);
    expect(await listVerifiedSites(50)).toHaveLength(50);
  });

  it("rejects stale versions and forged certificate IDs (fail closed)", async () => {
    const id = seedAudit(nextId(), "versioned.test", 99);
    await reconcileCertificationForAudit(id);
    expect((await resolveCertificationState(id)).status).toBe("valid");
    expect(certificateIdForAudit(id)).toMatch(/^RKL-CERT-[0-9A-F]{16}$/);

    const rec = db._store.get(`certifications/${id}`)!;
    (rec.data as Record<string, unknown>).scoreVersion = "2";
    expect((await resolveCertificationState(id)).status).toBe("unavailable");
    (rec.data as Record<string, unknown>).scoreVersion = "3";
    (rec.data as Record<string, unknown>).verificationVersion = "2";
    expect((await resolveCertificationState(id)).status).toBe("unavailable");
    (rec.data as Record<string, unknown>).verificationVersion = "3";
    (rec.data as Record<string, unknown>).certificateId = "RKL-CERT-DEADBEEF";
    expect((await resolveCertificationState(id)).status).toBe("unavailable");
  });
});

describe("validateDirectoryRow: pure index validation", () => {
  const baseRow = () => ({
    certificateId: certificateIdForAudit("RKL-AAAAAAAAAAAA"),
    domain: "pure.test",
    auditId: "RKL-AAAAAAAAAAAA",
    overallScore: 99,
    seoScore: 99,
    aeoScore: 98,
    geoScore: 100,
    confidencePercent: 100,
    certifiedAt: new Date(NOW).toISOString(),
    auditCreatedAt: new Date(NOW),
    updatedAt: new Date(NOW),
    status: "certified" as const,
    scoreVersion: "3",
    verificationVersion: "3",
    visibility: "public" as const,
    auditExpiresAtMs: null,
  });

  it("accepts a well-formed modern row", () => {
    expect(validateDirectoryRow(baseRow())?.domain).toBe("pure.test");
  });

  it("rejects forged IDs, wrong visibility, stale versions, bad domains, bad scores", () => {
    expect(validateDirectoryRow({ ...baseRow(), certificateId: "RKL-CERT-DEADBEEF" })).toBeNull();
    expect(validateDirectoryRow({ ...baseRow(), visibility: "private" as never })).toBeNull();
    expect(validateDirectoryRow({ ...baseRow(), scoreVersion: "2" })).toBeNull();
    expect(validateDirectoryRow({ ...baseRow(), verificationVersion: "2" })).toBeNull();
    expect(validateDirectoryRow({ ...baseRow(), domain: "not a domain" })).toBeNull();
    expect(validateDirectoryRow({ ...baseRow(), overallScore: Number.NaN })).toBeNull();
    expect(validateDirectoryRow({ ...baseRow(), status: "superseded" as never })).toBeNull();
    expect(validateDirectoryRow({ ...baseRow(), auditExpiresAtMs: NOW - 1000 })).toBeNull();
    const { visibility, ...legacy } = baseRow() as Record<string, unknown>;
    void visibility;
    expect(validateDirectoryRow(legacy)).toBeNull();
  });
});

describe("verified-sites page states", () => {
  it("renders entries with scores, certificate id, and verification link — no ranks", async () => {
    const { default: VerifiedPage } = await import("../src/app/verified/page");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const id = seedAudit(nextId(), "page.test", 99);
    await reconcileCertificationForAudit(id);
    const html = renderToStaticMarkup((await VerifiedPage()) as never);
    expect(html).toContain("Verified Sites");
    expect(html).toContain("page.test");
    expect(html).toContain(`/certificate/${id}`);
    expect(html).toContain(`/certificate/${id}/print`);
    expect(html).toContain("View Certificate");
    expect(html).toContain("Download");
    expect(html).toContain("SEO 100");
    // No ranking surface: no rank numbers, podium, or leaderboard wording.
    expect(html).not.toMatch(/Rank #?\d/i);
    expect(html).not.toMatch(/#[123]\b/);
    expect(html).not.toContain("podium");
    expect(html).not.toMatch(/Leaderboard/i);
  });

  it("shows a helpful empty state when nothing is verified", async () => {
    const { default: VerifiedPage } = await import("../src/app/verified/page");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const html = renderToStaticMarkup((await VerifiedPage()) as never);
    expect(html).toContain("No verified websites yet");
    expect(html).toContain("Run a free audit");
  });
});

describe("verified-sites API public access", () => {
  it("GET /api/verified works without any auth header and hides internals", async () => {
    const id = seedAudit(nextId(), "api.test", 98);
    await reconcileCertificationForAudit(id);
    const { GET } = await import("../src/app/api/verified/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { entries: Array<Record<string, unknown>> };
    expect(body.entries).toHaveLength(1);
    expect(body.entries[0]).toMatchObject({ domain: "api.test", overallScore: 98 });
    expect(Object.keys(body.entries[0])).not.toContain("userId");
  });

  it("GET /api/certificates/[id] verifies by audit ID and by domain", async () => {
    const { GET } = await import("../src/app/api/certificates/[id]/route");
    const id = seedAudit(nextId(), "certapi.test", 99);
    await reconcileCertificationForAudit(id);

    const byId = await GET({} as never, { params: Promise.resolve({ id }) });
    expect(byId.status).toBe(200);
    const body = (await byId.json()) as { certificate: { overallScore: number; certificateId: string } };
    expect(body.certificate.overallScore).toBe(99);
    expect(body.certificate.certificateId).toMatch(/^RKL-CERT-[0-9A-F]{16}$/);

    const byDomain = await GET({} as never, { params: Promise.resolve({ id: "certapi.test" }) });
    expect(byDomain.status).toBe(200);

    const missing = await GET({} as never, { params: Promise.resolve({ id: "RKL-FFFFFFFFFFFF" }) });
    expect(missing.status).toBe(404);
  });

  it("certificate API hides private, expired, and superseded records as 404", async () => {
    const { GET } = await import("../src/app/api/certificates/[id]/route");
    const priv = seedAudit(nextId(), "hidden.test", 99, { visibility: "private" });
    db._store.set(`certifications/${priv}`, {
      exists: true,
      data: { domain: "hidden.test", auditId: priv, overallScore: 99, status: "certified", verificationVersion: "2", scoreVersion: "2" },
    });
    expect((await GET({} as never, { params: Promise.resolve({ id: priv }) })).status).toBe(404);

    const old = seedAudit(nextId(), "swap.test", 98, { createdAtMs: NOW });
    await reconcileCertificationForAudit(old);
    const fresh = seedAudit(nextId(), "swap.test", 99, { createdAtMs: NOW + 1000 });
    await reconcileCertificationForAudit(fresh);
    expect((await GET({} as never, { params: Promise.resolve({ id: old }) })).status).toBe(409);
    expect((await GET({} as never, { params: Promise.resolve({ id: fresh }) })).status).toBe(200);
  });
});

describe("no ranking surface remains", () => {
  it("certificate page links to /verified (not /leaderboard)", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const CertificatePage = (await import("../src/app/certificate/[id]/page")).default;
    const html = renderToStaticMarkup(
      (await CertificatePage({ params: Promise.resolve({ id: "RKL-FFFFFFFFFFFF" }) })) as never
    );
    expect(html).toContain('href="/verified"');
    expect(html).toContain("View verified sites");
    expect(html).not.toContain("/leaderboard");
  });

  it("navbar and footer expose Verified Sites, never Leaderboard", async () => {
    // Static SSR render (not a jsdom interactive mount): the assertions only
    // inspect links/text, which are static JSX. This avoids mounting Navbar's
    // scroll/resize effects, framer-motion timelines, and window listeners —
    // which previously made this test exceed the 5s budget under full-suite
    // parallel load — and needs no cleanup (no leaked timers/listeners).
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { Navbar } = await import("@/components/navbar/navbar");
    const { Footer } = await import("@/components/footer/footer");
    const navHtml = renderToStaticMarkup(<Navbar />);
    expect(navHtml).toContain('href="/verified"');
    expect(navHtml).not.toContain("/leaderboard");
    expect(navHtml).not.toMatch(/Leaderboard/);
    const footerHtml = renderToStaticMarkup(<Footer />);
    expect(footerHtml).toContain('href="/verified"');
    expect(footerHtml).not.toContain("/leaderboard");
  });
});
