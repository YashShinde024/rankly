# Rankly — Website Intelligence for Search, Answers & Generative AI

Rankly evaluates public websites across three pillars:

- **SEO** — technical and search fundamentals (crawlability, metadata, structure, links, performance, social cards)
- **AEO** — answer readiness: question-oriented headings paired with extractable, quotable Q&A structure
- **GEO** — generative visibility *readiness*: entity clarity, `sameAs` corroboration, attribution/provenance, and semantic structure

Scores are **deterministic and evidence-based**: every finding traces to a measured signal in the fetched page, and no points are awarded for evidence Rankly cannot verify reliably. Google Gemini optionally writes prioritized, actionable recommendations, but AI interpretation is advisory only — it never alters scores, findings, or evidence.

Rankly makes no guarantee of rankings, citations, traffic, or visibility outcomes on any external platform (Google, AI assistants, or otherwise).

Each audit produces a shareable report (`/audit/RKL-XXXX…`) with per-check findings, category and pillar scores, a visibility radar, and prioritized recommendations (AI-generated via Google Gemini with a deterministic fallback). Reports can be exported as a complete print-ready audit document (see [PDF export & certification](#pdf-export--certification)).

> 📖 **Full Technical Documentation**: See [`docs/SYSTEM_DOCUMENTATION.md`](docs/SYSTEM_DOCUMENTATION.md) for the complete architecture specification, rate limiting tables, Firestore schema, SSRF rules, and API reference.

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16.4.5 (App Router, Turbopack dev server) |
| UI | React 19, Tailwind CSS v4, Framer Motion, lucide-react |
| Language | TypeScript 5 |
| HTML parsing | cheerio |
| AI | `@google/genai` (Gemini, server-side only) |
| Backend | Firebase Authentication + Cloud Firestore (`firebase`, `firebase-admin`) |
| Storage | Vercel Blob (profile photos, legacy audit blobs), optional Upstash KV replication |
| HTTP fetching | undici (DNS-pinned SSRF-safe dispatcher) |
| Testing | Vitest |
| Linting | ESLint 9 + eslint-config-next |
| Configuration & Security | [`docs/ENVIRONMENT_VARIABLES.md`](docs/ENVIRONMENT_VARIABLES.md), [`docs/SECURITY_AND_SECRETS.md`](docs/SECURITY_AND_SECRETS.md) |

Requires **Node.js >= 22.12.0** (see [`.nvmrc`](.nvmrc)).

## Vercel Cron Schedules & Maintenance

Rankly configures scheduled background maintenance in [`vercel.json`](vercel.json):
- `/api/cron/certification-reconciliation?mode=all`: Reconciles queued certification retries and audits (runs daily at 02:00 UTC under Vercel Hobby plan constraints; can be triggered sub-daily via external scheduler or on Vercel Pro).
- `/api/cron/account-cleanup`: Executes permanent deletion for accounts whose 30-day grace period has elapsed (runs daily at 03:00 UTC). Supports both `GET` (Vercel Cron standard) and `POST`.

> [!IMPORTANT]
> **Vercel Cron Invocations & Retries**:
> Vercel Cron executes scheduled routes via single HTTP `GET` requests and **does not automatically retry** failed invocations.
> To protect against transient failures:
> 1. Rankly endpoints are completely idempotent and safe for repeated calls.
> 2. The certification reconciliation system employs a durable transactional retry queue (`certificationReconciliationQueue`) with 5-minute leases and up to 5 attempts.
> 3. Account cleanup processes bounded batches (10 accounts per run) and retains incomplete accounts for subsequent scheduled runs.
> 4. `CRON_SECRET` must be set in Vercel Project Settings and requests must present `Authorization: Bearer <CRON_SECRET>`. Note that updating `CRON_SECRET` requires a new deployment to take effect.

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in real values (see below)
npm run dev                  # http://localhost:3000
```

### Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server (Turbopack) |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run all Vitest suites once |
| `npm run test:watch` | Vitest in watch mode |

## Environment variables

Copy `.env.example` to `.env.local`. The example file must contain **placeholders only** — never commit real credentials. All server secrets go to Vercel → Settings → Environment Variables in production.

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` / `_AUTH_DOMAIN` / `_PROJECT_ID` / `_STORAGE_BUCKET` / `_MESSAGING_SENDER_ID` / `_APP_ID` | Yes | Firebase client SDK config (public by design) |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Yes (server) | Firebase Admin SDK service account. Keep literal `\n` sequences in the private key — `src/lib/firebase/admin.ts` converts them to newlines. Never prefix with `NEXT_PUBLIC_`. |
| `GUEST_COOKIE_SECRET` | Yes (prod) | Secret used to sign httpOnly guest identity cookies. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `BADGE_SIGNING_SECRET` | Yes (prod) | Single source of truth for HMAC-signing live certification badges (min 32 chars). Missing/weak secret fails closed (neutral badge + 503). Never `NEXT_PUBLIC_`. |
| `CRON_SECRET` | Yes (prod, if cleanup scheduled) | Bearer secret for `POST /api/cron/account-cleanup` (min 32 chars). Never `NEXT_PUBLIC_`. |
| `RANKLY_COOLDOWN_BYPASS_DOMAINS` | Optional, server only | Comma-separated exact hostnames owned by Rankly that may start a new audit within the 7-day domain cooldown. Internal/testing use only; it must never use a `NEXT_PUBLIC_` prefix. An unset value means no bypass. This affects neither authentication, SSRF validation, guest limits, nor UID/IP/distributed rate limits. |
| `GEMINI_API_KEY` | Optional | Enables AI recommendations; the engine falls back to deterministic output without it |
| `BLOB_READ_WRITE_TOKEN` (+ `BLOB_STORE_ID`) | Required for profile photos | Server-only Vercel Blob credentials for Rankly's private avatar store. Configure the exact token name in every Vercel environment serving `/api/me/photo`; without it the endpoint returns `503 PHOTO_STORAGE_UNAVAILABLE`. Never expose either value with `NEXT_PUBLIC_`. |
| `RESEND_API_KEY`, `CONTACT_EMAIL_TO`, `CONTACT_EMAIL_FROM` | Optional | Contact-form delivery. Without Firestore AND Resend the endpoint reports `DELIVERY_UNAVAILABLE` rather than storing PII publicly. |
| `DIAG_SECRET` | Optional | Gates `GET /api/diag/net`; requests need an `x-diag-key` header match or receive an indistinguishable 404. Leave unset to keep the endpoint locked. |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_*`) | Optional | Extra KV replication layer for audits/cooldowns |
| `STORAGE_PATH` | Optional | Overrides the local storage directory (dev only) |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Optional | Support address shown on the contact page |

If any real key was ever committed or shared, rotate it (Firebase console → Service accounts → new private key; Google AI Studio → recreate API key).

### Audit privacy

Authenticated audits are private by default and never become publicly discoverable, certified, or listed in Verified Sites accidentally. Guest audits are public but temporary; when a guest signs in, `POST /api/audits/link-guest` safely links the existing audit to that account without changing the authoritative certification pipeline. Only authoritative public audits can participate in certification.

## Project structure

```
src/
├─ app/                      # Next.js App Router
│  ├─ page.tsx               # Landing page
│  ├─ about/ account/ blog/ contact/ how-it-works/ legal/
│  ├─ login/ signup/ forgot-password/ onboarding/
│  ├─ my-reports/            # Signed-in user's report dashboard
│  ├─ audit/[id]/            # Report viewer (+ details subpage)
│  ├─ resources/             # Content hub (+ [category]/[slug], library/[id])
│  ├─ layout.tsx globals.css robots.ts sitemap.ts not-found.tsx
│  └─ api/                   # Route handlers (see API reference)
├─ components/               # Landing sections, feature widgets, ui/ primitives,
│                            # navbar, footer, auth, onboarding, reports, legal…
├─ content/                  # Static content data (blog, resource library)
├─ lib/
│  ├─ seo/                   # Audit pipeline: fetcher → parser → checks/* → analyzer → scorer
│  ├─ ai/                    # Gemini client + prompt builder
│  ├─ security/              # SSRF validation, rate limiter, safe dispatch
│  ├─ firebase/              # admin SDK, client SDK, firestore repository, errors
│  ├─ store/                 # AuditPersistenceEngine (Blob / filesystem / KV layers)
│  ├─ pdf/                   # Print-ready report HTML generator
│  ├─ auth/                  # Guest cookie issuing / verification
│  ├─ api/                   # Strict JSON body validation, image validation
│  ├─ account/ client/       # Account guards, client-side audit cache
│  └─ demo-data.ts url.ts utils.ts
└─ types/audit.ts            # Shared domain types (SeoAuditReport et al.)
tests/                       # Vitest suites (unit + API contract tests)
firestore.rules              # Deny-by-default Firestore security rules
firebase.json                # Firebase deploy config (rules)
```

## How an audit works

1. **Request** — `POST /api/audit` accepts `{ url, websiteType?, goals? }` as strict JSON (≤ 8 KB).
2. **Validation** — `validateAndNormalizeUrl` canonicalizes and SSRF-checks the target; rate limits apply only to *new* audits.
3. **Fetch** — DNS-pinned safe dispatcher (undici) retrieves the page plus auxiliary files (robots.txt, sitemap).
4. **Parse** — cheerio builds a `ParsedSeoDoc` (headings, links, images, meta, JSON-LD, AEO/GEO signals).
5. **Analyze** — rule modules under `src/lib/seo/checks/` evaluate technical, on-page, content, social, AEO, and GEO checks.
6. **Score** — `scorer` computes category scores, pillar verdicts (SEO/AEO/GEO), deductions, breakdowns, and the visibility radar.
7. **Enrich** — Gemini generates prioritized, actionable recommendations when `GEMINI_API_KEY` is set; otherwise deterministic copy is produced.
8. **Persist** — the report is stored in Firestore under its public code `RKL-<hex>` by the Admin SDK, and a 7-day per-domain cooldown is recorded. Subsequent requests for the same domain reuse the existing report at no quota cost.

For internal development/testing, `RANKLY_COOLDOWN_BYPASS_DOMAINS` may list
Rankly-controlled hostnames that need a fresh audit inside the completed-report
reuse window. Matching is exact after lowercase and trailing-dot normalization:
an entry for `nyxen.in` does not also match `www.nyxen.in`, prefixes, or
suffixes. This is server-only and bypasses only report reuse; Firestore lookup
and the transactional domain lock, authentication, guest limits, UID/IP and
distributed rate limits, SSRF checks, deterministic analysis, Gemini safeguards,
and normal persistence remain enforced.

Report IDs are collision-resistant (`RKL-` prefix + CSPRNG hex). Report URLs are stable: `/audit/RKL-A1B2C3`.

## Scoring model

`overallScore = round(SEO × 0.5 + AEO × 0.25 + GEO × 0.25)` (`src/lib/seo/scorer.ts`).

| Pillar | Weight | Sub-scores (max) |
| --- | --- | --- |
| SEO | 50% | Technical Foundation 22 · Metadata & On-page 24 · Content Depth & Schema 16 · Links & Images 12 · Indexability & Crawl 9 · Social & Sharing Cards 17 (sums to 100) |
| AEO | 25% | Question Coverage 22 · Answerability 30 · Answer Completeness 12 · FAQ Pattern 12 · Schema Consistency 9 · Answer Depth 15 (sums to 100) |
| GEO | 25% | Entity Schema Graph 24 · Entity Corroboration 18 · Entity Graph Depth 12 · Semantic Hierarchy 16 · Attribution & Provenance 15 · Identity Consistency 15 (sums to 100) |

Principles enforced by the implementation:

- Each sub-score is earned through a fixed pass/warning/error rubric per check — weights and rubrics are the documented contract.
- Missing or unverifiable evidence earns **zero** points; it is never counted as a pass.
- Foundational failures (noindex, cross-host canonical, insecure transport, server errors, missing answer structure, unresolved entity identity) apply deterministic score ceilings.
- The scorer must not be weakened, and thresholds must not be lowered, to improve any site's score — including Rankly's own (see [Self-audit](#self-audit)).

## Self-audit

Rankly audits itself at `https://rankly.nyxen.in/`. Verified state (consecutive runs):

- **Overall 100/100 · SEO 100/100 · AEO 100/100 · GEO 100/100 · confidence 100%**
- No warnings, no critical findings, no score deductions.

This is a point-in-time verification, not a permanent guarantee: dynamic signals such as server response time can legitimately vary between runs.

How the 100/100 is earned — genuine markup and parser-compatibility work, no scoring exceptions:

- **GEO** — the site serves a canonical `@graph` entity graph (`Organization` with logo, founder, parent `Nyxen`, genuine `sameAs` links to official Nyxen profiles; `WebSite` publishing via `@id`). The parser additionally accepts spec-valid top-level JSON-LD arrays (previously only objects/`@graph` were walked), so entity types, `sameAs`, and dates are never silently missed — a parsing/markup compatibility fix, not a scoring bypass.
- **AEO** — FAQ schema consistency strictly verifies that every declared `FAQPage` Question/Answer mirrors visible FAQ content; hidden or invented entries earn nothing.
- **SEO** — icon-only footer links carry real accessible text; all image/anchor quality states are evaluated, never assumed.

No scoring weights, deductions, thresholds, ceilings, or domain-specific exceptions were introduced to obtain this result.

## PDF export & certification

`GET /api/audit/[id]/pdf` serves a **self-contained, print-ready HTML document** (not a server-rendered binary) that the browser prints/saves as PDF. It preserves all available report data rather than compacting it:

Executive Summary · Score & Pillar Overview · Why This Score · Visual Diagnostics (static print-safe SVG/CSS) · Pillar Breakdown · AEO & GEO Diagnostics · Signal Matrix · Page Health Snapshot · Page Intelligence · Detailed Checks (every evaluated signal) · Couldn't Verify · Quick Wins & Deep Fixes · Rankly AI Interpretation · Action Plan · Technical Details.

Long tables use repeating headers and paginate naturally; optional newer fields render safely against legacy reports.

Authorization mirrors report viewing exactly: public reports export per visibility rules; private reports are owner-only (unauthorized access is indistinguishable from "not found"); expired reports are unavailable.

### Rankly Certified

Certification eligibility is a **multi-gate canonical policy** — not a bare score threshold. A report is certified **only when ALL gates pass**, evaluated by the single helper in   `src/lib/certification/eligibility.ts` and shared by the web badge, the PDF, persistence, the verified-sites directory, and certificate verification:

- overall score **≥ 97** (exact comparison, no rounding)
- every pillar — **SEO, AEO, and GEO — ≥ 97**
- audit confidence (evidence coverage) **≥ 95%**
- **zero critical findings** and **zero high-severity findings**
- **no active score ceiling**
- scored with the current rubric version (`scoreVersion: "3"`)

Scores below 97 cannot certify; only 97+ can certify, and even then only when every gate holds. AI recommendations cannot influence eligibility. Missing/unknown gate inputs fail closed — legacy reports can never certify.

Certified reports show a **RANKLY CERTIFIED** badge in the report header (linking to public verification) and carry a seal mark plus a dedicated certification section in the PDF listing every gate. Certification means the website met every gate under the measured deterministic rubric — it does not guarantee rankings, citations, traffic, or external-platform outcomes.

### Certificate document

Rankly issues a real certificate document, not just a badge:

- **Verification page** (`/certificate/[audit-id-or-domain]`) — explains whether the certificate is currently valid and shows authoritative score data, certificate number, issuance date, versions, and embed code generator.
- **Embedded Badge** (`/api/badge/[id].svg`) — live, server-generated SVG badge for certified websites (Compact, Standard, Detailed variants). Embeddable via clean HTML `<a href="..."><img src="..." /></a>` without client JavaScript.
- **Certificate document** (`/certificate/[id]/print`) — the official "Certificate of Exceptional Web Visibility" as a premium institutional credential: A4 landscape, exactly one page, monochrome base with one restrained spectral hairline, technical grid, score medallion, SEO/AEO/GEO pillar bars, certificate ID, audit ID, issue/verification dates, rubric/verification versions, issuer ("Rankly by Nyxen"), exactly ONE official Rankly logo header, official certification seal, Nyxen product issuer seal, dignified typographic founder/authority block ("Yash Shinde · Founder, Nyxen"), prominent verification URL, and the disclaimer that Rankly certifies audit performance only. Fully escaped inert markup (no external fonts, assets, or scripts); scaled preview on small screens.
- **Certificate IDs** are stable `RKL-CERT-XXXXXXXXXXXXXXXX` numbers (16 uppercase hex characters), deterministically derived per audit and stored in Firestore. Previously issued 8-hex IDs remain resolvable.
- **API**: `GET /api/certificates/[id]` returns safe public fields (certificateId, scores, status, versions) or an indistinguishable 404.
- **Badge Endpoint**: `GET /api/badge/[id].svg` (or `/api/badge/[id]`) resolves through the ONE canonical
resolver (`resolveVerifiedCertificate()`, shared with `/certificate/[id]`) for certificate IDs, audit IDs, and
canonical domains. Explicit HTTP state machine: 200 certified SVG when valid; 410 expired, 409 superseded,
404 not-found/private/mismatch/ineligible/stale-version (neutral SVG fallback body, explicit status — never
200-masqueraded), 503 signing misconfigured (`no-store`), 500 render failure. Valid badges use `public, max-age=300,
s-maxage=300, must-revalidate`; expired/superseded responses use `max-age=60`, other invalid responses use `max-age=30`;
`no-store` on signing/config errors). Cryptographically backed by HMAC-SHA256 signature
(`badgeVersion: "1"`); `BADGE_SIGNING_SECRET` (min 32 chars) is mandatory in production and verification is timing-safe.
Typed diagnostics (`VALID`, `CERTIFICATE_NOT_FOUND`, `AUDIT_EXPIRED`, `CERTIFICATION_SUPERSEDED`, …) are server-logged
as `[badge:diagnostic] code=… cert=…`. Operator health: `GET /api/admin/badge-health?id=…` (Bearer `CRON_SECRET`).
- **Public Launch**: Rankly launched on **September 7, 2026** ([Product Hunt](https://www.producthunt.com/products/rankly)). Built by Nyxen Studio.

Certification state is persisted server-side (`certifications/{auditId}`, one canonical `leaderboard/{domain}` row per domain — the storage backing the Verified Sites directory) from the authoritative stored audit only — clients can never submit a score. Every display revalidates against the authoritative chain: record exists + certified, current `scoreVersion` (`"3"`) and `verificationVersion` (`"3"`) with no legacy fallbacks, deterministic certificate ID match, audit unexpired and public, stored domain/scores/confidence matching the authoritative audit,   and the authoritative report still satisfying every gate. Verified-sites retrieval validates rows purely from indexed fields (zero per-row audit reads in steady state; bounded one-time backfill for legacy rows) and is starvation-safe (fetching continues until the requested valid count or exhaustion) and non-competitive (newest certification first, domain tie-break — no ranks). A newer public audit that no longer qualifies **supersedes** the old certificate and removes its directory row; superseded records remain internally auditable but stop verifying. Browse current holders at `/verified` (safe summary fields only — private reports never appear).

### Scoring rubric v3 (`scoreVersion: "3"`)

The rubric is materially stricter than v1. Key changes: quality-tiered title/description/heading/anchor/image checks (length bands alone no longer pass), content depth requires 300+ words with paragraph structure, internal links require 5+ for full credit, entity corroboration requires 2+ `sameAs` references, identity must actually be declared (no free points for silence), answer-coverage completeness is scored, and entity-graph depth is scored. High-severity findings cap the overall score at 82, critical findings at 72, and foundational failures (noindex, server errors, broken canonicals, insecure transport) retain their strict pillar ceilings. Every pillar still sums to exactly 100 raw points and the overall score remains the transparent weighted formula `round(SEO×0.5 + AEO×0.25 + GEO×0.25)`.

## Persistence model

- **Source of truth:** Cloud Firestore collections (Admin SDK writes only):
  - `users/{uid}` — profile, onboarding state, account lifecycle fields
  - `audits/{auditId}` — full report, index card, ownership, visibility (`public`/`private`); guest docs carry a 7-day expiry
  - `domains/{hostname}` — 7-day audit cooldown source of truth
  - `guests/{guestId}` — guest free-analysis consumption flag
  - `certifications/{auditId}` — certification record per qualifying public audit (scores, timestamps, `status`, `verificationVersion`); no PII, tokens, or findings
  - `leaderboard/{domain}` — one canonical row per certified domain (safe summary fields only; storage backing the `/verified` directory)
- **Secondary layer:** `AuditPersistenceEngine` (`src/lib/store/persistence.ts`) mirrors audits to Vercel Blob in production, the local `.data/` directory in development, `/tmp` as best-effort cache on serverless, with optional Upstash KV replication and a 30-day blob retention sweep.

### Profile-photo storage

The browser crops and JPEG-compresses a 512×512 avatar, then sends the real
`File` as authenticated multipart form data to `POST /api/me/photo`. The route
accepts JPEG, PNG, and WebP magic bytes up to 10 MB, writes the binary to the
private Vercel Blob store, and stores only `photoPath` plus a Rankly avatar URL
in Firestore. `GET /api/profile-photo/[uid]` resolves that server-owned path
only for the authenticated owner and streams the private blob with
`Cache-Control: private, no-store`; browser code uses a bearer-authenticated
fetch and a page-local object URL. No Blob token is sent to the browser, and
provider URLs are never sent through the authenticated private-avatar proxy.

Replacement is transactional in order: upload new blob, merge Firestore
metadata, read it back, then delete the old blob. Failed metadata/read-back
work restores the old pointer and cleans up the new object; an old-blob delete
failure is retained as a `cleanupQueue` task.

Firestore is the canonical Rankly avatar source: only an explicit custom upload
ever surfaces a photo (navbar, mobile menu, account, and onboarding). Identity-
provider (Google) imagery is never stored on new profiles and never rendered —
without a custom upload every surface shows a deterministic initials avatar.
A verified removal records a server-side removal state. Every non-photo state
(loading, token/session failure, non-200, decode failure) renders the same
initials fallback — never a broken icon, blank box, or stale photo.

### UX preference cookie

`rankly_preferences` currently remembers only the selected public Resource
Library category. It is a first-party, client-readable preference cookie with
`Path=/`, `SameSite=Lax`, `Secure` in production, and a 90-day `Max-Age`; it
contains no auth tokens, account identifiers, email addresses, photo URLs, or
report IDs. It is separate from the signed, HttpOnly `rankly_guest` cookie.

### Account deletion grace period

`POST /api/account/delete` schedules a 30-day grace-period deletion — it destroys nothing inline. The account enters `deleting` (product APIs blocked, private reports inaccessible, cancellation available) with server timestamps `deletionRequestedAt` / `deletionScheduledFor`. `POST /api/account/cancel-deletion` restores `active` before the deadline; afterwards only the scheduled cleanup acts. `POST /api/cron/account-cleanup` (`CRON_SECRET` Bearer, bounded batches of 10, idempotent)   permanently deletes the photo blob, owned audits plus their
  certification/directory rows, the Firebase Auth identity, and the profile document. Deletion cleanup also purges certification rows tied to destroyed audits, so no orphaned valid-looking certification survives a legitimate account deletion.

## API reference

All routes live under `src/app/api/`. Auth is enforced server-side against verified Firebase ID tokens.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/audit` | Run a new audit (SSRF-checked, rate-limited) |
| GET | `/api/audit?url=…` | Zero-side-effect reuse check against the domain cooldown; never consumes quota and never reveals another user's private report |
| GET | `/api/audit/[id]` | Fetch a report by `RKL-` code or domain; private reports are owner-only |
| GET | `/api/audit/[id]/pdf` | Complete print-ready audit document export (same authorization as report viewing) |
| POST | `/api/auth/gate` | Guest eligibility gate (sets signed guest cookie) |
| POST | `/api/users/sync` | Sync Firebase Auth user into its Firestore profile |
| GET | `/api/me/profile` | Current user's profile |
| POST / DELETE | `/api/me/photo` | Upload / remove profile photo (Vercel Blob, validated images) |
| GET | `/api/profile-photo/[uid]` | Stream the server-resolved private avatar image |
| GET | `/api/me/reports` | List the current user's reports |
| POST | `/api/me/onboarding-complete` | Mark onboarding complete |
| POST | `/api/account/deactivate` | Deactivate account |
| POST | `/api/account/reactivate` | Reactivate account |
| POST | `/api/account/delete` | Request 30-day grace-period deletion (returns the schedule; destroys nothing inline) |
| POST | `/api/account/cancel-deletion` | Cancel pending deletion before the deadline |
| GET | `/api/account/deletion-status` | Grace-period state for the signed-in user (reachable during grace) |
| POST | `/api/cron/account-cleanup` | Scheduled permanent deletion of grace-elapsed accounts (`CRON_SECRET` Bearer; bounded + idempotent) |
| POST | `/api/audits/link-guest` | Attach prior guest audits to the signed-in account |
| GET | `/api/certificates/[id]` | Fetch a verified certificate (safe public fields) or an indistinguishable 404 |
| GET | `/api/verified` | List Verified Sites directory entries (newest first; safe fields only) |
| GET | `/api/badge/[id].svg` | Live server-verified certification badge SVG (Compact/Standard/Detailed) |
| POST | `/api/contact` | Contact form (Firestore + optional Resend email) |
| GET | `/api/health` | Liveness check |
| GET | `/api/diag/net` | Outbound-connectivity diagnostics, gated by `DIAG_SECRET` |

## Security posture

- **SSRF protection:** strict URL normalization plus a DNS-pinned fetch dispatcher; internal/private/metadata targets are rejected; every redirect hop is re-validated and HTTPS→HTTP downgrades are blocked; response/body reads are bounded (covered by `tests/ssrf.test.ts`).
- **Abuse controls:** layered rate limiting (per-user, per-guest, per-IP daily allowance, hourly windows). Successful same-domain reuse never consumes quota.
- **Firestore rules are deny-by-default:** clients can read only their own profile; every other collection is fully opaque. All authorization happens in API routes against verified tokens; document IDs are not authorization.
- **Private-by-default visibility:** another user's private report is never revealed — existence is indistinguishable from "not found".
- **Guest identity:** signed httpOnly cookies derived from `GUEST_COOKIE_SECRET`.
- **Account lifecycle:** deactivate/reactivate/delete transitions run exclusively in token-verified routes with recent-login enforcement.
- **Browser policy:** per-request CSP nonce with `strict-dynamic` for scripts (issued by `src/proxy.ts`); static hardening headers in `next.config.ts`; `Cross-Origin-Opener-Policy: same-origin-allow-popups` globally for Firebase popup auth compatibility. No ad-provider origins are allowlisted anywhere — Rankly is ad-free (enforced by `tests/ad-free.test.ts`).
- **Secret hygiene:** Firebase Admin credentials are server-only (`server-only` import); the only `NEXT_PUBLIC_*` variables are the public Firebase web config and the support email address.
- **Dependency advisory:** On 2026-08-28, `uuid` is overridden to `^11.1.1` to remediate GHSA-w5hq-g745-h8pq / CVE-2026-41907 in Firebase Admin's optional Cloud Storage dependency path. Keep `npm audit --omit=dev` at zero findings when updating this graph.

See `firestore.rules` and `FIREBASE-SETUP.md` for the full policy.

## Testing

```bash
npm test              # full Vitest test suite (58 files, 648 tests)
npm run lint          # ESLint, 0 errors
npx tsc --noEmit      # strict typecheck, 0 errors
npm run build         # production build
npm audit --omit=dev  # production dependency audit
```

## License

Rankly is proprietary software. Copyright (c) 2026 Yash Shinde · Nyxen. All rights reserved.
Public repository visibility does not grant permission to copy, modify, redistribute, sublicense, or commercially reuse the code without explicit prior written authorization. See [`LICENSE`](LICENSE).

Suites cover the self-audit 100/100 pipeline (`rankly-self-audit`), full PDF content and certification rules, certification eligibility/persistence/verification and verified-sites ordering/privacy/APIs (`certification`, `verified-sites`), SSRF defenses (`ssrf`), anti-abuse/rate limiting (`anti-abuse`), Firestore repository behavior (`firestore-repo`), persistence layers (`persistence`), audit API contracts (`api-audit`, `api-audit-reuse`, `api-validation`), PDF access control (`pdf-auth`), image upload validation, SEO checks, AI fallback, ad-free enforcement (`ad-free`), profile links, resource library, URL normalization, and more. Config: `vitest.config.ts` (`@` alias → `src`, `server-only` stubbed).

## Deployment

1. Import the repo into Vercel and set the environment variables above (Project → Settings → Environment Variables).
2. Deploy Firestore rules:
   ```bash
   npm i -g firebase-tools
   firebase login
   firebase deploy --only firestore:rules
   ```
3. In Firebase console → Authentication → Settings → Authorized domains, add `localhost`, your production domain, and any Vercel preview domains you want sign-in on.
4. `next.config.ts` already externalizes `firebase-admin`, `firebase`, `jose`, `jwks-rsa`, and `undici` (`serverExternalPackages`) — do not remove this; bundling them breaks the serverless runtime. The audit route runs with a 30 s `maxDuration` on Vercel.
5. Check `GET /api/health`, then run a fresh real audit against `https://rankly.nyxen.in/` and verify no production-only failures — the self-audit (100/100/100/100, confidence 100%) is the strongest final verification of scoring and parser changes.

## Further documentation

- [`FIREBASE-SETUP.md`](./FIREBASE-SETUP.md) — Firebase project config, Firestore data model, rules deployment, retention policy
- [`AGENTS.md`](./AGENTS.md) — contributor note: this project uses Next.js 16 with breaking changes vs older releases; consult `node_modules/next/dist/docs/` before writing framework-level code
