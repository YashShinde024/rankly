"use client";

import React, { useState } from "react";
import { AlertTriangle, ChevronDown, HelpCircle, MinusCircle, ShieldQuestion, Sparkles, Wrench } from "lucide-react";
import type {
  AuditConfidence,
  PageIntelligence,
  PillarScoreBreakdown,
  RemediationItem,
  ScoreCeiling,
  ScoreImpactFactor,
  ScoreMilestone,
  SignalMatrixEntry,
  UnverifiedItem,
} from "@/types/audit";

/**
 * Targeted report-intelligence sections (v2 scoring model).
 *
 * Every component renders NOTHING when its data is absent — legacy reports
 * saved before this model keep rendering exactly as before. All values shown
 * here come from the deterministic engine; the AI layer never writes them.
 */

function SectionShell({
  n,
  title,
  subtitle,
  children,
}: {
  n: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-6 border-b border-[#EFEFEA] pb-12">
      <div className="border-b border-[#EFEFEA] pb-4">
        <span className="font-mono text-xs text-[#66666E]">{n}</span>
        <h2 className="text-xl sm:text-2xl font-light tracking-tight text-[#121214]">{title}</h2>
        <p className="mt-1 text-xs text-[#66666E]">{subtitle}</p>
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* AUDIT CONFIDENCE                                                    */
/* ------------------------------------------------------------------ */

export function ConfidenceBadge({ confidence }: { confidence?: AuditConfidence }) {
  if (!confidence) return null;
  const tone =
    confidence.percent >= 90
      ? "text-emerald-800 border-emerald-200 bg-emerald-50"
      : confidence.percent >= 70
      ? "text-amber-900 border-amber-200 bg-amber-50"
      : "text-rose-900 border-rose-200 bg-rose-50";
  return (
    <div className={`inline-flex flex-col gap-1 border p-4 text-xs ${tone}`} aria-label={`Audit confidence ${confidence.percent} percent`}>
      <span className="font-mono text-[10px] uppercase tracking-widest">Audit confidence</span>
      <span className="font-mono text-lg font-semibold">{confidence.percent}%</span>
      <span className="font-mono text-[10px] uppercase tracking-wider opacity-80">
        Evidence coverage · HTML {confidence.htmlFetched ? "✓" : "✕"} · robots{" "}
        {confidence.robotsChecked ? "✓" : "✕"} · sitemap {confidence.sitemapChecked ? "✓" : "✕"} ·
        structured data {confidence.structuredDataParsed ? "✓" : "✕"}
      </span>
      {confidence.notes.length > 0 && (
        <ul className="list-disc pl-4 space-y-0.5 opacity-90">
          {confidence.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <span className="text-[10px] opacity-70">
        Confidence describes how complete the evidence collection was — it is not a quality score of your website.
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* SCORE CEILING                                                       */
/* ------------------------------------------------------------------ */

export function ScoreCeilingBanner({
  ceilings,
  rawPillarScores,
  finals,
}: {
  ceilings?: ScoreCeiling[];
  rawPillarScores?: { seo: number; aeo: number; geo: number };
  /** Canonical finals straight from the engine — the banner never recomputes caps. */
  finals?: { seo: number; aeo: number; geo: number; overall: number };
}) {
  if (!ceilings || ceilings.length === 0) return null;
  const pillarLabel = (p: string) =>
    p === "SEO"
      ? "SEO"
      : p === "AEO"
        ? "AEO"
        : p === "GEO"
          ? "GEO"
          : p === "Overall"
            ? "Overall score"
            : p.toLowerCase();
  const canonicalFinal = (pillar: string): number | null => {
    if (!finals) return null;
    if (pillar === "Overall") return finals.overall;
    const key = pillar.toLowerCase() as "seo" | "aeo" | "geo";
    return finals[key] ?? null;
  };
  return (
    <div className="border border-amber-300 bg-amber-50 p-5 space-y-3" role="note">
      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-amber-900">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Score ceiling active
      </div>
      <ul className="space-y-3">
        {ceilings.map((c) => (
          <li key={c.code} className="text-xs text-amber-950 space-y-1.5">
            <p className="font-medium">
              <span className="font-mono">{pillarLabel(c.pillar)}</span> cannot exceed{" "}
              <span className="font-mono font-semibold">{c.ceiling}</span> because:
            </p>
            <p className="leading-relaxed text-amber-900/90">{c.reason}</p>
            {rawPillarScores && (
              <p className="font-mono text-[11px] text-amber-800">
                Raw: {rawPillarScores[c.pillar.toLowerCase() as "seo" | "aeo" | "geo"] ?? "—"} · Ceiling:{" "}
                {c.ceiling} · Final: {canonicalFinal(c.pillar) ?? "—"}
              </p>
            )}
            {c.ceiling <= 97 && (
              <p className="font-mono text-[11px] text-amber-900 font-medium">
                &#x26A0; Certification impact: An active score ceiling blocks Rankly Certification regardless of final score.
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* WHY THIS SCORE                                                      */
/* ------------------------------------------------------------------ */

export function WhyNotHigherSection({ factors }: { factors?: ScoreImpactFactor[] }) {
  if (!factors || factors.length === 0) return null;
  return (
    <SectionShell
      n="02"
      title="Why your score isn’t higher"
      subtitle="The largest score-impacting factors, derived directly from the scoring engine."
    >
      <ol className="divide-y divide-[#EFEFEA] border border-[#EFEFEA] bg-white">
        {factors.map((f, i) => (
          <li key={f.checkId} className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-3 text-sm text-[#121214]">
                <span className="font-mono text-[10px] text-[#B9B9B4]">{String(i + 1).padStart(2, "0")}</span>
                <span className="truncate">{f.title}</span>
                <span className="font-mono text-[10px] uppercase tracking-wider border border-[#EFEFEA] px-1.5 py-0.5 text-[#66666E]">
                  {f.pillar}
                </span>
              </p>
              <p className="mt-1 pl-7 text-xs text-[#8C8C94] leading-relaxed line-clamp-2">{f.reason}</p>
            </div>
            <div className="shrink-0 text-right">
              <span className="font-mono text-sm font-semibold text-rose-700">−{f.pointsLost}</span>
              <span className="block font-mono text-[9px] uppercase tracking-wider text-[#B9B9B4] capitalize">{f.severity}</span>
            </div>
          </li>
        ))}
      </ol>
    </SectionShell>
  );
}

/* ------------------------------------------------------------------ */
/* MILESTONES — what prevented 90 / 95 / 98 / 100                      */
/* ------------------------------------------------------------------ */

export function ScoreMilestonesSection({ milestones }: { milestones?: ScoreMilestone[] }) {
  if (!milestones || milestones.length === 0) return null;
  const remaining = milestones.filter((m) => m.gap > 0);
  if (remaining.length === 0) return null;
  return (
    <SectionShell
      n="02·B"
      title="What stands between you and the next milestone"
      subtitle="Deterministic bands derived from the scoring math — never a prediction."
    >
      <div className="space-y-4">
        {remaining.map((m) => (
          <div key={m.threshold} className="border border-[#EFEFEA] bg-white px-5 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <p className="text-sm font-medium text-[#121214]">{m.label}</p>
              <p className="font-mono text-xs text-[#66666E] tabular-nums">
                {m.gap > 0 ? `${m.gap} point${m.gap === 1 ? "" : "s"} away` : "reached"}
              </p>
            </div>
            <p className="mt-1.5 text-xs text-[#8C8C94] leading-relaxed">{m.summary}</p>
            {m.blockers.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {m.blockers.map((b) => (
                  <li key={`${m.threshold}-${b.checkId}`} className="flex items-baseline gap-2 text-[11px] text-[#66666E]">
                    <span className="font-mono text-[#B9B9B4]">▸</span>
                    <span className="truncate">
                      <span className="text-[#121214] font-medium">{b.title}</span>
                      {b.lost > 0 ? ` — ${b.lost} pts · ` : " — "}
                      {b.reason}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </SectionShell>
  );
}

/* ------------------------------------------------------------------ */
/* SCORE BREAKDOWN                                                     */
/* ------------------------------------------------------------------ */

export function PillarBreakdownTable({ breakdown }: { breakdown?: PillarScoreBreakdown }) {
  if (!breakdown) return null;
  const pillars = [
    { key: "seo" as const, label: "SEO" },
    { key: "aeo" as const, label: "AEO" },
    { key: "geo" as const, label: "GEO" },
  ];
  return (
    <SectionShell
      n="04"
      title="Score breakdown"
      subtitle="Exactly how each pillar was earned — deterministic and auditable."
    >
      <div className="grid gap-6 md:grid-cols-3">
        {pillars.map((p) => {
          const data = breakdown[p.key];
          return (
            <div key={p.key} className="border border-[#EFEFEA] bg-white divide-y divide-[#EFEFEA]">
              <div className="flex items-baseline justify-between px-4 py-3">
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E]">{p.label}</span>
                <span className="font-mono text-sm font-semibold text-[#121214]">
                  {data.final}
                  <span className="text-[#B9B9B4] text-xs"> /100</span>
                </span>
              </div>
              <dl className="px-4 py-3 space-y-2.5">
                {data.rows.map((r) => (
                  <div key={r.key}>
                    <div className="flex items-baseline justify-between gap-3 text-[11px]">
                      <dt className="text-[#66666E] truncate">{r.label}</dt>
                      <dd className="font-mono text-[#121214] shrink-0">
                        {r.earned}/{r.max}
                      </dd>
                    </div>
                    <div className="mt-1 h-1 w-full bg-[#EFEFEA]" aria-hidden="true">
                      <div
                        className="h-full spectrum-line"
                        style={{ width: `${Math.round((r.earned / Math.max(1, r.max)) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </dl>
              {data.raw > data.final && (
                <p className="px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-amber-800 bg-amber-50">
                  Raw {data.raw} · capped at {data.final}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </SectionShell>
  );
}

/* ------------------------------------------------------------------ */
/* SIGNAL MATRIX                                                       */
/* ------------------------------------------------------------------ */

const STATUS_STYLES: Record<string, string> = {
  PASS: "text-emerald-700",
  WARN: "text-amber-700",
  FAIL: "text-rose-700 font-semibold",
  NOT_VERIFIED: "text-[#8C8C94] border border-dashed border-[#D4D4D0] px-1.5 py-0.5 inline-block",
};

export function SignalMatrixSection({ matrix }: { matrix?: SignalMatrixEntry[] }) {
  if (!matrix || matrix.length === 0) return null;
  return (
    <SectionShell
      n="05"
      title="Signal matrix"
      subtitle="Every evaluated signal at a glance. “Not verified” means Rankly could not collect reliable evidence."
    >
      <div className="border border-[#EFEFEA] bg-white divide-y divide-[#EFEFEA]">
        {matrix.map((s) => (
          <div
            key={s.signal}
            className="px-5 py-3 text-xs"
          >
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-[#121214] truncate">{s.signal}</span>
              <span className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-[9px] uppercase tracking-wider text-[#66666E]">{s.pillar}</span>
              <span className="font-mono text-[9px] uppercase tracking-wider text-[#B9B9B4] capitalize">
                {s.impact}
              </span>
              <span className={`font-mono text-[10px] font-medium ${STATUS_STYLES[s.status] ?? ""}`}>
                {s.status.replace("_", " ")}
              </span>
              </span>
            </div>
            <p className="mt-1 text-[#66666E] leading-relaxed">{s.evidence}</p>
            {s.recommendation && <p className="mt-1 text-[#121214] leading-relaxed"><span className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94]">Recommended: </span>{s.recommendation}</p>}
          </div>
        ))}
      </div>
    </SectionShell>
  );
}

/* ------------------------------------------------------------------ */
/* COULDN'T VERIFY                                                     */
/* ------------------------------------------------------------------ */

export function CouldntVerifySection({ items }: { items?: UnverifiedItem[] }) {
  if (!items || items.length === 0) return null;
  return (
    <SectionShell
      n="06"
      title="Couldn’t verify"
      subtitle="Rankly never claims to have inspected what it could not access."
    >
      <ul className="border border-dashed border-[#D4D4D0] bg-[#FCFCFB] divide-y divide-[#EFEFEA]">
        {items.map((it) => (
          <li key={it.item} className="flex items-start gap-3 px-5 py-3.5 text-xs">
            <ShieldQuestion className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C8C94]" aria-hidden="true" />
            <div>
              <span className="font-medium text-[#121214]">{it.item}</span>
              <span className="block mt-0.5 text-[#66666E] leading-relaxed">{it.reason}</span>
            </div>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

/* ------------------------------------------------------------------ */
/* QUICK WINS / DEEP FIXES                                             */
/* ------------------------------------------------------------------ */

function RemediationList({
  items,
  icon,
  emptyLabel,
}: {
  items: RemediationItem[];
  icon: React.ReactNode;
  emptyLabel: string;
}) {
  if (items.length === 0) {
    return <p className="text-xs text-[#8C8C94] font-mono px-1 py-3">{emptyLabel}</p>;
  }
  return (
    <ol className="divide-y divide-[#EFEFEA] border border-[#EFEFEA] bg-white">
      {items.map((r, i) => (
        <li key={r.id} className="flex items-start gap-3 px-5 py-4">
          <span className="font-mono text-[10px] text-[#B9B9B4] mt-0.5">{String(i + 1).padStart(2, "0")}</span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-baseline gap-x-2.5 text-sm text-[#121214]">
              <span>{r.title}</span>
              <span className="font-mono text-[9px] uppercase tracking-wider border border-[#EFEFEA] px-1.5 py-0.5 text-[#66666E]">
                {r.pillar}
              </span>
            </p>
            <p className="mt-1 text-xs text-[#66666E] leading-relaxed">{r.recommendation}</p>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-wider text-[#B9B9B4]">
              Effort {r.effort} · impact {r.impact}
              {r.pointsLost > 0 ? ` · −${r.pointsLost} pts` : ""}
            </p>
          </div>
          <span className="shrink-0 mt-0.5">{icon}</span>
        </li>
      ))}
    </ol>
  );
}

export function QuickWinsDeepFixesSection({
  quickWins,
  deepFixes,
}: {
  quickWins?: RemediationItem[];
  deepFixes?: RemediationItem[];
}) {
  if (!quickWins && !deepFixes) return null;
  if ((quickWins?.length ?? 0) === 0 && (deepFixes?.length ?? 0) === 0) return null;
  return (
    <SectionShell
      n="07"
      title="Quick wins & deep fixes"
      subtitle="Low-effort high-impact improvements first; strategic work after."
    >
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Quick wins
          </h3>
          <RemediationList items={quickWins ?? []} icon={<MinusCircle className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />} emptyLabel="No low-effort gaps detected in this audit." />
        </div>
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
            <Wrench className="h-3.5 w-3.5" aria-hidden="true" /> Deep fixes
          </h3>
          <RemediationList items={deepFixes ?? []} icon={<ChevronDown className="h-3.5 w-3.5 text-[#8C8C94]" aria-hidden="true" />} emptyLabel="No strategic-effort gaps detected in this audit." />
        </div>
      </div>
    </SectionShell>
  );
}

/* ------------------------------------------------------------------ */
/* PAGE INTELLIGENCE — deterministic measurable facts                  */
/* ------------------------------------------------------------------ */

function IntelRow({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 px-4 sm:px-5 py-2.5 border-b border-[#F3F3EF] last:border-b-0">
      <div className="min-w-0">
        <p className="text-xs text-[#121214] break-words">{label}</p>
        {note && <p className="text-[10px] text-[#8C8C94] leading-snug mt-0.5">{note}</p>}
      </div>
      <div className="font-mono text-xs tabular-nums shrink-0 max-w-[55%] break-words text-right">{value}</div>
    </div>
  );
}

function NotVerified() {
  return <span className="inline-flex items-center font-mono text-[9px] uppercase tracking-wider border border-[#EFEFEA] bg-[#FCFCFB] px-1.5 py-0.5 text-[#8C8C94]">Not verified</span>;
}

function YesNoChip({ ok, yesLabel = "Detected", noLabel = "Not detected" }: { ok: boolean; yesLabel?: string; noLabel?: string }) {
  return (
    <span
      className={`inline-flex items-center font-mono text-[9px] uppercase tracking-wider border px-1.5 py-0.5 ${
        ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-[#EFEFEA] bg-[#FCFCFB] text-[#8C8C94]"
      }`}
    >
      {ok ? yesLabel : noLabel}
    </span>
  );
}

function WarnChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center font-mono text-[9px] uppercase tracking-wider border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-amber-900">
      {label}
    </span>
  );
}

function IntelGroup({ title, explanation, children }: { title: string; explanation: string; children: React.ReactNode }) {
  return (
    <div className="border border-[#EFEFEA] bg-white">
      <div className="px-4 sm:px-5 pt-4 pb-2">
        <h4 className="font-mono text-[10px] uppercase tracking-widest text-[#121214]">{title}</h4>
        <p className="mt-0.5 text-[10px] text-[#8C8C94] leading-snug">{explanation}</p>
      </div>
      <div>{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* PAGE INTELLIGENCE SECTION                                           */
/* ------------------------------------------------------------------ */

/**
 * Deterministic page intelligence — measurable facts about the fetched page.
 * Renders nothing for legacy reports saved before this model existed.
 */
export function PageIntelligenceSection({ intel }: { intel?: PageIntelligence }) {
  if (!intel) return null;
  const f = (n: number) => n.toLocaleString("en-US");
  const sd = intel.structuredData;
  const fmtCounts = Object.entries(intel.images.formats)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k.toUpperCase()} ${v}`)
    .join(" · ");
  const freshnessVerified = intel.freshness.source !== null;

  return (
    <section className="space-y-6 border-b border-[#EFEFEA] pb-12">
      <div className="border-b border-[#EFEFEA] pb-4">
        <h2 className="text-xl sm:text-2xl font-light tracking-tight text-[#121214]">Page intelligence</h2>
        <p className="mt-1 text-xs text-[#66666E]">
          Measurable facts about the exact page Rankly fetched — computed by the deterministic
          engine, never estimated. Anything that couldn&apos;t be measured is marked Not verified.
          Link and image signals are page-level: one fetched URL, not a whole-site crawl.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <IntelGroup title="Content profile" explanation="How much readable, structured content the page serves.">
          <IntelRow label="Word count" value={f(intel.content.wordCount)} note="Visible body words after scripts, nav and footer are removed." />
          <IntelRow
            label="Headings H1 · H2 · H3 · H4+"
            value={`${intel.content.headingDistribution.h1} · ${intel.content.headingDistribution.h2} · ${intel.content.headingDistribution.h3} · ${intel.content.headingDistribution.h4plus}`}
            note="Heading depth shapes topical hierarchy for search and answer engines."
          />
          <IntelRow label="Paragraphs" value={f(intel.content.paragraphCount)} />
          <IntelRow
            label="Images per 100 words"
            value={intel.content.imagesPer100Words === null ? <NotVerified /> : intel.content.imagesPer100Words.toFixed(1)}
            note="Image/text balance of the page."
          />
          <IntelRow
            label="Open Graph coverage"
            value={
              <span className="flex flex-wrap justify-end gap-1">
                <YesNoChip ok={intel.content.ogCoverage.title} yesLabel="Title" noLabel="No title" />
                <YesNoChip ok={intel.content.ogCoverage.description} yesLabel="Desc" noLabel="No desc" />
                <YesNoChip ok={intel.content.ogCoverage.image} yesLabel="Image" noLabel="No image" />
              </span>
            }
            note="Preview metadata used by social networks and chat apps."
          />
          <IntelRow
            label="Twitter card coverage"
            value={
              <span className="flex flex-wrap justify-end gap-1">
                <YesNoChip ok={intel.content.twitterCoverage.card} yesLabel="Card" noLabel="No card" />
                <YesNoChip ok={intel.content.twitterCoverage.title} yesLabel="Title" noLabel="No title" />
                <YesNoChip ok={intel.content.twitterCoverage.image} yesLabel="Image" noLabel="No image" />
              </span>
            }
          />
        </IntelGroup>

        <IntelGroup title="Link signals" explanation="Anchor quality found on this single page — internal links pointing nowhere useful waste crawl equity.">
          <IntelRow label="Internal links" value={f(intel.links.internalCount)} note={`External links on the page: ${f(intel.links.externalCount)}`} />
          <IntelRow
            label="Weak anchors"
            value={f(intel.links.weakAnchorCount)}
            note={'Generic anchor text such as "click here" or "read more" describes no destination.'}
          />
          {intel.links.weakAnchorExamples.length > 0 && (
            <IntelRow
              label="Weak anchor examples"
              value={<span className="text-[11px]">{intel.links.weakAnchorExamples.join(" · ")}</span>}
            />
          )}
          <IntelRow
            label="Empty links (icon-only)"
            value={f(intel.links.emptyAnchorCount)}
            note="Anchor tags with no text and no alt-bearing image."
          />
        </IntelGroup>

        <IntelGroup title="Image signals" explanation="Alt-text hygiene and dimension hints affect accessibility and layout stability.">
          <IntelRow label="Total images" value={f(intel.images.total)} />
          <IntelRow label="Missing alt attribute" value={f(intel.images.missingAlt)} note="No alt attribute at all." />
          <IntelRow label='Empty alt (alt=&quot;&quot;)' value={f(intel.images.emptyAlt)} note="Declared decorative — correct when intentional." />
          <IntelRow
            label="With width/height attributes"
            value={`${f(intel.images.imagesWithDimensions)} / ${f(intel.images.total)}`}
            note="Dimension attributes reduce layout shift."
          />
          {fmtCounts && <IntelRow label="Formats detected" value={fmtCounts} />}
        </IntelGroup>

        <IntelGroup title="Structured data" explanation="Machine-readable schema blocks and how consistently they are used.">
          <IntelRow label="Valid JSON-LD blocks" value={f(sd.validBlocks)} />
          <IntelRow
            label="Invalid JSON-LD blocks"
            value={f(sd.invalidBlocks)}
            note={sd.invalidBlocks > 0 ? "Broken structured data cannot be read by search or answer engines." : undefined}
          />
          <IntelRow
            label="Schema types"
            value={sd.schemaTypes.length > 0 ? <span className="break-words">{sd.schemaTypes.join(", ")}</span> : <YesNoChip ok={false} />}
          />
          <IntelRow
            label="Duplicate type declarations"
            value={f(sd.duplicateTypeCount)}
            note={sd.duplicateTypeCount > 0 ? "The same @type in multiple blocks can create conflicting signals." : undefined}
          />
          <IntelRow
            label="Type coverage"
            value={
              <span className="flex flex-wrap justify-end gap-1">
                <YesNoChip ok={sd.organization} yesLabel="Organization" />
                <YesNoChip ok={sd.website} yesLabel="WebSite" />
                <YesNoChip ok={sd.breadcrumb} yesLabel="Breadcrumb" />
                <YesNoChip ok={sd.faq} yesLabel="FAQ" />
                <YesNoChip ok={sd.article} yesLabel="Article" />
              </span>
            }
          />
        </IntelGroup>
        <IntelGroup title="Entity identity — generative visibility readiness" explanation="Corroborating evidence about who owns this page; answer engines weigh consistency heavily.">
          <IntelRow label="Meta site name" value={intel.entity.metaSiteName ?? <NotVerified />} />
          <IntelRow label="Schema entity name" value={intel.entity.schemaName ?? <NotVerified />} />
          <IntelRow
            label="Name consistency"
            value={
              intel.entity.namesAgree === null ? (
                <NotVerified />
              ) : intel.entity.namesAgree ? (
                <YesNoChip ok yesLabel="Consistent" noLabel="Consistent" />
              ) : (
                <WarnChip label="Consistency issue" />
              )
            }
            note="og:site_name vs JSON-LD Organization/WebSite name."
          />
          <IntelRow label="sameAs profile links" value={f(intel.entity.sameAsCount)} note="Cross-references to official profiles inside JSON-LD." />
          <IntelRow label="Author/publisher signals" value={<YesNoChip ok={intel.entity.hasAuthorSignals} />} />
          <IntelRow
            label="Canonical host matches page host"
            value={
              intel.entity.canonicalHostConsistent === null ? (
                <NotVerified />
              ) : (
                <YesNoChip ok={intel.entity.canonicalHostConsistent} yesLabel="Consistent" noLabel="Mismatch" />
              )
            }
            note="A canonical pointing to another domain consolidates credit elsewhere."
          />
        </IntelGroup>

        <IntelGroup title="Answer readiness (AEO)" explanation="Whether questions on the page receive direct, extractable answers.">
          <IntelRow label="Question headings detected" value={f(intel.aeo.questionHeadings)} />
          <IntelRow
            label="Direct answers following questions"
            value={f(intel.aeo.questionHeadingsWithAnswer)}
            note="Question heading followed by ≥80 characters of substantive prose."
          />
          <IntelRow
            label="Answer coverage"
            value={intel.aeo.answerCoveragePercent === null ? <NotVerified /> : `${intel.aeo.answerCoveragePercent}%`}
            note={intel.aeo.answerCoveragePercent !== null ? "Answers ÷ question headings, rounded." : "No question headings — coverage is undefined."}
          />
          <IntelRow label="FAQ-like patterns visible" value={<YesNoChip ok={intel.aeo.faqLikePatterns} />} />
          <IntelRow label="FAQ schema present" value={<YesNoChip ok={intel.aeo.faqSchemaPresent} />} />
          {intel.aeo.visibleFaqWithoutSchema === true && (
            <IntelRow
              label="Potential consistency issue"
              value={<WarnChip label="FAQ markup without FAQ schema" />}
              note="Visible Q&A content exists but no FAQPage schema declares it."
            />
          )}
        </IntelGroup>

        <div className="lg:col-span-2">
          <IntelGroup title="Content freshness" explanation="Dates the page itself publishes — never inferred from the scan date.">
            <IntelRow
              label="Published"
              value={freshnessVerified && intel.freshness.publishedAt ? intel.freshness.publishedAt : <NotVerified />}
            />
            <IntelRow
              label="Last modified"
              value={freshnessVerified && intel.freshness.modifiedAt ? intel.freshness.modifiedAt : <NotVerified />}
              note={
                freshnessVerified
                  ? `Source: ${intel.freshness.source === "jsonld" ? "JSON-LD dateModified/datePublished" : "article meta tags"}`
                  : "This page exposes no trustworthy publish/update dates."
              }
            />
          </IntelGroup>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Expandable evidence entry (mobile tap / desktop keyboard)           */
/* ------------------------------------------------------------------ */

export function FindingEvidenceDisclosure({
  factor,
}: {
  factor: ScoreImpactFactor & { expected?: string; actual?: string; recommendation?: string; effort?: string };
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-[#EFEFEA] bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-4 px-5 py-3.5 text-left cursor-pointer"
      >
        <span className="text-sm text-[#121214] truncate">{factor.title}</span>
        <span className="flex items-center gap-2 shrink-0 font-mono text-xs">
          <span className="text-rose-700">−{factor.pointsLost}</span>
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </span>
      </button>
      {open && (
        <div className="px-5 pb-4 space-y-2.5 text-xs">
          {factor.expected && (
            <p><span className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] block">Expected</span>{factor.expected}</p>
          )}
          {factor.actual && (
            <p><span className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] block">Detected</span>{factor.actual}</p>
          )}
          {factor.recommendation && (
            <p><span className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] block">Recommendation</span>{factor.recommendation}</p>
          )}
        </div>
      )}
    </div>
  );
}
