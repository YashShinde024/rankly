"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Eye, Globe, Lock, Mail, ScrollText, ServerCog, Sparkles, ShieldCheck, XCircle, Cookie, Megaphone } from "lucide-react";
import { CookieSettingsButton } from "@/components/cookie-consent/cookie-settings-button";
import { AiAccent } from "@/components/ui/ai-accent";
import { SpectralEnding } from "@/components/ui/spectral-ending";

const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "";

type Tab = "privacy" | "terms" | "cookies" | "advertising";

interface LegalSection {
  id: string;
  title: string;
  icon: React.ReactNode;
  body: React.ReactNode;
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-[#66666E] leading-relaxed">{children}</p>;
}

function L({ children }: { children: React.ReactNode }) {
  return (
    <ul className="space-y-2">
      {React.Children.map(children, (child) => (
        <li className="flex gap-2.5 text-sm text-[#66666E] leading-relaxed">
          <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[#D4D4D0]" aria-hidden="true" />
          <span>{child}</span>
        </li>
      ))}
    </ul>
  );
}

/* ─────────────── Privacy: at-a-glance grid ─────────────── */

const GLANCE = [
  { k: "ACCOUNT DATA", v: "Email · authentication · nickname" },
  { k: "WEBSITE DATA", v: "Public website information required for analysis" },
  { k: "REPORT DATA", v: "Scores · findings · recommendations" },
  { k: "TEMPORARY DATA", v: "Guest reports may expire after 7 days" },
];

function PrivacyGlance() {
  return (
    <div className="border border-[#EFEFEA] bg-white relative overflow-hidden">
      <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-60" />
      <div className="p-6 sm:p-8">
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#121214] block mb-5">
          Privacy at a glance
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-[#EFEFEA] border border-[#EFEFEA]">
          {GLANCE.map((g) => (
            <div key={g.k} className="bg-white p-4">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[#121214] block">
                {g.k}
              </span>
              <span className="block text-[11px] text-[#66666E] mt-1 leading-relaxed">{g.v}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[11px] text-[#8C8C94]">
          A quick orientation — the detailed sections below explain each category.
        </p>
      </div>
    </div>
  );
}

/* ─────────────── Privacy: interactive timeline ─────────────── */

const TIMELINE = [
  {
    step: "01",
    title: "You create an account",
    detail:
      "Google sign-in or email/password via Firebase Authentication. Email/password accounts verify their address. We store your email, display name, and profile photo URL.",
  },
  {
    step: "02",
    title: "You submit a website",
    detail:
      "You provide a URL. We store that URL so the analysis can be attributed to a report you can revisit.",
  },
  {
    step: "03",
    title: "Rankly analyzes accessible signals",
    detail:
      "Read-only fetches of publicly available resources — page HTML, metadata, structure, robots.txt, sitemaps. Nothing is injected; no credentials are requested.",
  },
  {
    step: "04",
    title: "A report is stored",
    detail:
      "Scores, findings, and recommendations are saved so the report survives refreshes and direct links. Guest reports expire after seven days; authenticated reports persist per policy.",
  },
  {
    step: "05",
    title: "You can access your report",
    detail:
      "Open it by link, from My Reports when signed in, or find it in the public Index if visibility is public.",
  },
];

function PrivacyTimeline() {
  const [openStep, setOpenStep] = useState<string | null>("01");
  return (
    <div>
      <h3 className="text-lg sm:text-xl font-light tracking-tight text-[#121214] mb-6">
        What happens when you use Rankly?
      </h3>
      <div className="border-t border-[#EFEFEA]">
        {TIMELINE.map((t) => {
          const open = openStep === t.step;
          return (
            <div key={t.step} className="border-b border-[#EFEFEA]">
              <button
                type="button"
                onClick={() => setOpenStep(open ? null : t.step)}
                aria-expanded={open}
                className="w-full flex items-center gap-5 py-5 text-left cursor-pointer group min-h-[52px]"
              >
                <span
                  className={`font-mono text-xs transition-colors ${
                    open ? "text-violet-700 font-semibold" : "text-[#B9B9B4]"
                  }`}
                >
                  {t.step}
                </span>
                <span
                  className={`flex-1 text-sm transition-colors ${
                    open ? "text-[#121214] font-medium" : "text-[#66666E] group-hover:text-[#121214]"
                  }`}
                >
                  {t.title.toUpperCase()}
                </span>
                <span
                  aria-hidden="true"
                  className={`font-mono text-xs transition-transform ${
                    open ? "rotate-45 text-violet-700" : "text-[#C9C9C4]"
                  }`}
                >
                  +
                </span>
              </button>
              {open && (
                <p className="pb-5 pl-10 pr-2 -mt-1 text-xs text-[#66666E] leading-relaxed max-w-xl">
                  {t.detail}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─────────────── Privacy: data categories accordion ─────────────── */

const DATA_CATEGORIES = [
  {
    k: "Account information",
    d: "Email address, display name or nickname, profile photo URL (when signing in with Google), authentication provider, and timestamps. Authentication itself is handled by Firebase — Rankly never sees or stores your password.",
  },
  {
    k: "Authentication",
    d: "Sign-in is handled entirely by Firebase Authentication using Google or email/password. Email/password accounts verify their address before gaining full access. Rankly receives only a verified identity token during requests.",
  },
  {
    k: "Website information",
    d: "Publicly accessible information required for analysis: page HTML, metadata, headings, structured data, robots.txt, sitemap.xml, and related public resources. Retrieved read-only, without credentials or injected scripts.",
  },
  {
    k: "Report information",
    d: "Scores, findings, recommendations, and the analyzed URL — stored as structured JSON in Firestore. Raw page HTML and credentials are never stored.",
  },
  {
    k: "Contact information",
    d: "If you use the contact form: the name, email, reason, and message you submit, used solely to respond to you.",
  },
];

function DataCategoriesAccordion() {
  const [openKey, setOpenKey] = useState<string | null>(null);
  return (
    <div>
      <h3 className="text-lg sm:text-xl font-light tracking-tight text-[#121214] mb-6">
        Data categories
      </h3>
      <div className="border-t border-[#EFEFEA]">
        {DATA_CATEGORIES.map((cat) => {
          const open = openKey === cat.k;
          return (
            <div key={cat.k} className="border-b border-[#EFEFEA]">
              <details
                open={open}
                onToggle={(e) => {
                  const el = e.currentTarget as HTMLDetailsElement;
                  setOpenKey(el.open ? cat.k : null);
                }}
                className="group"
              >
                <summary className="flex items-center justify-between gap-4 py-4 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden min-h-[48px] group-hover:text-[#121214] text-[#121214] text-sm font-medium transition-colors">
                  {cat.k}
                  <span
                    aria-hidden="true"
                    className={`font-mono text-sm transition-transform ${
                      open ? "rotate-45 text-violet-700" : "text-[#C9C9C4]"
                    }`}
                  >
                    +
                  </span>
                </summary>
                <p className="pb-5 text-xs text-[#66666E] leading-relaxed max-w-xl">{cat.d}</p>
              </details>
            </div>
          );
        })}
      </div>
    </div>
  );
}


const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: "at-a-glance",
    title: "At a glance",
    icon: <Eye className="h-3.5 w-3.5" />,
    body: <PrivacyGlance />,
  },
  {
    id: "how-you-use-rankly",
    title: "What happens when you use Rankly",
    icon: <ServerCog className="h-3.5 w-3.5" />,
    body: <PrivacyTimeline />,
  },
  {
    id: "data-categories",
    title: "Data categories",
    icon: <Lock className="h-3.5 w-3.5" />,
    body: <DataCategoriesAccordion />,
  },

  {
    id: "overview",
    title: "Overview",
    icon: <Eye className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Rankly analyzes publicly accessible web pages and produces search &amp; AI-visibility
          reports. This policy explains what we collect, why, how long we keep it, and the choices
          you have. Rankly works for guests (one free analysis, no signup required) and for
          optional registered accounts powered by Google Firebase Authentication.
        </P>
      </>
    ),
  },
  {
    id: "what-we-collect",
    title: "What we collect",
    icon: <ServerCog className="h-3.5 w-3.5" />,
    body: (
      <L>
        <>The URL you submit for analysis, plus a normalized reference ID for the resulting report.</>
        <>Publicly available content from the submitted page: HTML metadata, headings, link structure, robots.txt, sitemap.xml, and server response headers.</>
        <>A coarse client IP address used exclusively for rate limiting and abuse prevention. It is not linked to your browsing activity and is never sold or shared.</>
        <>If you create an account: your email address, display name/nickname, and profile photo URL (when signing in with Google). Authentication is handled by Firebase Authentication — Rankly never sees or stores your password.</>
        <>Onboarding preferences (nickname, website type, analysis focus) stored in your browser&apos;s localStorage, and — when you are signed in — as part of your profile and reports in Firestore.</>
      </L>
    ),
  },
  {
    id: "ai-processing",
    title: "AI processing (Gemini)",
    icon: <Sparkles className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Report synthesis uses Google Gemini. Only aggregated, de-identified analysis signals
          (category scores, check outcomes, page-type classification) are sent to the AI layer —
          never your IP address, onboarding answers, or any credentials.
        </P>
        <div className="mt-3">
          <AiAccent variant="edge">
            <p className="text-xs text-[#66666E] py-1 pr-2">
              If Gemini is unavailable, Rankly transparently falls back to deterministic,
              rules-based recommendations. The report always states which mode produced it.
            </p>
          </AiAccent>
        </div>
      </>
    ),
  },
  {
    id: "storage-retention",
    title: "Storage & retention",
    icon: <Lock className="h-3.5 w-3.5" />,
    body: (
      <L>
        <>Audit reports are stored as lightweight JSON (scores, findings, metadata — never raw page HTML).</>
        <><strong>Guest reports</strong> are temporary: they are treated as expired after seven days and may be physically deleted asynchronously afterward.</>
        <><strong>Authenticated reports</strong> are stored in Firestore under your account and remain available in your workspace unless a future retention policy changes this.</>
        <>The public index keeps a maximum of the 500 most recent audits; older records are removed first.</>
        <>A domain can only be re-audited every 7 days; cooldown records carry a matching 7-day window.</>
        <>We use a small number of browser cookies/localStorage entries strictly for product function: your onboarding state, a signed identifier that ties your one free guest analysis to this browser, and your session when signed in.</>
        <><strong>Advertising &amp; Third-Party Services:</strong> To support Rankly&apos;s free website analysis tools, we display advertisements on selected public pages via Adsterra and its delivery network (bicea.org). Adsterra and its advertising partners may use cookies, device identifiers, and similar technologies to serve advertisements based on your visits to this and other websites. These third-party requests may collect technical connection data (including IP address, browser user-agent, and general geolocation). You can control or opt out of personalized advertising through your browser settings or industry opt-out mechanisms.</>
        <>No analytics service is currently enabled.</>
      </L>
    ),
  },
  {
    id: "public-reports",
    title: "Public reports & visibility",
    icon: <Eye className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Reports are public by default: anyone with the report reference can view them, and recent
          reports may appear in the public Index. Do not submit URLs whose analysis you
          wouldn&apos;t want visible. Report data contains only information already exposed
          publicly by the target website itself. Private, owner-only reports are part of our data
          model and can only be opened by the authenticated account that created them.
        </P>
      </>
    ),
  },
  {
    id: "your-rights",
    title: "Your rights & contact",
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          If you have an account you can sign out at any time, and request deletion of your
          profile and associated reports. Guests can clear all local data from their browser
          settings. To request removal of a specific audit report, or to ask anything about this
          policy, contact us and we will action reasonable requests promptly.
        </P>
        <p className="text-sm text-[#121214] pt-2">
          Contact:{" "}
          <a href="https://yashshinde.is-a.dev" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 decoration-[#D4D4D0] hover:decoration-[#121214] transition-colors">
            Yash Shinde · Nyxen
          </a>
        </p>
      </>
    ),
  },
];

const TERMS_SECTIONS: LegalSection[] = [
  {
    id: "about-rankly",
    title: "About Rankly",
    icon: <Sparkles className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Rankly is a website intelligence platform that analyzes publicly accessible
          website signals across three areas: search engine optimization (SEO), answer
          engine optimization (AEO), and generative engine optimization (GEO).
        </P>
        <P>
          Rankly provides analysis, findings, and recommendations to help you understand
          how your website may be read by search engines, answer engines, and AI systems.
          Rankly does not control third-party platforms and cannot guarantee search
          rankings, AI visibility, traffic, indexing, citations, or placement on any
          external service.
        </P>
      </>
    ),
  },
  {
    id: "eligibility-accounts",
    title: "Eligibility & accounts",
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Some Rankly features require a free account. You can sign in with Google or with
          an email address and password through Firebase Authentication. Email/password
          accounts must verify their email address before gaining full product access,
          and verification emails can be resent from the product.
        </P>
        <L>
          <>Keep your account information accurate and up to date.</>
          <>Safeguard your credentials — you are responsible for activity under your account.</>
          <>Reports created while browsing as a guest may be linked to your account when you register from the same browser.</>
        </L>
      </>
    ),
  },
  {
    id: "website-analysis",
    title: "Website analysis",
    icon: <ServerCog className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          When you submit a website, Rankly may retrieve publicly accessible resources
          necessary to perform the analysis — for example HTML, metadata, headings,
          structured data, robots.txt, sitemap.xml, and other publicly available related
          resources.
        </P>
        <L>
          <>Only submit websites you are authorized to analyze where such authorization is required.</>
          <>Rankly applies technical safeguards (including SSRF protections) but does not guarantee that every website can be fetched or analyzed successfully.</>
        </L>
      </>
    ),
  },
  {
    id: "reports-scores",
    title: "Reports & scores",
    icon: <Eye className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Reports and scores are generated from detected signals and Rankly&apos;s analysis
          rules. They are informational.
        </P>
        <P>A score does not guarantee improved rankings, higher traffic, search placement, AI citations, inclusion in answer engines, or visibility in any third-party system.</P>
        <P>
          Results can change as websites change and as search and AI systems evolve.
        </P>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
    body: (
      <L>
        <>Do not use Rankly to attack, disrupt, or overload websites or infrastructure.</>
        <>Do not bypass access controls or probe private or internal networks.</>
        <>Do not abuse Rankly&apos;s own infrastructure or attempt to circumvent rate limits or security controls.</>
        <>Do not submit malicious requests or use the Service for unlawful activity.</>
      </L>
    ),
  },
  {
    id: "rate-limits-fair-use",
    title: "Rate limits & fair use",
    icon: <ServerCog className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          To keep the Service fast and available for everyone, Rankly enforces fair-use
          limits. These currently include one free guest analysis per browser, a cooldown
          before the same canonical domain can be re-analyzed, request limits, and
          anti-abuse protections.
        </P>
        <P>
          These limits may change over time to protect service availability. We describe
          them at a level that helps you understand the rules without exposing details
          that would make abuse easier.
        </P>
      </>
    ),
  },
  {
    id: "user-content-website-data",
    title: "User content & website data",
    icon: <Lock className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Two kinds of information flow through Rankly: information you provide directly
          (such as your account details and onboarding preferences) and publicly
          accessible website information Rankly retrieves in order to perform an analysis.
        </P>
        <P>
          Rankly does not claim ownership of your websites or their content. You remain
          responsible for having the rights necessary to submit or analyze any website.
        </P>
      </>
    ),
  },
  {
    id: "storage-retention",
    title: "Storage & retention",
    icon: <Lock className="h-3.5 w-3.5" />,
    body: (
      <>
        <L>
          <>Account information may be stored in Firebase services on your behalf.</>
          <>Reports may be stored in Firestore so they survive refreshes, new browsers, and deployments.</>
          <>Guest reports are treated as expired after seven days and may be physically deleted asynchronously afterward.</>
          <>Authenticated reports are retained according to the current product policy.</>
        </L>
        <div className="mt-4 border border-[#EFEFEA] bg-[#FCFCFA] p-4 flex items-start gap-3">
          <span aria-hidden="true" className="font-mono text-[10px] uppercase tracking-wider text-violet-700 shrink-0 pt-0.5">
            Temporary
          </span>
          <p className="text-xs text-[#66666E] leading-relaxed">
            Guest reports are treated as expired after approximately seven days and may be
            physically deleted asynchronously afterward.
          </p>
        </div>
      </>
    ),
  },
  {
    id: "third-party-services",
    title: "Third-party services",
    icon: <Globe className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Rankly relies on third-party services to operate, including Firebase
          (authentication and data storage), Google (sign-in), Vercel (hosting), Google
          Gemini (explanation and prioritization of verified findings), and an email
          delivery provider where contact email is configured.
        </P>
        <P>These services are governed by their own terms and policies.</P>
      </>
    ),
  },
  {
    id: "intellectual-property",
    title: "Intellectual property",
    icon: <Lock className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Rankly&apos;s branding, software, interface, and original materials remain the
          property of Rankly and Nyxen or their respective owners. You retain all rights
          to the content you own.
        </P>
        <P>
          Submitting a URL grants Rankly a limited license to fetch, parse, and display a
          derived analysis of the public page within reports. Analyzing a website does not
          transfer ownership of that website or its content.
        </P>
      </>
    ),
  },
  {
    id: "accuracy-limitations",
    title: "Accuracy & limitations",
    icon: <Eye className="h-3.5 w-3.5" />,
    body: (
      <L>
        <>Rankly can only analyze the signals available to it — some websites cannot be fully analyzed.</>
        <>Websites change over time, so findings may become out of date.</>
        <>Search engines and AI systems change how they interpret websites, and may interpret the same page differently from one another.</>
        <>Recommendations are informational guidance, not directives.</>
      </L>
    ),
  },
  {
    id: "availability-changes",
    title: "Availability & changes",
    icon: <ServerCog className="h-3.5 w-3.5" />,
    body: (
      <P>
        Rankly may add, change, or remove features over time. Availability may vary, and
        maintenance may temporarily affect access. These Terms may be updated; the
        revision date at the top of this page reflects the current version, and continued
        use after an update constitutes acceptance of the revised Terms.
      </P>
    ),
  },
  {
    id: "termination",
    title: "Termination",
    icon: <ScrollText className="h-3.5 w-3.5" />,
    body: (
      <P>
        We may suspend or terminate access to the Service for abuse, security violations,
        prohibited use, unlawful activity, or material breach of these Terms.
      </P>
    ),
  },
  {
    id: "disclaimer",
    title: "Disclaimer",
    icon: <ScrollText className="h-3.5 w-3.5" />,
    body: (
      <P>
        The Service is provided on an informational basis, &quot;as is&quot;, without
        warranties of any kind. Rankly does not guarantee rankings, traffic, indexing,
        conversions, AI visibility, citations, search positions, or any business outcome.
      </P>
    ),
  },
  {
    id: "limitation-liability",
    title: "Limitation of liability",
    icon: <ScrollText className="h-3.5 w-3.5" />,
    body: (
      <P>
        Analysis depends on third-party websites, crawlers, and AI providers whose
        behavior may change without notice. To the maximum extent permitted by law,
        Rankly and Nyxen are not liable for indirect, incidental, or consequential
        damages arising from use of the Service, including decisions made based on report
        contents.
      </P>
    ),
  },
  {
    id: "contact-terms",
    title: "Contact",
    icon: <Mail className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>Questions about these Terms? Contact Rankly.</P>
        <p className="text-sm text-[#121214] pt-1">
          Rankly — a product by{" "}
          <a href="https://nyxen.in" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:decoration-violet-600">
            Nyxen
          </a>{" "}
          (
          <a href="https://nyxen.in" target="_blank" rel="noopener noreferrer" className="font-mono text-xs underline underline-offset-2">
            nyxen.in
          </a>
          )
        </p>
        {SUPPORT_EMAIL ? (
          <p className="text-sm text-[#66666E] pt-1">
            Email:{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="underline underline-offset-2 font-mono text-xs">
              {SUPPORT_EMAIL}
            </a>
          </p>
        ) : (
          <p className="text-xs text-[#8C8C94] pt-1">
            Prefer the form? Reach us via the{" "}
            <Link href="/contact" className="underline underline-offset-2 hover:text-[#121214]">
              Contact page
            </Link>
            .
          </p>
        )}
      </>
    ),
  },
];


/* ─────────────── Cookies Sections ─────────────── */

const COOKIE_SECTIONS: LegalSection[] = [
  {
    id: "cookies-overview",
    title: "Cookies and Local Storage Overview",
    icon: <Cookie className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Rankly uses first-party cookies and modern browser storage technologies (such as localStorage)
          to ensure essential service security, preserve your verified session state, remember your
          interface preferences, and maintain your consent choices.
        </P>
        <P>
          We believe in strict data minimization: we do not set unnecessary tracking cookies, we do not
          sell your personal data, and we provide immediate granular control over optional cookie categories
          at any time via our Cookie Settings modal.
        </P>
        <div className="mt-4">
          <CookieSettingsButton className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#EFEFEA] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors" />
        </div>
      </>
    ),
  },
  {
    id: "cookie-categories",
    title: "Cookie Categories and Lifespans",
    icon: <Lock className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>We group cookies and client storage mechanisms into four distinct tiers:</P>
        <div className="space-y-4 pt-2">
          <div className="border border-[#EFEFEA] bg-white p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-[#121214]">1. Strictly Essential (Always Active)</span>
              <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 border border-emerald-200">Required</span>
            </div>
            <p className="text-xs text-[#66666E] leading-relaxed">
              Required for the fundamental security and operation of the website. Includes session authentication tokens,
              CSRF protection, Content Security Policy nonces, and your consent choice record (<code>rankly_cookie_consent</code>, 365-day lifespan).
              These cookies cannot be disabled.
            </p>
          </div>

          <div className="border border-[#EFEFEA] bg-white p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-[#121214]">2. Functional and Preferences</span>
              <span className="font-mono text-[10px] text-[#66666E] bg-[#F6F6F4] px-2 py-0.5 border border-[#EFEFEA]">Optional</span>
            </div>
            <p className="text-xs text-[#66666E] leading-relaxed">
              Remembers your interface selections, active report view filters, compact table density preferences,
              and accessibility settings across your browsing sessions.
            </p>
          </div>

          <div className="border border-[#EFEFEA] bg-white p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-[#121214]">3. Privacy-Conscious Analytics</span>
              <span className="font-mono text-[10px] text-[#66666E] bg-[#F6F6F4] px-2 py-0.5 border border-[#EFEFEA]">Optional</span>
            </div>
            <p className="text-xs text-[#66666E] leading-relaxed">
              Collects aggregated, anonymous usage statistics to help us detect analyzer performance bottlenecks,
              unhandled crawl exceptions, and platform reliability issues. No cross-site profiling or tracking across
              external domains is conducted.
            </p>
          </div>

          <div className="border border-[#EFEFEA] bg-white p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-[#121214]">4. Advertising and Personalization</span>
              <span className="font-mono text-[10px] text-[#66666E] bg-[#F6F6F4] px-2 py-0.5 border border-[#EFEFEA]">Optional</span>
            </div>
            <p className="text-xs text-[#66666E] leading-relaxed">
              Rankly is a free platform sustained by advertising partners (including Adsterra / bicea.org).
              When this category is enabled, partners may use anonymized identifiers to tailor relevant advertisements.
              When disabled, advertisements remain visible but are served strictly in non-personalized mode (<code>npa=1</code>).
            </p>
          </div>
        </div>
      </>
    ),
  },
  {
    id: "managing-cookies",
    title: "Managing and Revoking Consent",
    icon: <Globe className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          You have full control over your cookie settings. You may update or withdraw your consent at any time
          by clicking the <strong>Cookie Settings</strong> button located in the footer of any page on Rankly,
          or by using the button above.
        </P>
        <P>
          You can also clear cookies directly in your browser settings. If you delete your browser cookies,
          your stored preferences will reset, and Rankly will present the consent banner upon your next visit.
        </P>
      </>
    ),
  },
];

/* ─────────────── Advertising Sections ─────────────── */

const ADVERTISING_SECTIONS: LegalSection[] = [
  {
    id: "ad-supported-model",
    title: "Our Free Ad-Supported Philosophy",
    icon: <Megaphone className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Rankly is built to make deep website intelligence, technical SEO audits, and generative AI search
          optimization diagnostics universally accessible to creators, engineers, and independent builders without
          expensive subscriptions or mandatory paywalls.
        </P>
        <P>
          To maintain high-speed deterministic crawling infrastructure, AI reasoning models, and server capacity
          free of charge, Rankly displays carefully placed advertisements across public discovery pages.
        </P>
      </>
    ),
  },
  {
    id: "ad-partners-networks",
    title: "Advertising Partners and Networks",
    icon: <Globe className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          Rankly partners with verified programmatic advertising networks, primarily Adsterra (served via <code>bicea.org</code>).
          Our engineering team isolates ad units in sandboxed, friendly iframes to protect your page security, prevent DOM
          tampering, and maintain zero Cumulative Layout Shift (CLS).
        </P>
        <P>
          Adsterra scripts run strictly in their designated ad containers. They have no access to your audit data,
          submitted source code, or private authentication tokens.
        </P>
      </>
    ),
  },
  {
    id: "personalization-and-npa",
    title: "Personalization and Non-Personalized Ads (NPA)",
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          When you grant consent for advertising cookies, our partners may use browser characteristics to present
          relevant offers. If you decline optional advertising consent, Rankly immediately switches all ad units
          to <strong>Non-Personalized Ads (NPA)</strong> mode by setting the parameter <code>npa: 1</code>.
        </P>
        <P>
          In NPA mode, ads are selected based solely on general page context rather than personal browsing history
          or cross-site cookies.
        </P>
      </>
    ),
  },
  {
    id: "placement-and-boundaries",
    title: "Placement Policy and Ethical Boundaries",
    icon: <Lock className="h-3.5 w-3.5" />,
    body: (
      <>
        <P>
          We enforce strict boundaries to protect your focus and user experience:
        </P>
        <L>
          <><strong>No ads in input forms:</strong> Advertisements will never overlay or obstruct website submission bars or audit forms.</>
          <><strong>No ads during analysis:</strong> We never show ads, popups, or deceptive countdowns while your website is actively being audited.</>
          <><strong>No ads in private accounts:</strong> Authenticated account management pages, onboarding flows, and security settings are 100% ad-free.</>
          <><strong>Clear disclosure:</strong> Every ad slot features an unambiguous, accessible &quot;ADVERTISEMENT&quot; marker.</>
        </L>
      </>
    ),
  },
];

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "privacy", label: "Privacy Policy", icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  { id: "terms", label: "Terms of Service", icon: <ScrollText className="h-3.5 w-3.5" /> },
  { id: "cookies", label: "Cookie Policy", icon: <Cookie className="h-3.5 w-3.5" /> },
  { id: "advertising", label: "Advertising Info", icon: <Megaphone className="h-3.5 w-3.5" /> },
];

export function LegalPage() {
  const params = useSearchParams();
  const rawTab = params.get("tab");
  const initialTab: Tab = (rawTab === "terms" || rawTab === "cookies" || rawTab === "advertising") ? rawTab : "privacy";
  const [tab, setTab] = useState<Tab>(initialTab);
  const [activeSection, setActiveSection] = useState<string>("");
  const reduce = useReducedMotion();
  const contentRef = useRef<HTMLDivElement>(null);

  const sections =
    tab === "privacy"
      ? PRIVACY_SECTIONS
      : tab === "terms"
      ? TERMS_SECTIONS
      : tab === "cookies"
      ? COOKIE_SECTIONS
      : ADVERTISING_SECTIONS;

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0 });
    }
    // Reset the active tab when the ?tab= query param changes (deep links).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTab(initialTab);
  }, [initialTab]);

  // Track active section for the sticky nav highlight
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: "-20% 0px -70% 0px" }
    );
    for (const section of sections) {
      const el = document.getElementById(section.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [sections]);

  return (
    <main ref={contentRef} className="relative mx-auto max-w-6xl px-6 pb-24">
      {/* Header */}
      <header className="pt-16 pb-10 border-b border-[#EFEFEA]">
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#66666E]">
          <ShieldCheck className="h-3.5 w-3.5 text-violet-600" />
          <span>Rankly / {tab === "privacy" ? "Privacy" : tab === "terms" ? "Terms" : tab === "cookies" ? "Cookies" : "Advertising"}</span>
          <span className="text-[#D4D4D0]">·</span>
          <span>Last updated August 2026</span>
        </div>
        <h1 className="mt-4 text-4xl sm:text-5xl font-light tracking-tight leading-[1.08]">
          {tab === "privacy" ? (
            <>
              Your data, clearly <SpectralEnding>explained.</SpectralEnding>
            </>
          ) : (
            <>
              The rules, made <SpectralEnding>clear.</SpectralEnding>
            </>
          )}
        </h1>
        <p className="mt-4 max-w-xl text-sm sm:text-base text-[#66666E] leading-relaxed">
          {tab === "terms"
            ? "These terms explain how Rankly works, what you can expect from the service, and what we expect from you."
            : "A straightforward explanation of what Rankly collects, why we use it, and how we handle your information."}
        </p>

        {/* Tab switcher */}
        <div className="mt-8 inline-flex border border-[#EFEFEA] bg-white p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative inline-flex items-center gap-2 px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
                tab === t.id ? "text-white" : "text-[#66666E] hover:text-[#121214]"
              }`}
            >
              {tab === t.id && !reduce && (
                <motion.span
                  layoutId="legal-tab-pill"
                  className="absolute inset-0 bg-[#121214]"
                  transition={{ type: "spring", stiffness: 400, damping: 32 }}
                />
              )}
              {tab === t.id && reduce && <span className="absolute inset-0 bg-[#121214]" />}
              <span className="relative flex items-center gap-2">
                {t.icon}
                {t.label}
              </span>
            </button>
          ))}
        </div>
      </header>

      {/* Content + sticky TOC */}
      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-10 pt-10">
        {/* Mobile collapsible contents */}
        <div className="lg:hidden">
          <details className="border border-[#EFEFEA] bg-white open:pb-3 group">
            <summary className="px-4 py-3 cursor-pointer select-none list-none flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[#121214] [&::-webkit-details-marker]:hidden min-h-[44px]">
              <span>Contents</span>
              <span className="text-[#8C8C94] normal-case tracking-normal group-open:hidden">View</span>
              <span className="text-[#8C8C94] normal-case tracking-normal hidden group-open:inline">Hide</span>
            </summary>
            <nav className="px-4 pb-1 pt-1 flex flex-col">
              {sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="py-2.5 min-h-[40px] flex items-center text-xs text-[#66666E] hover:text-[#121214] transition-colors"
                >
                  {section.title}
                </a>
              ))}
            </nav>
          </details>
        </div>

        {/* Sticky table of contents (desktop) */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8C8C94] block mb-3">
              On this page
            </span>
            {sections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className={`block px-2.5 py-1.5 text-xs border-l-2 transition-all ${
                  activeSection === section.id
                    ? "border-[#121214] text-[#121214] font-medium bg-[#F4F4F0]"
                    : "border-transparent text-[#66666E] hover:text-[#121214] hover:border-[#D4D4D0]"
                }`}
              >
                {section.title}
              </a>
            ))}
            <Link
              href="/"
              className="mt-6 flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-violet-700 font-medium group"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Run an audit</span>
              <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </aside>

        {/* Sections */}
        <div>
          {/* At a glance — Terms quick summary (the full Terms govern) */}
          {tab === "terms" && (
            <div className="mb-12 border border-[#EFEFEA] bg-white relative overflow-hidden">
              <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-60" />
              <div className="p-6 sm:p-8">
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#121214] block">
                  At a glance
                </span>
                <p className="mt-1.5 text-[11px] text-[#8C8C94]">
                  A quick summary — the full Terms below govern.
                </p>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-8">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 block mb-3">
                      You can use Rankly to
                    </span>
                    <ul className="space-y-2.5">
                      {[
                        "Analyze websites you are authorized to analyze",
                        "Review SEO, AEO, and GEO-related findings",
                        "Create and manage your Rankly account",
                        "Store reports associated with your account",
                      ].map((t) => (
                        <li key={t} className="flex items-start gap-2.5 text-xs text-[#66666E] leading-relaxed">
                          <Check className="h-3.5 w-3.5 mt-px shrink-0 text-emerald-700" strokeWidth={2.5} aria-hidden="true" />
                          {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-rose-700 block mb-3">
                      You should not
                    </span>
                    <ul className="space-y-2.5">
                      {[
                        "Abuse or overload the service",
                        "Submit websites you do not have permission to analyze where authorization is required",
                        "Attempt to bypass security, rate limits, or access controls",
                        "Use the service for unlawful activity",
                      ].map((t) => (
                        <li key={t} className="flex items-start gap-2.5 text-xs text-[#66666E] leading-relaxed">
                          <XCircle className="h-3.5 w-3.5 mt-px shrink-0 text-rose-500" strokeWidth={2.5} aria-hidden="true" />
                          {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: "easeOut" }}
              className="space-y-12"
            >
              {sections.map((section, i) => (
                <motion.section
                  key={section.id}
                  id={section.id}
                  initial={reduce ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.45, delay: i * 0.04, ease: [0.21, 0.47, 0.32, 0.98] }}
                  className="scroll-mt-24"
                >
                  <div className="flex items-center gap-2.5 mb-3">
                    <span className="inline-flex items-center justify-center h-7 w-7 border border-[#EFEFEA] bg-white text-[#121214]">
                      {section.icon}
                    </span>
                    <h2 className="text-lg sm:text-xl font-light tracking-tight text-[#121214]">
                      {section.title}
                    </h2>
                    <span className="ml-auto font-mono text-[10px] text-[#9E9EA4]">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <div className="pl-0 sm:pl-9 space-y-3 border-l-0 sm:border-l sm:border-[#EFEFEA] sm:pl-6">
                    {section.body}
                  </div>
                </motion.section>
              ))}

              {/* Footer note */}
              <div className="border-t border-[#EFEFEA] pt-6">
                <p className="text-[11px] font-mono text-[#8C8C94] leading-relaxed">
                  Questions about this document? Reach out via{" "}
                  <a href="https://nyxen.in" target="_blank" rel="noopener noreferrer" className="text-[#121214] underline underline-offset-2">
                    nyxen.in
                  </a>
                  . These documents apply to all Rankly deployments including vercel-hosted
                  production environments.
                </p>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </main>
  );
}
