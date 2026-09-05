import type { SeoAuditReport } from "@/types/audit";

/* ====================================================================
 * Rankly certification eligibility — THE single canonical rule.
 *
 * Used by EVERY surface (web report badge, PDF seal/section, Firestore
 * persistence, leaderboard eligibility, certificate verification). Do not
 * duplicate or restate this condition anywhere else.
 *
 * Rule: a report is certified when its final deterministic overall score
 * is STRICTLY greater than 95. No rounding is applied before comparison:
 *   100, 99.9, 96, 95.1  → certified
 *   95, 94.9, 90          → NOT certified
 *
 * Eligibility reads ONLY the authoritative persisted overallScore. AI
 * recommendations can never influence it.
 * ==================================================================== */

/** Strict certification threshold — comparison is always `score > 95`. */
export const CERTIFICATION_MIN_EXCLUSIVE = 95;

/**
 * Distinguishes certification records across scoring-model generations.
 * Bump ONLY when the deterministic rubric changes in a way that makes old
 * certifications incomparable; verification refuses stale versions.
 */
export const CERTIFICATION_VERIFICATION_VERSION = "1";

/**
 * Whether this report earns the Rankly Certified distinction.
 * Strict `overallScore > 95` on the final deterministic overall score —
 * never rounded, never a pillar average, never AI-influenced.
 */
export function isRanklyCertified(report: Pick<SeoAuditReport, "overallScore">): boolean {
  const score = (report as { overallScore?: unknown } | null | undefined)?.overallScore;
  return typeof score === "number" && Number.isFinite(score) && score > CERTIFICATION_MIN_EXCLUSIVE;
}
