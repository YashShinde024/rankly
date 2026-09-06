import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { getVerifiedCertification } from "@/lib/certification/records";
import { normalizeAuditIdParam } from "@/lib/api/validate";
import { BadgeEmbedSection } from "@/components/certificate/badge-embed-section";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return {
    title: "Certificate Verification — Rankly",
    description: `Verify a Rankly Certified website evaluation for ${id}.`,
    // Certificates resolve per-request against live Firestore state; they
    // must never be indexed as stable pages.
    robots: { index: false, follow: false },
  };
}

/**
 * Public certificate VERIFICATION page (`/certificate/[id]`).
 *
 * Distinct from the certificate DOCUMENT: this page explains whether the
 * certificate is currently valid and shows the authoritative score data +
 * issuance information, with CTAs to open the printable certificate document.
 * Rendered server-side from Firestore and revalidated against the
 * authoritative stored audit on every load — safe summary fields only, never
 * report contents, and an indistinguishable "not certified" state for
 * missing, private, expired, superseded, or score-mismatched records.
 */
export default async function CertificatePage({ params }: PageProps) {
  const { id } = await params;
  const normalizedId = normalizeAuditIdParam(id);
  const lookup = normalizedId === "demo" ? "" : (normalizedId ?? id);
  const certificate =
    lookup && lookup.length <= 253 ? await getVerifiedCertification(lookup).catch(() => null) : null;

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />
        <main className="mx-auto max-w-2xl px-6 py-16">
          {certificate ? (
            <>
              <section
                aria-label="Rankly certificate verification"
                className="border-2 border-[#121214] bg-white p-8 sm:p-10 text-center space-y-4"
              >
              <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#66666E]">
                Rankly Certificate Verification
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[0.15em]">
                CURRENTLY CERTIFIED
              </h1>
              <p className="text-sm text-[#66666E]">Certificate of Exceptional Web Visibility</p>
              <p className="font-mono text-xs text-[#8C8C94]">
                Certificate No. {certificate.certificateId}
              </p>
              <p className="font-mono text-5xl font-light tabular-nums">
                {certificate.overallScore}
                <span className="text-lg text-[#8C8C94]"> / 100</span>
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#66666E]">
                Rankly Score
              </p>
              <dl className="grid grid-cols-3 gap-4 border-y border-[#EFEFEA] py-4 font-mono text-sm">
                <div>
                  <dd className="text-xl tabular-nums">{certificate.seoScore}</dd>
                  <dt className="mt-0.5 text-[10px] uppercase tracking-wider text-[#8C8C94]">SEO</dt>
                </div>
                <div>
                  <dd className="text-xl tabular-nums">{certificate.aeoScore}</dd>
                  <dt className="mt-0.5 text-[10px] uppercase tracking-wider text-[#8C8C94]">AEO</dt>
                </div>
                <div>
                  <dd className="text-xl tabular-nums">{certificate.geoScore}</dd>
                  <dt className="mt-0.5 text-[10px] uppercase tracking-wider text-[#8C8C94]">GEO</dt>
                </div>
              </dl>
              <dl className="text-left font-mono text-xs space-y-2 text-[#66666E]">
                <div className="flex justify-between gap-4">
                  <dt>Website</dt>
                  <dd className="text-[#121214] font-medium break-all">{certificate.domain}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>Certificate No.</dt>
                  <dd className="text-[#121214] font-medium">{certificate.certificateId}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>Audit ID</dt>
                  <dd className="text-[#121214] font-medium">{certificate.auditId}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>Rankly Score</dt>
                  <dd className="text-[#121214] font-medium tabular-nums">
                    {certificate.overallScore}/100
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>Confidence</dt>
                  <dd className="text-[#121214] font-medium tabular-nums">
                    {certificate.confidencePercent ?? "—"}%
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>Issued on</dt>
                  <dd className="text-[#121214] font-medium">{certificate.certifiedAt.slice(0, 10)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>Rubric / Verification</dt>
                  <dd className="text-[#121214] font-medium">
                    v{certificate.scoreVersion} / v{certificate.verificationVersion}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>Status</dt>
                  <dd className="text-[#121214] font-medium uppercase">Valid · Current</dd>
                </div>
              </dl>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
                <Link
                  href={`/certificate/${encodeURIComponent(certificate.auditId)}/print`}
                  className="inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
                >
                  Download / Print Certificate
                </Link>
                <a
                  href="#badge"
                  className="inline-flex items-center justify-center min-h-[44px] border border-[#121214] bg-white text-[#121214] px-6 py-3 text-xs font-medium hover:bg-[#FBFBFA] transition-colors"
                >
                  Display on your website
                </a>
              </div>
              <p className="font-mono text-[10px] text-[#8C8C94]">
                The certificate is the official credential · the badge below is the website trust mark.
              </p>
              <p className="text-xs italic text-[#66666E]">
                “This website met every Rankly certification quality gate — overall ≥ 98, every pillar
                ≥ 97, complete evidence, no critical or high-severity findings, and no score ceiling —
                under Rankly&apos;s measured visibility rubric v{certificate.scoreVersion}.”
              </p>
              <p className="font-mono text-[10px] text-[#8C8C94]">
                Verified by Rankly · Rankly by Nyxen
              </p>
              <p className="text-[11px] text-[#8C8C94]">
                Certification reflects the measured Rankly evaluation only. It does not
                guarantee Google rankings, search rankings, AI citations, traffic, or
                outcomes on any external platform.
              </p>
            </section>
            <BadgeEmbedSection certificate={certificate} />
          </>
          ) : (
            <section aria-label="No certificate" className="text-center space-y-4 py-12">
              <h1 className="text-xl sm:text-2xl font-light tracking-tight">Not currently certified.</h1>
              <p className="text-sm text-[#66666E] leading-relaxed max-w-md mx-auto">
                Rankly has no current certification for this identifier. Certificates are
                issued only to public audits meeting every certification gate — overall ≥ 98,
                all pillars ≥ 97, and complete, clean evidence                 under rubric v3 — and lapse when the
                underlying audit expires, is removed, or no longer qualifies.
              </p>
              <Link
                href="/leaderboard"
                className="inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
              >
                View the leaderboard
              </Link>
            </section>
          )}
        </main>
      </div>
      <Footer />
    </div>
  );
}
