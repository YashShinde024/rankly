import "server-only";

/**
 * Canonical certificate resolver — re-exported here for discoverability.
 * The implementation lives in ./records alongside the Firestore helpers
 * so there is exactly ONE lookup/validation pipeline.
 *
 * All surfaces MUST use resolveVerifiedCertificate():
 *   - /certificate/[id] page + print document
 *   - /api/badge/[id] endpoint
 *   - verified-sites links (pass canonical auditId)
 */
export {
  resolveVerifiedCertificate,
  normalizeCertificateIdentifier,
  diagnosticHttpStatus,
  diagnoseCertificateBadge,
  getVerifiedCertification,
  resolveCertificationState,
  certificateIdForAudit,
  legacyCertificateIdForAudit,
  hasValidCertificationRetention,
  reconcileDirectoryData,
} from "./records";
export type {
  CanonicalCertificateResult,
  CertificateDiagnostic,
  NormalizedIdentifier,
  PublicCertificateView,
  ReconcileDirectorySummary,
} from "./records";
