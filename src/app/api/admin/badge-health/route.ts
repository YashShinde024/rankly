import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { diagnoseCertificateBadge, diagnosticHttpStatus } from "@/lib/certification/resolver";

export const dynamic = "force-dynamic";

/**
 * Operator-only badge health check.
 * GET /api/admin/badge-health?id=<certificate|audit|domain>
 *
 * Protection: requires Authorization: Bearer <CRON_SECRET> (same operator
 * secret pattern as /api/cron/account-cleanup). Never exposes certificate
 * internals — returns stage pass/fail + first failing stage + diagnostic
 * code only. Anonymous callers get 404/503 without internals.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) {
    console.error("[admin/badge-health] CRON_SECRET missing — refusing (fail closed).");
    return NextResponse.json({ error: "SERVICE_UNAVAILABLE" }, { status: 503 });
  }
  const presented = Buffer.from((req.headers.get("authorization") ?? "").trim(), "utf8");
  const expected = Buffer.from(`Bearer ${secret}`, "utf8");
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!id || id.length > 253) {
    return NextResponse.json({ error: "INVALID_IDENTIFIER" }, { status: 400 });
  }
  const diagnosis = await diagnoseCertificateBadge(id);
  return NextResponse.json(
    {
      ok: diagnosis.ok,
      identifierKind: diagnosis.identifierKind,
      diagnostic: diagnosis.diagnostic,
      firstFailure: diagnosis.firstFailure,
      stages: diagnosis.stages,
    },
    { status: diagnosis.ok ? 200 : diagnosticHttpStatus(diagnosis.diagnostic).httpStatus, headers: { "Cache-Control": "no-store" } }
  );
}
