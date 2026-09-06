"use client";

import React, { useState, useMemo, useEffect } from "react";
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
import { PhotoCropDialog } from "@/components/auth/photo-crop-dialog";
import { PrivateAvatar } from "@/components/auth/private-avatar";
import { initialsFor } from "@/lib/photo/display-photo";
import { MAX_PHOTO_BYTES } from "@/lib/photo/constants";
import { photoErrorMessage } from "@/lib/photo/error-message";

/* ------------------------------------------------------------------ */
/*  Canonical step model                                               */
/* ------------------------------------------------------------------ */

/**
 * ONE canonical persisted step model — identical in UI, drafts, and Firestore:
 *   1 Identity · 2 Website type · 3 Website · 4 Analysis focus ·
 *   5 Personalize · 6 Review
 * onboardingCompleted=true + onboardingStep=6 are written ONLY after the audit
 * pipeline has fully succeeded (see /api/me/onboarding-complete).
 */
const TOTAL_STEPS = 6;

const STEPS = [
  { n: "01", label: "Identity" },
  { n: "02", label: "Website type" },
  { n: "03", label: "Website" },
  { n: "04", label: "Focus" },
  { n: "05", label: "Personalize" },
  { n: "06", label: "Review" },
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

/** Human date for the existing-report notice; null keeps wording generic. */
function formatReuseDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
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

/** Deterministic local site monogram — no third-party favicon service, no
 *  extra network request, no onboarding slowdown. Initial letter of the
 *  hostname in a neutral tile; identical input always renders identically. */
function SiteFavicon({ hostname }: { hostname: string }) {
  const letter = (hostname.trim().charAt(0) || "?").toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 items-center justify-center border border-[#E7E7E2] bg-[#FCFCFA] font-mono text-sm font-semibold text-[#121214]"
    >
      {letter}
    </span>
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
  website?: string;
  step?: number;
}

interface OnboardingExperienceProps {
  initial?: OnboardingInitial;
}

type Phase = "idle" | "saving" | "analyzing" | "completing";

/**
 * Truthful analysis-stage labels. The FIRST stage ("Checking recent report")
 * is accurate for both outcomes — the server reuses a recent report whenever
 * one exists, so no crawl/AI claims are shown before they are known to happen.
 */
const ANALYSIS_STAGES = [
  "Checking recent report",
  "Fetching public signals",
  "Analyzing SEO · AEO · GEO",
  "Generating insights",
  "Saving report",
];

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
  // Optional profile layer (step 5 — Personalize): photo, bio, links. All
  // optional; skipping never blocks the flow.
  const [photoUrl, setPhotoUrl] = useState(initial?.photoURL ?? "");
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoToCrop, setPhotoToCrop] = useState<File | null>(null);
  const [bio, setBio] = useState(initial?.bio ?? "");
  const [linksOpen, setLinksOpen] = useState(false);
  const [linksSaving, setLinksSaving] = useState(false);
  const [linksSavedOnce, setLinksSavedOnce] = useState(
    Boolean(initial?.links && Object.values(initial.links).some((v) => v))
  );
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
  const [url, setUrl] = useState(initial?.website ?? "");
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
  /** Truthful reuse reporting: the server returned an existing report. */
  const [reusedReport, setReusedReport] = useState(false);
  /**
   * Read-only pre-check result (GET /api/audit?url=…): a recent report for
   * this hostname already exists and is accessible to this user. The UI says
   * "Already analyzed" BEFORE anything is started — no fake crawl/AI progress
   * is ever implied. hostname is stored alongside so stale checks can't leak.
   */
  const [reuseInfo, setReuseInfo] = useState<{
    hostname: string;
    auditId: string;
    analyzedAt: string | null;
  } | null>(null);
  /** Current visible analysis stage (advances while awaiting the server). */
  const [stageIndex, setStageIndex] = useState(0);

  const isWorking = phase !== "idle";
  const parsed = useMemo(() => parseWebsiteInput(url), [url]);
  const urlState: "empty" | "invalid" | "valid" =
    url.trim() === "" ? "empty" : parsed ? "valid" : "invalid";
  const hostname = parsed?.hostname ?? "";

  /* -------- existing-report pre-check (read-only, debounced) -------- */
  const knownReuse = reuseInfo && reuseInfo.hostname === hostname ? reuseInfo : null;
  useEffect(() => {
    let cancelled = false;
    // Debounced so typing never spams the endpoint; all state updates happen
    // inside the timer/await, never synchronously in the effect body.
    const t = setTimeout(() => {
      if (!parsed) {
        setReuseInfo(null);
        return;
      }
      void (async () => {
        try {
          const token = await getIdToken();
          const res = await fetch(`/api/audit?url=${encodeURIComponent(parsed.cleanUrl)}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          });
          const data = (await res.json().catch(() => null)) as
            | { success?: boolean; reused?: boolean; auditId?: string; analyzedAt?: string | null }
            | null;
          if (cancelled) return;
          if (res.ok && data?.success && data.reused && data.auditId) {
            setReuseInfo({ hostname: parsed.hostname, auditId: data.auditId, analyzedAt: data.analyzedAt ?? null });
          } else {
            setReuseInfo(null);
          }
        } catch {
          if (!cancelled) setReuseInfo(null); // unknown → normal flow stays truthful
        }
      })();
    }, 650);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [parsed, getIdToken]);

  /* -------- truthful analysis-stage progression (no fake AI claims) --- */
  const analyzing = phase === "analyzing";
  useEffect(() => {
    if (!analyzing || reduceMotion) return; // static first stage — still truthful
    const cappedMax = ANALYSIS_STAGES.length - 1;
    const t = setInterval(() => {
      setStageIndex((i) => Math.min(i + 1, cappedMax));
    }, 3500);
    return () => clearInterval(t);
  }, [analyzing, reduceMotion]);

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
    ...(websiteType || goals || url.trim()
      ? {
          onboarding: {
            ...(websiteType ? { websiteType } : {}),
            ...(goals ? { goals } : {}),
            ...(url.trim() ? { website: url.trim() } : {}),
          },
        }
      : {}),
    onboardingStep: targetStep,
  });

  /* --------------------- optional profile layer ---------------------- */

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      setPhotoError("Use a JPEG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError("Photos must be 10MB or smaller.");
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
        | { success?: boolean; error?: string; photoURL?: string; message?: string }
        | null;
      if (res.ok && data?.success && data.photoURL) {
        setPhotoUrl(data.photoURL);
        void refreshProfile();
      } else {
        const message = photoErrorMessage(data?.error, data?.message ?? "Couldn't save your photo right now.");
        setPhotoError(message);
        throw new Error(message);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Network issue — please try again.";
      setPhotoError(message);
      throw new Error(message);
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
      const res = await fetch("/api/me/photo", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => null)) as { success?: boolean; blobCleanupPending?: boolean; error?: string; message?: string } | null;
      if (res.ok && data?.success) {
        setPhotoUrl("");
        void refreshProfile();
        if (data.blobCleanupPending) setPhotoError("Photo removed. Storage cleanup will retry automatically.");
      } else {
        setPhotoError(photoErrorMessage(data?.error, data?.message ?? "Couldn't remove your photo right now."));
      }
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

  const linkCount = Object.values(linkDrafts).filter((v) => v.trim()).length;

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
      setErrorMsg("Setup couldn't be saved.");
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
    setReusedReport(false);
    setStageIndex(0);

    // 1. Persist the final onboarding draft (Review state) — verified.
    setPhase("saving");
    const saved = await queueDraft(draftBody(TOTAL_STEPS));
    if (!saved) {
      setPhase("idle");
      setErrorMsg("Setup couldn't be saved.");
      return;
    }
    setStep(TOTAL_STEPS);

    // 2. Mark onboarding complete in database FIRST.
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
      setErrorMsg("Setup couldn't be completed. Please try again.");
      return;
    }

    // Refresh profile in background so auth state reflects onboardingCompleted
    void refreshProfile();

    // 3. Authenticated user token check
    const token = await getIdToken();
    if (!token) {
      setPhase("idle");
      setAuditFailed(true);
      setErrorMsg("Your workspace is ready, but the audit couldn't be started.");
      return;
    }

    // 4. Start the audit.
    setPhase("analyzing");
    let auditId: string | null = null;
    let wasReused = false;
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
        | {
            success?: boolean;
            auditId?: string;
            report?: Parameters<typeof cacheAuditReport>[1];
            message?: string;
            reused?: boolean;
          }
        | null;
      if (res.ok && data?.auditId) {
        auditId = data.auditId;
        wasReused = data.reused === true;
        if (data.report) cacheAuditReport(data.auditId, data.report);
      } else {
        setErrorMsg(
          data?.message || "Analysis couldn't be completed."
        );
      }
    } catch {
      // network error — recoverable below
    }

    if (!auditId) {
      setPhase("idle");
      setAuditFailed(true);
      setErrorMsg("Your workspace is ready, but the audit couldn't be started.");
      return;
    }

    // 5. Audit succeeded → navigate directly to the audit report!
    setReusedReport(wasReused);
    router.push(`/audit/${encodeURIComponent(auditId)}?onboarded=true`);
  };

  const retryCompletion = async () => {
    if (isWorking) return;
    if (pendingAuditId) {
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
      router.push(`/audit/${encodeURIComponent(pendingAuditId)}?onboarded=true`);
    } else {
      await startAnalysis();
    }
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

  /* ------------------------- progress rail -------------------------- */

  const ProgressRail = (
    <nav aria-label="Workspace setup progress" aria-hidden="false">
      <ol className="space-y-1">
        {STEPS.map((s, i) => {
          const stepNum = i + 1;
          const isDone = step > stepNum;
          const isActive = step === stepNum;
          return (
            <li key={s.label} aria-current={isActive ? "step" : undefined}>
              <span
                className={`flex items-center gap-3 py-1.5 transition-colors ${
                  isActive ? "text-[#121214]" : isDone ? "text-[#66666E]" : "text-[#B9B9B4]"
                }`}
              >
                {/* Node */}
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center border font-mono text-[9px] ${
                    isActive
                      ? "border-transparent spectrum-border p-[1.5px]"
                      : isDone
                        ? "border-[#121214] bg-[#121214] text-white"
                        : "border-[#E7E7E2] bg-white"
                  }`}
                  aria-hidden="true"
                >
                  <span
                    className={`flex h-full w-full items-center justify-center ${
                      isActive ? "bg-[#121214] text-white" : ""
                    }`}
                  >
                    {isDone ? <Check className="h-3 w-3" strokeWidth={3} /> : s.n}
                  </span>
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider whitespace-nowrap">
                  {s.n} {s.label}
                </span>
              </span>
              {isActive && (
                <span aria-hidden="true" className="mt-0.5 ml-9 block h-px w-10 spectrum-line opacity-80" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );

  /* Compact mobile progress — "Step N of 5" + line */
  const MobileProgress = (
    <div className="lg:hidden flex flex-col gap-1.5 min-w-0" aria-hidden="true">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-[10px] text-[#66666E] shrink-0 whitespace-nowrap">
          Step {step} / {TOTAL_STEPS}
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
  // Screen readers get the same information non-visually.
  const srStepStatus = (
    <p className="sr-only" aria-live="polite">
      Step {step} of {TOTAL_STEPS}: {STEPS[step - 1].label}
      {step > 1 ? `. ${step - 1} completed.` : ""}
    </p>
  );

  /* --------------------- configuration pill ------------------------- */

  const ConfigSummary =
    step >= 2 && step < TOTAL_STEPS && configRows.length > 0 ? (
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
    <motion.div key="s1" {...stepMotion} className="space-y-7 w-full">
      <div>
        <h2 className="text-2xl sm:text-[2rem] font-light tracking-tight leading-tight">
          Make this workspace <SpectralEnding>yours.</SpectralEnding>
        </h2>
        <p className="mt-2 text-sm text-[#66666E]">Only a nickname is suggested — everything else is optional.</p>
      </div>

      <div className="space-y-2 max-w-md">
        <label htmlFor="onb-name" className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
          Nickname / workspace name <span className="normal-case tracking-normal">(optional)</span>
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

      {/* Optional profile layer lives on its OWN step (05 Personalize) so the
          identity step stays focused; nothing here blocks progression. */}

      <p className="max-w-md text-xs text-[#66666E] leading-relaxed border-l-2 border-[#EFEFEA] pl-4">
        Your reports measure{" "}
        <span className="font-mono text-[11px] text-[#121214]">SEO</span>,{" "}
        <span className="font-mono text-[11px] text-[#121214]">AEO</span>, and{" "}
        <span className="font-mono text-[11px] text-[#121214]">GEO</span> visibility — with
        evidence behind every score.
      </p>
    </motion.div>
  );

  const stepPersonalize = (
    <motion.div key="s5" {...stepMotion} className="space-y-7 w-full">
      <div>
        <h2 className="text-2xl sm:text-[2rem] font-light tracking-tight leading-tight">
          Personalize your <SpectralEnding>workspace.</SpectralEnding>
        </h2>
        <p className="mt-2 text-sm text-[#66666E]">Optional — photo, bio and links. You can skip this entirely.</p>
      </div>

      <div className="max-w-md space-y-6 border border-[#EFEFEA] bg-[#FCFCFB] p-5">
        {/* Premium circular photo control */}
        <div>
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E] mb-3">
            Profile photo
          </span>
            <div className="flex items-center gap-4">
              {photoUrl ? (
                <>
                  <PrivateAvatar
                    src={photoUrl}
                    alt="Your profile"
                    width={64}
                    height={64}
                    className="h-16 w-16 rounded-full object-cover border border-[#E7E7E2]"
                    fallback={
                      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#121214] text-white text-xl font-mono font-semibold">
                        {initialsFor(userName || null, null)}
                      </span>
                    }
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 min-h-[44px] px-3 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#B9B9B4] cursor-pointer transition-colors">
                      {photoUploading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Uploading…
                        </>
                      ) : (
                        <>
                          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                          Change
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) setPhotoError("Use a JPEG, PNG or WebP image.");
                            else if (file.size > MAX_PHOTO_BYTES) setPhotoError("Photos must be 10MB or smaller.");
                            else { setPhotoError(null); setPhotoToCrop(file); }
                          }
                          e.target.value = "";
                        }}
                        disabled={photoUploading || isWorking}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void removePhoto()}
                      disabled={photoUploading || isWorking}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs font-mono text-[#66666E] hover:text-[#121214] transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                    {!photoUploading && !photoError && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-800">
                        <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                        Saved
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <label className="group/photo flex items-center gap-3 cursor-pointer min-h-[44px]">
                  <span className="relative flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-[#D4D4D0] bg-white group-hover/photo:border-[#B9B9B4] transition-colors">
                    {photoUploading ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#66666E]" aria-hidden="true" />
                    ) : (
                      <Camera className="h-4.5 w-4.5 h-[18px] w-[18px] text-[#8C8C94]" aria-hidden="true" />
                    )}
                  </span>
                  <span>
                    <span className="block text-xs font-medium text-[#121214] group-hover/photo:underline underline-offset-2">
                      {photoUploading ? "Uploading…" : "Add profile photo"}
                    </span>
                    <span className="block font-mono text-[10px] text-[#8C8C94] mt-0.5">
                      JPEG · PNG · WebP — up to 10MB
                    </span>
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) setPhotoError("Use a JPEG, PNG or WebP image.");
                        else if (file.size > MAX_PHOTO_BYTES) setPhotoError("Photos must be 10MB or smaller.");
                        else { setPhotoError(null); setPhotoToCrop(file); }
                      }
                      e.target.value = "";
                    }}
                    disabled={photoUploading || isWorking}
                  />
                </label>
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
          <div className="space-y-2">
            <label htmlFor="onb-bio" className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
              Short bio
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

          {/* Optional links — collapsed until requested */}
          <div>
            {!linksOpen ? (
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setLinksOpen(true)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#B9B9B4] transition-colors"
                >
                  Add your links
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {linksSavedOnce && linkCount > 0 && (
                  <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-emerald-800">
                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                    {linkCount} link{linkCount === 1 ? "" : "s"} added
                    <button
                      type="button"
                      onClick={() => setLinksOpen(true)}
                      className="normal-case tracking-normal text-violet-700 hover:text-black underline underline-offset-2"
                    >
                      Edit
                    </button>
                  </span>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void saveLinks()}
                    disabled={linksSaving || isWorking}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 bg-[#121214] text-white text-xs font-medium hover:bg-black transition-colors disabled:opacity-60"
                  >
                    {linksSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    Save links
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinksOpen(false)}
                    className="min-h-[44px] px-3 text-xs font-mono text-[#66666E] hover:text-[#121214] transition-colors"
                  >
                    Done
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
      </div>

      <p className="max-w-md text-xs text-[#8C8C94] leading-relaxed border-l-2 border-[#EFEFEA] pl-4">
        Everything here is optional — you can also add it later from your account page.
      </p>
    </motion.div>
  );

  const stepClassification = (
    <motion.div key="s2" {...stepMotion} className="space-y-6 w-full">
      <div>
        <h2 className="text-2xl sm:text-[2rem] font-light tracking-tight leading-tight">
          What are you <SpectralEnding>building?</SpectralEnding>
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
        <h2 className="text-2xl sm:text-[2rem] font-light tracking-tight leading-tight">
          Which website should we <SpectralEnding>analyze?</SpectralEnding>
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
            className="border border-[#EFEFEA] bg-[#FCFCFB] p-5 flex flex-wrap items-center gap-4 max-w-xl"
            aria-label={knownReuse ? `Existing report for ${hostname}` : `Website preview: ${hostname}`}
          >
            <SiteFavicon hostname={hostname} />
            <div className="min-w-0 flex-1 basis-48">
              <span className="block font-mono text-sm text-[#121214] truncate">{hostname}</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#66666E] mt-0.5">
                {knownReuse ? (
                  <>
                    <span className="spectral-dot !h-1.5 !w-1.5" aria-hidden="true" />
                    Already analyzed
                    {formatReuseDate(knownReuse.analyzedAt) && (
                      <> · Last analyzed {formatReuseDate(knownReuse.analyzedAt)}</>
                    )}
                  </>
                ) : (
                  <>
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                    Ready to analyze
                  </>
                )}
              </span>
            </div>
            {knownReuse && (
              <Link
                href={`/audit/${encodeURIComponent(knownReuse.auditId)}`}
                className="shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors"
              >
                Open existing report →
              </Link>
            )}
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
        <h2 className="text-2xl sm:text-[2rem] font-light tracking-tight leading-tight">
          What do you want to <SpectralEnding>understand?</SpectralEnding>
        </h2>
        <p className="mt-2 text-sm text-[#66666E]">
          Comprehensive covers everything; focused modes go deeper on one layer.
        </p>
      </div>

      <div className="space-y-3">
        <OnboardingOptionCard
          id="all"
          title="Comprehensive"
          badge="Recommended · SEO + AEO + GEO"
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
    <motion.div key="s6" {...stepMotion} className="max-w-lg mx-auto w-full space-y-8">
      <div className="space-y-2.5">
        <h2 className="text-2xl sm:text-[2rem] font-light tracking-tight leading-tight">
          You&apos;re ready to see where you <SpectralEnding>stand.</SpectralEnding>
        </h2>
        <p className="text-sm text-[#66666E]">Review your setup — everything stays editable.</p>
      </div>

      <dl className="border-y border-[#EFEFEA] divide-y divide-[#EFEFEA]">
        {[
          { label: "Nickname", value: userName.trim() || "Not added", editStep: 1 as number | null, configured: Boolean(userName.trim()) },
          { label: "Website", value: hostname || "—", editStep: 3 as number | null, configured: Boolean(hostname) },
          { label: "Type", value: websiteType ? TYPE_LABELS[websiteType] : "—", editStep: 2 as number | null, configured: Boolean(websiteType) },
          { label: "Focus", value: goals ? FOCUS_LABELS[goals] : "—", editStep: 4 as number | null, configured: Boolean(goals) },
          { label: "Photo", value: photoUrl ? "Added" : "Not added", editStep: 5 as number | null, configured: Boolean(photoUrl) },
          { label: "Bio", value: bio.trim() ? bio.trim() : "Not added", editStep: 5 as number | null, configured: Boolean(bio.trim()) },
          { label: "Links", value: linkCount > 0 ? `${linkCount} added` : "Not added", editStep: 5 as number | null, configured: linkCount > 0 },
        ].map((row) => (
          <div key={row.label} className="py-4 grid grid-cols-[88px_1fr_auto] items-baseline gap-3">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-[#9E9EA4]">{row.label}</dt>
            <dd className={`text-sm break-words min-w-0 ${row.configured ? "text-[#121214]" : "text-[#B9B9B4]"}`}>
              {row.value}
            </dd>
            <button
              type="button"
              onClick={() => {
                if (row.editStep) {
                  // Profile fields live on step 05 Personalize.
                  if (row.label === "Links") setLinksOpen(true);
                  void goTo(row.editStep);
                }
              }}
              disabled={isWorking}
              className="font-mono text-[10px] uppercase tracking-wider text-violet-700 hover:text-black transition-colors cursor-pointer disabled:opacity-50"
            >
              Edit →
            </button>
          </div>
        ))}
      </dl>

      {/* Visual ready summary — strongest CTA context in onboarding */}
      {hostname && (
        <div className="border border-[#EFEFEA] bg-white p-6 space-y-4">
          <span className="block font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
            {knownReuse ? "Already analyzed" : "You're ready"}
          </span>
          <div className="flex items-center gap-3">
            <SiteFavicon hostname={hostname} />
            <span className="font-mono text-base text-[#121214] truncate">{hostname}</span>
          </div>
          {knownReuse ? (
            <div className="space-y-2.5">
              <p className="text-xs text-[#66666E] leading-relaxed">
                This website was analyzed recently
                {formatReuseDate(knownReuse.analyzedAt) ? ` on ${formatReuseDate(knownReuse.analyzedAt)}` : ""}. Your
                existing report will open — nothing is re-analyzed.
              </p>
              <Link
                href={`/audit/${encodeURIComponent(knownReuse.auditId)}`}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors"
              >
                Open existing report →
              </Link>
            </div>
          ) : (
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {(goals === "all" || goals === "seo"
                ? ["SEO"]
                : []
              )
                .concat(goals === "all" || goals === "aeo" ? ["AEO"] : [])
                .concat(goals === "all" || goals === "geo" ? ["GEO"] : [])
                .map((layer) => (
                  <li key={layer} className="flex items-center gap-1.5 text-xs text-[#66666E]">
                    <Check className="h-3.5 w-3.5 text-[#121214] shrink-0" strokeWidth={2.5} aria-hidden="true" />
                    {layer}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      <div className="text-center">
        {hostname && websiteType && goals ? (
          <button
            type="button"
            onClick={startAnalysis}
            disabled={isWorking}
            className="group cursor-pointer disabled:opacity-70 outline-none w-full sm:w-auto"
          >
            <AiAccent variant="border" intensity="active">
              <span className="px-7 py-3 min-h-[46px] inline-flex items-center justify-center gap-2.5 text-xs font-medium text-white w-full sm:w-auto">
                {phase === "analyzing" ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-violet-300 animate-pulse" aria-hidden="true" />
                    <span>{knownReuse ? "Opening your report…" : `Analyzing ${hostname}…`}</span>
                  </>
                ) : phase === "saving" ? (
                  <span>Saving your setup…</span>
                ) : phase === "completing" ? (
                  <span>{reusedReport ? "Opening your report…" : "Finalizing your workspace…"}</span>
                ) : knownReuse ? (
                  <>
                    <span>Open existing report</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-violet-300 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </>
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
        ) : (
          <button
            type="button"
            onClick={() => void goTo(3)}
            disabled={isWorking}
            className="inline-flex items-center gap-2 min-h-[46px] px-6 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors disabled:opacity-60"
          >
            Complete missing details
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </motion.div>
  );

  /* ------------------- working / analysis state ---------------------- */
  /* Compact system state — truthful stage labels, subtle motion.        */

  const stageLabel =
    phase === "saving"
      ? "Saving your setup…"
      : phase === "analyzing"
        ? reusedReport || knownReuse
          ? "Opening existing report"
          : ANALYSIS_STAGES[stageIndex]
        : phase === "completing"
          ? reusedReport
            ? "Opening report"
            : "Preparing your workspace…"
          : "";

  const workingState = (
    <motion.div
      key="working"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: dur(0.25) }}
      className="flex-1 flex items-center justify-center py-14 px-4"
      role="status"
      aria-live="polite"
    >
      <div className="w-full max-w-[260px] text-left">
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#9E9EA4]">Rankly</span>
        <div aria-hidden="true" className="my-2.5 h-px w-full spectrum-line opacity-60" />
        <p className="font-mono text-sm text-[#121214]">{stageLabel}</p>
        <div className="mt-4 h-[3px] w-full bg-[#EFEFEA] overflow-hidden">
          {!reduceMotion ? (
            <motion.div
              className="h-full w-1/3 spectrum-line"
              animate={{ x: ["-100%", "320%"] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            />
          ) : (
            <div className="h-full w-full spectrum-line" style={{ transform: "none" }} />
          )}
        </div>
        {phase === "analyzing" && !reusedReport && !knownReuse && (
          <p className="mt-3 text-[11px] text-[#8C8C94] leading-relaxed">
            Public signals for <span className="font-mono">{hostname}</span>. Usually under a minute.
          </p>
        )}
      </div>
    </motion.div>
  );

  /* ------------------------ action area ------------------------------ */
  /* EVERY step gets a predictable action area — including step 1, which
     previously had no visible Continue. Sticky bottom bar on mobile.     */

  const canContinue =
    (step === 1) ||
    (step === 2 && Boolean(websiteType)) ||
    (step === 3 && Boolean(parsed)) ||
    (step === 4 && Boolean(goals)) ||
    (step === 5); // Personalize is optional — never blocks

  const primaryLabel = step === 5 ? "Review setup" : "Continue";
  const showPrimary = step < TOTAL_STEPS; // Review's own CTA replaces it

  const actionArea = !isWorking ? (
    <div
      className={
        "sticky bottom-0 z-10 mt-auto -mx-5 sm:-mx-8 px-5 sm:px-8 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] bg-[#FBFBFA]/95 backdrop-blur border-t border-[#EFEFEA] " +
        "lg:static lg:bg-transparent lg:backdrop-blur-none lg:border-t-0 lg:p-0 lg:pt-5 lg:pb-1 lg:-mx-0 lg:px-0"
      }
    >
      <div className="flex items-center justify-between gap-4">
        {step > 1 ? (
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 text-xs font-mono text-[#66666E] hover:text-[#121214] transition-colors cursor-pointer min-h-[44px]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void goTo(2)}
            className="inline-flex items-center gap-1 text-xs font-mono text-[#8C8C94] hover:text-[#121214] transition-colors cursor-pointer min-h-[44px]"
          >
            Skip for now
          </button>
        )}

        <div className="flex items-center gap-3">
          {step === 5 && (
            <button
              type="button"
              onClick={() => void goTo(6)}
              className="inline-flex items-center text-xs font-mono text-[#8C8C94] hover:text-[#121214] transition-colors cursor-pointer min-h-[44px] px-2"
            >
              Skip for now
            </button>
          )}

          {showPrimary && (
            <button
              type="button"
              onClick={handleNext}
              disabled={!canContinue}
              aria-disabled={!canContinue}
              className="group inline-flex items-center justify-center gap-2 bg-[#121214] text-white min-w-[128px] px-6 py-3 min-h-[46px] text-xs font-medium hover:bg-black transition-colors cursor-pointer enabled:hover:cursor-pointer disabled:opacity-40 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
            >
              <span>{primaryLabel}</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>
      {errorMsg && pendingNavStep !== null && !auditFailed && !completionFailed && (
        <p role="alert" className="mt-2 text-[11px] text-rose-800 font-mono flex items-center gap-1.5">
          <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
          {errorMsg}
        </p>
      )}
    </div>
  ) : null;

  /* ------------------------ error banners --------------------------- */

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
          <div className="space-y-1 font-mono">
            <div className="flex items-center gap-2 text-emerald-800 font-semibold text-[11px] uppercase tracking-wider">
              <Check className="h-3.5 w-3.5" />
              <span>Onboarding complete</span>
            </div>
            <div className="flex items-start gap-2 pt-1 text-amber-900">
              <AlertCircle className="h-3.5 w-3.5 mt-px shrink-0 text-amber-700" aria-hidden="true" />
              <span>{errorMsg || "Your workspace is ready, but the audit couldn't be started."}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={startAnalysis}
              className="inline-flex items-center gap-1.5 bg-[#121214] text-white px-4 py-2 min-h-[40px] text-xs font-medium hover:bg-black transition-colors cursor-pointer"
            >
              <span>Analyze your website</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <Link
              href={`/?url=${encodeURIComponent(url.trim())}`}
              className="inline-flex items-center gap-1 border border-[#D4D4D0] bg-white text-[#121214] px-4 py-2 min-h-[40px] text-xs font-medium hover:border-[#B9B9B4] transition-colors cursor-pointer"
            >
              Analyze from homepage
            </Link>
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

    // Generic save failures surface inline in the action area (above).
    return null;
  })();

  /* ----------------------------- shell ------------------------------- */
  /*
   * Desktop (lg+): intentional two-part composition —
   *   LEFT  quiet statement + vertical progress rail
   *   RIGHT step content (≤ 640px) + persistent action area
   * Mobile (<lg): stacked — logo → step/progress → headline → content →
   *   sticky bottom action bar.
   */

  return (
    <div className="relative min-h-[100dvh] flex flex-col bg-[#FBFBFA]">
      {/* Header — logo + mobile progress (desktop progress lives in the rail) */}
      <header className="shrink-0 border-b border-[#EFEFEA] bg-[#FBFBFA]">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 py-4 flex items-center gap-6">
          <Link href="/" aria-label="Rankly home" className="inline-flex shrink-0 hover:opacity-80 transition-opacity">
            <RanklyLogo height={14} priority />
          </Link>
          <div className="lg:hidden flex-1 min-w-0">{MobileProgress}</div>
          {srStepStatus}
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 flex-1 flex flex-col lg:flex-row lg:items-stretch py-6 sm:py-10 lg:py-16 gap-8 lg:gap-20">
        {/* LEFT — contextual statement + vertical rail (desktop only) */}
        <aside className="hidden lg:flex lg:flex-col lg:justify-center lg:w-72 xl:w-80 shrink-0">
          <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E] inline-flex items-center gap-2">
            <span className="spectral-dot !h-1.5 !w-1.5" aria-hidden="true" />
            Rankly Workspace
          </span>
          <p className="mt-4 text-xl font-light tracking-tight leading-snug text-balance">
            Let&apos;s set up the information Rankly needs to understand{" "}
            <SpectralEnding>your site.</SpectralEnding>
          </p>
          <div className="mt-10">{ProgressRail}</div>
        </aside>

        {/* RIGHT — step content + persistent actions */}
        <section
          aria-label="Workspace setup"
          className="flex-1 flex flex-col min-w-0 lg:max-w-[640px] w-full"
        >
          {/* Mobile step heading context */}
          <div className="lg:hidden mb-5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] inline-flex items-center gap-2">
              <span className="spectral-dot !h-1.5 !w-1.5" aria-hidden="true" />
              Workspace Setup · {STEPS[step - 1].label}
            </span>
          </div>

          <div className="flex-1 flex flex-col">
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
                    {step === 5 && stepPersonalize}
                    {step === 6 && reviewView}
                  </AnimatePresence>

                  {/* Non-action errors (audit/completion recovery) */}
                  {(auditFailed || completionFailed) && errorBanner}
                  {/* Generic navigation-save failure, when not tied to the bar */}
                  {!auditFailed && !completionFailed && errorMsg && pendingNavStep === null && (
                    <motion.p
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      role="alert"
                      className="mt-5 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-mono flex items-center gap-2"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {errorMsg}
                    </motion.p>
                  )}
                </div>
              </>
            )}
          </div>

          {actionArea}
        </section>
      </div>
      <PhotoCropDialog file={photoToCrop} onCancel={() => setPhotoToCrop(null)} onSave={pickPhoto} />
    </div>
  );
}
