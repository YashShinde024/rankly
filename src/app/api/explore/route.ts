import { NextRequest, NextResponse } from "next/server";
import { auditStore } from "@/lib/store/audit-store";
import { getAdminDb } from "@/lib/firebase/admin";
import { getPublicRecentAudits } from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  // Firestore is AUTHORITATIVE for public Index records when configured.
  // No legacy-store mixing: an empty Firestore index returns an empty index —
  // never unrelated/stale pre-Firebase documents.
  const db = getAdminDb();
  if (db) {
    try {
      const publicAudits = await getPublicRecentAudits(50);
      return NextResponse.json({ audits: publicAudits }, { status: 200 });
    } catch (err) {
      console.error("[GET /api/explore] Firestore read failed:", err);
      return NextResponse.json(
        { error: "Service unavailable", message: "The Rankly Index is temporarily unavailable." },
        { status: 503 }
      );
    }
  }

  // Local development without Firebase only.
  const recentAudits = await auditStore.getRecent();
  return NextResponse.json({ audits: recentAudits }, { status: 200 });
}
