import { NextRequest, NextResponse } from "next/server";
import { isProductionDeployment } from "@/lib/firebase/admin";
import { consumeRateLimit, refundRateLimit, rateLimitKey } from "@/lib/firebase/firestore-repo";
import { antiAbuse } from "@/lib/security/rate-limiter";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/gate — pre-auth throttle gate.
 *
 * Rankly's login/signup/reset run through the Firebase CLIENT SDK (browser →
 * Firebase), which never touches this server. This gate gives the application
 * a DISTRIBUTED, server-authoritative brake around those actions without
 * changing the product flow: the UI calls it immediately before invoking
 * Firebase and skips the action (with generic messaging) when throttled.
 *
 * Keyed by: client IP + action + SHA-256(email) — raw emails are NEVER
 * persisted; passwords never touch this endpoint. Two windows per attempt:
 *   - narrow (per IP+email): brute-force a single account
 *   - wide   (per IP only):  spray many accounts from one host
 *
 * FAILURE POLICY (explicit, Phase 2 §15):
 *   - Firestore unconfigured on a PRODUCTION deployment → FAIL CLOSED (503).
 *     A production deployment without its limiter must not offer auth flows.
 *   - Transient limiter errors → FAIL OPEN for availability, with loud
 *     server-side logging so outages are visible. In-memory per-instance
 *     fallback counters still apply during such windows.
 *   - Local development (no Firestore) → in-memory fallback only.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface GateAction {
  maxPerEmailWindow: number;
  emailWindowMs: number;
  maxPerIpWindow: number;
  ipWindowMs: number;
}

const ACTIONS: Record<string, GateAction> = {
  // Brute-force protection with backoff-friendly budgets.
  login: { maxPerEmailWindow: 8, emailWindowMs: 15 * 60_000, maxPerIpWindow: 40, ipWindowMs: 60 * 60_000 },
  signup: { maxPerEmailWindow: 4, emailWindowMs: 60 * 60_000, maxPerIpWindow: 10, ipWindowMs: 60 * 60_000 },
  reset: { maxPerEmailWindow: 3, emailWindowMs: 60 * 60_000, maxPerIpWindow: 8, ipWindowMs: 60 * 60_000 },
  verifyResend: { maxPerEmailWindow: 5, emailWindowMs: 60 * 60_000, maxPerIpWindow: 15, ipWindowMs: 60 * 60_000 },
};

/** In-process fallback used when Firestore is unavailable (dev/outage). */
const fallbackHits = new Map<string, number[]>();

function fallbackConsume(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (fallbackHits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    fallbackHits.set(key, hits);
    return false;
  }
  hits.push(now);
  fallbackHits.set(key, hits);
  return true;
}

function fallbackRefund(key: string): void {
  const hits = fallbackHits.get(key);
  if (!hits?.length) return;
  hits.pop();
  if (hits.length) fallbackHits.set(key, hits);
  else fallbackHits.delete(key);
}

export async function POST(req: NextRequest) {
  let body: { action?: unknown; email?: unknown };
  try {
    const text = await req.text();
    if (text.length > 512) throw new Error("oversized");
    body = JSON.parse(text);
  } catch {
    return NextResponse.json(
      { success: false, error: "INVALID_REQUEST", message: "Malformed request." },
      { status: 400 }
    );
  }

  const action = typeof body.action === "string" ? body.action : "";
  const config = ACTIONS[action];
  if (!config) {
    return NextResponse.json(
      { success: false, error: "INVALID_ACTION", message: "Unsupported action." },
      { status: 400 }
    );
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email)) {
    // Malformed input gets useful validation — no enumeration risk here.
    return NextResponse.json(
      { success: false, error: "INVALID_EMAIL", message: "Enter a valid email address." },
      { status: 400 }
    );
  }

  const ip = antiAbuse.extractClientIp(req);

  // Narrow window: IP + action + hashed email.
  const emailKey = rateLimitKey("auth", ip, action, email);
  // Wide window: IP + action only (account spray across many addresses).
  const ipKey = rateLimitKey("auth-ip", ip, action);

  const emailResult = await consumeRateLimit(
    emailKey,
    config.maxPerEmailWindow,
    config.emailWindowMs
  );

  let emailAllowed: boolean;
  let emailReservedInFirestore = false;
  let retryAfter = 0;
  let degraded = false;

  if (emailResult === null) {
    // Limiter infrastructure unavailable → explicit policy (see header).
    if (isProductionDeployment()) {
      console.error("[auth/gate] Limiter unavailable in production — failing closed.");
      return NextResponse.json(
        {
          success: false,
          error: "SERVICE_UNAVAILABLE",
          message: "Sign-in is temporarily unavailable. Please try again shortly.",
        },
        { status: 503 }
      );
    }
    degraded = true;
    emailAllowed = fallbackConsume(emailKey, config.maxPerEmailWindow, config.emailWindowMs);
  } else {
    emailAllowed = emailResult.allowed;
    emailReservedInFirestore = emailResult.allowed;
    retryAfter = emailResult.retryAfterSeconds;
  }

  if (!emailAllowed) {
    return NextResponse.json(
      {
        success: false,
        error: "TOO_MANY_ATTEMPTS",
        message: "Too many attempts. Please wait a few minutes and try again.",
        ...(retryAfter ? { retryAfterSeconds: retryAfter } : {}),
      },
      { status: 429, headers: retryAfter ? { "Retry-After": String(retryAfter) } : undefined }
    );
  }

  const rollbackEmailReservation = async () => {
    if (emailReservedInFirestore) await refundRateLimit(emailKey);
    else if (degraded) fallbackRefund(emailKey);
  };

  const ipResult = await consumeRateLimit(ipKey, config.maxPerIpWindow, config.ipWindowMs).catch(() => null);
  let ipAllowed: boolean;
  if (ipResult === null) {
    if (isProductionDeployment()) {
      await rollbackEmailReservation();
      console.error("[auth/gate] Limiter unavailable in production — failing closed.");
      return NextResponse.json(
        {
          success: false,
          error: "SERVICE_UNAVAILABLE",
          message: "Sign-in is temporarily unavailable. Please try again shortly.",
        },
        { status: 503 }
      );
    }
    degraded = true;
    ipAllowed = fallbackConsume(ipKey, config.maxPerIpWindow, config.ipWindowMs);
  } else {
    ipAllowed = ipResult.allowed;
    retryAfter = ipResult.retryAfterSeconds || retryAfter;
  }

  if (!ipAllowed) {
    await rollbackEmailReservation();
    return NextResponse.json(
      {
        success: false,
        error: "TOO_MANY_ATTEMPTS",
        message: "Too many attempts from your network. Please try again later.",
        ...(retryAfter ? { retryAfterSeconds: retryAfter } : {}),
      },
      { status: 429, headers: retryAfter ? { "Retry-After": String(retryAfter) } : undefined }
    );
  }

  return NextResponse.json({ success: true, ...(degraded ? { degraded: true } : {}) }, { status: 200 });
}
