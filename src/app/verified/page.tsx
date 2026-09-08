import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { listVerifiedSites } from "@/lib/certification/records";
import type { PublicCertificateView } from "@/lib/certification/records";

export const dynamic = "force-dynamic";

const SITE_URL = "https://rankly.nyxen.in";

export const metadata: Metadata = {
  title: "Verified Sites — Rankly",
  description:
    "Websites currently holding an active Rankly certification for exceptional measured visibility.",
  alternates: { canonical: `${SITE_URL}/verified` },
  openGraph: {
    title: "Verified Sites — Rankly",
    description:
      "Websites currently holding an active Rankly certification for exceptional measured visibility.",
    url: `${SITE_URL}/verified`,
    type: "website",
  },
};

/**
 * Verified Sites (`/verified`) — a public DIRECTORY of websites holding a
 * currently-valid Rankly certification. This is NOT a ranking: entries carry
 * no rank numbers and are ordered newest-certification-first (domain
 * tie-break), so no entry is presented as "better" than another.
 *
 * Publicly reachable without authentication; safe summary fields only. Every
 * row is revalidated against its authoritative PUBLIC audit on every load —
 * expired, superseded, private, mismatched, or otherwise invalid entries
 * never appear.
 */
function VerifiedEntry({ entry }: { entry: PublicCertificateView }) {
  const certLookup = entry.certificateId || entry.auditId;
  return (
    <li className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 px-5 py-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium">{entry.domain}</p>
          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
            Certified
          </span>
        </div>
        <p className="mt-0.5 font-mono text-[11px] text-[#8C8C94] tabular-nums">
          Overall {entry.overallScore} · SEO {entry.seoScore} · AEO {entry.aeoScore} · GEO{" "}
          {entry.geoScore} · Confidence {entry.confidencePercent ?? "—"}%
        </p>
        <p className="mt-0.5 font-mono text-[10px] text-[#9E9EA4]">
          Certified {entry.certifiedAt.slice(0, 10)} · {entry.certificateId}
        </p>
      </div>
      <div className="shrink-0 flex items-center gap-2">
        <Link
          href={`/certificate/${encodeURIComponent(certLookup)}`}
          className="font-mono text-[11px] uppercase tracking-wider border border-[#EFEFEA] px-2.5 py-1.5 text-[#66666E] hover:text-[#121214] hover:border-[#121214] transition-colors"
        >
          View Certificate
        </Link>
        <Link
          href={`/certificate/${encodeURIComponent(entry.auditId)}/print`}
          className="font-mono text-[11px] uppercase tracking-wider bg-[#121214] text-white px-2.5 py-1.5 hover:bg-black transition-colors"
        >
          Download
        </Link>
      </div>
    </li>
  );
}

export default async function VerifiedPage() {
  const entries = await listVerifiedSites(50).catch(() => null);

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />
        <main className="mx-auto max-w-4xl px-6 py-16 space-y-8">
          <div>
            <h1 className="font-mono text-xs uppercase tracking-[0.25em] text-[#66666E]">
              Verified Sites
            </h1>
            <p className="mt-3 text-2xl sm:text-4xl font-light tracking-tight">
              Websites currently holding Rankly Certified status.
            </p>
            <p className="mt-4 max-w-2xl text-sm text-[#66666E] leading-relaxed">
              A public directory of websites with an active Rankly certification for
              exceptional measured visibility — overall score of at least 97, every
              pillar (SEO, AEO, GEO) at 97 or above, complete audit evidence, and
              zero critical or high-severity findings under rubric v3. Certification
              guarantees no rankings, citations, traffic, or external-platform outcomes.
            </p>
          </div>

          {entries === null ? (
            <div
              role="alert"
              className="border border-[#EFEFEA] bg-white px-5 py-6 text-sm text-[#66666E]"
            >
              Verified Sites is temporarily unavailable. Please try again shortly.
            </div>
          ) : entries.length === 0 ? (
            <div className="border border-dashed border-[#D4D4D0] bg-white px-5 py-10 text-center space-y-3">
              <p className="text-sm font-medium text-[#121214]">No verified websites yet.</p>
              <p className="text-sm text-[#66666E] max-w-md mx-auto">
                Certification is deliberately difficult: overall ≥ 97 with every pillar ≥ 97
                under rubric v3. Run an audit to see how close your website gets.
              </p>
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
              >
                Run a free audit
              </Link>
            </div>
          ) : (
            <section aria-label="Verified websites">
              <ol className="divide-y divide-[#EFEFEA] border border-[#EFEFEA] bg-white">
                {entries.map((e) => (
                  <VerifiedEntry key={e.auditId} entry={e} />
                ))}
              </ol>
            </section>
          )}

          <section
            aria-label="About this directory"
            className="border border-[#EFEFEA] bg-white px-5 py-5 text-sm text-[#66666E] leading-relaxed space-y-2"
          >
            <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#121214]">
              About this directory
            </h2>
            <p>
              Entries reflect current verified certification only, newest first — this
              is a directory, not a ranking, and position implies nothing about quality.
            </p>
            <p>
              Entries disappear automatically when certification stops verifying — expiry,
              a superseding audit, privatization, or a score that no longer meets every gate.
            </p>
          </section>
        </main>
      </div>
      <Footer />
    </div>
  );
}
