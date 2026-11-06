import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { BannerAd } from "@/components/ads/banner-ad";
import { NativeAd } from "@/components/ads/native-ad";
import {
  CATEGORY_LABELS,
  RESOURCES,
  getResource,
  resourceHref,
  type ResourceCategory,
} from "@/content/resources";

const SITE_URL = "https://rankly.nyxen.in";

interface DetailParams {
  params: Promise<{ category: string; slug: string }>;
}

/** Only real resources produce routes — no empty placeholders. */
export function generateStaticParams() {
  return RESOURCES.map((r) => ({ category: r.category, slug: r.slug }));
}

export async function generateMetadata({ params }: DetailParams): Promise<Metadata> {
  const { category, slug } = await params;
  const resource = getResource(category, slug);
  if (!resource) return {};
  return {
    title: `${resource.title} | Rankly Resources`,
    description: resource.description,
    alternates: { canonical: `/resources/${resource.category}/${resource.slug}` },
    openGraph: {
      title: `${resource.title} | Rankly Resources`,
      description: resource.description,
      url: `${SITE_URL}/resources/${resource.category}/${resource.slug}`,
      type: "article",
    },
  };
}

export default async function ResourceDetailPage({ params }: DetailParams) {
  const { category, slug } = await params;
  const resource = getResource(category, slug);
  if (!resource) notFound();

  const related = RESOURCES.filter(
    (r) => r.category === resource.category && r.slug !== resource.slug
  ).slice(0, 3);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${SITE_URL}${resourceHref(resource)}#article`,
        headline: resource.title,
        description: resource.description,
        url: `${SITE_URL}${resourceHref(resource)}`,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        author: { "@id": `${SITE_URL}/#organization` },
        publisher: { "@id": `${SITE_URL}/#organization` },
        about: `${CATEGORY_LABELS[resource.category]} — ${resource.type}`,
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
            item: `${SITE_URL}${resourceHref(resource)}`,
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
        <div className="mx-auto w-full max-w-5xl px-6 pt-12 pb-20 lg:grid lg:grid-cols-[1fr_160px] lg:gap-12 items-start">
          <div className="w-full max-w-3xl">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
            <ol className="flex flex-wrap items-center gap-2">
              <li><Link href="/resources" className="hover:text-[#121214]">Resources</Link></li>
              <li aria-hidden="true">/</li>
              <li>{CATEGORY_LABELS[resource.category]}</li>
            </ol>
          </nav>

          <span className="mt-6 inline-block font-mono text-[10px] uppercase tracking-widest text-[#66666E] border border-[#E7E7E2] bg-white px-2 py-1">
            {resource.type}
          </span>
          <h1 className="mt-3 text-2xl sm:text-4xl font-light tracking-tight leading-[1.15]">
            {resource.title}
          </h1>
          <p className="mt-5 text-sm sm:text-base text-[#66666E] leading-relaxed">{resource.intro}</p>

          <hr className="my-10 border-[#EFEFEA]" />

          {/* Body — semantic H2/H3 structure; content is escaped React text */}
          <div className="space-y-12">
            {resource.sections.map((section, i) => (
              <section key={i}>
                <h2 className="text-lg font-medium tracking-tight">
                  <span className="font-mono text-xs text-[#9E9EA4] mr-2">{String(i + 1).padStart(2, "0")}</span>
                  {section.heading}
                </h2>
                <ul className="mt-4 space-y-3">
                  {section.items.map((item, j) => (
                    <li key={j} className="flex gap-3 text-sm text-[#3B3B40] leading-relaxed">
                      <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-pink-500 opacity-70" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          {/* CTA */}
          <div className="mt-14 relative p-[1.5px] spectrum-border inline-flex w-full sm:w-auto">
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-8 py-3.5 text-xs font-medium hover:bg-black transition-colors"
            >
              Audit your website free →
            </Link>
          </div>

          {/* Contextual 300x250 rectangle after content */}
          <NativeAd slotType="rectangle" className="mt-12" />

          {/* Related */}
          {related.length > 0 && (
            <nav aria-label={`More ${CATEGORY_LABELS[resource.category]} resources`} className="mt-14 pt-8 border-t border-[#EFEFEA]">
              <h2 className="font-mono text-[11px] uppercase tracking-widest text-[#66666E]">
                More {CATEGORY_LABELS[resource.category]} resources
              </h2>
              <ul className="mt-4 space-y-3">
                {related.map((r) => (
                  <li key={r.slug}>
                    <Link href={resourceHref(r)} className="text-sm font-medium hover:text-[#2563EB] transition-colors">
                      {r.title} →
                    </Link>
                    <span className="block text-xs text-[#9E9EA4] mt-0.5">{r.description}</span>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <div className="mt-12">
            <Link href="/resources" className="text-xs font-mono text-[#66666E] hover:text-[#121214] transition-colors">
              ← All resources{" "}
            </Link>
            <SpectralEnding className="sr-only">.</SpectralEnding>
          </div>
        </div>

        {/* 160x300 vertical side placement on sufficiently wide screens */}
        <aside className="hidden lg:flex flex-col items-center sticky top-24 pt-8" aria-label="Sidebar advertisement">
          <BannerAd slotType="small-vertical" />
        </aside>
      </div>
    </main>
    <Footer />
    </div>
  );
}
