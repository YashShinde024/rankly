import { NextRequest, NextResponse } from "next/server";
import {
  FirebaseAdminUnavailableError,
} from "@/lib/firebase/admin";
import { FirestoreUnavailableError, getUserAudits } from "@/lib/firebase/firestore-repo";
import { requireVerifiedEmailUser } from "@/lib/account/guard";

export const dynamic = "force-dynamic";

/**
 * GET /api/me/reports
 * Returns the authenticated user's report history (server-verified).
 * Guarded by requireVerifiedEmailUser: deactivated/deleting and unverified accounts are rejected.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireVerifiedEmailUser(req);
    if ("res" in auth) return auth.res;

    const reports = await getUserAudits(auth.ctx.uid);
    return NextResponse.json({ success: true, reports }, { status: 200 });
  } catch (err) {
    if (err instanceof FirebaseAdminUnavailableError) {
      // Server-side Firebase infrastructure failure — never mask as 401.
      console.error("[auth] Admin unavailable:", err.message);
      return NextResponse.json(
        {
          success: false,
          error: "FIREBASE_ADMIN_UNAVAILABLE",
          message:
            "Rankly's authentication service is temporarily unavailable. Please try again shortly.",
        },
        { status: 503 }
      );
    }
    if (err instanceof FirestoreUnavailableError) {
      // Firestore down/unconfigured must NEVER surface as 200 + [] — an empty
      // array is only truthful after a query that actually ran.
      console.error("[GET /api/me/reports] Firestore unavailable:", err.message);
      return NextResponse.json(
        {
          success: false,
          error: "FIRESTORE_UNAVAILABLE",
          message: "Your reports are temporarily unavailable. Please try again shortly.",
        },
        { status: 503 }
      );
    }
    console.error("[GET /api/me/reports] Failed:", err);
    return NextResponse.json(
      { success: false, error: "FIRESTORE_ERROR", message: "Couldn't load your reports right now. Please try again." },
      { status: 500 }
    );
  }
}
