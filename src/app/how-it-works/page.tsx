import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import {
  FollowTheAuditPipeline,
  TrustSection,
  TransparencySection,
  ReuseDemoSection,
  NextStepsCTA,
} from "@/components/how-it-works/pipeline";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { ResponsiveLeaderboardPair } from "@/components/ads/banner-ad";
import Link from "next/link";
import { ArrowRight, ArrowDown } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "How Rankly Works — Follow the Audit from URL to Report",
  description:
    "Follow the real Rankly audit pipeline: URL validation, recent-report reuse, read-only public fetch, deterministic scoring, AI interpretation, verified persistence — and the report.",
  alternates: { canonical: "/how-it-works" },
};

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />

        {/* ─── HERO ─── */}
        <header className="border-b border-[#EFEFEA] py-14 sm:py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-6">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E] inline-flex items-center gap-2">
              <span className="spectral-dot" aria-hidden="true" />
              How Rankly works
            </span>
            <h1 className="mt-4 text-3xl sm:text-5xl lg:text-6xl font-light tracking-tight leading-[1.1] max-w-3xl text-balance">
              From one URL to a clearer picture of{" "}
              <SpectralEnding>website visibility.</SpectralEnding>
            </h1>
            <p className="mt-5 max-w-xl text-sm sm:text-base text-[#66666E] leading-relaxed">
              A transparent look at what Rankly checks, how scores are produced, and how your
              final report is created.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Link
                href="/"
                className="group inline-flex items-center justify-center gap-1.5 bg-[#121214] text-white px-6 py-3 min-h-[46px] w-full sm:w-auto text-xs font-medium hover:bg-black transition-colors"
              >
                <span>Analyze a website</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
              <Link
                href="#pipeline"
                className="inline-flex items-center justify-center gap-1.5 border border-[#D4D4D0] bg-white text-[#121214] px-6 py-3 min-h-[46px] w-full sm:w-auto text-xs font-medium hover:border-[#B9B9B4] transition-colors"
              >
                Explore the pipeline
                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </header>

        {/* ─── INTERACTIVE PIPELINE ─── */}
        <FollowTheAuditPipeline />

        {/* ─── SECURITY / TRUST ─── */}
        <TrustSection />

        {/* ─── TRANSPARENCY ─── */}
        <TransparencySection />

        {/* ─── EXISTING REPORT REUSE DEMO ─── */}
        <ReuseDemoSection />

        {/* Lower content leaderboard banner */}
        <div className="mx-auto max-w-6xl px-5 sm:px-6 my-10">
          <ResponsiveLeaderboardPair />
        </div>
      </div>

      {/* ─── FINAL CTA ─── */}
      <NextStepsCTA />

      <Footer />
    </div>
  );
}
