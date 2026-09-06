"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { useAuth } from "@/components/auth/auth-provider";
import { authenticatedFetch } from "@/lib/firebase/api";

type StatusState =
  | { phase: "loading" }
  | { phase: "ready"; scheduledFor: string | null }
  | { phase: "not-pending" }
  | { phase: "error" };

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

/**
 * Grace-period deletion state (`/account/deletion-pending`).
 *
 * Shown INSTEAD of the workspace while accountStatus=deleting: every product
 * API stays blocked server-side, but the user can always see their scheduled
 * date here and cancel deletion (restoring full access) any time before it.
 */
export function DeletionPendingView() {
  const router = useRouter();
  const { user, loading, profile, profileLoading, signOutUser } = useAuth();
  const [status, setStatus] = useState<StatusState>({ phase: "loading" });
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login?next=/account/deletion-pending");
  }, [loading, user, router]);

  useEffect(() => {
    if (!profileLoading && profile && profile.accountStatus === "active") {
      router.replace("/account");
    } else if (!profileLoading && profile && profile.accountStatus === "deactivated") {
      router.replace("/account/reactivate");
    }
  }, [profileLoading, profile, router]);

  const loadStatus = useCallback(async () => {
    setStatus({ phase: "loading" });
    try {
      const res = await authenticatedFetch("/api/account/deletion-status");
      const data = (await res.json().catch(() => null)) as {
        success?: boolean;
        accountStatus?: string;
        deletionScheduledFor?: string | null;
      } | null;
      if (!res.ok || !data?.success) {
        setStatus({ phase: "error" });
        return;
      }
      if (data.accountStatus !== "deleting") {
        setStatus({ phase: "not-pending" });
        return;
      }
      setStatus({ phase: "ready", scheduledFor: data.deletionScheduledFor ?? null });
    } catch {
      setStatus({ phase: "error" });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user) void loadStatus();
  }, [user, loadStatus]);

  const cancelDeletion = async () => {
    setCancelling(true);
    setCancelError(null);
    try {
      const res = await authenticatedFetch("/api/account/cancel-deletion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        message?: string;
      } | null;
      if (!res.ok || !data?.success) {
        setCancelError(
          data?.error === "DELETION_WINDOW_EXPIRED"
            ? "The grace period has ended and this account can no longer be restored."
            : data?.error === "REAUTH_REQUIRED"
              ? "For security, please sign in again, then cancel deletion."
              : data?.message ?? "Couldn't cancel deletion right now."
        );
        return;
      }
      setCancelled(true);
      router.replace("/account");
    } catch {
      setCancelError("Network issue — please check your connection and try again.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />
        <main className="mx-auto max-w-2xl px-6 py-16">
          <section aria-label="Account scheduled for deletion" className="border border-rose-200 bg-white p-6 sm:p-8 space-y-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#66666E] inline-flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
              Account lifecycle
            </p>
            <h1 className="text-2xl sm:text-3xl font-light tracking-tight">
              Your account is scheduled for deletion.
            </h1>

            {status.phase === "loading" && (
              <div className="space-y-2" aria-busy="true">
                <div className="h-4 w-56 bg-[#EFEFEA] animate-pulse rounded-sm" />
                <div className="h-3 w-72 bg-[#F3F3EF] animate-pulse rounded-sm" />
              </div>
            )}

            {status.phase === "ready" && (
              <>
                <p className="text-sm text-[#66666E] leading-relaxed">
                  {status.scheduledFor ? (
                    <>
                      Deletion scheduled for{" "}
                      <strong className="text-[#121214]">{formatDate(status.scheduledFor)}</strong>.
                    </>
                  ) : (
                    <>A deletion is pending on your account.</>
                  )}{" "}
                  Your account and its data will be permanently deleted after the grace period.
                </p>
                <p className="text-xs text-[#8C8C94] leading-relaxed">
                  Audits, reports, profile, photo, and sign-in credentials are destroyed by the
                  scheduled cleanup — including any public certification rows tied to your audits,
                  which stop verifying immediately.
                </p>
                {cancelError && (
                  <p role="alert" className="text-xs text-rose-800 bg-rose-50 border border-rose-200 p-2.5">
                    {cancelError}
                  </p>
                )}
                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void cancelDeletion()}
                    disabled={cancelling}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 bg-[#121214] text-white text-xs font-medium hover:bg-black transition-colors disabled:opacity-60"
                  >
                    {cancelling ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        Cancelling…
                      </>
                    ) : (
                      "Cancel deletion"
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutUser().then(() => router.replace("/"))}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 border border-[#D4D4D0] bg-white text-xs font-medium text-[#66666E] hover:border-[#121214] hover:text-[#121214] transition-colors"
                  >
                    Sign out
                  </button>
                </div>
              </>
            )}

            {status.phase === "not-pending" && (
              <div className="space-y-3">
                <p className="inline-flex items-center gap-1.5 text-sm text-emerald-800">
                  <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                  No deletion is pending on this account.
                </p>
                <div>
                  <Link
                    href="/account"
                    className="inline-flex items-center justify-center min-h-[44px] bg-[#121214] text-white px-6 py-3 text-xs font-medium hover:bg-black transition-colors"
                  >
                    Go to your workspace
                  </Link>
                </div>
              </div>
            )}

            {status.phase === "error" && (
              <div className="space-y-3">
                <p role="alert" className="text-sm text-[#66666E]">
                  Couldn&apos;t load deletion status just now.
                </p>
                <button
                  type="button"
                  onClick={() => void loadStatus()}
                  className="inline-flex items-center justify-center min-h-[44px] px-5 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors"
                >
                  Try again
                </button>
              </div>
            )}

            {cancelled && (
              <p role="status" className="text-sm text-emerald-800">
                Deletion cancelled — restoring your workspace…
              </p>
            )}
          </section>
        </main>
      </div>
      <Footer />
    </div>
  );
}
