import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { AnalysisPipeline, NextStepsCTA } from "@/components/how-it-works/pipeline";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "How Rankly Works — SEO, AEO & GEO Analysis Pipeline",
  description:
    "A step-by-step look at what happens between submitting a website and receiving your Rankly report — deterministic checks first, AI interpretation second.",
  alternates: { canonical: "/how-it-works" },
};

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />

        {/* ─── HERO ─── */}
        <header className="border-b border-[#EFEFEA] py-14 sm:py-24">
          <div className="mx-auto max-w-6xl px-6">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              How it works
            </span>
            <h1 className="mt-4 text-4xl sm:text-6xl font-light tracking-tight leading-[1.08] max-w-3xl text-balance">
              See how Rankly turns a website into{" "}
              <SpectralEnding>understanding.</SpectralEnding>
            </h1>
            <p className="mt-6 max-w-2xl text-sm sm:text-base text-[#66666E] leading-relaxed">
              A step-by-step look at what happens between submitting a website and
              receiving your report.
            </p>
            <Link
              href="#pipeline"
              className="group mt-8 inline-flex items-center gap-1.5 border border-[#D4D4D0] bg-white px-5 py-2.5 min-h-[44px] text-xs font-medium text-[#121214] hover:border-[#B9B9B4] transition-colors"
            >
              <span>Walk through the pipeline</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>
        </header>

        {/* ─── INTERACTIVE PIPELINE ─── */}
        <div id="pipeline" className="border-b border-[#EFEFEA] scroll-mt-14">
          <AnalysisPipeline />
        </div>
      </div>

      {/* ─── CLOSING ─── */}
      <NextStepsCTA />

      <Footer />
    </div>
  );
}
