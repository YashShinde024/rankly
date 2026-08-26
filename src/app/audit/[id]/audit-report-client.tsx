"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { AuditHeader } from "@/components/audit/audit-header";
import { AuditLocalNav } from "@/components/audit/audit-local-nav";
import { ExecutiveSummarySection } from "@/components/audit/executive-summary-section";
import { VisualChartsSection } from "@/components/audit/visual-charts-section";
import { AeoGeoDiagnosticsSection } from "@/components/audit/aeo-geo-diagnostics-section";
import { PageSnapshotSection } from "@/components/audit/page-snapshot-section";
import { DetailedChecksTable } from "@/components/audit/detailed-checks-table";
import { AiRecommendations } from "@/components/audit/ai-recommendations";
import { NextStepsSection } from "@/components/audit/next-steps-section";
import { TechnicalDetailsSection } from "@/components/audit/technical-details-section";
import { AuditNotFound } from "@/components/audit/audit-not-found";
import {
  ConfidenceBadge,
  CouldntVerifySection,
  PageIntelligenceSection,
  PillarBreakdownTable,
  QuickWinsDeepFixesSection,
  ScoreCeilingBanner,
  SignalMatrixSection,
  WhyNotHigherSection,
} from "@/components/audit/report-intelligence-sections";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { authenticatedFetch } from "@/lib/firebase/api";
import type { SeoAuditReport } from "@/types/audit";

type Variant = "overview" | "details";
type Status = "loading" | "ready" | "notfound" | "unavailable";

interface Props {
  auditId: string;
  variant: Variant;
}

interface FetchedReport {
  report: SeoAuditReport;
  /** Authoritative Firestore creation date (ISO) for display. */
  createdAt?: string | null;
}

/**
 * Client-side report retrieval through the AUTHORITATIVE API
 * (`/api/audit/[id]`) — never the legacy store. Authorization, guest expiry,
 * and private-report ownership are enforced once, server-side, by that route;
 * this component deliberately does not duplicate them.
 *
 * Signed-in visitors send their Firebase ID token via authenticatedFetch;
 * signed-out visitors fall back to a plain request so public/guest reports
 * keep working. The client cache is only a hint and is never authoritative.
 */
export function AuditReportClient({ auditId, variant }: Props) {
  const [state, setState] = useState<Status>("loading");
  const [data, setData] = useState<FetchedReport | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    try {
      let res: Response;
      try {
        res = await authenticatedFetch(`/api/audit/${encodeURIComponent(auditId)}`);
      } catch {
        // Signed out (or token unavailable) — public/guest reports still load.
        res = await fetch(`/api/audit/${encodeURIComponent(auditId)}`);
      }
      const json = (await res.json().catch(() => null)) as
        | ({ report?: SeoAuditReport; createdAt?: string | null } & Record<string, unknown>)
        | null;

      if (res.ok && json?.report) {
        setData({ report: json.report, createdAt: json.createdAt ?? null });
        setState("ready");
      } else if (res.status === 503) {
        setState("unavailable");
      } else {
        setState("notfound");
      }
    } catch {
      setState("unavailable");
    }
  }, [auditId]);

  useEffect(() => {
    // Yield one microtask before the first fetch so the loading state renders
    // without triggering a synchronous setState inside the effect body.
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (!cancelled) await load();
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  if (state === "loading") {
    return (
      <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col">
        <Navbar />
        <main className="flex-1 mx-auto w-full max-w-6xl px-6 py-16 space-y-6" aria-busy="true" aria-label="Loading report">
          <div className="h-6 w-48 bg-[#EFEFEA] animate-pulse rounded-sm" />
          <div className="h-40 border border-[#EFEFEA] bg-white p-6 space-y-4">
            <div className="h-4 w-2/3 bg-[#EFEFEA] animate-pulse rounded-sm" />
            <div className="h-4 w-1/2 bg-[#F3F3EF] animate-pulse rounded-sm" />
            <div className="h-4 w-3/5 bg-[#F3F3EF] animate-pulse rounded-sm" />
          </div>
          <div className="grid sm:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-28 border border-[#EFEFEA] bg-white animate-pulse" />
            ))}
          </div>
          <p className="text-xs font-mono text-[#8C8C94]">Loading your report…</p>
        </main>
        <Footer />
      </div>
    );
  }

  if (state === "unavailable") {
    return (
      <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col">
        <Navbar />
        <main className="flex-1 mx-auto w-full max-w-md px-6 py-24 text-center space-y-5">
          <h1 className="text-xl sm:text-2xl font-light tracking-tight">
            Report temporarily <SpectralEnding>unavailable.</SpectralEnding>
          </h1>
          <p className="text-sm text-[#66666E] leading-relaxed">
            Rankly&apos;s storage is briefly unreachable. Your report has not been lost.
          </p>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
          >
            Try again
          </button>
        </main>
        <Footer />
      </div>
    );
  }

  if (state === "notfound" || !data) {
    return <AuditNotFound auditId={auditId} />;
  }

  const { report } = data;
  // The analyzed date is rendered once, authoritatively, inside AuditHeader
  // (Firestore createdAt) — no competing timestamp lines below it.

  const chrome = (activeTab: "overview" | "details", children: React.ReactNode) => (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />
        <AuditHeader report={report} activeTab={activeTab} analyzedAt={data.createdAt ?? null} />
        {activeTab === "overview" && <AuditLocalNav />}
        <main className="mx-auto max-w-6xl px-6 py-12 space-y-10">
          {children}
        </main>
      </div>
      <Footer />
    </div>
  );

  if (variant === "details") {
    const byCategory = (cat: string) => report.checks.filter((c) => c.category === cat);
    const sections = [
      { n: "01", title: "Technical SEO Signals", cat: "technical", label: "Technical SEO Signals" },
      { n: "02", title: "On-Page SEO Signals", cat: "onpage", label: "On-Page SEO Signals" },
      { n: "03", title: "Content & Semantic Structure", cat: "content", label: "Content & Semantic Structure" },
      { n: "04", title: "Search & Social Discoverability", cat: "social", label: "Search & Social Discoverability" },
    ] as const;
    return chrome(
      "details",
      <>
        {sections.map((s) => (
          <section key={s.cat} className="space-y-6">
            <div className="flex items-baseline justify-between border-b border-[#EFEFEA] pb-4 gap-3">
              <div>
                <span className="font-mono text-xs text-[#66666E]">{s.n}</span>
                <h2 className="text-xl sm:text-2xl font-light tracking-tight text-[#121214]">{s.title}</h2>
              </div>
              <span className="font-mono text-xs text-[#66666E] shrink-0">
                Score: {report.categories[s.cat]?.score ?? 0} / 100
              </span>
            </div>
            <DetailedChecksTable checks={byCategory(s.cat)} />
          </section>
        ))}
      </>
    );
  }

  return chrome(
    "overview",
    <>
      {/* 01. Executive signal & 3 Pillars (SEO, AEO, GEO) + audit confidence */}
      <div className="space-y-6 border-b border-[#EFEFEA] pb-12">
        <ExecutiveSummarySection report={report} />
        <div className="flex flex-wrap items-start gap-6">
          <ConfidenceBadge confidence={report.auditConfidence} />
          <ScoreCeilingBanner ceilings={report.scoreCeilings} rawPillarScores={report.rawPillarScores} />
        </div>
      </div>

      {/* 02. Why this score — largest deterministic score-impacting factors */}
      <WhyNotHigherSection factors={report.whyNotHigher} />

      {/* 3. Visual Diagnostic Charts */}
      <VisualChartsSection report={report} />

      {/* 04. Score breakdown — per-pillar subcategory math */}
      <PillarBreakdownTable breakdown={report.pillarBreakdown} />

      {/* 4. AEO & GEO Readiness Diagnostics */}
      <AeoGeoDiagnosticsSection aeo={report.aeoSignals} geo={report.geoSignals} headingTree={report.headingTree} />

      {/* 05. Signal matrix — every evaluated signal at a glance */}
      <SignalMatrixSection matrix={report.signalMatrix} />

      {/* 5. Page Health Snapshot */}
      <PageSnapshotSection snapshot={report.snapshot} />

      {/* 05·B. Page intelligence — deterministic measurable facts */}
      <PageIntelligenceSection intel={report.pageIntelligence} />

      {/* 06. Evidence — comprehensive expandable findings table */}
      <DetailedChecksTable checks={report.checks} />

      {/* 07. Couldn't verify — honest evidence gaps */}
      <CouldntVerifySection items={report.couldntVerify} />

      {/* 08. Quick wins / deep fixes */}
      <QuickWinsDeepFixesSection quickWins={report.quickWins} deepFixes={report.deepFixes} />

      {/* 09. Rankly AI Interpretation (never mutates scores or findings) */}
      <AiRecommendations recommendations={report.recommendations} isAvailable={report.aiInsight.isAvailable} />

      {/* 10. Action Plan (deterministic priority roadmap) */}
      <NextStepsSection steps={report.nextSteps} />

      {/* 11. Server & Crawler Directives Matrix */}
      <TechnicalDetailsSection technical={report.technicalDetails} />
    </>
  );
}
