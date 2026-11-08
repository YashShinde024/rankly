import fs from "fs";
import path from "path";

/**
 * Canonical Rankly Brand Asset System.
 *
 * Single source of truth for official branding across:
 * - Badges (SVG embeddable, zero external request dependency)
 * - Printable Certificate Documents (A4 landscape, zero external network dependency)
 * - Verification Page & UI components
 * - PDF Generation pipeline
 */

let cachedLogoBase64: string | null = null;
let cachedByNyxenBase64: string | null = null;
let cachedNyxenBase64: string | null = null;

function readAssetBase64(filename: string): string | null {
  try {
    const filePath = path.join(process.cwd(), "public", "branding", filename);
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath).toString("base64");
    }
  } catch {
    // Fail silently in environments without fs
  }
  return null;
}

/** Official Rankly full wordmark logo (base64 data URI). */
export function getOfficialLogoDataUri(): string {
  if (!cachedLogoBase64) {
    cachedLogoBase64 = readAssetBase64("rankly-logo.png");
  }
  return cachedLogoBase64 ? `data:image/png;base64,${cachedLogoBase64}` : "";
}

/** Official 'Rankly by Nyxen' lockup (base64 data URI). */
export function getOfficialByNyxenDataUri(): string {
  if (!cachedByNyxenBase64) {
    cachedByNyxenBase64 = readAssetBase64("rankly-by-nyxen.png");
  }
  return cachedByNyxenBase64 ? `data:image/png;base64,${cachedByNyxenBase64}` : "";
}

/** Official Nyxen logo (base64 data URI). */
export function getOfficialNyxenLogoDataUri(): string {
  if (!cachedNyxenBase64) {
    cachedNyxenBase64 = readAssetBase64("nyxen-logo.png");
  }
  return cachedNyxenBase64 ? `data:image/png;base64,${cachedNyxenBase64}` : "";
}

/**
 * Official Certification Authority Attribution.
 *
 * Founder: Yash Shinde, Founder, Nyxen
 * Authority: Rankly Certification Authority · Nyxen
 *
 * Requirements:
 * - Employs a dignified typographic credential authority block.
 * - Zero external graphic or handwritten signature asset dependency.
 * - NEVER synthesizes or fabricates a faux script font or fake handwriting.
 */
export function getFounderSignatureDataUri(): string | null {
  return null;
}

export function isFounderSignatureConfigured(): boolean {
  return false;
}

/** Diagnostic helper preserved for test compatibility. */
export function _setCachedSignatureForTesting(_value: string | null): void {
  // Typographic authority block is always active
}

/**
 * Official Rankly Certification Seal (SVG string).
 *
 * Pure, print-safe, monochrome-compatible vector accreditation seal.
 * Zero external font or image dependencies.
 *
 * @param sizePx Diameter in pixels (default 120)
 * @param score Authoritative overall score (default 100, exact number)
 */
export function renderOfficialCertificationSeal(sizePx = 120, score: number = 100): string {
  const s = Math.max(32, Math.min(360, Math.floor(sizePx)));
  const scoreLabel = typeof score === "number" && Number.isFinite(score) ? String(Math.round(score)) : "100";

  return `
<svg width="${s}" height="${s}" viewBox="0 0 120 120" role="img" aria-label="Rankly Certified Official Seal — ${scoreLabel}/100" xmlns="http://www.w3.org/2000/svg">
  <!-- Outer precision double ring -->
  <circle cx="60" cy="60" r="56" fill="#FFFFFF" stroke="#121214" stroke-width="2.5"/>
  <circle cx="60" cy="60" r="49" fill="none" stroke="#121214" stroke-width="0.75" stroke-dasharray="2 2"/>
  
  <!-- Circular text path -->
  <defs>
    <path id="rkl-seal-arc" d="M60,60 m-41,0 a41,41 0 1,1 82,0 a41,41 0 1,1 -82,0" fill="none"/>
  </defs>
  
  <text font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, monospace, sans-serif" font-size="8.5" font-weight="800" letter-spacing="2.4" fill="#121214">
    <textPath href="#rkl-seal-arc" startOffset="3">
      RANKLY CERTIFIED &#x2022; EXCEPTIONAL VISIBILITY &#x2022;
    </textPath>
  </text>
  
  <!-- Inner medallion -->
  <circle cx="60" cy="60" r="32" fill="#FBFBFA" stroke="#121214" stroke-width="1.5"/>
  
  <!-- Central official verification checkmark -->
  <path d="M49 60 L57 68 L73 50" fill="none" stroke="#121214" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
  
  <!-- Authoritative score indicator -->
  <text x="60" y="81" text-anchor="middle" font-family="monospace, 'Courier New', sans-serif" font-size="9" font-weight="700" fill="#121214">
    ${scoreLabel}/100
  </text>
</svg>
`.trim();
}

/**
 * Official Nyxen Product Issuer Seal (SVG string).
 *
 * Distinct authority element certifying: "Rankly is issued by Nyxen".
 * Pure vector accreditation seal, print-safe, monochrome-compatible.
 *
 * @param sizePx Diameter in pixels (default 96)
 */
export function renderOfficialNyxenIssuerSeal(sizePx = 96): string {
  const s = Math.max(32, Math.min(360, Math.floor(sizePx)));
  const nyxenLogoUri = getOfficialNyxenLogoDataUri();

  return `
<svg width="${s}" height="${s}" viewBox="0 0 100 100" role="img" aria-label="Nyxen Product Issuer Official Seal — Issued by Nyxen" xmlns="http://www.w3.org/2000/svg">
  <title>Nyxen Product Issuer Official Seal</title>
  <desc>Authentic Product Issuer Seal — Rankly issued by Nyxen</desc>
  <!-- Outer precision ring -->
  <circle cx="50" cy="50" r="47" fill="#FFFFFF" stroke="#121214" stroke-width="2"/>
  <circle cx="50" cy="50" r="42" fill="none" stroke="#121214" stroke-width="0.75" stroke-dasharray="2 1.5"/>

  <!-- Circular text path for Issuer Attribution -->
  <defs>
    <path id="nyxen-issuer-arc" d="M50,50 m-34,0 a34,34 0 1,1 68,0 a34,34 0 1,1 -68,0" fill="none"/>
  </defs>

  <text font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, monospace, sans-serif" font-size="7" font-weight="800" letter-spacing="2.1" fill="#121214">
    <textPath href="#nyxen-issuer-arc" startOffset="2">
      NYXEN &#x2022; PRODUCT ISSUER &#x2022; RANKLY &#x2022;
    </textPath>
  </text>

  <!-- Inner medallion -->
  <circle cx="50" cy="50" r="25" fill="#FBFBFA" stroke="#121214" stroke-width="1.25"/>

  ${
    nyxenLogoUri
      ? `<image href="${nyxenLogoUri}" x="30" y="38" width="40" height="24" preserveAspectRatio="xMidYMid meet" />`
      : `
    <!-- Center geometric mark fallback -->
    <polygon points="50,33 63,55 37,55" fill="none" stroke="#121214" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="50" cy="48" r="3" fill="#121214"/>
  `
  }
</svg>
`.trim();
}

/**
 * Self-contained SVG representation of the official Rankly Mark for embedding
 * in badges and SVG credentials without external file references.
 */
export function renderOfficialBadgeMarkSvg(size = 24): string {
  const s = Math.max(12, Math.min(96, Math.floor(size)));
  // Compact geometric vector of the official monochrome Rankly mark. Kept
  // inline so embeddable badges have no image, CORS, or CSP dependency.
  return `
  <g transform="translate(0, 0)">
    <rect x="0" y="0" width="${s}" height="${s}" rx="${s * 0.25}" fill="#121214"/>
    <path d="M${s * 0.29} ${s * 0.52} L${s * 0.44} ${s * 0.67} L${s * 0.71} ${s * 0.35}" fill="none" stroke="#FFFFFF" stroke-width="${s * 0.09}" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  `.trim();
}
