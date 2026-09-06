import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * PDF export authorization regression tests:
 *   TEST 5  owner of a private report can export
 *   TEST 6  non-owner (and anonymous) cannot export
 *   TEST 15 expired reports are unavailable from every path (incl. PDF)
 *
 * The endpoint must use the SAME authoritative Firestore source and expiry
 * rules as /audit/[id]; legacy storage is never consulted in production.
 */

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({ fake: true }),
  FirebaseAdminUnavailableError: class extends Error {},
  verifyAuthToken: vi.fn(async () => null),
}));

vi.mock("@/lib/firebase/firestore-repo", () => ({
  getAuditFromFirestore: vi.fn(),
  // Account-lifecycle guard: owners exporting PDFs are active accounts.
  getAccountStatus: vi.fn(async () => "active"),
}));

import { GET } from "../src/app/api/audit/[id]/pdf/route";
import { getAuditFromFirestore } from "@/lib/firebase/firestore-repo";
import { verifyAuthToken } from "@/lib/firebase/admin";
import { DEMO_AUDIT } from "../src/lib/demo-data";

const AUDIT_ID = "RKL-AB12CD34EF56";

function pdfReq(auth?: string): NextRequest {
  const headers: Record<string, string> = {};
  if (auth) headers.authorization = auth;
  return new NextRequest(`http://localhost:3000/api/audit/${AUDIT_ID}/pdf`, { headers });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(verifyAuthToken).mockResolvedValue(null);
});

describe("GET /api/audit/[id]/pdf — ownership & expiry", () => {
  it("TEST 5: the verified owner of a private report can export it", async () => {
    vi.mocked(getAuditFromFirestore).mockResolvedValue({
      report: { ...DEMO_AUDIT, id: AUDIT_ID, userId: undefined } as never,
      userId: "owner-uid",
      visibility: "private",
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
      expiresAtMs: null,
    });
    vi.mocked(verifyAuthToken).mockResolvedValue({
      uid: "owner-uid",
      email: "owner@example.com",
      name: null,
      picture: null,
      provider: "password",
      authTime: Date.now(),
    });

    const res = await GET(pdfReq("Bearer valid-token"), {
      params: Promise.resolve({ id: AUDIT_ID }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
  });

  it("TEST 6a: a different authenticated user is blocked from a private export", async () => {
    vi.mocked(getAuditFromFirestore).mockResolvedValue({
      report: { ...DEMO_AUDIT, id: AUDIT_ID } as never,
      userId: "owner-uid",
      visibility: "private",
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
      expiresAtMs: null,
    });
    vi.mocked(verifyAuthToken).mockResolvedValue({
      uid: "attacker-uid",
      email: null,
      name: null,
      picture: null,
      provider: "google.com",
      authTime: Date.now(),
    });

    const res = await GET(pdfReq("Bearer valid-token"), {
      params: Promise.resolve({ id: AUDIT_ID }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    // No identifier leakage.
    expect(JSON.stringify(body)).not.toContain(AUDIT_ID);
  });

  it("TEST 6b: an anonymous request for a private report is blocked", async () => {
    vi.mocked(getAuditFromFirestore).mockResolvedValue({
      report: { ...DEMO_AUDIT, id: AUDIT_ID } as never,
      userId: "owner-uid",
      visibility: "private",
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
      expiresAtMs: null,
    });

    const res = await GET(pdfReq(), {
      params: Promise.resolve({ id: AUDIT_ID }),
    });
    expect(res.status).toBe(404);
  });

  it("public/guest reports remain exportable without authentication", async () => {
    vi.mocked(getAuditFromFirestore).mockResolvedValue({
      report: { ...DEMO_AUDIT, id: AUDIT_ID } as never,
      userId: null,
      visibility: "public",
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
      expiresAtMs: null,
    });

    const res = await GET(pdfReq(), {
      params: Promise.resolve({ id: AUDIT_ID }),
    });
    expect(res.status).toBe(200);
  });

  it("TEST 15: an expired report is unavailable through the PDF path", async () => {
    // Read-time expiry is enforced by the repository — an expired report
    // resolves to null before any authorization decision.
    vi.mocked(getAuditFromFirestore).mockResolvedValue(null);

    const res = await GET(pdfReq("Bearer whatever"), {
      params: Promise.resolve({ id: AUDIT_ID }),
    });
    expect(res.status).toBe(404);
  });
});
