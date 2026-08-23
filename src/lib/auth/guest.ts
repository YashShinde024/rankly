import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";

/**
 * Guest identity via signed httpOnly cookie.
 * Survives refresh / browser restart; clearing the cookie only resets the
 * server-side record link, and the guests/{id} document still enforces usage.
 */

export const GUEST_COOKIE = "rankly_guest";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/**
 * Dedicated production secret for guest-cookie signing (GUEST_COOKIE_SECRET).
 * NEVER derived from FIREBASE_PRIVATE_KEY or GEMINI_API_KEY — those keys have
 * different rotation cycles and exposure surfaces.
 *
 * Production deployments without the secret fail closed: cookies cannot be
 * signed or validated, so guest flows answer an explicit configuration error
 * instead of running with a guessable fallback key. Local development keeps a
 * stable dev-only default so `next dev` works out of the box.
 */
function getGuestSecret(): string {
  const secret = process.env.GUEST_COOKIE_SECRET?.trim();
  if (secret) return secret;
  const isProd =
    process.env.NODE_ENV === "production" || process.env.VERCEL_ENV !== undefined;
  if (isProd) {
    throw new Error(
      "GUEST_COOKIE_SECRET is not configured. Set a strong random value in Vercel environment variables."
    );
  }
  console.warn("[auth/guest] GUEST_COOKIE_SECRET missing — using local-dev fallback secret.");
  return "rankly-guest-secret-LOCAL-DEV-ONLY";
}

/** Proper HMAC-SHA256 signature over the id (not a plain hash of value+secret). */
function sign(value: string): string {
  return createHmac("sha256", getGuestSecret()).update(value).digest("hex");
}

export function createGuestId(): string {
  return randomBytes(16).toString("hex");
}

/** Reads and validates the guest cookie. Returns null if absent/tampered. */
export function readGuestId(req: NextRequest): string | null {
  try {
    const raw = req.cookies.get(GUEST_COOKIE)?.value;
    if (!raw) return null;
    const [id, sig] = raw.split(".");
    if (!id || !sig || !/^[0-9a-f]{32}$/.test(id)) return null;
    const expected = sign(id);
    if (
      sig.length !== expected.length ||
      !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    ) {
      return null;
    }
    return id;
  } catch {
    // Unconfigured production secret → treat as no valid guest session.
    return null;
  }
}

/** Sets (or refreshes) the signed guest cookie on an outgoing response. */
export function attachGuestCookie(res: NextResponse, guestId: string): void {
  res.cookies.set(GUEST_COOKIE, `${guestId}.${sign(guestId)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: ONE_YEAR_SECONDS,
    path: "/",
  });
}
