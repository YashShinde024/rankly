"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Check, Globe } from "lucide-react";
import { AuditHeroPreview } from "./audit-hero-preview";
import { AuthGateModal } from "@/components/auth/auth-gate-modal";
import {
  AnalyzeProgressModal,
  type AnalyzeStage,
  type ReusedReportInfo,
  type CooldownReportInfo,
  type FinalizeReportInfo,
} from "@/components/analyzer/analyze-progress-modal";
import { useAuth } from "@/components/auth/auth-provider";
import { authenticatedFetch } from "@/lib/firebase/api";
import { cacheAuditReport } from "@/lib/client/audit-cache";
import { buildRateLimitMessage } from "@/lib/client/rate-limit-messages";
import { SpectralEnding } from "@/components/ui/spectral-ending";

export function HeroSection() {
  const [url, setUrl] = useState("");
  const [activeStep, setActiveStep] = useState<AnalyzeStage | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Set<AnalyzeStage>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [cooldownInfo, setCooldownInfo] = useState<CooldownReportInfo | null>(null);
  /** Same-domain reuse — a successful read, NEVER an error or a new crawl. */
  const [reusedInfo, setReusedInfo] = useState<ReusedReportInfo | null>(null);
  /** Recoverable guest-finalization state: report persisted, status unconfirmed. */
  const [finalizeInfo, setFinalizeInfo] = useState<FinalizeReportInfo | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [gateHostname, setGateHostname] = useState<string | null>(null);
  const router = useRouter();
  const { user, loading: authLoading, profile, profileLoading } = useAuth();
  /**
   * Single-flight submission latch. React state (`activeStep`) disables the
   * button only AFTER a re-render — two clicks/Enter presses in the same tick
   * can both pass the state guard. This ref is read+set synchronously, so a
   * rapid double-click / Enter+click / double "Analyze" press produces exactly
   * ONE POST. It releases when the flow settles (navigation fired, error
   * rendered, or the modal was closed).
   */
  const submissionInFlightRef = useRef(false);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeStep !== null) return;
    if (submissionInFlightRef.current) return;
    setError(null);
    setCooldownInfo(null);
    setReusedInfo(null);
    setFinalizeInfo(null);

    const inputUrl = url.trim();
    if (!inputUrl) {
      setError("Enter a valid public website URL.");
      return;
    }

    if (!inputUrl.includes(".") || inputUrl.length < 4) {
      setError("That doesn't look like a valid website URL.");
      return;
    }

    // Do not choose guest versus authenticated submission until Firebase has
    // restored the initial session. A request sent during hydration would be
    // anonymous and could create a guest report for an already signed-in user.
    if (authLoading || (user && profileLoading)) {
      setError("Rankly is restoring your workspace. Please try again in a moment.");
      return;
    }

    // ── Flow: guests analyze immediately (ONE free audit, server-authoritative).
    // Authentication only gates the SECOND analysis (403 → AuthGateModal).
    // Deactivated accounts are routed to the recovery state before anything
    // else (server-managed status — never a localStorage flag).
    if (!profileLoading && user && profile && profile.accountStatus === "deleting") {
      router.push("/account/deletion-pending");
      return;
    }
    if (!profileLoading && user && profile && profile.accountStatus === "deactivated") {
      router.push("/account/reactivate");
      return;
    }
    if (!profileLoading && user && profile && !profile.onboardingCompleted) {
      router.push("/onboarding");
      return;
    }

    try {
      submissionInFlightRef.current = true;
      setModalOpen(true);
      setActiveStep("checking_reuse");
      setCompletedSteps(new Set());

      // Realistic estimated progress matching backend stages.
      const t1 = setTimeout(() => {
        setCompletedSteps((prev) => new Set(prev).add("checking_reuse"));
        setActiveStep("fetching");
      }, 500);

      const t2 = setTimeout(() => {
        setCompletedSteps((prev) => new Set(prev).add("fetching"));
        setActiveStep("reading");
      }, 1200);

      const t3 = setTimeout(() => {
        setCompletedSteps((prev) => new Set(prev).add("reading"));
        setActiveStep("evaluating");
      }, 2100);

      const t4 = setTimeout(() => {
        setCompletedSteps((prev) => new Set(prev).add("evaluating"));
        setActiveStep("building");
      }, 3400);

      // Guests: plain same-origin fetch — the httpOnly guest cookie travels
      // automatically and the SERVER enforces the one-free-audit rule.
      // Authenticated users: request carries their Firebase ID token.
      const response = user
        ? await authenticatedFetch("/api/audit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: inputUrl }),
          })
        : await fetch("/api/audit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: inputUrl }),
          });

      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);

      // Minimal shape contract for the audit API response
      let data: {
        success?: boolean;
        reused?: boolean;
        auditId?: string;
        report?: Parameters<typeof cacheAuditReport>[1];
        error?: string;
        message?: string;
        stage?: string;
        domain?: string;
        existingAuditId?: string;
        nextAllowedDate?: string;
        analyzedAt?: string | null;
        createdAt?: string | null;
        limitType?: string;
        retryAfter?: number;
        reportPersisted?: boolean;
      } | null = null;
      try {
        data = await response.json();
      } catch (parseErr) {
        console.error("[HeroSection] Failed to parse JSON response:", parseErr, "Status:", response.status);
      }

      if (!response.ok || !data?.success) {
        console.error("[HeroSection] Audit request failed:", {
          status: response.status,
          statusText: response.statusText,
          data,
          stage: data?.stage || "UNKNOWN",
          error: data?.error,
          message: data?.message,
        });

        setActiveStep(null);
        setCompletedSteps(new Set());
        // The request has settled (error/info). Release the single-flight latch
        // so the modal's Retry / the user's next submission is allowed again.
        submissionInFlightRef.current = false;

        if (response.status === 409 && (data?.error === "DOMAIN_COOLDOWN" || data?.stage === "DOMAIN_COOLDOWN")) {
          // 7-day cooldown UX feedback
          setCooldownInfo({
            domain: data.domain || inputUrl,
            existingAuditId: data.existingAuditId || data.auditId || inputUrl,
            nextAllowedDate: data.nextAllowedDate,
          });
          return;
        }

        // Guest free analysis already consumed → premium conversion gate
        if (response.status === 403 && data?.error === "GUEST_LIMIT_REACHED") {
          setModalOpen(false);
          setGateOpen(true);
          setGateHostname(inputUrl);
          return;
        }

        // Recoverable guest-finalization state: the report WAS persisted, but
        // free-report accounting couldn't be confirmed. Not a generic error —
        // surface the saved report directly instead of re-analyzing.
        if (
          response.status === 503 &&
          data?.error === "GUEST_FINALIZATION_FAILED" &&
          data.auditId
        ) {
          setActiveStep(null);
          setCompletedSteps(new Set());
          setFinalizeInfo({
            auditId: data.auditId,
            message: data.message || "Your report was saved, but your free-report status couldn't be confirmed.",
          });
          return;
        }

        if (
          response.status === 503 &&
          data?.error === "PERSISTENCE_VERIFY_FAILED" &&
          data.auditId
        ) {
          setFinalizeInfo({
            auditId: data.auditId,
            message: data.message || "Your report may be saved. Open it instead of analyzing again.",
          });
          return;
        }

        if (response.status === 429) {
          // Structured rate-limit reason: never guess "5 audits per hour" for
          // every 429. The pacing window (1/2min) is the usual cause right
          // after a successful audit, and it gets its own message + the real
          // server-computed remaining time.
          setError(buildRateLimitMessage(data?.limitType, data?.retryAfter));
        } else if (response.status === 408) {
          setError("The website took too long to respond (timeout). Please try again shortly.");
        } else if (response.status === 422) {
          setError(data?.message || "This website can't be analyzed (unreachable, blocked, or unsupported content).");
        } else if (
          response.status === 503 &&
          (data?.error === "PERSISTENCE_FAILED" || data?.error === "PERSISTENCE_VERIFY_FAILED")
        ) {
          setError(
            "Your audit completed, but Rankly couldn't save the report securely right now. This is a temporary server issue — please try again."
          );
        } else if (data?.error === "INVALID_URL") {
          setError("That doesn't look like a valid public website URL. Check the address and try again.");
        } else {
          setError(data?.message || "Unable to complete this audit. Rankly encountered an issue while analyzing this website.");
        }
        return;
      }

      if (!data.auditId) {
        console.error("[HeroSection] Response ok but missing auditId:", data);
        setActiveStep(null);
        setCompletedSteps(new Set());
        submissionInFlightRef.current = false;
        setError("Unable to locate audit report ID. Please try again.");
        return;
      }

      // SAME-DOMAIN REUSE: the server found a valid existing report inside the
      // 7-day cooldown and returned it as a normal success. NO analysis ran —
      // so the progress animation is never shown and the UI must not claim
      // analyzing / AI synthesis / saving. A compact confirmation appears,
      // then the browser opens the existing report.
      if (data.reused) {
        setActiveStep(null);
        setCompletedSteps(new Set());
        if (data.report) {
          cacheAuditReport(data.auditId, data.report);
        }
        setReusedInfo({
          domain: data.domain || inputUrl,
          auditId: data.auditId,
          analyzedAt: data.analyzedAt ?? data.createdAt ?? null,
        });
        const reusedAuditId = data.auditId;
        setTimeout(() => {
          submissionInFlightRef.current = false;
          router.push(`/audit/${encodeURIComponent(reusedAuditId)}`);
        }, 1400);
        return;
      }

      setCompletedSteps(
        (prev) =>
          new Set(prev)
            .add("checking_reuse")
            .add("fetching")
            .add("reading")
            .add("evaluating")
            .add("building")
      );
      setActiveStep("done");

      if (data.report) {
        cacheAuditReport(data.auditId, data.report);
      }
      try {
        localStorage.setItem("rankly_guest_audit_used", data.auditId);
      } catch {}

      setTimeout(() => {
        if (data?.auditId) {
          submissionInFlightRef.current = false;
          router.push(`/audit/${encodeURIComponent(data.auditId)}`);
        }
      }, 450);
    } catch (netErr) {
      console.error("[HeroSection] Network exception during audit:", netErr);
      setActiveStep(null);
      setCompletedSteps(new Set());
      submissionInFlightRef.current = false;
      setError("We couldn't reach the server. Please check your network connection and try again.");
    }
  };

  /** Neutral post-deletion confirmation (set right before redirecting here). */
  const [deletedNotice, setDeletedNotice] = useState(false);

  // Prefill from /?url=… (final CTA / shared links). Must run post-mount so
  // server HTML (empty input) matches the client's first render — no hydration
  // mismatch; the state update happens after this synchronous read.
  useEffect(() => {
    try {
      if (sessionStorage.getItem("rankly_account_deleted")) {
        sessionStorage.removeItem("rankly_account_deleted");
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDeletedNotice(true);
      }
    } catch {}
    try {
      const q = new URLSearchParams(window.location.search).get("url");
      const stored = sessionStorage.getItem("rankly_prefill_url");
      const prefill = q ?? stored ?? "";
      if (prefill) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setUrl(prefill);
        sessionStorage.removeItem("rankly_prefill_url");
      }
    } catch {}
  }, []);
  const isScanning = activeStep !== null;

  return (
    <section className="relative pt-20 pb-16 overflow-hidden">
      {/* Ambient background wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px]"
        style={{
          background:
            "radial-gradient(600px 300px at 15% 0%, rgba(139,92,246,0.07), transparent 70%), radial-gradient(700px 340px at 85% 10%, rgba(59,130,246,0.06), transparent 70%)",
        }}
      />
      <div className="relative mx-auto max-w-6xl px-6">
        {/* Left-Aligned Editorial Composition */}
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#66666E]">
            <span>Website Intelligence</span>
          </div>

          <h1 className="mt-4 text-4xl sm:text-6xl font-light tracking-tight text-[#121214] text-balance leading-[1.08]">
            Understand how your website performs across{" "}
            <SpectralEnding>
              Search, Answers, and AI.
            </SpectralEnding>
          </h1>

          <p className="mt-6 max-w-xl text-sm sm:text-base text-[#66666E] leading-relaxed">
            Rankly analyzes your website for traditional search visibility, answer-engine
            readiness, and generative AI discoverability — then turns the findings into
            clear, prioritized actions.
          </p>

          {/* Analyze command surface — premium, mostly monochrome.
              The spectral signature is the 1px sweep hairline on focus. */}
          <div className="mt-8 max-w-xl">
            <form onSubmit={handleAnalyze} id="analyze" className="command-bar">
              <label htmlFor="url-input" className="sr-only">
                Website URL to audit
              </label>
              <div className="flex items-center gap-2.5 px-4 py-3 sm:py-2.5 flex-1 min-w-0 min-h-[52px]">
                <Globe
                  className="h-4 w-4 text-[#9E9EA4] select-none shrink-0"
                  aria-hidden="true"
                />
                <input
                  id="url-input"
                  type="text"
                  inputMode="url"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (error) setError(null);
                    if (cooldownInfo) setCooldownInfo(null);
                    if (reusedInfo) setReusedInfo(null);
                    if (finalizeInfo) setFinalizeInfo(null);
                  }}
                  placeholder="yourwebsite.com"
                  className="w-full min-w-0 bg-transparent text-sm font-mono text-[#121214] placeholder:text-[#B9B9B4] focus:outline-hidden focus-visible:outline-hidden"
                  disabled={isScanning || authLoading || Boolean(user && profileLoading)}
                  autoComplete="url"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
              <button
                type="submit"
                disabled={isScanning || authLoading || Boolean(user && profileLoading)}
                aria-label={isScanning ? "Checking and analyzing website" : "Analyze website"}
                className="command-submit group inline-flex items-center justify-center gap-2 bg-[#121214] px-6 py-3.5 sm:py-3 min-h-[52px] text-xs font-medium text-white hover:bg-black active:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-violet-600 disabled:opacity-70 shrink-0 cursor-pointer disabled:cursor-not-allowed transition-all"
              >
                {activeStep === "done" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Audit ready</span>
                  </>
                ) : isScanning ? (
                  <>
                    <span
                      className="h-2 w-2 rounded-full bg-gradient-to-r from-blue-400 via-violet-400 to-pink-400 animate-pulse shrink-0"
                      aria-hidden="true"
                    />
                    <span>Checking…</span>
                  </>
                ) : error ? (
                  <>
                    <span>Try again</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </>
                ) : (
                  <>
                    <span>Analyze website</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </>
                )}
              </button>
            </form>

            {/* Neutral post-deletion confirmation — no internal details. */}
            {deletedNotice && (
              <div className="mt-4 border border-[#EFEFEA] bg-white p-4 font-mono text-xs text-[#121214]" role="status">
                Your Rankly account has been deleted.
              </div>
            )}

            {/* Secondary CTA */}
            <div className="mt-4">
              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[#66666E] hover:text-[#121214] underline underline-offset-4 decoration-[#D4D4D0] transition-colors"
              >
                See how it works
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>

            {/* Compact pillar signals — explanatory, not feature cards */}
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
              {[
                { k: "SEO", v: "Search visibility" },
                { k: "AEO", v: "Answer readiness" },
                { k: "GEO", v: "AI discoverability" },
              ].map((p, i) => (
                <React.Fragment key={p.k}>
                  {i > 0 && <span aria-hidden="true" className="h-3 w-px bg-[#D4D4D0] hidden sm:block" />}
                  <span className="inline-flex items-baseline gap-1.5 text-xs">
                    <span className="font-mono text-[11px] font-semibold text-[#121214]">{p.k}</span>
                    <span className="text-[#66666E]">{p.v}</span>
                  </span>
                </React.Fragment>
              ))}
            </div>

            <div className="mt-3 flex items-center gap-2 font-mono text-[11px]">
              <span className="text-[#8C8C94]">Try:</span>
              {["linear.app", "github.com"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setUrl(d);
                    setError(null);
                    setCooldownInfo(null);
                  }}
                  className="text-[#121214] hover:underline min-h-[32px]"
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Hero Product Visualization */}
        <div className="mt-16">
          <AuditHeroPreview />
        </div>
      </div>

      <AuthGateModal open={gateOpen} onClose={() => setGateOpen(false)} contextHostname={gateHostname} />

      <AnalyzeProgressModal
        isOpen={modalOpen}
        url={url}
        activeStage={activeStep}
        completedStages={completedSteps}
        error={error}
        reusedInfo={reusedInfo}
        cooldownInfo={cooldownInfo}
        finalizeInfo={finalizeInfo}
        onRetry={() => {
          // The previous submission already released the latch on its error
          // path, so a fresh single-flight submission may begin.
          setError(null);
          const fakeEvent = { preventDefault: () => {} } as React.FormEvent;
          handleAnalyze(fakeEvent);
        }}
        onClose={() => {
          submissionInFlightRef.current = false;
          setModalOpen(false);
          setActiveStep(null);
          setCompletedSteps(new Set());
          setError(null);
          setCooldownInfo(null);
          setReusedInfo(null);
          setFinalizeInfo(null);
        }}
      />
    </section>
  );
}
