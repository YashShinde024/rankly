import { NextRequest, NextResponse } from "next/server";
import { auditStore } from "@/lib/store/audit-store";
import { getAdminDb, FirebaseAdminUnavailableError, verifyAuthToken } from "@/lib/firebase/admin";
import { getAuditFromFirestore } from "@/lib/firebase/firestore-repo";
import { enforceActiveStatus } from "@/lib/account/guard";
import { generateAuditPdfHtml } from "@/lib/pdf/generate-pdf";
import { normalizeAuditIdParam } from "@/lib/api/validate";

export const dynamic = "force-dynamic";

export function sanitizeFilename(domain: string): string {
  return domain.toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // STRICT ID GATE — identical to the report view route; the PDF path never
    // accepts shapes the viewer would reject.
    const normalizedId = normalizeAuditIdParam(id);
    if (!normalizedId) {
      return NextResponse.json(
        { error: "Not found", message: "This audit report does not exist or has expired." },
        { status: 404 }
      );
    }

    let report = null as Awaited<ReturnType<typeof auditStore.get>>;

    const db = getAdminDb();
    if (db) {
      // Firestore is AUTHORITATIVE when configured — no legacy fallthrough
      // (private reports must never bypass ownership checks via legacy copies).
      let record: Awaited<ReturnType<typeof getAuditFromFirestore>> = null;
      try {
        record = await getAuditFromFirestore(normalizedId);
      } catch (err) {
        console.error("[GET /api/audit/:id/pdf] Firestore read failed:", err);
        return NextResponse.json(
          { error: "Service unavailable", message: "Rankly's storage is temporarily unavailable." },
          { status: 503 }
        );
      }
      if (!record) {
        return NextResponse.json(
          { error: "Not found", message: "This audit report does not exist or has expired." },
          { status: 404 }
        );
      }
      // Private audits are exportable ONLY by their owner. Fail closed: a
      // private record with a missing/corrupt owner is never served, and the
      // PDF path uses the exact same authorization as report viewing.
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
            { error: "Not found", message: "This audit report is private or does not exist." },
            { status: 404 }
          );
        }
        // Deactivated/deleting owners can no longer export their reports.
        const blocked = await enforceActiveStatus(viewer.uid);
        if (blocked) {
          const body = await blocked.json() as Record<string, unknown>;
          return NextResponse.json(body, { status: blocked.status });
        }
      }
      report = record.report;
    }

    if (!report) {
      // Local development only (no Firebase configured).
      report = await auditStore.get(normalizedId);
    }
    if (!report) {
      return NextResponse.json(
        { error: "Not found", message: "This audit report does not exist or has expired." },
        { status: 404 }
      );
    }

    const htmlContent = generateAuditPdfHtml(report);
    const safeDomain = sanitizeFilename(report.domain || "website");
    const filename = `rankly-audit-${safeDomain}.html`;

    // Render as inline HTML so browser print dialog can open seamlessly
    return new NextResponse(htmlContent, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `inline; filename="${filename}"`,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Export failed", message: "Could not generate the audit document." },
      { status: 500 }
    );
  }
}
