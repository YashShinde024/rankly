import "server-only";

import { createHash } from "crypto";
import { getAdminDb } from "@/lib/firebase/admin";
import { getAuditFromFirestore } from "@/lib/firebase/firestore-repo";
import {
  CERTIFICATION_VERIFICATION_VERSION,
  evaluateCertificationEligibility,
  isRanklyCertified,
} from "@/lib/certification/eligibility";
import { SCORE_VERSION } from "@/lib/seo/scorer";
import { extractCanonicalHostname } from "@/lib/url";

/* ====================================================================
 * Rankly certification + verified-sites index persistence (server-only).
 *
 * Collections:
 *   certifications/{auditId}  — one document per QUALIFYING audit.
 *                               Deterministic ID ⇒ reprocessing the same
 *                               audit is idempotent by construction.
 *   leaderboard/{domain}      — ONE canonical entry per domain, pointing
 *                               at that domain's latest qualifying audit.
 *                               Deterministic ID ⇒ concurrent reconciles
 *                               converge on the same document; no duplicates.
 *                               ("leaderboard" is a historical storage name
 *                               for the verified-sites index — never a
 *                               user-facing ranking. Renaming the collection
 *                               would orphan production state for zero
 *                               benefit, so the name is preserved while all
 *                               code and product terminology moved on.)
 *
 * SECURITY MODEL (mirrors the rest of the codebase):
 *   - Only authoritative, completed, PUBLIC audits can create or hold
 *     certification state. The server loads the stored audit itself and
 *     computes eligibility — client-submitted scores are never trusted
 *     (no endpoint accepts a score for certification purposes).
 *   - Private-visibility audits never create, modify, or invalidate
 *     certification/verified-sites state.
 *   - Expired or deleted audits can never be presented as certified:
 *     certificate verification revalidates against the authoritative audit
 *     (read-time expiry is authoritative, as everywhere else), and the
 *     verified-sites index carries denormalized retention state that is
 *     refreshed on every certification transition.
 *   - Firestore rules deny ALL client access to both collections; every
 *     read/write here uses the Admin SDK.
 *   - Certification writes are fail-open with loud logging: they must
 *     never break or delay audit completion.
 * ==================================================================== */

export type CertificationStatus = "certified" | "superseded";

/**
 * Deterministic certificate ID for an audit: RKL-CERT-XXXXXXXX, derived from
 * the audit ID via keyed SHA-256. Unique per audit, stable across reprocessing
 * (therefore immutable after issuance — the same audit always resolves to the
 * same certificate number), and carries no PII.
 */
export function certificateIdForAudit(auditId: string): string {
  const h = createHash("sha256")
    .update(`rankly-cert:${auditId}`)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
  return `RKL-CERT-${h}`;
}

/** Minimum public metadata stored per qualifying audit. No PII, no tokens. */
export interface CertificationRecord {
  /** Stable certificate number: RKL-CERT-XXXXXXXX. */
  certificateId: string;
  domain: string;
  auditId: string;
  overallScore: number;
  seoScore: number;
  aeoScore: number;
  geoScore: number;
  confidencePercent: number | null;
  certifiedAt: Date;
  auditCreatedAt: Date;
  updatedAt: Date;
  status: CertificationStatus;
  /** Rubric version that scored the audit (current: "3"). */
  scoreVersion: string;
  verificationVersion: string;
}

/**
 * Canonical per-domain verified-sites index row. Safe public fields only,
 * plus denormalized retention state (visibility + audit expiry) written
 * atomically at reconcile time so the public directory can validate rows
 * without re-reading every underlying audit.
 */
export interface VerifiedSiteEntry {
  certificateId: string;
  domain: string;
  auditId: string;
  overallScore: number;
  seoScore: number;
  aeoScore: number;
  geoScore: number;
  confidencePercent: number | null;
  certifiedAt: Date;
  /** Authoritative creation time of the referenced audit — recency signal. */
  auditCreatedAt: Date;
  updatedAt: Date;
  status: "certified";
  scoreVersion: string;
  verificationVersion: string;
  /**
   * Visibility denormalized at reconcile time. Reconcile only ever processes
   * public audits, and visibility is immutable afterwards, so a row carrying
   * anything but "public" is stale by construction.
   */
  visibility: "public";
  /**
   * The referenced audit's expiresAt (ms epoch), or null when the audit
   * carries no expiry (authenticated retention). Denormalized at reconcile
   * time; refreshed whenever certification state transitions (including
   * guest-linking, which lifts guest expiry).
   */
  auditExpiresAtMs: number | null;
}

/** Public certificate view — the ONLY shape ever exposed to clients. */
export interface PublicCertificateView {
  certificateId: string;
  domain: string;
  auditId: string;
  overallScore: number;
  seoScore: number;
  aeoScore: number;
  geoScore: number;
  confidencePercent: number | null;
  certifiedAt: string;
  status: "certified";
  scoreVersion: string;
  verificationVersion: string;
}

export type ReconcileAction =
  | "certified"
  | "left-unchanged"
  | "invalidated"
  | "skipped-private"
  | "skipped-missing"
  | "skipped-no-db";

function toMs(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (v instanceof Date) return v.getTime();
  const ms = (v as { toMillis?: () => number } | null | undefined)?.toMillis?.();
  return typeof ms === "number" ? ms : null;
}

/** Deterministic verified-sites index document ID for a domain (debuggable, stable). */
export function verifiedSiteDocIdForDomain(canonicalDomain: string): string | null {
  const d = (canonicalDomain || "").trim().toLowerCase();
  if (!d || d.length > 253 || d.includes("/") || d.includes("..")) return null;
  return d;
}

interface StoredAuditBits {
  certificateId: string;
  domain: string;
  overallScore: number;
  seoScore: number;
  aeoScore: number;
  geoScore: number;
  confidencePercent: number | null;
  scoreVersion: string;
  createdAtMs: number;
  /** Denormalized retention state for the verified-sites index (no extra read). */
  visibility: "public";
  auditExpiresAtMs: number | null;
}

/**
 * Reconcile certification + verified-sites index state for one COMPLETED audit.
 * Reads the authoritative stored audit — never caller-supplied scores.
 *
 * Policy (documented, deterministic):
 *   - public + qualifies  → upsert certifications/{auditId} (status
 *     certified) and point the canonical domain row at it when it is the
 *     newest qualifying audit; older replaced entries are superseded.
 *     Retention state (visibility + audit expiry) is denormalized into the
 *     row atomically so the public directory can validate without reads.
 *   - public + fails      → if it is at least as new as the current entry,
 *     delete the domain row and supersede its certification.
 *   - private             → no touch at all (never create, never invalidate).
 *   - missing/expired     → clean up any rows still pointing at it.
 */
export async function reconcileCertificationForAudit(
  auditId: string
): Promise<{ action: ReconcileAction; domain?: string; certificateId?: string; reason?: string }> {
  const db = getAdminDb();
  if (!db) {
    console.info(`[certification:reconcile] auditId=${auditId} status=skipped-no-db reason="Database unconfigured"`);
    return { action: "skipped-no-db", reason: "Database unconfigured" };
  }
  if (typeof auditId !== "string" || !auditId) {
    console.info(`[certification:reconcile] auditId=${auditId} status=skipped-missing reason="Invalid auditId parameter"`);
    return { action: "skipped-missing", reason: "Invalid auditId parameter" };
  }

  const record = await getAuditFromFirestore(auditId).catch((err) => {
    console.error(`[certification:reconcile] auditId=${auditId} fetch error:`, err instanceof Error ? err.message : "unknown");
    return null;
  });
  if (!record) {
    await cleanupDanglingReferences(auditId).catch((err) =>
      console.error(`[certification] dangling cleanup failed for ${auditId}:`, err instanceof Error ? err.message : "unknown")
    );
    console.info(`[certification:reconcile] auditId=${auditId} status=skipped-missing reason="Audit document not found"`);
    return { action: "skipped-missing", reason: "Audit document not found" };
  }

  const domain = extractCanonicalHostname(record.report?.domain || "");
  const docId = verifiedSiteDocIdForDomain(domain);
  if (!docId) {
    console.info(`[certification:reconcile] auditId=${auditId} domain=${domain} status=skipped-missing reason="Invalid domain format"`);
    return { action: "skipped-missing", domain, reason: "Invalid domain format" };
  }

  // Private audits never participate — neither creation nor invalidation —
  // so index state can never leak private-report existence or timing.
  if (record.visibility !== "public") {
    console.info(`[certification:reconcile] auditId=${auditId} domain=${domain} status=skipped-private reason="Private audit"`);
    return { action: "skipped-private", domain, reason: "Private audit" };
  }

  const r = record.report;
  const certId = certificateIdForAudit(auditId);
  const bits: StoredAuditBits = {
    certificateId: certId,
    domain,
    overallScore: r.overallScore,
    seoScore: r.pillars?.seo?.score ?? 0,
    aeoScore: r.pillars?.aeo?.score ?? 0,
    geoScore: r.pillars?.geo?.score ?? 0,
    confidencePercent:
      typeof r.auditConfidence?.percent === "number" ? r.auditConfidence.percent : null,
    scoreVersion: typeof r.scoreVersion === "string" ? r.scoreVersion : "",
    createdAtMs: record.createdAtMs,
    visibility: "public",
    auditExpiresAtMs: record.expiresAtMs,
  };

  const gateReport = evaluateCertificationEligibility(r);
  if (!gateReport.eligible) {
    const invalidated = await invalidateIfCurrent(docId, bits.createdAtMs);
    const action: ReconcileAction = invalidated ? "invalidated" : "left-unchanged";
    console.info(
      `[certification:reconcile] auditId=${auditId} domain=${domain} status=${action} eligible=false failures=[${gateReport.failures.join("; ")}]`
    );
    return { action, domain, certificateId: certId, reason: gateReport.failures.join("; ") };
  }

  const now = new Date();
  const result = await db.runTransaction(async (tx) => {
    const lbRef = db.collection("leaderboard").doc(docId);
    const lbSnap = await tx.get(lbRef);
    const lb = (lbSnap.exists ? lbSnap.data() : null) as Partial<VerifiedSiteEntry> | null;
    const lbAuditCreatedAtMs = toMs(lb?.auditCreatedAt) ?? 0;

    const isSameAudit = lb?.auditId === auditId;
    // Newest qualifying audit wins (>= keeps same-audit reprocessing
    // converging; cooldown claims serialize same-domain audits so exact-ms
    // ties across different audits are last-writer-wins by design).
    const isNewest = bits.createdAtMs >= lbAuditCreatedAtMs;

    if (lbSnap.exists && !isSameAudit && !isNewest) {
      return "left-unchanged" as const; // older audit — never clobber current
    }

    // Ensure this audit's certification document (idempotent: deterministic
    // ID; preserve the original certifiedAt across reprocessing).
    const certRef = db.collection("certifications").doc(auditId);
    const certSnap = await tx.get(certRef);
    const prevCert = (certSnap.exists ? certSnap.data() : null) as Partial<CertificationRecord> | null;

    // Fully converged reprocessing: same audit, same values → zero writes.
    // Repeats are then value-identical, not just document-identical.
    const converged =
      isSameAudit &&
      lb?.status === "certified" &&
      lb?.verificationVersion === CERTIFICATION_VERIFICATION_VERSION &&
      lb?.certificateId === bits.certificateId &&
      Number(lb?.overallScore) === bits.overallScore &&
      Number(lb?.seoScore) === bits.seoScore &&
      Number(lb?.aeoScore) === bits.aeoScore &&
      Number(lb?.geoScore) === bits.geoScore &&
      (lb?.confidencePercent ?? null) === bits.confidencePercent &&
      lb?.visibility === "public" &&
      (toMs(lb?.auditExpiresAtMs) ?? null) === bits.auditExpiresAtMs &&
      prevCert?.status === "certified" &&
      prevCert?.verificationVersion === CERTIFICATION_VERIFICATION_VERSION &&
      prevCert?.certificateId === bits.certificateId &&
      Number(prevCert?.overallScore) === bits.overallScore;
    if (converged) return "certified" as const;

    const prevCertifiedMs = toMs(prevCert?.certifiedAt);
    tx.set(
      certRef,
      {
        certificateId: bits.certificateId,
        domain: bits.domain,
        auditId,
        overallScore: bits.overallScore,
        seoScore: bits.seoScore,
        aeoScore: bits.aeoScore,
        geoScore: bits.geoScore,
        confidencePercent: bits.confidencePercent,
        certifiedAt: prevCertifiedMs !== null ? new Date(prevCertifiedMs) : now,
        auditCreatedAt: new Date(bits.createdAtMs),
        updatedAt: now,
        status: "certified",
        scoreVersion: bits.scoreVersion,
        verificationVersion: CERTIFICATION_VERIFICATION_VERSION,
      },
      { merge: true }
    );

    // Supersede the replaced audit's certification, if any.
    if (lb?.auditId && lb.auditId !== auditId) {
      const oldRef = db.collection("certifications").doc(lb.auditId);
      const oldSnap = await tx.get(oldRef);
      if (oldSnap.exists) {
        tx.set(oldRef, { status: "superseded", updatedAt: now }, { merge: true });
      }
    }

    // Point the canonical domain row at this audit (preserve certifiedAt on
    // same-audit reprocessing so repeats are value-identical). Retention
    // state is denormalized atomically with the scores.
    const prevLbCertifiedMs = toMs(lb?.certifiedAt);
    tx.set(
      lbRef,
      {
        certificateId: bits.certificateId,
        domain: bits.domain,
        auditId,
        overallScore: bits.overallScore,
        seoScore: bits.seoScore,
        aeoScore: bits.aeoScore,
        geoScore: bits.geoScore,
        confidencePercent: bits.confidencePercent,
        certifiedAt: isSameAudit && prevLbCertifiedMs !== null ? new Date(prevLbCertifiedMs) : now,
        auditCreatedAt: new Date(bits.createdAtMs),
        updatedAt: now,
        status: "certified",
        scoreVersion: bits.scoreVersion,
        verificationVersion: CERTIFICATION_VERIFICATION_VERSION,
        visibility: "public",
        auditExpiresAtMs: bits.auditExpiresAtMs,
      },
      { merge: true }
    );
    return "certified" as const;
  });

  return { action: result, domain };
}

/** Remove a verified-sites index row (and supersede its cert) when a newer public audit fails. */
async function invalidateIfCurrent(domainDocId: string, auditCreatedAtMs: number): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  return db.runTransaction(async (tx) => {
    const lbRef = db.collection("leaderboard").doc(domainDocId);
    const lbSnap = await tx.get(lbRef);
    if (!lbSnap.exists) return false;
    const lb = lbSnap.data() as Partial<VerifiedSiteEntry>;
    if (!lb?.auditId) {
      tx.delete(lbRef);
      return true;
    }
    const lbAuditCreatedAtMs = toMs(lb.auditCreatedAt) ?? 0;
    // Only the newest audit may invalidate: an older failing re-audit must
    // never clobber a newer certification.
    if (auditCreatedAtMs < lbAuditCreatedAtMs) return false;
    tx.delete(lbRef);
    const oldRef = db.collection("certifications").doc(lb.auditId);
    const oldSnap = await tx.get(oldRef);
    if (oldSnap.exists) {
      tx.set(oldRef, { status: "superseded", updatedAt: new Date() }, { merge: true });
    }
    return true;
  });
}

/**
 * Permanently purge certification + verified-sites index state for destroyed
 * audits (account-deletion cleanup). After this, no orphaned apparently-valid
 * certification can survive: verification already fails closed on missing
 * audits, and the rows themselves are gone. Idempotent — missing rows are
 * simply skipped. Never exposes deleted-user PII (rows hold public fields
 * only, and they are deleted, not read out).
 */
export async function purgeCertificationsForAudits(auditIds: string[]): Promise<{ purged: number }> {
  const db = getAdminDb();
  if (!db) return { purged: 0 };
  const unique = [...new Set(auditIds.filter((id) => typeof id === "string" && id.length > 0))];
  let purged = 0;
  for (const auditId of unique.slice(0, 500)) {
    try {
      await db.collection("certifications").doc(auditId).delete().catch(() => {});
      const snap = await db.collection("leaderboard").where("auditId", "==", auditId).limit(10).get();
      if (!snap.empty) {
        const batch = db.batch();
        snap.forEach((d) => batch.delete(d.ref));
        await batch.commit().catch(() => {});
      }
      purged++;
    } catch (err) {
      console.error("[certification] purge failed:", err instanceof Error ? err.message : err);
    }
  }
  return { purged };
}

/** Best-effort removal of rows still pointing at a deleted/expired audit. */
async function cleanupDanglingReferences(auditId: string): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  const snap = await db.collection("leaderboard").where("auditId", "==", auditId).limit(5).get();
  if (snap.empty) return;
  const batch = db.batch();
  snap.forEach((d) => batch.delete(d.ref));
  const certRef = db.collection("certifications").doc(auditId);
  const certSnap = await certRef.get();
  if (certSnap.exists) batch.update(certRef, { status: "superseded", updatedAt: new Date() });
  await batch.commit();
}

function toPublicView(
  stored: Partial<CertificationRecord> & { auditId: string; domain: string }
): PublicCertificateView | null {
  // Fail CLOSED on versions: a stored record without the CURRENT rubric and
  // verification versions is never presentable. No legacy fallbacks are
  // manufactured here — missing or stale versions are invalid, full stop.
  if (stored.scoreVersion !== SCORE_VERSION) return null;
  if (stored.verificationVersion !== CERTIFICATION_VERIFICATION_VERSION) return null;
  const certifiedMs = toMs(stored.certifiedAt) ?? Date.now();
  return {
    certificateId: stored.certificateId ?? certificateIdForAudit(stored.auditId),
    domain: stored.domain,
    auditId: stored.auditId,
    overallScore: Number(stored.overallScore),
    seoScore: Number(stored.seoScore),
    aeoScore: Number(stored.aeoScore),
    geoScore: Number(stored.geoScore),
    confidencePercent:
      typeof stored.confidencePercent === "number" ? stored.confidencePercent : null,
    certifiedAt: new Date(certifiedMs).toISOString(),
    status: "certified",
    scoreVersion: stored.scoreVersion,
    verificationVersion: CERTIFICATION_VERIFICATION_VERSION,
  };
}

export type BadgeResolutionDiagnostic =
  | "VALID"
  | "CERTIFICATE_NOT_FOUND"
  | "CERTIFICATE_SUPERSEDED"
  | "AUDIT_MISSING"
  | "AUDIT_EXPIRED"
  | "AUDIT_PRIVATE"
  | "SCORE_MISMATCH"
  | "ELIGIBILITY_FAILED"
  | "VERSION_MISMATCH"
  | "SIGNING_SECRET_MISSING"
  | "RENDER_FAILED";

export type CertificationVerificationState =
  | { status: "valid"; view: PublicCertificateView; diagnostic: "VALID" }
  | { status: "expired"; diagnostic: "AUDIT_EXPIRED" }
  | { status: "superseded"; diagnostic: "CERTIFICATE_SUPERSEDED" }
  | { status: "unavailable"; diagnostic: BadgeResolutionDiagnostic };

/**
 * Targeted metadata probe used ONLY when the authoritative fetch already
 * returned null, to recover the expired-vs-unavailable lifecycle distinction
 * without loading the report. Preserves the historical precedence exactly:
 * missing → false, private (even if also expired) → false, otherwise true
 * only when read-time expiry has passed. Never leaks private existence —
 * private audits always resolve "unavailable", exactly as before.
 */
async function isAuditReadTimeExpired(auditId: string): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  const snap = await db.collection("audits").doc(auditId).get();
  if (!snap.exists) return false;
  const data = (snap.data?.() ?? snap.data ?? {}) as Record<string, unknown>;
  if (data.visibility === "private") return false;
  const ms = toMs(data.expiresAt);
  return ms !== null && ms <= Date.now();
}

/**
 * Resolve an audit ID (RKL-…), certificate ID (RKL-CERT-…), or domain to a
 * VERIFIED public certificate.
 * Every display revalidates against the authoritative stored audit:
 *   - certification record exists with status "certified" + current version
 *   - stored scoreVersion is exactly the current SCORE_VERSION (no fallback)
 *   - stored certificate ID equals the deterministic ID for the audit
 *   - underlying audit still exists and is unexpired (read-time expiry)
 *   - audit is public (private reports are never presentable)
 *   - stored scores still match the authoritative audit exactly
 *   - authoritative score still satisfies the canonical rule
 * Anything else → null (rendered as "not certified", never an error leak).
 */
export async function getVerifiedCertification(
  idOrDomain: string
): Promise<PublicCertificateView | null> {
  const result = await resolveCertificationState(idOrDomain);
  return result.status === "valid" ? result.view : null;
}

/**
 * Authoritatively resolve certification state for badge rendering and verification.
 * Returns the exact lifecycle status without leaking private details.
 */
export async function resolveCertificationState(
  idOrDomain: string
): Promise<CertificationVerificationState> {
  const db = getAdminDb();
  if (!db || typeof idOrDomain !== "string" || !idOrDomain.trim()) {
    return { status: "unavailable", diagnostic: "CERTIFICATE_NOT_FOUND" };
  }
  const clean = idOrDomain.trim();

  try {
    let auditId: string | null = null;
    let stored: Partial<CertificationRecord> | null = null;

    if (/^rkl-cert-[0-9a-f]{8}$/i.test(clean)) {
      const certId = clean.toUpperCase();
      const snap = await db
        .collection("certifications")
        .where("certificateId", "==", certId)
        .limit(1)
        .get();
      if (snap.empty) return { status: "unavailable", diagnostic: "CERTIFICATE_NOT_FOUND" };
      const doc = snap.docs[0];
      stored = doc.data() as Partial<CertificationRecord>;
      auditId = doc.id;
    } else if (/^rkl-[0-9a-f]{12}$/i.test(clean)) {
      auditId = clean.toUpperCase();
      const snap = await db.collection("certifications").doc(auditId).get();
      if (!snap.exists) return { status: "unavailable", diagnostic: "CERTIFICATE_NOT_FOUND" };
      stored = snap.data() as Partial<CertificationRecord>;
    } else {
      const domain = extractCanonicalHostname(clean);
      const docId = verifiedSiteDocIdForDomain(domain);
      if (!docId || !domain.includes(".")) return { status: "unavailable", diagnostic: "CERTIFICATE_NOT_FOUND" };
      const lbSnap = await db.collection("leaderboard").doc(docId).get();
      if (!lbSnap.exists) return { status: "unavailable", diagnostic: "CERTIFICATE_NOT_FOUND" };
      const lb = lbSnap.data() as Partial<VerifiedSiteEntry>;
      if (lb?.status !== "certified" || !lb?.auditId) return { status: "unavailable", diagnostic: "CERTIFICATE_NOT_FOUND" };
      if (lb.verificationVersion !== CERTIFICATION_VERIFICATION_VERSION) {
        return { status: "unavailable", diagnostic: "VERSION_MISMATCH" };
      }
      auditId = lb.auditId;
      const certSnap = await db.collection("certifications").doc(auditId).get();
      if (!certSnap.exists) return { status: "unavailable", diagnostic: "CERTIFICATE_NOT_FOUND" };
      stored = certSnap.data() as Partial<CertificationRecord>;
    }

    if (!stored || !auditId) return { status: "unavailable", diagnostic: "CERTIFICATE_NOT_FOUND" };
    if (stored.status === "superseded") return { status: "superseded", diagnostic: "CERTIFICATE_SUPERSEDED" };
    if (stored.status !== "certified") return { status: "unavailable", diagnostic: "CERTIFICATE_NOT_FOUND" };
    if (stored.verificationVersion !== CERTIFICATION_VERIFICATION_VERSION) {
      return { status: "unavailable", diagnostic: "VERSION_MISMATCH" };
    }
    // Fail closed on rubric generation: only the CURRENT scoreVersion verifies.
    if (stored.scoreVersion !== SCORE_VERSION) {
      return { status: "unavailable", diagnostic: "VERSION_MISMATCH" };
    }
    // The certificate ID must be the deterministic ID for this audit — a
    // record carrying a foreign/forged ID can never verify.
    if (stored.certificateId !== certificateIdForAudit(auditId)) {
      return { status: "unavailable", diagnostic: "SCORE_MISMATCH" };
    }

    // Authoritative revalidation — the stored audit is the source of truth.
    const record = await getAuditFromFirestore(auditId).catch(() => null);
    if (!record) {
      const expired = await isAuditReadTimeExpired(auditId).catch(() => false);
      return expired
        ? { status: "expired", diagnostic: "AUDIT_EXPIRED" }
        : { status: "unavailable", diagnostic: "AUDIT_MISSING" };
    }
    if (record.visibility !== "public") return { status: "unavailable", diagnostic: "AUDIT_PRIVATE" };

    const r = record.report;
    if (!r || !isRanklyCertified(r)) {
      return { status: "unavailable", diagnostic: "ELIGIBILITY_FAILED" };
    }

    const match =
      Number(stored.overallScore) === r.overallScore &&
      Number(stored.seoScore) === (r.pillars?.seo?.score ?? 0) &&
      Number(stored.aeoScore) === (r.pillars?.aeo?.score ?? 0) &&
      Number(stored.geoScore) === (r.pillars?.geo?.score ?? 0) &&
      (stored.confidencePercent ?? null) ===
        (typeof r.auditConfidence?.percent === "number" ? r.auditConfidence.percent : null) &&
      extractCanonicalHostname(r.domain || "") === stored.domain;
    if (!match) return { status: "unavailable", diagnostic: "SCORE_MISMATCH" };

    const view = toPublicView({ ...stored, auditId, domain: stored.domain as string });
    if (!view) return { status: "unavailable", diagnostic: "ELIGIBILITY_FAILED" };
    return { status: "valid", view, diagnostic: "VALID" };
  } catch (err) {
    console.error("[certification] verification failed:", err instanceof Error ? err.message : err);
    return { status: "unavailable", diagnostic: "RENDER_FAILED" };
  }
}

/**
 * Validate one verified-sites index row WITHOUT reading the underlying
 * audit (zero N+1 reads). Safe because every field it depends on is either
 * immutable (scores, domain, visibility — audits are write-once and
 * visibility is set at creation) or maintained synchronously on every
 * certification transition (status, versions, expiry via reconcile,
 * link-guest refresh, deletion purge), with wall-clock expiry evaluated
 * live on every call.
 *
 * Fail-closed on every requirement: valid status, current versions,
 * public visibility, unexpired retention, deterministic certificate ID,
 * canonical domain agreement, and finite scores. Returns the public view —
 * safe fields only — or null. The index is an optimization, never a source
 * of trust: certificate verification itself always revalidates the audit.
 */
export function validateDirectoryRow(
  row: Omit<
    Partial<VerifiedSiteEntry>,
    "auditId" | "domain" | "certifiedAt" | "auditCreatedAt" | "updatedAt" | "auditExpiresAtMs"
  > & {
    auditId?: unknown;
    domain?: unknown;
    certifiedAt?: unknown;
    auditCreatedAt?: unknown;
    updatedAt?: unknown;
    auditExpiresAtMs?: unknown;
  }
): PublicCertificateView | null {
  const auditId = typeof row.auditId === "string" ? row.auditId : "";
  const domain = typeof row.domain === "string" ? row.domain : "";
  if (!auditId || !domain) return null;
  if (row.status !== "certified") return null;
  if (row.verificationVersion !== CERTIFICATION_VERIFICATION_VERSION) return null;
  if (row.scoreVersion !== SCORE_VERSION) return null;
  // Retention state denormalized at reconcile time. Rows predating it are
  // legacy — never validatable here (callers backfill them via reconcile).
  if (!("visibility" in row) || !("auditExpiresAtMs" in row)) return null;
  if (row.visibility !== "public") return null;
  // Authenticated-retention audits carry null expiry (never expire); guest
  // audits carry their exact expiresAt, evaluated against wall-clock now.
  const expiresMs = toMs(row.auditExpiresAtMs);
  if (row.auditExpiresAtMs !== null && (expiresMs === null || expiresMs <= Date.now())) {
    return null;
  }
  if (row.certificateId !== certificateIdForAudit(auditId)) return null;
  if (!domain.includes(".") || extractCanonicalHostname(domain) !== domain) return null;
  for (const s of [row.overallScore, row.seoScore, row.aeoScore, row.geoScore]) {
    if (typeof s !== "number" || !Number.isFinite(s)) return null;
  }
  // certifiedAt must be a real timestamp (Date, Timestamp-like, or ISO string).
  const certifiedMs = toMs(row.certifiedAt) ?? Date.parse(String(row.certifiedAt ?? ""));
  if (!Number.isFinite(certifiedMs)) return null;
  return toPublicView({ ...(row as Partial<CertificationRecord>), auditId, domain });
}

/** Whether an index row predates denormalized retention state (needs backfill). */
function isLegacyDirectoryRow(row: Partial<VerifiedSiteEntry>): boolean {
  return !("visibility" in row) || !("auditExpiresAtMs" in row);
}

/**
 * Verified Sites directory data: currently-valid certifications only.
 *
 * This is NOT a ranking — ordering is newest certification first with a
 * deterministic domain tie-break, and no rank numbers are derived from it.
 *
 * READ EFFICIENCY (no N+1): modern rows validate purely from indexed fields
 * (zero per-row reads). Legacy rows (predating denormalized retention) take
 * a bounded one-time backfill through reconcile — which modernizes or
 * invalidates them — so steady-state directory loads perform exactly one
 * paginated index query. Starvation safety is preserved: fetching continues
 * until the requested number of VALID entries is collected or the collection
 * is exhausted. Only safe public fields are returned — never UIDs, emails,
 * findings, or report contents.
 */
export async function listVerifiedSites(limit = 50): Promise<PublicCertificateView[]> {
  const db = getAdminDb();
  if (!db) return [];
  const n = Math.max(1, Math.min(50, Math.floor(limit) || 50));
  const PAGE_SIZE = 50;
  // Hard iteration cap: bounds serverless work even against a pathological
  // collection (40 pages x 50 = 2000 candidates inspected max).
  const MAX_PAGES = 40;
  try {
    const out: PublicCertificateView[] = [];
    const staleRefs: Array<{ delete: () => Promise<unknown> }> = [];
    const seen = new Set<string>();
    let cursor: unknown = null;
    for (let page = 0; page < MAX_PAGES && out.length < n; page++) {
      const ordered = db.collection("leaderboard").orderBy("certifiedAt", "desc");
      // Cursor pagination keeps page N+1 disjoint from earlier pages on both
      // real Firestore (startAfter snapshot) and the unit-test double.
      const paged =
        cursor === null
          ? ordered.limit(PAGE_SIZE)
          : ordered.startAfter(cursor as never).limit(PAGE_SIZE);
      const snap = await paged.get();
      if (snap.empty) break;
      let fetched = 0;
      for (const d of snap.docs) {
        fetched++;
        cursor = d;
        const key = `${d.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        let lb = d.data() as Partial<VerifiedSiteEntry>;
        if (!lb?.auditId || lb.status !== "certified") {
          staleRefs.push(d.ref);
          continue;
        }
        if (isLegacyDirectoryRow(lb)) {
          // One-time bounded backfill: re-reconcile modernizes the row (or
          // invalidates it) so all later directory loads stay read-free.
          // Fail-open — a reconcile failure drops to the slow verification.
          await reconcileCertificationForAudit(lb.auditId).catch(() => null);
          const fresh = await db.collection("leaderboard").doc(key).get().catch(() => null);
          if (!fresh || !fresh.exists) continue; // invalidated during backfill
          lb = fresh.data() as Partial<VerifiedSiteEntry>;
          if (isLegacyDirectoryRow(lb)) {
            staleRefs.push(d.ref);
            continue;
          }
        }
        const view = validateDirectoryRow(lb);
        if (view) {
          out.push(view);
          if (out.length >= n) break;
        } else {
          staleRefs.push(d.ref);
        }
      }
      if (fetched < PAGE_SIZE) break; // last page — collection exhausted
    }
    // Best-effort hygiene: drop rows that no longer verify. Never fails the list.
    for (const ref of staleRefs) {
      try {
        await ref.delete();
      } catch (err) {
        console.error("[certification] stale verified-sites cleanup failed:", err instanceof Error ? err.message : err);
      }
    }
    // Non-competitive deterministic order: newest certification first,
    // domain ascending as the final tie-break.
    out.sort(
      (a, b) =>
        (Date.parse(b.certifiedAt) || 0) - (Date.parse(a.certifiedAt) || 0) ||
        (a.domain < b.domain ? -1 : a.domain > b.domain ? 1 : 0)
    );
    return out.slice(0, n);
  } catch (err) {
    console.error("[certification] verified-sites list failed:", err instanceof Error ? err.message : err);
    throw err;
  }
}
