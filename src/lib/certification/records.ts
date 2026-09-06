import "server-only";

import { createHash } from "crypto";
import { getAdminDb } from "@/lib/firebase/admin";
import { getAuditFromFirestore } from "@/lib/firebase/firestore-repo";
import {
  CERTIFICATION_VERIFICATION_VERSION,
  isRanklyCertified,
} from "@/lib/certification/eligibility";
import { SCORE_VERSION } from "@/lib/seo/scorer";
import { extractCanonicalHostname } from "@/lib/url";

/* ====================================================================
 * Rankly certification + leaderboard persistence (server-only).
 *
 * Collections:
 *   certifications/{auditId}  — one document per QUALIFYING audit.
 *                               Deterministic ID ⇒ reprocessing the same
 *                               audit is idempotent by construction.
 *   leaderboard/{domain}      — ONE canonical entry per domain, pointing
 *                               at that domain's latest qualifying audit.
 *                               Deterministic ID ⇒ concurrent reconciles
 *                               converge on the same document; no duplicates.
 *
 * SECURITY MODEL (mirrors the rest of the codebase):
 *   - Only authoritative, completed, PUBLIC audits can create or hold
 *     certification state. The server loads the stored audit itself and
 *     computes eligibility — client-submitted scores are never trusted
 *     (no endpoint accepts a score for certification purposes).
 *   - Private-visibility audits never create, modify, or invalidate
 *     certification/leaderboard state.
 *   - Expired or deleted audits can never be presented as certified:
 *     every display path revalidates against the authoritative audit
 *     (read-time expiry is authoritative, as everywhere else).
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
  /** Rubric version that scored the audit ("2"). */
  scoreVersion: string;
  verificationVersion: string;
}

/** Canonical per-domain leaderboard row. Safe public fields only. */
export interface LeaderboardEntry {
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

/** Deterministic leaderboard document ID for a domain (debuggable, stable). */
export function leaderboardDocIdForDomain(canonicalDomain: string): string | null {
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
}

/**
 * Reconcile certification + leaderboard state for one COMPLETED audit.
 * Reads the authoritative stored audit — never caller-supplied scores.
 *
 * Policy (documented, deterministic):
 *   - public + qualifies  → upsert certifications/{auditId} (status
 *     certified) and point leaderboard/{domain} at it when it is the
 *     newest qualifying audit; older replaced entries are superseded.
 *   - public + fails      → if it is at least as new as the current entry,
 *     delete the leaderboard row and supersede its certification.
 *   - private             → no touch at all (never create, never invalidate).
 *   - missing/expired     → clean up any rows still pointing at it.
 */
export async function reconcileCertificationForAudit(
  auditId: string
): Promise<{ action: ReconcileAction; domain?: string }> {
  const db = getAdminDb();
  if (!db) return { action: "skipped-no-db" };
  if (typeof auditId !== "string" || !auditId) return { action: "skipped-missing" };

  const record = await getAuditFromFirestore(auditId).catch(() => null);
  if (!record) {
    await cleanupDanglingReferences(auditId).catch((err) =>
      console.error(`[certification] dangling cleanup failed for ${auditId}:`, err)
    );
    return { action: "skipped-missing" };
  }

  const domain = extractCanonicalHostname(record.report?.domain || "");
  const docId = leaderboardDocIdForDomain(domain);
  if (!docId) return { action: "skipped-missing", domain };

  // Private audits never participate — neither creation nor invalidation —
  // so leaderboard state can never leak private-report existence or timing.
  if (record.visibility !== "public") {
    return { action: "skipped-private", domain };
  }

  const r = record.report;
  const bits: StoredAuditBits = {
    certificateId: certificateIdForAudit(auditId),
    domain,
    overallScore: r.overallScore,
    seoScore: r.pillars?.seo?.score ?? 0,
    aeoScore: r.pillars?.aeo?.score ?? 0,
    geoScore: r.pillars?.geo?.score ?? 0,
    confidencePercent:
      typeof r.auditConfidence?.percent === "number" ? r.auditConfidence.percent : null,
    scoreVersion: typeof r.scoreVersion === "string" ? r.scoreVersion : "",
    createdAtMs: record.createdAtMs,
  };

  if (!isRanklyCertified(r)) {
    const invalidated = await invalidateIfCurrent(docId, bits.createdAtMs);
    return { action: invalidated ? "invalidated" : "left-unchanged", domain };
  }

  const now = new Date();
  const result = await db.runTransaction(async (tx) => {
    const lbRef = db.collection("leaderboard").doc(docId);
    const lbSnap = await tx.get(lbRef);
    const lb = (lbSnap.exists ? lbSnap.data() : null) as Partial<LeaderboardEntry> | null;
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
    // same-audit reprocessing so repeats are value-identical).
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
      },
      { merge: true }
    );
    return "certified" as const;
  });

  return { action: result, domain };
}

/** Remove a leaderboard row (and supersede its cert) when a newer public audit fails. */
async function invalidateIfCurrent(domainDocId: string, auditCreatedAtMs: number): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  return db.runTransaction(async (tx) => {
    const lbRef = db.collection("leaderboard").doc(domainDocId);
    const lbSnap = await tx.get(lbRef);
    if (!lbSnap.exists) return false;
    const lb = lbSnap.data() as Partial<LeaderboardEntry>;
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
 * Permanently purge certification + leaderboard state for destroyed audits
 * (account-deletion cleanup). After this, no orphaned apparently-valid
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

export type CertificationVerificationState =
  | { status: "valid"; view: PublicCertificateView }
  | { status: "expired" }
  | { status: "superseded" }
  | { status: "unavailable" };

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
    return { status: "unavailable" };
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
      if (snap.empty) return { status: "unavailable" };
      const doc = snap.docs[0];
      stored = doc.data() as Partial<CertificationRecord>;
      auditId = doc.id;
    } else if (/^rkl-[0-9a-f]{12}$/i.test(clean)) {
      auditId = clean.toUpperCase();
      const snap = await db.collection("certifications").doc(auditId).get();
      if (!snap.exists) return { status: "unavailable" };
      stored = snap.data() as Partial<CertificationRecord>;
    } else {
      const domain = extractCanonicalHostname(clean);
      const docId = leaderboardDocIdForDomain(domain);
      if (!docId || !domain.includes(".")) return { status: "unavailable" };
      const lbSnap = await db.collection("leaderboard").doc(docId).get();
      if (!lbSnap.exists) return { status: "unavailable" };
      const lb = lbSnap.data() as Partial<LeaderboardEntry>;
      if (lb?.status !== "certified" || !lb?.auditId) return { status: "unavailable" };
      if (lb.verificationVersion !== CERTIFICATION_VERIFICATION_VERSION) {
        return { status: "unavailable" };
      }
      auditId = lb.auditId;
      const certSnap = await db.collection("certifications").doc(auditId).get();
      if (!certSnap.exists) return { status: "unavailable" };
      stored = certSnap.data() as Partial<CertificationRecord>;
    }

    if (!stored || !auditId) return { status: "unavailable" };
    if (stored.status === "superseded") return { status: "superseded" };
    if (stored.status !== "certified") return { status: "unavailable" };
    if (stored.verificationVersion !== CERTIFICATION_VERIFICATION_VERSION) {
      return { status: "unavailable" };
    }
    // Fail closed on rubric generation: only the CURRENT scoreVersion verifies.
    if (stored.scoreVersion !== SCORE_VERSION) {
      return { status: "unavailable" };
    }
    // The certificate ID must be the deterministic ID for this audit — a
    // record carrying a foreign/forged ID can never verify.
    if (stored.certificateId !== certificateIdForAudit(auditId)) {
      return { status: "unavailable" };
    }

    // Authoritative revalidation — the stored audit is the source of truth.
    const auditSnap = await db.collection("audits").doc(auditId).get();
    if (!auditSnap.exists) return { status: "unavailable" };
    const auditDoc = (auditSnap.data?.() || {}) as Record<string, unknown>;
    if (auditDoc.visibility === "private") return { status: "unavailable" };

    const getMs = (v: unknown): number | null => {
      if (v instanceof Date) return v.getTime();
      const ms = (v as { toMillis?: () => number } | null | undefined)?.toMillis?.();
      return typeof ms === "number" ? ms : null;
    };
    const expiresMs = getMs(auditDoc.expiresAt);
    if (expiresMs !== null && expiresMs <= Date.now()) {
      return { status: "expired" };
    }

    const record = await getAuditFromFirestore(auditId).catch(() => null);
    if (!record || record.visibility !== "public") {
      return { status: "unavailable" };
    }

    const r = record.report;
    if (!r || !isRanklyCertified(r)) {
      return { status: "unavailable" };
    }

    const match =
      Number(stored.overallScore) === r.overallScore &&
      Number(stored.seoScore) === (r.pillars?.seo?.score ?? 0) &&
      Number(stored.aeoScore) === (r.pillars?.aeo?.score ?? 0) &&
      Number(stored.geoScore) === (r.pillars?.geo?.score ?? 0) &&
      (stored.confidencePercent ?? null) ===
        (typeof r.auditConfidence?.percent === "number" ? r.auditConfidence.percent : null) &&
      extractCanonicalHostname(r.domain || "") === stored.domain;
    if (!match) return { status: "unavailable" };

    const view = toPublicView({ ...stored, auditId, domain: stored.domain as string });
    if (!view) return { status: "unavailable" };
    return { status: "valid", view };
  } catch (err) {
    console.error("[certification] verification failed:", err instanceof Error ? err.message : err);
    return { status: "unavailable" };
  }
}

/**
 * Verified Sites directory data: currently-valid certifications only.
 *
 * This is NOT a ranking — ordering is newest certification first with a
 * deterministic domain tie-break, and no rank numbers are derived from it.
 *
 * STARVATION SAFETY: rows are revalidated (expired/deleted/mismatched rows
 * are dropped and best-effort cleaned), and revalidation happens BEFORE the
 * result is truncated. Candidates are fetched in deterministic certifiedAt
 * order page by page; invalid rows are discarded and fetching continues until
 * the requested number of VALID entries is collected or the collection is
 * exhausted — so any number of stale rows can never hide a valid row below
 * them. Only safe public fields are returned — never UIDs, emails, findings,
 * or report contents.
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
        const lb = d.data() as Partial<LeaderboardEntry>;
        if (!lb?.auditId || lb.status !== "certified") {
          staleRefs.push(d.ref);
          continue;
        }
        const view = await getVerifiedCertification(lb.auditId).catch(() => null);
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
