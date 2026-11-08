# Rankly — Security & Secrets Management Runbook

This document details the security model, credential handling standards, rotation procedures, and Git hygiene policies for the Rankly platform.

---

## 1. Secrets Architecture & Boundaries

Rankly maintains strict security boundaries to prevent credential leakage and unauthorized access:

1. **Client vs Server Isolation**:
   - Only variables prefixed with `NEXT_PUBLIC_` may exist in client-side bundles.
   - All administrative actions (Firestore Admin SDK, HMAC signing, Cloud Cron execution, Blob storage mutations) take place strictly on the server (`server-only`).
   - Server-side modules importing `firebase-admin` enforce `import "server-only"` to trigger immediate build errors if accidentally referenced in client bundles.

2. **Timing-Safe Constant-Time Comparison**:
   - All secret-gated endpoints (e.g. `CRON_SECRET` validation on cron routes and admin badge health) use `crypto.timingSafeEqual` with constant-length SHA-256 digests.
   - This completely mitigates timing side-channel attacks attempting to brute-force secret tokens byte-by-byte.

3. **Silent 404 Cloaking for Unauthorized Requests**:
   - Calls to `/api/cron/*` or `/api/admin/*` lacking valid authorization headers return `404 Not Found` rather than `401 Unauthorized` or `403 Forbidden`, effectively hiding administrative route existence from external scanners.

4. **Zero Frontend Trust**:
   - Audit scores, certification eligibility, domain cooldown timers, and badge verification statuses are calculated and signed exclusively on the server.
   - Frontend components never submit scores or certification claims.

---

## 2. Git Hygiene & Commit History Policy

### Policy Guidelines
- **Never Commit Environment Files**: Local `.env`, `.env.local`, `.env.production`, or other `.env.*` files must never be committed to Git.
- **Repository `.gitignore` Rules**:
  ```gitignore
  .env
  .env.*
  !.env.example
  !.env.template
  serviceAccount*.json
  firebase-service-account*.json
  ```
- **Placeholders Only in Documentation**:
  - Sample keys in `.env.example`, `docs/`, and `FIREBASE-SETUP.md` must always use synthetic placeholders (e.g. `AIzaSy...`, `your-project-id`, `generate_a_strong_random_64_hex_value`).

### Git History Audit Record
A comprehensive audit of the entire commit history across all local and remote branches confirms:
- No `.env`, `.env.local`, or live `.env.*` files have ever been committed.
- Only `.env.example` has been tracked across Git revisions, containing only documented dummy placeholders.
- Commit `6ba0872` added sample testing files under `.data/` which contained mock audit scores for `example.com` and zero credentials or API tokens.

---

## 3. Credential Rotation Procedures

If any secret is compromised, suspected of exposure, or due for scheduled compliance rotation, follow these precise rotation procedures:

### A. Firebase Admin Private Key
1. Navigate to **Google Cloud Console** or **Firebase Console** → Project Settings → **Service Accounts**.
2. Select your Firebase Admin Service Account (`firebase-adminsdk@...`).
3. Click **Keys** → **Add Key** → **Create new key (JSON)**.
4. Extract `project_id`, `client_email`, and `private_key` from the downloaded JSON.
5. In **Vercel Dashboard** → Settings → **Environment Variables**:
   - Update `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY`.
   - Ensure the private key retains literal `\n` line delimiters.
6. Trigger a deployment redeploy in Vercel.
7. Verify that live audits and Firestore reads/writes function properly.
8. Delete the old key from the Google Cloud Console.

### B. HMAC Signing Secrets (`GUEST_COOKIE_SECRET` & `BADGE_SIGNING_SECRET`)
1. Generate new 64-character cryptographic hex strings:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Update the environment variable in the Vercel Dashboard.
3. Redeploy the application.
4. *Impact*:
   - Rotating `GUEST_COOKIE_SECRET` will invalidate existing unsigned guest browser sessions (guests will receive a new guest cookie on their next visit).
   - Rotating `BADGE_SIGNING_SECRET` invalidates previous badge SVG HMAC signatures. Live verification resolvers verify against current keys; canonical certificates remain intact in Firestore.

### C. Vercel Cron Secret (`CRON_SECRET`)
1. Generate a new 64-character random hex string.
2. Update `CRON_SECRET` in Vercel Environment Variables.
3. Redeploy the application.
4. If invoking crons externally or monitoring via uptime bots, update the `Authorization: Bearer <NEW_CRON_SECRET>` header in your monitoring tools.

### D. Third-Party API Keys (Gemini, Resend, Vercel Blob)
- **Google Gemini**: Regenerate key in Google AI Studio / GCP Console, update `GEMINI_API_KEY` in Vercel, and redeploy.
- **Resend**: Generate a new API key in the Resend dashboard, update `RESEND_API_KEY`, and delete the previous key.
- **Vercel Blob**: Regenerate the read/write token in Vercel Storage settings, update `BLOB_READ_WRITE_TOKEN`, and redeploy.

---

## 4. SSRF & Ingress Protection

Rankly scans external URLs on behalf of users. Ingress SSRF protection is strictly enforced:
- `src/lib/security/ssrf.ts` parses and resolves targets before fetching.
- Private RFC 1918 IPv4 ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), loopback (`127.0.0.0/8`, `::1`), link-local (`169.254.0.0/16`), and carrier-grade NAT blocks are rejected with immediate 400 Bad Request responses.
- Content size is bounded with streaming abort controllers to prevent resource exhaustion attacks.
