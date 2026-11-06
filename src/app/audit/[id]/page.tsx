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
import { NativeAd } from "@/components/ads/native-ad";
import { DEMO_AUDIT } from "@/lib/demo-data";
import { normalizeAuditIdParam } from "@/lib/api/validate";
import type { Metadata } from "next";
import { AuditReportClient } from "./audit-report-client";

export const dynamic = "force-dynamic";

interface AuditPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Report overview page — FIRESTORE-AUTHORITATIVE in production.
 *
 * Architecture (Phase 3 fix): non-demo reports are retrieved by the client
 * through `/api/audit/[id]`, the SAME authoritative, security-enforcing path
 * as every other consumer. The API route reads Firestore via the repository,
 * enforces private-report ownership with the verified Firebase token,
 * enforces guest expiry, and returns 503 when storage is unavailable.
 * The legacy Blob/KV/filesystem store is NEVER consulted here.
 *
 * The demo report is public and renders server-side without any fetch.
 */
export async function generateMetadata({ params }: AuditPageProps): Promise<Metadata> {
  const { id } = await params;
  const normalizedId = normalizeAuditIdParam(id);
  if (normalizedId === "demo") {
    return {
      title: `${DEMO_AUDIT.domain} — Rankly Audit`,
      description: `Example website search and AI visibility diagnostic for ${DEMO_AUDIT.domain}.`,
    };
  }
  return {
    title: "Website Audit Report — Rankly",
    // Reports are private by default: never indexed, never listed.
    robots: { index: false, follow: false },
  };
}

export default async function AuditPage({ params }: AuditPageProps) {
  const { id } = await params;
  const normalizedId = normalizeAuditIdParam(id);

  if (!normalizedId) {
    // Invalid ID shape → the client view would 404 anyway; render nothing here
    // so the shared not-found experience handles it after hydration-free SSR.
    return (
      <div className="min-h-screen bg-[#FBFBFA] flex items-center justify-center">
        <p className="font-mono text-xs text-[#66666E]">Audit not found.</p>
      </div>
    );
  }

  if (normalizedId === "demo") {
    const report = DEMO_AUDIT;
    return (
      <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
        <div>
          <Navbar />
          <AuditHeader report={report} activeTab="overview" />
          <AuditLocalNav />
          <main className="mx-auto max-w-6xl px-6 py-12 space-y-16">
            <ExecutiveSummarySection report={report} />
            <VisualChartsSection report={report} />
            <AeoGeoDiagnosticsSection aeo={report.aeoSignals} geo={report.geoSignals} headingTree={report.headingTree} />
            <PageSnapshotSection snapshot={report.snapshot} />
            <DetailedChecksTable checks={report.checks} />
            <AiRecommendations recommendations={report.recommendations} isAvailable={report.aiInsight.isAvailable} />
            <NextStepsSection steps={report.nextSteps} />
            <TechnicalDetailsSection technical={report.technicalDetails} />
            {/* Single advertisement only after the entire completed report content */}
            <div className="pt-8 border-t border-[#EFEFEA]">
              <NativeAd slotType="rectangle" className="my-0" />
            </div>
          </main>
        </div>
        <Footer />
      </div>
    );
  }

  return <AuditReportClient auditId={normalizedId} variant="overview" />;
}
