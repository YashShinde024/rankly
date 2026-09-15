# Rankly — Firebase Setup & Configuration

## 1. Firebase project

Project: `rankly-752d1`
Auth providers enabled: **Google**, **Email/Password**.

## 2. Environment variables

### Client (safe to expose — Firebase client config is public by design)

```
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=rankly-752d1.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=rankly-752d1
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=rankly-752d1.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
```

Optional:

```
# Shown on the contact page as the direct support address (mailto fallback)
NEXT_PUBLIC_SUPPORT_EMAIL=support@nyxen.in
```

### Server (NEVER use NEXT_PUBLIC_ for these)

Firebase Console → Project settings → Service accounts → **Generate new private key**.

```
FIREBASE_PROJECT_ID=rankly-752d1
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@rankly-752d1.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"
```

> When pasting into Vercel, keep the literal `\n` sequences — `src/lib/firebase/admin.ts`
> converts them to real newlines automatically.

Never commit service-account JSON files. `.gitignore` already covers `*serviceAccount*.json`.

### Full environment reference (public vs server)

Public by design (safe to expose; Firebase web config + support address):

```
NEXT_PUBLIC_FIREBASE_API_KEY / _AUTH_DOMAIN / _PROJECT_ID / _STORAGE_BUCKET / _MESSAGING_SENDER_ID / _APP_ID
NEXT_PUBLIC_SUPPORT_EMAIL   # optional: support address shown on the contact page
```

Server-only (never use a `NEXT_PUBLIC_` prefix):

```
FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY   # Admin SDK service account (required)
GUEST_COOKIE_SECRET        # required in production: signs the httpOnly guest identity cookie
BLOB_STORE_ID / BLOB_READ_WRITE_TOKEN   # required for /api/me/photo (private avatar store)
RANKLY_COOLDOWN_BYPASS_DOMAINS          # optional: exact-host cooldown bypass allowlist (see below)
GEMINI_API_KEY             # optional: enables AI recommendations; deterministic fallback otherwise
RESEND_API_KEY / CONTACT_EMAIL_TO / CONTACT_EMAIL_FROM   # optional: contact-form delivery
DIAG_SECRET                # optional: gates GET /api/diag/net (x-diag-key match or indistinguishable 404)
KV_REST_API_URL / KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_*)   # optional: extra KV replication layer
```

### Internal cooldown-bypass configuration

`RANKLY_COOLDOWN_BYPASS_DOMAINS` is optional and server-only. It is a
comma-separated allowlist of exact Rankly-controlled hostnames for internal
development/testing, for example:

```
RANKLY_COOLDOWN_BYPASS_DOMAINS=dev-owned.example.test,staging-owned.example.test
```

Leave it unset for the default empty allowlist, and never expose it as a
`NEXT_PUBLIC_` variable. It bypasses only completed-report reuse inside the
7-day domain cooldown. Firestore lookup and domain locking remain required;
authentication, guest limits, UID/IP/distributed rate limits, SSRF protection,
deterministic analysis, Gemini safeguards, and persistence are unchanged.
Matching is lowercase exact-host only (with a trailing dot ignored), so an
entry for `nyxen.in` does not match `www.nyxen.in` or `nyxen.in.evil.example`.

## 3. Authorized domains (Authentication → Settings → Authorized domains)

- `localhost` (development)
- `rankly.nyxen.in` (production)
- `<your-vercel-preview-domain>.vercel.app` if you want sign-in on previews

Google sign-in and email verification links only work on authorized domains.

## 4. Firestore data model

| Collection        | Purpose | Written by |
|-------------------|---------|------------|
| `users/{uid}`     | Profile: uid, email, nickname, photoURL, provider, `onboardingCompleted`, `onboardingStep` (canonical 6-step model), `onboarding {websiteType, goals}`, `accountStatus` (`active`/`deactivated`/`deleting`), grace fields (`deletionRequestedAt`, `deletionScheduledFor`, `deletionCancelledAt`), createdAt/updatedAt/lastLoginAt | Admin SDK (create), owner (limited field updates) |
| `audits/{auditId}`| Full report + index card + scores + comparison-ready `scoreSummary` + finding fingerprints + ownership (`userId`) + visibility (`public`/`private`) + `analysisType`, `websiteType`, `nextAllowedAt`; guest docs add `expiresAt` (+7 days) | Admin SDK only |
| `domains/{hostname}` | 7-day canonical-domain cooldown source of truth (`latestAuditId`, `lastAuditAt`, `nextAllowedAt`) | Admin SDK only |
| `guests/{guestId}`   | Guest free-analysis consumption flag (signed httpOnly cookie identity; legacy backstop — UI now requires auth before analysis) | Admin SDK only |
| `cleanupQueue/{uid:type}` | Recoverable cleanup tasks (e.g. orphaned profile-photo blobs after account deletion). Server-internal; reconciled by retry/operator. Never exposed to clients | Admin SDK only |
| `certifications/{auditId}` | Certification record per qualifying public audit: `certificateId` (`RKL-CERT-XXXXXXXXXXXXXXXX`, deterministic per audit; issued legacy 8-hex IDs remain resolvable), domain, overall/SEO/AEO/GEO scores, `confidencePercent`, `certifiedAt`, `auditCreatedAt`, `updatedAt`, `status` (`certified`/`superseded`), `scoreVersion: "3"`, `verificationVersion: "3"`. No PII, tokens, findings, or report contents | Admin SDK only |
| `leaderboard/{domain}` | One canonical row per certified domain pointing at the newest qualifying audit; safe public fields only. Storage backing the `/verified` directory (the name is a storage detail, never a user-facing ranking). A newer failing public audit removes the row and supersedes the certification; private audits never touch it | Admin SDK only |

Document ID for audits is the public report code (`RKL-XXXXXX`), so report URLs are stable:
`/audit/RKL-A1B2C3`.

### Composite index (My Reports)

`GET /api/me/reports` queries
`audits.where(userId == uid).orderBy(createdAt desc).limit(100)` — this needs a
composite index. It is declared in `firestore.indexes.json` and deployed with:

```bash
firebase deploy --only firestore:indexes
```

(or create it manually: collection `audits`, fields `userId` ASC + `createdAt`
DESC.)

### Single-field index (certificate-ID badge lookup)

The badge/certificate resolver looks up `certifications` by certificate ID
with a bounded indexed query (`where("certificateId", "==", …).limit(1)` —
one indexed read, never a collection scan) to map `RKL-CERT-XXXXXXXXXXXXXXXX` →
`certifications/{auditId}`. Declared in `firestore.indexes.json`
(collection `certifications`, field `certificateId` ASC) and deployed with:

```bash
firebase deploy --only firestore:indexes
```

### Badge signing + operator health

`BADGE_SIGNING_SECRET` (min 32 chars, server-only, never `NEXT_PUBLIC_`)
is mandatory in production for HMAC-signing live badges — a missing/short
secret fails closed (neutral badge + HTTP 503, `SIGNING_SECRET_MISSING`).
Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

Operator badge diagnostics: `GET /api/admin/badge-health?id=<certificate|audit|domain>`
requires `Authorization: Bearer <CRON_SECRET>` and reports the first failing
pipeline stage (Firebase Admin → certificate lookup → audit lookup →
eligibility → signing → SVG renderer) without exposing certificate internals.

## 5. Deploy security rules

```bash
npm i -g firebase-tools
firebase login
firebase deploy --only firestore:rules
```

Rules enforce:

- users read/update only their own profile (limited fields; create/delete server-only)
- audits readable when `visibility == "public"` (and not expired) or owned by the requester;
  no client writes at all — scores, ownership, cooldowns are server-generated
- `guests/*` fully opaque to clients

## 6. Retention policy (7-day expiry)

Retention is controlled by ONE server-side constant in
`src/lib/firebase/firestore-repo.ts`:

```ts
export const RETENTION_POLICY: "guest-7d" | "all-7d" = "guest-7d";
```

- `"guest-7d"` (CURRENT DEFAULT) — only guest reports expire after 7 days.
  Authenticated reports carry no `expiresAt` and are retained indefinitely.
- `"all-7d"` — every report expires 7 days after creation. Flipping this
  constant applies expiry to all NEW reports; existing documents without an
  `expiresAt` are unaffected until rewritten.

Guest audit documents (and, under `"all-7d"`, every audit document) carry an
`expiresAt` timestamp. Two layers apply:

1. **Read-time enforcement (authoritative)** — expired reports return 404 /
   are hidden from My Reports / blocked from PDF export / excluded from
   same-domain reuse and guest linking, even before physical deletion.
2. **Firestore TTL policy (recommended, physical cleanup only)** — in Firebase
   Console → Firestore → Lifecycles/TTL, enable a TTL policy on the
   `expiresAt` field of the `audits` collection.

> Important: Firestore TTL deletion is **asynchronous**. Documents may persist
> up to ~24–72h past their expiration timestamp before physical removal. The
> read-time check guarantees correctness regardless of cleanup timing — never
> treat TTL deletion as active unless the policy is confirmed enabled in the
> Firebase Console for this project.

## 6b. Account deletion grace period (30 days)

Deletion is a server-side state machine, not a frontend countdown:

1. `POST /api/account/delete` (verified token + recent auth + typed confirmation) sets
   `accountStatus: "deleting"` with `deletionRequestedAt` / `deletionScheduledFor`
   (+30 days, `ACCOUNT_DELETION_GRACE_MS`). Nothing is destroyed.
2. During grace, product APIs reject the account, private reports are
   inaccessible, and no new data can be created. `GET /api/account/deletion-status`
   stays reachable so users can see their date; `POST /api/account/cancel-deletion`
   restores `active` any time before the deadline.
3. `POST /api/cron/account-cleanup` (protected by server-only `CRON_SECRET` Bearer)
   runs on a schedule (e.g. Vercel Cron), finds `deleting` accounts with
   `deletionScheduledFor <= now`, and permanently deletes each one in bounded,
   idempotent batches: photo blob → owned audits (+ certification/leaderboard purge)
   → Firebase Auth identity → profile document.

Schedule the cron (Vercel example — `vercel.json`):

```json
{
  "crons": [{ "path": "/api/cron/account-cleanup", "schedule": "0 3 * * *" }]
}
```

Set `CRON_SECRET` (≥ 32 chars) in every environment serving the endpoint.

## 7. Guest usage enforcement

- A signed, httpOnly cookie (`rankly_guest`) identifies the browser.
- The audit API checks `guests/{id}.auditUsed` server-side before running any new analysis.
- The flag is set **only after** the analysis succeeds AND the report is verified in Firestore.
- Failed requests, invalid URLs, persistence failures never consume the free analysis.
- Clearing cookies/localStorage does not reset the server-side record tied to that browser,
  and cannot unlock another browser's limit.

## 8. Email verification

- Email/password sign-ups receive a verification email and land on a dedicated
  "Check your inbox" screen with resend cooldown (60s).
- Sign-in with an unverified email/password account routes to the same verification state.
- Google accounts are trusted as verified per Firebase's identity state.

## 9. Legacy storage migration

Audits created before Firebase integration live in Vercel Blob / local `.data`.
When Firebase Admin is configured (all production environments), Firestore is
authoritative and the legacy store is never consulted, so private reports can
never be reached through a stale copy that bypasses ownership checks. The
legacy store is read only when Firebase is unconfigured (local development
without credentials).

## 10. Profile photo storage

Rankly uses a **private Vercel Blob store** for avatar bytes. `POST
/api/me/photo` accepts a token-authenticated multipart `File`, validates its
magic bytes and 10 MB maximum, then writes the binary under a server-generated
user path. `GET /api/profile-photo/[uid]` verifies the Firebase bearer token
and permits only the matching UID before looking up the server-stored path. It
streams with `Cache-Control: private, no-store`, so neither a Blob token nor a
provider URL is exposed to the browser or shared cache.

Profile photo bytes are stored in **Vercel Blob**; Firestore stores only the
`photoURL` and `photoPath` metadata fields. Set `BLOB_READ_WRITE_TOKEN` (and
the matching `BLOB_STORE_ID`) in Vercel for Production, Preview, and
Development as appropriate. Keep both server-only—never use a `NEXT_PUBLIC_`
prefix. Missing Blob configuration returns `503 PHOTO_STORAGE_UNAVAILABLE`.

The browser crops and compresses to a 512×512 JPEG before sending multipart
form data. JPEG, PNG, and WebP inputs are accepted after server-side
magic-byte validation; the single size limit is 10 MB. Replacements upload,
persist, and read-back verify the new object before deleting the previous one.
If a write or verification fails, the prior metadata is restored and the new
object is cleaned up (or queued for cleanup).

`users/{uid}.photoURL` is the canonical Rankly display-photo field. First
profile creation may save Firebase provider metadata as `photoSource:
"provider"`; custom uploads set `photoSource: "custom"`, and deletion records
`photoSource: "removed"`. Subsequent auth syncs preserve this server-managed
state and never overwrite a custom photo or restore an explicitly removed one.

The separate `rankly_preferences` first-party cookie stores only the selected
public Resource Library category. It uses `Path=/`, `SameSite=Lax`, `Secure` in
production, and a 90-day expiry. It never stores Firebase tokens, uid, email,
photo URLs, or report IDs. The signed HttpOnly `rankly_guest` cookie remains
the only guest-identity cookie.
