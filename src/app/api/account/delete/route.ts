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
  deleteOwnedAudits,
  deleteUserProfile,
  getUserPhotoPath,
  FirestoreUnavailableError,
} from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

/**
 * POST /api/account/delete — PERMANENT, IMMEDIATE account deletion.
 *
 * This backend has no scheduler, so deletion is executed immediately and
 * labelled as irreversible in the UI (no fake grace period is promised).
 *
 * Sequence (all keyed on the VERIFIED token UID — never request input):
 *   1. recent-authentication enforcement (token auth_time ≤ 15 min)
 *   2. distributed rate limit (3 attempts / UID / 24h), fail-closed
 *   3. deliberate typed confirmation ("DELETE MY ACCOUNT")
 *   4. profile photo blob removal (server-stored photoPath only)
 *   5. paginated deletion of ALL audits owned by the uid
 *   6. users/{uid} document removal
 *   7. Firebase Auth account removal (server-side Admin SDK)
 *
 * IDEMPOTENCY: every step tolerates prior completion (missing docs/photos,
 * zero audits, already-deleted auth user), so a retried request after a
 * partial failure finishes the job instead of re-running destruction.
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

  let photoCleanupFailed = false;

  try {
    // 4. Profile photo blob cleanup — uses ONLY the server-stored photoPath;
    // client-supplied URLs are never trusted for deletion.
    try {
      const photoPath = await getUserPhotoPath(uid);
      const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
      if (photoPath && blobToken) {
        const { del } = await import("@vercel/blob");
        await del(photoPath, { token: blobToken });
      } else if (photoPath && !blobToken) {
        photoCleanupFailed = true;
        console.error("[account] stage=BLOB_DELETE code=PHOTO_STORAGE_NOT_CONFIGURED — blob orphaned");
      }
    } catch (blobErr) {
      // Non-fatal for the overall deletion but NEVER silently ignored:
      photoCleanupFailed = true;
      console.error(
        "[account] stage=BLOB_DELETE code=PHOTO_BLOB_ORPHANED:",
        blobErr instanceof Error ? blobErr.message : blobErr
      );
    }

    // 5. Paginated audit cleanup. An incomplete pass aborts the flow BEFORE
    // the profile/auth user is removed so the retry can finish safely.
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

    // 6. Profile document removal (idempotent if already gone).
    await deleteUserProfile(uid);

    // 7. Firebase Auth removal — server-side only, verified uid.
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

    console.log(`[account] delete complete uid=<redacted> audits=${audits.deleted} authDeleted=${authDeleted} photoOrphaned=${photoCleanupFailed}`);
    return NextResponse.json(
      { success: true, deleted: true, photoCleanupFailed },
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
