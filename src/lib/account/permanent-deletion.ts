import "server-only";

import { deleteAuthAccount } from "@/lib/firebase/admin";
import {
  deleteOwnedAudits,
  deleteUserProfile,
  getUserPhotoPath,
  recordCleanupTask,
  resolveCleanupTask,
  FirestoreUnavailableError,
} from "@/lib/firebase/firestore-repo";
import { purgeCertificationsForAudits } from "@/lib/certification/records";

export interface PermanentDeletionResult {
  /** True only when every destructive step finished — safe to stop retrying. */
  complete: boolean;
  auditsDeleted: number;
  /** Machine-readable checkpoint for operators/logs; never user-facing. */
  stage: "BLOB" | "AUDITS" | "AUTH" | "PROFILE" | "DONE";
}

/**
 * Execute the destructive half of account deletion for one uid. Called ONLY
 * by the scheduled cleanup job after the 30-day grace period has elapsed —
 * never directly by user requests.
 *
 * ORDER (retry-safe by construction):
 *   1. profile-photo blob (best-effort; failures recorded as recoverable
 *      server-side cleanup tasks, never fatal)
 *   2. owned audits, bounded per call; certifications/leaderboard rows for
 *      each destroyed batch purged incrementally (never speculatively)
 *   3. Firebase Auth identity — BEFORE the profile document, so a failure
 *      here leaves the users/{uid} record behind and the next cleanup pass
 *      retries instead of orphaning an undeletable login
 *   4. users/{uid} profile document (last)
 *
 * IDEMPOTENCY: every step tolerates prior completion. `complete: false`
 * means "retry me later" — the users/{uid} record (status deleting, schedule
 * elapsed) is still present, so the next scheduled pass resumes.
 */
export async function permanentlyDeleteAccount(uid: string): Promise<PermanentDeletionResult> {
  // 1. Profile photo blob — server-stored path only; never fatal.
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
      // never mask the deletion flow with cleanup-bookkeeping failures
    }
    console.error("[account] stage=PHOTO_LOOKUP failed:", stageErr instanceof Error ? stageErr.message : stageErr);
  }

  // 2. Owned audits (bounded) + incremental certification purge.
  let auditsDeleted = 0;
  try {
    const audits = await deleteOwnedAudits(uid, {
      onDeletedAuditIds: async (ids) => {
        await purgeCertificationsForAudits(ids);
      },
    });
    auditsDeleted = audits.deleted;
    if (!audits.complete) {
      return { complete: false, auditsDeleted, stage: "AUDITS" };
    }
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) throw err;
    console.error("[account] stage=AUDITS failed:", err instanceof Error ? err.message : err);
    return { complete: false, auditsDeleted, stage: "AUDITS" };
  }

  // 3. Firebase Auth identity BEFORE the profile document (retry-safe order).
  try {
    await deleteAuthAccount(uid);
  } catch (authErr) {
    if (authErr instanceof Error && authErr.name === "FirebaseAdminUnavailableError") throw authErr;
    console.error("[account] stage=AUTH_DELETE failed:", authErr instanceof Error ? authErr.message : authErr);
    return { complete: false, auditsDeleted, stage: "AUTH" };
  }

  // 4. Profile document removal (idempotent if already gone).
  try {
    await deleteUserProfile(uid);
  } catch (profileErr) {
    const pmsg = profileErr instanceof Error ? profileErr.message : String(profileErr);
    if (!/NOT_FOUND|not-found/i.test(pmsg)) {
      console.error("[account] stage=PROFILE_DELETE failed:", pmsg);
      return { complete: false, auditsDeleted, stage: "PROFILE" };
    }
  }

  console.log(`[account] permanent deletion complete uid=<redacted> audits=${auditsDeleted}`);
  return { complete: true, auditsDeleted, stage: "DONE" };
}
