import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { PageProgress } from "@/components/ui/page-progress";
import { AuthProvider } from "@/components/auth/auth-provider";
import { CookieConsentProvider } from "@/components/cookie-consent/cookie-provider";
import { CookieBanner } from "@/components/cookie-consent/cookie-banner";
import { AdProvider } from "@/components/ads/ad-provider";
import { CSP_NONCE_HEADER } from "@/lib/csp/policy";

export const SITE_URL = "https://rankly.nyxen.in";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Rankly — Website Audit for SEO, AEO & GEO Visibility",
    template: "%s | Rankly",
  },
  description:
    "Free website intelligence tool auditing SEO, AEO, and GEO signals with deterministic checks and AI-prioritized fixes.",
  keywords: [
    "website audit",
    "SEO analysis",
    "SEO checker",
    "AEO",
    "answer engine optimization",
    "GEO",
    "generative engine optimization",
    "AI search visibility",
    "website intelligence",
  ],
  authors: [
    { name: "Yash Shinde", url: "https://yashshinde.is-a.dev" },
  ],
  creator: "Yash Shinde",
  publisher: "Nyxen",
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Rankly",
    locale: "en_US",
    title: "Rankly — Website Audit for SEO, AEO & GEO Visibility",
    description:
      "Understand how your website performs across search engines, answer engines, and generative AI. Deterministic diagnostics + AI-prioritized fixes.",
    images: [
      {
        url: "/branding/og-image.png",
        width: 1200,
        height: 630,
        alt: "Rankly — website intelligence for Search, Answers and Generative AI",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Rankly — Website Audit for SEO, AEO & GEO Visibility",
    description:
      "Understand how your website performs across search engines, answer engines, and generative AI.",
    images: ["/branding/og-image.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  icons: {
    icon: [
      { url: "/favicons/favicon.ico", sizes: "any" },
      { url: "/favicons/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicons/favicon.svg", type: "image/svg+xml" },
    ],
    apple: [
      { url: "/favicons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/favicons/favicon.ico",
  },
  applicationName: "Rankly",
  manifest: "/site.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Rankly",
    statusBarStyle: "default",
  },
};

/**
 * Canonical Rankly entity graph.
 *
 * A single JSON-LD object with an @graph so every consumer — including
 * parsers that only walk objects/@graph (never top-level arrays) — sees
 * one coherent Organization → WebSite → WebApplication graph joined by
 * @id references. Entities, names, URLs, and sameAs profile links below
 * describe real Rankly/Nyxen identities only.
 */
const FOUNDER_URL = "https://yashshinde.is-a.dev";

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://nyxen.in/#organization",
      name: "Nyxen",
      url: "https://nyxen.in",
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Rankly",
      url: SITE_URL,
      logo: `${SITE_URL}/favicons/web-app-manifest-512x512.png`,
      image: `${SITE_URL}/branding/og-image.png`,
      description:
        "Rankly is a website intelligence platform by Nyxen that measures technical SEO, answer readiness, and generative visibility signals.",
      founder: { "@id": `${SITE_URL}/#founder` },
      parentOrganization: { "@id": "https://nyxen.in/#organization" },
    },
    {
      "@type": "Person",
      "@id": `${SITE_URL}/#founder`,
      name: "Yash Shinde",
      jobTitle: "Founder & Lead Engineer",
      url: FOUNDER_URL,
      sameAs: [
        "https://github.com/YashShinde024",
        "https://x.com/yash_shinde_024",
      ],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Rankly",
      url: SITE_URL,
      description:
        "Website intelligence for Search, Answers, and AI visibility.",
      publisher: { "@id": `${SITE_URL}/#organization` },
      inLanguage: "en",
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: "Rankly",
      url: SITE_URL,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description:
        "Website intelligence tool auditing SEO, AEO, and GEO signals with deterministic checks and AI-assisted prioritization.",
      author: { "@id": `${SITE_URL}/#founder` },
      publisher: { "@id": `${SITE_URL}/#organization` },
      sameAs: ["https://www.producthunt.com/products/rankly"],
    },
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/#webpage`,
      name: "Rankly — Website Audit for SEO, AEO & GEO Visibility",
      url: SITE_URL,
      description:
        "Understand how your website performs across Search, Answers, and AI with Rankly.",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      mainEntity: { "@id": `${SITE_URL}/#app` },
    },
  ],
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The per-request CSP nonce (issued by src/proxy.ts) must be stamped onto
  // this inline JSON-LD script. Reading headers() also opts every route into
  // dynamic rendering — required for nonce-based CSP (static HTML cannot
  // contain a per-request nonce).
  const requestHeaders = await headers();
  const nonce = requestHeaders.get(CSP_NONCE_HEADER) ?? undefined;
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#FBFBFA] text-[#121214]">
        <CookieConsentProvider>
          <AuthProvider>
            <AdProvider nonce={nonce}>
              <PageProgress />
              {children}
              <CookieBanner />
            </AdProvider>
          </AuthProvider>
        </CookieConsentProvider>
      </body>
    </html>
  );
}
