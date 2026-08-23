import { Navbar } from "@/components/navbar/navbar";
import { HeroSection } from "@/components/hero/hero-section";
import type { Metadata } from "next";
import { DiscoveryChanged, ReportExplorer, OutcomesSection, TrustSection, MeetRankly } from "@/components/landing/story-sections";
import { PillarsSection } from "@/components/landing/pillar-triptych";
import { ScoreExample } from "@/components/ui/score-example";
import { HowItWorksSection } from "@/components/how-it-works/how-it-works-section";
import { SampleReportPreview } from "@/components/report-preview/sample-report-preview";
import { FaqAccordion } from "@/components/faq/faq-accordion";
import { FinalCta } from "@/components/cta/final-cta";
import { Footer } from "@/components/footer/footer";
import { Reveal } from "@/components/ui/reveal";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    title: "Rankly — Website Audit for SEO, AEO & GEO Visibility",
    description:
      "Run a free website audit covering search engine signals, answer engine readiness, and generative AI visibility.",
  },
};

// Mirrors the visible FAQ accordion content exactly.
const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is Rankly?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Rankly is a website intelligence platform. It analyzes publicly accessible signals from any website and produces a structured report on how clearly that site performs across three discovery systems: traditional search, answer engines, and generative AI.",
      },
    },
    {
      "@type": "Question",
      name: "What is SEO, AEO, and GEO?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "SEO is search engine optimization — how discoverable your website is in traditional search results. AEO is answer engine optimization — how easily systems can extract clear, direct answers from your content. GEO is generative engine optimization — how well AI systems can understand your entities, context, and trustworthiness. Rankly scores all three.",
      },
    },
    {
      "@type": "Question",
      name: "How does Rankly calculate a score?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Scores come from deterministic checks against publicly available signals: HTTPS, response timing, canonical tags, robots.txt, sitemaps, metadata, heading structure, schema markup, and more. Every point deduction traces to a specific finding you can inspect. An AI layer explains and prioritizes verified findings — it never invents scores.",
      },
    },
    {
      "@type": "Question",
      name: "Do I need an account?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No. Your first analysis is free without signing up — just enter a URL. Creating a free account unlocks continued analyses, keeps your full audit history in My Reports, and lets you manage your saved reports.",
      },
    },
    {
      "@type": "Question",
      name: "How often can a website be analyzed?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Each domain can receive one new public audit every 7 days. This cooldown keeps the analysis fair and prevents abuse. Re-requesting within the window returns the existing report instantly.",
      },
    },
    {
      "@type": "Question",
      name: "Does Rankly store my reports?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Every report has a shareable link. Guest reports are treated as expired after 7 days; authenticated accounts keep their full audit history in My Reports according to the current retention policy.",
      },
    },
    {
      "@type": "Question",
      name: "How does Rankly analyze a website?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Rankly performs read-only fetches of publicly available resources — the page HTML, robots.txt, sitemap.xml, and related public files — then runs deterministic checks against explicit rules. Nothing is injected into your site, no credentials are requested, and your end users are never tracked.",
      },
    },
  ],
};

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#FBFBFA] text-[#121214]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <Navbar />
      <HeroSection />

      {/* 4. The three discovery systems — clear visual relationships */}
      <Reveal>
        <PillarsSection />
      </Reveal>

      {/* 5. How Rankly thinks about visibility — discovery progression */}
      <Reveal>
        <DiscoveryChanged />
      </Reveal>

      {/* 7. What Rankly checks — the analysis pipeline */}
      <Reveal>
        <HowItWorksSection />
      </Reveal>

      {/* 6. Visual report preview — interactive pillar explorer */}
      <Reveal>
        <ReportExplorer />
      </Reveal>

      {/* Meet Rankly — interactive workflow (sample insight/actions) */}
      <Reveal>
        <MeetRankly />
      </Reveal>

      {/* Sample report proof */}
      <Reveal>
        <SampleReportPreview />
      </Reveal>

      {/* 8. Why Rankly — outcome-first value framing */}
      <Reveal>
        <OutcomesSection />
      </Reveal>

      {/* 9. Score philosophy — interactive differentiator */}
      <section className="border-b border-[#EFEFEA]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-4 sm:pt-8 pb-16 sm:pb-24">
          <div className="max-w-2xl mb-10 sm:mb-12">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              Score philosophy
            </span>
            <h2 className="mt-3 text-2xl sm:text-4xl font-light tracking-tight leading-tight">
              A score should be earned.
            </h2>
            <p className="mt-4 text-sm text-[#66666E] leading-relaxed">
              Rankly avoids automatically giving every website a high score. Toggle the
              signals to feel how findings shape a result.
            </p>
          </div>
          <div className="min-w-0">
            <ScoreExample />
          </div>
        </div>
      </section>

      {/* Transparency */}
      <Reveal>
        <TrustSection />
      </Reveal>

      <Reveal>
        <FaqAccordion />
      </Reveal>

      <Reveal>
        <FinalCta />
      </Reveal>

      <Footer />
    </main>
  );
}
