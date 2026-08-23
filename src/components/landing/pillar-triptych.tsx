import Link from "next/link";
import { ArrowRight } from "lucide-react";

/**
 * SEO / AEO / GEO pillar triptych — the three discovery systems Rankly
 * measures, shown as one connected system rather than a dictionary entry.
 * Static server-rendered content; the connector carries a single slow
 * spectral pulse (hidden under reduced motion).
 */
const PILLARS = [
  {
    id: "seo",
    tag: "Pillar 01",
    name: "SEO",
    headline: "Search visibility",
    copy: "Technical readiness and the fundamentals search engines reward: crawlability, metadata, structure, speed.",
    points: ["Crawl & indexing health", "Metadata & headings", "Performance signals"],
  },
  {
    id: "aeo",
    tag: "Pillar 02",
    name: "AEO",
    headline: "Answer readiness",
    copy: "How easily answer engines can extract complete, accurate responses from your pages.",
    points: ["Question-first structure", "Extractable passages", "FAQ & schema alignment"],
  },
  {
    id: "geo",
    tag: "Pillar 03",
    name: "GEO",
    headline: "AI discoverability",
    copy: "Whether generative systems can understand your entities, context, and cite you correctly.",
    points: ["Entity clarity", "Self-contained claims", "Attribution readiness"],
  },
];

export function PillarsSection() {
  return (
    <section aria-labelledby="pillars-heading" className="border-b border-[#EFEFEA]">
      <div className="mx-auto max-w-6xl px-6 py-16 sm:py-24">
        <div className="max-w-2xl">
          <span className="font-mono text-xs uppercase tracking-widest text-[#66666E]">
            Three discovery systems
          </span>
          <h2 id="pillars-heading" className="mt-3 text-3xl sm:text-4xl font-light tracking-tight leading-tight text-balance">
            One website. Three audiences{" "}
            {/* Spectral accent reserved for the section's key phrase */}
            <span className="spectral-text-static">to satisfy.</span>
          </h2>
          <p className="mt-4 text-sm sm:text-base text-[#66666E] leading-relaxed">
            Rankly scores all three pillars independently, then shows how they
            reinforce — or undermine — each other.
          </p>
        </div>

        <div className="mt-12 grid gap-px bg-[#EFEFEA] border border-[#EFEFEA] sm:grid-cols-3">
          {PILLARS.map((p) => (
            <article key={p.id} className="bg-white p-6 sm:p-8 flex flex-col">
              <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4]">
                {p.tag}
              </span>
              <h3 className="mt-2 text-xl font-light tracking-tight text-[#121214]">
                {p.name}
                <span className="block text-xs font-mono text-[#66666E] mt-0.5">{p.headline}</span>
              </h3>
              <p className="mt-3 text-sm text-[#66666E] leading-relaxed flex-1">{p.copy}</p>
              <ul className="mt-5 space-y-1.5">
                {p.points.map((pt) => (
                  <li key={pt} className="flex items-center gap-2 text-xs text-[#3B3B40]">
                    <span aria-hidden="true" className="h-1 w-1 rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-pink-500 shrink-0" />
                    {pt}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <div className="mt-6">
          <Link
            href="/resources"
            className="group inline-flex items-center gap-1.5 text-xs font-medium text-[#121214] hover:text-[#2563EB] transition-colors"
          >
            Free checklists for every pillar
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
