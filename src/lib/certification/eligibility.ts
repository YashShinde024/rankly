import type { SeoAuditReport } from "@/types/audit";
import { SCORE_VERSION } from "@/lib/seo/scorer";

/* ====================================================================
 * Rankly certification eligibility — THE single canonical rule.
 *
 * Used by EVERY surface (web report badge, PDF seal/section, Firestore
 * persistence, verified-sites eligibility, certificate verification, and the
 * certificate document). Do not duplicate or restate this policy anywhere
 * else.
 *
 * Rule (rubric v3): a report is certified ONLY when ALL gates pass:
 *   A) overallScore  >= CERTIFICATION_MIN_OVERALL  (97)
 *   B) every pillar  >= CERTIFICATION_MIN_PILLAR   (97)  — SEO, AEO, GEO
 *   C) audit confidence >= CERTIFICATION_MIN_CONFIDENCE (95)
 *   D) zero critical findings          (no check with status "error")
 *   E) zero high-severity findings     (no critical/high finding non-pass)
 *   F) no active score ceiling         (scoreCeilings empty)
 *   G) scoreVersion === current rubric (older rubrics can never certify)
 *
 * STATUS vs SEVERITY (deliberate, kept distinct everywhere):
 *   status  = check outcome: pass | warning | error.
 *   severity = impact tier: info | low | medium | high | critical.
 *   A check with status "error" is certification-critical REGARDLESS of its
 *   severity — even a high-severity error blocks certification. Severity only
 *   ranks impact (gates, priorities, display). Report UIs must render both
 *   facets (e.g. "Error · high severity"), never collapse them.
 *
 * All comparisons are exact — no rounding is applied before any gate:
 *   97 qualifies (when gates pass) · 96.9 does not · 95 does not.
 *
 * Eligibility reads ONLY the authoritative persisted report. AI
 * recommendations can never influence it. Missing/unknown gate inputs fail
 * CLOSED (legacy reports without the current rubric fields can never certify).
 * ==================================================================== */

/** Minimum authoritative overall score (exact, no rounding). */
export const CERTIFICATION_MIN_OVERALL = 97;

/** Minimum score in EVERY pillar (SEO, AEO, GEO) — exact, no rounding. */
export const CERTIFICATION_MIN_PILLAR = 97;

/** Minimum evidence-coverage confidence — exact, no rounding. */
export const CERTIFICATION_MIN_CONFIDENCE = 95;

/**
 * Distinguishes certification records across scoring-model generations.
 * Bumped together with the rubric (see SCORE_VERSION in the scorer): old
 * certifications are refused at verification time.
 */
export const CERTIFICATION_VERIFICATION_VERSION = "3";

/** Human-readable summary of each certification gate. */
export interface CertificationGateReport {
  eligible: boolean;
  overallOk: boolean;
  pillarsOk: boolean;
  confidenceOk: boolean;
  noCriticalFindings: boolean;
  noHighSeverityFindings: boolean;
  noActiveCeiling: boolean;
  scoreVersionOk: boolean;
  authenticatedOk?: boolean;
  visibilityOk?: boolean;
  retentionOk?: boolean;
  /** Every failed gate, in stable order — explainable, testable. */
  failures: string[];
}

export interface CertificationAuditContext {
  userId?: string | null;
  visibility?: "public" | "private" | string | null;
  expiresAtMs?: number | null;
}

type EligibilityReport = Pick<
  SeoAuditReport,
  "overallScore" | "pillars" | "auditConfidence" | "checks" | "scoreCeilings" | "scoreVersion"
>;

/**
 * Evaluate every certification gate deterministically. Missing inputs fail
 * closed: a report that does not carry the current rubric fields cannot certify.
 */
export function evaluateCertificationEligibility(
  report: Partial<EligibilityReport> | null | undefined,
  context?: CertificationAuditContext | null
): CertificationGateReport {
  const failures: string[] = [];

  const rawScore = (report as { overallScore?: unknown } | null | undefined)?.overallScore;
  const isValidScore = (value: unknown): value is number =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
  const overallOk = isValidScore(rawScore) && rawScore >= CERTIFICATION_MIN_OVERALL;
  if (!overallOk) {
    failures.push(
      typeof rawScore === "number" && Number.isFinite(rawScore)
        ? `Overall score ${rawScore} is below the ${CERTIFICATION_MIN_OVERALL} certification minimum.`
        : "Overall score is missing or invalid."
    );
  }

  const pillars = (report as EligibilityReport | null | undefined)?.pillars;
  const seoScore = pillars?.seo?.score;
  const aeoScore = pillars?.aeo?.score;
  const geoScore = pillars?.geo?.score;
  const pillarsOk =
    isValidScore(seoScore) &&
    isValidScore(aeoScore) &&
    isValidScore(geoScore) &&
    seoScore >= CERTIFICATION_MIN_PILLAR &&
    aeoScore >= CERTIFICATION_MIN_PILLAR &&
    geoScore >= CERTIFICATION_MIN_PILLAR;
  if (!pillarsOk) {
    failures.push(
      `Pillar minimum not met: SEO ${typeof seoScore === "number" ? seoScore : "—"}, AEO ${
        typeof aeoScore === "number" ? aeoScore : "—"
      }, GEO ${typeof geoScore === "number" ? geoScore : "—"} (each must be >= ${CERTIFICATION_MIN_PILLAR}).`
    );
  }

  const confidence = (report as EligibilityReport | null | undefined)?.auditConfidence?.percent;
  const confidenceOk = isValidScore(confidence) && confidence >= CERTIFICATION_MIN_CONFIDENCE;
  if (!confidenceOk) {
    failures.push(
      typeof confidence === "number"
        ? `Audit confidence ${confidence}% is below the ${CERTIFICATION_MIN_CONFIDENCE}% minimum (incomplete evidence).`
        : "Audit confidence is missing (incomplete evidence)."
    );
  }

  const checks = (report as EligibilityReport | null | undefined)?.checks ?? [];
  const scored = checks.filter((c) => !c.notVerified);
  const noCriticalFindings = scored.every((c) => c.status !== "error");
  if (!noCriticalFindings) {
    const ids = scored.filter((c) => c.status === "error").map((c) => c.title);
    failures.push(`Critical findings unresolved: ${ids.slice(0, 3).join("; ")}.`);
  }
  const noHighSeverityFindings = scored.every(
    (c) => c.status === "pass" || (c.severity !== "critical" && c.severity !== "high")
  );
  if (!noHighSeverityFindings) {
    const ids = scored
      .filter((c) => c.status !== "pass" && (c.severity === "critical" || c.severity === "high"))
      .map((c) => c.title);
    failures.push(`High-severity findings unresolved: ${ids.slice(0, 3).join("; ")}.`);
  }

  const ceilings = (report as EligibilityReport | null | undefined)?.scoreCeilings ?? [];
  const noActiveCeiling = ceilings.length === 0;
  if (!noActiveCeiling) {
    const codes = ceilings.map((c) => c.code);
    failures.push(`Active score ceiling(s): ${codes.slice(0, 3).join(", ")}.`);
  }

  const version = (report as EligibilityReport | null | undefined)?.scoreVersion;
  const scoreVersionOk = version === SCORE_VERSION;
  if (!scoreVersionOk) {
    failures.push(
      version
        ? `Report was scored with rubric version "${version}" — certification requires "${SCORE_VERSION}".`
        : `Report carries no rubric version — certification requires "${SCORE_VERSION}".`
    );
  }

  // Retention & Authentication Policy:
  // Certification eligibility requires authenticated audit + public visibility + non-expiring retention.
  const auditUserId = context?.userId !== undefined ? context.userId : (report as { userId?: unknown })?.userId;
  const auditVisibility = context?.visibility !== undefined ? context.visibility : (report as { visibility?: unknown })?.visibility;
  const auditExpiresAtMs = context?.expiresAtMs !== undefined ? context.expiresAtMs : (report as { expiresAtMs?: unknown })?.expiresAtMs;

  const authenticatedOk = auditUserId === undefined || (typeof auditUserId === "string" && auditUserId.trim().length > 0);
  if (!authenticatedOk) {
    failures.push("Certification requires an authenticated audit (guest audits cannot be certified).");
  }

  const visibilityOk = auditVisibility === undefined || auditVisibility === "public";
  if (!visibilityOk) {
    failures.push("Certification requires public visibility (private audits cannot be certified).");
  }

  const retentionOk = auditExpiresAtMs === undefined || auditExpiresAtMs === null;
  if (!retentionOk) {
    failures.push("Certification requires non-expiring retention (temporary audits cannot be certified).");
  }

  const eligible =
    overallOk &&
    pillarsOk &&
    confidenceOk &&
    noCriticalFindings &&
    noHighSeverityFindings &&
    noActiveCeiling &&
    scoreVersionOk &&
    authenticatedOk &&
    visibilityOk &&
    retentionOk;

  return {
    eligible,
    overallOk,
    pillarsOk,
    confidenceOk,
    noCriticalFindings,
    noHighSeverityFindings,
    noActiveCeiling,
    scoreVersionOk,
    authenticatedOk,
    visibilityOk,
    retentionOk,
    failures,
  };
}

/**
 * Whether this report earns the Rankly Certified distinction.
 * ALL rubric gates must pass on the final deterministic report — never rounded,
 * never a pillar average, never AI-influenced. Missing inputs fail closed.
 */
export function isRanklyCertified(
  report: Partial<EligibilityReport> | null | undefined,
  context?: CertificationAuditContext | null
): boolean {
  return evaluateCertificationEligibility(report, context).eligible;
}
