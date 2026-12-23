import { NextResponse } from "next/server";
import { listVerifiedSites } from "@/lib/certification/records";

export const dynamic = "force-dynamic";

/**
 * GET /api/verified — public Verified Sites directory data.
 *
 * Currently-valid certifications only, newest first (deterministic domain
 * tie-break). Exposes safe summary fields only — never UIDs, emails,
 * findings, or report contents. No authentication: every row is revalidated
 * against its authoritative PUBLIC audit.
 */
export async function GET() {
  try {
    const entries = await listVerifiedSites(50);
    return NextResponse.json(
      { entries },
      {
        status: 200,
        headers: {
          // Public non-PII directory — short CDN cache cuts repeated Firestore
          // reads while keeping revocation/removal freshness bounded.
          "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=120",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Service unavailable", message: "Verified Sites is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
