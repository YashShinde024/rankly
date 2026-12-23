# Rankly — Vercel Fluid Active CPU Optimization Report

> **Current status: nonce fallback implemented; production rollout remains BLOCKED.** This notice supersedes the historical static-CSP claims and intermediate candidate results below. All document routes now render dynamically using the prior per-request nonce CSP; static CSP injection is no longer part of `npm run build`.

The static CSP caused Chromium to block parser-inserted Next.js chunks because `strict-dynamic` suppressed `'self'` and those tags had no CSP-authorized nonce or SRI. The proposed same-origin/hash candidate restored first-party JavaScript but blocked Adsterra, and its Vercel packaging could not be verified. The fallback restores the root layout's request nonce, passes it to the advertising provider, and applies the nonce policy via Proxy to document routes. This restores the stricter nonce/`strict-dynamic` trust model at the cost of dynamic rendering and higher Active CPU. No production `unsafe-inline`, `unsafe-eval`, or wildcard was added to `script-src`.

The fallback production build passed on Next.js 16.4.5. The build classifies all document routes as dynamic; only `apple-icon.png`, `icon.png`, `robots.txt`, and `sitemap.xml` remain static. Playwright-managed Chromium passed the focused regression in `scripts/browser-csp-regression.mjs`: consent interaction and saved-consent refresh, homepage→About client navigation and back/forward, analyzer FAQ interaction, login panel mode change, login→Home client navigation, and signup UI. It observed no unexpected CSP or hydration errors in that run. Two homepage requests had distinct CSP nonces, the first HTML contained its nonce, and a deliberate inline event-handler probe was blocked. Successful external ad creative delivery, real Google authentication, live audit submission and report rendering, certificate freshness and the rest of the requested route coverage remain unverified; use the manual checklist below. Static-to-static navigation is no longer applicable to document routes under the fallback.

The expanded browser run also exercised input fields on all eight analyzer/audit landing pages and opened Blog and Resources. After the fallback and consent changes, the complete Vitest suite passed 59 files / 658 tests with two workers, the production build's TypeScript check passed, and ESLint passed with 30 warnings. These checks do not prove external-service operation or live revocation freshness.

An isolated security worktree (`.security-readiness`, branch `security/readiness-patches`) resolves Next.js and eslint-config-next 16.5.2. After copying the current application changes into that worktree, its combined build, focused Chromium regression, and full Vitest suite (59 files / 658 tests) passed. It remains uncommitted and has not been integrated into the main worktree. The npm inventory and remaining 21 advisories still need individual reachability and remediation review. No preview deployment has been created, so the deployed nonce behavior and integration checks remain open. The build, browser and security findings above are not production sign-off.

For the **current fallback**, preview verification must check that all document responses carry a nonce CSP header with `strict-dynamic`, that nonce values differ across independent requests, that each HTML response uses its own nonce, and that document responses are not shared-cache served with a reused nonce. Check actual navigation, consent and ads in Chromium, then test the authorized Google popup and audit/certificate flows. The historical checklist below referring to static CSP meta tags applies only if a future static design is reintroduced; it does not describe the current build.

> **Latest CSP repair status: STILL BLOCKED.** The candidate policy restores first-party execution in the browser scenarios described below, but it blocks Adsterra scripts. The browser regression fails and production rollout remains prohibited. This update supersedes earlier claims in this report about static `strict-dynamic` and readiness.

## CSP repair investigation and interim results

- Chromium reported `script-src-elem` violations for parser-inserted Next.js chunks. The static meta policy had hashes for inline scripts but no nonce or CSP-authorized SRI on external script tags. With `strict-dynamic`, Chromium ignores the `'self'` host source. A successful HTTP response or matching inline hashes does not establish execution.
- The installed Next.js guide documents experimental SRI for App Router, but SRI-based authorization and deployed packaging have not been verified for this build. The interim static policy instead permits same-origin script resources and exact inline hashes and removes `strict-dynamic` only for static documents. The dynamic policy remains nonce-based with `strict-dynamic`. No unsafe-inline or unsafe-eval was added to production `script-src`. This is a security tradeoff: same-origin script-serving or upload endpoints become potential script sources and need a complete review. Profile-photo responses inspected so far are owner-authenticated and carry `nosniff`; this is not an exhaustive same-origin endpoint review. The friendly ad iframe inherits the policy and its `bicea.org` scripts are blocked. Do not consider the static policy final until ad execution and the trust model are resolved securely and verified on deployment.
- Saved consent originally produced different server and initial client state. The provider now starts with the server-rendered defaults and reads stored preferences after mount. In managed Chromium, consent dismissal, static homepage→About navigation without a full document reload, back/forward, refresh after saved consent, the analyzer FAQ interaction, login panel mode change, dynamic→static Home navigation, and direct signup UI all proceeded to the final assertions. The test then **failed** on two observed Adsterra CSP violations. The browser test is `node scripts/browser-csp-regression.mjs` against a local production server; it intentionally fails on those violations. Google sign-in, external audit submission/report rendering, all route combinations, all analyzers, theme, certificates and actual creative delivery have not been fully verified.
- Candidate production build succeeded, generated 73/73 pages, and injected CSP into 68 static HTML files; the build lists 13 dynamic page routes plus dynamic APIs. TypeScript passed. ESLint initially passed with 30 existing warnings; a focused lint check passed after the consent change. The full Vitest run with two workers passed 59 files / 658 tests; it began before the consent edit, so affected tests must also be rerun on the final version. An earlier concurrent run failed from timeouts and worker startup failures.
- `docs/dependency-audit-inventory.md` lists all 21 npm findings with installed versions, severity, dependency classification, tree, advisory IDs or dependency chain and npm fix indications; raw audit snapshots are adjacent. Applicability and compatible fixes are **not fully assessed**. The official Next.js advisory list includes additional December 2026 findings beyond GHSA-7v27-pfr2-q832, including GHSA-88fg-wmqf-r2vf and GHSA-v3w4-h9c5-whmh; each must be assessed. GHSA-7v27-pfr2-q832 describes a self-hosted remote-image condition, and Rankly does not configure `images.remotePatterns`; this observation is not a blanket security clearance. See https://github.com/vercel/next.js/security/advisories.
- An isolated `security/readiness-patches` worktree at `.security-readiness` was created from committed HEAD, not from the current uncommitted CSP changes. Its lockfile resolves Next.js and `eslint-config-next` 16.5.2. It is not integrated, and combined build and regression results do not exist yet. Remaining dependency findings and compatible remediation remain open.
- No isolated Vercel preview has been created. The packaging of the modified meta CSP, actual deployed browser behavior, cache headers, certificate freshness and nonce uniqueness remain unverified. Follow the manual preview checklist below after local tests pass. Roll back by redeploying the prior known-good Vercel deployment or reverting the released commit; no production rollout has been performed here.

> **Deployment readiness update, December 21, 2026: BLOCKED.** A real Chromium run found that the static CSP blocks Next.js JavaScript chunks. The earlier HTTP/hash checks below do not establish browser execution or hydration. Do not deploy this build to production until the CSP is corrected and the browser and preview checks below pass.

## Final readiness assessment

- Installed `@playwright/test` as a development dependency and used Playwright-managed Chromium against `next start` on localhost:3015. On `/` and `/about`, Chromium emitted `script-src-elem` violations for the Next.js chunks: the static policy combines hashes and `strict-dynamic`, causing host allowlists including `'self'` to be ignored for parser-inserted external scripts. The pages display prerendered HTML but JavaScript hydration is blocked. Plain link clicks and back/forward in this state do not prove client-side navigation. Fix the CSP without silently weakening the intended security guarantees, then rebuild and repeat the full browser suite.
- Static-to-dynamic, dynamic-to-static, dynamic-to-dynamic client transitions, hard refresh after a hydrated transition, theme interactions, audit submission/report rendering, ads, and Firebase Google popup authentication remain unverified. No conclusion about absence of hydration errors is possible when scripts are blocked.
- No Vercel CLI or linked `.vercel` project was found in this environment; no preview deployment was created or promoted. Consequently Vercel headers, edge cache behavior, preservation of the injected meta policy and script hashes, nonce uniqueness, certificate freshness, and client hydration on Vercel are **unverified**.
- `npm audit` reported 21 vulnerable packages: 3 critical, 2 high, 16 moderate. The critical findings include `cross-spawn` (used by development tooling and `@vercel/blob`'s CLI execution dependency), `vite` (development/test tooling), and `websocket-driver` (Firebase dependency); `ws` is high, and `cheerio` has a moderate transitive advisory. Reachability and patched versions require individual assessment. No security patches were applied or retested. The Next.js advisory [GHSA-7v27-pfr2-q832](https://github.com/vercel/next.js/security/advisories/GHSA-7v27-pfr2-q832) includes 16.4.5 but concerns self-hosted image optimization with attacker-controlled allowed remote images; this project's `next.config.ts` does not configure `images.remotePatterns`, and applicability to the intended Vercel deployment is not established. A complete advisory review remains required.

### Manual and preview verification checklist

1. Correct the CSP, run the production build, and use managed Chromium with the console and Network panel open. Confirm no blocked first-party scripts or hydration errors. Exercise static→static, static→dynamic, dynamic→static and dynamic→dynamic links, hard refresh, back/forward, mobile navigation and theme controls; verify interactions occur without unexpected full-page loads.
2. Submit an audit for an authorized public test site and confirm the completed report and detail views render and persist. Check failure states and service logs; do not use production data for destructive tests.
3. On a preview with properly configured Firebase authorized domains and test credentials, verify sign-in, sign-up, Google popup completion, popup cancellation, and sign-out. Confirm the popup is not blocked by CSP or COOP. Verify Adsterra requests and visible creative with consent granted, and absence when consent is denied; distinguish network/ad-blocking failures from application failures.
4. Deploy the reviewed changes to a separate Vercel preview. Compare response headers and HTML for representative static pages and two consecutive dynamic document requests. Confirm the static CSP meta survives as the first head child, recompute all executable inline-script hashes against the delivered bytes, confirm actual browser script execution, and verify distinct dynamic nonces. Check `x-vercel-cache`, `age`, `cache-control`, prerendered HTML, and repeated requests. Exercise certificate valid/revoked/expired/not-found transitions with test records and verify cache freshness against the documented TTLs. Repeat navigation and hydration checks on the preview.
5. Review the complete current `npm audit` and upstream advisories, apply necessary fixes in a separate branch or worktree, and rerun build, tests, and browser regression. Record residual exposure and exceptions.

### Production rollout and rollback

- Rollout is blocked until all checks above pass, preview results are recorded, and security findings are resolved or explicitly accepted. Confirm environment variables, Firebase authorized domains, cron configuration, and the previous healthy deployment before promoting.
- If production regresses, use Vercel's deployment dashboard to promote the previous known-good deployment, or revert the released commit and redeploy. Verify application and API health afterward; no database migration is described in this change. Monitor Fluid Active CPU, errors, CSP violations, audit timings and cache behavior after rollout.

**Repository:** https://github.com/yashshinde024/rankly  
**Production:** https://rankly.nyxen.in  
**Date:** December 21, 2026  
**Baseline Active CPU:** ~1 hr 14 min / month (39.9% of team usage)

---

## 1. Confirmed Root Causes of Unnecessary Computation

1. **Global dynamic SSR caused by `await headers()` in shared layout and components (Critical)**
   - `src/app/layout.tsx` read `CSP_NONCE_HEADER` via `await headers()`, which opted **every single route** in the application (including all public marketing, blog, resource, analyzer, legal, and educational pages) into `ƒ (Dynamic)` server-side rendering.
   - `src/components/seo/json-ld.tsx` and all 8 analyzer/audit pages (`aeo-analyzer`, `aeo-audit`, `ai-visibility`, `geo-analyzer`, `geo-audit`, `seo-analyzer`, `seo-audit`, `website-analyzer`) also called `await headers()` solely to stamp non-executing `<script type="application/ld+json">` data blocks.
   - **Baseline build:** 77 of 81 route entries were `ƒ (Dynamic)`; only 4 static asset/metadata routes (`apple-icon.png`, `icon.png`, `robots.txt`, `sitemap.xml`) were prerendered.

2. **Global Proxy (Middleware) execution on every document request (Critical)**
   - `src/proxy.ts` matched `/((?!api|_next/static|_next/image|favicon.ico).*)`, executing middleware CPU, UUID generation, and CSP assembly on every public page visit, crawler hit, and bot scan.

3. **Redundant DOM traversals & JSON-LD flattening in the audit parser (High)**
   - `src/lib/seo/parser.ts` executed **7 separate heading DOM queries** (`h1`–`h6` individually plus a combined query) and re-flattened JSON-LD `@graph`/array blocks repeatedly across schema type extraction, `sameAs` counting, and FAQ schema extraction.

4. **Sequential distributed rate-limit previews & Gemini client re-instantiation (Medium)**
   - `src/app/api/audit/route.ts` ran `peekRateLimit(...)` sequentially in a `for` loop instead of in parallel.
   - `src/lib/ai/gemini.ts` constructed a new `GoogleGenAI` client on every request instead of caching per API key.

5. **Uncached public verification/directory API endpoints (Medium)**
   - `/api/verified` and `/api/certificates/[id]` returned `force-dynamic` responses with no `Cache-Control` headers, triggering repeated serverless compute and Firestore reads for identical public data.

6. **Unbounded CSP violation reporting endpoint (Medium)**
   - `src/app/api/csp-report/route.ts` lacked a payload size cap and deduplication/rate cap, allowing noisy browser extensions, third-party scripts, or abuse floods to trigger log spam and wasted CPU.

7. **Repeated `getFirestore(app)` lookup & missing cron operational metrics (Low)**
   - `src/lib/firebase/admin.ts` called `getFirestore(app)` on every `getAdminDb()` call instead of caching the singleton instance.
   - Cron endpoints lacked concise `durationMs` and workload summary logging.

---

## 2. File-by-File Implementation Summary

| File | Change |
| --- | --- |
| `src/app/layout.tsx` | Removed `await headers()` so the root layout is static-first; removed unused `CSP_NONCE_HEADER` import and `nonce` prop from `AdProvider` and JSON-LD `<script>`. |
| `src/components/seo/json-ld.tsx` | Converted `JsonLd` to a synchronous server component without `await headers()`; keeps optional `nonce` prop for dynamic callers. |
| `src/app/{aeo,geo,seo}-{analyzer,audit}/page.tsx`, `src/app/ai-visibility/page.tsx`, `src/app/website-analyzer/page.tsx` | Removed `await headers()` and nonce plumbing so all 8 analyzer/audit pages prerender statically. |
| `src/app/account/page.tsx`, `src/app/account/deletion-pending/page.tsx`, `src/app/account/reactivate/page.tsx`, `src/app/login/page.tsx`, `src/app/signup/page.tsx`, `src/app/forgot-password/page.tsx`, `src/app/onboarding/page.tsx`, `src/app/my-reports/page.tsx` | Explicitly marked `export const dynamic = "force-dynamic"` so sensitive/authenticated routes always render dynamically with a fresh per-request CSP nonce. |
| `src/proxy.ts` | Restricted `config.matcher` strictly to dynamic/sensitive routes (`account`, `account/*`, `login`, `signup`, `forgot-password`, `onboarding`, `my-reports`, `audit/*`, `certificate/*`, `verified`). Public static pages bypass Proxy completely. |
| `src/lib/csp/policy.ts` | Added `buildStaticContentSecurityPolicy(scriptHashes, isDev)` using exact SHA-256 hashes + `'strict-dynamic'` (no `'unsafe-inline'` or `'unsafe-eval'` in `script-src`), sharing directive assembly with `buildContentSecurityPolicy`. |
| `scripts/inject-static-csp.mjs` | New post-build script that computes exact SHA-256 hashes for all executable inline `<script>` elements in every prerendered `.html` file under `.next/server/app` and injects `<meta http-equiv="Content-Security-Policy">` as the first child of `<head>`. |
| `package.json` | Updated `"build"` to `"next build && node scripts/inject-static-csp.mjs"`. |
| `next.config.ts` | Updated security header comment to document the dual static-hash / dynamic-nonce CSP architecture. |
| `src/lib/ads/ad-loader.ts` | Removed inline `<script>window.atOptions = ...</script>` and inline `onload`/`onerror` HTML event handlers; assigns `window.atOptions` directly on the isolated friendly-iframe window and appends the external script via DOM API (`document.createElement("script")` + `addEventListener`), keeping Adsterra compatible with strict `'strict-dynamic'` CSP on static pages without nonces. |
| `src/lib/seo/parser.ts` | Consolidated 7 heading DOM passes into 1 single pass, reused a single compiled `QUESTION_RE` regex, and flattened JSON-LD blocks once into `flattenedNodes` (reused for `@type`, `sameAs`, and FAQ schema extraction). |
| `src/app/api/audit/route.ts` | Parallelized `peekRateLimit` reads with `Promise.all`; preserved existing Gemini quota/invocation contract; added concise stage timing logs (`fetchMs`, `parseMs`, `analyzeMs`, `scoreMs`, `aiMs`, `saveMs`, `totalMs`). |
| `src/lib/ai/gemini.ts` | Cached `GoogleGenAI` client instance per API key across warm invocations. |
| `src/lib/firebase/admin.ts` | Cached the `Firestore` instance singleton alongside the Firebase Admin `App`. |
| `src/app/api/verified/route.ts` | Added `Cache-Control: public, max-age=30, s-maxage=60, stale-while-revalidate=120` on 200 responses and `no-store` on 503. |
| `src/app/api/certificates/[id]/route.ts` | Added bounded `Cache-Control` headers (`s-maxage=120, must-revalidate` for valid 200s; `s-maxage=60` for 409/410; `s-maxage=30` for 404; `no-store` for 503). |
| `src/app/api/csp-report/route.ts` | Added 4 KB streaming byte cap (`413` on oversized `Content-Length` and chunked bodies without buffering unbounded payloads) and per-instance 60s deduplication / max-20-logs-per-window rate cap (FIFO-evicted at 200 keys) to prevent log spam and wasted CPU. |
| `src/app/api/cron/certification-reconciliation/route.ts` | Added concise operational metrics (`durationMs`, processed/completed/failed/scanned/kept/pruned/errors counts). |
| `src/app/api/cron/account-cleanup/route.ts` | Added concise operational metrics (`durationMs`, processed/deleted/incomplete/failed counts). |
| `tests/csp-policy.test.ts` | Added regression tests for Proxy matcher restriction and `buildStaticContentSecurityPolicy` (no `'unsafe-inline'`, no `'unsafe-eval'`, hash deduplication, invalid hash rejection). |
| `tests/static-csp-and-hardening.test.ts` | Added regression tests for `/api/csp-report` streaming byte cap and deduplication, `/api/verified` and `/api/certificates/[id]` `Cache-Control` boundaries across 200/404/409/410/503, and single-pass `parseHtml` heading/JSON-LD parity. |

---

## 3. Before-and-After Route Rendering Classification

| Route Group | Before | After |
| --- | --- | --- |
| `/`, `/_not-found` | `ƒ Dynamic` | `○ Static` |
| `/about`, `/how-it-works`, `/contact`, `/legal` | `ƒ Dynamic` | `○ Static` |
| `/blog` | `ƒ Dynamic` | `○ Static` |
| `/blog/[slug]` (9 articles) | `ƒ Dynamic` | `● SSG` |
| `/resources` | `ƒ Dynamic` | `○ Static` |
| `/resources/[category]/[slug]` (11 guides) | `ƒ Dynamic` | `● SSG` |
| `/resources/library/[id]` (31 curated entries) | `ƒ Dynamic` | `● SSG` |
| `/aeo-analyzer`, `/aeo-audit`, `/ai-visibility`, `/geo-analyzer`, `/geo-audit`, `/seo-analyzer`, `/seo-audit`, `/website-analyzer` | `ƒ Dynamic` | `○ Static` |
| `/apple-icon.png`, `/icon.png`, `/robots.txt`, `/sitemap.xml` | `○ Static` | `○ Static` |
| `/account`, `/account/deletion-pending`, `/account/reactivate`, `/login`, `/signup`, `/forgot-password`, `/onboarding`, `/my-reports` | `ƒ Dynamic` | `ƒ Dynamic` (nonce CSP via Proxy) |
| `/audit/[id]`, `/audit/[id]/details`, `/certificate/[id]`, `/certificate/[id]/print`, `/verified` | `ƒ Dynamic` | `ƒ Dynamic` (nonce CSP via Proxy) |
| All `/api/*` routes | `ƒ Dynamic` | `ƒ Dynamic` (with targeted public CDN caching) |

**Summary:** Converted **68 prerendered HTML pages** from per-request SSR + Proxy execution to **zero-CPU static CDN delivery**.

---

## 4. CSP Architecture & Security Considerations

- **Static public pages (68 HTML files):**
  - Protected by `<meta data-rankly-static-csp="1" http-equiv="Content-Security-Policy" ...>` injected as the **first child of `<head>`** by `scripts/inject-static-csp.mjs`.
  - Uses **exact per-page SHA-256 hashes** of all executable inline `<script>` elements (max 7 hashes per page) + `'strict-dynamic'`.
  - **Zero `'unsafe-inline'`** and **zero `'unsafe-eval'`** in `script-src`.
  - Non-executing `<script type="application/ld+json">` blocks (142 total across static pages) remain valid and indexable.
  - Clickjacking protection on static pages is enforced at the HTTP layer via `X-Frame-Options: DENY` in `next.config.ts`.
  - Adsterra friendly-iframe loader uses DOM API script creation with `addEventListener`, eliminating inline scripts and inline event handlers.
- **Dynamic / sensitive routes (13 page routes):**
  - Still pass through `src/proxy.ts`, which issues a fresh per-request cryptographic nonce in the HTTP `Content-Security-Policy` header with `'nonce-<random>' 'strict-dynamic'`, `frame-ancestors 'none'`, and `report-uri /api/csp-report`.
- **All existing security invariants preserved:**
  - SSRF protection & DNS-pinned fetching unchanged.
  - Auth, ownership checks, email verification, rate limiting, cooldowns, certificate revocation, and account deletion guarantees unchanged.

---

## 5. API Caching Strategy

| Route | Classification | `Cache-Control` |
| --- | --- | --- |
| `GET /api/verified` | Public, bounded freshness | `public, max-age=30, s-maxage=60, stale-while-revalidate=120` (503: `no-store`) |
| `GET /api/certificates/[id]` | Public, bounded freshness | Valid 200: `public, max-age=60, s-maxage=120, must-revalidate`; 409/410: `public, max-age=30, s-maxage=60`; 404: `public, max-age=15, s-maxage=30`; 503: `no-store` |
| `GET /api/badge/[id]` | Public, bounded freshness | Valid 200: `public, max-age=300, s-maxage=300, must-revalidate` (already configured) |
| All `/api/me/*`, `/api/account/*`, `/api/audit/*`, `/api/auth/*`, `/api/cron/*` | Private / Mutation / Cron | Uncached dynamic (`force-dynamic`) |

---

## 6. Validation Results

- **Baseline build:** Passed (77 dynamic, 4 static assets).
- **Final production build (`next build && node scripts/inject-static-csp.mjs`):** Passed — 73/73 routes generated; 68 static HTML files injected with strict SHA-256 CSP (0 skipped, max 7 script hashes/page).
- **TypeScript (`npx tsc --noEmit`):** Passed with **0 errors**.
- **ESLint (`npm run lint`):** Passed with **0 errors** (30 pre-existing unused-variable warnings).
- **Vitest (`npm test`):** **58/58 test files, 651/651 tests passed** + new **1/1 test file, 7/7 tests passed** in `tests/static-csp-and-hardening.test.ts` (total **59/59 files, 658/658 tests**).
- **Live HTTP CSP & SHA-256 Hash Parity (`next start` on port 3015):** **19/19 routes passed, 0 failures**:
  - 10 static routes (`/`, `/about`, `/blog`, `/blog/technical-seo-audit-guide`, `/resources`, `/seo-analyzer`, `/aeo-analyzer`, `/geo-analyzer`, `/legal`, `/contact`): HTTP 200, Proxy bypassed (no per-request CSP header), `X-Frame-Options: DENY`, `<meta data-rankly-static-csp="1">` as the exact first child of `<head>`, **100% of executable inline scripts SHA-256 hashed**, no `'unsafe-inline'`/`'unsafe-eval'` in `script-src`, all JSON-LD blocks valid JSON.
  - 9 dynamic/sensitive routes (`/login`, `/signup`, `/forgot-password`, `/account`, `/onboarding`, `/my-reports`, `/audit/demo`, `/certificate/demo`, `/verified`): HTTP `Content-Security-Policy` header with `'nonce-...'`, `'strict-dynamic'`, `frame-ancestors 'none'`, no static CSP meta tag, and unique nonces verified across consecutive requests to `/login`.
- **Browser regression testing (Chrome DevTools):** *Not completed in this environment* — Chrome remote debugging was unavailable (`DevToolsActivePort` missing). Run interactive browser checks (static↔dynamic navigation, hydration warnings, Firebase Google popup auth, Adsterra rendering, back/forward, hard refresh) on a local Chrome session or Vercel Preview Deployment before final production sign-off.
- **Vercel Preview Deployment & Active CPU telemetry:** *Not available in this environment* (`vercel` CLI not installed). Real Fluid Active CPU savings, CDN `x-vercel-cache: HIT`/`PRERENDER` headers, and packaging survival of `<meta data-rankly-static-csp="1">` must be verified on a real Vercel preview deployment. Stage timings logged by `/api/audit` (`fetchMs`, `parseMs`, `analyzeMs`, `scoreMs`, `aiMs`, `saveMs`, `totalMs`) measure wall-clock duration, not Fluid Active CPU.

---

## 7. Remaining Risks, Bottlenecks & Future Opportunities

1. **Client-side navigation across CSP boundaries:** Needs live Chrome validation (static↔static, static↔dynamic, dynamic↔dynamic, back/forward, hard refresh) to confirm zero CSP violations or React hydration warnings in a real browser.
2. **Vercel preview verification:** Confirm `scripts/inject-static-csp.mjs` output survives Vercel's Build Output packaging and that delivered HTML matches injected SHA-256 hashes verbatim.
3. **`listVerifiedSites()` per-row re-verification:** Currently calls `resolveVerifiedCertificate()` for every row on cache miss even though `validateDirectoryRow()` already validates denormalized fields. CDN caching on `/api/verified` shields steady-state traffic (`s-maxage=60, stale-while-revalidate=120`), kept conservative for strict revocation integrity.
4. **Audit persistence read-back verification:** `POST /api/audit` performs a read-back `getAuditFromFirestore(auditId)` and then `reconcileCertificationForAudit(auditId)` reads the same document again. Eliminating the duplicate read would save 1 Firestore read per new audit without changing semantics.
5. **Cloudflare Web Analytics beacon:** If edge-injected `static.cloudflareinsights.com/beacon.min.js` is enabled in the Cloudflare dashboard, it generates blocked CSP events (by design under `'strict-dynamic'`); disabling auto-injection removes noise.
6. **Heavy report sections:** `VisualChartsSection` and `DetailedChecksTable` use lightweight pure SVG/JSX (no charting library dependency), so client JS overhead is already minimal.

---

## 8. Deployment Requirements & Rollback Instructions

- **Deployment:** Standard Vercel deploy using `npm run build` (no new environment variables, no paid tier, no new external services).
- **Verification in Vercel Observability:**
  1. Open **Vercel Dashboard → Project → Observability → Fluid Active CPU**.
  2. Compare Active CPU per 24h window before and after deployment.
  3. Confirm public routes (`/`, `/blog/*`, `/resources/*`, `/about`, analyzer pages) show `x-vercel-cache: HIT` / `PRERENDER` in response headers.
  4. Confirm sensitive routes (`/login`, `/account`, `/audit/*`, `/certificate/*`) continue returning HTTP `Content-Security-Policy` headers with per-request `'nonce-...'`.
  5. Monitor server logs for `[audit] complete · ... fetchMs=... parseMs=... analyzeMs=... scoreMs=... aiMs=... saveMs=... totalMs=...` and `[cron/*] ... durationMs=...`.
- **Rollback:** Revert the commit in Git and redeploy on Vercel; no database migrations or schema changes are required.
