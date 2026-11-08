# Rankly — Certification & Verified Sites Lifecycle

Rankly provides an authoritative, tamper-resistant digital certification standard for websites demonstrating world-class search, answer, and generative AI readiness.

---

## 1. System Constants & Eligibility Criteria

The certification system enforces the following exact constants:

- **`SCORE_VERSION`**: `"3"` (current scoring rubric version)
- **`CERTIFICATION_VERIFICATION_VERSION`**: `"3"` (aligned with rubric version)
- **`CERTIFICATION_MIN_OVERALL`**: `97` (overall score floor, exact, no rounding)
- **`CERTIFICATION_MIN_PILLAR`**: `97` (SEO, AEO, and GEO must each score $\ge 97$)
- **`CERTIFICATION_MIN_CONFIDENCE`**: `95` (evidence-coverage confidence threshold)
- **`MAX_CERTIFICATION_RETRY_ATTEMPTS`**: `5` (maximum retry attempts before task is marked failed)
- **`CERTIFICATION_RETRY_LEASE_MS`**: `300000` ms (5-minute lease duration for retry worker concurrency control)

### Eligibility Requirements

A website receives a **Rankly Certified™** designation if and only if all of the following requirements are met:

1. **Overall Score Gate**: Overall score $\ge 97 / 100$.
2. **Pillar Score Floor**: Each of the three pillars (SEO, AEO, and GEO) must individually score $\ge 97 / 100$.
3. **Audit Confidence**: Audit confidence $\ge 95\%$.
4. **Clean Findings**: Zero critical findings (`status === "error"`) and zero high/critical severity findings.
5. **No Active Ceiling**: No active score ceilings triggered.
6. **Retention & Ownership**:
   - The audit must be performed by an authenticated user with a verified email address.
   - The audit must have public visibility (`visibility: "public"`).
   - The audit must have non-expiring retention (`expiresAt == null`). (Guest audits with 7-day TTL are ineligible until linked to a verified account).
7. **Authoritative Consistency**: Stored certification scores must match the authoritative stored audit report exactly.
8. **Version Alignment**: Both `scoreVersion === "3"` and `verificationVersion === "3"`.

---

## 2. Identifier Resolution Pipeline

Rankly provides a single canonical resolver function (`resolveVerifiedCertificate`) that resolves any of the following identifier formats:

1. **Certificate ID**: `RKL-CERT-[0-9A-F]{16}` or legacy format.
2. **Audit ID**: `RKL-[0-9A-F]{12}` or `RKL-[0-9A-F]{24}`.
3. **Canonical Domain**: `example.com` (automatically normalized to remove protocol, paths, and `www.` prefix).

### Lifecycle State Machine

- **`certified`**: Active, authoritative certificate meeting all criteria.
- **`superseded`**: A newer qualifying audit has been completed for the domain. The previous certificate is archived and marked superseded (HTTP 409).
- **`expired`**: The underlying audit record reached its retention expiration (HTTP 410).
- **`unavailable` / `not found`**: Record does not exist, or underlying audit was marked private (HTTP 404).

---

## 3. Cryptographic Badge Signing

Rankly serves real-time dynamic SVG badges via `GET /api/badge/[id]`.

- Badges can be cryptographically signed using HMAC-SHA256 with the server-side secret `BADGE_SIGNING_SECRET`.
- The signature is calculated over: `${certificateId}:${domain}:${status}`.
- If `BADGE_SIGNING_SECRET` is unset in production, the endpoint **fails closed**, logging a critical alert and returning a neutral fallback badge to prevent spoofing.

```html
<!-- Example Live Badge Embed -->
<a href="https://rankly.nyxen.in/certificate/example.com" target="_blank" rel="noopener noreferrer">
  <img src="https://rankly.nyxen.in/api/badge/example.com.svg?variant=standard" alt="Rankly Certified" width="220" height="54" />
</a>
```

---

## 4. Reconciliation and Retry Queue Architecture

Certification updates operate on a **fail-open, bounded-retry** architecture so that temporary database slowdowns never block audit completion:

1. When an audit completes, `reconcileCertificationForAudit(auditId)` is called.
2. If Firestore is unavailable or a write fails during post-link / audit completion, the audit ID is durably committed to the `certificationReconciliationQueue` collection with `status: "pending"`.
3. **Claim & Lease Strategy**: The scheduled worker (`POST` or `GET /api/cron/certification-reconciliation`) queries pending tasks or tasks with expired leases (`status: "processing"` with `leaseExpiresAt <= now`).
4. **Deterministic Concurrency Control**: Each claim generates a unique `leaseId` (UUID) with a 5-minute lease window (`CERTIFICATION_RETRY_LEASE_MS = 300_000`) inside a Firestore transaction, preventing concurrent workers from running the same audit reconciliation.
5. **Bounded Attempt Policy**: Tasks are capped at a maximum of 5 attempts (`MAX_CERTIFICATION_RETRY_ATTEMPTS = 5`). Tasks exceeding the attempt limit transition permanently to `status: "failed"`, preventing infinite execution loops. The retry policy is lease-based rather than interval exponential backoff.
6. When an authenticated user links guest audits or verifies their email, `reconcileUserAudits(uid)` automatically sweeps and elevates previously unverified qualifying audits.

