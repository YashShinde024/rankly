import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { ResourcesExplorer } from "@/components/resources/resources-explorer";
import { RESOURCES, resourceHref } from "@/content/resources";

const SITE_URL = "https://rankly.nyxen.in";

export const metadata: Metadata = {
  title: "Free SEO, AEO & GEO Resources | Rankly",
  description:
    "Practical guides, checklists and tools for Search, Answers and Generative discovery — free resources to help your website get understood by search engines, answer engines, and AI.",
  alternates: { canonical: "/resources" },
  openGraph: {
    title: "Free SEO, AEO & GEO Resources | Rankly",
    description:
      "Practical guides, checklists and tools for Search, Answers and Generative discovery.",
    url: `${SITE_URL}/resources`,
    type: "website",
  },
};

/**
 * /resources — free, educational SEO/AEO/GEO guides. Public, indexable,
 * and completely separate from private user reports.
 */
export default function ResourcesPage() {
  // Structured data: CollectionPage with an ItemList of the resources.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Rankly Resources",
    description:
      "Free practical guides, checklists and tools for SEO, AEO (answer engine optimization) and GEO (generative engine optimization).",
    url: `${SITE_URL}/resources`,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: RESOURCES.map((r, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: r.title,
        description: r.description,
        url: `${SITE_URL}${resourceHref(r)}`,
      })),
    },
  };

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar />
      <main className="flex-1">
        {/* Hero */}
        <header className="border-b border-[#EFEFEA]">
          <div className="mx-auto max-w-6xl px-6 pt-16 pb-12 sm:pt-24 sm:pb-16">
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
              Free Rankly Resources
            </span>
            <h1 className="mt-4 text-3xl sm:text-5xl font-light tracking-tight leading-[1.1] max-w-3xl">
              Improve how your website is{" "}
              <SpectralEnding>understood.</SpectralEnding>
            </h1>
            <p className="mt-5 max-w-xl text-sm sm:text-base text-[#66666E] leading-relaxed">
              Practical guides, checklists and tools for Search, Answers and
              Generative discovery.
            </p>
          </div>
        </header>

        <section className="mx-auto w-full max-w-4xl px-6 pb-20" aria-label="Resource library">
          {/* Category overview — visible, useful text for readers and crawlers */}
          <div className="pt-10 grid sm:grid-cols-3 gap-6 text-xs leading-relaxed text-[#66666E]">
            <div>
              <h2 className="font-mono text-[11px] uppercase tracking-widest text-[#121214] mb-2">SEO</h2>
              <p>
                Help search engines crawl, render and rank your pages reliably —
                technical fundamentals, metadata and structured data.
              </p>
            </div>
            <div>
              <h2 className="font-mono text-[11px] uppercase tracking-widest text-[#121214] mb-2">AEO</h2>
              <p>
                Structure content so answer engines can extract complete,
                accurate responses to the questions your audience asks.
              </p>
            </div>
            <div>
              <h2 className="font-mono text-[11px] uppercase tracking-widest text-[#121214] mb-2">GEO</h2>
              <p>
                Make your brand and content easy for generative AI systems to
                understand, attribute and cite correctly.
              </p>
            </div>
          </div>

          <ResourcesExplorer resources={RESOURCES} />

          {/* Internal linking + CTA */}
          <div className="mt-14 border border-[#EFEFEA] bg-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div>
              <h2 className="text-base font-medium">See how your site measures today</h2>
              <p className="mt-1.5 text-sm text-[#66666E] leading-relaxed max-w-md">
                Run a free Rankly audit to see how your website scores across
                Search, Answers and Generative visibility signals.
              </p>
            </div>
            <Link
              href="/"
              className="shrink-0 inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
            >
              Analyze website →
            </Link>
          </div>

          <p className="mt-8 text-[11px] text-[#9E9EA4] leading-relaxed">
            Categories: SEO · AEO · GEO. All Rankly resources are free and
            educational; they describe practices Rankly evaluates and never
            guarantee specific rankings or outcomes. For product thinking and
            editorial writing, read the{" "}
            <Link href="/blog" className="underline underline-offset-2 hover:text-[#121214]">
              Rankly Blog
            </Link>
            .
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
