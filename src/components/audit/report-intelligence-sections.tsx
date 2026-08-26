"use client";

import React, { useState } from "react";
import { AlertTriangle, ChevronDown, HelpCircle, MinusCircle, ShieldQuestion, Sparkles, Wrench } from "lucide-react";
import type {
  AuditConfidence,
  PillarScoreBreakdown,
  RemediationItem,
  ScoreCeiling,
  ScoreImpactFactor,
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
}: {
  ceilings?: ScoreCeiling[];
  rawPillarScores?: { seo: number; aeo: number; geo: number };
}) {
  if (!ceilings || ceilings.length === 0) return null;
  const pillarLabel = (p: string) =>
    p === "SEO" ? "SEO" : p === "AEO" ? "AEO" : p === "GEO" ? "GEO" : p.toLowerCase();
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
                {c.ceiling} · Final: {Math.min(rawPillarScores[c.pillar.toLowerCase() as "seo" | "aeo" | "geo"] ?? c.ceiling, c.ceiling)}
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
      <div className="border border-[#EFEFEA] bg-white divide-y divide-[#EFEFEA] sm:grid sm:grid-cols-2 sm:gap-x-8 sm:divide-y-0">
        {matrix.map((s) => (
          <div
            key={s.signal}
            className="flex items-baseline justify-between gap-4 px-5 py-2.5 text-xs border-b border-[#EFEFEA] sm:border-b"
          >
            <span className="text-[#121214] truncate">{s.signal}</span>
            <span className="flex items-center gap-3 shrink-0">
              <span className="font-mono text-[9px] uppercase tracking-wider text-[#B9B9B4] capitalize">
                {s.impact}
              </span>
              <span className={`font-mono text-[10px] font-medium ${STATUS_STYLES[s.status] ?? ""}`}>
                {s.status.replace("_", " ")}
              </span>
            </span>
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
