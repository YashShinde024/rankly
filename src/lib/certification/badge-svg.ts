import { PublicCertificateView } from "./records";
import { BADGE_VERSION } from "./badge-signature";

export type BadgeVariant = "compact" | "standard" | "detailed";

export type BadgeState = "valid" | "expired" | "superseded" | "unavailable";

export function xmlEscape(str: unknown): string {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Clean SVG inline Rankly mark (Diamond shield mark with internal check).
 */
const RANKLY_MARK_SVG = `
<g transform="translate(0, 0)">
  <rect x="0" y="0" width="24" height="24" rx="6" fill="#121214"/>
  <path d="M7 12.5L10.5 16L17 8.5" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
</g>
`;

/**
 * Inactive / Fallback badge renderer.
 * Returns a neutral, professional, non-certified status badge.
 */
export function renderInactiveBadgeSvg({
  state,
  variant = "standard",
}: {
  state: "expired" | "superseded" | "unavailable";
  variant?: BadgeVariant;
}): string {
  const label =
    state === "expired"
      ? "CERTIFICATION EXPIRED"
      : state === "superseded"
      ? "CERTIFICATION NO LONGER VALID"
      : "CERTIFICATION UNAVAILABLE";

  if (variant === "compact") {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 170 42" width="170" height="42" role="img" aria-label="Rankly — ${xmlEscape(label)}">
  <title>Rankly Certification Status</title>
  <desc>${xmlEscape(label)}</desc>
  <rect width="170" height="42" rx="6" fill="#FFFFFF" stroke="#EFEFEA" stroke-width="1.5"/>
  <rect x="1.5" y="1.5" width="3" height="39" rx="1.5" fill="#8C8C94"/>
  <text x="14" y="17" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9" font-weight="700" letter-spacing="1.2" fill="#8C8C94">RANKLY</text>
  <text x="14" y="30" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8" font-weight="600" letter-spacing="0.5" fill="#66666E">${xmlEscape(label)}</text>
</svg>`;
  }

  if (variant === "detailed") {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120" width="320" height="120" role="img" aria-label="Rankly — ${xmlEscape(label)}">
  <title>Rankly Certification Status</title>
  <desc>${xmlEscape(label)}</desc>
  <rect width="320" height="120" rx="8" fill="#FFFFFF" stroke="#EFEFEA" stroke-width="1.5"/>
  <rect x="0" y="0" width="320" height="4" rx="2" fill="#8C8C94"/>
  <g transform="translate(18, 22)">
    <text x="0" y="16" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="800" letter-spacing="1.5" fill="#121214">RANKLY</text>
    <text x="0" y="36" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" letter-spacing="0.5" fill="#DC2626">${xmlEscape(label)}</text>
    <text x="0" y="58" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" fill="#8C8C94">Status verified by authoritative Rankly records.</text>
    <text x="0" y="74" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9" fill="#8C8C94">Visit rankly.nyxen.in to view current evaluations.</text>
  </g>
</svg>`;
  }

  // standard default
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 84" width="260" height="84" role="img" aria-label="Rankly — ${xmlEscape(label)}">
  <title>Rankly Certification Status</title>
  <desc>${xmlEscape(label)}</desc>
  <rect width="260" height="84" rx="8" fill="#FFFFFF" stroke="#EFEFEA" stroke-width="1.5"/>
  <rect x="0" y="0" width="260" height="3.5" rx="1.5" fill="#8C8C94"/>
  <g transform="translate(16, 22)">
    <text x="0" y="14" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="800" letter-spacing="1.5" fill="#8C8C94">RANKLY</text>
    <text x="0" y="33" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="700" letter-spacing="0.5" fill="#4B5563">${xmlEscape(label)}</text>
    <text x="0" y="49" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9" fill="#9CA3AF">rankly.nyxen.in</text>
  </g>
</svg>`;
}

/**
 * Valid Certified Badge SVG renderer.
 */
export function renderCertifiedBadgeSvg({
  cert,
  signature,
  variant = "standard",
}: {
  cert: PublicCertificateView;
  signature: string;
  variant?: BadgeVariant;
}): string {
  const safeDomain = xmlEscape(cert.domain);
  const safeCertId = xmlEscape(cert.certificateId);
  const score = Math.round(cert.overallScore);
  const seo = Math.round(cert.seoScore);
  const aeo = Math.round(cert.aeoScore);
  const geo = Math.round(cert.geoScore);

  if (variant === "compact") {
    // 170 x 44 — optimized for footers, sidebars, compact headers
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 170 44" width="170" height="44" role="img" aria-label="Rankly Certified — ${score}/100">
  <!-- badgeVersion: ${BADGE_VERSION} | sig: ${xmlEscape(signature)} -->
  <title>Rankly Certified — ${score}/100</title>
  <desc>Certified by Rankly with an overall visibility score of ${score}/100</desc>
  <rect width="170" height="44" rx="6" fill="#FFFFFF" stroke="#121214" stroke-width="1.5"/>
  <g transform="translate(10, 10)">
    ${RANKLY_MARK_SVG}
  </g>
  <g transform="translate(42, 16)">
    <text x="0" y="0" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="8" font-weight="800" letter-spacing="1.2" fill="#121214">RANKLY CERTIFIED</text>
    <text x="0" y="12" font-family="monospace, -apple-system, sans-serif" font-size="8" font-weight="600" fill="#059669">&#x2713; VERIFIED</text>
  </g>
  <g transform="translate(136, 27)">
    <text x="0" y="0" text-anchor="middle" font-family="monospace, 'Courier New', sans-serif" font-size="16" font-weight="700" fill="#121214">${score}</text>
  </g>
</svg>`;
  }

  if (variant === "detailed") {
    // 320 x 150 — showcase for product landing, about pages, press pages
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 150" width="320" height="150" role="img" aria-label="Rankly Certified — ${safeDomain} — ${score}/100">
  <!-- badgeVersion: ${BADGE_VERSION} | cert: ${safeCertId} | sig: ${xmlEscape(signature)} -->
  <title>Rankly Certified — ${safeDomain}</title>
  <desc>Exceptional Web Visibility certification issued to ${safeDomain} with score ${score}/100. SEO: ${seo}, AEO: ${aeo}, GEO: ${geo}.</desc>
  <rect width="320" height="150" rx="8" fill="#FFFFFF" stroke="#121214" stroke-width="1.8"/>
  <rect x="1.5" y="1.5" width="317" height="4" rx="2" fill="#121214"/>
  
  <!-- Header cluster -->
  <g transform="translate(18, 18)">
    ${RANKLY_MARK_SVG}
    <text x="32" y="11" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9" font-weight="800" letter-spacing="1.5" fill="#121214">RANKLY CERTIFIED</text>
    <text x="32" y="22" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="7.5" font-weight="500" letter-spacing="0.2" fill="#66666E">Exceptional Web Visibility</text>
  </g>

  <!-- Domain & Certificate ID -->
  <g transform="translate(18, 56)">
    <text x="0" y="11" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="13" font-weight="700" fill="#121214">${safeDomain}</text>
    <text x="0" y="24" font-family="monospace, 'Courier New', sans-serif" font-size="8" font-weight="500" fill="#8C8C94">Cert No. ${safeCertId}</text>
  </g>

  <!-- Overall score right aligned -->
  <g transform="translate(268, 54)">
    <text x="0" y="12" text-anchor="middle" font-family="monospace, 'Courier New', sans-serif" font-size="28" font-weight="700" fill="#121214">${score}</text>
    <text x="0" y="23" text-anchor="middle" font-family="monospace, 'Courier New', sans-serif" font-size="7" font-weight="600" letter-spacing="0.5" fill="#8C8C94">/ 100</text>
  </g>

  <!-- Pillar metrics bar -->
  <line x1="18" y1="92" x2="302" y2="92" stroke="#EFEFEA" stroke-width="1"/>
  <g transform="translate(18, 112)">
    <text x="0" y="0" font-family="monospace, 'Courier New', sans-serif" font-size="11" font-weight="700" fill="#121214">${seo} <tspan font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="8" font-weight="600" fill="#8C8C94">SEO</tspan></text>
    <text x="75" y="0" font-family="monospace, 'Courier New', sans-serif" font-size="11" font-weight="700" fill="#121214">${aeo} <tspan font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="8" font-weight="600" fill="#8C8C94">AEO</tspan></text>
    <text x="150" y="0" font-family="monospace, 'Courier New', sans-serif" font-size="11" font-weight="700" fill="#121214">${geo} <tspan font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="8" font-weight="600" fill="#8C8C94">GEO</tspan></text>
  </g>

  <!-- Verified footer -->
  <line x1="18" y1="126" x2="302" y2="126" stroke="#EFEFEA" stroke-width="1"/>
  <g transform="translate(18, 139)">
    <text x="0" y="0" font-family="monospace, -apple-system, sans-serif" font-size="8" font-weight="700" fill="#059669">&#x2713; VERIFIED BY RANKLY</text>
    <text x="284" y="0" text-anchor="end" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="7.5" font-weight="500" fill="#8C8C94">rankly.nyxen.in</text>
  </g>
</svg>`;
  }

  // standard (default) — 280 x 92
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 92" width="280" height="92" role="img" aria-label="Rankly Certified — ${safeDomain} — ${score}/100">
  <!-- badgeVersion: ${BADGE_VERSION} | cert: ${safeCertId} | sig: ${xmlEscape(signature)} -->
  <title>Rankly Certified — ${safeDomain}</title>
  <desc>Certified by Rankly for Exceptional Web Visibility with score ${score}/100</desc>
  <rect width="280" height="92" rx="8" fill="#FFFFFF" stroke="#121214" stroke-width="1.8"/>
  <rect x="1.5" y="1.5" width="277" height="3" rx="1.5" fill="#121214"/>

  <!-- Brand header -->
  <g transform="translate(16, 15)">
    ${RANKLY_MARK_SVG}
    <text x="32" y="11" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="9" font-weight="800" letter-spacing="1.4" fill="#121214">RANKLY CERTIFIED</text>
    <text x="32" y="21" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="7" font-weight="500" fill="#66666E">Exceptional Web Visibility</text>
  </g>

  <!-- Domain -->
  <g transform="translate(16, 54)">
    <text x="0" y="0" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="700" fill="#121214">${safeDomain}</text>
  </g>

  <!-- Score pill right -->
  <g transform="translate(230, 40)">
    <text x="0" y="0" text-anchor="middle" font-family="monospace, 'Courier New', sans-serif" font-size="22" font-weight="700" fill="#121214">${score}</text>
    <text x="0" y="10" text-anchor="middle" font-family="monospace, 'Courier New', sans-serif" font-size="7" font-weight="600" fill="#8C8C94">/ 100</text>
  </g>

  <!-- Verified footer -->
  <line x1="16" y1="69" x2="264" y2="69" stroke="#EFEFEA" stroke-width="1"/>
  <g transform="translate(16, 81)">
    <text x="0" y="0" font-family="monospace, -apple-system, sans-serif" font-size="7.5" font-weight="700" fill="#059669">&#x2713; VERIFIED BY RANKLY</text>
    <text x="248" y="0" text-anchor="end" font-family="monospace, 'Courier New', sans-serif" font-size="7" font-weight="500" fill="#8C8C94">${safeCertId}</text>
  </g>
</svg>`;
}
