import { NextRequest, NextResponse } from "next/server";
import { resolveVerifiedCertificate } from "@/lib/certification/resolver";

export const dynamic = "force-dynamic";

/**
 * GET /api/certificates/[id] — public certificate verification.
 *
 * Accepts an audit ID (RKL-…) or a bare domain. Backed by Firestore and
 * revalidated against the authoritative stored audit on every read: the
 * response reflects only currently-certified, public, unexpired audits
 * whose stored scores still match. Anything else is an indistinguishable
 * 404 (no existence oracle for private/expired/missing records).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  if (typeof id !== "string" || !id.trim() || id.length > 253) {
    return NextResponse.json(
      { error: "Not found", message: "No certificate found for this identifier." },
      { status: 404 }
    );
  }

  try {
    const resolved = await resolveVerifiedCertificate(id);
    if (resolved.status !== "valid") {
      return NextResponse.json(
        { error: "Not found", message: "No certificate found for this identifier." },
        { status: 404 }
      );
    }
    return NextResponse.json({ certificate: resolved.view }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Service unavailable", message: "Certificate verification is temporarily unavailable." },
      { status: 503 }
    );
  }
}
