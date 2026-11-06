import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { JsonLd } from "@/components/seo/json-ld";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { SourceMark } from "@/components/resources/resource-library";
import { NativeAd } from "@/components/ads/native-ad";
import {
  getLibraryResource,
  libraryHref,
  relatedResources,
  RESOURCE_LIBRARY,
  type LibraryTrust,
} from "@/content/resource-library";

const SITE_URL = "https://rankly.nyxen.in";

interface DetailParams {
  params: Promise<{ id: string }>;
}

/** One route per curated entry — no placeholders. */
export function generateStaticParams() {
  return RESOURCE_LIBRARY.map((r) => ({ id: r.id }));
}

export async function generateMetadata({ params }: DetailParams): Promise<Metadata> {
  const { id } = await params;
  const resource = getLibraryResource(id);
  if (!resource) return {};
  return {
    title: `${resource.title} — ${resource.source} | Rankly Resources`,
    description: resource.description,
    alternates: { canonical: libraryHref(resource) },
    openGraph: {
      title: `${resource.title} | Rankly Resource Library`,
      description: resource.description,
      url: `${SITE_URL}${libraryHref(resource)}`,
      type: "website",
    },
    robots: { index: true, follow: true },
  };
}

function DetailTrustBadge({ trust }: { trust: LibraryTrust }) {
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
    <span className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 border ${conf.text}`}>
      {conf.label}
    </span>
  );
}

export default async function LibraryDetailPage({ params }: DetailParams) {
  const { id } = await params;
  const resource = getLibraryResource(id);
  if (!resource) notFound();

  // Rankly-authored entries already have full detail pages — the library
  // entry simply forwards there (single canonical destination per resource).
  if (!resource.url.startsWith("http")) {
    redirect(resource.url);
  }

  const related = relatedResources(resource);
  const offSiteLabel = `${resource.title} — official site (opens in a new tab)`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}${libraryHref(resource)}#webpage`,
        name: `${resource.title} — ${resource.source}`,
        description: resource.description,
        url: `${SITE_URL}${libraryHref(resource)}`,
        isPartOf: { "@id": `${SITE_URL}/resources#webpage` },
        about: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Resources", item: `${SITE_URL}/resources` },
          {
            "@type": "ListItem",
            position: 3,
            name: resource.title,
            item: `${SITE_URL}${libraryHref(resource)}`,
          },
        ],
      },
    ],
  };

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col">
      <JsonLd data={jsonLd} />
      <Navbar />
      <main className="flex-1">
        <article className="mx-auto w-full max-w-3xl px-6 pt-12 pb-16">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
            <ol className="flex flex-wrap items-center gap-2">
              <li><Link href="/resources" className="hover:text-[#121214]">Resources</Link></li>
              <li aria-hidden="true">/</li>
              <li>Library</li>
            </ol>
          </nav>

          {/* Header */}
          <header className="mt-8">
            <div className="flex items-center justify-between gap-4">
              <span
                aria-hidden="true"
                className="flex items-center justify-center h-11 w-11 border border-[#EFEFEA] bg-white text-[#66666E]"
              >
                <SourceMark mark={resource.mark} />
              </span>
              <div className="flex items-center gap-2">
                <DetailTrustBadge trust={resource.trust} />
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4]">
                  {resource.category} · {resource.type}
                </span>
              </div>
            </div>
            <h1 className="mt-5 text-2xl sm:text-4xl font-light tracking-tight leading-[1.15] break-words">
              {resource.title}
            </h1>
            <p className="mt-3 font-mono text-xs text-[#66666E]">
              Published by <span className="text-[#121214]">{resource.source}</span> ·{" "}
              {resource.freeStatus}
              {resource.official ? " · Official" : ""}
            </p>
          </header>

          {/* Original Rankly introduction */}
          <p className="mt-8 text-sm sm:text-base text-[#3B3B40] leading-relaxed">
            {resource.description}
          </p>

          <hr className="my-8 border-[#EFEFEA]" />

          <section aria-labelledby="why-heading" className="space-y-8">
            <div>
              <h2 id="why-heading" className="font-mono text-[11px] uppercase tracking-widest text-[#121214]">
                Why it matters
              </h2>
              <p className="mt-3 text-sm text-[#66666E] leading-relaxed">{resource.whyItMatters}</p>
            </div>

            <div>
              <h2 className="font-mono text-[11px] uppercase tracking-widest text-[#121214]">What it helps with</h2>
              <ul className="mt-3 space-y-2.5">
                {resource.whatItHelps.map((item, i) => (
                  <li key={i} className="flex gap-3 text-sm text-[#3B3B40] leading-relaxed">
                    <span
                      aria-hidden="true"
                      className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-pink-500 opacity-70"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Official link — clearly attributed to the publisher */}
            <div className="pt-2">
              <a
                href={resource.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={offSiteLabel}
                className="group inline-flex items-center gap-2 min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
              >
                <span>Open {resource.title}</span>
                <ArrowUpRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
              <p className="mt-2 text-[11px] text-[#9E9EA4] font-mono">
                Hosted externally by {resource.source}. Rankly summarizes this resource and links directly to the official provider.
              </p>
            </div>

            {/* Contextual 300x250 rectangle advertisement */}
            <NativeAd slotType="rectangle" className="pt-4" />
          </section>

          {/* Related resources */}
          <section aria-labelledby="related-heading" className="mt-14 border-t border-[#EFEFEA] pt-8">
            <h2 id="related-heading" className="font-mono text-[11px] uppercase tracking-widest text-[#121214]">
              Related resources
            </h2>
            <ul className="mt-4 divide-y divide-[#EFEFEA] border-t border-b border-[#EFEFEA]">
              {related.map((r) => (
                <li key={r.id}>
                  <Link
                    href={libraryHref(r)}
                    className="group flex items-center justify-between gap-3 py-3.5 hover:bg-white focus:outline-none focus-visible:bg-white transition-colors px-1 -mx-1"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium group-hover:text-[#2563EB] transition-colors break-words">
                        {r.title}
                      </span>
                      <span className="block font-mono text-[10px] text-[#8C8C94] mt-0.5 truncate">
                        {r.source} · {r.type}
                      </span>
                    </span>
                    <ArrowUpRight
                      className="shrink-0 h-3.5 w-3.5 text-[#C9C9C4] group-hover:text-[#2563EB] transition-colors"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </article>
      </main>
      <Footer />
    </div>
  );
}
