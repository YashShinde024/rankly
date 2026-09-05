import { NextRequest, NextResponse } from "next/server";
import { getVerifiedCertification } from "@/lib/certification/records";
import { normalizeAuditIdParam } from "@/lib/api/validate";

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

  // Strict shapes only: a canonical RKL audit ID, or anything else is
  // treated as a possible domain (validated inside verification).
  // "demo" is a render fixture, never a persisted audit.
  const normalizedId = normalizeAuditIdParam(id);
  if (normalizedId === "demo") {
    return NextResponse.json(
      { error: "Not found", message: "No certificate found for this identifier." },
      { status: 404 }
    );
  }
  const lookup = normalizedId ?? id;
  if (typeof lookup !== "string" || !lookup.trim() || lookup.length > 253) {
    return NextResponse.json(
      { error: "Not found", message: "No certificate found for this identifier." },
      { status: 404 }
    );
  }

  try {
    const certificate = await getVerifiedCertification(lookup);
    if (!certificate) {
      return NextResponse.json(
        { error: "Not found", message: "No certificate found for this identifier." },
        { status: 404 }
      );
    }
    return NextResponse.json({ certificate }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Service unavailable", message: "Certificate verification is temporarily unavailable." },
      { status: 503 }
    );
  }
}
