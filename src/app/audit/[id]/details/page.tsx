import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { AuditHeader } from "@/components/audit/audit-header";
import { DetailedChecksTable } from "@/components/audit/detailed-checks-table";
import { NativeAd } from "@/components/ads/native-ad";
import { DEMO_AUDIT } from "@/lib/demo-data";
import { normalizeAuditIdParam } from "@/lib/api/validate";
import type { Metadata } from "next";
import { AuditReportClient } from "../audit-report-client";

export const dynamic = "force-dynamic";

interface AuditDetailsPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Report details page — FIRESTORE-AUTHORITATIVE in production.
 * Identical retrieval path and security model as the overview page:
 * non-demo reports load through /api/audit/[id] (ownership, guest expiry,
 * 503 handling enforced server-side). Legacy storage is never consulted.
 */
export async function generateMetadata({ params }: AuditDetailsPageProps): Promise<Metadata> {
  const { id } = await params;
  const normalizedId = normalizeAuditIdParam(id);
  if (normalizedId === "demo") {
    return {
      title: `Diagnostics & Checks — ${DEMO_AUDIT.domain} | Rankly`,
      description: `Detailed signal diagnostics and checks for ${DEMO_AUDIT.domain}.`,
    };
  }
  return {
    title: "Audit Diagnostics & Checks — Rankly",
    robots: { index: false, follow: false },
  };
}

export default async function AuditDetailsPage({ params }: AuditDetailsPageProps) {
  const { id } = await params;
  const normalizedId = normalizeAuditIdParam(id);

  if (!normalizedId) {
    return (
      <div className="min-h-screen bg-[#FBFBFA] flex items-center justify-center">
        <p className="font-mono text-xs text-[#66666E]">Audit not found.</p>
      </div>
    );
  }

  if (normalizedId === "demo") {
    const report = DEMO_AUDIT;
    const techChecks = report.checks.filter((c) => c.category === "technical");
    const onpageChecks = report.checks.filter((c) => c.category === "onpage");
    const contentChecks = report.checks.filter((c) => c.category === "content");
    const socialChecks = report.checks.filter((c) => c.category === "social");
    const sections = [
      { n: "01", title: "Technical SEO Signals", checks: techChecks, score: report.categories.technical.score },
      { n: "02", title: "On-Page SEO Signals", checks: onpageChecks, score: report.categories.onpage.score },
      { n: "03", title: "Content & Semantic Structure", checks: contentChecks, score: report.categories.content.score },
      { n: "04", title: "Search & Social Discoverability", checks: socialChecks, score: report.categories.social.score },
    ];
    return (
      <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
        <div>
          <Navbar />
          <AuditHeader report={report} activeTab="details" />
          <main className="mx-auto max-w-6xl px-6 py-12 space-y-16">
            {sections.map((s) => (
              <section key={s.n} className="space-y-6">
                <div className="flex items-baseline justify-between border-b border-[#EFEFEA] pb-4 gap-3">
                  <div>
                    <span className="font-mono text-xs text-[#66666E]">{s.n}</span>
                    <h2 className="text-xl sm:text-2xl font-light tracking-tight text-[#121214]">{s.title}</h2>
                  </div>
                  <span className="font-mono text-xs text-[#66666E] shrink-0">Score: {s.score} / 100</span>
                </div>
                <DetailedChecksTable checks={s.checks} />
              </section>
            ))}
            {/* Single advertisement only after all completed sections */}
            <div className="pt-8 border-t border-[#EFEFEA]">
              <NativeAd slotType="rectangle" className="my-0" />
            </div>
          </main>
        </div>
        <Footer />
      </div>
    );
  }

  return <AuditReportClient auditId={normalizedId} variant="details" />;
}
