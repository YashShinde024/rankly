# Rankly — Architecture Overview

## 1. System Topology

Rankly is designed as a secure, high-performance website intelligence and certification platform built on **Next.js 16 (App Router)** and **React 19**, deployed on **Vercel Edge & Serverless** infrastructure with **Google Cloud Firestore** as its authoritative primary data store.

```mermaid
flowchart TD
    Client[Browser Client / Web Visitor] -->|HTTPS Requests| Cloudflare[Cloudflare Edge / DNS]
    Cloudflare -->|SSL Termination & Edge Caching| VercelEdge[Vercel Edge Middleware / Proxy]
    VercelEdge -->|CSP Nonce Injection & Route Security| AppRouter[Next.js 16 App Router]
    
    subgraph Compute & Logic
        AppRouter --> AuthGuard[Authentication & Account Guard]
        AppRouter --> SSRFGuard[SSRF DNS-Pinned Dispatcher]
        AppRouter --> AuditEngine[Deterministic SEO / AEO / GEO Engine]
        AppRouter --> CertEngine[Certification & Directory Reconciliation]
        AppRouter --> AdSystem[Adsterra Management & Cookie Consent]
    end
    
    subgraph Data & Storage
        AuthGuard --> FirebaseAuth[Firebase Auth]
        AuditEngine --> Firestore[(Google Cloud Firestore)]
        CertEngine --> Firestore
        CertEngine --> BadgeSigner[HMAC Badge Signer]
        AuditEngine --> GeminiAPI[Google Gemini 2.5 Flash API]
        AppRouter --> VercelBlob[(Vercel Blob Storage)]
    end
```

---

## 2. Technology Stack

- **Framework**: Next.js 16.4.5 (App Router, Turbopack, Server Actions & Server Components)
- **UI & Styling**: React 19, Tailwind CSS v4, Framer Motion, Lucide Icons
- **Language**: TypeScript 5 with strict mode enabled
- **Database**: Google Cloud Firestore via `firebase-admin` (Server-only)
- **Authentication**: Firebase Authentication (Client SDK + Server verification)
- **Asset Storage**: Vercel Blob (Private store for profile avatars and signed documents)
- **AI Advisory**: Google Gemini 2.5 (`@google/genai`) for structured recommendations
- **HTTP Fetching**: Undici custom DNS-pinned dispatcher for SSRF-safe crawling
- **Testing**: Vitest with jsdom environment (640+ unit and integration test suites)
- **Security & Secrets**: Timing-safe HMAC signing, fail-closed access controls ([Security Runbook](SECURITY_AND_SECRETS.md), [Environment Variables](ENVIRONMENT_VARIABLES.md))
- **Monetization**: Adsterra (6 standard IAB formats in isolated scopes) + Custom GDPR Cookie Consent

---

## 3. Directory Layout

```text
rankly/
├── src/
│   ├── app/                               # Next.js App Router endpoints & pages
│   │   ├── (auth)/                        # Authentication routes (login, signup, etc.)
│   │   ├── account/                       # User settings, data management, deletion
│   │   ├── api/                           # Public & internal REST endpoints
│   │   │   ├── audit/                     # Audit creation & retrieval
│   │   │   ├── badge/[id]/                # Real-time SVG certification badges
│   │   │   ├── certificates/[id]/         # Public verification API
│   │   │   ├── cron/                      # Maintenance cron handlers (account cleanup, reconciler)
│   │   │   └── verified/                  # Verified sites directory listing
│   │   ├── audit/[id]/                    # Full audit interactive report
│   │   ├── certificate/[id]/              # Public certificate viewer & print view
│   │   └── verified/                      # Verified sites public directory
│   ├── components/                        # Modular React components
│   │   ├── ads/                           # AdSlot, AdProvider, AdPlaceholder
│   │   ├── audit/                         # Pillar breakdowns, radar charts, recommendations
│   │   ├── cookie-consent/                # Full-width banner, settings modal, consent hooks
│   │   └── layout/                        # Navigation, footer, layout wrappers
│   ├── lib/                               # Core business logic (Server-Only where sensitive)
│   │   ├── account/                       # Grace-period deletion state machine & guard
│   │   ├── ads/                           # Centralized ad configs, loader, route rules
│   │   ├── ai/                            # Gemini prompt templates & fallback generators
│   │   ├── certification/                 # Eligibility gates, resolver, HMAC signing, directory index
│   │   ├── csp/                           # Centralized CSP builder & nonce manager
│   │   ├── firebase/                      # Admin SDK & Firestore repository
│   │   ├── security/                      # SSRF validation, DNS pinning, rate limiting
│   │   └── seo/                           # Parsers, scoring rubric, and checks
│   └── types/                             # TypeScript interface definitions
├── docs/                                  # Comprehensive architectural and system documentation
└── tests/                                 # Automated Vitest test suites
```

---

## 4. Key Subsystems & State Machines

### 4.1 Certification & Verified Sites Lifecycle
Audits qualify for certification if and only if:
- Overall Score >= 97
- SEO, AEO, and GEO Pillar Scores are each >= 97
- Authenticated user ownership with a verified email
- Public visibility (`visibility: "public"`)
- Non-expiring retention (`expiresAt == null`)

```mermaid
stateDiagram-v2
    [*] --> GuestAudit: Run Anonymous Audit
    GuestAudit --> ExpiredAudit: 7 Days Elapsed (TTL)
    GuestAudit --> AuthenticatedAudit: Linked via POST /api/audits/link-guest
    AuthenticatedAudit --> CheckEligibility: User Email Verified
    
    state CheckEligibility {
        [*] --> ScoreCheck
        ScoreCheck --> NonQualifying: Any Score < 97
        ScoreCheck --> Qualifying: All Scores >= 97
    }
    
    Qualifying --> Certified: Reconcile Certification
    Certified --> VerifiedDirectory: Published to leaderboard collection
    Certified --> Superseded: Newer Qualifying Audit Run for Domain
    Certified --> Invalidated: Audit Expired or Visibility Changed to Private
```

### 4.2 Account Grace Period & Permanent Deletion
Rankly provides a user-friendly 30-day recovery grace period for account deletion:
- Immediate revocation of active sessions and API permissions (`accountStatus: "deleting"`).
- Reversible within 30 days via `POST /api/account/cancel-deletion`.
- After 30 days, `POST /api/cron/account-cleanup` executes four-stage idempotent destruction:
  1. Profile photo blob purged from Vercel Blob.
  2. All owned audits and associated certification records permanently purged.
  3. Firebase Authentication user identity destroyed.
  4. User profile document in Firestore permanently deleted.

