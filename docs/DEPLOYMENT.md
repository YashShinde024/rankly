# Rankly — Deployment & Operations Runbook

This guide outlines requirements, configurations, and verification steps for deploying Rankly to **Vercel** with **Google Cloud Firestore**.

---

## 1. Environment Variable Reference

For complete specifications, variable classification, and rotation instructions, see:
- 📖 [Environment Variables Specification](ENVIRONMENT_VARIABLES.md)
- 🔐 [Security & Secrets Management Runbook](SECURITY_AND_SECRETS.md)

Set these variables in the **Vercel Dashboard → Project Settings → Environment Variables**:

### Server Secrets (Never expose with `NEXT_PUBLIC_`)
```bash
# Firebase Admin SDK (Authentication & Firestore)
FIREBASE_PROJECT_ID="your-project-id"
FIREBASE_CLIENT_EMAIL="firebase-adminsdk@your-project-id.iam.gserviceaccount.com"
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# Core Operational Secrets (Generate 64-char hex strings)
GUEST_COOKIE_SECRET="generate_a_strong_random_64_hex_value"
BADGE_SIGNING_SECRET="generate_a_strong_random_64_hex_value"
CRON_SECRET="generate_a_strong_random_64_hex_value"

# AI Advisory Engine (Optional)
GEMINI_API_KEY="your_google_gemini_api_key"

# Vercel Blob Storage (User Avatars)
BLOB_READ_WRITE_TOKEN="vercel_blob_rw_..."
```

### Client Variables (Public by design)
```bash
NEXT_PUBLIC_FIREBASE_API_KEY="AIzaSy..."
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="rankly-752d1.firebaseapp.com"
NEXT_PUBLIC_FIREBASE_PROJECT_ID="your-project-id"
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="your-project.firebasestorage.app"
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="..."
NEXT_PUBLIC_FIREBASE_APP_ID="1:...:web:..."
```

---

## 2. Vercel Cron Configuration & Failure Recovery

Configure recurring jobs in `vercel.json`:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "crons": [
    {
      "path": "/api/cron/certification-reconciliation?mode=all",
      "schedule": "0 2 * * *"
    },
    {
      "path": "/api/cron/account-cleanup",
      "schedule": "0 3 * * *"
    }
  ]
}
```

> [!NOTE]
> **Vercel Hobby Plan vs Pro Scheduler**:
> Vercel Hobby limits cron jobs to daily frequency (maximum once per 24 hours). Setting `0 */2 * * *` will trigger deployment rejection: `Hobby accounts are limited to daily cron jobs`.
> The repository `vercel.json` configures daily schedules (`0 2 * * *` for reconciliation, `0 3 * * *` for account cleanup).
> For teams requiring sub-daily (e.g. 2-hourly) reconciliation on Hobby, configure an external runner (GitHub Actions scheduled workflow or Cron-job.org) targeting `GET https://rankly.nyxen.in/api/cron/certification-reconciliation?mode=all` with `Authorization: Bearer <CRON_SECRET>`. On Vercel Pro, `0 */2 * * *` can be restored directly.

### Important Cron Operational Behaviors:
- **Invocation Method**: Vercel Cron triggers schedules via HTTP `GET`. Both `/api/cron/account-cleanup` and `/api/cron/certification-reconciliation` implement dual `GET` and `POST` handlers delegating to the same authenticated execution logic.
- **No Automatic Retry by Vercel**: Vercel Cron does **not** automatically retry failed requests. If an invocation returns non-200 or times out, Vercel will simply wait until the next scheduled interval.
- **Internal Recovery & Idempotency**:
  - Certification reconciliation records transient failures in `certificationReconciliationQueue`, processing up to 5 attempts with 5-minute lease isolation (`MAX_CERTIFICATION_RETRY_ATTEMPTS = 5`, `CERTIFICATION_RETRY_LEASE_MS = 300_000`).
  - Account cleanup processes bounded batches of 10 accounts (`MAX_ACCOUNTS = 10`), retaining incomplete deletions in Firestore until the next invocation.
- **Redeployment Requirement**: Modifying `CRON_SECRET` in the Vercel Dashboard requires a redeployment for running serverless functions and edge middleware to pick up the updated environment variable.

---

## 3. Pre-Deployment Verification Checklist

Execute these checks before triggering production deployments:

```bash
# 1. Clean installation
npm ci

# 2. Type verification
npx tsc --noEmit

# 3. Static analysis & linting
npm run lint

# 4. Automated test suite (all 640+ tests must pass)
npm test

# 5. Production build test
npm run build
```

---

## 4. Post-Deployment Smoke Tests

1. **Audit Engine**: Visit `/website-analyzer` and audit a public URL (e.g. `https://example.com`). Confirm scores, charts, and recommendations load properly.
2. **Adsterra Delivery**: Confirm ad slots render with correct publisher dimensions on `/` and `/blog`.
3. **Badge Endpoint**: Verify live SVG rendering:
   ```bash
   curl -I https://rankly.nyxen.in/api/badge/example.com.svg
   ```
4. **Certificate Verification**: Check verification API response:
   ```bash
   curl https://rankly.nyxen.in/api/certificates/example.com
   ```
5. **Operator Health Check**:
   ```bash
   curl -H "Authorization: Bearer <CRON_SECRET>" "https://rankly.nyxen.in/api/admin/badge-health?id=example.com"
   ```

