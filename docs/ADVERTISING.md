# Rankly — Advertising & Monetization Pipeline

Rankly is monetized via an integration with **Adsterra**, delivering responsive ad units across public content routes while preserving high site speed, user privacy, strict CSP security, and complete layout stability (zero CLS).

---

## 1. Centralized Publisher Units

All six official Adsterra ad formats are configured with exact dimensions and keys in `src/lib/ads/ad-config.ts`:

| Slot Type | Format Name | Dimensions | Publisher Key | Script Endpoint |
|---|---|---|---|---|
| `mobile-banner` | Mobile Banner | 320 × 50 | `51b82f11a81576f70182ab97559c87d7` | `https://bicea.org/22/51b82f11a81576f70182ab97559c87d7` |
| `large-vertical` | Large Vertical Banner | 160 × 600 | `16dcb35002b38c1f5d8a200f0165ef46` | `https://bicea.org/22/16dcb35002b38c1f5d8a200f0165ef46` |
| `small-vertical` | Small Vertical Banner | 160 × 300 | `c338df2ed99efc7f70235fcf9bb9ede2` | `https://bicea.org/22/c338df2ed99efc7f70235fcf9bb9ede2` |
| `compact-horizontal`| Compact Horizontal Banner| 468 × 60 | `85e9bf61508a26e68ce2fab5e0313dce` | `https://bicea.org/22/85e9bf61508a26e68ce2fab5e0313dce` |
| `rectangle` | Rectangle Banner | 300 × 250 | `1485664faaee9987cb2ac65fbf0b1caa` | `https://bicea.org/22/1485664faaee9987cb2ac65fbf0b1caa` |
| `desktop-leaderboard`| Desktop Leaderboard | 728 × 90 | `bc7da7d02de5fb5ea7e0689844fb46d0` | `https://bicea.org/22/bc7da7d02de5fb5ea7e0689844fb46d0` |

---

## 2. Friendly Iframe Isolation & Lifecycle Management

### The Global Variable Problem
Adsterra publisher snippets assign configurations to a global `window.atOptions` object. Loading multiple ad snippets directly in the top-level window causes race conditions, configuration clobbering, and DOM placement failures.

### The Implementation: Friendly Iframes
`renderAdsterraUnit()` constructs a same-origin "friendly iframe" matching the exact ad unit dimensions:
- Each unit possesses its own isolated `window` and `document` scope.
- `window.atOptions` is set cleanly inside the iframe scope without affecting other units.
- External scripts are loaded with the per-request CSP nonce.
### Iframe Security Assessment & Same-Origin Trust Model
- The iframe created by `renderAdsterraUnit()` is a **friendly iframe** (same-origin, unrestricted).
- **Isolation Scope**: It provides JavaScript execution and DOM namespace isolation between multiple ad slots, preventing collision over `window.atOptions`.
- **Security Limitation**: It is **not** an HTML5 security sandbox (`sandbox="..."` attribute is intentionally omitted). Adsterra's script loaders require unrestricted DOM manipulation, communication with parent windows, third-party redirects on sponsor clicks, and storage access. Applying HTML5 sandbox restrictions renders the third-party ad tags dysfunctional.
- **Trust Boundary**: Adsterra scripts and their downstream creatives execute with same-origin privileges in the friendly iframe. Security and network boundaries are governed at the perimeter by Rankly's Content Security Policy (`script-src`, `connect-src`, `frame-src`, and `img-src` origin allowlists in `src/proxy.ts`).

### Ad Lifecycle Diagnostics & State Machine
Each `AdSlot` tracks and reflects its operational status via a terminal-state guarded lifecycle state machine (`data-ad-state`):
- `mounted`: AdSlot React component rendered in DOM.
- `visible`: IntersectionObserver triggered within 250px viewport margin.
- `script_requested`: Friendly iframe created and Adsterra script tag injected with pre-bound bridge and direct script event listeners.
- `script_loaded`: Script execution completed in the frame context (verified directly via script element events, never assumed from generic iframe load).
- `render_state_unknown`: Reported following script load. Because Adsterra publisher scripts dynamically stream external creatives and exchange tags without exposing standardized programmatic render callbacks, true creative delivery cannot be authoritatively detected by client-side code alone.
- `timeout`: Triggered if script execution exceeds 15 seconds. Terminal state.
- `error`: Initialization error, invalid configuration, or network failure. Terminal state.
- **Terminal State Guard**: Once an `error` or `timeout` terminal state occurs, late script events are discarded to prevent state corruption. Unmount cleanup clears timers and detaches DOM nodes immediately.

---

## 3. Cookie Consent & GDPR Compliance

- Adsterra ads load with personalized tracking **only** after the visitor grants consent for Advertising cookies via the Cookie Consent banner.
- If consent is denied or not yet given, ads load with non-personalized parameter flag `npa: "1"`.
- Consent choices are persisted across sessions in both `document.cookie` (`rankly_cookie_consent`) and `localStorage` (`rankly_cookie_consent_v1`).

---

## 4. Route Protection & Placement Rules

Ads are strictly forbidden on:
- All authentication pages (`/login`, `/signup`, `/forgot-password`, `/onboarding`)
- Account management (`/account`, `/account/*`)
- Verification & certification viewers (`/certificate/*`, `/verified`)
- Report generation loading states (ads appear on `/audit/[id]` only after results load).

