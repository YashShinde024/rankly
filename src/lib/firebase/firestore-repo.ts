import { createHash } from "crypto";
import "server-only";

/**
 * Firestore-backed audit repository (authoritative production store).
 *
 * Collections:
 *   audits/{auditId}      — full report + index card, visibility, ownership
 *   domains/{hostname}    — 7-day public cooldown source of truth
 *   guests/{guestId}      — guest free-audit consumption
 *   users/{uid}           — profiles
 *
 * When Firebase is not configured (local dev without env vars), callers fall
 * back to the legacy persistence engine so nothing breaks.
 */

import { getAdminDb } from "./admin";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { extractCanonicalHostname } from "@/lib/url";
import type { SeoAuditReport } from "@/types/audit";
import { DEMO_AUDIT } from "@/lib/demo-data";

export const DOMAIN_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export type AuditVisibility = "public" | "private";

/**
 * Server-managed account lifecycle state stored in users/{uid}.accountStatus.
 * NEVER client-controlled: Firestore rules deny all client writes to users,
 * and no API accepts this field from request input. Transitions:
 *   active → deactivated            (POST /api/account/deactivate, reversible)
 *   deactivated → active            (POST /api/account/reactivate)
 *   active → deleting               (POST /api/account/delete — set BEFORE any
 *                                    destructive step so normal product APIs
 *                                    reject immediately; the delete endpoint
 *                                    itself stays reachable for retry and
 *                                    reconciliation of an interrupted run)
 *   deleting → [deleted]            (final successful step)
 *
 */
/** The sole server-managed account lifecycle state machine. */
export type AccountStatus = "active" | "deactivated" | "deleting";

/**
 * Thrown when Firestore itself is unavailable (Admin SDK not configured or the
 * app failed to initialize). Routes translate this into an explicit 503 — it
 * must NEVER be collapsed into an empty result (200 + [] / null profile).
 */
export class FirestoreUnavailableError extends Error {
  readonly code = "FIRESTORE_UNAVAILABLE";
  constructor(message = "Firestore is not available on this deployment") {
    super(message);
    this.name = "FirestoreUnavailableError";
  }
}

function requireDb(): Firestore {
  const db = getAdminDb();
  if (!db) throw new FirestoreUnavailableError();
  return db;
}

/**
 * RETENTION POLICY (single server-side switch — never client-influenced):
 *
 *   "guest-7d" (CURRENT DEFAULT) — only guest reports expire after 7 days;
 *     authenticated reports are retained indefinitely.
 *   "all-7d"                     — every report expires 7 days after creation.
 *
 * Application read-time expiry is ALWAYS authoritative: a report whose
 * `expiresAt` has passed is blocked from reads, PDFs, My Reports, same-domain
 * reuse, and guest linking, even before any asynchronous physical deletion.
 * Physical deletion of expired guest documents may additionally be handled
 * by a Firestore TTL policy on `expiresAt` (see FIREBASE-SETUP.md) — TTL
 * deletes are best-effort/async and must never be relied upon for security.
 */
export const RETENTION_POLICY: "guest-7d" | "all-7d" = "guest-7d";

/** Retention window applied when a report's policy includes an expiry. */
export const RETENTION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** Guest reports expire 7 days after creation (see TTL note in FIREBASE-SETUP.md). */
export const GUEST_REPORT_TTL_MS = RETENTION_WINDOW_MS;

/**
 * Server-computed expiry timestamp for a new audit document. Returns null for
 * reports that never expire under the active retention policy. The userId is
 * server-derived; clients can never influence retention.
 */
export function reportExpiryFor(userId: string | null, now: Date): Date | null {
  if (RETENTION_POLICY === "all-7d") return new Date(now.getTime() + RETENTION_WINDOW_MS);
  return userId ? null : new Date(now.getTime() + GUEST_REPORT_TTL_MS);
}

export interface AuditIndexCard {
  hostname: string;
  pageTitle: string;
}

export interface AuditDoc {
  auditId: string;
  auditCode: string; // RKL-XXXXXX
  hostname: string;
  canonicalUrl: string | null;
  pageTitle: string;

  scores: {
    overall: number;
    seo: number;
    aeo: number;
    geo: number;
  };

  reportData: SeoAuditReport;
  card: AuditIndexCard;

  createdAt: FirebaseFirestore.FieldValue; // serverTimestamp sentinel on write
  updatedAt: FirebaseFirestore.FieldValue;
  nextAllowedAt: Date;

  userId: string | null;
  guestId?: string | null;

  visibility: AuditVisibility;
  analysisType: string; // goals: all|seo|aeo|geo
  websiteType: string;

  /** Guest-only hard expiration timestamp. */
  expiresAt?: Date | null;
}

/** Normalize an incoming id to the canonical RKL-XXXXXX document key. */
export function normalizeFirestoreAuditId(idOrDomain: string): string {
  const clean = decodeURIComponent(idOrDomain).trim();
  if (/^rkl-[0-9a-f]+$/i.test(clean)) return clean.toUpperCase();
  return clean.toUpperCase();
}

/* ------------------------------------------------------------------ */
/*  Audits                                                             */
/* ------------------------------------------------------------------ */

function toCard(report: SeoAuditReport): AuditIndexCard {
  return {
    hostname: extractCanonicalHostname(report.domain),
    pageTitle: report.title || `${report.domain} — Visibility Intelligence`,
  };
}

export async function saveAuditToFirestore(
  report: SeoAuditReport,
  opts: {
    userId: string | null;
    guestId?: string | null;
    visibility: AuditVisibility;
    websiteType: string;
    analysisType: string;
    /** When present, report + domain cooldown transition commit together. */
    domainAudit?: { hostname: string; when: Date; claimId?: string };
  }
): Promise<void> {
  const db = getAdminDb();
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");

  const now = new Date();
  const docRef = db.collection("audits").doc(report.id);

  const auditDocument = {
    auditId: report.id,
    auditCode: report.id,
    hostname: extractCanonicalHostname(report.domain),
    canonicalUrl: report.url ?? null,
    pageTitle: report.title ?? "",
    scores: {
      overall: report.overallScore,
      seo: report.pillars.seo.score,
      aeo: report.pillars.aeo.score,
      geo: report.pillars.geo.score,
    },
    /* COMPARISON FOUNDATION — normalized, stable fields enabling future
     * "Aug 24 → Aug 31" deltas without re-parsing reportData. Pillar scores
     * above + per-category breakdown + finding fingerprints below are all
     * server-derived from the deterministic engine. */
    scoreSummary: {
      interpretation: report.scoreInterpretation ?? null,
      /** Deterministic rubric version that produced these scores ("2"). */
      scoreVersion: report.scoreVersion ?? null,
      rawPillars: report.rawPillarScores ?? null,
      ceilings: (report.scoreCeilings ?? []).map((c) => ({ pillar: c.pillar, ceiling: c.ceiling, code: c.code })),
      categories: Object.fromEntries(
        Object.entries(report.categories).map(([k, v]) => [k, v?.score ?? null])
      ),
    },
    findings: (report.checks ?? []).map((c) => ({
      id: c.id,
      status: c.status,
      severity: c.severity,
      notVerified: c.notVerified === true,
    })),
    confidencePercent: report.auditConfidence?.percent ?? null,
    reportData: JSON.parse(JSON.stringify(report)), // strip undefined for Firestore
    card: toCard(report),
    createdAt: now,
    updatedAt: now,
    nextAllowedAt: new Date(now.getTime() + DOMAIN_COOLDOWN_MS),
    userId: opts.userId,
    guestId: opts.guestId ?? null,
    visibility: opts.visibility,
    analysisType: opts.analysisType,
    websiteType: opts.websiteType,

    // Expiry is written ONLY per the server-side retention policy
    // (reportExpiryFor). With the default "guest-7d" policy only guest
    // reports carry expiresAt; "all-7d" applies it to every report.
    // Application read-time expiry is authoritative; a Firestore TTL policy
    // on this field may physically delete asynchronously (see FIREBASE-SETUP.md).
    ...((): { expiresAt?: Date; retention?: string } => {
      const expiresAt = reportExpiryFor(opts.userId, now);
      return expiresAt ? { expiresAt, retention: RETENTION_POLICY } : {};
    })(),
  };

  if (opts.domainAudit) {
    const canonical = extractCanonicalHostname(opts.domainAudit.hostname);
    if (!canonical) throw new Error("INVALID_HOSTNAME");
    const when = opts.domainAudit.when;
    const domainRef = db.collection("domains").doc(canonical);
    await db.runTransaction(async (tx) => {
      // A stale worker must never finalize a newer recovered claim. The
      // ownership check and audit create are one Firestore transaction.
      if (opts.domainAudit?.claimId) {
        const domain = await tx.get(domainRef);
        const data = domain.data();
        if (
          !domain.exists ||
          data?.pendingClaim !== true ||
          data?.claimId !== opts.domainAudit.claimId
        ) {
          throw new Error("DOMAIN_CLAIM_LOST");
        }
      }
      // An audit ID is a public, persistent identifier. Never let a collision
      // overwrite an existing report (or its owner/visibility).
      tx.create(docRef, auditDocument);
      tx.set(
        domainRef,
        {
          hostname: canonical,
          latestAuditId: report.id,
          lastAuditAt: when,
          nextAllowedAt: new Date(when.getTime() + DOMAIN_COOLDOWN_MS),
          pendingClaim: false,
          pendingSince: FieldValue.delete(),
          pendingAuditId: FieldValue.delete(),
          claimId: FieldValue.delete(),
        },
        { merge: true }
      );
    });
    return;
  }

  // The non-domain path has the same immutable-ID invariant as the atomic
  // domain-audit batch above.
  await docRef.create(auditDocument);
}

export interface FetchedAudit {
  report: SeoAuditReport;
  userId: string | null;
  visibility: AuditVisibility;
  /** Authoritative Firestore createdAt (ms epoch) — the canonical report date. */
  createdAtMs: number;
  updatedAtMs: number;
  /**
   * Authoritative Firestore expiresAt (ms epoch), or null when the audit
   * carries no expiry (authenticated retention). Read alongside everything
   * else in the single authoritative fetch so certification bookkeeping can
   * denormalize retention without a second read.
   */
  expiresAtMs: number | null;
}

export async function getAuditFromFirestore(idOrDomain: string): Promise<FetchedAudit | null> {
  if (idOrDomain.toLowerCase() === "demo") {
    return {
      report: DEMO_AUDIT,
      userId: null,
      visibility: "public",
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
      expiresAtMs: null,
    };
  }

  const db = requireDb();

  const auditId = normalizeFirestoreAuditId(idOrDomain);
  let snap = await db.collection("audits").doc(auditId).get();

  // Fall back to hostname lookup (legacy URLs may use a bare domain)
  if (!snap.exists) {
    const hostname = extractCanonicalHostname(idOrDomain);
    if (hostname && hostname.includes(".")) {
      const byDomain = await db
        .collection("audits")
        .where("hostname", "==", hostname)
        .limit(5)
        .get();
      if (!byDomain.empty) {
        // Pick the most recent of the matches (no composite index needed).
        let best = byDomain.docs[0];
        for (const d of byDomain.docs) {
          if ((d.data().createdAt?.toMillis?.() ?? 0) > (best.data().createdAt?.toMillis?.() ?? 0)) {
            best = d;
          }
        }
        snap = best;
      }
    }
  }

  if (!snap.exists) return null;

  const data = snap.data() as Partial<AuditDoc> & { reportData?: SeoAuditReport };
  if (!data.reportData) return null;
  // Visibility is an access-control boundary. Never turn an absent or
  // malformed value into a public audit: callers must treat it as unavailable.
  if (data.visibility !== "public" && data.visibility !== "private") return null;

  // Read-time expiry is AUTHORITATIVE for every report that carries an
  // expiresAt (guest-only under the default policy; all reports under
  // "all-7d"). Expired reports are unavailable even before the asynchronous
  // Firestore TTL policy physically removes the document.
  const toMs = (v: unknown): number | null => {
    if (v instanceof Date) return v.getTime();
    const ms = (v as { toMillis?: () => number } | null | undefined)?.toMillis?.();
    return typeof ms === "number" ? ms : null;
  };
  const expiresMs = toMs(data.expiresAt);
  if (expiresMs !== null && expiresMs < Date.now()) {
    return null;
  }

  const createdAtMs = toMs(data.createdAt) ?? 0;
  const updatedAtMs = toMs(data.updatedAt) ?? createdAtMs;

  return {
    report: data.reportData,
    userId: data.userId ?? null,
    visibility: data.visibility,
    createdAtMs,
    updatedAtMs,
    expiresAtMs: expiresMs,
  };
}

/** All audits owned by a user (for My Reports), newest first. */
export async function getUserAudits(uid: string): Promise<
  Array<{
    auditId: string;
    hostname: string;
    pageTitle: string;
    scores: AuditDoc["scores"];
    createdAtMs: number;
  }>
> {
  const db = requireDb();

  const toMs = (v: unknown): number | null => {
    if (v instanceof Date) return v.getTime();
    const ms = (v as { toMillis?: () => number } | null | undefined)?.toMillis?.();
    return typeof ms === "number" ? ms : null;
  };
  const mapRows = (
    snapshot: { forEach: (cb: (doc: { id: string; data: () => Record<string, unknown> }) => void) => void }
  ) => {
    const out: Array<{
      auditId: string;
      hostname: string;
      pageTitle: string;
      scores: AuditDoc["scores"];
      createdAtMs: number;
    }> = [];
    snapshot.forEach((doc) => {
      const d = doc.data() as Record<string, unknown>;
      // Read-time expiry is authoritative: an expired report must never be
      // surfaced in My Reports, even before async TTL deletion removes it.
      const expiresMs = toMs(d.expiresAt);
      if (expiresMs !== null && expiresMs < Date.now()) return;
      out.push({
        auditId: (d.auditId as string) ?? doc.id,
        hostname: (d.hostname as string) ?? ((d.card as Record<string, unknown> | undefined)?.hostname as string) ?? "",
        pageTitle:
          (((d.card as Record<string, unknown> | undefined)?.pageTitle as string) ??
            (d.pageTitle as string)) ||
          "",
        scores: {
          overall: ((d.scores as Record<string, number>)?.overall) ?? 0,
          seo: ((d.scores as Record<string, number>)?.seo) ?? 0,
          aeo: ((d.scores as Record<string, number>)?.aeo) ?? 0,
          geo: ((d.scores as Record<string, number>)?.geo) ?? 0,
        },
        createdAtMs: toMs(d.createdAt) ?? 0,
      });
    });
    return out;
  };

  try {
    // SERVER-SIDE ORDERING (never an arbitrary unsorted first page):
    // where(userId) + orderBy(createdAt desc) + limit(100). Requires the
    // composite index documented in FIREBASE-SETUP.md and
    // firestore.indexes.json (audits: userId ASC, createdAt DESC).
    const snapshot = await db
      .collection("audits")
      .where("userId", "==", uid)
      .orderBy("createdAt", "desc")
      .limit(100)
      .get();
    const out = mapRows(snapshot);
    // Firestore already returns newest-first; keep a defensive stable sort so
    // clock-equal documents or future query changes can never scramble order.
    out.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return out;
  } catch (err) {
    // MISSING-COMPOSITE-INDEX RESILIENCE: production deployments where the
    // index hasn't been deployed yet must not break report history entirely.
    // Detect FAILED_PRECONDITION (Firestore's missing-index error), log it
    // loudly for operators, and degrade gracefully to the single-field query
    // with an in-memory newest-first sort — still correct, just less scalable.
    const code = (err as { code?: string }).code ?? "";
    const msg = err instanceof Error ? err.message : String(err);
    if (code === "9" || /failed.precondition|requires an index|The query requires an INDEX/i.test(msg)) {
      console.error(
        "[firebase/audits] COMPOSITE INDEX MISSING for audits(userId ASC, createdAt DESC). " +
          "Deploy firestore.indexes.json. Serving history via unindexed fallback."
      );
      try {
        const snapshot = await db.collection("audits").where("userId", "==", uid).limit(100).get();
        const out = mapRows(snapshot);
        out.sort((a, b) => b.createdAtMs - a.createdAtMs);
        return out;
      } catch (fallbackErr) {
        console.error("[firebase/audits] getUserAudits fallback failed:", fallbackErr);
        throw fallbackErr;
      }
    }
    console.error("[firebase/audits] getUserAudits failed:", err);
    throw err;
  }
}

/**
 * Link guest-created audits to a newly authenticated user (cookie-verified).
 * Safety rules (Step 3 §9/§10):
 *   - EXPIRED guest reports are never linked — they stay on the 7-day guest
 *     retention path and are left for the TTL policy / read-time expiry.
 *   - Linked reports lose their guest expiry entirely (authenticated
 *     retention policy): expiresAt and retention markers are removed.
 *   - guestId is cleared so the report can never be re-linked or re-claimed.
 *   - opts.onLinked fires per linked auditId so callers can refresh
 *     derived certification state (linking lifts guest expiry, which the
 *     verified-sites index denormalizes). Never throws the link flow.
 */
export async function linkGuestAudits(
  guestId: string,
  uid: string,
  opts?: { onLinked?: (auditId: string) => void }
): Promise<number> {
  const db = requireDb();

  const snapshot = await db.collection("audits").where("guestId", "==", guestId).get();
  if (snapshot.empty) return 0;

  let linked = 0;
  const linkedIds: string[] = [];
  const batch = db.batch();
  const now = new Date();
  snapshot.forEach((doc) => {
    const d = doc.data();
    const expiresMs = d?.expiresAt?.toMillis?.() ?? null;
    if (!d?.userId && expiresMs !== null && expiresMs < Date.now()) {
      return; // expired guest report — never link
    }
    batch.update(doc.ref, {
      userId: uid,
      guestId: null,
      updatedAt: now,
      expiresAt: FieldValue.delete(),
      retention: FieldValue.delete(),
    });
    linked++;
    linkedIds.push(doc.id);
  });
  if (linked > 0) await batch.commit();
  if (opts?.onLinked) {
    for (const id of linkedIds) {
      try {
        opts.onLinked(id);
      } catch {
        // Derived-state refresh must never break linking.
      }
    }
  }
  return linked;
}

/* ------------------------------------------------------------------ */
/*  Guest free-audit claim (atomic)                                    */
/* ------------------------------------------------------------------ */

/**
 * Safety window for PENDING claims. A serverless request that crashes or
 * times out after claiming (before finalize/release) must not block the
 * guest — or the domain — forever. Audits are capped at maxDuration=30s, so
 * anything pending longer than this is provably dead and may be recovered.
 */
export const CLAIM_SAFETY_WINDOW_MS = 3 * 60 * 1000; // 3 minutes

/**
 * Atomic one-free-audit claim on guests/{guestId}.
 *
 * State model: available → pending → consumed.
 *
 * Runs as a Firestore transaction so two simultaneous first requests can
 * NEVER both succeed:
 *   - doc exists with auditUsed=true              → { claimed:false, used:true }
 *   - doc exists with a FRESH in-flight claim     → { claimed:false, used:false }
 *     (a concurrent audit is running — do not double-run)
 *   - doc exists with a STALE claim (> safety ms,
 *     crashed/timed-out serverless invocation)    → claim is RECOVERED and
 *     re-claimed by this request                  → { claimed:true }
 *   - otherwise                                   → claim created {claimed:true}
 *
 * The claim is PENDING only: the caller MUST call finalizeGuestAudit() after
 * fetch + analysis + Firestore save + read-back ALL succeed, or
 * releaseGuestClaim() on any failure so the free attempt is restored.
 * Failures therefore never consume the guest's single audit (§2).
 */
export async function tryClaimGuestAudit(
  guestId: string,
  claimId?: string
): Promise<{ claimed: true; claimId?: string } | { claimed: false; used: boolean }> {
  const db = requireDb();
  const ref = db.collection("guests").doc(guestId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.data() as {
      auditUsed?: boolean;
      pendingClaim?: boolean;
      pendingSince?: { toMillis?: () => number };
    } | undefined;

    if (snap.exists && d?.auditUsed === true) {
      return { claimed: false, used: true };
    }

    const now = new Date();
    if (snap.exists && d?.pendingClaim === true) {
      const pendingSinceMs = d?.pendingSince?.toMillis?.() ?? 0;
      const stale = now.getTime() - pendingSinceMs > CLAIM_SAFETY_WINDOW_MS;
      if (!stale) {
        // A concurrent audit genuinely in flight — do not double-run.
        return { claimed: false, used: false };
      }
      console.warn(
        `[guests] Recovering stale pending claim for ${guestId} (age ${Math.round((now.getTime() - pendingSinceMs) / 1000)}s)`
      );
      // Fall through: stale claim is overwritten below (safe recovery).
    }

    tx.set(
      ref,
      {
        pendingClaim: true,
        ...(claimId ? { claimId } : {}),
        auditUsed: false,
        pendingSince: now,
        updatedAt: now,
      },
      { merge: true }
    );
    return { claimed: true, ...(claimId ? { claimId } : {}) };
  });
}

/**
 * Finalize a pending guest claim — ONLY after verified persistence.
 *
 * The write is VERIFIED by an immediate read-back (auditUsed=true AND
 * pendingClaim=false AND auditId matches). Transient failures are retried a
 * bounded number of times; if verification still fails, the caller MUST NOT
 * report success (uncertain consumption state) and MUST NOT release the
 * claim or refund quota (that would mint a free-audit bypass). The persisted
 * report itself is never deleted because of a finalization failure — it
 * stays reachable and same-domain reuse serves it while state converges.
 *
 * Returns true only when consumption is verifiably recorded.
 */
export async function finalizeGuestAudit(
  guestId: string,
  auditId: string,
  claimId?: string
): Promise<boolean> {
  const db = requireDb();
  const ref = db.collection("guests").doc(guestId);
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const finalized = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const data = snap.data() as { auditUsed?: unknown; auditId?: unknown; claimId?: unknown } | undefined;
        // Retrying after an uncertain commit is safe only for the same audit.
        if (data?.auditUsed === true) return data.auditId === auditId;
        // A recovered claim belongs to a new request. Its predecessor cannot
        // consume or mutate it after the safety window.
        if (claimId && data?.claimId !== claimId) return false;
        tx.set(
          ref,
          {
            auditUsed: true,
            pendingClaim: false,
            auditId,
            userId: null,
            claimId: FieldValue.delete(),
            pendingSince: FieldValue.delete(),
            updatedAt: new Date(),
          },
          { merge: true }
        );
        return true;
      });
      if (!finalized) return false;
      const snap = await ref.get();
      const d = snap.data() as { auditUsed?: boolean; pendingClaim?: boolean; auditId?: string } | undefined;
      if (snap.exists && d?.auditUsed === true && d?.pendingClaim === false && d?.auditId === auditId) {
        return true;
      }
      console.error(`[firestore] finalizeGuestAudit verify mismatch (attempt ${attempt}/${maxAttempts}) for guests/${guestId}`);
    } catch (err) {
      console.error(
        `[firestore] finalizeGuestAudit failed (attempt ${attempt}/${maxAttempts}) for guests/${guestId}:`,
        err instanceof Error ? err.message : err
      );
    }
    if (attempt < maxAttempts) await new Promise((r) => setTimeout(r, 150 * attempt));
  }
  return false;
}

/**
 * Restore the guest's free attempt after a failed/aborted audit. If no prior
 * usage exists the document is removed entirely so guests/{id} never lingers
 * as a phantom "used" record.
 */
export async function releaseGuestClaim(guestId: string, claimId?: string): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  try {
    const ref = db.collection("guests").doc(guestId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      if (snap.data()?.auditUsed === true) return; // real usage — keep
      if (claimId && snap.data()?.claimId !== claimId) return;
      tx.delete(ref);
    });
  } catch (err) {
    console.error("[firestore] releaseGuestClaim failed:", err);
  }
}

/* ------------------------------------------------------------------ */
/*  Domain cooldown                                                    */
/* ------------------------------------------------------------------ */

export interface DomainCooldownInfo {
  latestAuditId: string | null;
  lastAuditAtMs: number;
  nextAllowedAtMs: number;
}

export async function getDomainCooldown(hostname: string): Promise<DomainCooldownInfo | null> {
  const db = getAdminDb();
  if (!db) return null;
  const canonical = extractCanonicalHostname(hostname);
  if (!canonical) return null;

  const snap = await db.collection("domains").doc(canonical).get();
  if (!snap.exists) return null;

  const d = snap.data();
  const lastAuditAtMs = d?.lastAuditAt?.toMillis?.() ?? 0;
  return {
    latestAuditId: d?.latestAuditId ?? null,
    lastAuditAtMs,
    nextAllowedAtMs: d?.nextAllowedAt?.toMillis?.() ?? lastAuditAtMs + DOMAIN_COOLDOWN_MS,
  };
}

export async function recordDomainAuditInFirestore(
  hostname: string,
  auditId: string,
  when: Date
): Promise<void> {
  const db = getAdminDb();
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  const canonical = extractCanonicalHostname(hostname);
  await db
    .collection("domains")
    .doc(canonical)
    .set(
      {
        hostname: canonical,
        latestAuditId: auditId,
        lastAuditAt: when,
        nextAllowedAt: new Date(when.getTime() + DOMAIN_COOLDOWN_MS),
        pendingClaim: false,
      },
      { merge: true }
    );
}

/**
 * ATOMIC cooldown claim — closes the check-then-write race where two
 * simultaneous requests could both pass a plain getDomainCooldown() read and
 * generate two audits for the same hostname inside the 7-day window.
 *
 * Runs as a Firestore transaction on domains/{hostname}. When an unexpired
 * cooldown exists, the referenced audit is re-validated INSIDE the same
 * transaction against THIS requester (`opts.viewerUid`):
 *   - reusable (public/guest-valid, or private owned by the viewer)
 *       → NOT claimed; existing audit returned;
 *   - NOT reusable for this viewer (another user's private report, an
 *     expired guest report, or a missing/corrupt document)
 *       → the stale cooldown is overridden and a fresh claim is written, so
 *         "no valid reusable report" always leads to a new analysis;
 *   - a FRESH pending claim from a concurrent request → not claimed (in
 *     progress); STALE claims (> safety window) are recovered.
 *
 * The caller MUST call releaseDomainClaim() with the returned snapshot if the
 * audit subsequently fails, restoring the previous state so a failed attempt
 * never burns the domain's cooldown slot.
 */
export async function tryClaimDomainCooldown(
  hostname: string,
  opts?: { viewerUid?: string | null; bypassCooldown?: boolean; auditId?: string; claimId?: string }
): Promise<
  | { claimed: true; previous: { latestAuditId: string | null; lastAuditAtMs: number } | null; claimId?: string }
  | { claimed: false; existingAuditId: string | null }
> {
  const db = getAdminDb();
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  const canonical = extractCanonicalHostname(hostname);
  if (!canonical) throw new Error("INVALID_HOSTNAME");

  const ref = db.collection("domains").doc(canonical);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.data();
    const lastAuditAtMs = snap.exists && d?.lastAuditAt?.toMillis ? d.lastAuditAt.toMillis() : 0;

    if (
      lastAuditAtMs > 0 &&
      Date.now() - lastAuditAtMs < DOMAIN_COOLDOWN_MS &&
      snap.exists
    ) {
      // A current pending claim remains a lock even for an allowlisted domain.
      // Cooldown bypass permits a fresh completed audit; it must never permit
      // concurrent audits to claim the same domain state.
      if ((d as { pendingClaim?: boolean })?.pendingClaim === true) {
        const pendingSinceMs =
          (d as { pendingSince?: { toMillis?: () => number } })?.pendingSince?.toMillis?.() ?? 0;
        const stale = Date.now() - pendingSinceMs > CLAIM_SAFETY_WINDOW_MS;
        if (!stale) {
          return { claimed: false, existingAuditId: null };
        }
        console.warn(
          `[domains] Recovering stale pending claim for ${canonical} (age ${Math.round((Date.now() - pendingSinceMs) / 1000)}s)`
        );
      }

      if (opts?.bypassCooldown !== true) {
        // Completed audit inside the window → reusable only if accessible to
        // THIS requester. The audits/{id} read happens inside the transaction
        // so visibility/expiry cannot change between decision and claim.
        if (typeof d?.latestAuditId === "string" && d.latestAuditId) {
        const auditSnap = await tx.get(db.collection("audits").doc(d.latestAuditId));
        if (!auditSnap.exists || !auditSnap.data()?.reportData) {
          // Missing/corrupt reference — dead cooldown entry; recover it.
          console.warn(`[domains] Overriding dangling latestAuditId ${d.latestAuditId} for ${canonical}`);
        } else {
          const a = auditSnap.data() as Partial<AuditDoc> & { expiresAt?: unknown };
          const isPrivate = a?.visibility === "private";
          const ownedByViewer =
            typeof opts?.viewerUid === "string" &&
            opts.viewerUid.length > 0 &&
            a?.userId === opts.viewerUid;
          const toMs = (v: unknown): number | null => {
            if (v instanceof Date) return v.getTime();
            const ms = (v as { toMillis?: () => number } | null | undefined)?.toMillis?.();
            return typeof ms === "number" ? ms : null;
          };
          const expiresMs = toMs(a?.expiresAt);
          const expired = expiresMs !== null && expiresMs < Date.now();

          if (!(isPrivate && !ownedByViewer) && !expired) {
            return { claimed: false, existingAuditId: d.latestAuditId };
          }
          // Not reusable for THIS viewer → fall through and override.
        }
        } else if ((d as { pendingClaim?: boolean })?.pendingClaim === true) {
        // Another request holds a PENDING claim — do not let a second concurrent
        // request slip past the cooldown. BUT a crashed/timed-out invocation
        // must not block the hostname forever: claims older than the safety
        // window are provably dead and are recovered below.
        const pendingSinceMs =
          (d as { pendingSince?: { toMillis?: () => number } })?.pendingSince?.toMillis?.() ?? 0;
        const stale = Date.now() - pendingSinceMs > CLAIM_SAFETY_WINDOW_MS;
        if (!stale) {
          return { claimed: false, existingAuditId: null };
        }
        console.warn(
          `[domains] Recovering stale pending claim for ${canonical} (age ${Math.round((Date.now() - pendingSinceMs) / 1000)}s)`
        );
      }
      }
    }

    const previous =
      snap.exists && lastAuditAtMs > 0
        ? { latestAuditId: (d?.latestAuditId as string) ?? null, lastAuditAtMs }
        : null;

    tx.set(
      ref,
      {
        hostname: canonical,
        latestAuditId: null, // filled by recordDomainAuditInFirestore on success
        lastAuditAt: new Date(),
        nextAllowedAt: new Date(Date.now() + DOMAIN_COOLDOWN_MS),
        pendingClaim: true,
        pendingSince: new Date(),
        ...(opts?.auditId ? { pendingAuditId: opts.auditId } : {}),
        ...(opts?.claimId ? { claimId: opts.claimId } : {}),
      },
      { merge: false }
    );
    return { claimed: true, previous, ...(opts?.claimId ? { claimId: opts.claimId } : {}) };
  });
}

/** Restore the pre-claim domain state after a failed/aborted audit. */
export async function releaseDomainClaim(
  hostname: string,
  previous: { latestAuditId: string | null; lastAuditAtMs: number } | null,
  claimId?: string
): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  const canonical = extractCanonicalHostname(hostname);
  if (!canonical) return;
  try {
    const ref = db.collection("domains").doc(canonical);
    await db.runTransaction(async (tx) => {
      const current = await tx.get(ref);
      if (claimId && (!current.exists || current.data()?.claimId !== claimId)) return;
      if (!previous) {
        tx.delete(ref);
        return;
      }
      tx.set(
        ref,
        {
          hostname: canonical,
          latestAuditId: previous.latestAuditId,
          lastAuditAt: new Date(previous.lastAuditAtMs),
          nextAllowedAt: new Date(previous.lastAuditAtMs + DOMAIN_COOLDOWN_MS),
          pendingClaim: false,
          pendingSince: FieldValue.delete(),
          pendingAuditId: FieldValue.delete(),
          claimId: FieldValue.delete(),
        },
        { merge: false }
      );
    });
  } catch (err) {
    console.error("[firestore] releaseDomainClaim failed:", err);
  }
}

/* ------------------------------------------------------------------ */
/*  Guests                                                             */
/* ------------------------------------------------------------------ */

/*
 * Guest free-audit state lives exclusively in the ATOMIC claim functions
 * above (tryClaimGuestAudit / finalizeGuestAudit / releaseGuestClaim).
 * The old check-then-act pair (isGuestAuditUsed + markGuestAuditUsed) was
 * removed: it allowed two simultaneous first requests to both succeed.
 */

/* ────────────────────────────────────────────────────────────────
 * Per-IP audit window (globally consistent production rate limit).
 * Process-local maps cannot enforce limits across Vercel instances;
 * this transactional Firestore counter is the trusted production check.
 * Collection: auditIpLimits/{ipHash} — server-only (rules deny clients).
 * ──────────────────────────────────────────────────────────────── */

const IP_WINDOW_MS = 60 * 60 * 1000; // 1 hour

/**
 * Generic DISTRIBUTED fixed-window rate limiter backed by Firestore
 * transactions (works across Vercel instances, unlike in-process Maps).
 *
 * Returns:
 *   { allowed, retryAfterSeconds } on a definitive answer, or
 *   null when the limiter INFRASTRUCTURE itself failed (callers must apply
 *   their own explicit fail-open/fail-closed policy — never silently disable).
 *
 * Keys are opaque identifiers (already hashed/salted by callers where needed);
 * no raw emails, passwords, or other sensitive data are ever stored.
 */
export async function consumeRateLimit(
  key: string,
  maxPerWindow: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSeconds: number } | null> {
  const db = getAdminDb();
  if (!db) return null;

  const ref = db.collection("rateLimits").doc(key);

  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.data() as { windowStart?: { toMillis?: () => number }; count?: number } | undefined;
      const now = Date.now();
      const windowStartMs = snap.exists && data?.windowStart?.toMillis ? data.windowStart.toMillis() : 0;

      if (!snap.exists || now - windowStartMs >= windowMs) {
        tx.set(ref, { windowStart: new Date(now), count: 1 }, { merge: true });
        return { allowed: true, retryAfterSeconds: 0 };
      }

      const nextCount = (data?.count ?? 0) + 1;
      if (nextCount > maxPerWindow) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(10, Math.ceil((windowStartMs + windowMs - now) / 1000)),
        };
      }
      tx.set(ref, { count: nextCount }, { merge: true });
      return { allowed: true, retryAfterSeconds: 0 };
    });
    return result;
  } catch (err) {
    // Infrastructure failure — caller decides policy. Loudly logged.
    console.error("[firestore] consumeRateLimit infrastructure failure:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Stable, salted, non-reversible identifier for rate-limit keys. */
export function rateLimitKey(...parts: Array<string | number>): string {
  return createHash("sha256").update(`rankly-rl:${parts.join("|")}`).digest("hex").slice(0, 40);
}

/**
 * READ-ONLY limiter pre-check. Answers "would consume() allow this?" WITHOUT
 * consuming anything. Used so requests that will be rejected downstream can
 * fail fast WITHOUT burning quota; consumeRateLimit remains the sole writer.
 * Returns null on infrastructure failure (callers apply their own policy).
 */
export async function peekRateLimit(
  key: string,
  maxPerWindow: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSeconds: number } | null> {
  const db = getAdminDb();
  if (!db) return null;
  try {
    const snap = await db.collection("rateLimits").doc(key).get();
    const data = snap.data() as { windowStart?: { toMillis?: () => number }; count?: number } | undefined;
    const now = Date.now();
    const windowStartMs = snap.exists && data?.windowStart?.toMillis ? data.windowStart.toMillis() : 0;
    if (!snap.exists || now - windowStartMs >= windowMs) {
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if ((data?.count ?? 0) >= maxPerWindow) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(10, Math.ceil((windowStartMs + windowMs - now) / 1000)),
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  } catch (err) {
    console.error("[firestore] peekRateLimit infrastructure failure:", err instanceof Error ? err.message : err);
    return null;
  }
}

export interface RateLimitWindow {
  key: string;
  max: number;
  windowMs: number;
  /**
   * Stable, client-safe reason category included in structured 429 responses
   * ("uid-hourly" | "ip-hourly" | "audit-pacing" | "guest-daily"). Never an
   * internal Firestore document key.
   */
  limitType?: string;
}

export type ReservationResult =
  | { ok: true; reserved: RateLimitWindow[] }
  | { ok: false; kind: "infra" }
  | { ok: false; kind: "limited"; retryAfterSeconds: number; limitType?: string };

/**
 * ATOMIC-OR-ROLLED-BACK multi-window rate-limit reservation.
 *
 * Reserves every requested fixed-window slot sequentially; if ANY window
 * rejects or the infrastructure fails, every ALREADY-reserved window is
 * refunded so a rejected request NEVER leaves partial quota consumption
 * (UID allowed → IP blocked can no longer permanently burn the UID slot).
 */
export async function reserveRateLimits(windows: RateLimitWindow[]): Promise<ReservationResult> {
  const reserved: RateLimitWindow[] = [];
  for (const w of windows) {
    const result = await consumeRateLimit(w.key, w.max, w.windowMs);
    if (result === null) {
      // Infrastructure failure — roll back everything taken so far.
      for (const r of reserved) await refundRateLimit(r.key);
      return { ok: false, kind: "infra" };
    }
    if (!result.allowed) {
      for (const r of reserved) await refundRateLimit(r.key);
      return {
        ok: false,
        kind: "limited",
        retryAfterSeconds: result.retryAfterSeconds,
        // Identify WHICH window rejected so the API can return a structured
        // reason without ever exposing the underlying rate-limit key/document.
        limitType: w.limitType,
      };
    }
    reserved.push(w);
  }
  return { ok: true, reserved };
}

/**
 * Refund a previously consumed fixed-window slot (best-effort). Used when an
 * audit fails AFTER its quota was consumed at claim time, so failures never
 * permanently burn a legitimate user's window. Never increments; silently
 * ignores missing/expired windows.
 */
export async function refundRateLimit(key: string): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  try {
    const ref = db.collection("rateLimits").doc(key);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const count = (snap.data()?.count as number | undefined) ?? 0;
      if (count <= 1) {
        tx.delete(ref);
        return;
      }
      tx.set(ref, { count: count - 1 }, { merge: true });
    });
  } catch (err) {
    console.error("[firestore] refundRateLimit failed:", err);
  }
}

export async function checkIpFirestoreLimit(
  ip: string,
  maxPerWindow = 5
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const db = getAdminDb();
  if (!db) return { allowed: true, retryAfterSeconds: 0 };

  const hash = createHash("sha256").update(`rankly-ip:${ip}`).digest("hex").slice(0, 40);
  const ref = db.collection("auditIpLimits").doc(hash);

  try {
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const now = Date.now();
      const data = snap.data() as { windowStart?: { toMillis?: () => number }; count?: number } | undefined;
      const windowStartMs = snap.exists && data?.windowStart?.toMillis ? data.windowStart.toMillis!() : 0;

      if (!snap.exists || now - windowStartMs >= IP_WINDOW_MS) {
        tx.set(ref, { windowStart: new Date(now), count: 1 }, { merge: true });
        return { allowed: true, retryAfterSeconds: 0 };
      }

      const nextCount = (data?.count ?? 0) + 1;
      if (nextCount > maxPerWindow) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(60, Math.ceil((windowStartMs + IP_WINDOW_MS - now) / 1000)),
        };
      }
      tx.set(ref, { count: nextCount }, { merge: true });
      return { allowed: true, retryAfterSeconds: 0 };
    });
    return result;
  } catch (err) {
    // Rate limiting must never hard-break audits; the in-process limiter and
    // other guards remain. Log for visibility.
    console.warn("[firestore] IP window check failed (fail-open):", err instanceof Error ? err.message : err);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

/* ------------------------------------------------------------------ */
/*  Users                                                              */
/* ------------------------------------------------------------------ */

/**
 * ONE canonical onboarding step model (must match the onboarding UI and the
 * sync route): 1 Identity · 2 Website type · 3 Website · 4 Focus ·
 * 5 Personalize · 6 Review.
 */
export const ONBOARDING_TOTAL_STEPS = 6;
export type ProfilePhotoSource = "custom" | "provider" | "removed";

export async function ensureUserProfile(
  profile: {
    uid: string;
    displayName: string | null;
    email: string | null;
    photoURL: string | null;
    provider: string;
  },
  opts?: {
    nickname?: string;
    markLogin?: boolean;
    /** Partial onboarding draft — persisted so users can resume midway. */
    onboarding?: { websiteType?: string; goals?: string; website?: string };
    onboardingStep?: number;
    onboardingCompleted?: boolean;
    /** Optional short bio — already sanitized/length-capped by the route. */
    bio?: string;
    /**
     * Optional profile links — ALREADY validated server-side (https + known
     * hosts). When provided, replaces the whole links map; an empty object
     * clears it.
     */
    links?: Record<string, string> | null;
  }
): Promise<boolean> {
  const db = getAdminDb();
  // NEVER silently no-op: callers must be able to distinguish a successful
  // sync from an unconfigured/failed one (routes translate this to 503).
  if (!db) throw new Error("FIREBASE_NOT_CONFIGURED");
  const ref = db.collection("users").doc(profile.uid);
  const snap = await ref.get();
  const now = new Date();
  const nickname = opts?.nickname?.trim() || null;

  const buildPatch = (): Record<string, unknown> => {
    const patch: Record<string, unknown> = {};
    if (nickname) patch.nickname = nickname;
    if (typeof opts?.bio === "string") {
      if (opts.bio.length > 0) patch.bio = opts.bio;
      else patch.bio = FieldValue.delete();
    }
    if (opts?.links !== undefined) {
      const entries = Object.entries(opts.links ?? {}).filter(([, v]) => typeof v === "string" && v.length > 0);
      if (entries.length > 0) {
        patch.links = Object.fromEntries(entries);
      } else {
        patch.links = FieldValue.delete();
      }
    }
    if (opts?.onboarding) {
      // Merge draft fields individually so partial updates never erase siblings.
      if (opts.onboarding.websiteType) patch["onboarding.websiteType"] = opts.onboarding.websiteType;
      if (opts.onboarding.goals) patch["onboarding.goals"] = opts.onboarding.goals;
      if (opts.onboarding.website) patch["onboarding.website"] = opts.onboarding.website;
      patch["onboarding.updatedAt"] = now;
    }
    if (typeof opts?.onboardingStep === "number") {
      patch.onboardingStep = Math.max(1, Math.min(ONBOARDING_TOTAL_STEPS, Math.round(opts.onboardingStep)));
    }
    if (typeof opts?.onboardingCompleted === "boolean") {
      patch.onboardingCompleted = opts.onboardingCompleted;
    }
    return patch;
  };

  if (!snap.exists) {
    // New profiles NEVER store the identity-provider avatar: Rankly shows a
    // custom upload or deterministic initials, never a Gmail-style default.
    // (Legacy documents may still carry photoSource "provider"; readers treat
    // a missing photoURL as no-photo regardless of source.)
    await ref.set({
      uid: profile.uid,
      displayName: profile.displayName,
      email: profile.email,
      photoURL: null,
      provider: profile.provider,
      nickname,
      plan: "free",
      onboardingCompleted: false,
      accountStatus: "active" as AccountStatus,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
      ...(opts?.onboarding ? { onboarding: opts.onboarding } : {}),
      ...(typeof opts?.onboardingStep === "number"
        ? { onboardingStep: Math.max(1, Math.min(ONBOARDING_TOTAL_STEPS, Math.round(opts.onboardingStep))) }
        : {}),
    });
    return true;
  } else {
    // Out-of-order protection: once a user's onboarding is COMPLETED, late
    // draft saves from older wizard requests can never regress the state.
    //
    // POST-ONBOARDING UPDATES REMAIN ALLOWED (bug fix): nickname, bio and
    // links are normal profile fields and MUST persist after completion —
    // only onboarding lifecycle state (onboardingCompleted / drafts / step)
    // is frozen here. Identity/login metadata always applies.
    const alreadyCompleted = snap.data()?.onboardingCompleted === true;
    if (alreadyCompleted && !opts?.onboardingCompleted) {
      const patch: Record<string, unknown> = { updatedAt: now };
      if (nickname) patch.nickname = nickname;
      if (typeof opts?.bio === "string") {
        if (opts.bio.length > 0) patch.bio = opts.bio;
        else patch.bio = FieldValue.delete(); // empty string explicitly clears
      }
      if (opts?.links !== undefined) {
        const entries = Object.entries(opts.links ?? {}).filter(
          ([, v]) => typeof v === "string" && v.length > 0
        );
        if (entries.length > 0) patch.links = Object.fromEntries(entries);
        else patch.links = FieldValue.delete(); // empty object explicitly clears
      }
      if (opts?.markLogin) patch.lastLoginAt = now;
      if (Object.keys(patch).length > 1) {
        await ref.set(patch, { merge: true });
      }
      return false;
    }

    const patch = buildPatch();
    if (opts?.markLogin) patch.lastLoginAt = now;
    if (Object.keys(patch).length > 0) {
      patch.updatedAt = now;
      await ref.set(patch, { merge: true });
    }
    return false;
  }
}

/**
 * Server-side read-back after a profile write. A sync response of 200 is only
 * truthful if the document was actually persisted AND can be read back.
 */
export async function verifyUserProfileWrite(uid: string): Promise<void> {
  const db = requireDb();
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists || snap.data()?.uid !== uid) {
    throw new Error(`USER_PROFILE_READ_BACK_FAILED: users/${uid} missing or invalid after write`);
  }
}

/**
 * Canonical completion write: onboardingCompleted=true + onboardingStep=6.
 * Called ONLY after the audit pipeline has fully succeeded (save + verified
 * read-back). The 6-step model is: 1 Identity, 2 Website type, 3 Website,
 * 4 Focus, 5 Personalize, 6 Review. The write is verified by an immediate
 * read-back so the endpoint can never claim success over a lost write.
 */
export async function markOnboardingComplete(uid: string): Promise<void> {
  const db = requireDb();
  const now = new Date();
  await db.collection("users").doc(uid).set(
    {
      onboardingCompleted: true,
      onboardingStep: ONBOARDING_TOTAL_STEPS,
      updatedAt: now,
    },
    { merge: true }
  );
  // Read-back: confirm the completion flag actually persisted.
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists || snap.data()?.onboardingCompleted !== true) {
    throw new Error(`ONBOARDING_READ_BACK_FAILED: users/${uid} did not persist onboardingCompleted`);
  }
}

/** Readable profile subset for the signed-in user's own UI. */
export async function getUserProfileSubset(uid: string): Promise<{
  nickname: string | null;
  displayName: string | null;
  photoURL: string | null;
  photoSource: ProfilePhotoSource | null;
  bio: string | null;
  links: Record<string, string> | null;
  onboardingCompleted: boolean;
  onboardingStep: number;
  onboarding: { websiteType: string | null; goals: string | null; website: string | null };
  accountStatus: AccountStatus;
  /** Grace-period deadline (ms epoch) when accountStatus is deleting; else null. */
  deletionScheduledForMs: number | null;
} | null> {
  // Throws (never returns a fake "no profile") when Firestore is unavailable;
  // null strictly means the users/{uid} document genuinely does not exist.
  const db = requireDb();
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) return null;
  const d = snap.data() ?? {};
  const ob = (d.onboarding ?? {}) as { websiteType?: string; goals?: string; website?: string };
  // Avatar presentation rule (presentation-only; stored docs untouched):
  // provider-sourced URLs are NEVER surfaced — legacy "provider" records
  // resolve to no-photo so UIs render deterministic initials. Only an
  // explicit custom upload (photoPath) surfaces a photoURL.
  const hasCustomUpload = typeof d.photoPath === "string";
  const customUrl = hasCustomUpload && typeof d.photoURL === "string" ? d.photoURL : null;
  return {
    nickname: d.nickname ?? null,
    displayName: d.displayName ?? null,
    photoURL: customUrl,
    photoSource:
      d.photoSource === "removed"
        ? "removed"
        : hasCustomUpload
          ? "custom"
          : null,
    bio: typeof d.bio === "string" ? d.bio : null,
    links:
      d.links && typeof d.links === "object" && !Array.isArray(d.links)
        ? Object.fromEntries(
            Object.entries(d.links as Record<string, unknown>).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string"
            )
          )
        : null,
    onboardingCompleted: Boolean(d.onboardingCompleted),
    onboardingStep: typeof d.onboardingStep === "number" ? d.onboardingStep : 1,
    onboarding: { websiteType: ob.websiteType ?? null, goals: ob.goals ?? null, website: ob.website ?? null },
    accountStatus:
      d.accountStatus === "deactivated"
        ? "deactivated"
        : d.accountStatus === "deleting" || d.accountStatus === "pending_deletion"
          // Legacy pending_deletion records are an in-progress deletion, not
          // a fourth status. Read them fail-closed as deleting until cleanup.
          ? "deleting"
          : "active",
    deletionScheduledForMs: deletionMs(d.deletionScheduledFor),
  };
}

/* ------------------------------------------------------------------ */
/*  Account lifecycle (server-controlled state machine)                */
/* ------------------------------------------------------------------ */

/** Grace period between a deletion request and permanent destruction. */
export const ACCOUNT_DELETION_GRACE_MS = 30 * 24 * 60 * 60 * 1000;

function deletionMs(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (v instanceof Date) return v.getTime();
  const ms = (v as { toMillis?: () => number } | null | undefined)?.toMillis?.();
  return typeof ms === "number" ? ms : null;
}

/**
 * Reads the account lifecycle status. Returns null only when the users/{uid}
 * document does not exist; Firestore unavailability still throws.
 */
export async function getAccountStatus(uid: string): Promise<AccountStatus | null> {
  const db = requireDb();
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) return null;
  const status = snap.data()?.accountStatus;
  if (status === "deactivated") return "deactivated";
  // Compatibility for older documents while keeping the canonical model
  // three-state everywhere else.
  if (status === "deleting" || status === "pending_deletion") return "deleting";
  return "active";
}

/**
 * Request a 30-day grace-period deletion (active|deactivated → deleting).
 *
 * This schedules destruction — it destroys nothing. From this moment every
 * normal product API rejects the account (see requireActiveUser) while
 * cancellation stays available until deletionScheduledFor. Transactional and
 * idempotent: repeating the request returns the existing schedule.
 */
export async function requestAccountDeletion(
  uid: string,
  opts?: { nowMs?: number }
): Promise<{ deletionRequestedAt: Date; deletionScheduledFor: Date; alreadyPending: boolean }> {
  const db = requireDb();
  const ref = db.collection("users").doc(uid);
  const nowMs = typeof opts?.nowMs === "number" ? opts.nowMs : Date.now();
  let out: { deletionRequestedAt: Date; deletionScheduledFor: Date; alreadyPending: boolean } | null = null;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error("ACCOUNT_NOT_FOUND");
    const data = (snap.data?.() ?? snap.data ?? {}) as Record<string, unknown>;
    const current = data.accountStatus;
    const existingScheduledMs = deletionMs(data.deletionScheduledFor);
    const existingRequestedMs = deletionMs(data.deletionRequestedAt);
    if (current === "deleting") {
      // Idempotent repeat — backfill a schedule for legacy records that lack
      // one so they can never linger unscheduled and un-cleanable.
      const requested = existingRequestedMs !== null ? new Date(existingRequestedMs) : new Date(nowMs);
      const scheduled =
        existingScheduledMs !== null ? new Date(existingScheduledMs) : new Date(nowMs + ACCOUNT_DELETION_GRACE_MS);
      if (existingScheduledMs === null || existingRequestedMs === null) {
        tx.set(
          ref,
          { deletionRequestedAt: requested, deletionScheduledFor: scheduled, updatedAt: new Date(nowMs) },
          { merge: true }
        );
      }
      out = { deletionRequestedAt: requested, deletionScheduledFor: scheduled, alreadyPending: true };
      return;
    }
    const requested = new Date(nowMs);
    const scheduled = new Date(nowMs + ACCOUNT_DELETION_GRACE_MS);
    tx.set(
      ref,
      {
        accountStatus: "deleting",
        deletionRequestedAt: requested,
        deletionScheduledFor: scheduled,
        updatedAt: new Date(nowMs),
      },
      { merge: true }
    );
    out = { deletionRequestedAt: requested, deletionScheduledFor: scheduled, alreadyPending: false };
  });
  if (!out) throw new Error("DELETION_REQUEST_FAILED");
  return out;
}

/**
 * Cancel a pending grace-period deletion (deleting → active).
 *
 * Allowed ONLY before deletionScheduledFor. Transactional: restores active,
 * clears the pending schedule (fields nulled — never silently resurrected),
 * and stamps deletionCancelledAt for history. After the deadline it throws
 * DELETION_WINDOW_EXPIRED and the account stays deleting until the scheduled
 * cleanup destroys it.
 */
export async function cancelAccountDeletion(
  uid: string,
  opts?: { nowMs?: number }
): Promise<{ cancelled: boolean }> {
  const db = requireDb();
  const ref = db.collection("users").doc(uid);
  const nowMs = typeof opts?.nowMs === "number" ? opts.nowMs : Date.now();
  let cancelled = false;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error("ACCOUNT_NOT_FOUND");
    const data = (snap.data?.() ?? snap.data ?? {}) as Record<string, unknown>;
    if (data.accountStatus !== "deleting") throw new Error("ACCOUNT_NOT_DELETING");
    const scheduledMs = deletionMs(data.deletionScheduledFor);
    // A missing schedule is treated as immediately due — never as an open
    // window for resurrection races.
    if (scheduledMs === null || nowMs >= scheduledMs) throw new Error("DELETION_WINDOW_EXPIRED");
    tx.set(
      ref,
      {
        accountStatus: "active",
        deletionRequestedAt: null,
        deletionScheduledFor: null,
        deletionCancelledAt: new Date(nowMs),
        updatedAt: new Date(nowMs),
      },
      { merge: true }
    );
    cancelled = true;
  });
  return { cancelled };
}

/** Server-readable deletion schedule for the grace UI and the cleanup job. */
export async function getDeletionSchedule(uid: string): Promise<{
  accountStatus: AccountStatus | null;
  deletionRequestedAtMs: number | null;
  deletionScheduledForMs: number | null;
} | null> {
  const db = requireDb();
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) return null;
  const data = (snap.data?.() ?? snap.data ?? {}) as Record<string, unknown>;
  const status = data.accountStatus;
  const accountStatus: AccountStatus | null =
    status === "deactivated" ? "deactivated" : status === "deleting" || status === "pending_deletion" ? "deleting" : "active";
  return {
    accountStatus,
    deletionRequestedAtMs: deletionMs(data.deletionRequestedAt),
    deletionScheduledForMs: deletionMs(data.deletionScheduledFor),
  };
}

/**
 * UIDs whose grace period has fully elapsed (server-time comparison).
 * Bounded per call; the scheduled cleanup paginates through repeats.
 */
export async function listAccountsDueForDeletion(opts?: {
  limit?: number;
  nowMs?: number;
}): Promise<string[]> {
  const db = requireDb();
  const limit = Math.min(Math.max(opts?.limit ?? 10, 1), 100);
  const nowMs = typeof opts?.nowMs === "number" ? opts.nowMs : Date.now();
  const snap = await db.collection("users").where("accountStatus", "==", "deleting").limit(limit * 5).get();
  const due: string[] = [];
  snap.forEach((d) => {
    if (due.length >= limit) return;
    const data = (d.data?.() ?? d.data ?? {}) as Record<string, unknown>;
    const scheduledMs = deletionMs(data.deletionScheduledFor);
    // Records without a schedule are NOT swept here — the request endpoint
    // backfills schedules, so an unscheduled record is unexpected state that
    // must never be destroyed by a job guessing at intent.
    if (scheduledMs !== null && scheduledMs <= nowMs) due.push(d.id);
  });
  return due;
}

/**
 * Marks the start of PERMANENT DELETION (active|deactivated → deleting).
 * Transactional and idempotent; runs BEFORE any destructive step so normal
 * product APIs reject immediately while deletion is in progress. The delete
 * endpoint itself remains reachable for retry/reconciliation.
 */
export async function beginAccountDeletion(uid: string): Promise<{ changed: boolean }> {
  const db = requireDb();
  const ref = db.collection("users").doc(uid);
  let changed = false;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error("ACCOUNT_NOT_FOUND");
    const current = snap.data()?.accountStatus;
    if (current === "deleting") return; // idempotent — retry/reconciliation path
    tx.set(
      ref,
      { accountStatus: "deleting", deletionStartedAt: new Date(), updatedAt: new Date() },
      { merge: true }
    );
    changed = true;
  });
  return { changed };
}

/**
 * Reversible deactivation — hides the workspace without destroying anything.
 * Transactional and idempotent: an already-deactivated account resolves to
 * { changed:false }.
 *
 * STATE-MACHINE SAFETY: only ACTIVE accounts may deactivate. A "deleting"
 * account must never be flipped back to "deactivated" — that would re-open
 * every product API in the middle of irreversible destruction. Legacy
 * pending-deletion records are likewise refused and read fail-closed as
 * deleting. Violations throw typed errors that
 * /api/account/deactivate maps to 409 responses.
 */
export async function deactivateAccount(uid: string): Promise<{ changed: boolean }> {
  const db = requireDb();
  const ref = db.collection("users").doc(uid);
  let changed = false;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error("ACCOUNT_NOT_FOUND");
    const current = snap.data()?.accountStatus;
    if (current === "deactivated") return; // idempotent
    if (current === "deleting") {
      // Mid-deletion account CANNOT be deactivated back into a usable state.
      throw new Error("ACCOUNT_DELETING");
    }
    if (current === "pending_deletion") throw new Error("ACCOUNT_DELETING");
    tx.set(ref, { accountStatus: "deactivated", deactivatedAt: new Date(), updatedAt: new Date() }, { merge: true });
    changed = true;
  });
  return { changed };
}

/**
 * Reactivation — restores accountStatus=active ONLY from deactivated,
 * preserving every other field (nickname, bio, links, photo, reports,
 * createdAt). Never recreates a missing profile. Idempotent.
 */
export async function reactivateAccount(uid: string): Promise<{ changed: boolean }> {
  const db = requireDb();
  const ref = db.collection("users").doc(uid);
  let changed = false;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    // A missing document is never recreated here — reactivation restores
    // state, it does not fabricate profiles.
    if (!snap.exists) throw new Error("ACCOUNT_NOT_FOUND");
    const current = snap.data()?.accountStatus;
    if (current === "active") return; // idempotent no-op
    if (current === "deleting" || current === "pending_deletion") {
      // An in-progress destructive flow may only resume through delete.
      throw new Error("ACCOUNT_DELETING");
    }
    tx.set(ref, { accountStatus: "active", reactivatedAt: new Date(), updatedAt: new Date() }, { merge: true });
    changed = true;
  });
  return { changed };
}

/**
 * Paginated deletion of ALL audits owned by uid. Never touches other users'
 * documents or guest records. Batches stay small (no giant single batch).
 *
 * WORK IS DELIBERATELY BOUNDED PER CALL: serverless functions have hard
 * execution limits, and an unbounded loop is how deletion "hangs" in
 * production. Each call deletes at most `batchSize × maxBatches` documents
 * (default 250 × 8 = 2000) and reports whether more remain. The delete
 * endpoint returns DELETION_INCOMPLETE and the client retries — every retry
 * RESUMES where the last one stopped instead of restarting destruction.
 *
 * opts.onDeletedAuditIds fires after each committed batch with that batch's
 * audit IDs so callers (scheduled cleanup) can purge dependent certification
 * and directory rows incrementally — only for audits actually destroyed,
 * never speculatively.
 */
export async function deleteOwnedAudits(
  uid: string,
  opts?: { batchSize?: number; maxBatches?: number; onDeletedAuditIds?: (ids: string[]) => Promise<void> | void }
): Promise<{ deleted: number; complete: boolean }> {
  const db = requireDb();
  const batchSize = Math.min(Math.max(opts?.batchSize ?? 250, 10), 450);
  // Zero is a safe dry-run/no-work cap that truthfully reports incomplete.
  // Normal deletion requests remain bounded to eight batches by default.
  const maxBatches = Math.min(Math.max(opts?.maxBatches ?? 8, 0), 200);

  let deleted = 0;
  for (let i = 0; i < maxBatches; i++) {
    const snap = await db.collection("audits").where("userId", "==", uid).limit(batchSize).get();
    if (snap.empty) return { deleted, complete: true };

    const batch = db.batch();
    const ids: string[] = [];
    let n = 0;
    snap.forEach((doc) => {
      batch.delete(doc.ref);
      ids.push(doc.id);
      n++;
    });
    await batch.commit();
    deleted += n;
    if (opts?.onDeletedAuditIds && ids.length > 0) {
      await opts.onDeletedAuditIds(ids);
    }
    if (n < batchSize) return { deleted, complete: true };
  }
  console.error(`[firestore] deleteOwnedAudits hit the per-request batch cap for ${uid} — more batches remain`);
  return { deleted, complete: false };
}

/**
 * Remove the users/{uid} profile document itself (final step of permanent
 * deletion, after audits + storage cleanup have succeeded).
 */
export async function deleteUserProfile(uid: string): Promise<void> {
  const db = requireDb();
  await db.collection("users").doc(uid).delete();
}

/**
 * Record a RECOVERABLE cleanup task when a destructive flow cannot finish a
 * storage removal (e.g. an orphaned profile-photo blob). Server-side only —
 * the user is never shown internal cleanup details; an operator or retry
 * pass reconciles the queue later.
 */
export async function recordCleanupTask(
  uid: string,
  task: { type: "photo-blob" | "unknown"; blobPath?: string | null; detail?: string }
): Promise<void> {
  const db = requireDb();
  await db.collection("cleanupQueue").doc(`${uid}:${task.type}`).set(
    {
      uid,
      type: task.type,
      blobPath: task.blobPath ?? null,
      detail: task.detail ?? null,
      createdAt: new Date(),
      lastAttemptAt: new Date(),
      attemptCount: FieldValue.increment(1),
      status: "pending",
    },
    { merge: true }
  );
}

/** Mark a previously recorded cleanup task as resolved (best-effort). */
export async function resolveCleanupTask(uid: string, type: string): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  await db.collection("cleanupQueue").doc(`${uid}:${type}`).delete().catch(() => {});
}

/**
 * Server-managed profile photo state (Phase 3 Step 2 §3/§4).
 * The photo URL is written ONLY by /api/me/photo after the upload has been
 * validated and stored under the authenticated user's own prefix — clients
 * can never point photoURL at arbitrary destinations.
 */
export async function setUserPhoto(
  uid: string,
  photo: { url: string; path: string } | null
): Promise<void> {
  const db = requireDb();
  await db.collection("users").doc(uid).set(
    {
      ...(photo
        ? { photoURL: photo.url, photoPath: photo.path, photoSource: "custom" as ProfilePhotoSource }
        : { photoURL: FieldValue.delete(), photoPath: FieldValue.delete(), photoSource: "removed" as ProfilePhotoSource }),
      updatedAt: new Date(),
    },
    { merge: true }
  );
}

/** Returns the stored photo metadata (URL and blob path) for the user, if any. */
export async function getUserPhoto(uid: string): Promise<{ url: string; path: string } | null> {
  const db = requireDb();
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) return null;
  const data = snap.data();
  if (typeof data?.photoURL === "string" && typeof data?.photoPath === "string") {
    return { url: data.photoURL, path: data.photoPath };
  }
  return null;
}

/** Exact server-side photo state, used only to roll back a failed upload. */
export interface UserPhotoSnapshot {
  url: string | null;
  path: string | null;
  source: ProfilePhotoSource | null;
}

export async function getUserPhotoSnapshot(uid: string): Promise<UserPhotoSnapshot> {
  const db = requireDb();
  const snap = await db.collection("users").doc(uid).get();
  const data = snap.data() ?? {};
  const source =
    data.photoSource === "custom" || data.photoSource === "provider" || data.photoSource === "removed"
      ? data.photoSource as ProfilePhotoSource
      : typeof data.photoPath === "string"
        ? "custom"
        : typeof data.photoURL === "string"
          ? "provider"
          : null;
  return {
    url: typeof data.photoURL === "string" ? data.photoURL : null,
    path: typeof data.photoPath === "string" ? data.photoPath : null,
    source,
  };
}

/** Restores a server-read snapshot; never accepts browser-supplied metadata. */
export async function restoreUserPhotoSnapshot(uid: string, photo: UserPhotoSnapshot): Promise<void> {
  const db = requireDb();
  await db.collection("users").doc(uid).set(
    {
      photoURL: photo.url ?? FieldValue.delete(),
      photoPath: photo.path ?? FieldValue.delete(),
      photoSource: photo.source ?? FieldValue.delete(),
      updatedAt: new Date(),
    },
    { merge: true }
  );
}

/** Returns the stored blob path for the user's current photo, if any. */
export async function getUserPhotoPath(uid: string): Promise<string | null> {
  const db = requireDb();
  const snap = await db.collection("users").doc(uid).get();
  const path = snap.data()?.photoPath;
  return typeof path === "string" ? path : null;
}
