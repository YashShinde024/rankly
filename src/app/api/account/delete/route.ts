import { NextRequest, NextResponse } from "next/server";
import { readJsonBody } from "@/lib/api/validate";
import {
  checkRecentAuth,
  enforceActionRateLimit,
  requireVerifiedUser,
  RECENT_AUTH_STRICT_MS,
} from "@/lib/account/guard";
import {
  deleteAuthAccount,
} from "@/lib/firebase/admin";
import {
  beginAccountDeletion,
  deleteOwnedAudits,
  deleteUserProfile,
  getUserPhotoPath,
  recordCleanupTask,
  resolveCleanupTask,
  FirestoreUnavailableError,
} from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

/**
 * POST /api/account/delete — PERMANENT, IMMEDIATE account deletion.
 *
 * This backend has no scheduler, so deletion is executed immediately and
 * labelled as irreversible in the UI (no fake grace period is promised).
 *
 * SERVER-CONTROLLED STATE MACHINE:
 *   The FIRST destructive step flips users/{uid}.accountStatus → "deleting"
 *   (transactional, idempotent). From that moment every normal product API
 *   rejects the account (see requireActiveUser), while THIS endpoint stays
 *   reachable so an interrupted run can be retried and reconciled.
 *
 * Sequence (all keyed on the VERIFIED token UID — never request input):
 *   1. recent-authentication enforcement (token auth_time ≤ 15 min)
 *   2. distributed rate limit (3 attempts / UID / 24h), fail-closed
 *   3. deliberate typed confirmation ("DELETE MY ACCOUNT")
 *   4. mark deleting (active|deactivated → deleting)
 *   5. profile photo blob removal — on failure a recoverable cleanupQueue
 *      task is recorded server-side; the user never sees internal cleanup
 *      details and success never silently depends on the orphan.
 *   6. paginated deletion of ALL audits owned by the uid
 *      (incomplete pass → retryable 503 BEFORE the profile disappears)
 *   7. users/{uid} document removal
 *   8. Firebase Auth account removal (server-side Admin SDK)
 *
 * IDEMPOTENCY: every step tolerates prior completion, so a retried request
 * after a partial failure finishes the job instead of re-running destruction.
 * The user is NEVER left with a working Firebase login once the profile has
 * been removed: auth deletion failure returns a retryable error while the
 * "deleting" state keeps product APIs locked.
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
        message: 'Type "DELETE MY ACCOUNT" exactly to confirm permanent deletion.',
      },
      { status: 400 }
    );
  }

  // 4. Enter the server-controlled "deleting" state BEFORE destroying
  // anything. Idempotent; a missing profile document is tolerated here (the
  // remaining steps still reconcile any leftovers + remove the auth identity).
  try {
    await beginAccountDeletion(uid);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes("ACCOUNT_NOT_FOUND")) {
      console.error("[POST /api/account/delete] Failed to mark deleting:", msg);
      return NextResponse.json(
        { success: false, error: "DELETION_STATE_FAILED", message: "Couldn't start deletion right now. Please try again." },
        { status: 500 }
      );
    }
  }

  try {
    // 5. Profile photo blob cleanup — uses ONLY the server-stored photoPath;
    // client-supplied URLs are never trusted for deletion. A failed removal
    // is recorded as a recoverable server-side cleanup task (never silently
    // dropped, never exposed to the user).
    try {
      const photoPath = await getUserPhotoPath(uid);
      const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
      if (photoPath && blobToken) {
        try {
          const { del } = await import("@vercel/blob");
          await del(photoPath, { token: blobToken });
          await resolveCleanupTask(uid, "photo-blob");
        } catch (blobErr) {
          await recordCleanupTask(uid, {
            type: "photo-blob",
            blobPath: photoPath,
            detail: `blob delete failed for stored path (${blobErr instanceof Error ? blobErr.message : "unknown"})`,
          });
          console.error("[account] stage=BLOB_DELETE code=PHOTO_BLOB_ORPHANED — cleanup task recorded");
        }
      } else if (photoPath && !blobToken) {
        await recordCleanupTask(uid, { type: "photo-blob", blobPath: photoPath, detail: "BLOB_READ_WRITE_TOKEN not configured" });
        console.error("[account] stage=BLOB_DELETE code=PHOTO_STORAGE_NOT_CONFIGURED — cleanup task recorded");
      }
    } catch (stageErr) {
      try {
        await recordCleanupTask(uid, { type: "photo-blob", detail: stageErr instanceof Error ? stageErr.message : "unknown" });
      } catch {
        // never mask the deletion flow with a cleanup-bookkeeping failure
      }
      console.error("[account] stage=PHOTO_LOOKUP failed:", stageErr instanceof Error ? stageErr.message : stageErr);
    }

    // 6. Paginated audit cleanup. An incomplete pass aborts the flow BEFORE
    // the profile/auth user is removed so the retry can finish safely. The
    // account remains in "deleting" meanwhile — normal APIs stay locked.
    const audits = await deleteOwnedAudits(uid);
    if (!audits.complete) {
      return NextResponse.json(
        {
          success: false,
          error: "DELETION_INCOMPLETE",
          message: "Deletion is still in progress. Please try again shortly.",
        },
        { status: 503 }
      );
    }

    // 7. Profile document removal (idempotent if already gone).
    try {
      await deleteUserProfile(uid);
    } catch (profileErr) {
      const pmsg = profileErr instanceof Error ? profileErr.message : String(profileErr);
      // A "not found" result is a completed prior attempt — safe to continue.
      if (!/NOT_FOUND|not-found/i.test(pmsg)) throw profileErr;
    }

    // 8. Firebase Auth removal — server-side only, verified uid.
    let authDeleted: boolean;
    try {
      authDeleted = await deleteAuthAccount(uid);
    } catch (authErr) {
      if (authErr instanceof Error && authErr.name === "FirebaseAdminUnavailableError") throw authErr;
      console.error("[account] stage=AUTH_DELETE failed:", authErr instanceof Error ? authErr.message : authErr);
      return NextResponse.json(
        {
          success: false,
          error: "AUTH_DELETION_FAILED",
          message: "Your Rankly data was deleted, but finalizing sign-in removal failed. Please retry once.",
        },
        { status: 503 }
      );
    }

    console.log(`[account] delete complete uid=<redacted> audits=${audits.deleted} authDeleted=${authDeleted}`);
    return NextResponse.json(
      { success: true, deleted: true },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      return NextResponse.json(
        { success: false, error: "FIRESTORE_UNAVAILABLE", message: "Rankly's storage is temporarily unavailable." },
        { status: 503 }
      );
    }
    console.error("[POST /api/account/delete] Failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { success: false, error: "DELETE_FAILED", message: "Couldn't complete deletion right now. Please try again." },
      { status: 500 }
    );
  }
}
