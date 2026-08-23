import { NextRequest, NextResponse } from "next/server";
import { auditStore } from "@/lib/store/audit-store";
import { getAdminDb } from "@/lib/firebase/admin";
import type { SeoAuditReport } from "@/types/audit";

export const dynamic = "force-dynamic";

/**
 * Re-hydrates an audit report into this serverless instance's store.
 * LEGACY compatibility endpoint for local development without Firebase.
 *
 * When Firestore is configured it is DISABLED: an open write path into any
 * report store must not exist in production, where Firestore is authoritative
 * and every report is written by the verified audit pipeline.
 */
export async function POST(req: NextRequest) {
  if (getAdminDb()) {
    return NextResponse.json(
      {
        success: false,
        error: "LEGACY_ENDPOINT_DISABLED",
        message: "Report imports are disabled on Firebase-backed deployments.",
      },
      { status: 410 }
    );
  }

  let body: { report?: SeoAuditReport };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "INVALID_JSON" }, { status: 400 });
  }

  const report = body?.report;
  if (!report || typeof report.id !== "string" || typeof report.domain !== "string") {
    return NextResponse.json({ success: false, error: "INVALID_REPORT" }, { status: 400 });
  }

  await auditStore.set(report);
  return NextResponse.json({ success: true, auditId: report.id }, { status: 200 });
}
