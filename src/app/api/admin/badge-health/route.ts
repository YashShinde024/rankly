import { NextRequest, NextResponse } from "next/server";
import { diagnoseCertificateBadge } from "@/lib/certification/resolver";

export const dynamic = "force-dynamic";

/**
 * Operator-only badge health check.
 * GET /api/admin/badge-health?id=<certificate|audit|domain>
 *
 * Protection: requires Authorization: Bearer <CRON_SECRET> (same operator
 * secret pattern as /api/cron/account-cleanup). Never exposes certificate
 * internals — returns stage pass/fail + first failing stage + diagnostic
 * code only. Anonymous callers get 401/503 without internals.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) {
    console.error("[admin/badge-health] CRON_SECRET missing — refusing (fail closed).");
    return NextResponse.json({ error: "SERVICE_UNAVAILABLE" }, { status: 503 });
  }
  const auth = req.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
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
    { status: diagnosis.ok ? 200 : 404, headers: { "Cache-Control": "no-store" } }
  );
}
