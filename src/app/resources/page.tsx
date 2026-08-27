import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { ResourceLibrary } from "@/components/resources/resource-library";
import {
  RESOURCE_LIBRARY,
  START_HERE,
  type LibraryResource,
} from "@/content/resource-library";

const SITE_URL = "https://rankly.nyxen.in";

export const metadata: Metadata = {
  title: "Curated SEO, AEO & GEO Resource Library | Rankly",
  description:
    "A curated collection of free tools, official documentation, guides and references for Search, Answers, AI visibility and technical website quality.",
  alternates: { canonical: "/resources" },
  openGraph: {
    title: "Curated SEO, AEO & GEO Resource Library | Rankly",
    description:
      "A curated collection of free tools, official documentation, guides and references for Search, Answers, AI visibility and technical website quality.",
    url: `${SITE_URL}/resources`,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Curated SEO, AEO & GEO Resource Library | Rankly",
    description:
      "Free tools, official documentation and standards for Search, Answers, AI visibility and technical website quality.",
  },
};

/** Lightweight source marks for START HERE — same visual language as rows. */
function FeaturedMark({ mark }: { mark: LibraryResource["mark"] }) {
  const dot =
    "flex items-center justify-center h-9 w-9 border border-[#EFEFEA] bg-white text-[#66666E]";
  const svg = "h-4 w-4";
  if (mark === "rankly") {
    return (
      <span className={dot}>
        <span className="h-3 w-3 rounded-full bg-gradient-to-br from-blue-500 via-violet-500 to-pink-500" aria-hidden="true" />
      </span>
    );
  }
  if (mark === "nyxen") {
    return (
      <span className={dot}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" className="h-4 w-4 text-violet-600" aria-hidden="true">
          <path d="M3 13V3l10 10V3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  return (
    <span className={dot} aria-hidden="true">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className={svg}>
        <circle cx="8" cy="8" r="5.5" />
        <circle cx="8" cy="8" r="1.6" />
      </svg>
    </span>
  );
}

function StartHereCard({ resource, index }: { resource: LibraryResource; index: number }) {
  const external = resource.url.startsWith("http");
  const inner = (
    <>
      <span className="flex items-center justify-between">
        <FeaturedMark mark={resource.mark} />
        <ArrowUpRight
          className="h-4 w-4 text-[#C9C9C4] group-hover:text-[#2563EB] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
          aria-hidden="true"
        />
      </span>
      <span className="mt-auto pt-5">
        <span className="block font-mono text-[10px] text-[#B9B9B4]">
          {String(index + 1).padStart(2, "0")}
        </span>
        <span className="block mt-1.5 text-sm font-medium leading-snug group-hover:text-[#2563EB] transition-colors break-words">
          {resource.title}
        </span>
        <span className="block mt-1 text-xs text-[#66666E] leading-relaxed line-clamp-2">
          {resource.description}
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[9px] uppercase tracking-widest">
          <span className="border border-[#E7E7E2] bg-white px-1.5 py-0.5 text-[#66666E]">
            {resource.type}
          </span>
          <span className="text-[#9E9EA4]">{resource.source}</span>
        </span>
      </span>
    </>
  );

  return (
    <li className="bg-white min-w-0">
      {external ? (
        <a
          href={resource.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${resource.title} by ${resource.source} (opens in a new tab)`}
          className="group flex flex-col h-full p-5 sm:p-6 min-h-[190px] focus:outline-none focus-visible:bg-[#FCFCFA]"
        >
          {inner}
        </a>
      ) : (
        <Link
          href={resource.url}
          className="group flex flex-col h-full p-5 sm:p-6 min-h-[190px] focus:outline-none focus-visible:bg-[#FCFCFA]"
        >
          {inner}
        </Link>
      )}
    </li>
  );
}

export default function ResourcesPage() {
  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Rankly Resource Library",
    description:
      "A curated collection of free tools, official documentation, guides and references for Search, Answers, AI visibility and technical website quality.",
    url: `${SITE_URL}/resources`,
    numberOfItems: RESOURCE_LIBRARY.length,
  };

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <Navbar />
      <main>
        {/* Hero — compact, editorial */}
        <header className="border-b border-[#EFEFEA]">
          <div className="mx-auto max-w-6xl px-5 sm:px-6 pt-14 sm:pt-20 pb-12 sm:pb-16">
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
              Rankly Resources
            </span>
            <h1 className="mt-5 text-3xl sm:text-5xl font-light tracking-tight leading-[1.12] max-w-3xl text-balance">
              Everything you need to build a{" "}
              <SpectralEnding>more discoverable website.</SpectralEnding>
            </h1>
            <p className="mt-6 max-w-xl text-sm sm:text-base text-[#66666E] leading-relaxed">
              A curated collection of free tools, official documentation, guides
              and references for Search, Answers, AI visibility and technical
              website quality.
            </p>
          </div>
        </header>

        {/* START HERE — four foundational entries, visually stronger than rows */}
        <section aria-labelledby="start-here-heading" className="border-b border-[#EFEFEA]">
          <div className="mx-auto max-w-6xl px-5 sm:px-6 py-10 sm:py-14">
            <span id="start-here-heading" className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              Start here
            </span>
            <ol className="mt-7 grid gap-px bg-[#EFEFEA] border border-[#EFEFEA] md:grid-cols-2 lg:grid-cols-4">
              {START_HERE.map((r, i) => (
                <StartHereCard key={r.id} resource={r} index={i} />
              ))}
            </ol>
          </div>
        </section>

        {/* Full curated library */}
        <section aria-labelledby="library-heading" className="mx-auto w-full max-w-6xl px-5 sm:px-6 pt-10 sm:pt-14 pb-12">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="library-heading" className="font-mono text-xs uppercase tracking-widest text-[#121214]">
              The library
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#B9B9B4]">
              {RESOURCE_LIBRARY.length} curated entries · nothing sponsored
            </span>
          </div>
          <ResourceLibrary />
        </section>

        {/* Compact apply-it CTA */}
        <section aria-labelledby="apply-heading" className="border-t border-[#EFEFEA]">
          <div className="mx-auto max-w-6xl px-5 sm:px-6 py-10 sm:py-12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 id="apply-heading" className="font-mono text-[11px] uppercase tracking-widest text-[#121214]">
                Not sure where to start?
              </h2>
              <p className="mt-1.5 text-sm text-[#66666E] leading-relaxed max-w-md">
                Analyze your website and see which foundations need attention.
              </p>
            </div>
            <Link
              href="/?url="
              className="group inline-flex items-center justify-center gap-1.5 shrink-0 min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
            >
              Analyze website →
            </Link>
          </div>

          {/* Blog stays a separate editorial space — subtle link only */}
          <div className="mx-auto max-w-6xl px-5 sm:px-6 pb-12">
            <p className="text-[11px] text-[#9E9EA4] leading-relaxed border-t border-[#EFEFEA] pt-6">
              External resources are maintained by their respective publishers —
              descriptions here are original summaries, not copies. Entries are free
              or clearly labelled free-tier; official entries come from the platform
              or standards body itself. Nothing is sponsored or affiliate. For
              Rankly&apos;s own writing,{" "}
              <Link href="/blog" className="underline underline-offset-2 hover:text-[#66666E]">
                visit the Blog
              </Link>
              .
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
