import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { resolveVerifiedCertificate } from "@/lib/certification/resolver";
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
import { RanklyLogo } from "@/components/ui/rankly-logo";
import { renderOfficialCertificationSeal } from "@/lib/branding/assets";
import { CheckCircle2, ShieldCheck, ExternalLink, Printer, Download } from "lucide-react";

export default async function CertificatePage({ params }: PageProps) {
  const { id } = await params;
  // Single canonical pipeline shared with /api/badge/[id]: certificate ID,
  // audit ID, or domain all resolve through resolveVerifiedCertificate.
  let resolved: Awaited<ReturnType<typeof resolveVerifiedCertificate>> | null = null;
  try {
    resolved = await resolveVerifiedCertificate(id);
  } catch {
    resolved = null;
  }
  const certificate = resolved?.status === "valid" ? resolved.view : null;
  const errorStatus = resolved && resolved.status !== "valid" ? resolved.httpStatus : null;
  if (!certificate) {
    console.info(
      `[certificate:diagnostic] code=${resolved?.status === "invalid" ? resolved.diagnostic : "SERVICE_UNAVAILABLE"} id=${id.slice(0, 64)}`
    );
  }
  const lifecycleLabel = errorStatus === 410
    ? "CERTIFICATION EXPIRED"
    : errorStatus === 409
      ? "CERTIFICATION SUPERSEDED"
      : errorStatus === 503 || resolved === null
        ? "VERIFICATION TEMPORARILY UNAVAILABLE"
        : "CERTIFICATE NOT FOUND";

  const sealSvg = certificate
    ? renderOfficialCertificationSeal(96, certificate.overallScore)
    : "";

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />
        <main className="mx-auto max-w-3xl px-6 py-12 sm:py-16">
          {certificate ? (
            <>
              {/* Official Credential Verification Card */}
              <section
                aria-label="Rankly certificate verification"
                className="border-2 border-[#121214] bg-white p-6 sm:p-10 text-left space-y-6 shadow-xs relative overflow-hidden"
              >
                {/* Header Lockup: Single Rankly Logo + Rankly by Nyxen + CURRENTLY CERTIFIED */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EFEFEA] pb-6">
                  <div className="flex items-center gap-3">
                    <RanklyLogo height={24} />
                    <span className="text-[#D4D4D0]">|</span>
                    <span className="font-mono text-xs text-[#8C8C94] uppercase tracking-wider">
                      Rankly by Nyxen
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-xs font-semibold px-3 py-1 self-start sm:self-auto">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>CURRENTLY CERTIFIED</span>
                  </div>
                </div>

                {/* Hero Domain & Seal Row */}
                <div className="flex flex-col-reverse md:flex-row md:items-center justify-between gap-6 pt-2">
                  <div className="space-y-2 flex-1">
                    <p className="font-mono text-xs uppercase tracking-widest text-[#8C8C94]">
                      Issued to website
                    </p>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#121214] break-all">
                      {certificate.domain}
                    </h1>
                    <p className="text-xs text-[#66666E]">
                      Rankly Certificate of Exceptional Web Visibility · Certificate No.{" "}
                      <span className="font-mono font-semibold text-[#121214]">
                        {certificate.certificateId}
                      </span>
                    </p>
                  </div>

                  <div
                    className="shrink-0 flex items-center justify-center"
                    dangerouslySetInnerHTML={{ __html: sealSvg }}
                    aria-hidden="true"
                  />
                </div>

                {/* Score & Pillar Dashboard */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-5 bg-[#FBFBFA] border border-[#EFEFEA]">
                  <div className="sm:border-r border-[#EFEFEA] sm:pr-4">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] block">
                      Rankly Score
                    </span>
                    <div className="font-mono text-4xl font-light text-[#121214] mt-1 tabular-nums">
                      {certificate.overallScore}
                      <span className="text-xs text-[#8C8C94]">/100</span>
                    </div>
                    <span className="font-mono text-[10px] text-emerald-700 font-medium">
                      &#x2713; Pass (≥ 97)
                    </span>
                  </div>

                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] block">
                      SEO Pillar
                    </span>
                    <div className="font-mono text-2xl font-light text-[#121214] mt-1 tabular-nums">
                      {certificate.seoScore}
                    </div>
                    <span className="font-mono text-[10px] text-emerald-700 font-medium">
                      &#x2713; Pass (≥ 97)
                    </span>
                  </div>

                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] block">
                      AEO Pillar
                    </span>
                    <div className="font-mono text-2xl font-light text-[#121214] mt-1 tabular-nums">
                      {certificate.aeoScore}
                    </div>
                    <span className="font-mono text-[10px] text-emerald-700 font-medium">
                      &#x2713; Pass (≥ 97)
                    </span>
                  </div>

                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] block">
                      GEO Pillar
                    </span>
                    <div className="font-mono text-2xl font-light text-[#121214] mt-1 tabular-nums">
                      {certificate.geoScore}
                    </div>
                    <span className="font-mono text-[10px] text-emerald-700 font-medium">
                      &#x2713; Pass (≥ 97)
                    </span>
                  </div>
                </div>

                {/* Audit & Issuance Metadata */}
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 font-mono text-xs border-y border-[#EFEFEA] py-4 text-[#66666E]">
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#8C8C94]">Domain</dt>
                    <dd className="text-[#121214] font-medium break-all">{certificate.domain}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#8C8C94]">Certificate No.</dt>
                    <dd className="text-[#121214] font-medium">{certificate.certificateId}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#8C8C94]">Audit ID</dt>
                    <dd className="text-[#121214] font-medium">{certificate.auditId}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#8C8C94]">Evidence Confidence</dt>
                    <dd className="text-[#121214] font-medium tabular-nums">
                      {certificate.confidencePercent ?? "—"}% (≥ 95%)
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#8C8C94]">Certified Date</dt>
                    <dd className="text-[#121214] font-medium">{certificate.certifiedAt.slice(0, 10)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#8C8C94]">Rubric / Verification</dt>
                    <dd className="text-[#121214] font-medium">
                      v{certificate.scoreVersion} / v{certificate.verificationVersion}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#8C8C94]">Verification State</dt>
                    <dd className="text-emerald-700 font-medium uppercase">Active · Live Verified</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#8C8C94]">Issuer</dt>
                    <dd className="text-[#121214] font-medium text-right">
                      Rankly by Nyxen
                      <span className="block text-[#8C8C94] font-normal text-[11px] mt-0.5">Yash Shinde · Founder, Nyxen</span>
                    </dd>
                  </div>
                </dl>

                {/* Primary Action Buttons */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                  <Link
                    href={`/certificate/${encodeURIComponent(certificate.auditId)}/print`}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download Certificate</span>
                  </Link>
                  <Link
                    href={`/certificate/${encodeURIComponent(certificate.auditId)}/print`}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] border border-[#121214] bg-white text-[#121214] px-6 py-3 text-xs font-medium hover:bg-[#FBFBFA] transition-colors"
                  >
                    <Printer className="h-4 w-4" />
                    <span>Print Certificate</span>
                  </Link>
                  <a
                    href="#badge"
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] border border-[#EFEFEA] bg-white text-[#66666E] hover:text-[#121214] hover:border-[#121214] px-6 py-3 text-xs font-medium transition-colors"
                  >
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    <span>Get Website Badge</span>
                  </a>
                  <Link
                    href={`/audit/${encodeURIComponent(certificate.auditId)}`}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] text-[#66666E] hover:text-[#121214] px-4 py-3 text-xs font-medium transition-colors"
                  >
                    <span>Open Public Audit</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="border-t border-[#EFEFEA] pt-4 text-[11px] text-[#8C8C94] space-y-1">
                  <p>
                    This official credential verifies that the domain met every Rankly certification
                    gate under rubric v{certificate.scoreVersion}. Authoritative records are checked
                    live upon every request.
                  </p>
                  <p>
                    Rankly certification reflects measured website intelligence standards only and
                    does not guarantee search rankings, traffic, or outcomes on external platforms.
                  </p>
                </div>
              </section>

              <BadgeEmbedSection certificate={certificate} />
            </>
          ) : (
            <section aria-label="No certificate" className="text-center space-y-4 py-12">
              <h1 className="text-xl sm:text-2xl font-light tracking-tight">{lifecycleLabel}</h1>
              <p className="text-sm text-[#66666E] leading-relaxed max-w-md mx-auto">
                Rankly has no current certification for this identifier. Certificates are
                issued only to public audits meeting every certification gate — overall ≥ 97,
                all pillars ≥ 97, and complete, clean evidence under rubric v3 — and lapse when the
                underlying audit expires, is removed, or no longer qualifies.
              </p>
              <Link
                href="/verified"
                className="inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
              >
                View verified sites
              </Link>
            </section>
          )}
        </main>
      </div>
      <Footer />
    </div>
  );
}
