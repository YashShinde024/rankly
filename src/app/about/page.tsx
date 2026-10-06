import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { AboutExperience } from "@/components/about/about-experience";

const SITE_URL = "https://rankly.nyxen.in";

export const metadata: Metadata = {
  title: "About Rankly — Website Intelligence by Nyxen",
  description:
    "Why Rankly exists: the web's visibility model shifted from search to answers to generative AI. Meet the website intelligence platform built by Yash Shinde under Nyxen.",
  alternates: { canonical: "/about" },
  openGraph: {
    title: "About Rankly — Website Intelligence by Nyxen",
    description:
      "The web is changing how visibility works. Rankly measures SEO, AEO and GEO — honestly, deterministically, and for free.",
    url: `${SITE_URL}/about`,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "About Rankly — Website Intelligence by Nyxen",
    description:
      "The web is changing how visibility works. Rankly measures SEO, AEO and GEO — honestly, deterministically, and for free.",
  },
};

/**
 * /about — editorial product story. Deliberately distinct from the landing
 * page: narrative-driven, technical-manifesto tone, interactive diagrams,
 * closing on the Nyxen studio identity.
 */
export default function AboutPage() {
  const aboutJsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    "@id": `${SITE_URL}/about#webpage`,
    name: "About Rankly — Website Intelligence by Nyxen",
    url: `${SITE_URL}/about`,
    description: metadata.description,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#organization` },
    mainEntity: { "@id": `${SITE_URL}/#organization` },
  };

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col">
      <JsonLd data={aboutJsonLd} />
      <Navbar />
      <div className="flex-1">
        <AboutExperience />
      </div>
      <Footer />
    </div>
  );
}
