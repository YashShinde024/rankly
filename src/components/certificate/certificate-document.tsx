import Link from "next/link";
import type { PublicCertificateView } from "@/lib/certification/records";

/* ====================================================================
 * Rankly Certificate of Exceptional Web Visibility — the official
 * issued document (NOT a report page, NOT the verification page).
 *
 * Art direction: "modern digital institute / technology accreditation".
 * Premium monochrome base (#121214 on white), one restrained spectral
 * hairline, technical grid + ghost monogram at near-invisible opacity,
 * precision hairlines, micro-labels, generous negative space, vector seal.
 * No gradients-as-decoration, no clip-art, no gold foil, no shadows.
 *
 * Format: A4 LANDSCAPE, exactly one page (page-break-inside: avoid),
 * acceptable on US Letter landscape and browser "Save as PDF" at 100%.
 * Screen fallback: horizontally scrollable scaled preview preserving
 * proportions — never reflowed into a dashboard.
 *
 * Security: every interpolated value is HTML-escaped; no external fonts,
 * assets, or scripts. The document is inert markup + CSS.
 * ==================================================================== */

const SITE_URL = "https://rankly.nyxen.in";

/** Escape every interpolated scalar — this HTML is injected verbatim. */
function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function fmtDateLong(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "—";
  return new Date(ms).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function fmtDateShort(d: Date): string {
  return d.toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
}

/**
 * Render the official certificate document as self-contained HTML.
 * Shared verbatim by the /certificate/[id]/print route so the page and any
 * future PDF pipeline render byte-identical markup.
 */
import {
  getOfficialLogoDataUri,
  renderOfficialCertificationSeal,
  renderOfficialNyxenIssuerSeal,
  getFounderSignatureDataUri,
} from "@/lib/branding/assets";

export function renderCertificateDocumentHtml(cert: PublicCertificateView): string {
  const issued = fmtDateLong(cert.certifiedAt);
  const verifiedOn = fmtDateShort(new Date());
  const verifiedUrl = `${SITE_URL}/certificate/${encodeURIComponent(cert.certificateId)}`;
  const overall = Number.isFinite(cert.overallScore) ? Math.round(cert.overallScore) : 0;
  const seo = Number.isFinite(cert.seoScore) ? Math.round(cert.seoScore) : 0;
  const aeo = Number.isFinite(cert.aeoScore) ? Math.round(cert.aeoScore) : 0;
  const geo = Number.isFinite(cert.geoScore) ? Math.round(cert.geoScore) : 0;

  const logoUri = getOfficialLogoDataUri();
  const certSealSvg = renderOfficialCertificationSeal(124, overall);
  const nyxenSealSvg = renderOfficialNyxenIssuerSeal(88);
  const signatureUri = getFounderSignatureDataUri();

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Rankly Certificate — ${esc(cert.certificateId)} — ${esc(cert.domain)}</title>
<style>
  @page { size: A4 landscape; margin: 9mm; }
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #EFEFEA; }
  body {
    font-family: Georgia, "Times New Roman", serif;
    color: #121214;
    display: flex; align-items: center; justify-content: center;
    min-height: 100vh; padding: 28px 20px;
  }
  .rkl-print-controls {
    width: 100%; max-width: 1020px; margin: 0 auto 12px auto;
    display: flex; justify-content: space-between; align-items: center; gap: 12px;
    font-family: "Segoe UI", system-ui, sans-serif; font-size: 12.5px; color: #55555A;
  }
  .rkl-print-controls button {
    font-family: inherit; font-size: 12.5px; padding: 9px 18px;
    background: #121214; color: #fff; border: none; cursor: pointer;
  }
  /* One ceremonial page: fixed landscape aspect on screen, natural flow in print. */
  .rkl-sheet { width: 100%; max-width: 1020px; }
  .rkl-cert {
    position: relative; overflow: hidden; background: #FFFFFF;
    border: 2px solid #121214; outline: 1px solid #121214; outline-offset: 5px;
    aspect-ratio: 1.586; display: flex; flex-direction: column;
    page-break-inside: avoid; break-inside: avoid;
  }
  /* Near-invisible technical grid + ghost monogram. */
  .rkl-cert::before {
    content: ""; position: absolute; inset: 0; pointer-events: none;
    background-image:
      linear-gradient(rgba(18,18,20,0.045) 1px, transparent 1px),
      linear-gradient(90deg, rgba(18,18,20,0.045) 1px, transparent 1px);
    background-size: 28px 28px;
  }
  .rkl-ghost {
    position: absolute; right: -2%; bottom: -14%; pointer-events: none;
    font-family: Georgia, serif; font-size: 340px; line-height: 1; font-weight: 700;
    color: transparent; -webkit-text-stroke: 1px rgba(18,18,20,0.07);
  }
  .rkl-inner {
    position: relative; flex: 1; margin: 26px; border: 1px solid #121214;
    padding: 24px 38px 20px 38px; display: flex; flex-direction: column;
  }
  .rkl-corner { position: absolute; width: 14px; height: 14px; border: 0 solid #121214; }
  .rkl-corner.tl { top: -1px; left: -1px; border-top-width: 3px; border-left-width: 3px; }
  .rkl-corner.tr { top: -1px; right: -1px; border-top-width: 3px; border-right-width: 3px; }
  .rkl-corner.bl { bottom: -1px; left: -1px; border-bottom-width: 3px; border-left-width: 3px; }
  .rkl-corner.br { bottom: -1px; right: -1px; border-bottom-width: 3px; border-right-width: 3px; }

  /* TOP HEADER: Exactly ONE Rankly logo + typography subtitle */
  .rkl-top { display: flex; justify-content: space-between; align-items: center; }
  .rkl-brand-lockup { display: flex; flex-direction: column; gap: 3px; }
  .rkl-brand-logo { height: 26px; width: auto; display: block; }
  .rkl-brand-sub { font-family: "Courier New", monospace; font-size: 8.5px; letter-spacing: 0.28em; color: #66666E; text-transform: uppercase; }
  .rkl-certno { text-align: right; font-family: "Courier New", monospace; }
  .rkl-certno .k { font-size: 8px; letter-spacing: 0.28em; color: #8C8C94; }
  .rkl-certno .v { font-size: 12.5px; font-weight: 700; letter-spacing: 0.08em; margin-top: 2px; }
  .rkl-certno .status-tag { display: inline-block; font-size: 7.5px; font-weight: 700; letter-spacing: 0.15em; color: #059669; margin-top: 2px; }

  /* CENTER: Clear authoritative hierarchy */
  .rkl-title { text-align: center; margin-top: 6px; }
  .rkl-h1 { font-size: 24px; font-weight: 700; letter-spacing: 0.14em; margin: 4px 0 0 0; text-transform: uppercase; }
  .rkl-spectral { width: 160px; height: 2px; margin: 8px auto 0 auto;
    background: linear-gradient(90deg, #2563EB, #7C3AED, #DB2777); }
  .rkl-certifies { font-style: italic; font-size: 12px; color: #66666E; margin: 7px 0 2px 0; }
  .rkl-domain { font-size: 30px; font-weight: 700; margin: 0; word-break: break-all; line-height: 1.15; }

  .rkl-mid { display: flex; align-items: center; gap: 28px; margin-top: 10px; }
  .rkl-seal-wrapper { flex-shrink: 0; }
  .rkl-pillars { display: flex; gap: 24px; }
  .rkl-pillar .pv { font-family: "Courier New", monospace; font-size: 24px; font-weight: 700; }
  .rkl-pillar .pl { font-family: "Courier New", monospace; font-size: 8px; letter-spacing: 0.3em; color: #8C8C94; margin-top: 2px; }
  .rkl-pillar .bar { width: 54px; height: 3px; background: #EFEFEA; margin-top: 4px; }
  .rkl-pillar .bar i { display: block; height: 100%; background: #121214; }
  .rkl-statement { font-size: 10.5px; font-style: italic; color: #3B3B40; line-height: 1.55; margin: 0; max-width: 530px; }

  .rkl-rule { border: none; border-top: 1px solid #121214; margin: 10px 0 8px 0; }

  /* BOTTOM: Nyxen Issuer Seal on Left, Central Metadata, Founder Signature on Right */
  .rkl-bottom { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-top: auto; }
  .rkl-bottom-left { display: flex; align-items: center; gap: 14px; }
  .rkl-issuer-seal-wrap { flex-shrink: 0; }

  .rkl-meta { display: grid; grid-template-columns: auto auto; gap: 2px 14px;
    font-family: "Courier New", monospace; font-size: 8.5px; }
  .rkl-meta .k { color: #8C8C94; letter-spacing: 0.12em; }
  .rkl-meta .v { color: #121214; font-weight: 700; text-align: right; word-break: break-all; }

  /* Founder signature block */
  .rkl-sig-block { text-align: center; width: 195px; flex-shrink: 0; }
  .rkl-sig-img { width: auto; max-width: 185px; height: 46px; object-fit: contain; margin: 0 auto 2px auto; display: block; }
  .rkl-sig-fallback { height: 38px; border-bottom: 1px solid #D4D4D0; margin: 0 auto 4px auto; width: 140px; }
  .rkl-sig-line { border-top: 1px solid #121214; padding-top: 3px; }
  .rkl-sig-name { font-family: "Courier New", monospace; font-size: 9.5px; font-weight: 700; letter-spacing: 0.08em; color: #121214; }
  .rkl-sig-title { font-family: "Courier New", monospace; font-size: 7.5px; letter-spacing: 0.14em; color: #8C8C94; margin-top: 1px; }

  .rkl-verify { text-align: right; }
  .rkl-verify .k { font-family: "Courier New", monospace; font-size: 7.5px; letter-spacing: 0.28em; color: #059669; font-weight: 700; }
  .rkl-verify .url { font-family: "Courier New", monospace; font-size: 9px; font-weight: 700; margin-top: 2px; word-break: break-all; }
  .rkl-verify .issuer { font-family: "Courier New", monospace; font-size: 8px; color: #8C8C94; margin-top: 2px; }
  .rkl-disclaimer { font-family: "Courier New", monospace; font-size: 7px; line-height: 1.5;
    color: #9E9EA4; margin: 6px 0 0 0; max-width: 100%; }

  .rkl-scroll { overflow-x: auto; }
  @media (max-width: 720px) {
    .rkl-sheet { min-width: 640px; }
    body { justify-content: flex-start; }
  }
  @media print {
    html, body { background: #FFFFFF; }
    body { display: block; min-height: auto; padding: 0; }
    .rkl-print-controls { display: none !important; }
    .rkl-sheet { max-width: none; }
    .rkl-cert { aspect-ratio: auto; height: calc(100vh - 4px); outline-offset: 4px; }
    .rkl-scroll { overflow: visible; }
  }
</style>
</head>
<body>
  <div style="width:100%;max-width:1020px;">
  <div class="rkl-print-controls">
    <span>Official document — print at 100% scale · A4 landscape</span>
    <span><button type="button" onclick="window.print()">Print / Save as PDF</button></span>
  </div>
  <div class="rkl-scroll">
  <div class="rkl-sheet">
    <div class="rkl-cert" role="img" aria-label="Rankly Certificate of Exceptional Web Visibility issued to ${esc(cert.domain)}">
      <span class="rkl-ghost" aria-hidden="true">R</span>
      <div class="rkl-inner">
        <span class="rkl-corner tl" aria-hidden="true"></span>
        <span class="rkl-corner tr" aria-hidden="true"></span>
        <span class="rkl-corner bl" aria-hidden="true"></span>
        <span class="rkl-corner br" aria-hidden="true"></span>

        <!-- TOP: ONE Official Rankly Logo + Subtle 'by Nyxen' + Certificate No. + Status -->
        <div class="rkl-top">
          <div class="rkl-brand-lockup">
            ${
              logoUri
                ? `<img src="${logoUri}" alt="Rankly" class="rkl-brand-logo" />`
                : `<div class="rkl-wordmark" style="font-family:'Courier New',monospace;font-size:16px;font-weight:800;letter-spacing:0.3em;">RANKLY</div>`
            }
            <span class="rkl-brand-sub">Rankly by Nyxen</span>
          </div>
          <div class="rkl-certno">
            <div class="k">CERTIFICATE NO.</div>
            <div class="v">${esc(cert.certificateId)}</div>
            <div class="status-tag">&#x2713; CURRENTLY CERTIFIED</div>
          </div>
        </div>

        <!-- CENTER: Main Credential Statements -->
        <div class="rkl-title">
          <h1 class="rkl-h1">Certificate of Exceptional Web Visibility</h1>
          <div class="rkl-spectral" aria-hidden="true"></div>
          <p class="rkl-certifies">This certifies that</p>
          <p class="rkl-domain">${esc(cert.domain)}</p>
        </div>

        <!-- MID: Official Rankly Certification Seal + Score Metrics -->
        <div class="rkl-mid">
          <div class="rkl-seal-wrapper" aria-hidden="true">
            ${certSealSvg}
          </div>
          <div style="flex:1;min-width:0;">
            <div class="rkl-pillars">
              <div class="rkl-pillar"><div class="pv">${seo}</div><div class="pl">SEO</div><div class="bar"><i style="width:${seo}%"></i></div></div>
              <div class="rkl-pillar"><div class="pv">${aeo}</div><div class="pl">AEO</div><div class="bar"><i style="width:${aeo}%"></i></div></div>
              <div class="rkl-pillar"><div class="pv">${geo}</div><div class="pl">GEO</div><div class="bar"><i style="width:${geo}%"></i></div></div>
            </div>
            <p class="rkl-statement" style="margin-top:8px;">has demonstrated exceptional measured web visibility —
            overall ${overall}/100 (SEO ${seo} · AEO ${aeo} · GEO ${geo}), meeting every Rankly certification
            quality gate under rubric v${esc(cert.scoreVersion)} on ${esc(issued)}.</p>
          </div>
        </div>

        <hr class="rkl-rule">

        <!-- BOTTOM: Nyxen Issuer Seal + Metadata + Verification Link + Founder Signature -->
        <div class="rkl-bottom">
          <div class="rkl-bottom-left">
            <div class="rkl-issuer-seal-wrap" aria-hidden="false">
              ${nyxenSealSvg}
            </div>
            <div class="rkl-meta">
              <span class="k">AUDIT ID</span><span class="v">${esc(cert.auditId)}</span>
              <span class="k">ISSUE DATE</span><span class="v">${esc(issued)}</span>
              <span class="k">VERIFIED</span><span class="v">${esc(verifiedOn)}</span>
              <span class="k">RUBRIC / VERIF.</span><span class="v">v${esc(cert.scoreVersion)} / v${esc(cert.verificationVersion)}</span>
              <span class="k">CONFIDENCE</span><span class="v">${cert.confidencePercent ?? "—"}%</span>
            </div>
          </div>

          <div class="rkl-verify">
            <div class="k">&#x2713; VERIFY THIS CREDENTIAL</div>
            <div class="url">${esc(verifiedUrl)}</div>
            <div class="issuer">Product Issuer: Nyxen · rankly.nyxen.in</div>
          </div>

          <!-- Official Founder Signature Block -->
          <div class="rkl-sig-block">
            ${
              signatureUri
                ? `<img src="${signatureUri}" alt="Yash Shinde — Founder, Nyxen" class="rkl-sig-img" />`
                : `<div class="rkl-sig-fallback" aria-hidden="true"></div>`
            }
            <div class="rkl-sig-line">
              <div class="rkl-sig-name">Yash Shinde</div>
              <div class="rkl-sig-title">Founder, Nyxen</div>
            </div>
          </div>
        </div>

        <p class="rkl-disclaimer">Certification reflects Rankly&apos;s measured website-intelligence assessment only and does not
        guarantee search rankings, AI citations, traffic, conversions, or outcomes on any external platform. The official
        verification page remains authoritative — this document is valid only while the credential verifies there.</p>
      </div>
  </div>
  </div>
  </div>
</body>
</html>`;
}

/** Non-print toolbar shown above the document on the /print page. */
export function CertificateDocumentToolbar({ auditId }: { auditId: string }) {
  return (
    <div className="mx-auto max-w-4xl px-6 pt-10 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <Link
        href={`/certificate/${encodeURIComponent(auditId)}`}
        className="font-mono text-xs text-[#66666E] hover:text-[#121214] underline underline-offset-4"
      >
        ← Back to verification
      </Link>
      <span className="font-mono text-xs text-[#8C8C94]">Use “Print / Save as PDF” in the toolbar inside the document</span>
    </div>
  );
}
