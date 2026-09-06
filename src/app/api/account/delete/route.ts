import { NextRequest, NextResponse } from "next/server";
import { readJsonBody } from "@/lib/api/validate";
import {
  checkRecentAuth,
  enforceActionRateLimit,
  requireVerifiedUser,
  RECENT_AUTH_STRICT_MS,
} from "@/lib/account/guard";
import {
  requestAccountDeletion,
  FirestoreUnavailableError,
} from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

/**
 * POST /api/account/delete — REQUEST a 30-day grace-period deletion.
 *
 * This endpoint schedules destruction — it destroys nothing. The lifecycle is:
 *
 *   ACTIVE ──request──▶ DELETING (grace, product APIs blocked, cancellable)
 *     ──30 days──▶ scheduled cleanup PERMANENTLY deletes everything
 *
 * SERVER-CONTROLLED STATE MACHINE (all keyed on the VERIFIED token UID):
 *   1. recent-authentication enforcement (token auth_time ≤ 15 min)
 *   2. distributed rate limit (3 attempts / UID / 24h), fail-closed
 *   3. deliberate typed confirmation ("DELETE MY ACCOUNT")
 *   4. transactional grace request (active|deactivated → deleting with
 *      server timestamps deletionRequestedAt + deletionScheduledFor)
 *
 * During grace: normal product APIs stay blocked, private reports stay
 * inaccessible, audits/creation/modification are refused, and cancellation
 * via POST /api/account/cancel-deletion restores full access. After the
 * deadline, POST /api/cron/account-cleanup (server-secret protected)
 * permanently deletes the photo blob, owned audits (+ their certification /
 * leaderboard rows), the Firebase Auth identity, and the profile document.
 *
 * IDEMPOTENCY: repeating the request returns the existing schedule instead
 * of extending or duplicating it.
 */
export async function POST(req: NextRequest) {
  const auth = await requireVerifiedUser(req);
  if ("res" in auth) return auth.res;
  const { uid } = auth.ctx;

  const stale = checkRecentAuth(auth.ctx, RECENT_AUTH_STRICT_MS);
  if (stale) return stale;

  const limited = await enforceActionRateLimit("acct-delete", uid, 3, 24 * 60 * 60 * 1000);
  if (limited) return limited;

  // Deliberate typed confirmation — a checkbox or client flag proves nothing.
  const body = await readJsonBody<{ confirmation?: unknown }>(req, { maxBytes: 2 * 1024 });
  if (!body.ok) {
    return NextResponse.json(
      { success: false, error: body.error, message: body.message },
      { status: body.status }
    );
  }
  const confirmation = typeof body.data.confirmation === "string" ? body.data.confirmation.trim() : "";
  if (confirmation !== "DELETE MY ACCOUNT") {
    return NextResponse.json(
      {
        success: false,
        error: "INVALID_CONFIRMATION",
        message: 'Type "DELETE MY ACCOUNT" exactly to request deletion.',
      },
      { status: 400 }
    );
  }

  try {
    const schedule = await requestAccountDeletion(uid);
    console.log(`[account] deletion requested uid=<redacted> alreadyPending=${schedule.alreadyPending}`);
    return NextResponse.json(
      {
        success: true,
        deletionRequested: true,
        accountStatus: "deleting",
        alreadyPending: schedule.alreadyPending,
        deletionRequestedAt: schedule.deletionRequestedAt.toISOString(),
        deletionScheduledFor: schedule.deletionScheduledFor.toISOString(),
        message:
          "Your account is scheduled for deletion. Your account and its data will be permanently deleted after the grace period. You can cancel deletion any time before then.",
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
    console.error("[POST /api/account/delete] Failed:", msg);
    return NextResponse.json(
      { success: false, error: "DELETE_REQUEST_FAILED", message: "Couldn't schedule deletion right now. Please try again." },
      { status: 500 }
    );
  }
}
