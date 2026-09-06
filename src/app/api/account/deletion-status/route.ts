import { NextRequest, NextResponse } from "next/server";
import { enforceActiveStatus, requireVerifiedUser } from "@/lib/account/guard";
import { getDeletionSchedule } from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

/**
 * GET /api/account/deletion-status — grace-period state for the signed-in user.
 *
 * Deliberately reachable DURING grace (allowDeleting): every normal product
 * API stays blocked, but the user must be able to see their scheduled date
 * and reach cancellation. Serves server-authoritative lifecycle state only —
 * no profile, report, or PII content beyond the schedule itself.
 */
export async function GET(req: NextRequest) {
  const auth = await requireVerifiedUser(req);
  if ("res" in auth) return auth.res;
  const { uid } = auth.ctx;

  // Deactivated accounts have nothing pending; deleting accounts may read
  // their own schedule. Anything else proceeds to the precise read below.
  const blocked = await enforceActiveStatus(uid, { allowDeleting: true });
  if (blocked) return blocked;

  try {
    const schedule = await getDeletionSchedule(uid);
    if (!schedule) {
      return NextResponse.json(
        { success: false, error: "ACCOUNT_NOT_FOUND", message: "No Rankly profile was found for this sign-in." },
        { status: 404 }
      );
    }
    return NextResponse.json(
      {
        success: true,
        accountStatus: schedule.accountStatus,
        deletionRequestedAt:
          schedule.deletionRequestedAtMs !== null ? new Date(schedule.deletionRequestedAtMs).toISOString() : null,
        deletionScheduledFor:
          schedule.deletionScheduledForMs !== null ? new Date(schedule.deletionScheduledForMs).toISOString() : null,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[GET /api/account/deletion-status] Failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { success: false, error: "STATUS_FAILED", message: "Couldn't load deletion status right now." },
      { status: 500 }
    );
  }
}
