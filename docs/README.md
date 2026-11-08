# Rankly Documentation Index

Welcome to the comprehensive technical documentation for **Rankly** (`https://rankly.nyxen.in`), a production-grade website intelligence platform analyzing websites across Search Engine Optimization (SEO), Answer Engine Optimization (AEO), and Generative Engine Optimization (GEO), supported by an automated Adsterra monetization pipeline and an authoritative public certification infrastructure.

---

## Documentation Roadmap

| Document | Purpose | Primary Audience |
|---|---|---|
| [System Documentation](SYSTEM_DOCUMENTATION.md) | Comprehensive engineering specifications, end-to-end data flows, Firestore schemas, security models, and operational invariants | Staff Engineers, SREs, Architects |
| [Architecture Overview](ARCHITECTURE.md) | High-level system architecture, component topologies, technology stack, directory layout, and runtime state machines | Full-Stack Engineers, System Architects |
| [API Reference](API_REFERENCE.md) | Complete OpenAPI/REST endpoint specifications, request/response contracts, authentication models, and error codes | Backend Engineers, API Consumers |
| [Certification & Verified Sites](CERTIFICATION.md) | Authoritative certification rules, resolver pipeline, HMAC badge verification, and directory reconciliation lifecycle | Security Engineers, Compliance, Core Devs |
| [Advertising & Monetization](ADVERTISING.md) | Adsterra multi-unit configuration, single-flight queuing, friendly iframe sandboxing, and Cookie Consent integration | Frontend Engineers, Monetization Ops |
| [Deployment & Operations](DEPLOYMENT.md) | Step-by-step Vercel, Firebase Admin, and DNS configuration, production runbooks, and troubleshooting procedures | DevOps, Platform Engineers, Operators |
| [Environment Variables](ENVIRONMENT_VARIABLES.md) | Detailed specification, scoping, and security boundaries of all client and server variables | DevOps, Security, Operators |
| [Security & Secrets Management](SECURITY_AND_SECRETS.md) | Secret boundaries, credential rotation procedures, Git hygiene rules, and threat mitigation models | Security Engineers, Platform Operators |

---

## Core System Invariants

1. **Deterministic Scoring**: All SEO, AEO, and GEO audits produce deterministic scores strictly based on measured evidence from the fetched document. No artificial score elevation, and AI recommendation generation is purely advisory and never modifies scores or findings.
2. **Strict SSRF Protection**: All outbound fetch requests resolve via DNS-pinned dispatchers rejecting internal, loopback, private IPv4/IPv6, cloud metadata, and link-local ranges.
3. **Fail-Closed Security**: Badge generation, certificate verification, and administrative cron operations fail closed on missing secrets or invalid signatures, preventing unauthorized verification claims.
4. **Isolated Advertising Execution**: All six Adsterra ad units render inside dedicated friendly iframes with isolated JavaScript scopes, eliminating `atOptions` collisions while strictly honoring user cookie consent.

