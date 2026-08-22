import React from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { RanklyByNyxenLogo, RanklyLogo } from "@/components/ui/rankly-logo";
import { Reveal } from "@/components/ui/reveal";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { AuthIntelligenceGraph } from "@/components/auth/auth-intelligence-graph";
import { SpectralFlowLine } from "@/components/ui/motion-primitives";
import { NYXEN_SOCIALS, HeartSupportIcon } from "@/components/ui/social-icons";
import { ArrowRight, ArrowUpRight, Mail } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About Rankly — Website Intelligence for the Search & AI Era",
  description:
    "Why Rankly exists: visibility is changing. Websites are now discovered across search engines, answer engines, and generative AI. Our philosophy, our scoring, and our home at Nyxen.",
  alternates: { canonical: "/about" },
};

const SURFACES = [
  {
    k: "SEARCH",
    full: "Search Engine Optimization",
    what: "How discoverable is your website through traditional search signals?",
    why: "Technical health, metadata compliance, and content structure still decide whether search engines can find, crawl, and rank you at all.",
    approach:
      "Rankly runs deterministic checks on protocol health, response timing, canonical tags, robots directives, metadata, heading structure, and content signals — every deduction traceable to a specific finding.",
  },
  {
    k: "ANSWER",
    full: "Answer Engine Optimization",
    what: "Can systems easily extract clear, useful answers from your content?",
    why: "Answer engines reward pages structured into direct, quotable responses. Content that buries its answers stays invisible to them.",
    approach:
      "Rankly evaluates question-shaped headings, focused sections, content clarity, and the structured information that lets a system lift a clean answer from your page.",
  },
  {
    k: "GENERATIVE",
    full: "Generative Engine Optimization",
    what: "Does your website provide enough context and entity clarity for AI systems?",
    why: "Generative models need unambiguous signals about who you are, what you offer, and why your page deserves to be cited or summarized.",
    approach:
      "Rankly inspects JSON-LD structured data, schema coverage, and entity clarity across titles, headings, and copy — the context signals AI systems rely on.",
  },
];

const WORKFLOW = [
  ["Analyze", "Run a read-only audit of any public website URL."],
  ["Understand", "See how visibility signals behave across SEO, AEO, and GEO."],
  ["Compare", "Pillar-by-pillar scores show where you're strong and where you're exposed."],
  ["Identify strengths & weaknesses", "Every finding traces to something actually present — or missing."],
  ["Act on recommendations", "Prioritized fixes in plain language, not generic advice."],
];

const PRODUCTS = [
  { href: "https://venzai.tech", title: "Venz AI", desc: "AI-powered tools and experiences." },
  { href: "https://nychat.nyxen.in", title: "NyChat", desc: "A privacy-focused communication experience." },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />

        {/* ─── HERO / WHAT IS RANKLY ─── */}
        <header className="border-b border-[#EFEFEA] py-14 sm:py-28">
          <div className="mx-auto max-w-4xl px-6">
            <RanklyByNyxenLogo height={48} priority />
            <span className="mt-10 block font-mono text-xs uppercase tracking-widest text-[#66666E]">
              About Rankly
            </span>
            <h1 className="mt-4 text-4xl sm:text-6xl font-light tracking-tight text-balance leading-[1.08]">
              Visibility is <SpectralEnding>changing.</SpectralEnding>
            </h1>
            <p className="mt-8 max-w-2xl text-sm sm:text-base text-[#66666E] leading-relaxed font-light">
              Rankly is a{" "}
              <span className="text-[#121214] font-normal">website intelligence platform</span>{" "}
              that shows how your site appears and performs across three discovery systems:
              traditional <strong className="font-medium text-[#121214]">search</strong>,{" "}
              <strong className="font-medium text-[#121214]">answer engines</strong>, and{" "}
              <strong className="font-medium text-[#121214]">generative / AI-driven</strong>{" "}
              discovery.
            </p>
            <dl className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-px bg-[#EFEFEA] border border-[#EFEFEA] max-w-2xl">
              {[
                ["SEO", "How findable you are in search results."],
                ["AEO", "How easily systems can extract direct answers."],
                ["GEO", "How clearly AI can understand and cite you."],
              ].map(([k, v]) => (
                <div key={k} className="bg-white p-4">
                  <dt className="font-mono text-xs font-semibold text-[#121214]">{k}</dt>
                  <dd className="mt-1.5 text-[11px] text-[#66666E] leading-relaxed">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-6">
          {/* ─── WHAT WE DO ─── */}
          <section className="py-14 sm:py-28 border-b border-[#EFEFEA] grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-4">
              <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">What we do</span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight">
                From URL to <SpectralEnding>understanding.</SpectralEnding>
              </h2>
            </div>
            <div className="lg:col-span-8 border-t border-[#EFEFEA]">
              {WORKFLOW.map(([t, d], i) => (
                <Reveal key={t}>
                  <div className="grid grid-cols-[32px_1fr] sm:grid-cols-[40px_200px_1fr] gap-x-5 py-5 border-b border-[#EFEFEA] items-baseline">
                    <span className="font-mono text-[11px] text-[#B9B9B4]">0{i + 1}</span>
                    <span className="text-sm font-medium text-[#121214]">{t}</span>
                    <span className="text-xs text-[#66666E] leading-relaxed col-span-2 sm:col-span-1 mt-1 sm:mt-0">
                      {d}
                    </span>
                  </div>
                </Reveal>
              ))}
            </div>
          </section>

          {/* ─── WHY THIS MATTERS ─── */}
          <section className="py-14 sm:py-28 border-b border-[#EFEFEA] max-w-3xl">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">Why this matters</span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-[1.15]">
              Discovery no longer has{" "}
              <SpectralEnding>one front door.</SpectralEnding>
            </h2>
            <div className="mt-6 space-y-5 text-sm sm:text-base text-[#66666E] leading-relaxed">
              <p>
                For years, ranking in search results was the whole game. Today people find
                information through search engines, AI answer systems, generative search
                experiences, and assistants built on top of them.
              </p>
              <p>
                Each system reads your website differently. A page that ranks well but can&apos;t
                answer a direct question loses one audience. A page full of answers with broken
                technical foundations loses another.
              </p>
              <p className="text-[#121214] font-normal">
                Thinking beyond traditional rankings isn&apos;t optional anymore — it&apos;s how your
                website gets understood at all.
              </p>
            </div>
          </section>

          {/* ─── THREE LAYERS OF VISIBILITY + INTELLIGENCE MAP ─── */}
          <section className="py-14 sm:py-28 border-b border-[#EFEFEA]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
              <div className="lg:col-span-7 order-2 lg:order-1 min-w-0">
                <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
                  The three layers of visibility
                </span>
                <div className="mt-8 space-y-0 border-t border-[#EFEFEA]">
                  {SURFACES.map((s, i) => (
                    <Reveal key={s.k}>
                      <div className="py-8 border-b border-[#EFEFEA]">
                        <div className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-4">
                          <span className="font-mono text-xs font-bold tracking-[0.2em] text-[#121214] shrink-0 w-24">
                            {s.k}
                          </span>
                          <span className="text-sm font-medium text-[#66666E]">{s.full}</span>
                        </div>
                        <p className="mt-3 text-sm text-[#121214] font-light">{s.what}</p>
                        <p className="mt-2.5 text-xs text-[#66666E] leading-relaxed max-w-xl">{s.why}</p>
                        <p className="mt-2.5 text-xs text-[#66666E] leading-relaxed max-w-xl">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-violet-700 mr-2">
                            How Rankly approaches it
                          </span>
                          {s.approach}
                        </p>
                        {i < SURFACES.length - 1 && (
                          <span aria-hidden="true" className="block mt-6">
                            <SpectralFlowLine />
                          </span>
                        )}
                      </div>
                    </Reveal>
                  ))}
                </div>
              </div>

              {/* Intelligence map visualization */}
              <Reveal delay={0.08} className="lg:col-span-5 lg:sticky lg:top-16 order-1 lg:order-2">
                <div className="border border-[#EFEFEA] bg-white p-6 sm:p-8 relative overflow-hidden">
                  <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-60" />
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4] block mb-4">
                    The visibility map
                  </span>
                  <AuthIntelligenceGraph />
                </div>
              </Reveal>
            </div>
          </section>

          {/* ─── HOW RANKLY THINKS ─── */}
          <section className="py-14 sm:py-28 border-b border-[#EFEFEA] max-w-3xl">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              How Rankly thinks
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-[1.15]">
              Scores should <SpectralEnding>explain themselves.</SpectralEnding>
            </h2>
            <div className="mt-6 space-y-5 text-sm sm:text-base text-[#66666E] leading-relaxed">
              <p>
                Rankly combines deterministic website checks with carefully scoped AI analysis
                to produce explainable findings. Every check maps to something actually present
                — or missing — on your page: a status code, a tag, a structure, a signal.
              </p>
              <p>
                The AI layer&apos;s job is to explain why a finding matters and how to fix it — never
                to invent results or soften them.
              </p>
              <p className="text-[#121214] font-medium">
                A good score should be earned, not automatically given.
              </p>
            </div>
          </section>

          {/* ─── WHO CREATED RANKLY ─── */}
          <section className="py-14 sm:py-24 border-b border-[#EFEFEA] max-w-3xl">
            <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
              Who created Rankly
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-light tracking-tight">
              Built by a person, <SpectralEnding>not a committee.</SpectralEnding>
            </h2>
            <p className="mt-6 text-sm sm:text-base text-[#66666E] leading-relaxed">
              Rankly is designed and maintained by{" "}
              <a
                href="https://yashshinde.is-a.dev"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#121214] underline underline-offset-4 decoration-[#D4D4D0] hover:decoration-[#121214] transition-colors"
              >
                Yash Shinde
              </a>{" "}
              as part of Nyxen — an independent product studio. That means fast decisions,
              direct accountability, and a roadmap shaped by the people actually using it.
            </p>
          </section>

          {/* ─── ABOUT NYXEN ─── */}
          <section className="py-14 sm:py-24 border-b border-[#EFEFEA]">
            <div className="border border-[#EFEFEA] bg-white p-6 sm:p-10 relative overflow-hidden">
              <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-50" />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                <div className="space-y-4 min-w-0">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] block">
                    What is Nyxen?
                  </span>
                  <div className="flex items-center gap-3">
                    <RanklyLogo height={14} />
                    <span className="text-[#D4D4D0]" aria-hidden="true">×</span>
                    <span className="font-mono text-sm font-semibold uppercase tracking-widest">Nyxen</span>
                  </div>
                  <p className="text-xs text-[#66666E] leading-relaxed max-w-md">
                    Nyxen is the product ecosystem behind Rankly — an independent studio
                    building useful digital products for the modern web. Focused tools,
                    practical problems, no bloat.
                  </p>
                  <a
                    href="https://nyxen.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center gap-1.5 bg-[#121214] text-white px-5 py-2.5 text-xs font-medium hover:bg-black transition-colors w-fit"
                  >
                    <span>Visit Nyxen</span>
                    <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                  </a>
                </div>

                {/* Stay connected */}
                <div className="lg:border-l lg:border-[#EFEFEA] lg:pl-10 space-y-4">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] block">
                    Stay connected
                  </span>
                  <div className="flex items-center gap-2">
                    {NYXEN_SOCIALS.map(({ href, label, Icon }) => (
                      <a
                        key={href}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={label}
                        className="flex h-10 w-10 items-center justify-center border border-[#EFEFEA] bg-white text-[#8C8C94] hover:text-[#121214] hover:border-[#D4D4D0] transition-colors"
                      >
                        <Icon />
                      </a>
                    ))}
                  </div>
                  <div className="space-y-2 pt-2 text-xs">
                    <Link href="/contact" className="inline-flex items-center gap-2 text-[#66666E] hover:text-[#121214] transition-colors">
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" /> General contact
                    </Link>
                    <Link href="/contact?category=issue" className="block pl-5 text-[#66666E] hover:text-[#121214] transition-colors">
                      Report an issue
                    </Link>
                    <a
                      href="https://thankyouverymuch.io/nyxen"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-[#66666E] hover:text-[#121214] transition-colors"
                      aria-label="Support Rankly (opens in a new tab)"
                    >
                      <HeartSupportIcon className="h-3.5 w-3.5 text-rose-500" /> Support Rankly
                    </a>
                  </div>
                </div>
              </div>

              {/* More from Nyxen */}
              <div className="mt-10 pt-8 border-t border-[#EFEFEA]">
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] block mb-4">
                  More from Nyxen
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
                  {PRODUCTS.map((p) => (
                    <a
                      key={p.href}
                      href={p.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group border border-[#EFEFEA] p-4 hover:border-[#C9C9C4] transition-colors"
                      aria-label={`${p.title} by Nyxen (opens in a new tab)`}
                    >
                      <span className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-[#121214]">{p.title}</span>
                        <ArrowUpRight className="h-3 w-3 text-[#B9B9B4] group-hover:text-[#121214] transition-colors" aria-hidden="true" />
                      </span>
                      <span className="block text-[11px] text-[#66666E] mt-1.5 leading-relaxed">{p.desc}</span>
                    </a>
                  ))}
                  <a
                    href="https://nyxen.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group border border-dashed border-[#D4D4D0] p-4 flex items-center gap-2 text-xs text-[#66666E] hover:border-[#B9B9B4] hover:text-[#121214] transition-colors"
                  >
                    <span>Explore all of Nyxen</span>
                    <ArrowUpRight className="h-3 w-3 ml-auto" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* ─── CTA ─── */}
          <section className="py-16 sm:py-20 text-center">
            <Reveal>
              <p className="text-sm text-[#66666E] max-w-md mx-auto">
                Curious what your website looks like to the systems deciding your visibility?
              </p>
              <Link
                href="/"
                className="group mt-6 inline-flex items-center gap-1.5 bg-[#121214] text-white px-5 py-2.5 text-xs font-medium hover:bg-black transition-colors"
              >
                <span>Analyze a website</span>
                <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </Reveal>
          </section>
        </main>
      </div>

      <Footer />
    </div>
  );
}
