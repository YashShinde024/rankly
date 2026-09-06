import fs from "fs";
import path from "path";
import { isRanklyCertified } from "@/lib/certification/eligibility";
import type {
  AuditCategory,
  AuditCheck,
  AuditConfidence,
  PageIntelligence,
  PillarArea,
  PillarScoreBreakdown,
  RemediationItem,
  ScoreCeiling,
  ScoreImpactFactor,
  SeoAuditReport,
  SignalMatrixEntry,
  UnverifiedItem,
} from "@/types/audit";

/* ====================================================================
 * Rankly Website Intelligence Report — print/PDF document generator.
 *
 * Renders the COMPLETE deterministic audit report as a single
 * self-contained, print-friendly HTML document (the /pdf route serves
 * it inline so the browser print dialog can save it as PDF).
 *
 * Design rules:
 *  - Reuse SeoAuditReport data verbatim. No second scoring system, no
 *    recomputed values, no AI influence on scores or certification.
 *  - Every evaluated check and every report-intelligence field present
 *    in the report is rendered; nothing is compacted away to save pages.
 *  - Optional (v2) fields are guarded so legacy persisted reports
 *    without them still render.
 *  - Static SVG/CSS visuals only — no interactive browser behavior.
 *  - Long tables use <thead> so print engines repeat headers across
 *    pages; long finding blocks flow naturally (no clipped rows).
 * ==================================================================== */

function escapeHtml(str: string | undefined | null): string {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/** Escape any scalar (strings, numbers, booleans) for HTML output. */
function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  return escapeHtml(String(value));
}

/** Format a number, or an em dash when absent/invalid. */
function num(value: unknown): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : "—";
}

/**
 * Honest rubric label for display: shows the actual stored version, or
 * "unknown" when absent. Never manufactures a legacy version number.
 */
function rubricLabel(value: unknown): string {
  return typeof value === "string" && value.length > 0 ? `v${text(value)}` : "unknown";
}

let cachedLogoBase64: string | null = null;
function getRanklyLogoBase64(): string {
  if (cachedLogoBase64) return cachedLogoBase64;
  try {
    const p = path.join(process.cwd(), "public", "branding", "rankly-logo.png");
    if (fs.existsSync(p)) {
      cachedLogoBase64 = fs.readFileSync(p).toString("base64");
      return cachedLogoBase64;
    }
  } catch {}
  return "";
}

/* ------------------------------------------------------------------ */
/*  CERTIFICATION                                                      */
/*                                                                     */
/*  Eligibility is the single canonical rule in                        */
/*  @/lib/certification/eligibility (rubric v3 gates: overall ≥ 98,    */
/*  every pillar ≥ 97, confidence ≥ 95%, no critical/high findings,    */
/*  no active ceiling, current rubric version). Re-exported here so    */
/*  existing import sites keep working.                                */
/* ------------------------------------------------------------------ */

export { isRanklyCertified };

/**
 * Reusable Rankly certification seal (inline SVG, no remote assets).
 * Monochrome-safe: dark strokes on white print cleanly in grayscale
 * as well as in color. The rendered score is the report's own overall
 * score — never rounded, never hardcoded.
 */
export function renderCertificationSeal(sizePx = 120, score: number = 100): string {
  const s = Math.max(32, Math.min(320, Math.floor(sizePx)));
  const label = typeof score === "number" && Number.isFinite(score) ? String(score) : "100";
  return (
    `<svg width="${s}" height="${s}" viewBox="0 0 120 120" role="img" aria-label="Rankly Certified seal" xmlns="http://www.w3.org/2000/svg">` +
    `<circle cx="60" cy="60" r="56" fill="#FFFFFF" stroke="#121214" stroke-width="3"/>` +
    `<circle cx="60" cy="60" r="48" fill="none" stroke="#121214" stroke-width="1" stroke-dasharray="4 3"/>` +
    `<defs><path id="rkl-seal-arc" d="M60,60 m-39,0 a39,39 0 1,1 78,0 a39,39 0 1,1 -78,0" fill="none"/></defs>` +
    `<text font-family="monospace, monospace" font-size="10" font-weight="700" letter-spacing="2.2" fill="#121214">` +
    `<textPath href="#rkl-seal-arc" startOffset="2">RANKLY CERTIFIED &#183; RANKLY CERTIFIED &#183;</textPath></text>` +
    `<path d="M44 61 l11 11 l21 -25" fill="none" stroke="#121214" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<text x="60" y="97" text-anchor="middle" font-family="monospace, monospace" font-size="13" font-weight="700" fill="#121214">${escapeHtml(label)}/100</text>` +
    `</svg>`
  );
}

/* ------------------------------------------------------------------ */
/*  Shared fragments                                                   */
/* ------------------------------------------------------------------ */

function sectionBanner(num: string, title: string, subtitle?: string): string {
  return (
    `<div class="section-banner"><span class="section-num">${text(num)}</span> ${text(title)}` +
    (subtitle ? `<span class="section-sub">${text(subtitle)}</span>` : "") +
    `</div>`
  );
}

function checkStatusMeta(check: AuditCheck): { label: string; cls: string } {
  if (check.notVerified) return { label: "NOT VERIFIED", cls: "st-nv" };
  if (check.status === "pass") return { label: "PASS", cls: "st-pass" };
  if (check.status === "warning") return { label: "WARNING", cls: "st-warn" };
  return { label: "CRITICAL", cls: "st-crit" };
}

function signalStatusMeta(status: SignalMatrixEntry["status"]): { label: string; cls: string } {
  if (status === "PASS") return { label: "PASS", cls: "st-pass" };
  if (status === "WARN") return { label: "WARN", cls: "st-warn" };
  if (status === "FAIL") return { label: "FAIL", cls: "st-crit" };
  return { label: "NOT VERIFIED", cls: "st-nv" };
}

function valueText(check: AuditCheck): string {
  if (check.value !== undefined && check.value !== null && String(check.value) !== "") {
    return String(check.value);
  }
  if (check.notVerified) return "Evidence unavailable";
  return check.status === "pass" ? "Standard compliant" : "Action required";
}

/* ------------------------------------------------------------------ */
/*  Section 01 — Executive summary                                     */
/* ------------------------------------------------------------------ */

function buildExecutiveSummary(report: SeoAuditReport): string {
  const keyIssues = report.executiveSummary?.keyIssues ?? [];
  const confidence: AuditConfidence | undefined = report.auditConfidence;
  let html =
    sectionBanner("01", "Executive Summary") +
    `<div class="exec-summary-box">` +
    `<div class="exec-headline">${text(report.executiveSummary?.headline)}</div>` +
    `<div class="exec-sub">${text(report.executiveSummary?.subheadline)}</div>` +
    `</div>`;
  if (keyIssues.length > 0) {
    html +=
      `<div class="subhead">Key diagnostic signals</div><ol class="num-list">` +
      keyIssues.map((k, i) => `<li><span class="li-num">${String(i + 1).padStart(2, "0")}</span> ${text(k)}</li>`).join("") +
      `</ol>`;
  }
  html +=
    `<table class="kv-table"><tbody>` +
    `<tr><td class="kv-key">Overall score</td><td class="kv-val">${num(report.overallScore)} / 100 — ${text(report.scoreInterpretation)}</td></tr>` +
    (report.pageType ? `<tr><td class="kv-key">Page classified as</td><td class="kv-val">${text(report.pageType)}</td></tr>` : "") +
    `<tr><td class="kv-key">Checks evaluated</td><td class="kv-val">${num(report.summary?.totalChecks)} total · ${num(report.summary?.passedCount)} passed · ${num(report.summary?.warningCount)} warnings · ${num(report.summary?.criticalCount)} critical</td></tr>` +
    `</tbody></table>`;
  if (confidence) {
    html +=
      `<div class="note-box"><div class="subhead">Audit confidence — ${num(confidence.percent)}%</div>` +
      `<div class="muted">Evidence coverage: HTML ${confidence.htmlFetched ? "collected" : "missing"} · robots ${confidence.robotsChecked ? "checked" : "not checked"} · sitemap ${confidence.sitemapChecked ? "checked" : "not checked"} · structured data ${confidence.structuredDataParsed ? "parsed" : "not parsed"}.</div>` +
      (confidence.notes && confidence.notes.length > 0
        ? `<ul class="bullets">` + confidence.notes.map((n) => `<li>${text(n)}</li>`).join("") + `</ul>`
        : "") +
      `<div class="muted small">Confidence describes how complete the evidence collection was — it is not a quality score of the website.</div></div>`;
  }
  return html;
}

/* ------------------------------------------------------------------ */
/*  Section 02 — Score & pillar overview                               */
/* ------------------------------------------------------------------ */

function buildScoreOverview(report: SeoAuditReport): string {
  const pillars = [
    { title: "Search (SEO)", data: report.pillars?.seo },
    { title: "Answers (AEO)", data: report.pillars?.aeo },
    { title: "Generative (GEO)", data: report.pillars?.geo },
  ];
  const ceilings: ScoreCeiling[] = report.scoreCeilings ?? [];
  const raw = report.rawPillarScores;
  const accounting = report.scoreAccounting;
  const breakdown = report.pillarBreakdown;
  const deductions = report.scoreDeductions ?? [];

  let html =
    sectionBanner("02", "Score & Pillar Overview") +
    `<div class="score-overview"><div><div class="brand-sub caps">OVERALL SCORE</div>` +
    `<div class="score-big">${num(report.overallScore)}<span class="score-den">/100</span></div></div>` +
    `<div class="score-meta"><div>Status: <strong>${text(report.scoreInterpretation)}</strong> · Page type: <strong>${text(report.pageType ?? "—")}</strong></div>` +
    `<div>Errors: <strong>${num(report.summary?.criticalCount)}</strong> · Warnings: <strong>${num(report.summary?.warningCount)}</strong> · Passed: <strong>${num(report.summary?.passedCount)}</strong></div>` +
    `<div>Analyzed <strong>${text(report.formattedDate)}</strong> · Target: <strong class="wrap">${text(report.url)}</strong></div></div></div>`;

  html += `<div class="pillars-grid">` + pillars.map((p) => {
    const d = p.data;
    if (!d) return "";
    const w = typeof d.score === "number" ? Math.max(0, Math.min(100, d.score)) : 0;
    return (
      `<div class="pillar-card"><div class="pillar-title">${text(p.title)}</div>` +
      `<div class="pillar-score">${num(d.score)}<span class="pillar-den">/100</span></div>` +
      `<div class="pillar-verdict">${text(d.verdict)}</div>` +
      `<div class="pillar-summary">${text(d.summary)}</div>` +
      `<div class="pillar-meta">${num(d.signalsCount)} signals evaluated</div>` +
      `<div class="pillar-bar"><div class="pillar-bar-fill" style="width:${w}%"></div></div></div>`
    );
  }).join("") + `</div>`;

  if (ceilings.length > 0) {
    html +=
      `<div class="warn-box"><div class="subhead">Score ceilings and overall gates applied</div><ul class="bullets">` +
      ceilings.map((c) => {
        const isOverall = c.pillar === "Overall";
        const rawVal = !isOverall && raw ? raw[c.pillar.toLowerCase() as "seo" | "aeo" | "geo"] : undefined;
        // Canonical finals straight from the engine — never recomputed here.
        const finalVal = isOverall
          ? report.overallScore
          : breakdown
            ? breakdown[c.pillar.toLowerCase() as "seo" | "aeo" | "geo"]?.final
            : undefined;
        const label = isOverall ? "Overall score" : text(c.pillar);
        return (
          `<li><strong>${label}</strong> capped at <strong>${num(c.ceiling)}</strong> — ${text(c.reason)}` +
          (typeof rawVal === "number" && typeof finalVal === "number"
            ? ` <span class="muted">(raw ${rawVal} · final ${finalVal})</span>`
            : typeof finalVal === "number"
              ? ` <span class="muted">(final ${finalVal})</span>`
              : "") +
          ` <span class="muted">[${text(c.code)}]</span></li>`
        );
      }).join("") + `</ul></div>`;
  } else if (raw) {
    html += `<div class="note-box"><span class="muted">No score ceilings applied. Raw pillar scores — SEO ${num(raw.seo)} · AEO ${num(raw.aeo)} · GEO ${num(raw.geo)}.</span></div>`;
  }

  // Canonical v3 pillar rows (earned/max) plus the engine accounting line
  // (raw → unearned → ceilings → final). No rescaling, no invented scores.
  if (breakdown) {
    const pillarRows: Array<{ label: string; rows: Array<{ label: string; earned: number; max: number }> }> = [
      { label: "Search (SEO)", rows: breakdown.seo.rows },
      { label: "Answers (AEO)", rows: breakdown.aeo.rows },
      { label: "Generative (GEO)", rows: breakdown.geo.rows },
    ];
    html += `<div class="subhead">How each pillar score was earned</div>`;
    for (const p of pillarRows) {
      html +=
        `<table class="data-table"><thead><tr><th>${text(p.label)}</th><th>Earned</th><th>Maximum</th></tr></thead><tbody>` +
        p.rows.map((r) =>
          `<tr><td>${text(r.label)}</td><td class="mono">${num(r.earned)}</td><td class="mono">${num(r.max)}</td></tr>`).join("") +
        `</tbody></table>`;
    }
    if (accounting) {
      const acctLine = (name: string, a: { raw: number; unearnedTotal: number; ceilings: Array<{ code: string; ceiling: number }>; final: number }) =>
        `<div class="muted small">${text(name)}: raw ${num(a.raw)} · unearned −${num(a.unearnedTotal)}` +
        (a.ceilings.length > 0
          ? ` · ${a.ceilings.map((c) => `ceiling max ${num(c.ceiling)} [${text(c.code)}]`).join("; ")}`
          : " · no ceilings") +
        ` · final ${num(a.final)}</div>`;
      html +=
        acctLine("SEO", accounting.seo) + acctLine("AEO", accounting.aeo) + acctLine("GEO", accounting.geo) +
        `<div class="muted small">Overall: weighted ${num(accounting.overall.weighted)}` +
        (accounting.overall.gates.length > 0
          ? ` · ${accounting.overall.gates.map((g) => `gate cap ${num(g.cap)} [${text(g.code)}]`).join("; ")}`
          : " · no gates") +
        ` · final ${num(accounting.overall.final)}</div>`;
    }
  }

  if (deductions.length > 0) {
    html +=
      `<div class="subhead">Score deductions applied</div>` +
      `<table class="data-table"><thead><tr><th>Pillar</th><th>Category</th><th>Reason</th><th>Impact</th></tr></thead><tbody>` +
      deductions.map((d) =>
        `<tr><td class="mono">${text(d.area)}</td><td class="mono">${text(d.category)}</td><td>${text(d.reason)}</td><td class="mono neg">${num(d.impact)}</td></tr>`).join("") +
      `</tbody></table>`;
  }
  return html;
}

/* ------------------------------------------------------------------ */
/*  Section 03 — Why this score                                       */
/* ------------------------------------------------------------------ */

function buildWhyNotHigher(report: SeoAuditReport): string {
  const factors: ScoreImpactFactor[] = report.whyNotHigher ?? [];
  if (factors.length === 0) return "";
  return (
    `<div class="page-break-before">` +
    sectionBanner("03", "Why This Score — Why Not Higher", "Every score-impacting factor, derived directly from the scoring engine.") +
    `<table class="data-table"><thead><tr><th>#</th><th>Factor</th><th>Pillar</th><th>Category</th><th>Points lost</th><th>Severity</th><th>Reason</th></tr></thead><tbody>` +
    factors.map((f, i) =>
      `<tr><td class="mono">${String(i + 1).padStart(2, "0")}</td>` +
      `<td><strong>${text(f.title)}</strong><div class="muted small mono">${text(f.checkId)}</div></td>` +
      `<td class="mono">${text(f.pillar)}</td><td class="mono">${text(f.category)}</td>` +
      `<td class="mono neg">−${num(f.pointsLost)}</td><td class="mono">${text(f.severity)}</td><td>${text(f.reason)}</td></tr>`).join("") +
    `</tbody></table></div>`
  );
}

/* ------------------------------------------------------------------ */
/*  Section 03b — Milestones                                           */
/* ------------------------------------------------------------------ */

function buildMilestones(report: SeoAuditReport): string {
  const ms = report.milestones ?? [];
  const remaining = ms.filter((m) => m.gap > 0);
  if (remaining.length === 0) return "";
  return (
    `<div class="page-break-before">` +
    sectionBanner("03b", "Milestones — What Stands Between You And The Next Band", "Deterministic bands derived from the scoring math — never a prediction.") +
    remaining
      .map(
        (m) =>
          `<div class="milestone-box"><div><strong>${text(m.label)}</strong> — ${m.gap} point${m.gap === 1 ? "" : "s"} away</div>` +
          `<div class="muted">${text(m.summary)}</div>` +
          (m.blockers.length > 0
            ? `<ul class="bullets">` +
              m.blockers
                .map((b) => `<li><strong>${text(b.title)}</strong>${b.lost > 0 ? ` (−${num(b.lost)} pts)` : ""} — ${text(b.reason)}</li>`)
                .join("") +
              `</ul>`
            : "") +
          `</div>`
      )
      .join("") +
    `</div>`
  );
}

/* ------------------------------------------------------------------ */
/*  Section 04 — Visual diagnostics (static, print-friendly)           */
/* ------------------------------------------------------------------ */

function buildVisualDiagnostics(report: SeoAuditReport): string {
  const radar = report.visibilityRadar;
  const summary = report.summary;
  if (!radar || !summary) return "";

  const axes = [
    { label: "Technical", value: radar.technical },
    { label: "On-Page", value: radar.onpage },
    { label: "Content", value: radar.content },
    { label: "Social", value: radar.social },
    { label: "AEO", value: radar.aeo },
    { label: "GEO", value: radar.geo },
  ];
  const pt = (value: unknown, angleDeg: number): string => {
    const v = typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
    const a = ((angleDeg - 90) * Math.PI) / 180;
    const r = (v / 100) * 70;
    return `${(100 + r * Math.cos(a)).toFixed(1)},${(100 + r * Math.sin(a)).toFixed(1)}`;
  };
  const polygon = axes.map((a, i) => pt(a.value, i * 60)).join(" ");
  const radarSvg =
    `<svg viewBox="0 0 200 200" width="220" height="220" role="img" aria-label="Visibility radar chart">` +
    [25, 50, 75, 100].map((ring) =>
      `<circle cx="100" cy="100" r="${((ring / 100) * 70).toFixed(1)}" fill="none" stroke="#8C8C94" stroke-width="0.75"${ring === 100 ? "" : ` stroke-dasharray="3 3"`}/>`).join("") +
    axes.map((_, i) => {
      const [x, y] = pt(100, i * 60).split(",");
      return `<line x1="100" y1="100" x2="${x}" y2="${y}" stroke="#8C8C94" stroke-width="0.75"/>`;
    }).join("") +
    `<polygon points="${polygon}" fill="#D9D9DE" fill-opacity="0.55" stroke="#121214" stroke-width="1.75"/>` +
    axes.map((a, i) => {
      const [x, y] = pt(a.value, i * 60).split(",");
      return `<circle cx="${x}" cy="${y}" r="3" fill="#121214" stroke="#FFFFFF" stroke-width="1"/>`;
    }).join("") +
    axes.map((a, i) => {
      const ang = ((i * 60 - 90) * Math.PI) / 180;
      const x = (100 + 88 * Math.cos(ang)).toFixed(1);
      const y = (100 + 88 * Math.sin(ang)).toFixed(1);
      return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-family="monospace, monospace" font-size="8.5" fill="#121214">${escapeHtml(a.label)} ${num(a.value)}</text>`;
    }).join("") +
    `</svg>`;

  const total = summary.passedCount + summary.warningCount + summary.criticalCount || 1;
  const passPct = ((summary.passedCount / total) * 100).toFixed(1);
  const warnPct = ((summary.warningCount / total) * 100).toFixed(1);
  const critPct = ((summary.criticalCount / total) * 100).toFixed(1);

  const catOrder: AuditCategory[] = ["technical", "onpage", "content", "social", "aeo", "geo"];
  const cats = report.categories;
  const catBars = cats
    ? catOrder.filter((c) => cats[c]).map((c) => {
      const cat = cats[c];
      const w = typeof cat.score === "number" ? Math.max(0, Math.min(100, cat.score)) : 0;
      return `<div class="bar-row"><span class="bar-label">${text(cat.name)}</span>` +
        `<span class="bar-track"><span class="bar-fill" style="width:${w}%"></span></span>` +
        `<span class="bar-val mono">${num(cat.score)}</span></div>`;
    }).join("")
    : "";

  const snapshot = report.snapshot;
  return (
    `<div class="page-break-before">` +
    sectionBanner("04", "Visual Diagnostics", "Static print-friendly renderings of the web report charts.") +
    `<div class="diag-grid">` +
    `<div class="diag-card"><div class="subhead">Visibility radar</div><div class="center">${radarSvg}</div>` +
    `<div class="muted small">Six-axis radar of measured category scores (0–100 per axis). Each axis value is printed beside its label so the chart stays readable in grayscale.</div></div>` +
    `<div class="diag-card"><div class="subhead">Findings distribution</div>` +
    `<div class="dist-bar"><span style="width:${passPct}%" class="dist-pass"></span><span style="width:${warnPct}%" class="dist-warn"></span><span style="width:${critPct}%" class="dist-crit"></span></div>` +
    `<table class="kv-table"><tbody>` +
    `<tr><td class="kv-key">Passed checks</td><td class="kv-val">${num(summary.passedCount)}</td></tr>` +
    `<tr><td class="kv-key">Warnings</td><td class="kv-val">${num(summary.warningCount)}</td></tr>` +
    `<tr><td class="kv-key">Critical errors</td><td class="kv-val">${num(summary.criticalCount)}</td></tr>` +
    `<tr><td class="kv-key">Total checks</td><td class="kv-val">${num(summary.totalChecks)}</td></tr>` +
    `</tbody></table></div>` +
    `</div>` +
    (catBars ? `<div class="subhead">Category scores</div><div class="diag-card">${catBars}</div>` : "") +
    (snapshot
      ? `<div class="subhead">Page structure — heading counts</div>` +
        `<table class="kv-table"><tbody>` +
        `<tr><td class="kv-key">H1 headings</td><td class="kv-val">${num(snapshot.headingCounts?.h1)}</td></tr>` +
        `<tr><td class="kv-key">H2 headings</td><td class="kv-val">${num(snapshot.headingCounts?.h2)}</td></tr>` +
        `<tr><td class="kv-key">H3 headings</td><td class="kv-val">${num(snapshot.headingCounts?.h3)}</td></tr>` +
        `<tr><td class="kv-key">H4 headings</td><td class="kv-val">${num(snapshot.headingCounts?.h4)}</td></tr>` +
        `</tbody></table>`
      : "") +
    `</div>`
  );
}

/* ------------------------------------------------------------------ */
/*  Section 05 — Pillar breakdown                                      */
/* ------------------------------------------------------------------ */

function buildPillarBreakdown(report: SeoAuditReport): string {
  const breakdown: PillarScoreBreakdown | undefined = report.pillarBreakdown;
  if (!breakdown) return "";
  const pillars = [
    { key: "seo" as const, label: "SEO" },
    { key: "aeo" as const, label: "AEO" },
    { key: "geo" as const, label: "GEO" },
  ];
  let html = sectionBanner("05", "Pillar Breakdown", "Exactly how each pillar was earned — deterministic and auditable.");
  for (const p of pillars) {
    const data = breakdown[p.key];
    if (!data) continue;
    const capped = typeof data.raw === "number" && typeof data.final === "number" && data.raw > data.final;
    html +=
      `<div class="subhead">${text(p.label)} — final ${num(data.final)} / 100${capped ? ` (raw ${num(data.raw)}, capped)` : ""}</div>` +
      `<table class="data-table"><thead><tr><th>Component</th><th>Earned</th><th>Maximum</th><th>Share of max</th></tr></thead><tbody>` +
      (data.rows ?? []).map((r) => {
        const pct = typeof r.earned === "number" && typeof r.max === "number" && r.max > 0
          ? Math.round((r.earned / r.max) * 100)
          : 0;
        return `<tr><td>${text(r.label)}<div class="muted small mono">${text(r.key)}</div></td>` +
          `<td class="mono">${num(r.earned)}</td><td class="mono">${num(r.max)}</td><td class="mono">${pct}%</td></tr>`;
      }).join("") +
      `</tbody></table>`;
  }
  return html;
}

/* ------------------------------------------------------------------ */
/*  Section 06 — AEO & GEO diagnostics                                 */
/* ------------------------------------------------------------------ */

function kvRow(key: string, value: string): string {
  return `<tr><td class="kv-key">${text(key)}</td><td class="kv-val">${value}</td></tr>`;
}

function buildAeoGeo(report: SeoAuditReport): string {
  const aeo = report.aeoSignals;
  const geo = report.geoSignals;
  const tree = report.headingTree ?? [];
  if (!aeo && !geo) return "";
  let html = sectionBanner("06", "AEO & GEO Diagnostics", "Answer and generative-AI discoverability. Structural diagnostics — not predictions of third-party rankings.");
  if (aeo) {
    html +=
      `<div class="subhead">Answer Engine Optimization (AEO) — ${num(aeo.score)} / 100 · ${text(aeo.verdict)}</div>` +
      `<div class="muted">${text(aeo.summary)}</div>` +
      `<table class="kv-table"><tbody>` +
      kvRow("Question-oriented headings", `${num(aeo.questionOrientedHeadings)} detected`) +
      kvRow("Clear answer sections", `${num(aeo.clearAnswerSections)} sections`) +
      kvRow("Concise answer blocks", `${num(aeo.conciseAnswerBlocks)} blocks`) +
      kvRow("FAQ structure", aeo.faqStructureDetected === true ? "Detected" : aeo.faqStructureDetected === false ? "Not detected" : "Not verified") +
      kvRow("Structured data support", aeo.structuredDataDetected === true ? "Detected" : aeo.structuredDataDetected === false ? "Absent" : "Not verified") +
      `</tbody></table>`;
  }
  if (geo) {
    html +=
      `<div class="subhead">Generative Engine Optimization (GEO) — ${num(geo.score)} / 100 · ${text(geo.verdict)}</div>` +
      `<div class="muted">${text(geo.summary)}</div>` +
      `<table class="kv-table"><tbody>` +
      kvRow("Semantic structure", text(geo.semanticStructure)) +
      kvRow("Entity identification (JSON-LD)", text(geo.entityClarity)) +
      kvRow("Structured data", text(geo.structuredData)) +
      kvRow("Author / source attribution", geo.authorInfoDetected === true ? "Detected" : geo.authorInfoDetected === false ? "Not detected" : "Not verified") +
      kvRow("Topical cluster hierarchy", text(geo.topicalHierarchy)) +
      kvRow("Citation-friendly sections", text(geo.citationFriendlySections)) +
      `</tbody></table>`;
  }
  html += `<div class="subhead">Extracted content structure & heading hierarchy — ${tree.length} headings analyzed</div>`;
  if (tree.length === 0) {
    html += `<div class="muted">No semantic headings (H1–H6) detected in body content.</div>`;
  } else {
    html += `<ol class="heading-list">` + tree.map((h) => {
      const indent = Math.max(0, Math.min(5, (h.level || 1) - 1)) * 14;
      return `<li style="margin-left:${indent}px"><span class="h-tag">${text(h.tag)}</span> <span class="${(h.level || 1) === 1 ? "h-l1" : ""}">${text(h.text)}</span></li>`;
    }).join("") + `</ol>`;
  }
  return html;
}

/* ------------------------------------------------------------------ */
/*  Section 07 — Signal matrix                                         */
/* ------------------------------------------------------------------ */

function buildSignalMatrix(report: SeoAuditReport): string {
  const matrix: SignalMatrixEntry[] = report.signalMatrix ?? [];
  if (matrix.length === 0) return "";
  return (
    sectionBanner("07", "Signal Matrix", "Every evaluated signal at a glance. “Not verified” means Rankly could not collect reliable evidence.") +
    `<table class="data-table"><thead><tr><th>Signal</th><th>Pillar</th><th>Status</th><th>Impact</th><th>Evidence</th><th>Recommended fix</th></tr></thead><tbody>` +
    matrix.map((s) => {
      const st = signalStatusMeta(s.status);
      return `<tr><td><strong>${text(s.signal)}</strong></td>` +
        `<td class="mono">${text(s.pillar)}</td>` +
        `<td><span class="status-tag ${st.cls}">${st.label}</span></td>` +
        `<td class="mono">${text(s.impact)}</td>` +
        `<td>${text(s.evidence)}</td>` +
        `<td>${s.recommendation ? text(s.recommendation) : `<span class="muted">—</span>`}</td></tr>`;
    }).join("") +
    `</tbody></table>`
  );
}

/* ------------------------------------------------------------------ */
/*  Section 08 — Page health snapshot                                  */
/* ------------------------------------------------------------------ */

function buildSnapshot(report: SeoAuditReport): string {
  const s = report.snapshot;
  if (!s) return "";
  const schemaTypes = Array.isArray(s.schemaTypes) ? s.schemaTypes : [];
  return (
    sectionBanner("08", "Page Health Snapshot", "Directly extracted website properties.") +
    `<table class="kv-table"><tbody>` +
    kvRow("Page title", `${text(s.title)} (${num(s.titleLength)} characters)`) +
    kvRow("Meta description", s.metaDescriptionPresent ? `Present (${num(s.metaDescriptionLength)} characters)` : "Missing") +
    kvRow("H1 primary heading", `${text(s.h1Text ?? "None detected")} — ${num(s.h1Count)} H1 tag(s)`) +
    kvRow("Images", `${num(s.totalImages)} total · ${num(s.imagesMissingAlt)} missing alt text`) +
    kvRow("Internal links", `${num(s.internalLinksCount)} crawlable internal links`) +
    kvRow("External links", `${num(s.externalLinksCount)} outbound links`) +
    kvRow("Schema.org structured data", s.hasSchemaJsonLd ? `${num(s.schemaTypesCount)} schema type(s): ${text(schemaTypes.join(", ") || "—")}` : "None detected") +
    kvRow("Open Graph tags", s.hasOpenGraph ? "Present" : "Missing") +
    kvRow("Twitter card tags", s.hasTwitterCard ? "Present" : "Missing") +
    kvRow("Content volume", `${num(s.wordCount)} words`) +
    kvRow("Transport", s.isHttps ? "HTTPS" : "HTTP (not secure)") +
    kvRow("HTTP status", text(s.httpStatus)) +
    kvRow("Server response time", `${num(s.responseTimeMs)} ms TTFB`) +
    kvRow("Content type", text(s.contentType)) +
    `</tbody></table>`
  );
}

/* ------------------------------------------------------------------ */
/*  Section 09 — Page intelligence                                     */
/* ------------------------------------------------------------------ */

function intelGroup(title: string, explanation: string, rows: string): string {
  return `<div class="intel-group"><div class="subhead">${text(title)}</div><div class="muted small">${text(explanation)}</div>` +
    `<table class="kv-table"><tbody>${rows}</tbody></table></div>`;
}

function yn(value: boolean | null | undefined, yes = "Detected", no = "Not detected"): string {
  if (value === true) return `<span class="chip chip-yes">${text(yes)}</span>`;
  if (value === false) return `<span class="chip">${text(no)}</span>`;
  return `<span class="chip">Not verified</span>`;
}

function buildPageIntelligence(report: SeoAuditReport): string {
  const intel: PageIntelligence | undefined = report.pageIntelligence;
  if (!intel) return "";
  const f = (n: unknown): string => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString("en-US") : "—");
  const sd = intel.structuredData;
  const fmtCounts = intel.images && intel.images.formats
    ? Object.entries(intel.images.formats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(" · ")
    : "";
  const freshnessVerified = intel.freshness && intel.freshness.source !== null;

  let html = sectionBanner(
    "09",
    "Page Intelligence",
    "Measurable facts about the exact page Rankly fetched — computed by the deterministic engine, never estimated. Link and image signals are page-level: one fetched URL, not a whole-site crawl."
  );
  if (intel.content) {
    html += intelGroup("Content profile", "How much readable, structured content the page serves.",
      kvRow("Word count", f(intel.content.wordCount)) +
      kvRow("Headings H1 · H2 · H3 · H4+", `${num(intel.content.headingDistribution?.h1)} · ${num(intel.content.headingDistribution?.h2)} · ${num(intel.content.headingDistribution?.h3)} · ${num(intel.content.headingDistribution?.h4plus)}`) +
      kvRow("Paragraphs", f(intel.content.paragraphCount)) +
      kvRow("Images per 100 words", intel.content.imagesPer100Words === null || intel.content.imagesPer100Words === undefined ? `<span class="chip">Not verified</span>` : Number(intel.content.imagesPer100Words).toFixed(1)) +
      kvRow("Open Graph coverage", `Title ${intel.content.ogCoverage?.title ? "yes" : "no"} · Description ${intel.content.ogCoverage?.description ? "yes" : "no"} · Image ${intel.content.ogCoverage?.image ? "yes" : "no"}`) +
      kvRow("Twitter card coverage", `Card ${intel.content.twitterCoverage?.card ? "yes" : "no"} · Title ${intel.content.twitterCoverage?.title ? "yes" : "no"} · Image ${intel.content.twitterCoverage?.image ? "yes" : "no"}`));
  }
  if (intel.links) {
    html += intelGroup("Link signals", "Anchor quality found on this single page.",
      kvRow("Internal links", `${f(intel.links.internalCount)} (external on page: ${f(intel.links.externalCount)})`) +
      kvRow("Weak anchors", f(intel.links.weakAnchorCount)) +
      (intel.links.weakAnchorExamples && intel.links.weakAnchorExamples.length > 0
        ? kvRow("Weak anchor examples", text(intel.links.weakAnchorExamples.join(" · "))) : "") +
      kvRow("Empty links (icon-only)", f(intel.links.emptyAnchorCount)));
  }
  if (intel.images) {
    html += intelGroup("Image signals", "Alt-text hygiene and dimension hints affect accessibility and layout stability.",
      kvRow("Total images", f(intel.images.total)) +
      kvRow("Missing alt attribute", f(intel.images.missingAlt)) +
      kvRow("Empty alt (alt=\"\")", f(intel.images.emptyAlt)) +
      kvRow("With width/height attributes", `${f(intel.images.imagesWithDimensions)} of ${f(intel.images.total)}`) +
      (fmtCounts ? kvRow("Formats detected", text(fmtCounts)) : ""));
  }
  if (sd) {
    html += intelGroup("Structured data", "Machine-readable schema blocks and how consistently they are used.",
      kvRow("Valid JSON-LD blocks", f(sd.validBlocks)) +
      kvRow("Invalid JSON-LD blocks", f(sd.invalidBlocks)) +
      kvRow("Schema types", sd.schemaTypes && sd.schemaTypes.length > 0 ? text(sd.schemaTypes.join(", ")) : "None detected") +
      kvRow("Duplicate type declarations", f(sd.duplicateTypeCount)) +
      kvRow("Type coverage", `Organization ${sd.organization ? "yes" : "no"} · WebSite ${sd.website ? "yes" : "no"} · Breadcrumb ${sd.breadcrumb ? "yes" : "no"} · FAQ ${sd.faq ? "yes" : "no"} · Article ${sd.article ? "yes" : "no"}`));
  }
  if (intel.entity) {
    const e = intel.entity;
    html += intelGroup("Entity identity — generative visibility readiness", "Corroborating evidence about who owns this page.",
      kvRow("Meta site name", e.metaSiteName !== null && e.metaSiteName !== undefined ? text(e.metaSiteName) : `<span class="chip">Not verified</span>`) +
      kvRow("Schema entity name", e.schemaName !== null && e.schemaName !== undefined ? text(e.schemaName) : `<span class="chip">Not verified</span>`) +
      kvRow("Name consistency", e.namesAgree === null || e.namesAgree === undefined ? `<span class="chip">Not verified</span>` : e.namesAgree ? `<span class="chip chip-yes">Consistent</span>` : `<span class="chip chip-warn">Consistency issue</span>`) +
      kvRow("sameAs profile links", f(e.sameAsCount)) +
      kvRow("Author / publisher signals", yn(e.hasAuthorSignals)) +
      kvRow("Canonical host matches page host", e.canonicalHostConsistent === null || e.canonicalHostConsistent === undefined ? `<span class="chip">Not verified</span>` : yn(e.canonicalHostConsistent, "Consistent", "Mismatch")));
  }
  if (intel.aeo) {
    const a = intel.aeo;
    html += intelGroup("Answer readiness (AEO)", "Whether questions on the page receive direct, extractable answers.",
      kvRow("Question headings detected", f(a.questionHeadings)) +
      kvRow("Direct answers following questions", f(a.questionHeadingsWithAnswer)) +
      kvRow("Answer coverage", a.answerCoveragePercent === null || a.answerCoveragePercent === undefined ? `<span class="chip">Not verified</span>` : `${num(a.answerCoveragePercent)}%`) +
      kvRow("FAQ-like patterns visible", yn(a.faqLikePatterns)) +
      kvRow("FAQ schema present", yn(a.faqSchemaPresent)) +
      (a.visibleFaqWithoutSchema === true ? kvRow("Consistency issue", `<span class="chip chip-warn">Visible FAQ content without FAQ schema</span>`) : ""));
  }
  if (intel.freshness) {
    html += intelGroup("Content freshness", "Dates the page itself publishes — never inferred from the scan date.",
      kvRow("Published", freshnessVerified && intel.freshness.publishedAt ? text(intel.freshness.publishedAt) : `<span class="chip">Not verified</span>`) +
      kvRow("Last modified", freshnessVerified && intel.freshness.modifiedAt ? text(intel.freshness.modifiedAt) : `<span class="chip">Not verified</span>`) +
      kvRow("Date source", freshnessVerified ? text(intel.freshness.source) : "This page exposes no trustworthy publish/update dates."));
  }
  return html;
}

/* ------------------------------------------------------------------ */
/*  Section 10 — Detailed checks (EVERY evaluated check)               */
/* ------------------------------------------------------------------ */

const CHECK_CATEGORY_ORDER: AuditCategory[] = ["technical", "onpage", "content", "social", "aeo", "geo"];
const CHECK_CATEGORY_TITLES: Record<AuditCategory, string> = {
  technical: "Technical SEO Signals",
  onpage: "On-Page SEO Signals",
  content: "Content & Semantic Structure",
  social: "Search & Social Discoverability",
  aeo: "AEO Signals",
  geo: "GEO Signals",
};

function buildDetailedChecks(report: SeoAuditReport): string {
  const checks: AuditCheck[] = report.checks ?? [];
  if (checks.length === 0) return "";
  const cats = report.categories;
  let html =
    `<div class="page-break-before">` +
    sectionBanner("10", `Detailed Checks — All ${checks.length} Evaluated Signals`, "Complete evidence for every check, including passes. “Not verified” entries were excluded from scoring.");
  CHECK_CATEGORY_ORDER.forEach((cat) => {
    const list = checks.filter((c) => c.category === cat);
    if (list.length === 0) return;
    const catScore = cats?.[cat];
    const counts = {
      pass: list.filter((c) => c.status === "pass" && !c.notVerified).length,
      warn: list.filter((c) => c.status === "warning").length,
      err: list.filter((c) => c.status === "error").length,
      nv: list.filter((c) => c.notVerified).length,
    };
    html +=
      `<div class="subhead">${text(CHECK_CATEGORY_TITLES[cat])}` +
      (catScore ? ` — category score ${num(catScore.score)} / 100` : "") +
      ` <span class="muted">(${list.length} checks · ${counts.pass} passed · ${counts.warn} warnings · ${counts.err} critical · ${counts.nv} not verified)</span></div>`;
    if (catScore?.summary) html += `<div class="muted">${text(catScore.summary)}</div>`;
    for (const chk of list) {
      const st = checkStatusMeta(chk);
      html +=
        `<div class="check-block"><div class="check-head">` +
        `<span class="status-tag ${st.cls}">${st.label}</span>` +
        `<span class="check-title">${text(chk.title)}</span>` +
        `<span class="check-cat mono">${text(chk.category)}${chk.area ? ` · ${text(chk.area)}` : ""}</span>` +
        `</div>` +
        `<div class="check-value mono">Observed: ${text(valueText(chk))}</div>` +
        `<div class="check-desc">${text(chk.details || chk.description)}</div>` +
        `<table class="mini-table"><tbody>` +
        (chk.expected ? `<tr><td class="mini-key">Expected</td><td>${text(chk.expected)}</td></tr>` : "") +
        (chk.actual ? `<tr><td class="mini-key">Detected</td><td>${text(chk.actual)}</td></tr>` : "") +
        `<tr><td class="mini-key">Signal impact</td><td>${text(chk.impact)} impact${chk.effort ? ` · ${text(chk.effort)} effort` : ""}</td></tr>` +
        `<tr><td class="mini-key">Audit severity</td><td>${text(chk.severity)}</td></tr>` +
        `</tbody></table>` +
        (chk.recommendation ? `<div class="fix-box"><strong>Recommended remediation:</strong> ${text(chk.recommendation)}</div>` : "") +
        (chk.codeSnippet ? `<pre class="code-block"><code>${escapeHtml(chk.codeSnippet)}</code></pre>` : "") +
        `</div>`;
    }
  });
  return html + `</div>`;
}

/* ------------------------------------------------------------------ */
/*  Section 11 — Couldn't verify                                       */
/* ------------------------------------------------------------------ */

function buildCouldntVerify(report: SeoAuditReport): string {
  const items: UnverifiedItem[] = report.couldntVerify ?? [];
  if (items.length === 0) return "";
  return (
    sectionBanner("11", "Couldn't Verify", "Rankly never claims to have inspected what it could not access. These items were excluded from scoring.") +
    `<ul class="verify-list">` +
    items.map((it) => `<li><span class="verify-item">${text(it.item)}</span><span class="verify-reason">${text(it.reason)}</span></li>`).join("") +
    `</ul>`
  );
}

/* ------------------------------------------------------------------ */
/*  Section 12 — Quick wins & deep fixes                               */
/* ------------------------------------------------------------------ */

function remediationList(items: RemediationItem[], emptyLabel: string): string {
  if (items.length === 0) return `<div class="muted">${text(emptyLabel)}</div>`;
  return `<ol class="remed-list">` + items.map((r, i) =>
    `<li><div class="remed-head"><span class="li-num">${String(i + 1).padStart(2, "0")}</span> <strong>${text(r.title)}</strong> ` +
    `<span class="chip">${text(r.pillar)}</span></div>` +
    (r.reason ? `<div class="muted">${text(r.reason)}</div>` : "") +
    `<div>${text(r.recommendation)}</div>` +
    `<div class="mono small muted">Effort ${text(r.effort)} · impact ${text(r.impact)}${r.pointsLost > 0 ? ` · −${num(r.pointsLost)} pts` : ""}</div></li>`
  ).join("") + `</ol>`;
}

function buildRemediation(report: SeoAuditReport): string {
  const quickWins = report.quickWins;
  const deepFixes = report.deepFixes;
  if (!quickWins && !deepFixes) return "";
  if ((quickWins?.length ?? 0) === 0 && (deepFixes?.length ?? 0) === 0) return "";
  return (
    sectionBanner("12", "Quick Wins & Deep Fixes", "Low-effort high-impact improvements first; strategic work after.") +
    `<div class="subhead">Quick wins</div>` + remediationList(quickWins ?? [], "No low-effort gaps detected in this audit.") +
    `<div class="subhead">Deep fixes</div>` + remediationList(deepFixes ?? [], "No strategic-effort gaps detected in this audit.")
  );
}

/* ------------------------------------------------------------------ */
/*  Section 13 — Rankly AI interpretation                              */
/* ------------------------------------------------------------------ */

function buildAiInterpretation(report: SeoAuditReport): string {
  const insight = report.aiInsight;
  const recs = report.recommendations ?? [];
  if (!insight && recs.length === 0) return "";
  const available = insight?.isAvailable === true;
  let html =
    `<div class="page-break-before">` +
    sectionBanner("13", "Rankly AI Interpretation", "Advisory interpretation only — it never changes the deterministic scores, findings, or evidence above.") +
    `<div class="note-box"><strong>How to read this section.</strong> <span class="muted">Scores, checks, and evidence in sections 01–12 come from Rankly's deterministic engine. ` +
    `The content below is interpretive guidance produced ${available ? "by Rankly AI (Gemini)" : "in deterministic fallback mode because the AI service was unavailable"}.</span>` +
    (!available
      ? ` <span class="chip chip-warn">Deterministic mode</span><div class="muted" style="margin-top:4px;">AI recommendations are currently operating in deterministic rule mode. Your measured technical and on-page audit data is complete.</div>`
      : "") +
    `</div>`;
  if (insight?.overview) html += `<div class="subhead">Overview</div><div>${text(insight.overview)}</div>`;
  if (insight?.strengths && insight.strengths.length > 0) {
    html += `<div class="subhead">Measured strengths</div><ul class="bullets">` +
      insight.strengths.map((s) => `<li>${text(s)}</li>`).join("") + `</ul>`;
  }
  if (insight?.topPriorities && insight.topPriorities.length > 0) {
    html += `<div class="subhead">Top priorities</div><ol class="num-list">` +
      insight.topPriorities.map((t, i) => `<li><span class="li-num">${String(i + 1).padStart(2, "0")}</span> ${text(t)}</li>`).join("") + `</ol>`;
  }
  if (recs.length > 0) {
    html += `<div class="subhead">Prioritized recommendations (${recs.length})</div>`;
    recs.forEach((rec, idx) => {
      html +=
        `<div class="rec-block"><div class="rec-head"><span class="li-num">${String(idx + 1).padStart(2, "0")}</span> ` +
        `<strong>${text(rec.title)}</strong> ` +
        `<span class="chip">${text(rec.priority)} priority</span> <span class="chip">${text(rec.area ?? "SEO")}</span></div>` +
        `<div class="mono small muted">Effort: ${text(rec.estimatedEffort)} · Category: ${text(rec.affectedCategory)}</div>` +
        (rec.findingSummary ? `<div><span class="mini-key">Finding — </span>${text(rec.findingSummary)}</div>` : "") +
        `<div><span class="mini-key">Why it matters — </span>${text(rec.whyItMatters)}</div>` +
        `<div><span class="mini-key">Recommended action — </span>${text(rec.actionableFix)}</div>` +
        (rec.suggestedCopy ? `<div class="fix-box"><strong>Suggested copy to deploy:</strong> “${text(rec.suggestedCopy)}”</div>` : "") +
        (rec.codeExample ? `<div class="mini-key" style="margin-top:4px;">Code snippet adjustment</div><pre class="code-block"><code>${escapeHtml(rec.codeExample)}</code></pre>` : "") +
        `</div>`;
    });
  }
  return html + `</div>`;
}

/* ------------------------------------------------------------------ */
/*  Section 14 — Next steps / action plan                              */
/* ------------------------------------------------------------------ */

interface ActionStep {
  rank?: number;
  stepNumber?: number;
  title: string;
  rationale: string;
  area?: PillarArea;
  pillar?: PillarArea;
  pointsLost?: number;
  severity?: string;
  effort?: string;
}

function buildNextSteps(report: SeoAuditReport): string {
  const steps = (report.nextSteps ?? []) as ActionStep[];
  if (steps.length === 0) return "";
  return (
    sectionBanner("14", "Your Next 3 Moves — Complete Action Plan", "Prioritized by deterministic impact. Follow in order.") +
    steps.map((step) => {
      const n = step.stepNumber ?? step.rank ?? 0;
      const area = step.area ?? step.pillar ?? "";
      return `<div class="step-box"><strong>Move ${n > 0 ? String(n).padStart(2, "0") : "—"}${area ? ` (${text(area)})` : ""}:</strong> ${text(step.title)}` +
        `<div class="muted">${text(step.rationale)}</div>` +
        ((step.pointsLost ?? 0) > 0 || step.severity || step.effort
          ? `<div class="mono small muted">${(step.pointsLost ?? 0) > 0 ? `−${num(step.pointsLost)} pts · ` : ""}${text(step.severity ?? "")}${step.severity && step.effort ? " · " : ""}${text(step.effort ?? "")}${step.effort ? " effort" : ""}</div>`
          : "") +
        `</div>`;
    }).join("")
  );
}

/* ------------------------------------------------------------------ */
/*  Section 15 — Technical details                                     */
/* ------------------------------------------------------------------ */

function formatBytes(bytes: unknown): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} bytes`;
  return `${(bytes / 1024).toFixed(1)} KB (${bytes.toLocaleString("en-US")} bytes)`;
}

function buildTechnicalDetails(report: SeoAuditReport): string {
  const t = report.technicalDetails;
  if (!t) return "";
  return (
    sectionBanner("15", "Technical Details", "Server, transport, and crawler-directive metadata captured during the audit.") +
    `<table class="kv-table"><tbody>` +
    kvRow("Protocol & encryption", text(t.protocol)) +
    kvRow("HTTP status", text(t.httpStatus)) +
    kvRow("Server response time", `${num(t.responseTimeMs)} ms TTFB`) +
    kvRow("Content type", text(t.contentType)) +
    kvRow("HTML payload size", formatBytes(t.contentLengthBytes)) +
    kvRow("Redirect hops", `${num(t.redirectCount)} redirect(s)`) +
    kvRow("Canonical URL", t.canonicalUrl ? `<span class="wrap">${text(t.canonicalUrl)}</span>` : "None declared") +
    kvRow("robots.txt status", text(t.robotsTxtStatus)) +
    kvRow("XML sitemap status", text(t.sitemapStatus)) +
    (t.viewport ? kvRow("Viewport", text(t.viewport)) : "") +
    (t.robotsMeta ? kvRow("Robots meta", text(t.robotsMeta)) : "") +
    `</tbody></table>`
  );
}

/* ------------------------------------------------------------------ */
/*  Certification section (ALL v2 eligibility gates — canonical rule)  */
/* ------------------------------------------------------------------ */

function buildCertification(report: SeoAuditReport): string {
  if (!isRanklyCertified(report)) return "";
  const score = report.overallScore;
  const statement =
    score === 100
      ? "“This website achieved a perfect 100/100 Rankly evaluation across the measured SEO, AEO and GEO signals included in this audit.”"
      : `“This website achieved a ${score}/100 Rankly evaluation across the measured SEO, AEO and GEO signals included in this audit, meeting every Rankly certification quality gate.”`;
  return (
    `<div class="page-break-before cert-section">` +
    `<div class="cert-kicker">Rankly Website Intelligence Report</div>` +
    `<div class="center">${renderCertificationSeal(132, score)}</div>` +
    `<h2 class="cert-title">RANKLY CERTIFIED</h2>` +
    `<div class="cert-sub">Certified for Exceptional Web Visibility</div>` +
    `<div class="cert-score">${num(score)} <span class="cert-den">/ 100</span></div>` +
    `<div class="cert-score-label">Rankly Score</div>` +
    `<table class="kv-table cert-meta"><tbody>` +
    kvRow("Website", text(report.domain)) +
    kvRow("Audit ID", text(report.id)) +
    kvRow("SEO / AEO / GEO", `${num(report.pillars?.seo?.score)} / ${num(report.pillars?.aeo?.score)} / ${num(report.pillars?.geo?.score)}`) +
    kvRow("Rubric version", rubricLabel(report.scoreVersion)) +
    kvRow("Verified on", text(report.formattedDate)) +
    kvRow("Issued by", "Rankly by Nyxen") +
    `</tbody></table>` +
    `<p class="cert-statement">${statement}</p>` +
    `<p class="muted small">Certification gates (rubric ${rubricLabel(report.scoreVersion)}): overall ≥ 97 · every pillar ≥ 97 · audit confidence ≥ 95% · zero critical findings · zero high-severity findings · no active score ceiling. ` +
    `Rankly certification reflects this audit's measured signals only. It does not guarantee Google rankings, search rankings, AI citations, traffic, or outcomes on any external platform.</p>` +
    `</div>`
  );
}

/* ------------------------------------------------------------------ */
/*  Table of contents                                                  */
/* ------------------------------------------------------------------ */

function buildContents(report: SeoAuditReport, certified: boolean): string {
  const entries: Array<[string, string]> = [
    ["01", "Executive Summary"],
    ["02", "Score & Pillar Overview"],
  ];
  if ((report.whyNotHigher ?? []).length > 0) entries.push(["03", "Why This Score — Why Not Higher"]);
  entries.push(["04", "Visual Diagnostics"]);
  if (report.pillarBreakdown) entries.push(["05", "Pillar Breakdown"]);
  if (report.aeoSignals || report.geoSignals) entries.push(["06", "AEO & GEO Diagnostics"]);
  if ((report.signalMatrix ?? []).length > 0) entries.push(["07", "Signal Matrix"]);
  if (report.snapshot) entries.push(["08", "Page Health Snapshot"]);
  if (report.pageIntelligence) entries.push(["09", "Page Intelligence"]);
  if ((report.checks ?? []).length > 0) entries.push(["10", `Detailed Checks (${(report.checks ?? []).length} signals)`]);
  if ((report.couldntVerify ?? []).length > 0) entries.push(["11", "Couldn't Verify"]);
  if ((report.quickWins?.length ?? 0) + (report.deepFixes?.length ?? 0) > 0) entries.push(["12", "Quick Wins & Deep Fixes"]);
  if (report.aiInsight || (report.recommendations ?? []).length > 0) entries.push(["13", "Rankly AI Interpretation"]);
  if ((report.nextSteps ?? []).length > 0) entries.push(["14", "Action Plan"]);
  if (report.technicalDetails) entries.push(["15", "Technical Details"]);
  if (certified) entries.push(["★", "Rankly Certification"]);
  return (
    `<div class="toc"><div class="subhead">Report contents</div><ol class="toc-list">` +
    entries.map(([n, t]) => `<li><span class="li-num">${text(n)}</span> ${text(t)}</li>`).join("") +
    `</ol></div>`
  );
}

/* ------------------------------------------------------------------ */
/*  Main document                                                      */
/* ------------------------------------------------------------------ */

export function generateAuditPdfHtml(report: SeoAuditReport): string {
  const certified = isRanklyCertified(report);
  const logoBase64 = getRanklyLogoBase64();
  const logoSrc = logoBase64 ? `data:image/png;base64,${logoBase64}` : "/branding/rankly-logo.png";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Rankly Website Intelligence Report — ${escapeHtml(report.domain)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 14mm 16mm 14mm;
      @bottom-left {
        content: "Rankly Website Intelligence Report · ${escapeHtml(report.id)}";
        font-family: monospace, monospace;
        font-size: 7pt;
        color: #8C8C94;
      }
      @bottom-right {
        content: counter(page);
        font-family: monospace, monospace;
        font-size: 8pt;
        color: #8C8C94;
      }
    }
    *, *::before, *::after {
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #121214;
      background: #FFFFFF;
      line-height: 1.5;
      font-size: 9.5pt;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .mono { font-family: monospace, monospace; }
    .muted { color: #66666E; }
    .small { font-size: 8pt; }
    .wrap { overflow-wrap: anywhere; word-break: break-word; }
    .center { text-align: center; }
    .caps { text-transform: uppercase; }
    .neg { color: #991B1B; font-weight: 700; }

    .print-controls {
      background: #121214;
      color: #FFFFFF;
      padding: 10px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 9pt;
      font-family: monospace, monospace;
    }
    .print-controls button {
      background: #FFFFFF;
      color: #121214;
      border: none;
      padding: 6px 14px;
      font-weight: 600;
      font-size: 8.5pt;
      cursor: pointer;
      border-radius: 2px;
      font-family: inherit;
    }
    @media print {
      .print-controls { display: none !important; }
      body { padding: 0 !important; }
    }

    .report-container { max-width: 800px; margin: 0 auto; padding: 20px; }
    .page-break-before { page-break-before: always; }

    /* ─── Header ─── */
    .doc-header {
      position: relative;
      padding-bottom: 14px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      border-bottom: 1px solid #121214;
    }
    .spectral-accent-line {
      position: absolute; left: 0; right: 0; bottom: -1px; height: 1.5px;
      background: linear-gradient(90deg, #3B82F6 0%, #8B5CF6 50%, #EC4899 100%);
    }
    .brand-group { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; }
    .brand-logo-img { height: 20px; width: auto; display: block; }
    .brand-sub { font-size: 8pt; color: #66666E; font-family: monospace, monospace; letter-spacing: 0.2px; }
    .brand-sub strong { color: #121214; font-weight: 600; }
    .doc-kind { font-size: 11pt; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; margin-top: 4px; }
    .meta-box { font-family: monospace, monospace; font-size: 8pt; color: #66666E; text-align: right; line-height: 1.5; }
    .meta-box strong { color: #121214; }
    .cert-mark {
      display: inline-flex; align-items: center; gap: 6px;
      border: 1.5px solid #121214; padding: 3px 8px; margin-top: 6px;
      font-family: monospace, monospace; font-size: 7.5pt; font-weight: 700; letter-spacing: 1px;
    }

    .domain-heading { font-size: 20pt; font-weight: 300; letter-spacing: -0.5px; margin: 0 0 2px 0; color: #121214; line-height: 1.15; overflow-wrap: anywhere; }
    .page-title { font-size: 9pt; color: #66666E; margin-bottom: 14px; }

    .toc { border: 1px solid #E4E4E0; background: #FCFCFA; padding: 10px 14px; margin: 14px 0 18px 0; page-break-inside: avoid; }
    .toc-list { list-style: none; margin: 6px 0 0 0; padding: 0; columns: 2; column-gap: 24px; font-size: 8.5pt; }
    .toc-list li { margin-bottom: 3px; break-inside: avoid; }

    /* ─── Sections ─── */
    .section-banner {
      font-family: monospace, monospace; font-size: 9pt; text-transform: uppercase;
      letter-spacing: 0.75px; color: #121214; margin: 22px 0 10px 0;
      border-bottom: 1.5px solid #121214; padding-bottom: 4px; font-weight: 700;
      page-break-after: avoid;
    }
    .section-num { background: #121214; color: #FFFFFF; padding: 1px 6px; margin-right: 6px; font-size: 8pt; }
    .section-sub { display: block; text-transform: none; letter-spacing: 0; font-weight: 400; color: #66666E; font-size: 8pt; margin-top: 2px; }
    .subhead { font-family: monospace, monospace; font-size: 8.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; margin: 14px 0 6px 0; page-break-after: avoid; }

    .exec-summary-box { background: #FBFBFA; border-left: 3px solid #121214; padding: 10px 14px; margin-bottom: 12px; }
    .exec-headline { font-weight: 600; font-size: 10.5pt; color: #121214; line-height: 1.35; }
    .exec-sub { font-size: 8.5pt; color: #66666E; margin-top: 3px; line-height: 1.45; }

    .num-list, .toc-list ol { list-style: none; margin: 6px 0 12px 0; padding: 0; }
    .num-list li { margin-bottom: 5px; font-size: 8.5pt; }
    .li-num { font-family: monospace, monospace; font-size: 8pt; color: #8C8C94; margin-right: 6px; }
    .bullets { margin: 6px 0 10px 0; padding-left: 18px; font-size: 8.5pt; }
    .bullets li { margin-bottom: 3px; }

    .note-box { background: #FCFCFA; border: 1px solid #E4E4E0; padding: 8px 12px; margin: 10px 0; font-size: 8.5pt; }
    .warn-box { background: #FFFBEB; border: 1px solid #D97706; padding: 8px 12px; margin: 10px 0; font-size: 8.5pt; }
    .warn-box .subhead { margin-top: 0; }

    /* ─── Score overview ─── */
    .score-overview { display: flex; align-items: center; gap: 18px; border: 1px solid #E4E4E0; background: #FCFCFA; padding: 10px 14px; margin-bottom: 14px; page-break-inside: avoid; }
    .score-big { font-family: monospace, monospace; font-size: 32pt; font-weight: 300; line-height: 1; color: #121214; }
    .score-den { font-size: 12pt; color: #8C8C94; }
    .score-meta { font-size: 8.5pt; color: #66666E; line-height: 1.6; }
    .score-meta strong { color: #121214; }
    .pillars-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
    .pillar-card { border: 1px solid #E4E4E0; padding: 9px 11px; background: #FFFFFF; page-break-inside: avoid; }
    .pillar-title { font-family: monospace, monospace; font-size: 7.5pt; text-transform: uppercase; color: #66666E; font-weight: 700; letter-spacing: 0.5px; }
    .pillar-score { font-family: monospace, monospace; font-size: 18pt; font-weight: 300; color: #121214; margin: 1px 0; }
    .pillar-den { font-size: 9pt; color: #8C8C94; }
    .pillar-verdict { font-size: 7.5pt; font-weight: 600; color: #121214; }
    .pillar-summary { font-size: 7.5pt; color: #66666E; margin-top: 3px; line-height: 1.4; }
    .pillar-meta { font-family: monospace, monospace; font-size: 7pt; color: #8C8C94; margin-top: 4px; }
    .pillar-bar { height: 4px; background: #EFEFEA; margin-top: 5px; }
    .pillar-bar-fill { height: 100%; background: #121214; }

    /* ─── Tables (thead repeats across printed pages) ─── */
    table { page-break-inside: auto; }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    tr { page-break-inside: avoid; }
    .data-table { width: 100%; border-collapse: collapse; margin: 6px 0 14px 0; font-size: 8pt; }
    .data-table th { background: #121214; color: #FFFFFF; font-family: monospace, monospace; font-size: 7pt; text-transform: uppercase; letter-spacing: 0.5px; text-align: left; padding: 5px 7px; }
    .data-table td { padding: 5px 7px; border-bottom: 1px solid #EFEFEA; vertical-align: top; overflow-wrap: anywhere; }
    .data-table tr:nth-child(even) td { background: #FAFAFA; }
    .total-row td { font-weight: 700; border-top: 1.5px solid #121214; background: #FFFFFF !important; }
    .kv-table { width: 100%; border-collapse: collapse; margin: 6px 0 14px 0; font-size: 8.5pt; }
    .kv-table td { padding: 4px 6px; border-bottom: 1px solid #EFEFEA; vertical-align: top; overflow-wrap: anywhere; }
    .kv-table tr:nth-child(even) td { background: #FAFAFA; }
    .kv-key { color: #66666E; width: 32%; }
    .kv-val { color: #121214; }
    .mini-table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 8pt; }
    .mini-table td { padding: 3px 6px; border-bottom: 1px solid #F0F0EC; vertical-align: top; overflow-wrap: anywhere; }
    .mini-key { font-family: monospace, monospace; font-size: 7.5pt; text-transform: uppercase; color: #66666E; width: 26%; font-weight: 700; }

    /* ─── Diagnostics ─── */
    .diag-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
    .diag-card { border: 1px solid #E4E4E0; padding: 10px 12px; background: #FFFFFF; page-break-inside: avoid; }
    .diag-card .subhead { margin-top: 0; }
    .dist-bar { display: flex; height: 12px; background: #F4F4F2; margin: 6px 0 8px 0; overflow: hidden; }
    .dist-pass { background: #121214; }
    .dist-warn { background: #8C8C94; }
    .dist-crit { background: #FFFFFF; border-left: 1px solid #8C8C94; border-right: 1px solid #8C8C94; }
    .bar-row { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 8pt; }
    .bar-label { width: 34%; color: #66666E; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bar-track { flex: 1; height: 6px; background: #EFEFEA; }
    .bar-fill { display: block; height: 100%; background: #121214; }
    .bar-val { width: 32px; text-align: right; }

    /* ─── Checks / findings ─── */
    .check-block { border: 1px solid #E4E4E0; padding: 8px 11px; margin-bottom: 7px; background: #FFFFFF; }
    .check-head { page-break-after: avoid; }
    .check-title { font-weight: 600; font-size: 8.5pt; margin-left: 5px; }
    .check-cat { font-size: 7pt; color: #8C8C94; margin-left: 6px; }
    .check-value { font-size: 8pt; color: #121214; margin-top: 3px; }
    .check-desc { font-size: 8pt; color: #66666E; margin-top: 3px; }
    .status-tag { font-family: monospace, monospace; font-size: 6.5pt; font-weight: 700; padding: 1.5px 5px; border-radius: 2px; text-transform: uppercase; white-space: nowrap; }
    .st-pass { background: #E4E4E0; color: #121214; }
    .st-warn { background: #FEF3C7; color: #92400E; }
    .st-crit { background: #FEE2E2; color: #991B1B; }
    .st-nv { background: #FFFFFF; color: #66666E; border: 1px dashed #8C8C94; }
    .fix-box { margin-top: 5px; background: #F4F4F2; padding: 5px 8px; font-size: 8pt; }
    .code-block { background: #18181B; color: #FFFFFF; padding: 8px 10px; font-size: 7.5pt; font-family: monospace, monospace; white-space: pre-wrap; overflow-wrap: anywhere; margin: 6px 0 2px 0; }
    .chip { font-family: monospace, monospace; font-size: 7pt; text-transform: uppercase; border: 1px solid #D4D4D0; padding: 1px 5px; color: #66666E; white-space: nowrap; }
    .chip-yes { border-color: #121214; color: #121214; font-weight: 700; }
    .chip-warn { border-color: #D97706; color: #92400E; font-weight: 700; }

    .heading-list { list-style: none; margin: 6px 0 12px 0; padding: 0; font-family: monospace, monospace; font-size: 8pt; }
    .heading-list li { padding: 2px 0; border-bottom: 1px dotted #EFEFEA; overflow-wrap: anywhere; }
    .h-tag { display: inline-block; min-width: 26px; background: #F4F4F2; color: #66666E; font-size: 7pt; font-weight: 700; text-align: center; padding: 1px 4px; margin-right: 6px; }
    .h-l1 { font-weight: 700; color: #121214; }

    .verify-list { list-style: none; margin: 6px 0 12px 0; padding: 0; border: 1px dashed #D4D4D0; }
    .verify-list li { padding: 6px 10px; border-bottom: 1px solid #EFEFEA; font-size: 8.5pt; }
    .verify-list li:last-child { border-bottom: none; }
    .verify-item { font-weight: 600; display: block; }
    .verify-reason { color: #66666E; display: block; margin-top: 1px; }

    .remed-list { list-style: none; margin: 6px 0 12px 0; padding: 0; }
    .remed-list li { border: 1px solid #E4E4E0; padding: 7px 10px; margin-bottom: 6px; font-size: 8.5pt; }
    .remed-head { page-break-after: avoid; }

    .intel-group { border: 1px solid #E4E4E0; padding: 8px 11px; margin-bottom: 8px; }
    .intel-group .subhead { margin-top: 0; }
    .intel-group .kv-table { margin-bottom: 2px; }

    .rec-block { border: 1px solid #E4E4E0; border-left: 3px solid #121214; padding: 8px 11px; margin-bottom: 8px; font-size: 8.5pt; }
    .rec-head { page-break-after: avoid; }
    .rec-block > div { margin-top: 3px; }

    /* ─── Next steps ─── */
    .step-box { border: 1px solid #E4E4E0; background: #FCFCFA; padding: 7px 11px; margin-bottom: 6px; font-size: 8.5pt; page-break-inside: avoid; }

    /* ─── Milestones ─── */
    .milestone-box { border: 1px solid #E4E4E0; border-left: 3px solid #121214; background: #FCFCFA; padding: 7px 11px; margin-bottom: 6px; font-size: 8.5pt; page-break-inside: avoid; }

    /* ─── Certification ─── */
    .cert-section { border: 2px solid #121214; padding: 26px 24px; text-align: center; margin: 10px 0 18px 0; page-break-inside: avoid; }
    .cert-kicker { font-family: monospace, monospace; font-size: 7.5pt; letter-spacing: 2px; text-transform: uppercase; color: #66666E; }
    .cert-title { font-size: 22pt; font-weight: 800; letter-spacing: 3px; margin: 10px 0 2px 0; }
    .cert-sub { font-size: 10pt; color: #66666E; margin-bottom: 8px; }
    .cert-score { font-family: monospace, monospace; font-size: 40pt; font-weight: 300; line-height: 1; margin-top: 6px; }
    .cert-den { font-size: 14pt; color: #8C8C94; }
    .cert-score-label { font-family: monospace, monospace; font-size: 8pt; letter-spacing: 2px; text-transform: uppercase; color: #66666E; margin-bottom: 10px; }
    .cert-meta { text-align: left; margin-top: 8px; }
    .cert-statement { font-size: 9.5pt; font-style: italic; margin: 12px 0 6px 0; }

    .doc-footer { margin-top: 24px; border-top: 1px solid #EFEFEA; padding-top: 8px; display: flex; justify-content: space-between; gap: 12px; font-size: 7.5pt; font-family: monospace, monospace; color: #8C8C94; page-break-inside: avoid; }
  </style>
</head>
<body>
  <div class="print-controls">
    <div>Rankly Intelligence Document · ${escapeHtml(report.domain)}</div>
    <div>
      <button onclick="window.print()">Print / Save as PDF</button>
    </div>
  </div>

  <div class="report-container">
    <!-- Document Header -->
    <div class="doc-header">
      <div class="brand-group">
        <img src="${logoSrc}" alt="Rankly" class="brand-logo-img" />
        <div class="brand-sub">Website Visibility Intelligence · <strong>by Nyxen</strong></div>
        <div class="doc-kind">Rankly Website Intelligence Report</div>
      </div>
      <div class="meta-box">
        <div>AUDIT ID: <strong>${escapeHtml(report.id)}</strong></div>
        <div>${escapeHtml(report.formattedDate)}</div>
        ${certified ? `<div><span class="cert-mark">★ RANKLY CERTIFIED · ${num(report.overallScore)}/100</span></div>` : ""}
      </div>
      <div class="spectral-accent-line" aria-hidden="true"></div>
    </div>

    <!-- Domain Title -->
    <h1 class="domain-heading">${escapeHtml(report.domain)}</h1>
    <div class="page-title">${escapeHtml(report.title)}</div>

    ${buildContents(report, certified)}
    ${buildExecutiveSummary(report)}
    ${buildScoreOverview(report)}
    ${buildWhyNotHigher(report)}
    ${buildMilestones(report)}
    ${buildVisualDiagnostics(report)}
    ${buildPillarBreakdown(report)}
    ${buildAeoGeo(report)}
    ${buildSignalMatrix(report)}
    ${buildSnapshot(report)}
    ${buildPageIntelligence(report)}
    ${buildDetailedChecks(report)}
    ${buildCouldntVerify(report)}
    ${buildRemediation(report)}
    ${buildAiInterpretation(report)}
    ${buildNextSteps(report)}
    ${buildTechnicalDetails(report)}
    ${buildCertification(report)}

    <!-- Document Footer -->
    <div class="doc-footer">
      <div>Generated by Rankly (https://rankly.nyxen.in) · An independent product by Nyxen</div>
      <div>CONFIDENTIAL AUDIT ${escapeHtml(report.id)}</div>
    </div>
  </div>
</body>
</html>`;
}
