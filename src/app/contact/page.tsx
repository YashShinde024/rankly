import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { ContactForm } from "@/components/contact/contact-form";
import { ContactRail } from "@/components/contact/contact-rail";

const SITE_URL = "https://rankly.nyxen.in";

export const metadata: Metadata = {
  title: "Contact — Talk to the Rankly Team",
  description:
    "Product questions, audit issues, feedback, partnerships, or general enquiries — reach the Rankly team at Nyxen directly.",
  alternates: { canonical: "/contact" },
  openGraph: {
    title: "Contact — Talk to the Rankly Team",
    description:
      "Product questions, audit issues, feedback, partnerships, or general enquiries — reach the Rankly team directly.",
    url: `${SITE_URL}/contact`,
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Contact — Talk to the Rankly Team",
    description:
      "Product questions, audit issues, feedback, partnerships, or general enquiries.",
  },
};

/**
 * /contact — conversational + product-aware.
 * Asymmetric editorial composition: context rail (left) and the intelligent
 * form (right). The backend (validation, honeypot, rate limiting, product
 * identification) is untouched — this is presentation only.
 */
export default function ContactPage() {
  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />

        <main className="mx-auto max-w-6xl px-5 sm:px-6">
          {/* Hero */}
          <header className="pt-16 pb-12 border-b border-[#EFEFEA]">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              Contact
            </span>
            <h1 className="mt-4 text-4xl sm:text-5xl font-light tracking-tight leading-[1.1] text-balance max-w-2xl">
              Let&apos;s talk about
              your{" "}
              <span className="spectral-text">visibility.</span>
            </h1>
            <p className="mt-5 max-w-xl text-sm sm:text-base text-[#66666E] leading-relaxed">
              Product questions, audit issues, feedback, partnerships, or a
              general enquiry — it all reaches the same small team behind
              Rankly.
            </p>
          </header>

          {/* Asymmetric: editorial rail (left) + premium form (right) with a
              subtle vertical spectral divider between them on desktop */}
          <div className="relative grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-10 lg:gap-14 py-12 sm:py-16 pb-24">
            {/* Divider */}
            <span
              aria-hidden="true"
              className="hidden lg:block absolute top-0 bottom-0 left-[340px] w-px bg-[#EFEFEA]"
            >
              <span className="absolute top-0 left-[-1px] h-32 w-[2px] spectrum-line opacity-60" />
            </span>

            <aside aria-label="Contact context" className="min-w-0">
              <ContactRail />
            </aside>

            <section aria-label="Contact form" className="min-w-0">
              <Suspense fallback={null}>
                <ContactForm />
              </Suspense>
            </section>
          </div>
        </main>
      </div>

      <Footer />
    </div>
  );
}
