import { Navbar } from "@/components/navbar/navbar";
import { HeroSection } from "@/components/hero/hero-section";
import type { Metadata } from "next";
import { ProblemSection, ModelSection, OutcomesSection, TrustSection } from "@/components/landing/story-sections";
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
      name: "What is SEO, AEO, and GEO?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "SEO is search engine optimization — how discoverable your website is in traditional search results. AEO is answer engine optimization — how easily systems can extract clear, direct answers from your content. GEO is generative engine optimization — how well AI systems can understand your entities, context, and trustworthiness. Rankly scores all three.",
      },
    },
    {
      "@type": "Question",
      name: "How does Rankly calculate its score?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Scores come from deterministic checks against publicly available signals: HTTPS, response timing, canonical tags, robots.txt, sitemaps, metadata, heading structure, schema markup, and more. Every point deduction traces to a specific finding you can inspect. An AI layer explains and prioritizes verified findings — it never invents scores.",
      },
    },
    {
      "@type": "Question",
      name: "Does Rankly store my website data?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Rankly stores the generated report (scores, findings, metadata) — never your raw HTML or credentials. Reports are retained for up to 30 days; guest reports expire after 7 days.",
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
      name: "Can I save reports?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Every report has a shareable link. Guests get one free report kept for 7 days; creating a free account keeps your full audit history in My Reports indefinitely.",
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

      {/* The problem — discovery is no longer search-only */}
      <Reveal>
        <ProblemSection />
      </Reveal>

      {/* Signature: three layers of visibility */}
      <Reveal>
        <ModelSection />
      </Reveal>

      {/* How the analysis works + product preview */}
      <Reveal>
        <HowItWorksSection />
      </Reveal>

      {/* Outcome-first value framing */}
      <Reveal>
        <OutcomesSection />
      </Reveal>

      {/* Sample report proof */}
      <Reveal>
        <SampleReportPreview />
      </Reveal>

      {/* Strict scoring as differentiator */}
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
