import { NextRequest, NextResponse } from "next/server";
import { readJsonBody } from "@/lib/api/validate";
import {
  checkRecentAuth,
  enforceActionRateLimit,
  requireVerifiedUser,
  RECENT_AUTH_RELAXED_MS,
} from "@/lib/account/guard";
import {
  cancelAccountDeletion,
  FirestoreUnavailableError,
} from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

/**
 * POST /api/account/cancel-deletion — cancel a pending grace-period deletion.
 *
 * Allowed ONLY before deletionScheduledFor (server-time comparison inside a
 * transaction). Restores accountStatus=active, clears the pending schedule,
 * and stamps deletionCancelledAt for history — the user resumes normal use
 * immediately. After the deadline it fails with DELETION_WINDOW_EXPIRED and
 * the account proceeds to scheduled permanent deletion.
 *
 * Guards mirror the restorative flows: verified token identity, recent
 * authentication (relaxed 1h window — a fresh sign-in always qualifies), and
 * distributed rate limiting, all fail-closed.
 */
export async function POST(req: NextRequest) {
  const auth = await requireVerifiedUser(req);
  if ("res" in auth) return auth.res;
  const { uid } = auth.ctx;

  const stale = checkRecentAuth(auth.ctx, RECENT_AUTH_RELAXED_MS);
  if (stale) return stale;

  const limited = await enforceActionRateLimit("acct-cancel-delete", uid, 5, 60 * 60 * 1000);
  if (limited) return limited;

  const body = await readJsonBody(req, { maxBytes: 2 * 1024 });
  if (!body.ok) {
    return NextResponse.json(
      { success: false, error: body.error, message: body.message },
      { status: body.status }
    );
  }

  try {
    await cancelAccountDeletion(uid);
    console.log("[account] deletion cancelled uid=<redacted>");
    return NextResponse.json(
      {
        success: true,
        cancelled: true,
        accountStatus: "active",
        message: "Deletion cancelled. Your workspace is fully restored.",
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      return NextResponse.json(
        { success: false, error: "FIRESTORE_UNAVAILABLE", message: "Rankly's storage is temporarily unavailable." },
        { status: 503 }
      );
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("ACCOUNT_NOT_FOUND")) {
      return NextResponse.json(
        { success: false, error: "ACCOUNT_NOT_FOUND", message: "No Rankly profile was found for this sign-in." },
        { status: 400 }
      );
    }
    if (msg.includes("ACCOUNT_NOT_DELETING")) {
      return NextResponse.json(
        { success: false, error: "NOT_PENDING_DELETION", message: "This account has no pending deletion to cancel." },
        { status: 409 }
      );
    }
    if (msg.includes("DELETION_WINDOW_EXPIRED")) {
      // Cancellation vs permanent deletion are deliberately distinct: once
      // the grace deadline passes, only the scheduled cleanup may act.
      return NextResponse.json(
        { success: false, error: "DELETION_WINDOW_EXPIRED", message: "The grace period has ended and this account can no longer be restored." },
        { status: 410 }
      );
    }
    console.error("[POST /api/account/cancel-deletion] Failed:", msg);
    return NextResponse.json(
      { success: false, error: "CANCEL_FAILED", message: "Couldn't cancel deletion right now. Please try again." },
      { status: 500 }
    );
  }
}
