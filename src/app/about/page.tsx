import React from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { RanklyByNyxenLogo, RanklyLogo } from "@/components/ui/rankly-logo";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { NYXEN_SOCIALS } from "@/components/ui/social-icons";
import type { Metadata } from "next";
import { SpectralEnding } from "@/components/ui/spectral-ending";

export const metadata: Metadata = {
  title: "About Rankly — Website Intelligence for the Search & AI Era",
  description:
    "Why Rankly exists: visibility is changing. Websites are now discovered across search engines, answer engines, and generative AI. Our philosophy, our scoring, and our home at Nyxen.",
  alternates: { canonical: "/about" },
};

const SURFACES = [
  {
    k: "Search",
    q: "How discoverable is your website through traditional search signals?",
    a: "Technical health, metadata compliance, and content structure still decide whether search engines can find, crawl, and rank you at all.",
  },
  {
    k: "Answers",
    q: "Can systems easily extract clear, useful answers from your content?",
    a: "Answer engines reward pages that are structured into direct, quotable responses — clear headings, focused sections, question coverage.",
  },
  {
    k: "Generative",
    q: "Does your website provide enough context and entity clarity for AI systems?",
    a: "Generative models need unambiguous signals about who you are, what you offer, and why your page deserves to be cited or summarized.",
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />

        {/* HERO — the idea */}
        <header className="border-b border-[#EFEFEA] bg-white py-20 sm:py-28">
          <div className="mx-auto max-w-4xl px-6">
            <RanklyByNyxenLogo height={48} priority />
            <span className="mt-10 block font-mono text-xs uppercase tracking-widest text-[#66666E]">
              About Rankly
            </span>
            <h1 className="mt-4 text-4xl sm:text-6xl font-light tracking-tight leading-[1.08]">
              Visibility is{" "}
              <SpectralEnding>changing.</SpectralEnding>
            </h1>
            <div className="mt-8 space-y-5 max-w-2xl text-base sm:text-lg text-[#66666E] leading-relaxed font-light">
              <p>
                For years, websites competed primarily for search rankings.
              </p>
              <p>
                Today, people discover information through search engines, answer
                engines, and generative AI — three systems that read your website in
                three different ways.
              </p>
              <p className="text-[#121214]">
                The question is no longer simply &ldquo;Where do I rank?&rdquo; It is:{" "}
                <em className="font-normal not-italic border-b border-[#121214]/30">
                  Can modern systems understand me?
                </em>
              </p>
            </div>
          </div>
        </header>

        {/* PHILOSOPHY */}
        <main className="mx-auto max-w-6xl px-6 py-20 sm:py-28 space-y-24 sm:space-y-32">
          <section className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-light tracking-tight leading-snug">
              Rankly exists to answer that question{" "}
              <SpectralEnding>with evidence.</SpectralEnding>
            </h2>
            <p className="mt-5 text-sm sm:text-base text-[#66666E] leading-relaxed">
              Not with vibes, not with a single opaque number — with a structured report
              that shows how your website performs across every surface modern discovery
              depends on, and exactly which signals earned that result.
            </p>
          </section>

          {/* THREE SURFACES OF VISIBILITY */}
          <section>
            <div className="flex items-baseline justify-between border-b border-[#121214] pb-3">
              <h2 className="font-mono text-xs uppercase tracking-widest font-semibold">
                Three surfaces of visibility
              </h2>
              <span className="hidden sm:inline font-mono text-[11px] text-[#8C8C94]">SEO · AEO · GEO</span>
            </div>

            <div className="border-t border-[#EFEFEA]">
              {SURFACES.map((s) => (
                <RevealItem key={s.k}>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-10 py-10 border-b border-[#EFEFEA]">
                    <h3 className="md:col-span-3 font-mono text-sm font-semibold uppercase tracking-wider">
                      {s.k}
                    </h3>
                    <div className="md:col-span-9 space-y-2.5 min-w-0">
                      <p className="text-base sm:text-lg font-light text-[#121214] leading-snug">{s.q}</p>
                      <p className="text-xs sm:text-sm text-[#66666E] leading-relaxed max-w-2xl">{s.a}</p>
                    </div>
                  </div>
                </RevealItem>
              ))}
            </div>
          </section>

          {/* HOW RANKLY THINKS */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5">
              <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                How Rankly thinks
              </span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-[1.15]">
                Scores should{" "}
                <SpectralEnding>explain themselves.</SpectralEnding>
              </h2>
            </div>
            <div className="lg:col-span-7 space-y-5 text-sm text-[#66666E] leading-relaxed lg:pt-2">
              <p>
                Rankly combines deterministic website checks with carefully scoped AI
                analysis to produce explainable findings. Every check maps to something
                actually present — or missing — on your page: a status code, a tag, a
                structure, a signal.
              </p>
              <p>
                Scores are calculated by transparent rules against those findings. The AI
                layer&apos;s job is to explain why a finding matters and how to fix it — never to
                invent results or soften them.
              </p>
              <p className="text-[#121214] font-medium">
                A good score should be earned, not automatically given.
              </p>
            </div>
          </section>

          {/* CTA strip */}
          <section className="border-t border-[#EFEFEA] pt-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <p className="text-sm text-[#66666E] max-w-md">
              Curious what your website looks like to the systems deciding your
              visibility?
            </p>
            <Link
              href="/"
              className="inline-flex w-fit items-center gap-1.5 bg-[#121214] text-white px-5 py-2.5 text-xs font-medium hover:bg-black transition-colors"
            >
              <span>Analyze a website</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </section>

          {/* BUILT WITHIN NYXEN — subtle closing section */}
          <section className="border-t border-[#EFEFEA] pt-12">
            <div className="border border-[#EFEFEA] bg-white p-6 sm:p-8 relative overflow-hidden">
              <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-50" />
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <RanklyLogo height={16} />
                    <span className="text-[#D4D4D0]" aria-hidden="true">×</span>
                    <span className="font-mono text-xs font-semibold uppercase tracking-widest">Nyxen</span>
                  </div>
                  <p className="mt-4 text-xs text-[#66666E] leading-relaxed max-w-lg">
                    Rankly is designed and maintained by Yash Shinde as part of{" "}
                    <a
                      href="https://nyxen.in"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[#121214] underline underline-offset-2 hover:decoration-violet-600"
                    >
                      Nyxen
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </a>{" "}
                    — an independent studio building focused digital products around useful
                    technology and practical problems.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {NYXEN_SOCIALS.map(({ href, label, Icon }) => (
                    <a
                      key={href}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={label}
                      className="flex h-9 w-9 items-center justify-center border border-[#EFEFEA] bg-white text-[#8C8C94] hover:text-[#121214] hover:border-[#D4D4D0] transition-colors"
                    >
                      <Icon />
                    </a>
                  ))}
                </div>
              </div>

              <div className="mt-6 border-t border-[#EFEFEA] pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px]">
                <a href="https://venzai.tech" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#66666E] hover:text-[#121214] transition-colors">
                  Venz AI <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </a>
                <a href="https://nychat.nyxen.in" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#66666E] hover:text-[#121214] transition-colors">
                  NyChat <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </a>
                <a href="https://nyxen.in" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#66666E] hover:text-[#121214] transition-colors">
                  nyxen.in <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          </section>
        </main>
      </div>

      <Footer />
    </div>
  );
}

function RevealItem({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
