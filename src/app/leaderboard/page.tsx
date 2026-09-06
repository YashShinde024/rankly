import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { listLeaderboard } from "@/lib/certification/records";
import type { PublicCertificateView } from "@/lib/certification/records";

export const dynamic = "force-dynamic";

const SITE_URL = "https://rankly.nyxen.in";

export const metadata: Metadata = {
  title: "Certified Leaderboard — Rankly",
  description:
    "Websites currently holding Rankly Certified status for exceptional measured visibility, ranked by deterministic score.",
  alternates: { canonical: `${SITE_URL}/leaderboard` },
  openGraph: {
    title: "Certified Leaderboard — Rankly",
    description:
      "Websites currently holding Rankly Certified status for exceptional measured visibility, ranked by deterministic score.",
    url: `${SITE_URL}/leaderboard`,
    type: "website",
  },
};

/**
 * Public leaderboard (`/leaderboard`) — one canonical row per certified
 * domain, ranked overall DESC with deterministic tie-breaks (see
 * listLeaderboard). Publicly reachable without authentication; safe summary
 * fields only; rows are revalidated on every load, so expired or
 * disqualified entries never appear.
 */

const PODIUM_STYLES = [
  { ring: "ring-[#F59E0B]/40", chip: "bg-[#FEF3C7] text-[#92400E]", label: "#1" },
  { ring: "ring-[#9CA3AF]/40", chip: "bg-[#F3F4F6] text-[#374151]", label: "#2" },
  { ring: "ring-[#F97316]/40", chip: "bg-[#FFEDD5] text-[#9A3412]", label: "#3" },
] as const;

function PodiumCard({ entry, rank }: { entry: PublicCertificateView; rank: 0 | 1 | 2 }) {
  const style = PODIUM_STYLES[rank];
  const first = rank === 0;
  return (
    <div
      className={`border border-[#EFEFEA] bg-white px-5 py-6 text-center ring-1 ${style.ring} ${
        first ? "sm:-mt-4 sm:pb-8" : ""
      }`}
    >
      <span
        className={`inline-flex h-8 w-8 items-center justify-center rounded-full font-mono text-sm font-bold ${style.chip}`}
        aria-label={`Rank ${rank + 1}`}
      >
        {rank + 1}
      </span>
      <p className="mt-3 truncate text-base font-medium">{entry.domain}</p>
      <p className="mt-1 font-mono text-3xl tabular-nums">{entry.overallScore}</p>
      <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[#8C8C94]">
        Rankly Score / 100
      </p>
      <p className="mt-2 font-mono text-[11px] text-[#8C8C94] tabular-nums">
        SEO {entry.seoScore} · AEO {entry.aeoScore} · GEO {entry.geoScore}
      </p>
      <div className="mt-4 flex items-center justify-center gap-2">
        <Link
          href={`/certificate/${encodeURIComponent(entry.auditId)}`}
          className="font-mono text-[11px] uppercase tracking-wider border border-[#EFEFEA] px-2.5 py-1.5 text-[#66666E] hover:text-[#121214] hover:border-[#121214] transition-colors"
        >
          Verify
        </Link>
        <Link
          href={`/certificate/${encodeURIComponent(entry.auditId)}#badge`}
          className="font-mono text-[11px] uppercase tracking-wider bg-[#121214] text-white px-2.5 py-1.5 hover:bg-black transition-colors"
        >
          Get Badge
        </Link>
      </div>
    </div>
  );
}

function RankRow({ entry, rank }: { entry: PublicCertificateView; rank: number }) {
  return (
    <li className="flex items-center gap-4 px-5 py-4">
      <div className="w-8 shrink-0 flex items-center justify-center">
        {rank <= 3 ? (
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs font-bold ring-1 ${PODIUM_STYLES[rank - 1].chip} ${PODIUM_STYLES[rank - 1].ring}`}
            title={`Rank ${rank}`}
          >
            {rank}
          </span>
        ) : (
          <span className="font-mono text-xs text-[#8C8C94] tabular-nums">
            {String(rank).padStart(2, "0")}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium">{entry.domain}</p>
          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
            Certified
          </span>
        </div>
        <p className="mt-0.5 font-mono text-[11px] text-[#8C8C94] tabular-nums">
          SEO {entry.seoScore} · AEO {entry.aeoScore} · GEO {entry.geoScore} · Confidence{" "}
          {entry.confidencePercent ?? "—"}%
        </p>
        <p className="mt-0.5 font-mono text-[10px] text-[#9E9EA4]">
          Certified {entry.certifiedAt.slice(0, 10)} · {entry.certificateId}
        </p>
      </div>
      <span className="font-mono text-xl tabular-nums shrink-0">{entry.overallScore}</span>
      <div className="flex items-center gap-2 shrink-0">
        <Link
          href={`/certificate/${encodeURIComponent(entry.auditId)}`}
          className="font-mono text-[11px] uppercase tracking-wider border border-[#EFEFEA] px-2.5 py-1.5 text-[#66666E] hover:text-[#121214] hover:border-[#121214] transition-colors"
        >
          Verify
        </Link>
        <Link
          href={`/certificate/${encodeURIComponent(entry.auditId)}#badge`}
          className="hidden sm:inline-flex font-mono text-[11px] uppercase tracking-wider bg-[#121214] text-white px-2.5 py-1.5 hover:bg-black transition-colors"
        >
          Get Badge
        </Link>
      </div>
    </li>
  );
}

export default async function LeaderboardPage() {
  const entries = await listLeaderboard(50).catch(() => null);
  const top3 = entries?.slice(0, 3) ?? [];

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />
        <main className="mx-auto max-w-4xl px-6 py-16 space-y-8">
          <div>
            <h1 className="font-mono text-xs uppercase tracking-[0.25em] text-[#66666E]">
              Rankly Certified Leaderboard
            </h1>
            <p className="mt-3 text-2xl sm:text-4xl font-light tracking-tight">
              Websites currently holding Rankly Certified status.
            </p>
            <p className="mt-4 max-w-2xl text-sm text-[#66666E] leading-relaxed">
              One current entry per certified domain, ranked by deterministic Rankly
              score. Certification requires every quality gate to pass — an overall
              score of at least 98, every pillar (SEO, AEO, GEO) at 97 or above, complete
              audit evidence, zero active score ceilings, and zero critical or high-severity findings
              under Rankly&apos;s measured visibility rubric v3. It guarantees no rankings,
              citations, traffic, or external-platform outcomes.
            </p>
          </div>

          {entries === null ? (
            <div
              role="alert"
              className="border border-[#EFEFEA] bg-white px-5 py-6 text-sm text-[#66666E]"
            >
              The leaderboard is temporarily unavailable. Please try again shortly.
            </div>
          ) : entries.length === 0 ? (
            <div className="border border-dashed border-[#D4D4D0] bg-white px-5 py-10 text-center space-y-3">
              <p className="text-sm font-medium text-[#121214]">No certified websites yet.</p>
              <p className="text-sm text-[#66666E] max-w-md mx-auto">
                Certification is deliberately difficult: overall ≥ 98 with every pillar ≥ 97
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
            <>
              {top3.length === 3 && (
                <section aria-label="Top 3 certified websites">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:items-start">
                    <PodiumCard entry={top3[1]} rank={1} />
                    <PodiumCard entry={top3[0]} rank={0} />
                    <PodiumCard entry={top3[2]} rank={2} />
                  </div>
                </section>
              )}
              <section aria-label="All certified websites">
                <ol className="divide-y divide-[#EFEFEA] border border-[#EFEFEA] bg-white">
                  {entries.map((e, i) => (
                    <RankRow key={e.auditId} entry={e} rank={i + 1} />
                  ))}
                </ol>
              </section>
            </>
          )}

          <section
            aria-label="Ranking methodology"
            className="border border-[#EFEFEA] bg-white px-5 py-5 text-sm text-[#66666E] leading-relaxed space-y-2"
          >
            <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#121214]">
              How ranking works
            </h2>
            <p>
              Ranking reflects current verified certification only: overall score first,
              then SEO, AEO, GEO, earliest certification, and domain — fully deterministic,
              so identical scores always order identically.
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
