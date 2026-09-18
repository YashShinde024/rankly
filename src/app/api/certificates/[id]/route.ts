import { NextRequest, NextResponse } from "next/server";
import { resolveVerifiedCertificate } from "@/lib/certification/resolver";

export const dynamic = "force-dynamic";

/**
 * GET /api/certificates/[id] — public certificate verification.
 *
 * Accepts an audit ID (RKL-…) or a bare domain. Backed by Firestore and
 * revalidated against the authoritative stored audit on every read: the
 * response reflects only currently-certified, public, unexpired audits
 * whose stored scores still match. Private and missing records remain
 * indistinguishable; public lifecycle and service states use explicit HTTP
 * status codes without exposing internal diagnostics.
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
      console.info(`[certificate-api:diagnostic] code=${resolved.diagnostic} id=${id.replace(/[\x00-\x1F\x7F]/g, "?").slice(0, 64)}`);
      if (resolved.httpStatus === 503) {
        return NextResponse.json(
          { error: "Service unavailable", message: "Certificate verification is temporarily unavailable." },
          { status: 503 }
        );
      }
      if (resolved.httpStatus === 410) {
        return NextResponse.json(
          { error: "Expired", message: "This certification has expired." },
          { status: 410 }
        );
      }
      if (resolved.httpStatus === 409) {
        return NextResponse.json(
          { error: "Superseded", message: "This certification has been superseded." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: "Not found", message: "No certificate found for this identifier." },
        { status: 404 }
      );
    }
    return NextResponse.json({ certificate: resolved.view }, { status: 200 });
  } catch (err) {
    console.error("[certificate-api:diagnostic] code=SERVICE_UNAVAILABLE", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "Service unavailable", message: "Certificate verification is temporarily unavailable." },
      { status: 503 }
    );
  }
}
