import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { JsonLd } from "@/components/seo/json-ld";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { ResourceLibrary, SourceMark } from "@/components/resources/resource-library";
import { BannerAd } from "@/components/ads/banner-ad";
import { NativeAd } from "@/components/ads/native-ad";
import {
  RESOURCE_LIBRARY,
  START_HERE,
  type LibraryResource,
  type LibraryTrust,
} from "@/content/resource-library";

const SITE_URL = "https://rankly.nyxen.in";

export const metadata: Metadata = {
  title: "Curated SEO, AEO & GEO Resource Library | Rankly",
  description:
    "A curated collection of trustworthy free tools, official documentation, standards, and educational videos for Search, Answers, AI visibility, and website quality.",
  alternates: { canonical: "/resources" },
  openGraph: {
    title: "Curated SEO, AEO & GEO Resource Library | Rankly",
    description:
      "A curated collection of trustworthy free tools, official documentation, standards, and educational videos for Search, Answers, AI visibility, and website quality.",
    url: `${SITE_URL}/resources`,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Curated SEO, AEO & GEO Resource Library | Rankly",
    description:
      "Trustworthy free tools, official documentation, standards, and videos for Search, Answers, and AI visibility.",
  },
};

function StartHereBadge({ trust }: { trust: LibraryTrust }) {
  const badgeStyles: Record<LibraryTrust, { text: string; label: string }> = {
    OFFICIAL: { text: "text-blue-700 border-blue-200 bg-blue-50/50", label: "OFFICIAL" },
    STANDARD: { text: "text-emerald-700 border-emerald-200 bg-emerald-50/50", label: "STANDARD" },
    EDUCATIONAL: { text: "text-amber-700 border-amber-200 bg-amber-50/50", label: "EDUCATIONAL" },
    TOOL: { text: "text-neutral-700 border-neutral-200 bg-neutral-50", label: "TOOL" },
    VIDEO: { text: "text-red-700 border-red-200 bg-red-50/50", label: "VIDEO" },
    "FIRST-PARTY": { text: "text-violet-700 border-violet-200 bg-violet-50/50", label: "FIRST-PARTY" },
  };
  const conf = badgeStyles[trust] ?? badgeStyles.OFFICIAL;
  return (
    <span className={`font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 border ${conf.text}`}>
      {conf.label}
    </span>
  );
}

function StartHereCard({ resource, index }: { resource: LibraryResource; index: number }) {
  const external = resource.url.startsWith("http");
  const inner = (
    <>
      <span className="flex items-center justify-between">
        <span className="flex items-center justify-center h-8 w-8 border border-[#EFEFEA] bg-white">
          <SourceMark mark={resource.mark} />
        </span>
        <ArrowUpRight
          className="h-4 w-4 text-[#C9C9C4] group-hover:text-[#2563EB] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
          aria-hidden="true"
        />
      </span>
      <span className="mt-auto pt-4">
        <span className="flex items-center justify-between">
          <span className="font-mono text-[10px] text-[#B9B9B4]">
            {String(index + 1).padStart(2, "0")}
          </span>
          <StartHereBadge trust={resource.trust} />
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
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${SITE_URL}/resources#webpage`,
        name: "Rankly Resource Library",
        description:
          "A curated collection of free tools, official documentation, standards, and educational guides for Search, Answers, AI visibility, and technical website quality.",
        url: `${SITE_URL}/resources`,
        numberOfItems: RESOURCE_LIBRARY.length,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "ItemList",
        "@id": `${SITE_URL}/resources#items`,
        name: "Rankly SEO, AEO and GEO resources",
        numberOfItems: RESOURCE_LIBRARY.length,
        itemListElement: RESOURCE_LIBRARY.map((resource, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: resource.title,
          url: `${SITE_URL}${resource.url.startsWith("http") ? "/resources/library/" + resource.id : resource.url}`,
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col overflow-x-clip">
      <JsonLd data={collectionJsonLd} />
      <Navbar />
      <main>
        {/* Hero — compact, editorial */}
        <header className="border-b border-[#EFEFEA]">
          <div className="mx-auto max-w-6xl px-5 sm:px-6 pt-14 sm:pt-20 pb-12 sm:pb-16">
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
              Rankly Learning Library
            </span>
            <h1 className="mt-5 text-3xl sm:text-5xl font-light tracking-tight leading-[1.12] max-w-3xl text-balance">
              Learn from the <SpectralEnding>sources behind the web.</SpectralEnding>
            </h1>
            <p className="mt-6 max-w-xl text-sm sm:text-base text-[#66666E] leading-relaxed">
              A curated collection of trustworthy free tools, official documentation, standards,
              and educational guides for Search, Answers, AI visibility, and technical website quality.
            </p>
          </div>
        </header>

        {/* START HERE — curated top 6 foundational entries */}
        <section aria-labelledby="start-here-heading" className="border-b border-[#EFEFEA]">
          <div className="mx-auto max-w-6xl px-5 sm:px-6 py-10 sm:py-14">
            <div className="flex items-baseline justify-between gap-3">
              <span id="start-here-heading" className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                Featured Resources
              </span>
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#B9B9B4]">
                Curated starting points
              </span>
            </div>
            <ol className="mt-6 grid gap-px bg-[#EFEFEA] border border-[#EFEFEA] sm:grid-cols-2 lg:grid-cols-3">
              {START_HERE.map((r, i) => (
                <StartHereCard key={r.id} resource={r} index={i} />
              ))}
            </ol>

            {/* Mobile banner after introductory resource group */}
            <BannerAd slotType="mobile-banner" mobileOnly className="mt-8" />
          </div>
        </section>

        {/* 728x90 desktop banner after featured resources */}
        <div className="mx-auto max-w-6xl px-5 sm:px-6">
          <BannerAd slotType="desktop-leaderboard" className="my-8" />
        </div>

        {/* Full curated library */}
        <section aria-labelledby="library-heading" className="mx-auto w-full max-w-6xl px-5 sm:px-6 pt-10 sm:pt-14 pb-12">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="library-heading" className="font-mono text-xs uppercase tracking-widest text-[#121214]">
              All Resources
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#B9B9B4]">
              {RESOURCE_LIBRARY.length} curated entries · nothing sponsored
            </span>
          </div>
          <div className="mt-6">
            <ResourceLibrary />
          </div>

          {/* 300x250 rectangle between resource groups */}
          <NativeAd slotType="rectangle" className="mt-12" />
        </section>

        {/* Compact apply-it CTA */}
        <section aria-labelledby="apply-heading" className="border-t border-[#EFEFEA]">
          <div className="mx-auto max-w-6xl px-5 sm:px-6 py-10 sm:py-12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 id="apply-heading" className="font-mono text-[11px] uppercase tracking-widest text-[#121214]">
                Not sure where to start?
              </h2>
              <p className="mt-1.5 text-sm text-[#66666E] leading-relaxed max-w-md">
                Audit your website across SEO, AEO, and GEO signals to see which foundations need attention.
              </p>
            </div>
            <Link
              href="/website-analyzer"
              className="group inline-flex items-center justify-center gap-1.5 shrink-0 min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
            >
              Run Website Audit →
            </Link>
          </div>

          {/* Attribution footer note */}
          <div className="mx-auto max-w-6xl px-5 sm:px-6 pb-12">
            <p className="text-[11px] text-[#9E9EA4] leading-relaxed border-t border-[#EFEFEA] pt-6">
              External resources are maintained by their respective publishers — descriptions here are original summaries,
              not copies. Entries are free or clearly labelled free-tier; official entries come from the platform or standards
              body itself. Nothing is sponsored or affiliate. For Rankly&apos;s own long-form research,{" "}
              <Link href="/blog" className="underline underline-offset-2 hover:text-[#66666E]">
                visit the Editorial Blog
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
