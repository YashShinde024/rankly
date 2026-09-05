import "server-only";

import { createHmac } from "crypto";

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

/**
 * Server secret used for HMAC-SHA256 signature generation.
 * Falls back to private Firebase key or environment-specific secret.
 */
function getBadgeSigningSecret(): string {
  return (
    process.env.BADGE_SIGNING_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    "rankly-authoritative-badge-verification-secret"
  );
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
 */
export function signBadgePayload(payload: CanonicalBadgePayload): string {
  const serialized = serializeCanonicalBadgePayload(payload);
  const secret = getBadgeSigningSecret();
  return createHmac("sha256", secret).update(serialized).digest("hex").slice(0, 16);
}

/**
 * Verify that a signature matches the given badge payload.
 */
export function verifyBadgeSignature(payload: CanonicalBadgePayload, signature: string): boolean {
  if (!signature || typeof signature !== "string") return false;
  const expected = signBadgePayload(payload);
  return expected.toLowerCase() === signature.trim().toLowerCase();
}
