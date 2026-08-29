# Rankly — Search & AI Visibility Intelligence

Rankly audits any public URL and scores its discoverability across three pillars:

- **SEO** — classic search-engine optimization (technical, on-page, content, social)
- **AEO** — Answer Engine Optimization (featured-snippet / answer-box readiness)
- **GEO** — Generative Engine Optimization (citation-readiness for AI assistants)

Each audit produces a shareable report (`/audit/RKL-XXXX…`) with per-check findings, category and pillar scores, a visibility radar, and prioritized recommendations (AI-generated via Google Gemini with a deterministic fallback). Reports can be exported as PDF.

> 📖 **Full Technical Documentation**: See [`docs/SYSTEM_DOCUMENTATION.md`](docs/SYSTEM_DOCUMENTATION.md) for the complete architecture specification, rate limiting tables, Firestore schema, SSRF rules, and API reference.

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack dev server) |
| UI | React 19, Tailwind CSS v4, Framer Motion, lucide-react |
| Language | TypeScript 5 |
| HTML parsing | cheerio |
| AI | `@google/genai` (Gemini, server-side only) |
| Backend | Firebase Authentication + Cloud Firestore (`firebase`, `firebase-admin`) |
| Storage | Vercel Blob (profile photos, legacy audit blobs), optional Upstash KV replication |
| HTTP fetching | undici (DNS-pinned SSRF-safe dispatcher) |
| Testing | Vitest |
| Linting | ESLint 9 + eslint-config-next |

Requires **Node.js >= 20.9**.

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
| `RANKLY_COOLDOWN_BYPASS_DOMAINS` | Optional, server only | Comma-separated exact hostnames owned by Rankly that may start a new audit within the 7-day domain cooldown. Internal/testing use only; it must never use a `NEXT_PUBLIC_` prefix. An unset value means no bypass. This affects neither authentication, SSRF validation, guest limits, nor UID/IP/distributed rate limits. |
| `GEMINI_API_KEY` | Optional | Enables AI recommendations; the engine falls back to deterministic output without it |
| `BLOB_READ_WRITE_TOKEN` (+ `BLOB_STORE_ID`) | Required for profile photos | Server-only Vercel Blob credentials for Rankly's private avatar store. Configure the exact token name in every Vercel environment serving `/api/me/photo`; without it the endpoint returns `503 PHOTO_STORAGE_UNAVAILABLE`. Never expose either value with `NEXT_PUBLIC_`. |
| `RESEND_API_KEY`, `CONTACT_EMAIL_TO`, `CONTACT_EMAIL_FROM` | Optional | Contact-form delivery. Without Firestore AND Resend the endpoint reports `DELIVERY_UNAVAILABLE` rather than storing PII publicly. |
| `DIAG_SECRET` | Optional | Gates `GET /api/diag/net`; requests need an `x-diag-key` header match or receive an indistinguishable 404. Leave unset to keep the endpoint locked. |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_*`) | Optional | Extra KV replication layer for audits/cooldowns |
| `STORAGE_PATH` | Optional | Overrides the local storage directory (dev only) |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Optional | Support address shown on the contact page |

If any real key was ever committed or shared, rotate it (Firebase console → Service accounts → new private key; Google AI Studio → recreate API key).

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

## Persistence model

- **Source of truth:** Cloud Firestore collections (Admin SDK writes only):
  - `users/{uid}` — profile, onboarding state, account lifecycle fields
  - `audits/{auditId}` — full report, index card, ownership, visibility (`public`/`private`); guest docs carry a 7-day expiry
  - `domains/{hostname}` — 7-day audit cooldown source of truth
  - `guests/{guestId}` — guest free-analysis consumption flag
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

Firestore is the canonical Rankly avatar source: a custom private avatar wins
over Firebase Auth provider metadata everywhere (navbar, mobile menu, account,
and onboarding). A provider image is stored only on first profile creation as
an initial fallback. A verified removal records a server-side removal state, so
the provider image is not silently restored on later sign-ins or syncs.

### UX preference cookie

`rankly_preferences` currently remembers only the selected public Resource
Library category. It is a first-party, client-readable preference cookie with
`Path=/`, `SameSite=Lax`, `Secure` in production, and a 90-day `Max-Age`; it
contains no auth tokens, account identifiers, email addresses, photo URLs, or
report IDs. It is separate from the signed, HttpOnly `rankly_guest` cookie.

## API reference

All routes live under `src/app/api/`. Auth is enforced server-side against verified Firebase ID tokens.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/audit` | Run a new audit (SSRF-checked, rate-limited) |
| GET | `/api/audit?url=…` | Zero-side-effect reuse check against the domain cooldown; never consumes quota and never reveals another user's private report |
| GET | `/api/audit/[id]` | Fetch a report by `RKL-` code or domain; private reports are owner-only |
| GET | `/api/audit/[id]/pdf` | PDF export of a report |
| POST | `/api/auth/gate` | Guest eligibility gate (sets signed guest cookie) |
| POST | `/api/users/sync` | Sync Firebase Auth user into its Firestore profile |
| GET | `/api/me/profile` | Current user's profile |
| POST / DELETE | `/api/me/photo` | Upload / remove profile photo (Vercel Blob, validated images) |
| GET | `/api/profile-photo/[uid]` | Stream the server-resolved private avatar image |
| GET | `/api/me/reports` | List the current user's reports |
| POST | `/api/me/onboarding-complete` | Mark onboarding complete |
| POST | `/api/account/deactivate` | Deactivate account |
| POST | `/api/account/reactivate` | Reactivate account |
| POST | `/api/account/delete` | Delete account (recent-login enforced) |
| POST | `/api/audits/link-guest` | Attach prior guest audits to the signed-in account |
| POST | `/api/contact` | Contact form (Firestore + optional Resend email) |
| GET | `/api/health` | Liveness check |
| GET | `/api/diag/net` | Outbound-connectivity diagnostics, gated by `DIAG_SECRET` |

## Security posture

- **SSRF protection:** strict URL normalization plus a DNS-pinned fetch dispatcher; internal/private targets are rejected (covered by `tests/ssrf.test.ts`).
- **Abuse controls:** layered rate limiting (per-user, per-guest, per-IP daily allowance, hourly windows). Successful same-domain reuse never consumes quota.
- **Firestore rules are deny-by-default:** clients can read only their own profile; every other collection is fully opaque. All authorization happens in API routes against verified tokens; document IDs are not authorization.
- **Private-by-default visibility:** another user's private report is never revealed — existence is indistinguishable from "not found".
- **Guest identity:** signed httpOnly cookies derived from `GUEST_COOKIE_SECRET`.
- **Account lifecycle:** deactivate/reactivate/delete transitions run exclusively in token-verified routes with recent-login enforcement.
- **Headers:** `Cross-Origin-Opener-Policy: same-origin-allow-popups` globally for Firebase popup auth compatibility.
- **Dependency advisory:** On 2026-08-28, `uuid` is overridden to `^11.1.1` to remediate GHSA-w5hq-g745-h8pq / CVE-2026-41907 in Firebase Admin's optional Cloud Storage dependency path. Keep `npm audit --omit=dev` at zero findings when updating this graph.

See `firestore.rules` and `FIREBASE-SETUP.md` for the full policy.

## Testing

```bash
npm test
```

Suites cover SSRF defenses (`ssrf`), anti-abuse/rate limiting (`anti-abuse`), Firestore repository behavior (`firestore-repo`), persistence layers (`persistence`), audit API contracts (`api-audit`, `api-audit-reuse`, `api-validation`), PDF access control (`pdf-auth`), image upload validation, SEO checks, AI fallback, profile links, resource library, URL normalization, and more. Config: `vitest.config.ts` (`@` alias → `src`, `server-only` stubbed).

## Deployment

1. Import the repo into Vercel and set the environment variables above (Project → Settings → Environment Variables).
2. Deploy Firestore rules:
   ```bash
   npm i -g firebase-tools
   firebase login
   firebase deploy --only firestore:rules
   ```
3. In Firebase console → Authentication → Settings → Authorized domains, add `localhost`, your production domain, and any Vercel preview domains you want sign-in on.
4. `next.config.ts` already externalizes `firebase-admin`, `jose`, `jwks-rsa`, and `undici` (`serverExternalPackages`) — do not remove this; bundling them breaks the serverless runtime. The audit route runs with a 30 s `maxDuration` on Vercel.

## Further documentation

- [`FIREBASE-SETUP.md`](./FIREBASE-SETUP.md) — Firebase project config, Firestore data model, rules deployment, retention policy
- [`AGENTS.md`](./AGENTS.md) — contributor note: this project uses Next.js 16 with breaking changes vs older releases; consult `node_modules/next/dist/docs/` before writing framework-level code
