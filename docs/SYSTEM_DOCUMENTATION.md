# Rankly — Comprehensive System Documentation & Technical Specification

> **Version**: 1.0.0  
> **Production Target**: `https://rankly.nyxen.in`  
> **Maintainer / Studio**: Nyxen Studio (`https://nyxen.in`)  
> **Lead Engineer**: Yash Shinde  
> **Last Updated**: September 2026  

---

## Table of Contents

1. [System Overview & Mission](#1-system-overview--mission)
2. [Technology Stack & Infrastructure](#2-technology-stack--infrastructure)
3. [Audit Engine & Visibility Pillars](#3-audit-engine--visibility-pillars)
4. [Rate Limiting, Quotas & Abuse Prevention](#4-rate-limiting-quotas--abuse-prevention)
5. [SSRF & Network Security Architecture](#5-ssrf--network-security-architecture)
6. [Data Model & Firestore Schema](#6-data-model--firestore-schema)
7. [Authentication, Guest Lifecycle & Account Management](#7-authentication-guest-lifecycle--account-management)
8. [Search Growth, Routing & Content Graph](#8-search-growth-routing--content-graph)
9. [Complete API Reference](#9-complete-api-reference)
10. [Development, Testing & Deployment](#10-development-testing--deployment)
11. [Curated Free Resource Library Architecture](#11-curated-free-resource-library-architecture)
12. [Rankly Self-Audit & Entity Schema](#12-rankly-self-audit--entity-schema)
13. [PDF Audit Document](#13-pdf-audit-document)
14. [Rankly Certification](#14-rankly-certification)

---

## 1. System Overview & Mission

**Rankly** is an automated website intelligence and audit platform engineered for modern web discoverability across three distinct paradigms:

- **SEO (Search Engine Optimization)**: Classical search crawlability, indexing signals, HTML metadata, heading topology, image attributes, internal/external link graphs, performance timings (TTFB), and social Open Graph tags.
- **AEO (Answer Engine Optimization)**: Zero-click and direct answer readiness, question-oriented subheadings paired with concise 40–60 word answer summaries, and structured `FAQPage` Schema.org data.
- **GEO (Generative Engine Optimization)**: Knowledge graph representation, entity clarity (`Organization`, `WebSite`, `sameAs` corroboration), quotable factual statements, data tables, and citation readiness for LLM RAG pipelines (ChatGPT, Gemini, Claude, Perplexity).

Rankly enforces strict deterministic scoring rules, immutable evidence-based findings, and zero false claims or guaranteed ranking promises.

---

## 2. Technology Stack & Infrastructure

| Layer | Component | Notes |
| :--- | :--- | :--- |
| **Framework** | Next.js 16.3.4 (App Router) | Turbopack compilation, React 19 Server & Client Components |
| **Styling** | Tailwind CSS v4 | Custom design system, spectral gradients (`#2563EB → #8B5CF6 → #EC4899`) |
| **Icons & Motion** | `lucide-react`, `framer-motion` | Micro-interactions with `@media (prefers-reduced-motion)` fallbacks |
| **Parsing** | `cheerio`, `undici` | High-throughput server-side DOM parsing and DNS-pinned HTTP clients |
| **AI / LLM** | `@google/genai` (Google Gemini) | Generates prioritized remediation advice; deterministic fallback on missing key |
| **Database & Auth** | Google Cloud Firestore, Firebase Auth | Multi-tenant auth, atomic transactions, 7-day cooldowns, distributed rate limiters |
| **Blob Storage** | `@vercel/blob` | Scalable profile avatar storage and durable audit snapshots |
| **Testing** | Vitest | Unit, integration, and API contract test suites (45 files, 410 tests) |
| **Type System** | TypeScript 5 | Strict mode enabled, zero `any` leaks |

Dependency security: `package.json` overrides transitive `uuid` to `^11.1.1`. This remediates GHSA-w5hq-g745-h8pq / CVE-2026-41907 in the Firebase Admin → Cloud Storage HTTP dependency path (checked 2026-08-28). The affected libraries use UUID v4 boundaries; no application code imports UUID or uses v3/v5/v6.

---

## 3. Audit Engine & Visibility Pillars

### 3.1 Pipeline Flow
```
User / API Input (URL)
   │
   ▼
1. Validation & SSRF Check ────► Reject Private IPs, Cloud Metadata, Malformed URLs
   │
   ▼
2. Rate Limit Previews ────────► Non-consuming distributed peek (429 if exceeded)
   │
   ▼
3. 7-Day Domain Cooldown ──────► Return existing audit if within 7 days (zero re-crawl)
   │
   ▼
4. Atomic Rate Reservation ────► Multi-window distributed atomic write with rollback
   │
   ▼
5. Safe HTTP Fetch ────────────► Custom DNS-pinned undici dispatcher (max 2.5MB, 10s header deadline + bounded body read, 5-redirect budget)
   │
   ▼
6. Cheerio DOM Parser ─────────► Extract metadata, headings, images, links, JSON-LD schema
   │
   ▼
7. Deterministic Check Rules ──► 40 deterministic checks across SEO, AEO, and GEO
   │
   ▼
8. Scorer & AI Remediation ────► Deterministic pillar weights + Gemini recommendations
   │
   ▼
9. Persistence & Indexing ─────► Save audit to Firestore / Blob; update domain cooldown
```

### 3.2 Visibility Pillars & Checks

1. **SEO Pillar (Classic Search)**:
   - **Technical**: HTTP status code 200, response headers, canonical consistency, robots.txt directives, sitemap discovery, SSL/HTTPS enforcement, mobile viewport meta.
   - **On-Page & Content**: Title tag (pass 30–65 chars; 50–60 ideal), meta description (pass 80–165 chars; 120–160 optimal), single H1 tag, logical heading hierarchy (H1 → H2 → H3), word count, image `alt` coverage and dimension attributes.
   - **Links & Social**: Internal vs external link graphs (page-level signals), anchor completeness and descriptiveness, Open Graph tags (`og:title`, `og:description`, `og:image`, `og:url`), Twitter card metadata.

2. **AEO Pillar (Answer Engines)**:
   - **Question Subheadings**: Identifies question-formatted H2/H3 elements (`what`, `why`, `how`, `when`, `where`, `can`, `is`, `does`).
   - **Direct Answer Proximity**: Evaluates whether an immediate concise summary paragraph (40–60 words) follows the question heading.
   - **Structured Q&A**: Detects valid Schema.org `FAQPage` or `QAPage` JSON-LD blocks.

3. **GEO Pillar (Generative Search & LLMs)**:
   - **Entity Identity**: Validates Schema.org `Organization` or `WebSite` JSON-LD blocks with `name`, `url`, and official profile links (`sameAs`).
   - **Knowledge Graph Clarity**: Detects unambiguous brand and product definitions.
   - **Citable Context**: Analyzes presence of structured data tables (`<table>`), statistics, and clear factual statements.

### 3.3 Scoring & Evidence Matrix
- Every finding yields:
  - `status`: `pass` | `warning` | `error`
  - `severity`: `critical` | `high` | `medium` | `low` | `info`
  - `impact`: `high` | `medium` | `low`
  - `effort`: `low` | `medium` | `high`
  - `expected`: Explicit expected technical state
  - `actual` / `value`: Measurable detected observation
  - `recommendation`: Actionable remediation instructions

### 3.4 Scoring Model (Weights & Rubric)

Implemented in `src/lib/seo/scorer.ts` — the single authoritative implementation
for every scoring stage (no duplicated score math lives in reports, UI, PDF,
milestones, APIs, or AI interpretation):

```
overallScore = min(round(SEO_final × 0.5 + AEO_final × 0.25 + GEO_final × 0.25), overall gates…)
```

Each pillar final is `min(raw, pillar ceilings…)`; the overall weighted value
is then capped by overall-level gates only (foundational failure → 48,
unresolved critical → 72, unresolved high-severity → 82, any non-passed
check → 97, near-perfect guard → 98). Overall gates are recorded under pillar
`"Overall"` — never under a pillar name — so weighted math and gate caps stay
distinguishable in every consumer. Ceilings are never deductions: deductions
explain points missing from raw; ceilings cap afterwards. The canonical
`scoreAccounting` object (raw → unearned → ceilings/gates → final, per pillar
plus overall) is persisted on every report and rendered verbatim.

| Pillar | Weight | Sub-scores (max) |
| :--- | :--- | :--- |
| SEO | 50% | Technical Foundation 22 · Metadata & On-page 24 · Content Depth & Schema 16 · Links & Images 12 · Indexability & Crawl 9 · Social & Sharing Cards 17 (sums to 100) |
| AEO | 25% | Question Coverage 22 · Answerability 30 · Answer Completeness 12 · FAQ Pattern 12 · Schema Consistency 9 · Answer Depth 15 (sums to 100) |
| GEO | 25% | Entity Schema Graph 24 · Entity Corroboration 18 · Entity Graph Depth 12 · Semantic Hierarchy 16 · Attribution & Provenance 15 · Identity Consistency 15 (sums to 100) |

Rules the scorer enforces:

- Each sub-score is earned through a fixed pass/warning/error rubric per check ID. Weights and rubrics are the documented contract.
- Missing or unverifiable evidence earns **zero** points — it is never treated as a pass (`NOT VERIFIED` signals are excluded from scoring and surfaced separately).
- Foundational failures (noindex, cross-host canonical, insecure transport, server errors, missing answer structure, unresolved entity identity) apply deterministic score ceilings (`scoreCeilings`), and a global structural-failure gate caps critically broken pages.
- The scorer must never be weakened — weights lowered, deductions reduced, failures converted to warnings, or domain-specific exceptions added — to improve any site's score, including Rankly's own (see §12).

---

## 4. Rate Limiting, Quotas & Abuse Prevention

Rankly implements a **two-tier rate limiting architecture**:
1. **Tier 1 (In-Memory Pre-filter)**: Instant rejection of high-frequency flood traffic per container instance.
2. **Tier 2 (Distributed Firestore Bucket)**: Authoritative distributed rate limiting across all serverless instances with sliding window counters.

### 4.1 Global Rate Limits Table

| Endpoint / Action | Scope / Key | Limit | Window | Error Code | Failure Policy |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`POST /api/audit`** (Signed-in) | `audit-uid:<uid>` | **5 audits** | 1 Hour (60m) | `RATE_LIMITED` (429) | Fail Closed |
| **`POST /api/audit`** (Signed-in IP) | `audit-ip:<ip>` | **10 audits** | 1 Hour (60m) | `RATE_LIMITED` (429) | Fail Closed |
| **`POST /api/audit`** (Signed-in Pacing) | `audit-pacing-uid:<uid>` | **1 audit** | 2 Minutes | `RATE_LIMITED` (429) | Fail Closed |
| **`POST /api/audit`** (Guest IP) | `audit-ip:<ip>` | **2 audits** | 1 Hour (60m) | `RATE_LIMITED` (429) | Fail Closed |
| **`POST /api/audit`** (Guest Daily) | `guest-audit-ip:<ip>` | **2 audits** | 24 Hours | `RATE_LIMITED` (429) | Fail Closed |
| **`POST /api/audit`** (Guest Pacing) | `audit-pacing-ip:<ip>` | **1 audit** | 2 Minutes | `RATE_LIMITED` (429) | Fail Closed |
| **Guest Profile Lifetime** | `guests/{guestId}` | **3 audits** | Lifetime | `GUEST_LIMIT_REACHED` (403) | Require Signup |
| **Gemini AI Safety Cap (Hour)** | `gemini-app-hour:global` | **5 calls** | 1 Hour (60m) | Graceful Deterministic Fallback | Fail Open (AI) |
| **Gemini AI Safety Cap (Day)** | `gemini-app-day:global` | **50 calls** | 24 Hours | Graceful Deterministic Fallback | Fail Open (AI) |
| **Domain Cooldown** | `domains/{hostname}` | **1 crawl** | 7 Days (168h) | Returns Cached Audit (200) | Reuse report (0 quota) |
| **Auth: Login** | `auth:<ip>:login:<sha256>` | **8 attempts** | 15 Minutes | `RATE_LIMITED` (429) | Fail Closed (Prod) |
| **Auth: Login (IP)** | `auth-ip:<ip>:login` | **40 attempts** | 1 Hour | `RATE_LIMITED` (429) | Fail Closed (Prod) |
| **Auth: Signup** | `auth:<ip>:signup:<sha256>` | **4 attempts** | 1 Hour | `RATE_LIMITED` (429) | Fail Closed (Prod) |
| **Auth: Signup (IP)** | `auth-ip:<ip>:signup` | **10 attempts** | 1 Hour | `RATE_LIMITED` (429) | Fail Closed (Prod) |
| **Auth: Password Reset** | `auth:<ip>:reset:<sha256>` | **3 attempts** | 1 Hour | `RATE_LIMITED` (429) | Fail Closed (Prod) |
| **Auth: Password Reset (IP)** | `auth-ip:<ip>:reset` | **8 attempts** | 1 Hour | `RATE_LIMITED` (429) | Fail Closed (Prod) |
| **Auth: Resend Verification** | `auth:<ip>:verifyResend:<sha256>` | **5 attempts** | 1 Hour | `RATE_LIMITED` (429) | Fail Closed (Prod) |
| **Account Deactivate** | `acct-deactivate:<uid>` | **3 attempts** | 1 Hour | `RATE_LIMITED` (429) | Fail Closed (503) |
| **Account Delete** | `acct-delete:<uid>` | **3 attempts** | 24 Hours | `RATE_LIMITED` (429) | Fail Closed (503) |
| **Account Reactivate** | `acct-reactivate:<uid>` | **5 attempts** | 1 Hour | `RATE_LIMITED` (429) | Fail Closed (503) |
| **Contact / Support (Primary)** | Client Mailto Flow | Unlimited | Client-side | N/A | Opens mail client / copy email |

### 4.2 Rate Limit Reservation & Rollback Protocol
To protect user quota against failures that occur *after* rate checks:
1. **Peek Phase (`peekRateLimit`)**: Non-consuming check. If limits are exceeded, responds with `429` immediately without burning quota.
2. **Domain & Guest Validation**: Checks 7-day domain reuse or guest lifetime cap.
3. **Atomic Reservation (`reserveRateLimits`)**: Atomically increments all active windows. If any window fails, all previously incremented windows in the reservation are refunded via `refundRateLimit`.
4. **Post-Fetch Rollback**: If a target URL encounters fatal DNS failure, SSRF rejection, or fetch timeout, quota is automatically rolled back.

---

### 4.3 Internal domain cooldown bypass

`RANKLY_COOLDOWN_BYPASS_DOMAINS` is an optional, server-only comma-separated
allowlist for Rankly-controlled properties used in development and testing. It
matches normalized lowercase hostnames exactly and ignores one trailing dot;
there is no prefix, suffix, wildcard, or client-controlled matching. Thus an
entry for `nyxen.in` does not also allow `www.nyxen.in` or
`nyxen.in.evil.example`.

The setting changes only the completed-report portion of the 7-day domain
reuse window. Firestore is still read first and its domain transaction remains
the concurrency lock. A bypassed request remains a normal new audit and still
requires authentication where applicable, consumes guest and UID/IP/distributed
rate-limit quota, passes SSRF checks, runs deterministic analysis before any
Gemini work, and persists normally. If Firestore cannot provide authoritative
domain state, a bypassed request fails closed. Unset is an empty allowlist.

## 5. SSRF & Network Security Architecture

Rankly implements zero-trust outbound fetching:
1. **Protocol Restriction**: Only `http:` and `https:` protocols are accepted.
2. **Hostname Validation**: Rejects `localhost`, `.local`, `.internal`, `.arpa`, and plain IP addresses.
3. **DNS-Pinning & IP Inspection**: Resolves target hostnames before socket connection. If resolved IP matches:
   - Private IPv4 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `127.0.0.0/8`, `0.0.0.0/8`)
   - Cloud Instance Metadata (`169.254.169.254`, `fd00:ec2::/32`)
   - Private/Link-Local IPv6 (`::1`, `fc00::/7`, `fe80::/10`)
   → The connection is terminated with `400 SSRF_BLOCKED`.
4. **Redirect Budget**: Max 5 redirects; each intermediate hop is re-validated against the SSRF filter.
5. **Payload Caps**:
   - Outbound HTML response: Max **2.5 MB** (stream truncated).
   - Inbound JSON API payload: Max **16 KB**.
   - Profile photo upload: Max **10 MB**.

---

## 6. Data Model & Firestore Schema

```
firestore/
├── audits/
│   └── {auditId}                  # Document ID: "RKL-" + 12 hex chars
│       ├── id: string
│       ├── url: string
│       ├── domain: string         # Canonical normalized hostname
│       ├── score: number          # 0 - 100 overall score
│       ├── scores: { seo, aeo, geo }
│       ├── checks: AuditCheck[]
│       ├── ownerUid: string | null
│       ├── guestId: string | null
│       ├── createdAt: Timestamp
│       └── expiresAt: Timestamp   # 30-day retention index
│
├── users/
│   └── {uid}                      # Firebase Auth UID
│       ├── uid: string
│       ├── email: string
│       ├── displayName: string | null
│       ├── photoURL: string | null
│       ├── photoPath: string | null
│       ├── status: "active" | "deactivated"
│       ├── links: Array<{ id, title, url }>
│       ├── createdAt: Timestamp
│       └── updatedAt: Timestamp
│
├── domains/
│   └── {canonicalHostname}       # e.g., "example.com"
│       ├── hostname: string
│       ├── latestAuditId: string
│       ├── lastAuditAt: Timestamp
│       └── nextAllowedAt: Timestamp # 7 days after lastAuditAt
│
├── guests/
│   └── {guestId}                  # Signed guest cookie ID
│       ├── guestId: string
│       ├── auditCount: number     # Max 3 audits
│       ├── auditIds: string[]
│       └── createdAt: Timestamp
│
├── certifications/
│   └── {auditId}                  # One record per QUALIFYING public audit
│       ├── domain, auditId, overallScore, seoScore, aeoScore, geoScore
│       ├── confidencePercent, certifiedAt, auditCreatedAt, updatedAt
│       └── status: "certified" | "superseded", verificationVersion: "3"
│
├── leaderboard/
│   └── {domain}                   # ONE canonical row per certified domain
│       ├── domain, auditId, scores, confidencePercent
│       ├── certifiedAt, auditCreatedAt, updatedAt
  │       └── status: "certified", verificationVersion: "3"
│
└── rate_limits/
    └── {rateKey}                  # e.g., "audit-uid:abc", "auth-ip:1.2.3.4"
        ├── count: number
        ├── windowStart: Timestamp
        └── expiresAt: Timestamp
```

---

## 7. Authentication, Guest Lifecycle & Account Management

### 7.1 Guest Experience
- First-time visitors receive an httpOnly signed cookie (`GUEST_COOKIE_SECRET`).
- Guests can run up to **3 lifetime audits** without creating an account.
- When a guest signs up or logs in, any existing guest audits in their current session are automatically claimed into their user profile via `POST /api/audits/link-guest`.
- Authenticated audits remain private by default. Private audits never create certification state, resolve through public certificate/badge routes, or appear in Verified Sites; guest audits are public and temporary unless linked to an account.

### 7.2 Account Lifecycle
- **Deactivation (`POST /api/account/deactivate`)**: Marks user profile as `deactivated`. Blocks subsequent audit generation while keeping audit history preserved.
- **Reactivation (`POST /api/account/reactivate`)**: Allows deactivated users to self-reactivate upon sign-in.
- **Deletion request (`POST /api/account/delete`)**: Schedules a **30-day grace-period deletion** — destroys nothing inline. Sets `accountStatus: "deleting"` with server timestamps `deletionRequestedAt` + `deletionScheduledFor` (≈ +30 days). During grace, all product APIs stay blocked, private reports stay inaccessible, and no new data can be created — but cancellation stays available. Repeating the request returns the existing schedule (idempotent).
- **Deletion cancellation (`POST /api/account/cancel-deletion`)**: Before the deadline only (server-time check in-transaction; verified token + recent auth). Restores `active`, clears the schedule, stamps `deletionCancelledAt`. After the deadline it fails with `DELETION_WINDOW_EXPIRED`.
- **Deletion status (`GET /api/account/deletion-status`)**: Reachable during grace (all other product APIs stay blocked) so users can see their scheduled date and cancel. Serves lifecycle state only.
- **Scheduled cleanup (`POST /api/cron/account-cleanup`)**: The real server-side half of the grace machine — no frontend countdown. Protected by `CRON_SECRET` (Bearer; wrong secrets get an indistinguishable 404; unconfigured secret fails closed 503). Queries `users` with `accountStatus == "deleting"` and `deletionScheduledFor <= now`, then per account (bounded batches of 10/invocation): photo-blob removal (failures → recoverable `cleanupQueue` tasks), bounded owned-audit deletion with incremental            certification/directory purge, Firebase Auth identity removal, profile document removal. Fully idempotent; one account's failure never aborts the batch.

---

## 8. Search Growth, Routing & Content Graph

### 8.1 Search-Intent Landing Pages
Rankly provides 8 distinct, content-rich landing pages targeting specific search intents without keyword cannibalization:
- `/website-analyzer`: `Website Analyzer — SEO, AEO & GEO Visibility Audit | Rankly` (Broad intent combining all three discovery paradigms).
- `/seo-analyzer`: `SEO Analyzer — Technical Website Visibility Checker | Rankly` (Technical on-page, crawlability, and metadata diagnostic).
- `/aeo-analyzer`: `AEO Analyzer — Answer Engine Optimization & Question Readiness Checker | Rankly` (Question-to-answer architecture, direct answer proximity, and extractability).
- `/geo-analyzer`: `GEO Analyzer — Generative Visibility & Entity Clarity Checker | Rankly` (Entity clarity, Organization schema, sameAs links, and structured context).
- `/seo-audit`: `SEO Audit — Technical Website Diagnostic & Remediation Guide | Rankly` (Remediation prioritization, root cause diagnosis, and foundational ceilings).
- `/aeo-audit`: `AEO Audit — Answer Engine Optimization Diagnostic Framework | Rankly` (Answer readiness framework, question coverage, and visible FAQ synchronization).
- `/geo-audit`: `GEO Audit — Generative Engine Visibility Diagnostic & Entity Framework | Rankly` (Entity disambiguation, knowledge graph corroboration, and attribution markers).
- `/ai-visibility`: `AI Visibility — Generative Search, Entity Recognition & Discoverability Guide | Rankly` (Educational guide on AI search retrieval, vector chunking, and RAG pipelines).

### 8.2 Editorial Blog
- `/blog`: `Editorial Blog — Search, Answers & AI Visibility | Rankly` (Blog index with category tags and reading times).
- `/blog/why-we-built-rankly`: "Why We Built Rankly: Rethinking Website Visibility for Search, Answers, and AI".
- `/blog/seo-vs-aeo-vs-geo-guide`: "SEO, AEO and GEO: A Practical Framework for Modern Website Visibility".
- All posts feature dynamic `generateStaticParams`, Open Graph, `Article` JSON-LD schema, and `BreadcrumbList` schema.

### 8.3 Curated Resource Library & Guides
- `/resources`: Curated directory of authoritative documentation, standards (RFC 9309, W3C, Schema.org), and free tools.
- `/resources/library/[id]`: Individual curated guides including official Google Search Central docs, Schema.org references, WebAIM WAVE tools, and the featured Nyxen AI Visibility guide.
- `/resources/[category]/[slug]`: In-depth Rankly technical checklists and practical guides.
- External Nyxen publication: "SEO, GEO & AEO: The Triad of Modern Website Visibility in the AI Era" (`https://nyxen.in/blog/seo-geo-aeo-modern-website-visibility`).

---

## 9. Complete API Reference

### Audits
- **`POST /api/audit`**
  - **Body**: `{ "url": "https://example.com", "goal"?: "grow_traffic" | "fix_issues" | "monitor", "websiteType"?: "saas" | "ecommerce" | "blog" | "agency" | "other" }`
  - **Headers**: `Authorization: Bearer <FirebaseToken>` (optional for guests)
  - **Status Codes**: `200` (Success / Cooldown reuse), `400` (Invalid URL / SSRF), `413` (Payload too large), `415` (Non-JSON), `429` (Rate limited), `503` (Storage down).

- **`GET /api/audit/[id]`**
  - Returns stored audit report JSON by ID (`RKL-XXXX`).

- **`GET /api/audit/[id]/pdf`**
  - Serves a self-contained, print-ready **HTML document** (not a server-rendered binary) that the browser prints/saves as PDF. See §13 for the full section list.
  - Authorization mirrors report viewing exactly: public reports export per visibility rules; private reports are owner-only (unauthorized access is indistinguishable from "not found"); expired reports return 404.

### Account & Profile
- Profile photo flow: browser crop/compress -> authenticated multipart ->
  private Vercel Blob -> Firestore `photoURL`/`photoPath` metadata -> read-back
  -> server avatar stream. The 10 MB limit and JPEG/PNG/WebP magic-byte checks
  apply before storage. On replacement, the new Blob and metadata are verified
  before the old object is deleted; failures roll back or enter `cleanupQueue`.
- **Canonical avatar rule:** Firestore `photoURL` is the Rankly UI source. A
  private custom avatar beats Firebase Auth provider metadata; a provider image
  may be stored only when creating a new profile. `photoSource: "removed"`
  records an intentional removal so later profile syncs cannot restore Google
  metadata. All avatar surfaces use the same display helper.
- **UX preferences:** `rankly_preferences` stores only the public Resource
  Library category. It is client-readable (`Path=/`, `SameSite=Lax`, Secure in
  production, 90-day expiry) and intentionally excludes tokens, UIDs, emails,
  private report IDs, and photo URLs. It is separate from `rankly_guest`.
- **`GET /api/me/profile`**: Fetch current user profile.
- **`PATCH /api/me/profile`**: Update display name, profile links.
- **`POST /api/me/photo`**: Crop/compress upload to Vercel Blob (JPEG, PNG, or WebP; 10 MB maximum). Firestore stores only `photoURL` and `photoPath`; new objects are read-back verified before old ones are deleted.
- **`DELETE /api/me/photo`**: Delete custom avatar and clear metadata; failed Blob cleanup is recorded in `cleanupQueue`.
- **`GET /api/profile-photo/[uid]`**: Verifies a Firebase bearer token and serves only the matching user's private Blob object resolved from server-owned Firestore metadata. Responses are `private, no-store`; clients never receive Blob credentials or control a Blob pathname.
- **`GET /api/me/reports`**: List audits owned by authenticated user.
- **`POST /api/account/deactivate`**: Deactivate account.
- **`POST /api/account/reactivate`**: Reactivate account.
- **`POST /api/account/delete`**: Request 30-day grace-period deletion (destroys nothing inline; returns the schedule).
- **`POST /api/account/cancel-deletion`**: Cancel pending deletion before the deadline (restores `active`).
- **`GET /api/account/deletion-status`**: Grace-period state for the signed-in user (reachable during grace).
- **`POST /api/cron/account-cleanup`**: Scheduled permanent deletion of grace-elapsed accounts (`CRON_SECRET` Bearer; bounded batches; idempotent).

### Utility & Support
- **`POST /api/auth/gate`**: Pre-auth brute force brake (`login`, `signup`, `reset`, `verifyResend`).
- **`POST /api/contact`**: Submit feedback or issue report with honeypot validation.
- **`GET /api/health`**: Service health probe.
- **`GET /api/diag/net`**: Network diagnostic probe (requires `x-diag-key`).

---

## 10. Development, Testing & Deployment

### Commands

```bash
# Development server (Turbopack)
npm run dev

# Full test suite execution (Vitest)
npm test

# Watch mode testing
npm run test:watch

# TypeScript type checking
npx tsc --noEmit

# Code linting
npm run lint

# Production compilation
npm run build
```

### CI / CD Verification Checklist
Before deploying to production:
1. `npm test` — Ensure all test suites pass (currently 45 files, 410 tests).
2. `npx tsc --noEmit` — Ensure 0 type errors.
3. `npm run lint` — Ensure 0 ESLint errors.
4. `npm run build` — Verify the production compilation succeeds.
5. `npm audit --omit=dev` — Ensure 0 production dependency vulnerabilities.
6. Deploy to Vercel with configured environment variables.
7. Check `GET /api/health`, then run a fresh real audit against `https://rankly.nyxen.in/` and verify no production-only failures — the self-audit (see §12) is the strongest final verification of scoring and parser changes.

---

## 11. Curated Free Resource Library Architecture

Rankly provides a curated, trustworthy resource library (`/resources`) designed to help web developers and site owners master SEO, AEO, GEO, accessibility, web performance, and structured data without commercial bias.

### Categories
- **SEO**: Search engine crawlability, indexability, protocols, and Google Search Central guides.
- **AEO**: Answer engine extractability, semantic HTML, and people-first clarity.
- **GEO**: Generative engine optimization, entity resolution, Schema.org, and citation attribution.
- **Accessibility**: WCAG 2.2, W3C WAI guidelines, and WebAIM WAVE diagnostics.
- **Performance**: Core Web Vitals, PageSpeed Insights, Lighthouse, and browser optimization.
- **Structured Data**: JSON-LD specifications, Google rich results testing, and Schema.org vocabularies.
- **Tools**: Free diagnostic and testing utilities.
- **Videos**: High-quality educational videos from Google Search Central, Moz, and W3C.

### Source-Quality & Trust Taxonomy
- **`OFFICIAL`**: Published directly by official platforms or standards organizations (Google, Bing, W3C, Chrome).
- **`STANDARD`**: Formal internet and web standards (Schema.org, W3C WCAG, IETF RFC 9309, Open Graph).
- **`EDUCATIONAL`**: Trusted learning materials from developer documentation hubs (MDN Web Docs).
- **`TOOL`**: Free or free-tier testing and validation tools (Google Search Console, PageSpeed Insights, WAVE).
- **`VIDEO`**: Authoritative educational video sessions.
- **`FIRST-PARTY`**: Original Rankly technical guides and Nyxen foundational research.

### UX & Rendering
- **Featured Section**: Curated 6 foundational starting points at the top of `/resources`.
- **Search & Filters**: Real-time category filtering and case-insensitive search across title, source, description, and tags.
- **Pagination**: Deterministic "View more" batches (PAGE_SIZE = 8), with no auto-scrolling traps.
- **Attribution & Security**: External links use explicit `target="_blank"`, `rel="noopener noreferrer"`, and visual external link affordances (`ArrowUpRight`).
- **Structured Data**: `CollectionPage` on `/resources` and `WebPage` + `BreadcrumbList` on individual detail pages (`/resources/library/[id]`).

---

## 12. Rankly Self-Audit & Entity Schema

Target: `https://rankly.nyxen.in/`

Verified state (consecutive runs): **Overall 100/100 · SEO 100/100 · AEO 100/100 · GEO 100/100 · confidence 100%**, with no warnings, no critical findings, and no score deductions. This is a point-in-time verification, not a permanent guarantee — dynamic signals such as server response time can legitimately vary between runs.

### 12.1 Parser compatibility fix (root cause)

Rankly previously emitted its entity JSON-LD as a **top-level array** (`[WebApplication, Organization, WebSite]`). The parser walked JSON-LD objects and `@graph` members but not spec-valid top-level arrays on every entity-extraction path, so `Organization`/`WebSite` types, `sameAs` references, and JSON-LD dates from such blocks were silently missed — the audit saw only the separately emitted `FAQPage` object.

Current solution (two-sided, genuine compatibility work):

- `src/app/layout.tsx` emits a **canonical `@graph` object**: one `Organization` (`@id …/#organization`, name, URL, logo, description, founder, parent `Nyxen`, genuine `sameAs` links to official Nyxen profiles), one `WebSite` (`@id …/#website`, `publisher: { "@id": … }`), and the `WebApplication` entity, joined by `@id` references.
- `src/lib/seo/parser.ts` additionally accepts spec-valid **top-level JSON-LD arrays** on all entity-extraction paths (type extraction, `sameAs` counting, date lookup, identity-name resolution).

This is a parsing/markup compatibility fix, not a scoring bypass: it only allows already-present, valid structured data to be seen. No weights, rubrics, thresholds, ceilings, deductions, or domain-specific scoring exceptions were changed.

### 12.2 Genuine fixes behind the 100/100

- **SEO** — icon-only footer social links now carry real accessible (`sr-only`) text; image-dimension and anchor-quality states are evaluated as explicit pass/fail evidence instead of being unscored.
- **AEO** — FAQ schema consistency strictly verifies that every declared `FAQPage` Question/Answer mirrors visible FAQ content (normalized equality, exact entry counts, order-independent). Schema with hidden, invented, or mismatched entries earns nothing.
- **GEO** — explicit `Organization`/`WebSite` entity graph with canonical `@id` relationships and genuine `sameAs` references to official identities only (`x.com/buildnyxen`, `instagram.com/buildnyxen`, `youtube.com/@buildnyxen`, `nyxen.in`). No invented third-party profiles or directories.

---

## 13. PDF Audit Document

`GET /api/audit/[id]/pdf` serves the **complete** audit report as a single self-contained, print-friendly HTML document for browser Print → Save as PDF. All available report data is preserved rather than deliberately compacted:

Executive Summary · Score & Pillar Overview · Why This Score · Visual Diagnostics (static print-safe SVG/CSS — no interactive behavior) · Pillar Breakdown · AEO & GEO Diagnostics · Signal Matrix · Page Health Snapshot · Page Intelligence · Detailed Checks (every evaluated signal, including passes) · Couldn't Verify · Quick Wins & Deep Fixes · Rankly AI Interpretation (labeled advisory-only; deterministic-fallback wording preserved when Gemini is unavailable) · Action Plan · Technical Details.

Document properties:

- Static visuals only; long tables use repeating `<thead>` headers and paginate naturally; long findings flow instead of clipping.
- Optional newer report fields render safely against legacy persisted reports missing them (sections are skipped, never fabricated).
- Authorization is identical to report viewing (§9): public exports per visibility rules, private exports owner-only, expired reports unavailable.

---

## 14. Rankly Certification

Certification eligibility is a **multi-gate canonical policy** (rubric v3) — never a bare score threshold. A report is certified **only when ALL gates pass**, evaluated exclusively by `src/lib/certification/eligibility.ts` (`isRanklyCertified` / `evaluateCertificationEligibility`) and shared verbatim by the web report badge, the PDF   seal/section, Firestore persistence, verified-sites eligibility, certificate verification, and the certificate document. It is never restated or duplicated:

| Gate | Requirement |
| :--- | :--- |
| Overall score | ≥ 97 (exact comparison — 96.9 and 95 never qualify) |
| Pillars | SEO, AEO, and GEO each ≥ 97 |
| Audit confidence | ≥ 95% evidence coverage |
| Critical findings | Zero (no check with status `error`) |
| High-severity findings | Zero (no critical/high finding non-pass) |
| Score ceilings | None active (`scoreCeilings` empty) |
| Rubric version | `scoreVersion: "3"` (missing or stale versions fail closed) |

Scores below 97 cannot certify. Missing/unknown gate inputs fail **closed** — legacy reports can never certify. AI recommendations cannot influence eligibility.

Certified web reports show a **RANKLY CERTIFIED** badge in the report header linking to `/certificate/[id]`. Certified PDFs carry a seal mark plus a dedicated certification section listing every gate.

### 14.1 Scoring rubric v3 (`scoreVersion: "3"`)

The v3 rubric is materially stricter than v1. Every pillar still sums to exactly 100 raw points and the overall score remains the transparent weighted formula `round(SEO×0.5 + AEO×0.25 + GEO×0.25)`. Key tightening (all deterministic, evidence-based):

- **Title** — full pass only in the 40–60 character band with descriptive specificity (multi-word, not a generic placeholder, not keyword-stuffed).
- **Meta description** — full pass requires a complete sentence (punctuation) inside 80–165 characters that does not merely duplicate the title.
- **Heading hierarchy** — full pass requires real section structure (≥ 2 H2 sections), not just "no skipped levels".
- **Image alt** — distinguishes meaningful alt text (≥ 4 chars, ≥ 75% coverage) from empty/decorative alt.
- **Internal links** — full pass requires ≥ 5 internal links (3–4 warn); anchors must be descriptive (≥ 4 chars, no generic phrases).
- **Content depth** — full pass requires ≥ 300 words AND paragraph structure; structured data must declare a named entity type.
- **Canonical** — full pass requires a self-referencing canonical on the fetched page.
- **Response time** — full pass requires < 400 ms full-response latency (request start until the complete page body is received; tiers at 400/600/800/1200 ms, deterministic).
- **Social** — og:image must be an absolute URL; og:title/og:description must be meaningful; twitter:title/twitter:image (explicit card content) is scored; og:url consistency is always evaluated.
- **AEO** — answer-coverage completeness is scored (every question heading must resolve into an extractable answer); answer depth requires ≥ 300 words; Portfolio/E-commerce page types soften missing Q&A structure from error to warning (page-type awareness).
- **GEO** — corroboration requires ≥ 2 `sameAs` references; identity consistency only passes when an identity is actually declared; entity-graph depth (distinct descriptive properties) is scored; semantic hierarchy requires H3-level sub-points.

### 14.2 High-score gates (ceilings)

Foundational failures cap pillars exactly as before (noindex → SEO ≤ 40, server error → SEO ≤ 45, cross-host canonical → SEO ≤ 55, insecure transport → SEO ≤ 60, no answer structure → AEO ≤ 50/65, unresolved identity → GEO ≤ 55/60). Rubric v3 adds:

- `gate-critical-findings` — any unresolved critical finding caps the overall score at 72.
- `gate-high-severity-findings` — any unresolved high-severity finding caps the overall score at 82.
- `geo-broken-structured-data` — invalid JSON-LD caps GEO at 60.
- `overall-foundational-failure` — critically broken title/H1/indexing/status caps overall at 48 (unchanged).

A score of 100 therefore means: every scored signal passed, every applicable quality gate cleared, no ceiling applied, and complete evidence. Score milestone diagnostics (`milestones`, including 90/95/98/100 analysis) are derived deterministically and rendered in the web report and PDF; they are not certification eligibility thresholds.

### 14.3 Persistence, verification & Verified Sites

- `certifications/{auditId}` — one record per qualifying audit (deterministic ID ⇒ idempotent), holding only public summary metadata: `certificateId` (`RKL-CERT-XXXXXXXXXXXXXXXX`, deterministic per audit; issued legacy 8-hex IDs remain resolvable), domain, scores, confidence, timestamps, `status` (`certified` | `superseded`), `scoreVersion: "3"`, `verificationVersion: "3"`. No PII, tokens, findings, or report contents.
- `leaderboard/{domain}` — one canonical row per certified domain (storage backing the `/verified` directory; the name is a storage detail, never a user-facing ranking).
  Retrieval performs zero per-row audit reads in steady state: candidates are fetched in deterministic certifiedAt order page by page and validated purely from indexed fields (status, current versions, public visibility, wall-clock retention, deterministic certificate ID, canonical domain, finite scores). Rows predating denormalized retention take a bounded one-time backfill through reconcile (which modernizes or invalidates them). Fetching continues until the requested number of VALID entries is collected or the collection is exhausted — stale rows can never hide valid rows below them. Final directory order is non-competitive: newest certification first,
  domain ascending tie-break. A newer qualifying audit updates the row and supersedes the old record; a newer failing public audit removes the row and supersedes the record;
  private audits never touch certification state. Account-deletion cleanup purges rows tied to destroyed audits, so no orphaned valid-looking certification survives.
- Creation happens server-side in the audit-completion path from the authoritative stored audit (fail-open: it can never break an audit). No endpoint accepts a client-submitted score.
- Every display (`/certificate/[id]`, `/certificate/[id]/print`, `/api/certificates/[id]`, `/api/verified`, `/verified`) revalidates against the authoritative chain: record exists + `certified`, current `verificationVersion` AND current `scoreVersion` (missing/stale versions fail closed — no legacy fallbacks), stored certificate ID equals the deterministic ID for the audit, audit exists + public + unexpired, stored domain/scores/confidence match the authoritative audit exactly, and the authoritative report still passes the canonical eligibility helper. Firestore rules deny all client access to both collections; all reads/writes use the Admin SDK.
- `/verified` (Verified Sites directory) and `GET /api/verified` are publicly reachable (navbar, footer, sitemap, canonical metadata) and require no authentication. `/leaderboard` permanently redirects to `/verified`; the ranking product, its page, and its API were removed.

Certification means the website met every gate under the measured deterministic rubric. It does not guarantee Google rankings, search rankings, AI citations, traffic, or outcomes on any external platform.

### 14.4 Certificate Document & Official Brand Assets

- **Verification page** (`/certificate/[id]`) — factual and interactive: current status, authoritative scores, certificate number, issuance date, rubric/verification versions, Download/Print CTA, and badge installation. Distinct from the ceremonial document.
- **Certificate document** (`/certificate/[id]/print`) — "Certificate of Exceptional Web Visibility" as a premium institutional credential: A4 landscape, exactly one page, monochrome base with one restrained spectral hairline, technical grid + ghost monogram, precision frame with corner ticks, score medallion, SEO/AEO/GEO pillar bars, certificate/audit IDs, issue + verification dates, rubric/verification versions, issuer ("Rankly by Nyxen"), prominent VERIFY THIS CREDENTIAL block with the official verification URL, and the no-guarantees disclaimer. Fully escaped inert markup (no external fonts/assets/scripts); small screens get a scaled scrollable preview preserving proportions. Rendered from the same verified record; any non-current state is an indistinguishable not-found. The verification page — never a copied PDF/image — remains authoritative.
- **Canonical Flow**:
  `audit → persisted authoritative audit → certification eligibility (evaluateCertificationEligibility, the ONLY policy) → certification record (certifications/{auditId}) → canonical certificate resolver (resolveVerifiedCertificate) → certificate verification → certificate document → badge signing → badge SVG`
  Certification is strictly determined by deterministic server-side evaluation of the persisted audit. It is NEVER determined by frontend state, client-submitted scores, AI output, or badge markup. The certificate page, print document, and badge endpoint all resolve through `resolveVerifiedCertificate()` — no separate eligibility or lookup implementations exist.
- **Official Certificate Branding Assets**:
  - `Rankly logo` / `Rankly mark` (`public/branding/rankly-logo.png`, `public/branding/rankly-mark.png`): Exactly one official Rankly logo header on the certificate document. No duplicate logo treatments.
  - `Rankly by Nyxen` (`public/branding/rankly-by-nyxen.png`): Used in navigation headers and studio attribution.
  - `Rankly Certification Seal` (`renderOfficialCertificationSeal` in `src/lib/branding/assets.ts`): Institutional vector seal embedded directly into printable certificates and reports.
  - `Nyxen Issuer Seal` (`renderOfficialNyxenIssuerSeal` in `src/lib/branding/assets.ts`): Dedicated vector issuer seal signifying "Issued by Nyxen" as a product credential (without implying external institutional or governmental accreditation).
  - `Yash Shinde Founder Signature` (`public/branding/yash-shinde-signature.png`): Authentic digitized founder signature rendered with title "Yash Shinde / Founder, Nyxen" (never fake handwritten CSS/script fonts).
- **Public Launch & Platforms**:
  - Rankly Public Launch Date: **September 7, 2026**
  - Product Hunt: `https://www.producthunt.com/products/rankly`

### 14.5 Live Embedded Certification Badges (`badgeVersion: "1"`)

Website owners can embed a live, server-verified Rankly certification badge on their web properties using standard HTML without third-party client JavaScript:

```html
<a
  href="https://rankly.nyxen.in/certificate/RKL-CERT-XXXXXXXXXXXXXXXX"
  target="_blank"
  rel="noopener noreferrer"
  aria-label="Rankly Certified"
>
  <img
    src="https://rankly.nyxen.in/api/badge/RKL-CERT-XXXXXXXXXXXXXXXX.svg"
    alt="Rankly Certified — Exceptional Web Visibility"
    width="280"
    height="92"
  />
</a>
```

#### Architecture & Authoritative Source of Truth
1. **Server-Authored Only**: The badge endpoint `GET /api/badge/[id].svg` (or `/api/badge/[id]`) rejects all customer-supplied score, domain, or validity parameters. Identity and score data come strictly from the authoritative stored certificate and audit records in Cloud Firestore.
2. **Variants** (all vector, system fonts only — retina-safe, identical on/off Rankly):
   - `compact`: (170×44px) Score-only inline badge: Rankly mark, score, verified pill.
   - `standard`: (280×92px) Primary recommended badge: Rankly mark, certified domain, score, verification statement.
   - `detailed`: (320×150px) Full pillar breakdown: Overall, SEO, AEO, GEO scores with certificate number.
3. **Canonical Resolver** (`resolveVerifiedCertificate(identifier)` in `src/lib/certification/records.ts`, re-exported from `src/lib/certification/resolver.ts`): the ONE authoritative pipeline for certificate ID (`RKL-CERT-XXXXXXXXXXXXXXXX`; issued legacy 8-hex IDs accepted), audit ID (`RKL-…`), and canonical domain (`example.com`). Identifier normalization (`normalizeCertificateIdentifier`) strips `.svg`, safe-decodes, and canonicalizes domains with `extractCanonicalHostname` so `Example.com`, `example.com/`, and `EXAMPLE.COM` resolve identically. Lookup is bounded (≤3 reads, never a collection scan): certificate ID → indexed `certifications.certificateId ==` query (limit 1, index in `firestore.indexes.json`) → `certifications/{auditId}`; audit ID → direct `certifications/{auditId}`; domain → canonical `leaderboard/{domain}` → `certifications/{auditId}`. All ten validation gates re-run against the authoritative audit on every request.
4. **Live State Resolution** (explicit HTTP state machine — error bodies stay valid SVGs so `<img>` embeds render neutrally, but statuses are explicit):
   - `valid` → HTTP 200 certified SVG.
   - `expired` → HTTP 410 + "CERTIFICATION EXPIRED" fallback.
   - `superseded` → HTTP 409 + "CERTIFICATION NO LONGER VALID" fallback.
   - not found / private / score mismatch / ineligible / version-stale → HTTP 404 + "CERTIFICATION UNAVAILABLE" fallback (private existence never leaks).
   - signing misconfigured → HTTP 503 + neutral fallback, `no-store`.
   - render failure → HTTP 500 + neutral fallback, `no-store`.
4. **Anti-Tampering HMAC Signature** (`BADGE_SIGNING_SECRET` — mandatory in production, single source of truth, never `FIREBASE_PRIVATE_KEY`, never client-exposed):
   The server generates an HMAC-SHA256 signature across the canonical payload:
   `certificateId:domain:overallScore:seoScore:aeoScore:geoScore:issuedAt:scoreVersion:verificationVersion:badgeVersion`. The truncated signature identifier is embedded inside the server-rendered SVG metadata. Verification uses `crypto.timingSafeEqual` with fixed-length buffers (malformed inputs rejected before comparison, never throwing). A missing production secret fails closed: no certified badge renders (neutral SVG + retryable 503) and a safe server-side error is logged with diagnostic code `SIGNING_SECRET_MISSING`.
5. **Supported Badge Identifiers**: certificate ID (`/api/badge/RKL-CERT-XXXXXXXXXXXXXXXX.svg`; issued legacy 8-hex IDs also resolve), audit ID (`/api/badge/RKL-….svg`), canonical domain (`/api/badge/example.com.svg`) — all resolving to the same authoritative certificate. Embed code always uses the certificate ID for both the verification URL (`/certificate/RKL-CERT-…`) and the badge URL (`/api/badge/RKL-CERT-….svg?variant=standard`).
6. **Internal Diagnostic Contract**:
   Badge generation traces lifecycle states via the typed contract `CertificateDiagnostic`:
   `VALID`, `CERTIFICATE_NOT_FOUND`, `CERTIFICATE_RECORD_MISSING`, `AUDIT_NOT_FOUND`, `AUDIT_EXPIRED`, `AUDIT_PRIVATE`, `CERTIFICATION_SUPERSEDED`, `SCORE_MISMATCH`, `ELIGIBILITY_FAILED`, `SCORE_VERSION_MISMATCH`, `VERIFICATION_VERSION_MISMATCH`, `SIGNING_SECRET_MISSING`, `BADGE_RENDER_FAILED`.
   Server logs `[badge:diagnostic] code=… cert=…`. Public responses remain completely safe and generic without exposing Firestore internals.
7. **Caching & Revalidation Policy**:
   - Valid badges: `Cache-Control: public, max-age=300, s-maxage=300, must-revalidate` so newly invalidated certificates stop rendering certified promptly.
   - Expired/superseded: `Cache-Control: public, max-age=60, s-maxage=60`; other invalid: `max-age=30, s-maxage=30`.
   - Signing/configuration errors: `no-store`.
   - Bounded caching ensures newly certified badges propagate promptly while protecting infrastructure against request amplification.
8. **Operator Health Check**: `GET /api/admin/badge-health?id=…` (Bearer `<CRON_SECRET>`, operator-only) runs `diagnoseCertificateBadge()` — Firebase Admin, certificate lookup, authoritative audit lookup, eligibility, signing secret, SVG renderer — and reports the first failing stage. Anonymous callers receive 401/503 with no internals.
7. **SVG Security & Accessibility**:
   - Strict XML escaping for all injected fields prevents SVG/XML injection and XSS.
   - Includes `<title>`, `<desc>`, `role="img"`, and aria labels for full screen-reader accessibility.
