# Rankly — Environment Variables Specification

This document provides a comprehensive audit and specification of all environment variables used throughout the Rankly platform.

---

## 1. Variable Classification Matrix

Rankly strictly separates variables into **Client-Side (Public)** and **Server-Side (Private Secrets)**.

| Variable Name | Scope | Security Level | Purpose | Required in Prod |
| :--- | :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Client / Web | Public | Firebase Web SDK API key | Yes |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Client / Web | Public | Firebase Web Auth domain | Yes |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Client / Web | Public | Firebase Web project ID | Yes |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Client / Web | Public | Firebase Storage bucket domain | Yes |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Client / Web | Public | Firebase Cloud Messaging ID | Yes |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Client / Web | Public | Firebase Web application ID | Yes |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Client / Web | Public | Mailto fallback support address | Optional |
| `FIREBASE_PROJECT_ID` | Server only | Secret | Firebase Admin SDK Project ID | Yes |
| `FIREBASE_CLIENT_EMAIL` | Server only | Secret | Service account client email | Yes |
| `FIREBASE_PRIVATE_KEY` | Server only | Critical Secret | Service account RSA private key | Yes |
| `GUEST_COOKIE_SECRET` | Server only | Critical Secret | HMAC signing secret for `rankly_guest` cookie | Yes |
| `BADGE_SIGNING_SECRET` | Server only | Critical Secret | HMAC signing secret for certification SVGs | Yes |
| `CRON_SECRET` | Server only | Critical Secret | Authorization Bearer secret for scheduled jobs | Yes |
| `BLOB_STORE_ID` | Server only | Secret | Vercel Blob store identifier | Optional |
| `BLOB_READ_WRITE_TOKEN` | Server only | Critical Secret | Vercel Blob RW token for user avatars | Yes (for avatars) |
| `GEMINI_API_KEY` | Server only | Secret | Google Gemini generative AI key | Optional |
| `RESEND_API_KEY` | Server only | Secret | Resend API key for contact form delivery | Optional |
| `CONTACT_EMAIL_TO` | Server only | Configuration | Destination recipient for contact submissions | Optional |
| `CONTACT_EMAIL_FROM` | Server only | Configuration | Sender header identity for contact emails | Optional |
| `DIAG_SECRET` | Server only | Secret | Secret gate for `/api/diag/net` endpoint | Optional |
| `RANKLY_COOLDOWN_BYPASS_DOMAINS` | Server only | Configuration | Comma-separated list of cooldown bypass hosts | Development only |

---

## 2. Server-Side Secrets Deep-Dive

### Firebase Admin Credentials
- **`FIREBASE_PROJECT_ID`**: GCP / Firebase project identifier (e.g. `rankly-752d1`).
- **`FIREBASE_CLIENT_EMAIL`**: Service account address (e.g. `firebase-adminsdk-xxxxx@rankly-752d1.iam.gserviceaccount.com`).
- **`FIREBASE_PRIVATE_KEY`**: RSA private key string starting with `-----BEGIN PRIVATE KEY-----\n` and ending with `\n-----END PRIVATE KEY-----\n`.
  > *Formatting Note*: In Vercel or local `.env`, literal newline characters (`\n`) must be preserved as `\n`. Rankly automatically converts escaped newlines into valid line breaks upon initialization.

### Cryptographic HMAC Keys
- **`GUEST_COOKIE_SECRET`**:
  - Used by `src/lib/guest/cookie.ts` to sign and verify tamper-proof guest session cookies.
  - Production requires a 64-character hexadecimal string (generated via `crypto.randomBytes(32).toString('hex')`).
  - Missing secret in production halts guest identity issuance and returns 503.
- **`BADGE_SIGNING_SECRET`**:
  - Used by `src/lib/certification/badge-signature.ts` to generate and verify live cryptographic badge signatures (`RKL-SIG-...`).
  - Production requires a 64-character hexadecimal string.
  - Missing or weak secret causes badge rendering to fail closed with neutral SVG status.
- **`CRON_SECRET`**:
  - Used to authenticate Vercel Cron and administrative endpoints:
    - `GET /api/cron/certification-reconciliation?mode=all`
    - `GET /api/cron/account-cleanup`
    - `GET /api/admin/badge-health?id=...`
  - Validated using constant-time string comparison (`crypto.timingSafeEqual`) to prevent timing side-channel attacks.
  - Missing or invalid credentials result in immediate `404 Not Found` responses to prevent route discovery.

### Blob Storage & Third-Party APIs
- **`BLOB_READ_WRITE_TOKEN`**:
  - Used by `@vercel/blob` in `src/app/api/me/photo/route.ts` to securely upload and replace user profile pictures.
  - Avatars are kept private; requests are validated server-side, and images are served through Rankly's `/api/profile-photo/[uid]` streaming proxy.
- **`GEMINI_API_KEY`**:
  - Used by `@google/genai` to enrich website audits with tailored recommendations.
  - If omitted, Rankly seamlessly falls back to high-fidelity deterministic rule-based analysis without breaking audits.
- **`RESEND_API_KEY`**:
  - Used by `src/app/api/contact/route.ts` to deliver contact inquiries.
  - If omitted or rate-limited, contact submissions gracefully fail closed with informative feedback.

---

## 3. Client-Side Public Variables

Variables prefixed with `NEXT_PUBLIC_` are embedded into client JavaScript bundles at build time:
- `NEXT_PUBLIC_FIREBASE_*`: Firebase Client SDK initialization requires these parameters to connect to Google Identity Platform and Firestore client rules. Firebase security rules enforce authorization; API keys do not grant server administrative access.
- `NEXT_PUBLIC_SUPPORT_EMAIL`: Exposed to provide direct mailto fallback links on help and contact pages.

---

## 4. Environment Verification & Diagnostics

To verify environment configuration without exposing secret values:

1. **Badge System Secret Check**:
   ```bash
   curl -H "Authorization: Bearer <CRON_SECRET>" "https://rankly.nyxen.in/api/admin/badge-health?id=example.com"
   ```
2. **Reconciliation Cron Probe**:
   ```bash
   curl -H "Authorization: Bearer <CRON_SECRET>" "https://rankly.nyxen.in/api/cron/certification-reconciliation?mode=all"
   ```
3. **Account Cleanup Cron Probe**:
   ```bash
   curl -H "Authorization: Bearer <CRON_SECRET>" "https://rankly.nyxen.in/api/cron/account-cleanup"
   ```
