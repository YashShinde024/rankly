import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { permanentlyDeleteAccount } from "@/lib/account/permanent-deletion";
import {
  listAccountsDueForDeletion,
  FirestoreUnavailableError,
} from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";
// Serverless execution cap guard: the job itself stays bounded per invocation
// (see MAX_ACCOUNTS) so triggering it on a schedule can never overrun.
export const maxDuration = 60;

/** Accounts processed per invocation — bounded batches, never one giant run. */
const MAX_ACCOUNTS = 10;

/**
 * POST /api/cron/account-cleanup — scheduled permanent deletion of accounts
 * whose 30-day grace period has fully elapsed.
 *
 * This is the REAL server-side half of the grace-period state machine (no
 * frontend countdown): a scheduler (e.g. Vercel Cron) invokes it, it queries
 * users/{uid} records with accountStatus=deleting AND deletionScheduledFor
 * <= now (server time), and permanently destroys each one via
 * permanentlyDeleteAccount (photo blob → owned audits + certification purge
 * → Auth identity → profile document).
 *
 * PROTECTION: requires `Authorization: Bearer <CRON_SECRET>`. A missing or
 * wrong secret is indistinguishable from "not found" (404) to avoid probing;
 * an unconfigured CRON_SECRET fails closed (503) and logs loudly. No
 * internal cleanup details are exposed — the response carries only counts.
 *
 * IDEMPOTENCY + RETRY: each account's destruction tolerates prior partial
 * completion; accounts that fail or report incomplete stay eligible and are
 * retried on the next invocation. One account's failure never aborts the
 * batch — the job continues with the next UID.
 */
async function handleAccountCleanup(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) {
    console.error("[cron/account-cleanup] CRON_SECRET is missing or too short — refusing to run (fail closed).");
    return NextResponse.json(
      { success: false, error: "CLEANUP_UNAVAILABLE", message: "Cleanup is temporarily unavailable." },
      { status: 503 }
    );
  }

  const presented = (req.headers.get("authorization") || "").trim();
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(presented, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ success: false, error: "NOT_FOUND" }, { status: 404 });
  }

  let due: string[];
  try {
    due = await listAccountsDueForDeletion({ limit: MAX_ACCOUNTS });
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      return NextResponse.json(
        { success: false, error: "FIRESTORE_UNAVAILABLE", message: "Storage temporarily unavailable." },
        { status: 503 }
      );
    }
    throw err;
  }

  const startedAt = Date.now();
  let deleted = 0;
  let incomplete = 0;
  let failed = 0;
  for (const uid of due) {
    try {
      const result = await permanentlyDeleteAccount(uid);
      if (result.complete) deleted++;
      else incomplete++;
    } catch (err) {
      // Per-account isolation: log safely (never the uid) and continue.
      console.error(
        "[cron/account-cleanup] account failed:",
        err instanceof Error ? err.message : err
      );
      failed++;
    }
  }

  const durationMs = Date.now() - startedAt;
  console.info(
    `[cron/account-cleanup] processed=${due.length} deleted=${deleted} incomplete=${incomplete} failed=${failed} durationMs=${durationMs}`
  );
  return NextResponse.json(
    { success: true, processed: due.length, deleted, incomplete, failed, durationMs },
    { status: 200 }
  );
}

export async function POST(req: NextRequest) {
  return handleAccountCleanup(req);
}

export async function GET(req: NextRequest) {
  return handleAccountCleanup(req);
}
