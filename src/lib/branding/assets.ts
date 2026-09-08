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
let cachedMarkBase64: string | null = null;
let cachedByNyxenBase64: string | null = null;
let cachedNyxenBase64: string | null = null;
let cachedSignatureBase64: string | null = null;
let signatureAssetChecked = false;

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

/** Official Rankly mark icon (base64 data URI). */
export function getOfficialMarkDataUri(): string {
  if (!cachedMarkBase64) {
    cachedMarkBase64 = readAssetBase64("rankly-mark.png");
  }
  return cachedMarkBase64 ? `data:image/png;base64,${cachedMarkBase64}` : "";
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
 * Generic canonical brand asset data URL resolver.
 * Reads directly from public/branding/<filename> server-side and returns
 * an inline data URI without exposing filesystem paths.
 */
export function getBrandAssetDataUrl(filename: string): string | null {
  const base64 = readAssetBase64(filename);
  if (!base64) return null;
  const ext = path.extname(filename).toLowerCase();
  const mimeType = ext === ".svg" ? "image/svg+xml" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : "image/png";
  return `data:${mimeType};base64,${base64}`;
}

/**
 * Official Founder Signature integration point.
 *
 * Founder: Yash Shinde, Founder, Nyxen
 * Asset: public/branding/yash-shinde-signature.png
 *
 * Requirements:
 * - Transparent background, high resolution, monochrome/print-safe.
 * - If missing, returns null so caller renders an authentic, dignified
 *   typographic credential block with accessible fallback.
 * - NEVER synthesizes or fabricates a faux script font or fake handwriting.
 */
export function getFounderSignatureDataUri(): string | null {
  if (!signatureAssetChecked) {
    cachedSignatureBase64 = readAssetBase64("yash-shinde-signature.png");
    if (!cachedSignatureBase64) {
      // Also check underscore alias if present
      cachedSignatureBase64 = readAssetBase64("yash_shinde_signature.png");
    }
    signatureAssetChecked = true;
    if (!cachedSignatureBase64 && process.env.NODE_ENV !== "test") {
      console.warn("[branding] yash-shinde-signature.png missing in public/branding — certificate will render dignified typographic fallback.");
    }
  }
  return cachedSignatureBase64 ? `data:image/png;base64,${cachedSignatureBase64}` : null;
}

export function isFounderSignatureConfigured(): boolean {
  return getFounderSignatureDataUri() !== null;
}

/** Test/diagnostic helper to simulate missing or reloaded signature asset. */
export function _setCachedSignatureForTesting(value: string | null): void {
  cachedSignatureBase64 = value;
  signatureAssetChecked = true;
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
  const markUri = getOfficialMarkDataUri();
  if (markUri) {
    return `<image href="${markUri}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet" />`;
  }
  // Safe fallback if file read is not possible
  return `
  <g transform="translate(0, 0)">
    <rect x="0" y="0" width="${size}" height="${size}" rx="${size * 0.25}" fill="#121214"/>
    <path d="M${size * 0.29} ${size * 0.52} L${size * 0.44} ${size * 0.67} L${size * 0.71} ${size * 0.35}" fill="none" stroke="#FFFFFF" stroke-width="${size * 0.09}" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  `.trim();
}
