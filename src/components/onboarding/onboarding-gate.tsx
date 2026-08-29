"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { MailOpen, RefreshCw, ArrowLeft, ShieldCheck } from "lucide-react";
import { RanklyLogo } from "@/components/ui/rankly-logo";
import { useAuth } from "@/components/auth/auth-provider";
import { getDisplayPhotoUrl } from "@/lib/photo/display-photo";
import {
  OnboardingExperience,
  type OnboardingInitial,
} from "@/components/onboarding/onboarding-experience";

/**
 * OnboardingGate — flow controller for /onboarding.
 *
 * States:
 *  1. auth loading            → skeleton
 *  2. not authenticated       → redirect to /login?next=/onboarding
 *  3. email/password unverified → inline verification card
 *  4. profile loading         → skeleton
 *  5. onboardingCompleted     → redirect to home (analyze directly)
 *  6. otherwise               → wizard (restoring saved progress)
 */
export function OnboardingGate() {
  const router = useRouter();
  const {
    user,
    loading,
    profile,
    profileLoading,
    profileError,
    refreshProfile,
    sendVerificationEmail,
    refreshVerification,
    signOutUser,
  } = useAuth();
  const [retrying, setRetrying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login?next=/onboarding");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  /* ─── loading ─── */
  if (loading || !user) {
    return <OnboardingSkeleton label="Checking your session…" />;
  }

  /* ─── unverified email (password accounts) ─── */
  if (!user.emailVerified && user.email) {
    return (
      <div className="relative min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              "radial-gradient(50% 45% at 18% 12%, rgba(139,92,246,0.05), transparent 70%)",
          }}
        />
        <main className="relative flex-1 flex items-center justify-center px-4 py-12">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="w-full max-w-md bg-white border border-[#EFEFEA] shadow-[0_1px_2px_rgba(18,18,20,0.04),0_16px_48px_-16px_rgba(18,18,20,0.08)] p-8 space-y-7 text-center relative overflow-hidden"
          >
            <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-80" />
            <div className="flex justify-center">
              <span className="relative flex items-center justify-center h-14 w-14 border border-[#EFEFEA] bg-white overflow-hidden">
                <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-80" />
                <MailOpen className="h-5 w-5 text-[#121214]" aria-hidden="true" />
              </span>
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-light tracking-tight">Verify your <span className="spectral-text">email.</span></h1>
              <p className="text-xs text-[#66666E] leading-relaxed">
                One quick check and your workspace is ready — your onboarding progress is saved.
              </p>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs" role="alert">
                {error}
              </div>
            )}
            {notice && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs" role="status">
                {notice}
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                onClick={async () => {
                  setChecking(true);
                  setError(null);
                  try {
                    const verified = await refreshVerification();
                    if (verified) {
                      void refreshProfile();
                    } else {
                      setNotice("We haven't detected verification yet. Click the link in your email, then try again.");
                    }
                  } finally {
                    setChecking(false);
                  }
                }}
                disabled={checking}
                className="group w-full inline-flex items-center justify-center gap-2 bg-[#121214] px-4 py-3 min-h-[46px] text-xs font-medium text-white hover:bg-black transition-colors cursor-pointer disabled:opacity-60 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} aria-hidden="true" />
                <span>{checking ? "Checking…" : "I've verified my email"}</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  if (resendCooldown > 0) return;
                  setError(null);
                  try {
                    await sendVerificationEmail();
                    setNotice("Verification email sent again.");
                    setResendCooldown(60);
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Couldn't resend the email right now.");
                    setResendCooldown(20);
                  }
                }}
                disabled={resendCooldown > 0}
                className="w-full inline-flex items-center justify-center gap-2 border border-[#D4D4D0] bg-white px-4 py-3 min-h-[46px] text-xs font-medium text-[#121214] hover:border-[#B9B9B4] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
              >
                {resendCooldown > 0 ? `Resend available in ${resendCooldown}s` : "Resend verification email"}
              </button>
            </div>

            <button
              type="button"
              onClick={async () => {
                await signOutUser();
                router.replace("/login?next=/onboarding");
              }}
              className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#8C8C94] hover:text-[#121214] underline underline-offset-2 cursor-pointer"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              Use a different account
            </button>
          </motion.div>
        </main>
      </div>
    );
  }

  /* ─── profile loading → keep wizard hidden until we know resume state ─── */
  if (profileLoading || profile === null) {
    // Profile fetch failed (server/config issue) → explicit error + retry.
    // NEVER remain stuck on "Preparing workspace".
    if (!profileLoading && profileError && user?.emailVerified !== false) {
      return (
        <div className="min-h-screen bg-[#FBFBFA] flex items-center justify-center px-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-md bg-white border border-[#EFEFEA] p-8 space-y-5 text-center relative overflow-hidden"
          >
            <span aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] spectrum-line opacity-80" />
            <div className="space-y-2.5">
              <h1 className="text-xl font-light tracking-tight">We couldn&apos;t finish setting up your <span className="spectral-text">workspace.</span></h1>
              <p className="text-xs text-[#66666E] leading-relaxed">
                Your account was created, but Rankly couldn&apos;t load your workspace
                settings. This is temporary — please try again.
              </p>
            </div>
            <div className="space-y-3">
              <button
                type="button"
                onClick={async () => {
                  setRetrying(true);
                  await refreshProfile();
                  setRetrying(false);
                }}
                disabled={retrying}
                className="w-full inline-flex items-center justify-center gap-2 bg-[#121214] px-4 py-3 min-h-[46px] text-xs font-medium text-white hover:bg-black transition-colors cursor-pointer disabled:opacity-60 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
              >
                {retrying ? "Retrying…" : "Try again"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await signOutUser();
                  router.replace("/login?next=/onboarding");
                }}
                className="text-[11px] font-mono text-[#8C8C94] hover:text-[#121214] underline underline-offset-2 cursor-pointer min-h-[36px]"
              >
                Sign out
              </button>
            </div>
          </motion.div>
        </div>
      );
    }
    return <OnboardingSkeleton label="Preparing your workspace…" />;
  }

  return <OnboardingGateReady profile={profile} user={user} />;
}

interface UserAuthSubset {
  email: string | null;
  photoURL: string | null;
}

function OnboardingGateReady({
  profile,
  user,
}: {
  profile: NonNullable<ReturnType<typeof useAuth>["profile"]>;
  user: UserAuthSubset;
}) {
  const router = useRouter();
  const [alreadyCompleted] = useState(() => profile.onboardingCompleted);

  useEffect(() => {
    if (alreadyCompleted) {
      // Returning, already-set-up users go straight to home.
      router.replace("/");
    }
  }, [alreadyCompleted, router]);

  /* ─── completed users never see the wizard ─── */
  if (alreadyCompleted) {
    return (
      <div className="min-h-screen bg-[#FBFBFA] flex items-center justify-center px-4">
        <Link href="/" className="inline-flex hover:opacity-80 transition-opacity">
          <RanklyLogo height={16} />
        </Link>
      </div>
    );
  }

  /* ─── wizard with restored progress ─── */
  const initial: OnboardingInitial = {
    nickname: profile.nickname ?? undefined,
    bio: profile.bio ?? undefined,
    links: profile.links ?? undefined,
    photoURL: getDisplayPhotoUrl({
      profilePhotoURL: profile.photoURL,
      profilePhotoSource: profile.photoSource,
      providerPhotoURL: user.photoURL,
    }) ?? undefined,
    websiteType: profile.onboarding.websiteType ?? undefined,
    goals: profile.onboarding.goals ?? undefined,
    website: profile.onboarding.website ?? undefined,
    step: Math.max(1, Math.min(6, profile.onboardingStep || 1)),
  };

  return (
    <div className="relative min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col">
      {/* Faint dot-grid + radial lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage: "radial-gradient(circle, #E3E3DE 1px, transparent 1px)",
          backgroundSize: "26px 26px",
          opacity: 0.35,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[60vh]"
        style={{
          background:
            "radial-gradient(55% 55% at 50% 15%, rgba(139,92,246,0.06), rgba(59,130,246,0.035) 45%, transparent 75%)",
        }}
      />

      <main className="relative flex-1 mx-auto w-full max-w-[1160px] px-4 sm:px-6 py-8 sm:py-12 flex flex-col">
        <div className="mb-6 flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
          <ShieldCheck className="h-3.5 w-3.5 text-violet-600" aria-hidden="true" />
          <span>Workspace setup</span>
          <span className="text-[#D4D4D0]">·</span>
          <span className="truncate">Signed in as {user.email}</span>
        </div>
        <div className="flex-1">
          <OnboardingExperience initial={initial} />
        </div>
      </main>
    </div>
  );
}

function OnboardingSkeleton({ label }: { label: string }) {
  return (
    <div
      className="min-h-screen bg-[#FBFBFA] flex flex-col items-center justify-center px-4 space-y-5"
      role="status"
      aria-busy="true"
      aria-label={label}
    >
      <RanklyLogo height={16} priority />
      <span className="font-mono text-[11px] text-[#66666E]">{label}</span>
      <div className="w-40 h-[3px] bg-[#EFEFEA] overflow-hidden">
        <div className="h-full w-1/3 spectrum-line animate-pulse" />
      </div>
    </div>
  );
}
