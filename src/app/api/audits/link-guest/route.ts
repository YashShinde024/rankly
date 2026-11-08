import { NextRequest, NextResponse } from "next/server";
import { FirestoreUnavailableError, linkGuestAudits } from "@/lib/firebase/firestore-repo";
import { enqueueCertificationReconciliationRetry, reconcileCertificationForAudit } from "@/lib/certification/records";
import { requireActiveUser } from "@/lib/account/guard";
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
 * Guarded by requireActiveUser: deactivated/deleting accounts cannot link.
 */
export async function POST(req: NextRequest) {
  const auth = await requireActiveUser(req);
  if ("res" in auth) return auth.res;

  const guestId = readGuestId(req);
  if (!guestId) {
    return NextResponse.json(
      { success: true, linked: 0 },
      { status: 200 }
    );
  }

  try {
    const linkedIds: string[] = [];
    const linked = await linkGuestAudits(guestId, auth.ctx.uid, {
      onLinked: (auditId) => {
        linkedIds.push(auditId);
      },
    });
    // Linking lifts guest expiry, which the verified-sites index denormalizes:
    // refresh derived certification state ONLY when the account email is already verified.
    // Unverified accounts link audits safely (authenticated + non-expiring + public),
    // but certification is deferred until the email address is verified.
    if (auth.ctx.emailVerified) {
      for (const auditId of linkedIds.slice(0, 25)) {
        await reconcileCertificationForAudit(auditId).catch(async (err) => {
          console.error(
            "[POST /api/audits/link-guest] post-link reconcile failed:",
            err instanceof Error ? err.message : err
          );
          // Durably enqueue retry so any intermittent Firestore glitch is recovered
          await enqueueCertificationReconciliationRetry(auditId).catch((enqueueErr) => {
            console.error(
              "[POST /api/audits/link-guest] failed to enqueue reconcile retry:",
              enqueueErr instanceof Error ? enqueueErr.message : enqueueErr
            );
          });
        });
      }
    } else {
      console.info(
        `[POST /api/audits/link-guest] Skipped certification reconciliation for unverified user ${auth.ctx.uid} (${linkedIds.length} audits linked)`
      );
    }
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
