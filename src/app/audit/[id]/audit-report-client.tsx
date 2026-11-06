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
  ScoreMilestonesSection,
  SignalMatrixSection,
  WhyNotHigherSection,
} from "@/components/audit/report-intelligence-sections";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { NativeAd } from "@/components/ads/native-ad";
import {
  authenticatedFetch,
  AuthenticationTokenError,
  UnauthenticatedError,
} from "@/lib/firebase/api";
import { useAuth } from "@/components/auth/auth-provider";
import type { SeoAuditReport } from "@/types/audit";

type Variant = "overview" | "details";
type Status = "loading" | "ready" | "notfound" | "unavailable" | "session" | "network";
export type ReportLoadMode = "deferred" | "authenticated" | "anonymous";

interface Props {
  auditId: string;
  variant: Variant;
}

interface FetchedReport {
  report: SeoAuditReport;
  /** Authoritative Firestore creation date (ISO) for display. */
  createdAt?: string | null;
}

export type ReportLoadResult =
  | { kind: "deferred" }
  | { kind: "ready"; data: FetchedReport }
  | { kind: Exclude<Status, "loading" | "ready"> };

/**
 * Fetch one authoritative report without changing identity mode. An
 * authenticated failure is never permission to retry as an anonymous visitor.
 */
export async function loadAuditReport(
  auditId: string,
  mode: ReportLoadMode,
  signal?: AbortSignal
): Promise<ReportLoadResult> {
  if (mode === "deferred") return { kind: "deferred" };

  try {
    const url = `/api/audit/${encodeURIComponent(auditId)}`;
    const res =
      mode === "authenticated"
        ? await authenticatedFetch(url, { signal })
        : await fetch(url, { signal });
    const json = (await res.json().catch(() => null)) as
      | ({ report?: SeoAuditReport; createdAt?: string | null } & Record<string, unknown>)
      | null;

    if (res.ok && json?.report) {
      return { kind: "ready", data: { report: json.report, createdAt: json.createdAt ?? null } };
    }
    if (res.status === 401) return { kind: "session" };
    if (res.status === 404) return { kind: "notfound" };
    if (res.status === 503 || res.status >= 500) return { kind: "unavailable" };
    return { kind: "unavailable" };
  } catch (error) {
    if (error instanceof UnauthenticatedError || error instanceof AuthenticationTokenError) {
      return { kind: "session" };
    }
    if ((error as { name?: string } | null)?.name === "AbortError") throw error;
    return { kind: "network" };
  }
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
  const [loadedForUid, setLoadedForUid] = useState<string | null | undefined>(undefined);
  const { user, loading: authLoading } = useAuth();
  const viewerUid = user?.uid ?? null;
  const mode: ReportLoadMode = authLoading ? "deferred" : user ? "authenticated" : "anonymous";

  const load = useCallback(async (signal?: AbortSignal) => {
    setState("loading");
    if (mode === "deferred") return;
    try {
      let res: Response;
      if (mode === "authenticated") {
        res = await authenticatedFetch(`/api/audit/${encodeURIComponent(auditId)}`, { signal });
      } else {
        // Signed out (or token unavailable) — public/guest reports still load.
        res = await fetch(`/api/audit/${encodeURIComponent(auditId)}`, { signal });
      }
      const json = (await res.json().catch(() => null)) as
        | ({ report?: SeoAuditReport; createdAt?: string | null } & Record<string, unknown>)
        | null;

      if (res.ok && json?.report) {
        setData({ report: json.report, createdAt: json.createdAt ?? null });
        setLoadedForUid(viewerUid);
        setState("ready");
      } else if (res.status === 401) {
        setData(null);
        setLoadedForUid(undefined);
        setState("session");
      } else if (res.status === 503 || res.status >= 500) {
        setData(null);
        setLoadedForUid(undefined);
        setState("unavailable");
      } else if (res.status === 404) {
        setData(null);
        setLoadedForUid(undefined);
        setState("notfound");
      } else {
        setData(null);
        setLoadedForUid(undefined);
        setState("unavailable");
      }
    } catch (error) {
      if ((error as { name?: string } | null)?.name === "AbortError") return;
      setData(null);
      setLoadedForUid(undefined);
      setState(
        error instanceof UnauthenticatedError || error instanceof AuthenticationTokenError
          ? "session"
          : "network"
      );
    }
  }, [auditId, mode, viewerUid]);

  useEffect(() => {
    // Yield one microtask before the first fetch so the loading state renders
    // without triggering a synchronous setState inside the effect body.
    let cancelled = false;
    const controller = new AbortController();
    void (async () => {
      if (mode === "deferred") return;
      await Promise.resolve();
      if (!cancelled) await load(controller.signal);
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [load, mode]);

  // A result obtained under a previous account is never rendered while an
  // auth transition is resolving. This prevents a private report flashing
  // after sign-out or an account switch, even if an old request settles late.
  if (state === "loading" || (state === "ready" && loadedForUid !== viewerUid)) {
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

  if (state === "session" || state === "network") {
    const sessionProblem = state === "session";
    return (
      <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col">
        <Navbar />
        <main className="flex-1 mx-auto w-full max-w-md px-6 py-24 text-center space-y-5">
          <h1 className="text-xl sm:text-2xl font-light tracking-tight">
            {sessionProblem ? "Your session needs attention." : "Connection temporarily unavailable."}
          </h1>
          <p className="text-sm text-[#66666E] leading-relaxed">
            {sessionProblem
              ? "Please sign in again, then try opening this report."
              : "Rankly couldn't reach the report service. Please try again shortly."}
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
        {/* Single advertisement only after all completed sections and before footer */}
        <div className="pt-8 border-t border-[#EFEFEA]">
          <NativeAd slotType="rectangle" className="my-0" />
        </div>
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
          <ScoreCeilingBanner
            ceilings={report.scoreCeilings}
            rawPillarScores={report.rawPillarScores}
            finals={{
              seo: report.pillars.seo.score,
              aeo: report.pillars.aeo.score,
              geo: report.pillars.geo.score,
              overall: report.overallScore,
            }}
          />
        </div>
      </div>

      {/* 02. Why this score — largest deterministic score-impacting factors */}
      <WhyNotHigherSection factors={report.whyNotHigher} />

      {/* 02·B. Milestones — what prevented 90 / 95 / 98 / 100 */}
      <ScoreMilestonesSection milestones={report.milestones} />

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

      {/* Single advertisement only after the entire completed report content and before footer */}
      <div className="pt-8 border-t border-[#EFEFEA]">
        <NativeAd slotType="rectangle" className="my-0" />
      </div>
    </>
  );
}
