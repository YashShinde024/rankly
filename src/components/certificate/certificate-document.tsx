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
export function renderCertificateDocumentHtml(cert: PublicCertificateView): string {
  const issued = fmtDateLong(cert.certifiedAt);
  const verifiedOn = fmtDateShort(new Date());
  const verifiedUrl = `${SITE_URL}/certificate/${encodeURIComponent(cert.auditId)}`;
  const overall = Number.isFinite(cert.overallScore) ? Math.round(cert.overallScore) : 0;
  const seo = Number.isFinite(cert.seoScore) ? Math.round(cert.seoScore) : 0;
  const aeo = Number.isFinite(cert.aeoScore) ? Math.round(cert.aeoScore) : 0;
  const geo = Number.isFinite(cert.geoScore) ? Math.round(cert.geoScore) : 0;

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
    padding: 30px 44px 24px 44px; display: flex; flex-direction: column;
  }
  .rkl-corner { position: absolute; width: 14px; height: 14px; border: 0 solid #121214; }
  .rkl-corner.tl { top: -1px; left: -1px; border-top-width: 3px; border-left-width: 3px; }
  .rkl-corner.tr { top: -1px; right: -1px; border-top-width: 3px; border-right-width: 3px; }
  .rkl-corner.bl { bottom: -1px; left: -1px; border-bottom-width: 3px; border-left-width: 3px; }
  .rkl-corner.br { bottom: -1px; right: -1px; border-bottom-width: 3px; border-right-width: 3px; }

  .rkl-top { display: flex; justify-content: space-between; align-items: flex-start; }
  .rkl-brand { display: flex; align-items: center; gap: 10px; }
  .rkl-mark { width: 26px; height: 26px; }
  .rkl-wordmark { font-family: "Courier New", monospace; font-size: 15px; font-weight: 700; letter-spacing: 0.42em; }
  .rkl-org { font-family: "Courier New", monospace; font-size: 8.5px; letter-spacing: 0.3em; color: #8C8C94; margin-top: 3px; }
  .rkl-certno { text-align: right; font-family: "Courier New", monospace; }
  .rkl-certno .k { font-size: 8px; letter-spacing: 0.28em; color: #8C8C94; }
  .rkl-certno .v { font-size: 12.5px; font-weight: 700; letter-spacing: 0.08em; margin-top: 3px; }

  .rkl-title { text-align: center; margin-top: 14px; }
  .rkl-kicker { font-family: "Courier New", monospace; font-size: 9.5px; letter-spacing: 0.5em; color: #66666E; margin: 0; }
  .rkl-h1 { font-size: 30px; font-weight: 700; letter-spacing: 0.12em; margin: 8px 0 0 0; text-transform: uppercase; }
  .rkl-spectral { width: 180px; height: 2px; margin: 10px auto 0 auto;
    background: linear-gradient(90deg, #2563EB, #7C3AED, #DB2777); }
  .rkl-certifies { font-style: italic; font-size: 12.5px; color: #66666E; margin: 10px 0 2px 0; }
  .rkl-domain { font-size: 34px; font-weight: 700; margin: 0; word-break: break-all; line-height: 1.15; }

  .rkl-mid { display: flex; align-items: center; gap: 34px; margin-top: 14px; }
  .rkl-medal { position: relative; width: 118px; height: 118px; flex-shrink: 0; }
  .rkl-medal svg { display: block; }
  .rkl-medal .score { position: absolute; inset: 0; display: flex; flex-direction: column;
    align-items: center; justify-content: center; font-family: "Courier New", monospace; }
  .rkl-medal .score b { font-size: 30px; font-weight: 700; line-height: 1; }
  .rkl-medal .score span { font-size: 8px; letter-spacing: 0.24em; color: #8C8C94; margin-top: 2px; }
  .rkl-pillars { display: flex; gap: 30px; }
  .rkl-pillar .pv { font-family: "Courier New", monospace; font-size: 27px; font-weight: 700; }
  .rkl-pillar .pl { font-family: "Courier New", monospace; font-size: 8.5px; letter-spacing: 0.3em; color: #8C8C94; margin-top: 2px; }
  .rkl-pillar .bar { width: 64px; height: 3px; background: #EFEFEA; margin-top: 6px; }
  .rkl-pillar .bar i { display: block; height: 100%; background: #121214; }
  .rkl-statement { font-size: 11.5px; font-style: italic; color: #3B3B40; line-height: 1.65; margin: 0; max-width: 560px; }

  .rkl-rule { border: none; border-top: 1px solid #121214; margin: 14px 0 10px 0; }
  .rkl-bottom { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; margin-top: auto; }
  .rkl-meta { display: grid; grid-template-columns: auto auto; gap: 3px 22px;
    font-family: "Courier New", monospace; font-size: 9.5px; }
  .rkl-meta .k { color: #8C8C94; letter-spacing: 0.14em; }
  .rkl-meta .v { color: #121214; font-weight: 700; text-align: right; word-break: break-all; }
  .rkl-verify { text-align: right; }
  .rkl-verify .k { font-family: "Courier New", monospace; font-size: 8.5px; letter-spacing: 0.3em; color: #059669; font-weight: 700; }
  .rkl-verify .url { font-family: "Courier New", monospace; font-size: 10px; font-weight: 700; margin-top: 4px; word-break: break-all; }
  .rkl-verify .issuer { font-family: "Courier New", monospace; font-size: 9px; color: #8C8C94; margin-top: 4px; }
  .rkl-disclaimer { font-family: "Courier New", monospace; font-size: 7.5px; line-height: 1.7;
    color: #9E9EA4; margin: 10px 0 0 0; max-width: 100%; }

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

        <div class="rkl-top">
          <div class="rkl-brand">
            <svg class="rkl-mark" viewBox="0 0 24 24" role="img" aria-label="Rankly mark" xmlns="http://www.w3.org/2000/svg">
              <rect x="0.75" y="0.75" width="22.5" height="22.5" rx="6" fill="#121214"/>
              <path d="M7 12.5L10.5 16L17 8.5" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <div>
              <div class="rkl-wordmark">RANKLY</div>
              <div class="rkl-org">WEBSITE INTELLIGENCE</div>
            </div>
          </div>
          <div class="rkl-certno">
            <div class="k">CERTIFICATE NO.</div>
            <div class="v">${esc(cert.certificateId)}</div>
          </div>
        </div>

        <div class="rkl-title">
          <p class="rkl-kicker">Rankly Certification</p>
          <h1 class="rkl-h1">Certificate of Exceptional Web Visibility</h1>
          <div class="rkl-spectral" aria-hidden="true"></div>
          <p class="rkl-certifies">This certifies that</p>
          <p class="rkl-domain">${esc(cert.domain)}</p>
        </div>

        <div class="rkl-mid">
          <div class="rkl-medal" aria-hidden="true">
            <svg width="118" height="118" viewBox="0 0 118 118" xmlns="http://www.w3.org/2000/svg">
              <circle cx="59" cy="59" r="55" fill="none" stroke="#121214" stroke-width="2.5"/>
              <circle cx="59" cy="59" r="48" fill="none" stroke="#121214" stroke-width="1" stroke-dasharray="3 3"/>
              <path d="M48 60 l8 8 l16 -19" fill="none" stroke="#059669" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <div class="score"><b>${overall}</b><span>/ 100</span></div>
          </div>
          <div style="flex:1;min-width:0;">
            <div class="rkl-pillars">
              <div class="rkl-pillar"><div class="pv">${seo}</div><div class="pl">SEO</div><div class="bar"><i style="width:${seo}%"></i></div></div>
              <div class="rkl-pillar"><div class="pv">${aeo}</div><div class="pl">AEO</div><div class="bar"><i style="width:${aeo}%"></i></div></div>
              <div class="rkl-pillar"><div class="pv">${geo}</div><div class="pl">GEO</div><div class="bar"><i style="width:${geo}%"></i></div></div>
            </div>
            <p class="rkl-statement" style="margin-top:10px;">has demonstrated exceptional measured web visibility —
            overall ${overall}/100 (SEO ${seo} · AEO ${aeo} · GEO ${geo}), meeting every Rankly certification
            quality gate under rubric v${esc(cert.scoreVersion)} on ${esc(issued)}.</p>
          </div>
        </div>

        <hr class="rkl-rule">
        <div class="rkl-bottom">
          <div class="rkl-meta">
            <span class="k">AUDIT ID</span><span class="v">${esc(cert.auditId)}</span>
            <span class="k">ISSUE DATE</span><span class="v">${esc(issued)}</span>
            <span class="k">VERIFIED</span><span class="v">${esc(verifiedOn)}</span>
            <span class="k">RUBRIC / VERIF.</span><span class="v">v${esc(cert.scoreVersion)} / v${esc(cert.verificationVersion)}</span>
            <span class="k">CONFIDENCE</span><span class="v">${cert.confidencePercent ?? "—"}%</span>
          </div>
          <div class="rkl-verify">
            <div class="k">✓ VERIFY THIS CREDENTIAL</div>
            <div class="url">${esc(verifiedUrl)}</div>
            <div class="issuer">Issued by Rankly by Nyxen · rankly.nyxen.in</div>
          </div>
        </div>
        <p class="rkl-disclaimer">Certification reflects Rankly&apos;s measured website-intelligence assessment only and does not
        guarantee search rankings, AI citations, traffic, conversions, or outcomes on any external platform. The official
        verification page remains authoritative — this document is valid only while the credential verifies there.</p>
      </div>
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
