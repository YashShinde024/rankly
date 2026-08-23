import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { ResourceIndex } from "@/components/resources/resource-index";

const SITE_URL = "https://rankly.nyxen.in";

export const metadata: Metadata = {
  title: "Free SEO, AEO & GEO Resources | Rankly",
  description:
    "A curated collection of free guides, checklists, official documentation and tools for improving how websites are discovered, understood, answered, and represented across Search, Answers, and generative AI.",
  alternates: { canonical: "/resources" },
  openGraph: {
    title: "Free SEO, AEO & GEO Resources | Rankly",
    description:
      "Curated official documentation, free tools, checklists and guides for Search, Answers, and generative discovery.",
    url: `${SITE_URL}/resources`,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Free SEO, AEO & GEO Resources | Rankly",
    description:
      "Curated official documentation, free tools, checklists and guides for Search, Answers, and generative discovery.",
  },
};

/** Curated starting points — genuinely foundational entries, no popularity claims. */
const START_HERE = [
  {
    n: "01",
    label: "Technical foundations",
    title: "Learn web development",
    source: "web.dev",
    href: "https://web.dev/learn",
  },
  {
    n: "02",
    label: "Search visibility",
    title: "SEO Starter Guide",
    source: "Google Search Central",
    href: "https://developers.google.com/search/docs/fundamentals/seo-starter-guide",
  },
  {
    n: "03",
    label: "Structured information",
    title: "Schema.org",
    source: "Schema.org",
    href: "https://schema.org/",
  },
  {
    n: "04",
    label: "AI / generative discoverability",
    title: "AI features and your website",
    source: "Google Search Central",
    href: "https://developers.google.com/search/docs/appearance/ai-features",
  },
] as const;

export default function ResourcesPage() {
  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Rankly Resources",
    description:
      "A curated collection of free resources for improving how websites are discovered, understood, answered, and represented across Search, Answers, and generative systems.",
    url: `${SITE_URL}/resources`,
  };

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <Navbar />
      <main>
        {/* Hero — editorial, distinct from landing */}
        <header className="border-b border-[#EFEFEA]">
          <div className="mx-auto max-w-6xl px-5 sm:px-6 pt-16 sm:pt-24 pb-14 sm:pb-20">
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
              Rankly Resources
            </span>
            <h1 className="mt-5 text-3xl sm:text-5xl font-light tracking-tight leading-[1.12] max-w-3xl text-balance">
              Better visibility starts with{" "}
              <SpectralEnding>better foundations.</SpectralEnding>
            </h1>
            <p className="mt-6 max-w-xl text-sm sm:text-base text-[#66666E] leading-relaxed">
              A curated collection of free resources for improving how websites
              are discovered, understood, answered, and represented across
              Search, Answers, and generative systems.
            </p>
          </div>
        </header>

        {/* START HERE — four foundational entries leading into the index */}
        <section aria-labelledby="start-here-heading" className="border-b border-[#EFEFEA]">
          <div className="mx-auto max-w-6xl px-5 sm:px-6 py-12 sm:py-16">
            <span id="start-here-heading" className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              Start here
            </span>
            <ol className="mt-8 grid gap-px bg-[#EFEFEA] border border-[#EFEFEA] md:grid-cols-4">
              {START_HERE.map((s) => (
                <li key={s.n} className="bg-white min-w-0">
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col h-full p-5 sm:p-6 min-h-[160px] focus:outline-none focus-visible:bg-[#FCFCFA]"
                  >
                    <span className="flex items-center justify-between">
                      <span className="font-mono text-[10px] text-[#B9B9B4]">{s.n}</span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 text-[#C9C9C4] group-hover:text-[#2563EB] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                        aria-hidden="true"
                      />
                    </span>
                    <span className="mt-auto pt-4">
                      <span className="block font-mono text-[9px] uppercase tracking-widest text-[#9E9EA4]">
                        {s.label}
                      </span>
                      <span className="block mt-1 text-sm font-medium leading-snug group-hover:text-[#2563EB] transition-colors break-words">
                        {s.title}
                      </span>
                      <span className="block font-mono text-[10px] text-[#8C8C94] mt-1">{s.source}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Full index */}
        <section aria-labelledby="index-heading" className="mx-auto w-full max-w-6xl px-5 sm:px-6 pb-16 sm:pb-20">
          <h2 id="index-heading" className="sr-only">
            Full resource directory
          </h2>
          <ResourceIndex />
        </section>

        {/* Internal links + blog relationship + CTA */}
        <section aria-label="Continue" className="border-t border-[#EFEFEA]">
          <div className="mx-auto max-w-6xl px-5 sm:px-6 py-12 grid gap-8 md:grid-cols-3 text-sm">
            <div>
              <h2 className="font-mono text-[11px] uppercase tracking-widest text-[#121214]">Apply it</h2>
              <p className="mt-2 text-[#66666E] leading-relaxed">
                Run a free audit to see which of these foundations your website
                already covers.
              </p>
              <Link href="/" className="group inline-flex items-center gap-1.5 mt-3 text-xs font-medium text-[#121214] hover:text-[#2563EB] transition-colors">
                Analyze website →
              </Link>
            </div>
            <div>
              <h2 className="font-mono text-[11px] uppercase tracking-widest text-[#121214]">Go deeper</h2>
              <p className="mt-2 text-[#66666E] leading-relaxed">
                How Rankly turns these signals into scores is explained step by step.
              </p>
              <Link href="/how-it-works" className="group inline-flex items-center gap-1.5 mt-3 text-xs font-medium text-[#121214] hover:text-[#2563EB] transition-colors">
                How it works →
              </Link>
            </div>
            <div>
              <h2 className="font-mono text-[11px] uppercase tracking-widest text-[#121214]">Editorial</h2>
              <p className="mt-2 text-[#66666E] leading-relaxed">
                Product thinking and writing from the team — separate from this reference library.
              </p>
              <Link href="/blog" className="group inline-flex items-center gap-1.5 mt-3 text-xs font-medium text-[#121214] hover:text-[#2563EB] transition-colors">
                Read the Blog →
              </Link>
            </div>
          </div>
          <div className="mx-auto max-w-6xl px-5 sm:px-6 pb-12">
            <p className="text-[11px] text-[#9E9EA4] leading-relaxed border-t border-[#EFEFEA] pt-6">
              External resources are maintained by their respective publishers —
              descriptions here are original summaries, not copies. Every entry is free
              or clearly labelled as free-tier. Nothing here is sponsored or affiliate.
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
