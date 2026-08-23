import { NextRequest, NextResponse } from "next/server";
import {
  FirebaseAdminUnavailableError,
  verifyAuthToken,
  type AuthContext,
} from "@/lib/firebase/admin";
import { FirestoreUnavailableError, linkGuestAudits } from "@/lib/firebase/firestore-repo";
import { readGuestId } from "@/lib/auth/guest";

export const dynamic = "force-dynamic";

/**
 * POST /api/audits/link-guest
 * Links the caller's own guest audit(s) to their authenticated account.
 *
 * INPUT CONTRACT (Phase 2 Step 5 §6): uid, guestId, and auditId are NEVER
 * accepted from the body or query string. Identity = verified Firebase
 * token; guest identity = signed httpOnly cookie only. The request body is
 * entirely irrelevant and ignored. Expired guest reports are never revived,
 * and another guest's reports can never be claimed (the cookie signature
 * gates which guest's documents are matched).
 *
 * Security: linking is idempotent and batched; concurrent calls converge on
 * the same ownership transfer without duplication (guestId is cleared on
 * transfer, so a second run matches nothing).
 */
export async function POST(req: NextRequest) {
  let authCtx: AuthContext | null = null;
  try {
    authCtx = await verifyAuthToken(req.headers.get("authorization"));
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
    throw err;
  }

  if (!authCtx) {
    return NextResponse.json(
      { success: false, error: "UNAUTHENTICATED", message: "Sign in to link your reports." },
      { status: 401 }
    );
  }

  const guestId = readGuestId(req);
  if (!guestId) {
    return NextResponse.json(
      { success: true, linked: 0 },
      { status: 200 }
    );
  }

  try {
    const linked = await linkGuestAudits(guestId, authCtx.uid);
    return NextResponse.json({ success: true, linked }, { status: 200 });
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      // "linked: 0" would be a lie when Firestore itself is down.
      console.error("[POST /api/audits/link-guest] Firestore unavailable:", err.message);
      return NextResponse.json(
        {
          success: false,
          error: "FIRESTORE_UNAVAILABLE",
          message: "Couldn't sync your earlier report right now. It stays available via its direct link.",
        },
        { status: 503 }
      );
    }
    console.error("[POST /api/audits/link-guest] Failed:", err);
    return NextResponse.json(
      { success: false, error: "LINK_FAILED", message: "Couldn't sync your earlier report. It stays available via its direct link." },
      { status: 500 }
    );
  }
}
