import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  processCertificationReconciliationRetries,
  reconcileDirectoryData,
} from "@/lib/certification/records";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function verifyCronAuth(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const presented = Buffer.from((req.headers.get("authorization") ?? "").trim(), "utf8");
  const expected = Buffer.from(`Bearer ${secret}`, "utf8");
  return presented.length === expected.length && timingSafeEqual(presented, expected);
}

async function handleReconciliation(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) {
    return NextResponse.json({ success: false, error: "SERVICE_UNAVAILABLE" }, { status: 503 });
  }
  if (!verifyCronAuth(req)) {
    return NextResponse.json({ success: false, error: "NOT_FOUND" }, { status: 404 });
  }

  const mode = req.nextUrl.searchParams.get("mode") || "retries";
  const limitParam = Number(req.nextUrl.searchParams.get("limit")) || 20;
  const startedAt = Date.now();

  try {
    if (mode === "reconcile-directory") {
      const result = await reconcileDirectoryData(limitParam);
      const durationMs = Date.now() - startedAt;
      console.info(
        `[cron/certification-reconciliation] mode=${mode} scanned=${result.scanned} kept=${result.kept} pruned=${result.pruned} errors=${result.errors} durationMs=${durationMs}`
      );
      return NextResponse.json({ success: true, mode, durationMs, ...result }, { status: 200 });
    }
    if (mode === "all") {
      const retries = await processCertificationReconciliationRetries(limitParam);
      const directory = await reconcileDirectoryData(limitParam);
      const durationMs = Date.now() - startedAt;
      console.info(
        `[cron/certification-reconciliation] mode=${mode} retries=${retries.processed}/${retries.completed}/${retries.failed} dir=${directory.scanned}/${directory.kept}/${directory.pruned}/${directory.errors} durationMs=${durationMs}`
      );
      return NextResponse.json({ success: true, mode, durationMs, retries, directory }, { status: 200 });
    }
    const result = await processCertificationReconciliationRetries(limitParam);
    const durationMs = Date.now() - startedAt;
    console.info(
      `[cron/certification-reconciliation] mode=retries processed=${result.processed} completed=${result.completed} failed=${result.failed} durationMs=${durationMs}`
    );
    return NextResponse.json({ success: true, mode: "retries", durationMs, ...result }, { status: 200 });
  } catch (err) {
    console.error("[cron/certification-reconciliation] failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ success: false, error: "SERVICE_UNAVAILABLE" }, { status: 503 });
  }
}

/** Operator / cron reconciliation endpoint */
export async function POST(req: NextRequest) {
  return handleReconciliation(req);
}

export async function GET(req: NextRequest) {
  return handleReconciliation(req);
}

