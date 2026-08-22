import { NextRequest, NextResponse } from "next/server";
import { auditStore, normalizeAuditId } from "@/lib/store/audit-store";
import { getAdminDb, FirebaseAdminUnavailableError, verifyAuthToken } from "@/lib/firebase/admin";
import { getAuditFromFirestore } from "@/lib/firebase/firestore-repo";
import { generateAuditPdfHtml } from "@/lib/pdf/generate-pdf";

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
    const decodedId = decodeURIComponent(id);
    const normalizedId = normalizeAuditId(decodedId);

    let report = null as Awaited<ReturnType<typeof auditStore.get>>;

    const db = getAdminDb();
    if (db) {
      const record = await getAuditFromFirestore(normalizedId).catch(() => null);
      if (record) {
        // Private audits are exportable only by their owner.
        if (record.visibility === "private" && record.userId) {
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
          if (viewer?.uid !== record.userId) {
            return NextResponse.json(
              { error: "Not found", message: "This audit report is private or does not exist." },
              { status: 404 }
            );
          }
        }
        report = record.report;
      }
    }

    if (!report) {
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
