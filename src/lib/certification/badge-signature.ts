import "server-only";

import { createHmac, timingSafeEqual } from "crypto";

export const BADGE_VERSION = "1";

export interface CanonicalBadgePayload {
  certificateId: string;
  domain: string;
  overallScore: number;
  seoScore: number;
  aeoScore: number;
  geoScore: number;
  issuedAt: string;
  scoreVersion: string;
  verificationVersion: string;
  badgeVersion: string;
}

/** Thrown when the badge signing key is not configured. Never carries the key. */
export class BadgeSigningUnavailableError extends Error {
  constructor() {
    super("BADGE_SIGNING_UNAVAILABLE");
    this.name = "BadgeSigningUnavailableError";
  }
}

/** Diagnostic check for operators and tests to verify if signing is ready without exposing secrets. */
export function checkBadgeSigningDiagnostics(): {
  status: "configured" | "missing_or_too_short" | "test_fallback";
  isProduction: boolean;
} {
  const configured = process.env.BADGE_SIGNING_SECRET;
  const isProduction = process.env.NODE_ENV === "production";
  if (typeof configured === "string" && configured.length >= 32) {
    return { status: "configured", isProduction };
  }
  if (isProduction) {
    return { status: "missing_or_too_short", isProduction: true };
  }
  return { status: "test_fallback", isProduction: false };
}

/**
 * THE single source of truth for the badge signing key.
 *
 *   - Production: BADGE_SIGNING_SECRET is mandatory (min 32 chars).
 *     A missing/weak secret fails CLOSED by throwing
 *     BadgeSigningUnavailableError — callers must render a neutral badge,
 *     never a signature derived from a known constant.
 *   - Non-production (dev/test): an explicitly controlled, clearly labelled
 *     test-only secret is used so unit tests stay deterministic without ever
 *     depending on production key material.
 *
 * FIREBASE_PRIVATE_KEY is deliberately NOT a fallback: key separation matters
 * (an auth-adjacent service-account key must not double as an HMAC badge key).
 * This module is server-only — the secret never reaches client bundles.
 */
function getBadgeSigningSecret(): string {
  const configured = process.env.BADGE_SIGNING_SECRET;
  if (typeof configured === "string" && configured.length >= 32) return configured;

  if (process.env.NODE_ENV === "production") {
    // Safe log: states the misconfiguration, never the key.
    console.error(
      "[badge] BADGE_SIGNING_SECRET is missing or too short in production — refusing to sign (fail closed)."
    );
    throw new BadgeSigningUnavailableError();
  }

  return "rankly-badge-test-only-secret-not-for-production";
}

/**
 * Build the canonical serialized string representation of the badge payload.
 * Deterministic order prevents whitespace / key reordering anomalies.
 */
export function serializeCanonicalBadgePayload(payload: CanonicalBadgePayload): string {
  return [
    `cert:${payload.certificateId}`,
    `dom:${payload.domain.toLowerCase()}`,
    `ovr:${payload.overallScore}`,
    `seo:${payload.seoScore}`,
    `aeo:${payload.aeoScore}`,
    `geo:${payload.geoScore}`,
    `iss:${payload.issuedAt}`,
    `scv:${payload.scoreVersion}`,
    `vfv:${payload.verificationVersion}`,
    `bgv:${payload.badgeVersion}`,
  ].join("|");
}

/**
 * Generate an HMAC-SHA256 signature for a certified badge payload.
 * Returns a 16-character hex token suitable for embedding in SVG metadata.
 * Throws BadgeSigningUnavailableError when production key material is missing.
 */
export function signBadgePayload(payload: CanonicalBadgePayload): string {
  const serialized = serializeCanonicalBadgePayload(payload);
  const secret = getBadgeSigningSecret();
  return createHmac("sha256", secret).update(serialized).digest("hex").slice(0, 16);
}

/**
 * Timing-safe verification that a signature matches the given badge payload.
 * Never throws on malformed user input — any invalid shape returns false.
 */
export function verifyBadgeSignature(payload: CanonicalBadgePayload, signature: string): boolean {
  if (!signature || typeof signature !== "string") return false;
  const candidate = signature.trim().toLowerCase();
  // Signatures are fixed 16-char lowercase hex; reject anything else BEFORE
  // any comparison so timingSafeEqual always sees equal-length buffers.
  if (!/^[0-9a-f]{16}$/.test(candidate)) return false;
  let expected: string;
  try {
    expected = signBadgePayload(payload);
  } catch {
    return false;
  }
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(candidate, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
