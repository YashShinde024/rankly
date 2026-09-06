"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, RotateCcw } from "lucide-react";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { useAuth } from "@/components/auth/auth-provider";
import { authenticatedFetch } from "@/lib/firebase/api";

type Phase = "idle" | "processing" | "reauth" | "failure";

/**
 * Dedicated recovery state for deactivated accounts (TEST 2/3).
 *
 * Shown when the server-managed profile reports accountStatus=deactivated.
 * Reactivation flips the server-side status back to active — it never
 * recreates the profile or touches data. If the session is too stale for
 * the server's recent-login check, the user signs in again (a fresh sign-in
 * satisfies recency) instead of any client-side bypass.
 */
export function ReactivateView() {
  const router = useRouter();
  const { user, loading: authLoading, profile, refreshProfile, signOutUser } = useAuth();
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState<string | null>(null);

  const reactivate = async () => {
    setPhase("processing");
    setMessage(null);
    try {
      const res = await authenticatedFetch("/api/account/reactivate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => null)) as
        | { success?: boolean; message?: string; error?: string }
        | null;
      if (!res.ok || !data?.success) {
        if (data?.error === "REAUTH_REQUIRED" || res.status === 401) {
          setPhase("reauth");
          return;
        }
        setPhase("failure");
        setMessage(data?.message ?? "Couldn't restore your workspace right now.");
        return;
      }
      await refreshProfile();
      // Normal routing resumes — the workspace is whole again.
      router.replace("/account");
    } catch {
      setPhase("failure");
      setMessage("Network issue — please check your connection and try again.");
    }
  };

  if (authLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-6 w-56 bg-[#EFEFEA] animate-pulse rounded-sm" />
        <div className="h-24 border border-[#EFEFEA] bg-white animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-5 text-center">
        <h1 className="text-xl sm:text-2xl font-light tracking-tight">
          Your Rankly account is <SpectralEnding>deactivated.</SpectralEnding>
        </h1>
        <p className="text-xs text-[#66666E] leading-relaxed">
          Sign in to restore your workspace. Your reports were not deleted.
        </p>
        <Link
          href="/login?next=/account/reactivate"
          className="inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
        >
          Sign in to continue
        </Link>
      </div>
    );
  }

  // A grace-period deletion is a different state with its own dedicated page.
  if (profile && profile.accountStatus === "deleting") {
    router.replace("/account/deletion-pending");
    return null;
  }

  // Already restored — normal workspace routing applies.
  if (profile && profile.accountStatus === "active") {
    return (
      <div className="space-y-5 text-center">
        <h1 className="text-xl sm:text-2xl font-light tracking-tight">Your workspace is active.</h1>
        <button
          type="button"
          onClick={() => router.replace("/account")}
          className="inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
        >
          Go to your workspace
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <span className="font-mono text-[10px] uppercase tracking-widest text-[#66666E] inline-flex items-center gap-2">
        <span className="spectral-dot" aria-hidden="true" />
        Workspace deactivated
      </span>
      <h1 className="text-2xl sm:text-3xl font-light tracking-tight">
        Your Rankly workspace is <SpectralEnding>currently disabled.</SpectralEnding>
      </h1>
      <p className="text-sm text-[#66666E] leading-relaxed">
        Nothing has been deleted — your reports, profile, and settings are retained
        under the normal retention policy and will be right here after reactivation.
        Reactivate to restore full access.
      </p>

      {phase === "reauth" && (
        <div role="alert" className="p-3 border border-amber-300 bg-amber-50 text-xs text-amber-900 space-y-2">
          <p>For security, please sign in again to restore your workspace.</p>
          <Link
            href="/login?next=/account/reactivate"
            className="inline-flex items-center justify-center min-h-[44px] border border-amber-400 bg-white px-4 text-amber-950 font-medium hover:bg-amber-100 transition-colors"
          >
            Sign in again
          </Link>
        </div>
      )}

      {phase === "failure" && message && (
        <p role="alert" className="p-3 border border-rose-200 bg-rose-50 text-xs text-rose-800">{message}</p>
      )}

      <div className="flex flex-col gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => void reactivate()}
          disabled={phase === "processing"}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors disabled:opacity-60"
        >
          {phase === "processing" ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Restoring workspace…</span>
            </>
          ) : phase === "failure" ? (
            <>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry reactivation</span>
            </>
          ) : (
            <span>Reactivate account</span>
          )}
        </button>
        <Link
          href="/login?next=/account/reactivate"
          className="inline-flex items-center justify-center min-h-[44px] border border-[#D4D4D0] bg-white px-6 py-3 text-xs font-medium text-[#66666E] hover:border-[#121214] hover:text-[#121214] transition-colors"
        >
          Use a different account
        </Link>
        {user && (
          <button
            type="button"
            onClick={() => void signOutUser().then(() => router.replace("/account/reactivate"))}
            className="inline-flex items-center justify-center min-h-[44px] px-6 py-3 text-xs font-mono text-[#8C8C94] hover:text-[#121214] transition-colors cursor-pointer"
          >
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}
