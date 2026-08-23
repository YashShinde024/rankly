"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Globe,
  User,
  AppWindow,
  Building2,
  Newspaper,
  ShoppingBag,
  Layers,
  AlertCircle,
  Clock,
  Camera,
  Trash2,
  Loader2,
} from "lucide-react";
import Link from "next/link";
import { AiAccent } from "@/components/ui/ai-accent";
import { RanklyLogo } from "@/components/ui/rankly-logo";
import { OnboardingOptionCard, OptionGrid } from "@/components/onboarding/option-card";
import { useAuth } from "@/components/auth/auth-provider";
import { authenticatedFetch } from "@/lib/firebase/api";
import { cacheAuditReport } from "@/lib/client/audit-cache";
import { SpectralEnding } from "@/components/ui/spectral-ending";

/* ------------------------------------------------------------------ */
/*  Canonical step model                                               */
/* ------------------------------------------------------------------ */

/**
 * ONE canonical persisted step model — identical in UI, drafts, and Firestore:
 *   1 Identity · 2 Website type · 3 Website · 4 Analysis focus · 5 Review
 * onboardingCompleted=true is written ONLY after the audit pipeline has fully
 * succeeded (see /api/me/onboarding-complete).
 */
const TOTAL_STEPS = 5;

const STEPS = [
  { n: "01", label: "Identity" },
  { n: "02", label: "Website type" },
  { n: "03", label: "Website" },
  { n: "04", label: "Focus" },
  { n: "05", label: "Review" },
] as const;

const WEBSITE_TYPES = [
  { id: "saas", title: "SaaS / Web App", desc: "Software product, developer tool, or cloud platform.", Icon: AppWindow },
  { id: "business", title: "Business", desc: "Company sites, B2B services, organizations.", Icon: Building2 },
  { id: "portfolio", title: "Portfolio", desc: "Personal site, resume, or creator showcase.", Icon: User },
  { id: "blog", title: "Blog / Publication", desc: "Editorial content, articles, knowledge hub.", Icon: Newspaper },
  { id: "ecommerce", title: "E-commerce", desc: "Online store, marketplace, product catalog.", Icon: ShoppingBag },
  { id: "agency", title: "Agency / Service", desc: "Studio, consultancy, or dev agency.", Icon: Layers },
] as const;

const FOCUS_MODES = [
  { id: "seo", title: "Search Visibility", tagline: "SEO", desc: "Technical SEO, crawlability, metadata, search readiness." },
  { id: "aeo", title: "Answer Visibility", tagline: "AEO", desc: "Answer-ready content, question coverage, clarity." },
  { id: "geo", title: "Generative Visibility", tagline: "GEO", desc: "AI discovery, entity clarity, citation readiness." },
] as const;

const TYPE_LABELS: Record<string, string> = Object.fromEntries(
  WEBSITE_TYPES.map((t) => [t.id, t.title])
);
const FOCUS_LABELS: Record<string, string> = {
  all: "Comprehensive",
  ...Object.fromEntries(FOCUS_MODES.map((f) => [f.id, f.title])),
};

function parseWebsiteInput(raw: string): { cleanUrl: string; hostname: string } | null {
  // Basic client-side UX validation only — the server's normalization and
  // SSRF rules remain authoritative. Deliberately mirrors its basic shape
  // checks (scheme, dot, no whitespace) so "Ready to analyze" is honest.
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname.includes(".") || /\s/.test(parsed.hostname)) return null;
    if (parsed.hostname === "localhost" || parsed.hostname.endsWith(".local") || parsed.hostname.endsWith(".internal")) return null;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(parsed.hostname)) return null; // raw IPs are never public sites
    return { cleanUrl: parsed.toString(), hostname: parsed.hostname };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/*  Serialized draft persistence (latest-write-wins by ordering)       */
/* ------------------------------------------------------------------ */

/**
 * ALL onboarding writes flow through ONE serialized chain: request N+1 never
 * starts before request N settles, so the server always receives drafts in
 * the order the user produced them. Combined with the server's sticky
 * onboardingCompleted guard, an older state can never overwrite a newer one.
 */
let writeChain: Promise<boolean> = Promise.resolve(true);

async function writeDraftOnce(body: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await authenticatedFetch("/api/users/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function queueDraft(body: Record<string, unknown>): Promise<boolean> {
  const task = writeChain.then(() => writeDraftOnce(body));
  writeChain = task.then(
    () => true,
    () => false
  );
  return task;
}

/** Favicon with graceful fallback; remounts (keyed) per hostname. */
function SiteFavicon({ hostname }: { hostname: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Globe className="h-5 w-5 text-[#8C8C94]" aria-hidden="true" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`}
      alt=""
      width={28}
      height={28}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-7 w-7"
    />
  );
}

/* ------------------------------------------------------------------ */
/*  Experience                                                         */
/* ------------------------------------------------------------------ */

export interface OnboardingInitial {
  nickname?: string;
  bio?: string;
  links?: Record<string, string>;
  photoURL?: string;
  websiteType?: string;
  goals?: string;
  step?: number;
}

interface OnboardingExperienceProps {
  initial?: OnboardingInitial;
}

type Phase = "idle" | "saving" | "analyzing" | "completing";

export function OnboardingExperience({ initial }: OnboardingExperienceProps) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { getIdToken, refreshProfile } = useAuth();

  // Explicit step state — Review is step 5, not a hidden boolean.
  const [step, setStep] = useState(() => {
    const s = initial?.step ?? 1;
    return Math.max(1, Math.min(TOTAL_STEPS, s));
  });
  const [userName, setUserName] = useState(initial?.nickname ?? "");
  // Optional profile layer (Phase 3 Step 2) — photo, bio, links. All optional;
  // skipping never blocks the flow.
  const [photoUrl, setPhotoUrl] = useState(initial?.photoURL ?? "");
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [bio, setBio] = useState(initial?.bio ?? "");
  const [linksOpen, setLinksOpen] = useState(false);
  const [linksSaving, setLinksSaving] = useState(false);
  const [linksSavedOnce, setLinksSavedOnce] = useState(false);
  const [linkDrafts, setLinkDrafts] = useState<Record<string, string>>(() => {
    const base: Record<string, string> = {};
    for (const k of ["linkedin", "x", "instagram", "github", "youtube", "website", "custom"]) {
      base[k] = initial?.links?.[k] ?? "";
    }
    return base;
  });
  // STRICT initial values: nothing is pre-selected for an unconfigured user.
  const [websiteType, setWebsiteType] = useState<string | null>(
    initial?.websiteType && TYPE_LABELS[initial.websiteType] ? initial.websiteType : null
  );
  const [url, setUrl] = useState("");
  const [urlTouched, setUrlTouched] = useState(false);
  const [goals, setGoals] = useState<string | null>(
    initial?.goals && FOCUS_LABELS[initial.goals] ? initial.goals : null
  );

  const [phase, setPhase] = useState<Phase>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  /** Step a blocked navigation was trying to reach (for Try-again). */
  const [pendingNavStep, setPendingNavStep] = useState<number | null>(null);
  /** Audit failed after setup was saved — stay on Review with retry actions. */
  const [auditFailed, setAuditFailed] = useState(false);
  /** Audit succeeded but the completion write failed — report exists. */
  const [pendingAuditId, setPendingAuditId] = useState<string | null>(null);
  const [completionFailed, setCompletionFailed] = useState(false);

  const isWorking = phase !== "idle";
  const parsed = useMemo(() => parseWebsiteInput(url), [url]);
  const urlState: "empty" | "invalid" | "valid" =
    url.trim() === "" ? "empty" : parsed ? "valid" : "invalid";
  const hostname = parsed?.hostname ?? "";

  const configRows = useMemo(() => {
    const rows: { label: string; value: string; step: number }[] = [];
    if (userName.trim()) rows.push({ label: "Nickname", value: userName.trim(), step: 1 });
    if (websiteType) rows.push({ label: "Type", value: TYPE_LABELS[websiteType], step: 2 });
    if (goals) rows.push({ label: "Analysis", value: FOCUS_LABELS[goals], step: 4 });
    return rows;
  }, [userName, websiteType, goals]);

  const draftBody = (targetStep: number): Record<string, unknown> => ({
    ...(userName.trim() ? { nickname: userName.trim() } : {}),
    ...(bio.trim() ? { bio: bio.trim() } : {}),
    ...(websiteType || goals ? { onboarding: { ...(websiteType ? { websiteType } : {}), ...(goals ? { goals } : {}) } } : {}),
    onboardingStep: targetStep,
  });

  /* --------------------- optional profile layer ---------------------- */

  const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      setPhotoError("Use a JPEG, PNG or WebP image.");
      return;
    }
    if (file.size > PHOTO_MAX_BYTES) {
      setPhotoError("Photos must be 2MB or smaller.");
      return;
    }
    const token = await getIdToken();
    if (!token) {
      setPhotoError("Your session expired — please sign in again.");
      return;
    }
    setPhotoUploading(true);
    try {
      const body = new FormData();
      body.append("photo", file);
      const res = await fetch("/api/me/photo", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      const data = (await res.json().catch(() => null)) as
        | { success?: boolean; photoURL?: string; message?: string }
        | null;
      if (res.ok && data?.success && data.photoURL) {
        setPhotoUrl(data.photoURL);
      } else {
        setPhotoError(data?.message ?? "Couldn't save your photo right now.");
      }
    } catch {
      setPhotoError("Network issue — please try again.");
    } finally {
      setPhotoUploading(false);
    }
  };

  const removePhoto = async () => {
    setPhotoError(null);
    const token = await getIdToken();
    if (!token) return;
    setPhotoUploading(true);
    try {
      await fetch("/api/me/photo", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      setPhotoUrl("");
    } finally {
      setPhotoUploading(false);
    }
  };

  /** Persist the optional links map (server validates hosts + https). */
  const saveLinks = async (): Promise<boolean> => {
    const entries: Record<string, string> = {};
    for (const [k, v] of Object.entries(linkDrafts)) {
      if (v.trim()) entries[k] = v.trim();
    }
    // Client-side pre-check for obvious mistakes; the server remains authoritative.
    for (const v of Object.values(entries)) {
      if (!/^https:\/\/[^\s]+\.[^\s]+/i.test(v)) {
        setErrorMsg("Links must be full https:// URLs.");
        return false;
      }
    }
    setLinksSaving(true);
    const ok = await queueDraft({ links: entries });
    setLinksSaving(false);
    if (ok) {
      setLinksSavedOnce(true);
      setErrorMsg(null);
      void refreshProfile(); // keep workspace state fresh
    } else {
      setErrorMsg("We couldn't save your links just now — please try again.");
    }
    return ok;
  };

  const dur = (ms: number) => (reduceMotion ? 0 : ms / 1000);

  /* ----------------------------- flow ------------------------------ */

  /**
   * Navigate to a step ONLY after the draft for that state is verifiably
   * persisted. Failures block advancement with an explicit retry — the user
   * never advances while pretending the state was saved.
   */
  const goTo = async (next: number) => {
    if (isWorking) return;
    const target = Math.max(1, Math.min(TOTAL_STEPS, next));
    setErrorMsg(null);
    setAuditFailed(false);
    setPhase("saving");
    setPendingNavStep(target);
    const ok = await queueDraft(draftBody(target));
    setPhase("idle");
    if (!ok) {
      setErrorMsg("Couldn't save your setup.");
      return;
    }
    setPendingNavStep(null);
    setStep(target);
  };

  const handleNext = () => {
    setErrorMsg(null);
    if (step === 2 && !websiteType) {
      setErrorMsg("Choose your website type to continue.");
      return;
    }
    if (step === 3) {
      setUrlTouched(true);
      if (!parsed) {
        setErrorMsg(
          url.trim()
            ? "That doesn't look like a valid website address."
            : "Please enter a website URL to continue."
        );
        return;
      }
    }
    if (step === 4 && !goals) {
      setErrorMsg("Choose an analysis focus to continue.");
      return;
    }
    if (step < TOTAL_STEPS) void goTo(step + 1);
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (step > 1) void goTo(step - 1);
  };

  /* ------------------- audit + completion flow ---------------------- */

  const startAnalysis = async () => {
    if (isWorking) return; // double-submit guard
    if (!parsed) {
      setErrorMsg("Please go back and enter a valid website URL.");
      return;
    }
    if (!websiteType || !goals) {
      setErrorMsg("Please complete your website type and analysis focus first.");
      return;
    }

    setErrorMsg(null);
    setAuditFailed(false);
    setCompletionFailed(false);

    // 1. Persist the final onboarding draft (Review state) — verified.
    setPhase("saving");
    const saved = await queueDraft(draftBody(TOTAL_STEPS));
    if (!saved) {
      setPhase("idle");
      setErrorMsg("Couldn't save your setup.");
      return;
    }
    setStep(TOTAL_STEPS);

    // 2. Authenticated user must exist.
    const token = await getIdToken();
    if (!token) {
      setPhase("idle");
      setAuditFailed(true);
      setErrorMsg("Your session expired. Please sign in again, then retry the analysis.");
      return;
    }

    // 3. Start the audit. Only url / websiteType / goals are sent — identity
    // comes from the Firebase ID token, never client state.
    setPhase("analyzing");
    let auditId: string | null = null;
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          url: parsed.cleanUrl,
          websiteType,
          goals,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { success?: boolean; auditId?: string; report?: Parameters<typeof cacheAuditReport>[1]; message?: string }
        | null;
      if (res.ok && data?.auditId) {
        auditId = data.auditId;
        if (data.report) cacheAuditReport(data.auditId, data.report);
      } else {
        setErrorMsg(
          data?.message || "Your setup is saved, but the website analysis couldn't be completed."
        );
      }
    } catch {
      // network error — recoverable below
    }

    if (!auditId) {
      setPhase("idle");
      setAuditFailed(true);
      setErrorMsg("Your setup is saved, but the website analysis couldn't be completed.");
      return;
    }

    // 4. Audit succeeded (server already verified Firestore save + read-back).
    // Only NOW may onboarding become complete.
    setPhase("completing");
    let completed = false;
    try {
      const r = await authenticatedFetch("/api/me/onboarding-complete", { method: "POST" });
      completed = r.ok;
    } catch {
      completed = false;
    }

    if (!completed) {
      // The report EXISTS — never delete or hide it. Surface a recoverable
      // state instead of pretending everything finished.
      setPendingAuditId(auditId);
      setPhase("idle");
      setCompletionFailed(true);
      setErrorMsg("Your report is ready, but we couldn't finish updating your workspace.");
      return;
    }

    // 5. Refresh profile (now completed) and open the report.
    await refreshProfile();
    router.push(`/audit/${auditId}?onboarded=true`);
  };

  const retryCompletion = async () => {
    if (isWorking || !pendingAuditId) return;
    setErrorMsg(null);
    setPhase("completing");
    let completed = false;
    try {
      const r = await authenticatedFetch("/api/me/onboarding-complete", { method: "POST" });
      completed = r.ok;
    } catch {
      completed = false;
    }
    if (!completed) {
      setPhase("idle");
      setCompletionFailed(true);
      setErrorMsg("Your report is ready, but we couldn't finish updating your workspace.");
      return;
    }
    setCompletionFailed(false);
    await refreshProfile();
    router.push(`/audit/${pendingAuditId}?onboarded=true`);
  };

  const openReportAnyway = () => {
    // The report exists and is reachable by direct link; onboarding simply
    // stays incomplete and resumes at Review on the next visit.
    if (pendingAuditId) router.push(`/audit/${pendingAuditId}`);
  };

  /* --------------------------- motion ------------------------------ */

  const stepMotion = {
    initial: { opacity: 0, y: reduceMotion ? 0 : 14 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: reduceMotion ? 0 : -10 },
    transition: { duration: dur(0.2), ease: "easeOut" as const },
  };

  /* ------------------------- progress ------------------------------ */

  const DesktopStepper = (
    <nav aria-label="Onboarding progress" className="hidden lg:flex items-center">
      {STEPS.map((s, i) => {
        const stepNum = i + 1;
        const isDone = step > stepNum;
        const isActive = step === stepNum;
        return (
          <React.Fragment key={s.label}>
            {i > 0 && (
              <div className="mx-3 h-px w-8 xl:w-12 bg-[#E7E7E2] relative overflow-hidden" aria-hidden="true">
                <motion.div
                  className="absolute inset-y-0 left-0 right-0 spectrum-line"
                  style={{ transformOrigin: "left" }}
                  initial={false}
                  animate={{ scaleX: isDone ? 1 : 0 }}
                  transition={{ duration: dur(0.3), ease: "easeOut" }}
                />
              </div>
            )}
            <div className="flex items-center gap-2">
              <span
                aria-current={isActive ? "step" : undefined}
                className={`flex items-center justify-center h-[22px] min-w-[22px] px-1 border font-mono text-[9px] transition-colors ${
                  isActive
                    ? "border-transparent spectrum-border p-[1.5px]"
                    : isDone
                      ? "border-[#121214] bg-[#121214] text-white"
                      : "border-[#E7E7E2] text-[#B9B9B4] bg-white"
                }`}
              >
                {isActive ? (
                  <span className="flex h-full w-full min-w-[18px] items-center justify-center bg-[#121214] text-white px-0.5">
                    {s.n}
                  </span>
                ) : isDone ? (
                  <Check className="h-3 w-3" strokeWidth={3} />
                ) : (
                  s.n
                )}
              </span>
              <span
                className={`font-mono text-[10px] uppercase tracking-wider whitespace-nowrap transition-colors ${
                  isActive ? "text-[#121214]" : isDone ? "text-[#66666E]" : "text-[#B9B9B4]"
                }`}
              >
                {s.label}
              </span>
            </div>
          </React.Fragment>
        );
      })}
    </nav>
  );

  const MobileStepper = (
    <div className="lg:hidden flex flex-col gap-1.5 flex-1 min-w-0" aria-hidden="true">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-[10px] text-[#66666E] shrink-0">
          Step {step} of {TOTAL_STEPS}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#121214] truncate">
          {STEPS[step - 1].label}
        </span>
      </div>
      <div className="h-[3px] w-full bg-[#EFEFEA] overflow-hidden">
        <motion.div
          className="h-full spectrum-line"
          style={{ transformOrigin: "left" }}
          initial={false}
          animate={{ scaleX: step / TOTAL_STEPS }}
          transition={{ duration: dur(0.3), ease: "easeOut" }}
        />
      </div>
    </div>
  );

  /* --------------------- configuration pill ------------------------- */

  const ConfigSummary =
    step >= 2 && configRows.length > 0 ? (
      <details className="w-full border border-[#EFEFEA] bg-[#FCFCFB] open:pb-3 group mb-5">
        <summary className="px-4 py-2 cursor-pointer select-none list-none flex items-center gap-2.5 min-w-0 [&::-webkit-details-marker]:hidden">
          <span className="font-mono text-[9px] uppercase tracking-widest text-[#66666E] shrink-0">
            Your setup
          </span>
          <span className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#66666E] min-w-0 flex-1 overflow-hidden">
            {configRows.map((r, i) => (
              <React.Fragment key={r.label}>
                {i > 0 && <span className="text-[#D4D4D0]" aria-hidden="true">·</span>}
                <span className="truncate"><span className="text-[#121214]">{r.value}</span></span>
              </React.Fragment>
            ))}
          </span>
          <span className="sm:hidden text-[11px] text-[#66666E] flex-1 truncate">
            {configRows.length} configured
          </span>
          <span className="ml-auto shrink-0 font-mono text-[9px] uppercase tracking-wider text-[#B9B9B4] group-open:hidden">
            View
          </span>
          <span className="ml-auto shrink-0 font-mono text-[9px] uppercase tracking-wider text-[#66666E] hidden group-open:inline">
            Hide
          </span>
        </summary>
        <dl className="px-4 pb-1 space-y-2 sm:grid sm:grid-cols-2 sm:gap-x-8 sm:space-y-0 sm:gap-y-2">
          {configRows.map((row) => (
            <button
              key={row.label}
              type="button"
              onClick={() => row.step !== step && void goTo(row.step)}
              className="w-full flex items-baseline justify-between gap-4 text-left group/row cursor-pointer"
            >
              <dt className="font-mono text-[10px] uppercase tracking-wider text-[#9E9EA4] shrink-0">
                {row.label}
              </dt>
              <dd className="text-xs text-[#121214] text-right break-words group-hover/row:underline underline-offset-2">
                {row.value}
                {row.step !== step && <span className="ml-1.5 font-mono text-[9px] text-violet-700">Edit</span>}
              </dd>
            </button>
          ))}
        </dl>
      </details>
    ) : null;

  /* ----------------------------- steps ------------------------------ */

  const stepIdentity = (
    <motion.div key="s1" {...stepMotion} className="space-y-6 w-full">
      <div>
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
          Step 01 — Identity
        </span>
        <h2 className="mt-2 text-2xl sm:text-[2rem] font-light tracking-tight leading-tight">
          Let&apos;s get to know you, <SpectralEnding>better.</SpectralEnding>
        </h2>
        <p className="mt-2 text-sm text-[#66666E]">What should we call you?</p>
      </div>

      <div className="space-y-2 max-w-md">
        <label htmlFor="onb-name" className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
          Nickname <span className="normal-case tracking-normal">(optional)</span>
        </label>
        <div className="field-frame">
          <div className="flex items-center px-4 py-3 gap-3 bg-white">
            <User className="h-4 w-4 text-[#8C8C94] shrink-0" aria-hidden="true" />
            <input
              id="onb-name"
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleNext()}
              placeholder="Your nickname or organization"
              maxLength={80}
              autoComplete="nickname"
              aria-describedby="onb-name-hint"
              className="w-full text-sm font-mono text-[#121214] placeholder:text-[#B9B9B4] bg-transparent focus:outline-none min-h-[24px]"
              autoFocus
            />
          </div>
        </div>
        <p id="onb-name-hint" className="text-[11px] text-[#8C8C94]">
          Used to personalize your Rankly reports and workspace.
        </p>
      </div>

      {/* Optional profile photo */}
      <div className="max-w-md">
        <span className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E] mb-2">
          Profile photo <span className="normal-case tracking-normal">(optional)</span>
        </span>
        <div className="flex items-center gap-3 min-h-[44px]">
          {photoUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoUrl}
                alt="Your profile"
                className="h-12 w-12 rounded-full object-cover border border-[#E7E7E2]"
              />
              <button
                type="button"
                onClick={() => void removePhoto()}
                disabled={photoUploading || isWorking}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs font-mono text-[#66666E] hover:text-[#121214] transition-colors disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            </>
          ) : (
            <>
              <label className="inline-flex items-center gap-2 min-h-[44px] px-4 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#B9B9B4] cursor-pointer transition-colors focus-within:outline-none focus-within:ring-2 focus-within:ring-violet-500/40">
                {photoUploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="h-4 w-4" aria-hidden="true" />
                )}
                Add photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    void pickPhoto(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                  disabled={photoUploading || isWorking}
                />
              </label>
              <span className="text-[11px] text-[#8C8C94]">JPEG, PNG or WebP · up to 2MB</span>
            </>
          )}
        </div>
        {photoError && (
          <p role="alert" className="mt-2 text-[11px] text-red-700 flex items-center gap-1.5">
            <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
            {photoError}
          </p>
        )}
      </div>

      {/* Optional short bio */}
      <div className="space-y-2 max-w-md">
        <label htmlFor="onb-bio" className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
          Short bio <span className="normal-case tracking-normal">(optional)</span>
        </label>
        <textarea
          id="onb-bio"
          value={bio}
          onChange={(e) => setBio(e.target.value.slice(0, 240))}
          placeholder="A line or two about you or your team"
          rows={2}
          maxLength={240}
          aria-describedby="onb-bio-hint"
          className="w-full min-h-[72px] px-4 py-3 border border-[#E7E7E2] bg-white text-sm font-mono text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none focus:border-[#121214] resize-y"
        />
        <div id="onb-bio-hint" className="flex justify-between text-[11px] text-[#8C8C94]">
          <span>Appears in your workspace only.</span>
          <span className="font-mono">{bio.length}/240</span>
        </div>
      </div>

      <p className="max-w-md text-xs text-[#66666E] leading-relaxed border-l-2 border-[#EFEFEA] pl-4">
        Your reports measure{" "}
        <span className="font-mono text-[11px] text-[#121214]">SEO</span>,{" "}
        <span className="font-mono text-[11px] text-[#121214]">AEO</span>, and{" "}
        <span className="font-mono text-[11px] text-[#121214]">GEO</span> visibility — with
        evidence behind every score.
      </p>
    </motion.div>
  );

  const stepClassification = (
    <motion.div key="s2" {...stepMotion} className="space-y-6 w-full">
      <div>
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
          Step 02 — Website type
        </span>
        <h2 className="mt-2 text-2xl sm:text-[2rem] font-light tracking-tight leading-tight">
          What are you building<SpectralEnding>?</SpectralEnding>
        </h2>
        <p className="mt-2 text-sm text-[#66666E]">
          This calibrates the analysis and recommendations.
        </p>
      </div>

      <OptionGrid label="Website type" cols={2}>
        {WEBSITE_TYPES.map((t) => (
          <OnboardingOptionCard
            key={t.id}
            id={t.id}
            title={t.title}
            description={t.desc}
            icon={t.Icon}
            compact
            selected={websiteType === t.id}
            onSelect={() => setWebsiteType(t.id)}
          />
        ))}
      </OptionGrid>
    </motion.div>
  );

  const stepWebsite = (
    <motion.div key="s3" {...stepMotion} className="space-y-6 w-full">
      <div>
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
          Step 03 — Website
        </span>
        <h2 className="mt-2 text-2xl sm:text-[2rem] font-light tracking-tight leading-tight">
          Tell us about your <SpectralEnding>website.</SpectralEnding>
        </h2>
        <p className="mt-2 text-sm text-[#66666E]">Enter the site Rankly should analyze.</p>
      </div>

      <div className="space-y-2 max-w-xl">
        <label htmlFor="onb-url" className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
          Website address
        </label>
        <div
          className={`field-frame ${
            urlState === "invalid" && urlTouched ? "[background:linear-gradient(120deg,#f43f5e,#fb7185)]" : ""
          }`}
        >
          <div className="flex items-center px-4 py-3.5 gap-3 bg-white">
            <Globe className="h-[18px] w-[18px] text-[#8C8C94] shrink-0" aria-hidden="true" />
            <input
              id="onb-url"
              type="text"
              inputMode="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleNext()}
              placeholder="example.com"
              spellCheck={false}
              autoComplete="url"
              aria-invalid={urlState === "invalid" && urlTouched}
              aria-describedby="onb-url-feedback"
              className="w-full text-base sm:text-lg font-mono text-[#121214] placeholder:text-[#C9C9C4] bg-transparent focus:outline-none min-h-[28px]"
              autoFocus
            />
            {urlState === "valid" && (
              <motion.span
                initial={reduceMotion ? false : { scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: dur(0.15) }}
                className="shrink-0 text-emerald-700"
                aria-hidden="true"
              >
                <Check className="h-[18px] w-[18px]" strokeWidth={2.5} />
              </motion.span>
            )}
          </div>
        </div>

        {/* Reserved feedback line — prevents layout jump */}
        <p
          id="onb-url-feedback"
          aria-live="polite"
          className={`min-h-[18px] text-[11px] font-mono ${
            urlState === "invalid" && urlTouched
              ? "text-rose-700"
              : urlState === "valid"
                ? "text-emerald-700"
                : "text-transparent select-none"
          }`}
        >
          {urlState === "invalid" && urlTouched
            ? "Enter a valid public domain like example.com or a full https:// URL."
            : urlState === "valid"
              ? `${hostname} — ready to analyze`
              : "."}
        </p>
      </div>

      <AnimatePresence>
        {urlState === "valid" && (
          <motion.div
            key="preview"
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: dur(0.25), ease: "easeOut" }}
            className="border border-[#EFEFEA] bg-[#FCFCFB] p-5 flex items-center gap-4 max-w-xl"
            aria-label={`Website preview: ${hostname}`}
          >
            <SiteFavicon hostname={hostname} />
            <div className="min-w-0">
              <span className="block font-mono text-sm text-[#121214] truncate">{hostname}</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#66666E] mt-0.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                Ready to analyze
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="max-w-xl text-[11px] text-[#B9B9B4] leading-relaxed border-l-2 border-[#EFEFEA] pl-4">
        Rankly analyzes only the public website you provide. Accepts domains like example.com
        or full https:// URLs.
      </p>
    </motion.div>
  );

  const stepFocus = (
    <motion.div key="s4" {...stepMotion} className="space-y-6 w-full">
      <div>
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
          Step 04 — Analysis focus
        </span>
        <h2 className="mt-2 text-2xl sm:text-[2rem] font-light tracking-tight leading-tight">
          Choose what you want to <SpectralEnding>understand.</SpectralEnding>
        </h2>
        <p className="mt-2 text-sm text-[#66666E]">
          Comprehensive covers everything; focused modes go deeper on one layer.
        </p>
      </div>

      <div className="space-y-3">
        <OnboardingOptionCard
          id="all"
          title="Comprehensive"
          badge="Recommended"
          badgeTone="spectral"
          featured
          description="A deeper look across all three layers — SEO, AEO, and GEO evaluated together."
          selected={goals === "all"}
          onSelect={() => setGoals("all")}
        />
        <OptionGrid label="Focused analysis modes" cols={3}>
          {FOCUS_MODES.map((f) => (
            <OnboardingOptionCard
              key={f.id}
              id={f.id}
              title={f.title}
              badge={f.tagline}
              description={f.desc}
              compact
              selected={goals === f.id}
              onSelect={() => setGoals(f.id)}
            />
          ))}
        </OptionGrid>
      </div>

      <p className="flex items-center gap-2 text-[11px] font-mono text-[#8C8C94]" aria-live="polite">
        <span className="spectral-dot !h-1.5 !w-1.5" aria-hidden="true" />
        Scope:{" "}
        <span className="text-[#121214]">
          {goals
            ? goals === "all"
              ? ["Search", "Answers", "Generative AI"].join(" · ")
              : goals === "seo"
                ? "Search"
                : goals === "aeo"
                  ? "Answers"
                  : "Generative AI"
            : "—"}
        </span>
      </p>
    </motion.div>
  );

  /* --------------------- review (explicit step 5) -------------------- */

  const reviewView = (
    <motion.div key="s5" {...stepMotion} className="max-w-lg mx-auto w-full space-y-8">
      <div className="text-center space-y-2.5">
        <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#121214]">
          <span className="spectral-dot !h-1.5 !w-1.5" aria-hidden="true" />
          Step 05 — Review
        </span>
        <h2 className="text-2xl sm:text-[2rem] font-light tracking-tight leading-tight">
          You&apos;re ready to see where you <SpectralEnding>stand.</SpectralEnding>
          {userName.trim() ? <span className="block mt-1 text-sm text-[#66666E] font-normal">Signed in as {userName.trim()}</span> : null}
        </h2>
      </div>

      <dl className="border-y border-[#EFEFEA] divide-y divide-[#EFEFEA]">
        {[
          { label: "Nickname", value: userName.trim() || "Not added", editStep: 1, configured: Boolean(userName.trim()) },
          { label: "Website", value: hostname || "—", editStep: 3, configured: Boolean(hostname) },
          { label: "Type", value: websiteType ? TYPE_LABELS[websiteType] : "—", editStep: 2, configured: Boolean(websiteType) },
          { label: "Analysis", value: goals ? FOCUS_LABELS[goals] : "—", editStep: 4, configured: Boolean(goals) },
          { label: "Photo", value: photoUrl ? "Added" : "Not added", editStep: null, configured: Boolean(photoUrl) },
          { label: "Bio", value: bio.trim() ? bio.trim() : "Not added", editStep: 1, configured: Boolean(bio.trim()) },
          {
            label: "Links",
            value:
              Object.values(linkDrafts).some((v) => v.trim())
                ? `${Object.values(linkDrafts).filter((v) => v.trim()).length} link${Object.values(linkDrafts).filter((v) => v.trim()).length === 1 ? "" : "s"}`
                : "Not added",
            editStep: null,
            configured: Object.values(linkDrafts).some((v) => v.trim()),
          },
        ].map((row) => (
          <div key={row.label} className="py-4 grid grid-cols-[88px_1fr_auto] items-baseline gap-3">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-[#9E9EA4]">{row.label}</dt>
            <dd className={`text-sm break-words min-w-0 ${row.configured ? "text-[#121214]" : "text-[#B9B9B4]"}`}>
              {row.value}
            </dd>
            <button
              type="button"
              onClick={() => (row.editStep ? void goTo(row.editStep) : setLinksOpen(true))}
              disabled={isWorking}
              className="font-mono text-[10px] uppercase tracking-wider text-violet-700 hover:text-black transition-colors cursor-pointer disabled:opacity-50"
            >
              Edit
            </button>
          </div>
        ))}
      </dl>

      {/* Optional links — collapsible, never blocks analysis */}
      <div className="border border-[#EFEFEA] bg-white">
        <button
          type="button"
          onClick={() => setLinksOpen((o) => !o)}
          aria-expanded={linksOpen}
          className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left"
        >
          <span>
            <span className="block text-xs font-medium text-[#121214]">Optional links</span>
            <span className="block text-[11px] text-[#66666E] mt-0.5">
              Add your profiles so your workspace feels like yours.
            </span>
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-violet-700 shrink-0">
            {linksOpen ? "Hide" : linksSavedOnce ? "Saved" : "Add"}
          </span>
        </button>
        {linksOpen && (
          <div className="px-4 pb-4 grid sm:grid-cols-2 gap-3">
            {(
              [
                ["linkedin", "LinkedIn"],
                ["x", "X"],
                ["instagram", "Instagram"],
                ["github", "GitHub"],
                ["youtube", "YouTube"],
                ["website", "Website"],
                ["custom", "Custom link"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block">
                <span className="block font-mono text-[9px] uppercase tracking-wider text-[#66666E] mb-1">
                  {label}
                </span>
                <input
                  type="url"
                  inputMode="url"
                  value={linkDrafts[key]}
                  onChange={(e) => setLinkDrafts((d) => ({ ...d, [key]: e.target.value }))}
                  placeholder={`https://${key === "custom" || key === "website" ? "example.com" : key + ".com/…"}`}
                  className="w-full min-h-[44px] px-3 py-2 border border-[#E7E7E2] bg-white text-xs font-mono text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none focus:border-[#121214]"
                />
              </label>
            ))}
            <div className="sm:col-span-2 flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void saveLinks()}
                disabled={linksSaving || isWorking}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 bg-[#121214] text-white text-xs font-medium hover:bg-black transition-colors disabled:opacity-60"
              >
                {linksSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                Save links
              </button>
              {!linksSaving && linksSavedOnce && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-800">
                  <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                  Saved
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-5 text-center">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#66666E] block mb-3">
            Rankly will analyze
          </span>
          <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2">
            {["Technical SEO", "Content structure", "Metadata & social", "Answer readiness", "AI visibility"].map(
              (item) => (
                <li key={item} className="flex items-center gap-1.5 text-xs text-[#66666E]">
                  <Check className="h-3.5 w-3.5 text-[#121214] shrink-0" strokeWidth={2.5} aria-hidden="true" />
                  {item}
                </li>
              )
            )}
          </ul>
        </div>

        {hostname && websiteType && goals && (
          <button
            type="button"
            onClick={startAnalysis}
            disabled={isWorking}
            className="group cursor-pointer disabled:opacity-70 outline-none"
          >
            <AiAccent variant="border" intensity="active">
              <span className="px-7 py-3 min-h-[46px] inline-flex items-center gap-2.5 text-xs font-medium text-white">
                {phase === "analyzing" ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-violet-300 animate-pulse" aria-hidden="true" />
                    <span>Analyzing {hostname}…</span>
                  </>
                ) : phase === "saving" ? (
                  <span>Saving your setup…</span>
                ) : phase === "completing" ? (
                  <span>Finalizing your workspace…</span>
                ) : (
                  <>
                    <span>
                      Analyze <span className="font-mono">{hostname}</span>
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-violet-300 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </>
                )}
              </span>
            </AiAccent>
          </button>
        )}
      </div>
    </motion.div>
  );

  /* ------------------- working / analysis state ---------------------- */

  const workingState = (
    <motion.div
      key="working"
      initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: dur(0.3), ease: "easeOut" }}
      className="flex-1 flex flex-col items-center justify-center text-center py-16 sm:py-20 px-4"
      aria-live="polite"
    >
      <AiAccent variant="badge">
        <span>Rankly AI Engine</span>
      </AiAccent>
      <h3 className="mt-5 text-xl sm:text-2xl font-light tracking-tight text-[#121214]">
        {phase === "saving"
          ? "Saving your setup"
          : phase === "completing"
            ? "Finalizing your workspace"
            : (
              <>
                Analyzing{" "}
                <SpectralEnding>{hostname}</SpectralEnding>
              </>
            )}
      </h3>
      <p className="mt-2 text-xs sm:text-sm text-[#66666E] max-w-sm leading-relaxed">
        {phase === "saving"
          ? "Persisting your workspace preferences."
          : phase === "completing"
            ? "Your report is saved — finishing your workspace setup."
            : (
              <>
                Evaluating public signals for{" "}
                <span className="font-mono text-[#121214]">{hostname}</span>. This usually takes
                under a minute.
              </>
            )}
      </p>
      <div className="mt-8 w-52 h-[3px] bg-[#EFEFEA] overflow-hidden" aria-hidden="true">
        {!reduceMotion ? (
          <motion.div
            className="h-full w-1/3 spectrum-line"
            animate={{ x: ["-100%", "320%"] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          />
        ) : (
          <div className="h-full w-full spectrum-line" />
        )}
      </div>
    </motion.div>
  );

  /* ------------------------ footer controls -------------------------- */

  const footerControls =
    !isWorking && step > 1 ? (
      <div className="flex items-center justify-between gap-4 border-t border-[#EFEFEA] pt-5 pb-1 lg:pb-0 mt-auto">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 text-xs font-mono text-[#66666E] hover:text-[#121214] transition-colors cursor-pointer min-h-[44px]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </button>
        </div>
        {step < TOTAL_STEPS && (
          <button
            type="button"
            onClick={handleNext}
            disabled={(step === 2 && !websiteType) || (step === 3 && !parsed) || (step === 4 && !goals)}
            className="group inline-flex items-center justify-center gap-2 bg-[#121214] text-white min-w-[128px] px-6 py-3 min-h-[46px] text-xs font-medium hover:bg-black transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
          >
            <span>{step === 4 ? "Review" : "Continue"}</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        )}
      </div>
    ) : null;

  /* ------------------------- error banners --------------------------- */

  const errorBanner = (() => {
    if (!errorMsg) return null;

    // Audit failed after setup saved → Review stays, with retry / edit actions.
    if (auditFailed) {
      return (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-5 p-4 bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-3"
          role="alert"
        >
          <div className="flex items-start gap-2 font-mono">
            <AlertCircle className="h-3.5 w-3.5 mt-px shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={startAnalysis}
              className="inline-flex items-center gap-1 bg-[#121214] text-white px-3 py-1.5 text-[11px] font-medium hover:bg-black transition-colors cursor-pointer"
            >
              Retry analysis
            </button>
            <button
              type="button"
              onClick={() => {
                setAuditFailed(false);
                setErrorMsg(null);
                void goTo(3);
              }}
              className="inline-flex items-center gap-1 border border-[#D4D4D0] bg-white text-[#121214] px-3 py-1.5 text-[11px] font-medium hover:border-[#B9B9B4] transition-colors cursor-pointer"
            >
              Edit website
            </button>
          </div>
        </motion.div>
      );
    }

    // Report exists but completion write failed → recoverable, never lose it.
    if (completionFailed) {
      return (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-5 p-4 bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-3"
          role="status"
        >
          <div className="flex items-start gap-2 font-mono">
            <Clock className="h-3.5 w-3.5 mt-px shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={retryCompletion}
              disabled={isWorking}
              className="inline-flex items-center gap-1 bg-[#121214] text-white px-3 py-1.5 text-[11px] font-medium hover:bg-black transition-colors cursor-pointer disabled:opacity-50"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={openReportAnyway}
              className="inline-flex items-center gap-1 border border-[#D4D4D0] bg-white text-[#121214] px-3 py-1.5 text-[11px] font-medium hover:border-[#B9B9B4] transition-colors cursor-pointer"
            >
              Open report
            </button>
          </div>
        </motion.div>
      );
    }

    // Save failure blocking navigation → explicit retry of the pending action.
    return (
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-5 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-mono flex flex-wrap items-center gap-2"
        role="alert"
      >
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="flex-1">{errorMsg}</span>
        {pendingNavStep !== null && (
          <button
            type="button"
            onClick={() => void goTo(pendingNavStep)}
            disabled={isWorking}
            className="shrink-0 inline-flex items-center gap-1 bg-[#121214] text-white px-3 py-1.5 text-[11px] font-medium hover:bg-black transition-colors cursor-pointer disabled:opacity-50"
          >
            Try again
          </button>
        )}
      </motion.div>
    );
  })();

  /* ----------------------------- shell ------------------------------- */

  return (
    <div className="relative">
      <div className="mx-auto w-full max-w-2xl">
        <div className="relative bg-white border border-[#EFEFEA] shadow-[0_1px_2px_rgba(18,18,20,0.04),0_16px_48px_-16px_rgba(18,18,20,0.10)] flex flex-col min-h-[560px] sm:min-h-[600px]">
          <div aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] overflow-hidden">
            <div className="h-full w-full spectrum-line opacity-70" />
          </div>

          {/* Header */}
          <header className="flex items-center gap-4 sm:gap-8 border-b border-[#EFEFEA] pl-6 pr-4 sm:px-8 py-4 shrink-0">
            <div className="flex items-center gap-5 lg:gap-8 flex-1 min-w-0">
              <Link href="/" aria-label="Rankly home" className="inline-flex shrink-0 hover:opacity-80 transition-opacity">
                <RanklyLogo height={14} priority />
              </Link>
              <div className="hidden lg:flex flex-1 min-w-0 justify-center overflow-hidden">
                {DesktopStepper}
              </div>
              {MobileStepper}
            </div>
          </header>

          {/* Body */}
          <div className="flex-1 flex flex-col px-5 sm:px-8 py-6 sm:py-8">
            {isWorking ? (
              workingState
            ) : (
              <>
                {!errorMsg && ConfigSummary}
                <div className="flex-1 flex flex-col">
                  <AnimatePresence mode="wait" initial={false}>
                    {step === 1 && stepIdentity}
                    {step === 2 && stepClassification}
                    {step === 3 && stepWebsite}
                    {step === 4 && stepFocus}
                    {step === 5 && reviewView}
                  </AnimatePresence>

                  {errorBanner}
                </div>
              </>
            )}
          </div>

          {footerControls}
        </div>
      </div>
    </div>
  );
}
