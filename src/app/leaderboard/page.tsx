import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { listLeaderboard } from "@/lib/certification/records";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Certified Leaderboard — Rankly",
  description:
    "Websites currently holding Rankly Certified status for exceptional measured visibility, ranked by deterministic score.",
};

/**
 * Public leaderboard (`/leaderboard`) — one canonical row per certified
 * domain, ranked overall DESC with deterministic tie-breaks (see
 * listLeaderboard). Safe summary fields only; rows are revalidated on
 * every load, so expired or disqualified entries never appear.
 */
export default async function LeaderboardPage() {
  const entries = await listLeaderboard(50).catch(() => null);

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />
        <main className="mx-auto max-w-4xl px-6 py-16 space-y-8">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              Rankly Certified Leaderboard
            </p>
            <h1 className="mt-3 text-2xl sm:text-4xl font-light tracking-tight">
              Exceptional measured visibility.
            </h1>
            <p className="mt-4 max-w-2xl text-sm text-[#66666E] leading-relaxed">
              One current entry per certified domain, ranked by deterministic Rankly
              score. Certification means the website achieved a Rankly score above 95
              under Rankly&apos;s measured visibility rubric — it guarantees no
              rankings, citations, traffic, or external-platform outcomes.
            </p>
          </div>

          {entries === null ? (
            <p className="text-sm text-[#66666E]">
              The leaderboard is temporarily unavailable. Please try again shortly.
            </p>
          ) : entries.length === 0 ? (
            <p className="text-sm text-[#66666E]">
              No certified websites yet. Run an audit to earn the first seal.
            </p>
          ) : (
            <ol className="divide-y divide-[#EFEFEA] border border-[#EFEFEA] bg-white">
              {entries.map((e, i) => (
                <li key={e.auditId} className="flex items-center gap-4 px-5 py-4">
                  <span className="font-mono text-xs text-[#8C8C94] w-8 shrink-0 tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.domain}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#8C8C94] tabular-nums">
                      SEO {e.seoScore} · AEO {e.aeoScore} · GEO {e.geoScore} · Confidence{" "}
                      {e.confidencePercent ?? "—"}%
                    </p>
                  </div>
                  <span className="font-mono text-xl tabular-nums shrink-0">{e.overallScore}</span>
                  <Link
                    href={`/certificate/${encodeURIComponent(e.auditId)}`}
                    className="shrink-0 font-mono text-[11px] uppercase tracking-wider border border-[#EFEFEA] px-2.5 py-1.5 text-[#66666E] hover:text-[#121214] hover:border-[#121214] transition-colors"
                  >
                    Verify
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </main>
      </div>
      <Footer />
    </div>
  );
}
