import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Leaderboard listing/ordering, public APIs, and privacy guarantees.
 */

let db = makeFakeFirestore();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => db,
}));

import { makeFakeFirestore } from "./helpers/fake-firestore";
import {
  reconcileCertificationForAudit,
  listLeaderboard,
} from "@/lib/certification/records";
import { DEMO_AUDIT } from "../src/lib/demo-data";
import type { SeoAuditReport } from "@/types/audit";

const NOW = Date.now();
let seq = 0;
const nextId = () => `RKL-${(++seq).toString(16).padStart(12, "0").toUpperCase()}`;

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
    pillars: {
      seo: { ...DEMO_AUDIT.pillars.seo, score: Math.min(100, score + 1) },
      aeo: { ...DEMO_AUDIT.pillars.aeo, score: Math.max(0, score - 1) },
      geo: { ...DEMO_AUDIT.pillars.geo, score },
    },
    auditConfidence: { percent: 100, htmlFetched: true, robotsChecked: true, sitemapChecked: true, structuredDataParsed: true, notes: [] },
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

describe("leaderboard listing", () => {
  it("ranks by overall DESC with deterministic tie-breaks (seo, aeo, geo DESC, certifiedAt ASC)", async () => {
    // B(99) > A(98,seo99) > C(98,seo98): tie on 98 broken by seoScore.
    const idB = seedAudit(nextId(), "b.test", 99, { createdAtMs: NOW + 3000 });
    const idA = seedAudit(nextId(), "a.test", 98, { createdAtMs: NOW + 2000 });
    const idC = seedAudit(nextId(), "c.test", 98, { createdAtMs: NOW + 1000 });
    // Pillars derive from score: seo=min(100,score+1) → A:99, C:99. Force C lower.
    const cDoc = db._store.get(`audits/${idC}`)!;
    (cDoc.data!.reportData as Record<string, unknown> & { pillars: { seo: { score: number } } }).pillars.seo.score = 97;
    await reconcileCertificationForAudit(idA);
    await reconcileCertificationForAudit(idB);
    await reconcileCertificationForAudit(idC);

    const entries = await listLeaderboard(50);
    expect(entries.map((e) => e.domain)).toEqual(["b.test", "a.test", "c.test"]);
    expect(entries[0]).toMatchObject({ overallScore: 99 });
    expect(entries[1]).toMatchObject({ overallScore: 98, seoScore: 99 });
    expect(entries[2]).toMatchObject({ overallScore: 98, seoScore: 97 });
    void idB;
  });

  it("exposes only safe public fields", async () => {
    const id = seedAudit(nextId(), "safe.test", 97);
    await reconcileCertificationForAudit(id);
    const entries = await listLeaderboard(50);
    expect(entries).toHaveLength(1);
    const keys = Object.keys(entries[0]).sort();
    expect(keys).toEqual(
      ["aeoScore", "auditId", "certifiedAt", "confidencePercent", "domain", "geoScore", "overallScore", "seoScore", "status", "verificationVersion"].sort()
    );
  });

  it("excludes expired, private, and failing entries", async () => {
    const ok = seedAudit(nextId(), "ok.test", 97, { createdAtMs: NOW });
    const expired = seedAudit(nextId(), "expired.test", 99, { createdAtMs: NOW - 1000, expiresAtMs: NOW - 500 });
    void expired;
    const priv = seedAudit(nextId(), "priv.test", 99, { createdAtMs: NOW - 2000, visibility: "private" });
    void priv;
    const low = seedAudit(nextId(), "low.test", 80, { createdAtMs: NOW - 3000 });
    void low;
    await reconcileCertificationForAudit(ok);
    await reconcileCertificationForAudit(expired);
    await reconcileCertificationForAudit(priv);
    await reconcileCertificationForAudit(low);
    const entries = await listLeaderboard(50);
    expect(entries.map((e) => e.domain)).toEqual(["ok.test"]);
  });

  it("drops rows whose audits vanished and never fails the list", async () => {
    const id = seedAudit(nextId(), "gone.test", 97);
    await reconcileCertificationForAudit(id);
    db._store.delete(`audits/${id}`);
    const entries = await listLeaderboard(50);
    expect(entries).toEqual([]);
    const rec = db._store.get("leaderboard/gone.test");
    expect(rec == null || rec.exists === false).toBe(true);
  });

  it("returns [] without a database instead of throwing", async () => {
    db = null as never;
    await expect(listLeaderboard(10)).resolves.toEqual([]);
  });
});

describe("public APIs", () => {
  it("GET /api/leaderboard returns ordered safe entries", async () => {
    const { GET } = await import("../src/app/api/leaderboard/route");
    const id = seedAudit(nextId(), "api.test", 96);
    await reconcileCertificationForAudit(id);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { entries: Array<Record<string, unknown>> };
    expect(body.entries).toHaveLength(1);
    expect(body.entries[0]).toMatchObject({ domain: "api.test", overallScore: 96 });
    expect(Object.keys(body.entries[0])).not.toContain("userId");
  });

  it("GET /api/certificates/[id] verifies by audit ID and by domain", async () => {
    const { GET } = await import("../src/app/api/certificates/[id]/route");
    const id = seedAudit(nextId(), "certapi.test", 98);
    await reconcileCertificationForAudit(id);

    const byId = await GET({} as never, { params: Promise.resolve({ id }) });
    expect(byId.status).toBe(200);
    expect(((await byId.json()) as { certificate: { overallScore: number } }).certificate.overallScore).toBe(98);

    const byDomain = await GET({} as never, { params: Promise.resolve({ id: "certapi.test" }) });
    expect(byDomain.status).toBe(200);

    const missing = await GET({} as never, { params: Promise.resolve({ id: "RKL-FFFFFFFFFFFF" }) });
    expect(missing.status).toBe(404);

    const garbage = await GET({} as never, { params: Promise.resolve({ id: "../../../etc" }) });
    expect(garbage.status).toBe(404);

    const demo = await GET({} as never, { params: Promise.resolve({ id: "demo" }) });
    expect(demo.status).toBe(404);
  });

  it("certificate API hides private, expired, and superseded records as 404", async () => {
    const { GET } = await import("../src/app/api/certificates/[id]/route");
    const priv = seedAudit(nextId(), "hidden.test", 99, { visibility: "private" });
    // Forge nothing: no cert doc exists, but belt-and-braces — even a manually
    // present cert doc for a private audit must not verify.
    db._store.set(`certifications/${priv}`, {
      exists: true,
      data: { domain: "hidden.test", auditId: priv, overallScore: 99, status: "certified", verificationVersion: "1" },
    });
    expect((await GET({} as never, { params: Promise.resolve({ id: priv }) })).status).toBe(404);

    const old = seedAudit(nextId(), "swap.test", 96, { createdAtMs: NOW });
    await reconcileCertificationForAudit(old);
    const fresh = seedAudit(nextId(), "swap.test", 99, { createdAtMs: NOW + 1000 });
    await reconcileCertificationForAudit(fresh);
    // Old audit ID no longer verifies even though its scores once qualified.
    expect((await GET({} as never, { params: Promise.resolve({ id: old }) })).status).toBe(404);
    expect((await GET({} as never, { params: Promise.resolve({ id: fresh }) })).status).toBe(200);
  });
});
