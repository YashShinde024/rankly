import type { Metadata } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import "./globals.css";
import { PageProgress } from "@/components/ui/page-progress";
import { AuthProvider } from "@/components/auth/auth-provider";
import {
  MONETAG_SCRIPT_ID,
  MONETAG_SCRIPT_SRC,
  MONETAG_ZONE,
} from "@/components/ads/monetag-ad";
import { MonetagRouteBoundary } from "@/components/ads/monetag-route-boundary";
import {
  CSP_NONCE_HEADER,
  CSP_PATHNAME_HEADER,
  isMonetagAllowedPath,
} from "@/lib/csp/policy";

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
  other: {
    monetag: "8e6b17ba45f9a154d87013c3e059a985",
  },
  manifest: "/site.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Rankly",
    statusBarStyle: "default",
  },
};

const jsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Rankly",
    url: SITE_URL,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description:
      "Website intelligence tool auditing SEO, AEO (answer engine optimization), and GEO (generative engine optimization) signals with deterministic checks and AI-assisted prioritization.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    author: {
      "@type": "Person",
      name: "Yash Shinde",
      url: "https://yashshinde.is-a.dev",
    },
    publisher: {
      "@type": "Organization",
      name: "Nyxen",
      url: "https://nyxen.in",
    },
  },
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Rankly",
    url: SITE_URL,
    logo: `${SITE_URL}/favicons/web-app-manifest-512x512.png`,
    image: `${SITE_URL}/branding/og-image.png`,
    description:
      "Rankly is a website intelligence platform by Nyxen that audits websites for SEO, AEO and GEO visibility.",
    parentOrganization: { "@type": "Organization", name: "Nyxen", url: "https://nyxen.in" },
    founder: { "@type": "Person", name: "Yash Shinde", url: "https://yashshinde.is-a.dev" },
    sameAs: [
      "https://x.com/buildnyxen",
      "https://www.instagram.com/buildnyxen",
      "https://www.youtube.com/@buildnyxen",
      "https://nyxen.in",
    ],
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Rankly",
    url: SITE_URL,
    description:
      "Audit your website's visibility across search engines, answer engines, and generative AI systems.",
    publisher: { "@type": "Organization", name: "Nyxen", url: "https://nyxen.in" },
  },
];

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
  const loadMonetag = isMonetagAllowedPath(
    requestHeaders.get(CSP_PATHNAME_HEADER) ?? ""
  );
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        {loadMonetag && (
          <Script
            id={MONETAG_SCRIPT_ID}
            src={MONETAG_SCRIPT_SRC}
            strategy="beforeInteractive"
            nonce={nonce}
            data-zone={MONETAG_ZONE}
            data-cfasync="false"
            async
          />
        )}
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#FBFBFA] text-[#121214]">
        <AuthProvider>
          <PageProgress />
          <MonetagRouteBoundary />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
