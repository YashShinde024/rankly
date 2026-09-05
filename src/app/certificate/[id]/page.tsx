import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { getVerifiedCertification } from "@/lib/certification/records";
import { normalizeAuditIdParam } from "@/lib/api/validate";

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
 * Public certificate verification page (`/certificate/[id]`).
 *
 * Accepts an audit ID (RKL-…) or a bare domain. Rendered server-side from
 * Firestore and revalidated against the authoritative stored audit on every
 * load — it shows safe summary fields only, never report contents, and an
 * indistinguishable "not certified" state for missing, private, expired,
 * superseded, or score-mismatched records.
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
            <section
              aria-label="Rankly certificate"
              className="border-2 border-[#121214] bg-white p-8 sm:p-10 text-center space-y-4"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#66666E]">
                Rankly Website Intelligence Report
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[0.15em]">
                RANKLY CERTIFIED
              </h1>
              <p className="text-sm text-[#66666E]">Certified for Exceptional Web Visibility</p>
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
                  <dt>Certified on</dt>
                  <dd className="text-[#121214] font-medium">{certificate.certifiedAt.slice(0, 10)}</dd>
                </div>
              </dl>
              <p className="text-xs italic text-[#66666E]">
                “This website achieved a Rankly score above 95 under Rankly&apos;s measured
                visibility rubric.”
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
          ) : (
            <section aria-label="No certificate" className="text-center space-y-4 py-12">
              <h1 className="text-xl sm:text-2xl font-light tracking-tight">Not currently certified.</h1>
              <p className="text-sm text-[#66666E] leading-relaxed max-w-md mx-auto">
                Rankly has no current certification for this identifier. Certificates are
                issued only to public audits scoring above 95, and lapse when the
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
