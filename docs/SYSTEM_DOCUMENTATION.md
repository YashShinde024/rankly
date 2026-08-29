# Rankly — Comprehensive System Documentation & Technical Specification

> **Version**: 1.0.0  
> **Production Target**: `https://rankly.nyxen.in`  
> **Maintainer / Studio**: Nyxen Studio (`https://nyxen.in`)  
> **Lead Engineer**: Yash Shinde  
> **Last Updated**: August 2026  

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
| **Framework** | Next.js 16.3.1 (App Router) | Turbopack compilation, React 19 Server & Client Components |
| **Styling** | Tailwind CSS v4 | Custom design system, spectral gradients (`#2563EB → #8B5CF6 → #EC4899`) |
| **Icons & Motion** | `lucide-react`, `framer-motion` | Micro-interactions with `@media (prefers-reduced-motion)` fallbacks |
| **Parsing** | `cheerio`, `undici` | High-throughput server-side DOM parsing and DNS-pinned HTTP clients |
| **AI / LLM** | `@google/genai` (Google Gemini) | Generates prioritized remediation advice; deterministic fallback on missing key |
| **Database & Auth** | Google Cloud Firestore, Firebase Auth | Multi-tenant auth, atomic transactions, 7-day cooldowns, distributed rate limiters |
| **Blob Storage** | `@vercel/blob` | Scalable profile avatar storage and durable audit snapshots |
| **Testing** | Vitest | Unit, integration, and API contract test suites (28 files, 239+ tests) |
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
5. Safe HTTP Fetch ────────────► Custom DNS-pinned undici dispatcher (max 2.5MB, 12s timeout)
   │
   ▼
6. Cheerio DOM Parser ─────────► Extract metadata, headings, images, links, JSON-LD schema
   │
   ▼
7. Deterministic Check Rules ──► 50+ individual checks across SEO, AEO, and GEO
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
   - **On-Page & Content**: Title tag (length 30–60 chars), meta description (length 120–160 chars), single H1 tag, logical heading hierarchy (H1 → H2 → H3), word count, image `alt` coverage and dimension attributes.
   - **Links & Social**: Internal vs external link ratios (labeled as Page-Level signals), Open Graph tags (`og:title`, `og:description`, `og:image`, `og:url`), Twitter card metadata.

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
  - `severity`: `critical` | `warning` | `info`
  - `impact`: `high` | `medium` | `low`
  - `effort`: `low` | `medium` | `high`
  - `expected`: Explicit expected technical state
  - `actual` / `value`: Measurable detected observation
  - `recommendation`: Actionable remediation instructions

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

### 7.2 Account Lifecycle
- **Deactivation (`POST /api/account/deactivate`)**: Marks user profile as `deactivated`. Blocks subsequent audit generation while keeping audit history preserved.
- **Reactivation (`POST /api/account/reactivate`)**: Allows deactivated users to self-reactivate upon sign-in.
- **Permanent Deletion (`POST /api/account/delete`)**: Deletes avatar from Vercel Blob, removes owned audits from Firestore, deletes Firestore profile, and deletes the Firebase Auth record.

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
  - Generates print-ready HTML/PDF representation of the audit.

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
- **`POST /api/account/delete`**: Irrevocably delete account and owned resources.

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
1. `npm test` — Ensure all test suites pass.
2. `npx tsc --noEmit` — Ensure 0 type errors.
3. `npm run lint` — Ensure 0 ESLint errors.
4. `npm run build` — Verify static generation (`SSG`) of all routes.
5. Deploy to Vercel with configured environment variables.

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
