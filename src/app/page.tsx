import { Navbar } from "@/components/navbar/navbar";
import { HeroSection } from "@/components/hero/hero-section";
import { JsonLd } from "@/components/seo/json-ld";
import type { Metadata } from "next";
import {
  DiscoveryChanged,
  ReportExplorer,
  OutcomesSection,
  TrustSection,
  MeetRankly,
  VerificationScopeSection,
} from "@/components/landing/story-sections";
import { PillarsSection } from "@/components/landing/pillar-triptych";
import { ScoreExample } from "@/components/ui/score-example";
import { HowItWorksSection } from "@/components/how-it-works/how-it-works-section";
import { SampleReportPreview } from "@/components/report-preview/sample-report-preview";
import { FaqAccordion } from "@/components/faq/faq-accordion";
import { HOMEPAGE_FAQS } from "@/content/homepage-faqs";
import { FinalCta } from "@/components/cta/final-cta";
import { Footer } from "@/components/footer/footer";
import { Reveal } from "@/components/ui/reveal";
import { ResponsiveLeaderboardPair, ResponsiveCompactPair } from "@/components/ads/banner-ad";
import { NativeAd } from "@/components/ads/native-ad";

export const metadata: Metadata = {
  title: "Rankly — Website Audit for SEO, AEO & GEO Visibility",
  description:
    "Rankly audits website visibility across traditional search engines (SEO), answer engines (AEO), and generative AI models (GEO) with actionable fixes.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Rankly — Website Audit for SEO, AEO & GEO Visibility",
    description:
      "Rankly audits website visibility across traditional search engines (SEO), answer engines (AEO), and generative AI models (GEO) with actionable fixes.",
    url: "https://rankly.nyxen.in",
    siteName: "Rankly",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "https://rankly.nyxen.in/branding/og-image.png",
        width: 1200,
        height: 630,
        alt: "Rankly — Website Visibility Intelligence for SEO, AEO & GEO",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Rankly — Website Audit for SEO, AEO & GEO Visibility",
    description:
      "Rankly audits website visibility across traditional search engines (SEO), answer engines (AEO), and generative AI models (GEO) with actionable fixes.",
    images: ["https://rankly.nyxen.in/branding/og-image.png"],
  },
};

// Mirrors the visible FAQ accordion content exactly for search & answer engines.
const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: HOMEPAGE_FAQS.map((faq) => ({
    "@type": "Question",
    name: faq.q,
    acceptedAnswer: {
      "@type": "Answer",
      text: faq.a,
    },
  })),
};

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#FBFBFA] text-[#121214]">
      <JsonLd data={faqJsonLd} />
      <Navbar />
      <HeroSection />

      {/* 4. The three discovery systems — clear visual relationships */}
      <Reveal>
        <PillarsSection />
      </Reveal>

      {/* Primary responsive ad placement after product pillar introduction */}
      <ResponsiveLeaderboardPair className="py-4" />

      {/* 5. How Rankly thinks about visibility — discovery progression */}
      <Reveal>
        <DiscoveryChanged />
      </Reveal>

      {/* 2. Responsive compact banner between feature sections */}
      <ResponsiveCompactPair className="py-2" />

      {/* 7. What Rankly checks — the analysis pipeline */}
      <Reveal>
        <HowItWorksSection />
      </Reveal>

      {/* 6. Visual report preview — interactive pillar explorer */}
      <Reveal>
        <ReportExplorer />
      </Reveal>

      {/* 3. 300x250 rectangle after the main product feature showcase */}
      <NativeAd slotType="rectangle" className="py-2" />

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

      {/* 4. 728x90 leaderboard after the educational/product explanation section */}
      <ResponsiveLeaderboardPair className="py-4" />

      {/* Transparency */}
      <Reveal>
        <TrustSection />
      </Reveal>

      {/* Diagnostic Scope & Boundaries (What Rankly checks & cannot check) */}
      <Reveal>
        <VerificationScopeSection />
      </Reveal>

      {/* 5. Responsive compact banner before final CTA */}
      <ResponsiveCompactPair className="py-2" />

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
