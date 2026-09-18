import "server-only";

import { createHash, randomUUID } from "crypto";
import { getAdminDb, FirebaseAdminUnavailableError } from "@/lib/firebase/admin";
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
 * Deterministic certificate ID for an audit: RKL-CERT-XXXXXXXXXXXXXXXX, derived
 * from the audit ID using SHA-256 with a fixed domain-separation prefix. This
 * is a hash, not a keyed MAC. 64 bits of digest output makes accidental
 * collisions impractical while remaining stable across reprocessing.
 * (therefore immutable after issuance — the same audit always resolves to the
 * same certificate number), and carries no PII.
 */
export function certificateIdForAudit(auditId: string): string {
  const h = createHash("sha256")
    .update(`rankly-cert:${auditId}`)
    .digest("hex")
    .slice(0, 16)
    .toUpperCase();
  return `RKL-CERT-${h}`;
}

/** Historical 32-bit certificate number used before the strengthened format. */
export function legacyCertificateIdForAudit(auditId: string): string {
  const h = createHash("sha256").update(`rankly-cert:${auditId}`).digest("hex").slice(0, 8).toUpperCase();
  return `RKL-CERT-${h}`;
}

export function isCertificateIdForAudit(certificateId: unknown, auditId: string): boolean {
  return certificateId === certificateIdForAudit(auditId) || certificateId === legacyCertificateIdForAudit(auditId);
}

/** Public audit identifiers issued by Rankly.  Twelve hex characters remain
 * supported for historical reports; new reports use the stronger 24-hex form. */
function isCanonicalAuditId(value: unknown): value is string {
  return typeof value === "string" && /^RKL-(?:[0-9A-F]{12}|[0-9A-F]{24})$/i.test(value);
}

/** Minimum public metadata stored per qualifying audit. No PII, no tokens. */
export interface CertificationRecord {
  /** Stable certificate number: RKL-CERT-XXXXXXXXXXXXXXXX (or issued legacy 8-hex ID). */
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

const CERTIFICATION_RETRY_COLLECTION = "certificationReconciliationQueue";
const MAX_CERTIFICATION_RETRY_ATTEMPTS = 5;
const CERTIFICATION_RETRY_LEASE_MS = 5 * 60_000;
type CertificationRetryClaim = { auditId: string; attempts: number } | "invalid" | null;

/** Persist a deterministic, idempotent retry marker when audit completion's
 * fail-open reconciliation cannot reach Firestore. */
export async function enqueueCertificationReconciliationRetry(auditId: string): Promise<void> {
  const db = getAdminDb();
  if (!db || typeof auditId !== "string" || !/^RKL-(?:[0-9A-F]{12}|[0-9A-F]{24})$/i.test(auditId)) return;
  const ref = db.collection(CERTIFICATION_RETRY_COLLECTION).doc(auditId.toUpperCase());
  const now = new Date();
  await db.runTransaction(async (tx) => {
    const existing = await tx.get(ref);
    const data = existing.exists ? existing.data() : undefined;
    const status = data?.status;
    // A terminal task needs explicit operator intervention.  Silently
    // resurrecting it here would turn a bounded retry queue into an
    // unbounded one.  A currently leased task remains leased: the worker
    // either completes it or returns it to pending after its attempt.
    if (status === "failed") return;
    tx.set(
      ref,
      {
        auditId: auditId.toUpperCase(),
        attempts:
          typeof data?.attempts === "number" && Number.isFinite(data.attempts)
            ? data.attempts
            : 0,
        ...(status === "processing" ? { requeuedAt: now } : { status: "pending" }),
        updatedAt: now,
        createdAt: data?.createdAt ?? now,
      },
      { merge: true }
    );
  });
}

/** Bounded scheduled reconciliation drain. Completed tasks are deleted; failed
 * work stays durable but stops retrying after a small, inspectable bound. */
export async function processCertificationReconciliationRetries(limit = 20): Promise<{ processed: number; completed: number; failed: number }> {
  const db = getAdminDb();
  if (!db) throw new Error("CERTIFICATION_RETRY_STORAGE_UNAVAILABLE");
  const n = Math.max(1, Math.min(50, Math.floor(limit) || 20));
  const queue = db.collection(CERTIFICATION_RETRY_COLLECTION);
  const pending = await queue.where("status", "==", "pending").limit(n).get();
  // A worker can terminate after it has claimed a task.  Include only expired
  // leases so that recovery is automatic without allowing concurrent crons
  // to execute the same reconciliation.
  const remaining = Math.max(0, n - pending.docs.length);
  const expiredLeases =
    remaining > 0
      ? await queue.where("status", "==", "processing").limit(remaining).get()
      : null;
  const tasks = [...pending.docs, ...(expiredLeases?.docs ?? [])];
  let processed = 0, completed = 0, failed = 0;
  for (const task of tasks) {
    const leaseId = randomUUID();
    const now = new Date();
    const claim = await db.runTransaction(async (tx): Promise<CertificationRetryClaim> => {
      const current = await tx.get(task.ref);
      if (!current.exists) return null;
      const data = current.data() as {
        auditId?: unknown;
        attempts?: unknown;
        status?: unknown;
        leaseExpiresAt?: unknown;
      };
      const attempts =
        typeof data.attempts === "number" && Number.isFinite(data.attempts)
          ? data.attempts
          : 0;
      const leaseExpiresAtMs = toMs(data.leaseExpiresAt);
      const canClaim =
        data.status === "pending" ||
        (data.status === "processing" && leaseExpiresAtMs !== null && leaseExpiresAtMs <= now.getTime());
      if (!canClaim) return null;
      if (typeof data.auditId !== "string" || !/^RKL-(?:[0-9A-F]{12}|[0-9A-F]{24})$/i.test(data.auditId) || attempts >= MAX_CERTIFICATION_RETRY_ATTEMPTS) {
        tx.set(task.ref, { status: "failed", updatedAt: now, leaseId: null, leaseExpiresAt: null }, { merge: true });
        return "invalid";
      }
      tx.set(
        task.ref,
        {
          status: "processing",
          leaseId,
          leaseExpiresAt: new Date(now.getTime() + CERTIFICATION_RETRY_LEASE_MS),
          updatedAt: now,
        },
        { merge: true }
      );
      return { auditId: data.auditId.toUpperCase(), attempts };
    });
    if (claim === "invalid") {
      failed++;
      continue;
    }
    if (!claim) continue;
    processed++;
    try {
      await reconcileCertificationForAudit(claim.auditId);
      let finalized = false;
      await db.runTransaction(async (tx) => {
        const current = await tx.get(task.ref);
        if (current.exists && current.data()?.leaseId === leaseId) {
          tx.delete(task.ref);
          finalized = true;
        }
      });
      if (finalized) completed++;
    } catch {
      let finalized = false;
      await db.runTransaction(async (tx) => {
        const current = await tx.get(task.ref);
        if (!current.exists || current.data()?.leaseId !== leaseId) return;
        const next = claim.attempts + 1;
        tx.set(
          task.ref,
          {
            attempts: next,
            status: next >= MAX_CERTIFICATION_RETRY_ATTEMPTS ? "failed" : "pending",
            leaseId: null,
            leaseExpiresAt: null,
            updatedAt: new Date(),
          },
          { merge: true }
        );
        finalized = true;
      });
      if (finalized) failed++;
    }
  }
  return { processed, completed, failed };
}

function toMs(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (v instanceof Date && Number.isFinite(v.getTime())) return v.getTime();
  const ms = (v as { toMillis?: () => number } | null | undefined)?.toMillis?.();
  return typeof ms === "number" && Number.isFinite(ms) ? ms : null;
}

function toValidTimestampMs(v: unknown): number | null {
  const timestampMs = toMs(v);
  if (timestampMs !== null) return timestampMs;
  if (typeof v !== "string") return null;
  const parsed = Date.parse(v);
  return Number.isFinite(parsed) ? parsed : null;
}

function isValidCertificationNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
}

/** Certification's retention invariant. This is deliberately stricter than
 * display access: malformed records cannot acquire or retain certification.
 * Enforces: authenticated user + public visibility + non-expiring retention.
 * Temporary guest audits with TTL cannot acquire or retain permanent certification. */
export function hasValidCertificationRetention(record: {
  userId: string | null;
  visibility: "public" | "private";
  expiresAtMs: number | null;
}): boolean {
  return (
    typeof record.userId === "string" &&
    record.userId.length > 0 &&
    record.visibility === "public" &&
    record.expiresAtMs === null
  );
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

  // Do not convert a storage outage into a missing audit.  Callers deliberately
  // keep reconciliation fail-open, and can persist a retry task from the error.
  const record = await getAuditFromFirestore(auditId);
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

  const certId = certificateIdForAudit(auditId);


  // domains/{domain}.latestAuditId is written with the authoritative audit.
  // A later *public* audit is terminal for an earlier one, even if the later
  // audit fails certification. This prevents an older certificate resurrecting.
  const latestDomain = await db.collection("domains").doc(docId).get();
  const latestAuditId = latestDomain.exists ? latestDomain.data()?.latestAuditId : null;
  if (typeof latestAuditId === "string" && latestAuditId && latestAuditId !== auditId) {
    const latestAudit = await getAuditFromFirestore(latestAuditId);
    if (latestAudit?.visibility === "public") {
      return { action: "left-unchanged", domain, certificateId: certId, reason: "Newer public audit is authoritative" };
    }
  }

  const r = record.report;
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

  const gateReport = evaluateCertificationEligibility(r, {
    userId: record.userId,
    visibility: record.visibility,
    expiresAtMs: record.expiresAtMs,
  });
  if (!hasValidCertificationRetention(record) || !gateReport.eligible) {
    const invalidated = await invalidateIfCurrent(docId, bits.createdAtMs);
    const action: ReconcileAction = invalidated ? "invalidated" : "left-unchanged";
    const reason = !hasValidCertificationRetention(record)
      ? "Invalid retention state (must be authenticated, public, and non-expiring)"
      : gateReport.failures.join("; ");
    console.info(
      `[certification:reconcile] auditId=${auditId} domain=${domain} status=${action} eligible=false failures=[${reason}]`
    );
    return { action, domain, certificateId: certId, reason };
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
    const persistedCertificateId = isCertificateIdForAudit(prevCert?.certificateId, auditId)
      ? prevCert!.certificateId!
      : bits.certificateId;
    tx.set(
      certRef,
      {
        // Keep a legacy issued ID intact; otherwise a reprocess would silently
        // invalidate certificates that have already been printed or embedded.
        certificateId: persistedCertificateId,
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
        certificateId: isSameAudit && isCertificateIdForAudit(lb?.certificateId, auditId)
          ? lb!.certificateId!
          : persistedCertificateId,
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
  const certifiedMs = toValidTimestampMs(stored.certifiedAt);
  if (certifiedMs === null) return null;
  if (!isCertificateIdForAudit(stored.certificateId, stored.auditId)) return null;
  if (!isValidCertificationNumber(stored.overallScore) ||
      !isValidCertificationNumber(stored.seoScore) ||
      !isValidCertificationNumber(stored.aeoScore) ||
      !isValidCertificationNumber(stored.geoScore) ||
      (stored.confidencePercent !== null && !isValidCertificationNumber(stored.confidencePercent))) return null;
  return {
    certificateId: stored.certificateId!,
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
  | "CERTIFICATE_RECORD_MISSING"
  | "CERTIFICATE_SUPERSEDED"
  | "CERTIFICATION_SUPERSEDED"
  | "AUDIT_MISSING"
  | "AUDIT_NOT_FOUND"
  | "AUDIT_EXPIRED"
  | "AUDIT_PRIVATE"
  | "SCORE_MISMATCH"
  | "ELIGIBILITY_FAILED"
  | "SCORE_VERSION_MISMATCH"
  | "VERIFICATION_VERSION_MISMATCH"
  | "VERSION_MISMATCH"
  | "SERVICE_UNAVAILABLE"
  | "DATA_INTEGRITY_FAILURE"
  | "SIGNING_SECRET_MISSING"
  | "BADGE_RENDER_FAILED"
  | "RENDER_FAILED";

/** Canonical certificate diagnostic — the typed invalid vocabulary. */
export type CertificateDiagnostic = BadgeResolutionDiagnostic;

export type CertificationVerificationState =
  | { status: "valid"; view: PublicCertificateView; diagnostic: "VALID" }
  | { status: "expired"; diagnostic: "AUDIT_EXPIRED" }
  | { status: "superseded"; diagnostic: "CERTIFICATE_SUPERSEDED" }
  | { status: "unavailable"; diagnostic: BadgeResolutionDiagnostic };

/* ====================================================================
 * CANONICAL CERTIFICATE RESOLVER — the single authoritative entry point.
 *
 *   resolveVerifiedCertificate(identifier)
 *
 * Accepts a certificate ID (legacy 8 or current 16 uppercase hex digits), an audit ID
 * (RKL-XXXXXXXXXXXX or RKL-XXXXXXXXXXXXXXXXXXXXXXXX), or a canonical domain (example.com) and runs every
 * identifier through the SAME lookup → validate → eligibility pipeline.
 *
 * Lookup strategy (bounded, no collection scans):
 *   - certificate ID → indexed equality query on
 *     certifications.certificateId (==, limit 1) to obtain the auditId,
 *     then a direct O(1) read of certifications/{auditId}.
 *     Requires the single-field index declared in firestore.indexes.json.
 *   - audit ID       → direct O(1) read of certifications/{auditId}, with
 *     the expected certificate ID derived via certificateIdForAudit().
 *   - domain         → canonical hostname normalization
 *     (extractCanonicalHostname: lowercase, strip protocol/path/query,
 *     strip www.) → O(1) read of leaderboard/{domain} → O(1) read of
 *     certifications/{auditId}.
 * Total: ≤ 3 bounded reads per resolution, never O(N).
 *
 * Returns { status: "valid", view } or
 *         { status: "invalid", diagnostic, httpStatus, badgeState }.
 * NEVER exposes private data. No client-supplied score/state influences
 * the result — every gate re-reads the authoritative stored audit.
 * ==================================================================== */

export type NormalizedIdentifier =
  | { kind: "certificate"; value: string }
  | { kind: "audit"; value: string }
  | { kind: "domain"; value: string }
  | { kind: "invalid"; value: string };

/**
 * Deterministic identifier normalization shared by the certificate page,
 * the badge endpoint, and the print document. Strips an optional .svg
 * suffix, trims, safe-decodes, and classifies into certificate / audit /
 * domain. Domain values are canonicalized with extractCanonicalHostname so
 * Example.com, example.com/, and EXAMPLE.COM resolve identically.
 */
export function normalizeCertificateIdentifier(raw: unknown): NormalizedIdentifier {
  if (typeof raw !== "string") return { kind: "invalid", value: "" };
  let s = raw.trim();
  if (!s) return { kind: "invalid", value: "" };
  try {
    s = decodeURIComponent(s).trim();
  } catch {
    return { kind: "invalid", value: "" };
  }
  if (s.length > 253) return { kind: "invalid", value: s.slice(0, 64) };
  if (s.toLowerCase().endsWith(".svg")) s = s.slice(0, -4).trim();
  if (!s || s.includes("\\") || s.includes("..")) return { kind: "invalid", value: s.slice(0, 64) };
  if (/^rkl-cert-[0-9a-f]{8}(?:[0-9a-f]{8})?$/i.test(s)) return { kind: "certificate", value: s.toUpperCase() };
  if (/^rkl-(?:[0-9a-f]{12}|[0-9a-f]{24})$/i.test(s)) {
    return { kind: "audit", value: s.toUpperCase() };
  }
  if (/^[0-9a-f]{6}$/i.test(s)) return { kind: "audit", value: `RKL-${s.toUpperCase()}` };
  // Domain path: reject anything with slashes that is not a parseable URL,
  // otherwise canonicalize (lowercase, strip www/protocol/path/query).
  const canonical = extractCanonicalHostname(s);
  if (canonical && canonical.includes(".") && !canonical.includes(" ") && canonical.length <= 253) {
    const docId = verifiedSiteDocIdForDomain(canonical);
    if (docId) return { kind: "domain", value: canonical };
  }
  return { kind: "invalid", value: s.slice(0, 64) };
}

export type CanonicalCertificateResult =
  | { status: "valid"; view: PublicCertificateView; diagnostic: "VALID" }
  | {
      status: "invalid";
      diagnostic: CertificateDiagnostic;
      /** Explicit HTTP status for the badge endpoint state machine. */
      httpStatus: 404 | 409 | 410 | 503 | 500;
      /** Which inactive SVG variant to render (visual fallback only). */
      badgeState: "expired" | "superseded" | "unavailable";
    };

/** Map a canonical diagnostic to its explicit HTTP status + fallback SVG state. */
export function diagnosticHttpStatus(d: CertificateDiagnostic): {
  httpStatus: 200 | 404 | 409 | 410 | 503 | 500;
  badgeState: "expired" | "superseded" | "unavailable";
} {
  switch (d) {
    case "VALID":
      return { httpStatus: 200, badgeState: "unavailable" };
    case "AUDIT_EXPIRED":
      return { httpStatus: 410, badgeState: "expired" };
    case "CERTIFICATE_SUPERSEDED":
    case "CERTIFICATION_SUPERSEDED":
      return { httpStatus: 409, badgeState: "superseded" };
    case "SIGNING_SECRET_MISSING":
    case "SERVICE_UNAVAILABLE":
    case "DATA_INTEGRITY_FAILURE":
      return { httpStatus: 503, badgeState: "unavailable" };
    case "BADGE_RENDER_FAILED":
    case "RENDER_FAILED":
      return { httpStatus: 500, badgeState: "unavailable" };
    default:
      return { httpStatus: 404, badgeState: "unavailable" };
  }
}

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
 * THE canonical certificate resolver. Every surface (certificate page,
 * print document, badge endpoint, verified-sites links) MUST resolve
 * through this function — never a private lookup.
 *
 * Validation gates (all authoritative, fail-closed):
 *  1. certification record exists
 *  2. certification status === "certified"
 *  3. certificateId is the current ID or an already-issued legacy ID for auditId
 *  4. authoritative audit exists
 *  5. audit visibility === public
 *  6. audit is not expired (read-time expiry authoritative)
 *  7. stored scores match authoritative audit exactly
 *  8. scoreVersion === current SCORE_VERSION
 *  9. verificationVersion === current CERTIFICATION_VERIFICATION_VERSION
 *  10. evaluateCertificationEligibility(authoritative audit).eligible === true
 */
export async function resolveVerifiedCertificate(
  identifier: string
): Promise<CanonicalCertificateResult> {
  const db = getAdminDb();
  if (!db) {
    return { status: "invalid", diagnostic: "SERVICE_UNAVAILABLE", httpStatus: 503, badgeState: "unavailable" };
  }
  const normalized = normalizeCertificateIdentifier(identifier);
  if (normalized.kind === "invalid") {
    return { status: "invalid", diagnostic: "CERTIFICATE_NOT_FOUND", httpStatus: 404, badgeState: "unavailable" };
  }

  const invalid = (
    diagnostic: CertificateDiagnostic
  ): CanonicalCertificateResult => {
    const { httpStatus, badgeState } = diagnosticHttpStatus(diagnostic);
    return {
      status: "invalid",
      diagnostic,
      httpStatus: httpStatus === 200 ? 404 : (httpStatus as 404 | 409 | 410 | 503 | 500),
      badgeState,
    };
  };

  try {
    let auditId: string | null = null;
    let stored: Partial<CertificationRecord> | null = null;

    if (normalized.kind === "certificate") {
       // Bounded duplicate detection. Certificate IDs must be globally unique;
       // choosing an arbitrary matching document would be unsafe.
      const snap = await db
        .collection("certifications")
        .where("certificateId", "==", normalized.value)
        .limit(2)
        .get();
      if (snap.empty) return invalid("CERTIFICATE_NOT_FOUND");
      if (snap.docs.length > 1) return invalid("DATA_INTEGRITY_FAILURE");
      const doc = snap.docs[0];
      stored = doc.data() as Partial<CertificationRecord>;
      auditId = doc.id;
    } else if (normalized.kind === "audit") {
      auditId = normalized.value;
      const snap = await db.collection("certifications").doc(auditId).get();
      if (!snap.exists) return invalid("CERTIFICATE_RECORD_MISSING");
      stored = snap.data() as Partial<CertificationRecord>;
    } else {
      const docId = verifiedSiteDocIdForDomain(normalized.value);
      if (!docId) return invalid("CERTIFICATE_NOT_FOUND");
      const lbSnap = await db.collection("leaderboard").doc(docId).get();
      if (!lbSnap.exists) return invalid("CERTIFICATE_NOT_FOUND");
      const lb = lbSnap.data() as Partial<VerifiedSiteEntry>;
      if (lb?.status !== "certified" || !lb?.auditId) return invalid("CERTIFICATE_NOT_FOUND");
      if (lb.verificationVersion !== CERTIFICATION_VERIFICATION_VERSION) {
        return invalid("VERIFICATION_VERSION_MISMATCH");
      }
      if (lb.scoreVersion !== SCORE_VERSION) {
        return invalid("SCORE_VERSION_MISMATCH");
      }
      auditId = lb.auditId;
      const certSnap = await db.collection("certifications").doc(auditId).get();
      if (!certSnap.exists) return invalid("CERTIFICATE_RECORD_MISSING");
      stored = certSnap.data() as Partial<CertificationRecord>;
    }

    if (!stored || !auditId) return invalid("CERTIFICATE_NOT_FOUND");
    if (stored.status === "superseded") return invalid("CERTIFICATION_SUPERSEDED");
    if (stored.status !== "certified") return invalid("CERTIFICATE_NOT_FOUND");
    if (stored.verificationVersion !== CERTIFICATION_VERIFICATION_VERSION) {
      return invalid("VERIFICATION_VERSION_MISMATCH");
    }
    if (stored.scoreVersion !== SCORE_VERSION) {
      return invalid("SCORE_VERSION_MISMATCH");
    }
    if (!isCertificateIdForAudit(stored.certificateId, auditId)) {
      return invalid("SCORE_MISMATCH");
    }

    const record = await getAuditFromFirestore(auditId);
    if (!record) {
      const expired = await isAuditReadTimeExpired(auditId);
      return invalid(expired ? "AUDIT_EXPIRED" : "AUDIT_NOT_FOUND");
    }
    if (record.visibility !== "public") return invalid("AUDIT_PRIVATE");
    if (!hasValidCertificationRetention(record)) return invalid("ELIGIBILITY_FAILED");

    const r = record.report;
    if (!r || !isRanklyCertified(r)) {
      return invalid("ELIGIBILITY_FAILED");
    }
    // Canonical eligibility is the ONLY policy — no badge/page/document
    if (
      !evaluateCertificationEligibility(r, {
        userId: record.userId,
        visibility: record.visibility,
        expiresAtMs: record.expiresAtMs,
      }).eligible
    ) {
      return invalid("ELIGIBILITY_FAILED");
    }

    const match =
      stored.overallScore === r.overallScore &&
      stored.seoScore === (r.pillars?.seo?.score ?? 0) &&
      stored.aeoScore === (r.pillars?.aeo?.score ?? 0) &&
      stored.geoScore === (r.pillars?.geo?.score ?? 0) &&
      (stored.confidencePercent ?? null) ===
        (typeof r.auditConfidence?.percent === "number" ? r.auditConfidence.percent : null) &&
      extractCanonicalHostname(r.domain || "") === stored.domain;
    if (!match) return invalid("SCORE_MISMATCH");

    const view = toPublicView({ ...stored, auditId, domain: stored.domain as string });
    if (!view) return invalid("ELIGIBILITY_FAILED");
    return { status: "valid", view, diagnostic: "VALID" };
  } catch (err) {
    console.error("[certification] verification failed:", err instanceof Error ? err.message : err);
    return invalid("SERVICE_UNAVAILABLE");
  }
}

/**
 * Operator-only diagnostic: walks the canonical pipeline stage by stage and
 * reports the FIRST failing stage. Never exposes certificate internals —
 * returns stage names + pass/fail only. For admin/health-check use.
 */
export async function diagnoseCertificateBadge(identifier: string): Promise<{
  ok: boolean;
  identifierKind: NormalizedIdentifier["kind"];
  stages: Array<{ stage: string; ok: boolean; detail?: string }>;
  firstFailure: string | null;
  diagnostic: CertificateDiagnostic | "VALID";
}> {
  const stages: Array<{ stage: string; ok: boolean; detail?: string }> = [];
  const push = (stage: string, ok: boolean, detail?: string) => {
    stages.push({ stage, ok, detail });
    return ok;
  };

  const normalized = normalizeCertificateIdentifier(identifier);
  if (!push("normalize_identifier", normalized.kind !== "invalid", normalized.kind)) {
    return { ok: false, identifierKind: normalized.kind, stages, firstFailure: "normalize_identifier", diagnostic: "CERTIFICATE_NOT_FOUND" };
  }
  const db = getAdminDb();
  if (!push("firebase_admin_available", !!db)) {
    return { ok: false, identifierKind: normalized.kind, stages, firstFailure: "firebase_admin_available", diagnostic: "CERTIFICATE_NOT_FOUND" };
  }
  const resolved = await resolveVerifiedCertificate(identifier);
  push("certificate_lookup", resolved.status === "valid" || resolved.diagnostic !== "CERTIFICATE_NOT_FOUND", resolved.status === "valid" ? "found" : resolved.diagnostic);
  push("authoritative_audit_lookup", resolved.status === "valid" || !["AUDIT_NOT_FOUND", "AUDIT_MISSING"].includes(resolved.diagnostic), resolved.diagnostic);
  push("eligibility", resolved.status === "valid" || resolved.diagnostic !== "ELIGIBILITY_FAILED", resolved.diagnostic);
  const { checkBadgeSigningDiagnostics } = await import("@/lib/certification/badge-signature");
  const signing = checkBadgeSigningDiagnostics();
  push("signing_secret_configured", signing.status === "configured" || signing.status === "test_fallback", signing.status);
  const { renderCertifiedBadgeSvg } = await import("@/lib/certification/badge-svg");
  try {
    if (resolved.status === "valid") {
      renderCertifiedBadgeSvg({ cert: resolved.view, signature: "healthcheck", variant: "standard" });
      push("svg_renderer", true);
    } else {
      push("svg_renderer", true, "skipped (certificate invalid)");
    }
  } catch {
    push("svg_renderer", false);
  }
  const firstFailure = stages.find((s) => !s.ok)?.stage ?? null;
  return {
    ok: resolved.status === "valid" && !firstFailure,
    identifierKind: normalized.kind,
    stages,
    firstFailure,
    diagnostic: resolved.status === "valid" ? "VALID" : resolved.diagnostic,
  };
}

/**
 * Resolve an audit ID (RKL-…), certificate ID (RKL-CERT-…), or domain to a
 * VERIFIED public certificate. Thin adapter over resolveVerifiedCertificate.
 * Anything non-valid → null (never an error leak).
 */
export async function getVerifiedCertification(
  idOrDomain: string
): Promise<PublicCertificateView | null> {
  const result = await resolveVerifiedCertificate(idOrDomain);
  return result.status === "valid" ? result.view : null;
}

/**
 * Authoritatively resolve certification state for badge rendering and verification.
 * Adapter over the canonical resolver preserving the legacy lifecycle shape
 * (valid / expired / superseded / unavailable) for existing callers.
 */
export async function resolveCertificationState(
  idOrDomain: string
): Promise<CertificationVerificationState> {
  const result = await resolveVerifiedCertificate(idOrDomain);
  if (result.status === "valid") return { status: "valid", view: result.view, diagnostic: "VALID" };
  // Preserve legacy diagnostic vocabulary for existing callers/tests.
  const legacy = ((): BadgeResolutionDiagnostic => {
    switch (result.diagnostic) {
      case "CERTIFICATE_RECORD_MISSING":
        return "CERTIFICATE_NOT_FOUND";
      case "AUDIT_NOT_FOUND":
        return "AUDIT_MISSING";
      case "SCORE_VERSION_MISMATCH":
      case "VERIFICATION_VERSION_MISMATCH":
        return "VERSION_MISMATCH";
      case "BADGE_RENDER_FAILED":
        return "RENDER_FAILED";
      default:
        return result.diagnostic;
    }
  })();
  if (result.diagnostic === "AUDIT_EXPIRED") return { status: "expired", diagnostic: "AUDIT_EXPIRED" };
  if (result.diagnostic === "CERTIFICATION_SUPERSEDED" || result.diagnostic === "CERTIFICATE_SUPERSEDED") {
    return { status: "superseded", diagnostic: "CERTIFICATE_SUPERSEDED" };
  }
  return { status: "unavailable", diagnostic: legacy };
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
  if (!isCanonicalAuditId(auditId) || !domain) return null;
  if (row.status !== "certified") return null;
  if (row.verificationVersion !== CERTIFICATION_VERIFICATION_VERSION) return null;
  if (row.scoreVersion !== SCORE_VERSION) return null;
  // Retention state denormalized at reconcile time. Rows predating it are
  // legacy — never validatable here (callers backfill them via reconcile).
  if (!("visibility" in row) || !("auditExpiresAtMs" in row)) return null;
  if (row.visibility !== "public") return null;
  // Authenticated retention requires null expiry (never expires).
  // Expiring audits (guest audits with 7-day TTL) cannot hold certification.
  if (row.auditExpiresAtMs !== null) {
    return null;
  }
  if (!isCertificateIdForAudit(row.certificateId, auditId)) return null;
  if (!domain.includes(".") || extractCanonicalHostname(domain) !== domain) return null;
  for (const s of [row.overallScore, row.seoScore, row.aeoScore, row.geoScore]) {
    if (typeof s !== "number" || !Number.isFinite(s)) return null;
  }
  // certifiedAt must be a real timestamp (Date, Timestamp-like, or ISO string).
  if (toValidTimestampMs(row.certifiedAt) === null) return null;
  return toPublicView({ ...(row as Partial<CertificationRecord>), auditId, domain });
}

function sameStaleDirectoryState(current: Partial<VerifiedSiteEntry>, stale: Partial<VerifiedSiteEntry>): boolean {
  return current.auditId === stale.auditId &&
    current.certificateId === stale.certificateId &&
    current.verificationVersion === stale.verificationVersion &&
    current.scoreVersion === stale.scoreVersion &&
    current.status === stale.status &&
    toValidTimestampMs(current.certifiedAt) === toValidTimestampMs(stale.certifiedAt);
}

/** A directory list may observe a stale row while a reconcile writes its
 * replacement. Re-read inside a transaction before cleanup so an old snapshot
 * can never delete a newly certified row. */
async function deleteDirectoryRowIfStillStale(
  db: ReturnType<typeof getAdminDb> & object,
  ref: { get: () => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }> },
  stale: Partial<VerifiedSiteEntry>
): Promise<void> {
  const transactionalDb = db as unknown as {
    runTransaction: (fn: (tx: {
      get: (r: typeof ref) => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
      delete: (r: typeof ref) => void;
    }) => Promise<void>) => Promise<void>;
  };
  await transactionalDb.runTransaction(async (tx) => {
    const fresh = await tx.get(ref);
    if (!fresh.exists) return;
    const current = fresh.data() as Partial<VerifiedSiteEntry>;
    if (sameStaleDirectoryState(current, stale)) tx.delete(ref);
  });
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
  if (!db) {
    throw new FirebaseAdminUnavailableError("Admin SDK unconfigured or Firestore unavailable");
  }
  const n = Math.max(1, Math.min(50, Math.floor(limit) || 50));
  const PAGE_SIZE = 50;
  // Hard iteration cap: bounds serverless work even against a pathological
  // collection (40 pages x 50 = 2000 candidates inspected max).
  const MAX_PAGES = 40;
  try {
    const out: PublicCertificateView[] = [];
    const staleRefs: Array<{ ref: { get: () => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }> }; snapshot: Partial<VerifiedSiteEntry> }> = [];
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
      const candidates: Array<{
        ref: { get: () => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }> };
        snapshot: Partial<VerifiedSiteEntry>;
        view: PublicCertificateView;
      }> = [];
      for (const d of snap.docs) {
        fetched++;
        cursor = d;
        const key = `${d.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        let lb = d.data() as Partial<VerifiedSiteEntry>;
        if (!lb?.auditId || lb.status !== "certified") {
          staleRefs.push({ ref: d.ref, snapshot: lb });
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
            staleRefs.push({ ref: d.ref, snapshot: lb });
            continue;
          }
        }
        const view = validateDirectoryRow(lb);
        if (view) {
          candidates.push({ ref: d.ref, snapshot: lb, view });
        } else {
          staleRefs.push({ ref: d.ref, snapshot: lb });
        }
      }
      const resolved = await Promise.all(
        candidates.map(async (candidate) => ({
          candidate,
          result: await resolveVerifiedCertificate(candidate.view.auditId),
        }))
      );
      for (const { candidate, result } of resolved) {
        if (
          result.status === "valid" &&
          result.view.auditId === candidate.view.auditId &&
          result.view.certificateId === candidate.view.certificateId &&
          result.view.domain === candidate.view.domain
        ) {
          out.push(result.view);
          if (out.length >= n) break;
        } else {
          const reason = result.status === "valid" ? "INDEX_MISMATCH" : result.diagnostic;
          console.info(
            `[certification:directory] candidate rejected auditId=${candidate.view.auditId} domain=${candidate.view.domain} reason=${reason}`
          );
          staleRefs.push({ ref: candidate.ref, snapshot: candidate.snapshot });
        }
      }
      if (fetched < PAGE_SIZE) break; // last page — collection exhausted
    }
    // Best-effort hygiene: drop rows that no longer verify. Never fails the list.
    for (const { ref, snapshot } of staleRefs) {
      try {
        await deleteDirectoryRowIfStillStale(db, ref, snapshot);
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

export interface ReconcileDirectorySummary {
  scanned: number;
  kept: number;
  pruned: number;
  errors: number;
  details: Array<{ domain: string; auditId: string; action: string; reason?: string }>;
}

/**
 * Operator reconciliation sweep for the verified-sites directory and certification records.
 * Scans existing leaderboard entries, re-evaluates them using reconcileCertificationForAudit,
 * and prunes any entries that fail retention or eligibility (e.g. expired guest audits),
 * while preserving valid authenticated certifications.
 */
export async function reconcileDirectoryData(limit = 50): Promise<ReconcileDirectorySummary> {
  const db = getAdminDb();
  if (!db) {
    throw new FirebaseAdminUnavailableError("Admin SDK unconfigured or Firestore unavailable");
  }
  const n = Math.max(1, Math.min(200, Math.floor(limit) || 50));
  const snap = await db.collection("leaderboard").limit(n).get();
  const summary: ReconcileDirectorySummary = {
    scanned: snap.docs.length,
    kept: 0,
    pruned: 0,
    errors: 0,
    details: [],
  };

  for (const doc of snap.docs) {
    const data = doc.data() as Partial<VerifiedSiteEntry>;
    const auditId = data.auditId;
    const domain = doc.id;
    if (!auditId || typeof auditId !== "string") {
      await doc.ref.delete().catch(() => {});
      summary.pruned++;
      summary.details.push({ domain, auditId: "", action: "pruned", reason: "missing_audit_id" });
      continue;
    }
    try {
      const result = await reconcileCertificationForAudit(auditId);
      if (result.action === "certified") {
        summary.kept++;
        summary.details.push({ domain, auditId, action: "kept" });
      } else {
        summary.pruned++;
        summary.details.push({ domain, auditId, action: "pruned", reason: result.reason || result.action });
      }
    } catch (err) {
      summary.errors++;
      summary.details.push({
        domain,
        auditId,
        action: "error",
        reason: err instanceof Error ? err.message : "unknown",
      });
    }
  }

  return summary;
}

export interface ReconcileUserAuditsSummary {
  scanned: number;
  reconciled: number;
  errors: number;
  details: Array<{ auditId: string; action: string; reason?: string }>;
}

/**
 * Reconciles certification for all qualifying public, non-expiring audits owned by a verified user.
 * Bounded (default 25 audits), idempotent, and fail-safe.
 * UID is derived strictly from the verified Firebase ID token context.
 */
export async function reconcileUserAudits(
  uid: string,
  limit = 25
): Promise<ReconcileUserAuditsSummary> {
  const summary: ReconcileUserAuditsSummary = {
    scanned: 0,
    reconciled: 0,
    errors: 0,
    details: [],
  };

  if (!uid || typeof uid !== "string") return summary;

  const db = getAdminDb();
  if (!db) {
    console.info(`[certification:reconcileUserAudits] uid=${uid} skipped: database unconfigured`);
    return summary;
  }

  try {
    const max = Math.max(1, Math.min(50, Math.floor(limit) || 25));
    // Query using existing index: collection("audits").where("userId", "==", uid).orderBy("createdAt", "desc")
    // Fall back without orderBy if compound index isn't ready or during unit tests.
    let snapshot;
    try {
      snapshot = await db
        .collection("audits")
        .where("userId", "==", uid)
        .orderBy("createdAt", "desc")
        .limit(max)
        .get();
    } catch {
      snapshot = await db
        .collection("audits")
        .where("userId", "==", uid)
        .limit(max)
        .get();
    }

    summary.scanned = snapshot.docs.length;

    for (const doc of snapshot.docs) {
      const auditId = doc.id;
      const data = doc.data();
      const visibility = data?.visibility;
      const expiresAt = data?.expiresAt;

      // Only public, non-expiring audits can qualify for certification
      if (visibility !== "public" || expiresAt != null) {
        continue;
      }

      try {
        const result = await reconcileCertificationForAudit(auditId);
        summary.reconciled++;
        summary.details.push({
          auditId,
          action: result.action,
          reason: result.reason,
        });
      } catch (err) {
        summary.errors++;
        console.error(
          `[certification:reconcileUserAudits] auditId=${auditId} uid=${uid} failed:`,
          err instanceof Error ? err.message : err
        );
        summary.details.push({
          auditId,
          action: "error",
          reason: err instanceof Error ? err.message : "unknown",
        });
      }
    }
  } catch (err) {
    console.error(
      `[certification:reconcileUserAudits] uid=${uid} scan failed:`,
      err instanceof Error ? err.message : err
    );
  }

  return summary;
}

