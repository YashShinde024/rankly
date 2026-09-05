import { NextResponse } from "next/server";
import { listLeaderboard } from "@/lib/certification/records";

export const dynamic = "force-dynamic";

/**
 * GET /api/leaderboard — public, currently-certified entries only.
 *
 * Deterministically ordered (overall DESC, seo DESC, aeo DESC, geo DESC,
 * certifiedAt ASC), capped at 50 rows. Exposes safe summary fields only —
 * never UIDs, emails, findings, or report contents. No authentication:
 * every row is revalidated against its authoritative PUBLIC audit.
 */
export async function GET() {
  try {
    const entries = await listLeaderboard(50);
    return NextResponse.json({ entries }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Service unavailable", message: "The leaderboard is temporarily unavailable." },
      { status: 503 }
    );
  }
}
