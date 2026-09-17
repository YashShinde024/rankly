import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { processCertificationReconciliationRetries } from "@/lib/certification/records";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Bounded, authenticated recovery path for fail-open audit certification. */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) {
    return NextResponse.json({ success: false, error: "SERVICE_UNAVAILABLE" }, { status: 503 });
  }
  const presented = Buffer.from((req.headers.get("authorization") ?? "").trim(), "utf8");
  const expected = Buffer.from(`Bearer ${secret}`, "utf8");
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) {
    return NextResponse.json({ success: false, error: "NOT_FOUND" }, { status: 404 });
  }
  try {
    const result = await processCertificationReconciliationRetries(20);
    return NextResponse.json({ success: true, ...result }, { status: 200 });
  } catch {
    return NextResponse.json({ success: false, error: "SERVICE_UNAVAILABLE" }, { status: 503 });
  }
}
