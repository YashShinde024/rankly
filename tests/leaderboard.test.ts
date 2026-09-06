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
  certificateIdForAudit,
  reconcileCertificationForAudit,
  resolveCertificationState,
  listLeaderboard,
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
      aeo: { ...DEMO_AUDIT.pillars.aeo, score: Math.max(0, score - 1) },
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

describe("leaderboard listing", () => {
  it("ranks by overall DESC with deterministic tie-breaks (seo, aeo, geo DESC, certifiedAt ASC)", async () => {
    // B(99) > A(98,seo99) > C(98,seo97): tie on 98 broken by seoScore.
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

  it("exposes only safe public fields including certificateId", async () => {
    const id = seedAudit(nextId(), "safe.test", 99);
    await reconcileCertificationForAudit(id);
    const entries = await listLeaderboard(50);
    expect(entries).toHaveLength(1);
    const keys = Object.keys(entries[0]).sort();
    expect(keys).toEqual(
      ["aeoScore", "auditId", "certificateId", "certifiedAt", "confidencePercent", "domain", "geoScore", "overallScore", "seoScore", "scoreVersion", "status", "verificationVersion"].sort()
    );
    expect(entries[0].certificateId).toMatch(/^RKL-CERT-[0-9A-F]{8}$/);
  });

  it("a 98-score audit qualifies but a 97-score audit does not", async () => {
    const ok = seedAudit(nextId(), "qualifies.test", 98, { createdAtMs: NOW });
    const low = seedAudit(nextId(), "below.test", 97, { createdAtMs: NOW + 1000 });
    await reconcileCertificationForAudit(ok);
    await reconcileCertificationForAudit(low);
    const entries = await listLeaderboard(50);
    expect(entries.map((e) => e.domain)).toEqual(["qualifies.test"]);
  });

  it("excludes expired, private, and failing entries", async () => {
    const ok = seedAudit(nextId(), "ok.test", 99, { createdAtMs: NOW });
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
    const id = seedAudit(nextId(), "gone.test", 99);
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

describe("leaderboard robustness + certification fail-closed", () => {
  it("50 stale top-ranked rows cannot hide a valid lower-ranked row", async () => {
    // 50 stale rows outranking everything (score 100, dangling audit refs).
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
          certifiedAt: new Date(NOW - 1000),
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

    const entries = await listLeaderboard(10);
    expect(entries.map((e) => e.domain)).toContain("buried-valid.test");
    // Stale rows were revalidated, rejected, and cleaned up.
    expect(db._store.get("leaderboard/stale-0.test")?.exists).toBe(false);
  });

  it("collects up to the requested limit across pages with deterministic order", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 55; i++) {
      const id = seedAudit(nextId(), `bulk-${String(i).padStart(2, "0")}.test`, 98, { createdAtMs: NOW + i });
      ids.push(id);
    }
    for (const id of ids) await reconcileCertificationForAudit(id);
    const entries = await listLeaderboard(50);
    expect(entries).toHaveLength(50);
    // All tied on score → deterministic domain ASC order.
    const domains = entries.map((e) => e.domain);
    expect([...domains].sort()).toEqual(domains);
  });

  it("rejects stored records with stale scoreVersion or verificationVersion", async () => {
    const id = seedAudit(nextId(), "versioned.test", 99);
    await reconcileCertificationForAudit(id);
    expect((await resolveCertificationState(id)).status).toBe("valid");

    const rec = db._store.get(`certifications/${id}`)!;
    (rec.data as Record<string, unknown>).scoreVersion = "2";
    expect((await resolveCertificationState(id)).status).toBe("unavailable");
    (rec.data as Record<string, unknown>).scoreVersion = "3";
    (rec.data as Record<string, unknown>).verificationVersion = "2";
    expect((await resolveCertificationState(id)).status).toBe("unavailable");
    (rec.data as Record<string, unknown>).verificationVersion = "3";
    expect((await resolveCertificationState(id)).status).toBe("valid");
  });

  it("rejects stored records with a forged certificate ID", async () => {
    const id = seedAudit(nextId(), "forged.test", 99);
    await reconcileCertificationForAudit(id);
    const expected = certificateIdForAudit(id);
    const rec = db._store.get(`certifications/${id}`)!;
    expect((rec.data as Record<string, unknown>).certificateId).toBe(expected);
    (rec.data as Record<string, unknown>).certificateId = "RKL-CERT-DEADBEEF";
    expect((await resolveCertificationState(id)).status).toBe("unavailable");
    expect((await resolveCertificationState("RKL-CERT-DEADBEEF")).status).toBe("unavailable");
  });
});

describe("public APIs", () => {
  it("GET /api/leaderboard returns ordered safe entries", async () => {
    const { GET } = await import("../src/app/api/leaderboard/route");
    const id = seedAudit(nextId(), "api.test", 98);
    await reconcileCertificationForAudit(id);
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
    expect(body.certificate.certificateId).toMatch(/^RKL-CERT-[0-9A-F]{8}$/);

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
      data: { domain: "hidden.test", auditId: priv, overallScore: 99, status: "certified", verificationVersion: "2", scoreVersion: "2" },
    });
    expect((await GET({} as never, { params: Promise.resolve({ id: priv }) })).status).toBe(404);

    const old = seedAudit(nextId(), "swap.test", 98, { createdAtMs: NOW });
    await reconcileCertificationForAudit(old);
    const fresh = seedAudit(nextId(), "swap.test", 99, { createdAtMs: NOW + 1000 });
    await reconcileCertificationForAudit(fresh);
    // Old audit ID no longer verifies even though its scores once qualified.
    expect((await GET({} as never, { params: Promise.resolve({ id: old }) })).status).toBe(404);
    expect((await GET({} as never, { params: Promise.resolve({ id: fresh }) })).status).toBe(200);
  });
});
