import { NextRequest, NextResponse } from "next/server";
import { auditStore } from "@/lib/store/audit-store";
import { DEMO_AUDIT } from "@/lib/demo-data";
import { getAdminDb, FirebaseAdminUnavailableError, verifyAuthToken } from "@/lib/firebase/admin";
import { getAuditFromFirestore } from "@/lib/firebase/firestore-repo";
import { normalizeAuditIdParam } from "@/lib/api/validate";
import { enforceActiveStatus } from "@/lib/account/guard";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // STRICT ID GATE (Phase 2 Step 5 §7): only "demo", RKL-<12hex>, or legacy
  // 6-hex refs are accepted. Path traversal, encoded structures, oversized
  // strings, and arbitrary paths are rejected before any storage query.
  const normalizedId = normalizeAuditIdParam(id);
  if (!normalizedId) {
    return NextResponse.json(
      { error: "Audit not found", message: "This audit report has expired or does not exist." },
      { status: 404 }
    );
  }

  if (normalizedId === "demo") {
    return NextResponse.json({ report: DEMO_AUDIT }, { status: 200 });
  }

  const db = getAdminDb();
  if (db) {
    // Firestore is AUTHORITATIVE when configured. No legacy-store fallthrough:
    // a private report must never be reachable via a stale legacy copy that
    // bypasses ownership checks, and production reads never serve unrelated
    // pre-Firebase documents.
    let record: Awaited<ReturnType<typeof getAuditFromFirestore>> = null;
    try {
      record = await getAuditFromFirestore(normalizedId);
    } catch (err) {
      // A Firestore READ failure must surface as 503 — not as a fake 404.
      console.error("[GET /api/audit/:id] Firestore read failed:", err);
      return NextResponse.json(
        { error: "Service unavailable", message: "Rankly's storage is temporarily unavailable." },
        { status: 503 }
      );
    }
    if (!record) {
      return NextResponse.json(
        { error: "Audit not found", message: "This audit report has expired or does not exist." },
        { status: 404 }
      );
    }
    // Private audits are visible ONLY to their owner. Fail closed: a private
    // record with a missing/corrupt owner can never be served to anyone.
    if (record.visibility === "private") {
      let viewer: Awaited<ReturnType<typeof verifyAuthToken>> = null;
      try {
        viewer = await verifyAuthToken(req.headers.get("authorization"));
      } catch (err) {
        if (err instanceof FirebaseAdminUnavailableError) {
          // Cannot enforce access control right now — fail closed with 503.
          return NextResponse.json(
            { error: "Service unavailable", message: "Rankly's authentication service is temporarily unavailable." },
            { status: 503 }
          );
        }
        throw err;
      }
      if (!viewer || viewer.uid !== record.userId) {
        return NextResponse.json(
          { error: "Audit not found", message: "This audit report is private or does not exist." },
          { status: 404 }
        );
      }
      // LIFECYCLE ENFORCEMENT (mirrors /api/audit/[id]/pdf): a deactivated or
      // deleting owner can no longer read their private reports through this
      // route. Public/guest reports are unaffected — they have no account.
      try {
        const blocked = await enforceActiveStatus(viewer.uid);
        if (blocked) return blocked;
      } catch (guardErr) {
        console.error("[GET /api/audit/:id] Status guard failed:", guardErr);
        return NextResponse.json(
          { error: "Service unavailable", message: "Rankly's storage is temporarily unavailable." },
          { status: 503 }
        );
      }
    }
    // createdAt is the authoritative Firestore report date, exposed for UI
    // display ("Analyzed Aug 24, 2026") — never a client-supplied value.
    return NextResponse.json(
      {
        report: record.report,
        createdAt: record.createdAtMs ? new Date(record.createdAtMs).toISOString() : null,
      },
      { status: 200 }
    );
  }

  // Local development without Firebase only.
  const report = await auditStore.get(normalizedId);
  if (!report) {
    return NextResponse.json(
      { error: "Audit not found", message: "This audit report has expired or does not exist." },
      { status: 404 }
    );
  }

  return NextResponse.json({ report, createdAt: null }, { status: 200 });
}
