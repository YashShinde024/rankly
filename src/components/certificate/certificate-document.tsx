import Link from "next/link";
import type { PublicCertificateView } from "@/lib/certification/records";

/* ====================================================================
 * Rankly Certificate of Exceptional Web Visibility — the official
 * issued document (NOT a report page).
 *
 * Design requirements (all deterministic from PublicCertificateView):
 *  - Professional typography, strong hierarchy, double border/frame.
 *  - Seal/emblem (inline SVG, grayscale-safe), certificate number,
 *    official issuer area, substantial whitespace.
 *  - Print-friendly + A4/Letter compatible (see /print route CSS).
 *  - Contains: certificate title, website, overall + SEO/AEO/GEO scores,
 *    certificate ID, audit ID, issue date, verification date, verification
 *    URL, issuer, verification statement, versions, disclaimer.
 * ==================================================================== */

const SITE_URL = "https://rankly.nyxen.in";

function fmtDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "—";
  return new Date(ms).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

/**
 * Render the official certificate document as self-contained HTML.
 * Shared verbatim by the /certificate/[id]/print route so the page and any
 * future PDF pipeline render byte-identical markup.
 */
export function renderCertificateDocumentHtml(cert: PublicCertificateView): string {
  const issued = fmtDate(cert.certifiedAt);
  const verifiedUrl = `${SITE_URL}/certificate/${encodeURIComponent(cert.auditId)}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Rankly Certificate — ${cert.certificateId} — ${cert.domain}</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #F5F5F3; }
  body {
    font-family: Georgia, "Times New Roman", serif;
    color: #121214;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
  }
  .sheet { width: 100%; max-width: 820px; padding: 24px; }
  .print-controls {
    max-width: 820px; margin: 0 auto 14px auto;
    display: flex; justify-content: space-between; align-items: center;
    font-family: "Segoe UI", system-ui, sans-serif; font-size: 13px; color: #444;
  }
  .print-controls a { color: #121214; }
  .print-controls button {
    font-family: inherit; font-size: 13px; padding: 8px 16px;
    background: #121214; color: #fff; border: none; cursor: pointer;
  }
  .cert-frame {
    background: #FFFFFF;
    border: 3px solid #121214;
    outline: 1px solid #121214;
    outline-offset: 6px;
    padding: 52px 56px 44px 56px;
    position: relative;
  }
  .cert-inner {
    border: 1px solid #121214;
    padding: 44px 40px 36px 40px;
    text-align: center;
  }
  .kicker {
    font-family: "Courier New", monospace;
    font-size: 10px; letter-spacing: 0.35em; text-transform: uppercase;
    color: #66666E; margin: 0 0 18px 0;
  }
  .seal { margin: 0 auto 14px auto; display: block; }
  h1 {
    font-size: 34px; letter-spacing: 0.28em; font-weight: 700;
    margin: 6px 0 4px 0; text-transform: uppercase;
  }
  .cert-of {
    font-family: "Courier New", monospace;
    font-size: 12px; letter-spacing: 0.3em; text-transform: uppercase;
    color: #66666E; margin: 0 0 26px 0;
  }
  .presented { font-size: 13px; color: #66666E; margin: 0 0 6px 0; font-style: italic; }
  .domain { font-size: 30px; font-weight: 700; margin: 0 0 6px 0; word-break: break-all; }
  .rule { width: 160px; height: 2px; background: #121214; margin: 18px auto; }
  .scores { display: flex; justify-content: center; gap: 48px; margin: 10px 0 22px 0; }
  .scores .big { font-family: "Courier New", monospace; font-size: 54px; font-weight: 700; line-height: 1; }
  .scores .den { font-size: 18px; color: #8C8C94; font-weight: 400; }
  .scores .lbl {
    font-family: "Courier New", monospace; font-size: 10px; letter-spacing: 0.25em;
    text-transform: uppercase; color: #8C8C94; margin-top: 6px;
  }
  .pillar-scores { display: flex; justify-content: center; gap: 40px; margin-bottom: 26px; }
  .pillar-scores .p { min-width: 90px; }
  .pillar-scores .pv { font-family: "Courier New", monospace; font-size: 26px; font-weight: 700; }
  .pillar-scores .pl {
    font-family: "Courier New", monospace; font-size: 9px; letter-spacing: 0.25em;
    text-transform: uppercase; color: #8C8C94; margin-top: 3px;
  }
  .meta {
    display: grid; grid-template-columns: 1fr 1fr; gap: 8px 40px;
    max-width: 560px; margin: 0 auto 24px auto; text-align: left;
    font-family: "Courier New", monospace; font-size: 11px;
  }
  .meta .k { color: #8C8C94; letter-spacing: 0.12em; text-transform: uppercase; }
  .meta .v { color: #121214; font-weight: 700; word-break: break-all; text-align: right; }
  .statement { font-size: 13.5px; font-style: italic; color: #333; max-width: 560px; margin: 0 auto 8px auto; line-height: 1.6; }
  .issuer {
    margin-top: 26px; display: flex; justify-content: space-between; align-items: flex-end;
    max-width: 560px; margin-left: auto; margin-right: auto; gap: 24px;
  }
  .issuer .brand { text-align: left; }
  .issuer .brand .name { font-weight: 700; font-size: 15px; letter-spacing: 0.12em; text-transform: uppercase; }
  .issuer .brand .sub { font-family: "Courier New", monospace; font-size: 10px; color: #8C8C94; margin-top: 2px; }
  .issuer .sig {
    font-family: "Courier New", monospace; font-style: italic; font-size: 16px;
    border-top: 1px solid #121214; padding-top: 6px; min-width: 190px; text-align: center;
  }
  .issuer .sig .role { font-size: 9px; letter-spacing: 0.2em; text-transform: uppercase; color: #8C8C94; font-style: normal; display: block; margin-top: 3px; }
  .foot {
    margin-top: 24px; padding-top: 14px; border-top: 1px solid #EFEFEA;
    font-family: "Courier New", monospace; font-size: 9.5px; color: #8C8C94;
    line-height: 1.7;
  }
  .foot .url { color: #121214; font-weight: 700; word-break: break-all; }
  .serial {
    position: absolute; top: 18px; right: 22px;
    font-family: "Courier New", monospace; font-size: 10px; letter-spacing: 0.15em;
    color: #66666E;
  }
  @media print {
    html, body { background: #FFFFFF; }
    body { display: block; min-height: auto; }
    .sheet { padding: 0; max-width: none; }
    .print-controls { display: none !important; }
    .cert-frame { outline-offset: 5px; }
  }
</style>
</head>
<body>
  <div class="print-controls">
    <span>Official document — best printed at 100% scale</span>
    <span><button onclick="window.print()">Print / Save as PDF</button></span>
  </div>
  <div class="sheet">
    <div class="cert-frame">
      <span class="serial">${cert.certificateId}</span>
      <div class="cert-inner">
        <p class="kicker">Rankly Website Intelligence</p>
        <svg class="seal" width="92" height="92" viewBox="0 0 120 120" role="img" aria-label="Rankly certification seal" xmlns="http://www.w3.org/2000/svg">
          <circle cx="60" cy="60" r="56" fill="#FFFFFF" stroke="#121214" stroke-width="3"/>
          <circle cx="60" cy="60" r="48" fill="none" stroke="#121214" stroke-width="1" stroke-dasharray="4 3"/>
          <defs><path id="certseal" d="M60,60 m-39,0 a39,39 0 1,1 78,0 a39,39 0 1,1 -78,0" fill="none"/></defs>
          <text font-family="monospace, monospace" font-size="10" font-weight="700" letter-spacing="2.2" fill="#121214"><textPath href="#certseal" startOffset="2">RANKLY CERTIFIED &#183; RANKLY CERTIFIED &#183;</textPath></text>
          <path d="M44 61 l11 11 l21 -25" fill="none" stroke="#121214" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="60" y="97" text-anchor="middle" font-family="monospace, monospace" font-size="13" font-weight="700" fill="#121214">${cert.overallScore}/100</text>
        </svg>
        <h1>Rankly Certificate</h1>
        <p class="cert-of">Certificate of Exceptional Web Visibility</p>
        <p class="presented">This certifies that the website</p>
        <p class="domain">${cert.domain}</p>
        <div class="rule"></div>
        <div class="scores">
          <div>
            <div class="big">${cert.overallScore}<span class="den">/100</span></div>
            <div class="lbl">Rankly Score</div>
          </div>
        </div>
        <div class="pillar-scores">
          <div class="p"><div class="pv">${cert.seoScore}</div><div class="pl">SEO</div></div>
          <div class="p"><div class="pv">${cert.aeoScore}</div><div class="pl">AEO</div></div>
          <div class="p"><div class="pv">${cert.geoScore}</div><div class="pl">GEO</div></div>
        </div>
        <div class="meta">
          <span class="k">Certificate No.</span><span class="v">${cert.certificateId}</span>
          <span class="k">Audit ID</span><span class="v">${cert.auditId}</span>
          <span class="k">Issue Date</span><span class="v">${issued}</span>
          <span class="k">Confidence</span><span class="v">${cert.confidencePercent ?? "—"}%</span>
          <span class="k">Rubric Version</span><span class="v">v${cert.scoreVersion}</span>
          <span class="k">Verification</span><span class="v">v${cert.verificationVersion}</span>
        </div>
        <p class="statement">has achieved a Rankly overall score of ${cert.overallScore} out of 100, with pillar scores of
        ${cert.seoScore} (SEO), ${cert.aeoScore} (AEO) and ${cert.geoScore} (GEO), meeting every Rankly
        certification quality gate under rubric v${cert.scoreVersion} on the issue date shown above.</p>
        <div class="issuer">
          <div class="brand">
            <div class="name">Rankly by Nyxen</div>
            <div class="sub">Issuer · rankly.nyxen.in</div>
          </div>
          <div class="sig">Rankly Deterministic Engine<span class="role">Authorized Issuer</span></div>
        </div>
        <div class="foot">
          <div>Verify this certificate at <span class="url">${verifiedUrl}</span></div>
          <div>Verification date: ${issued}. Certificates remain verifiable only while the underlying audit
          is public, unexpired, and still qualifies; superseded or expired certificates stop verifying automatically.</div>
          <div>This certificate attests solely to Rankly audit performance under rubric v${cert.scoreVersion}. It does not
          guarantee Google rankings, search placement, AI citations, traffic, or outcomes on any external platform.</div>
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
