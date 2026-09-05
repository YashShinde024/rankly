import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { listLeaderboard } from "@/lib/certification/records";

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
              score. Certification requires every quality gate to pass — an overall
              score of at least 98, every pillar (SEO, AEO, GEO) at 97 or above, complete
              audit evidence, and zero critical or high-severity findings under Rankly&apos;s
              measured visibility rubric v2. It guarantees no rankings, citations,
              traffic, or external-platform outcomes.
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
                under rubric v2. Run an audit to see how close your website gets.
              </p>
              <Link
                href="/"
                className="inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
              >
                Run a free audit
              </Link>
            </div>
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
                    <p className="mt-0.5 font-mono text-[10px] text-[#9E9EA4]">
                      Certified {e.certifiedAt.slice(0, 10)} · {e.certificateId}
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
