"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Loader2, ShieldAlert, UserRoundX } from "lucide-react";
import { authenticatedFetch } from "@/lib/firebase/api";
import { useAuth } from "@/components/auth/auth-provider";

/**
 * ACCOUNT LIFECYCLE — deactivate (reversible) and permanent deletion.
 *
 * Security/UX contract:
 *  - destructive actions are never one-click: both use an accessible
 *    confirmation sheet; deletion additionally requires typing
 *    "DELETE MY ACCOUNT";
 *  - identity/recency/rate limits are enforced server-side — this UI only
 *    renders the outcomes;
 *  - muted warning styling (amber for deactivate, quiet red for delete);
 *    destructive controls are visually de-emphasised;
 *  - explicit state machine per action: idle → confirming → processing →
 *    success/failure(retry).
 */

const DELETE_PHRASE = "DELETE MY ACCOUNT";

type Phase = "idle" | "confirming" | "processing" | "failure";

function LifecycleDialog({
  title,
  children,
  onClose,
  labelledBy,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  labelledBy: string;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);

  // Focus management: initial focus lands on the SAFE (cancel) control so
  // pressing Enter can never trigger destruction without deliberate action.
  useEffect(() => {
    dialogRef.current?.querySelector<HTMLElement>("[data-autofocus-cancel]")?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === "Tab") {
      // Minimal focus trap.
      const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled])'
      );
      if (!focusables || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-6"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={`${labelledBy}-desc`}
        onKeyDown={handleKeyDown}
        className="w-full sm:max-w-md bg-white border border-[#EFEFEA] shadow-[0_12px_48px_rgba(18,18,20,0.18)] p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
      >
        <h2 id={labelledBy} className="text-base font-medium text-[#121214] tracking-tight">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

export function AccountLifecycleSection() {
  const router = useRouter();
  const { signOutUser } = useAuth();

  const [deactivatePhase, setDeactivatePhase] = useState<Phase>("idle");
  const [deletePhase, setDeletePhase] = useState<Phase>("idle");
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState<string | null>(null);

  /* ---------------------------- deactivate ---------------------------- */

  const performDeactivate = async () => {
    setDeactivatePhase("processing");
    setError(null);
    try {
      const res = await authenticatedFetch("/api/account/deactivate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => null)) as
        | { success?: boolean; message?: string; error?: string }
        | null;
      if (!res.ok || !data?.success) {
        setDeactivatePhase("failure");
        setError(
          data?.error === "REAUTH_REQUIRED"
            ? "For security, please sign in again, then deactivate from your account page."
            : data?.message ?? "Couldn't deactivate your account right now."
        );
        return;
      }
      // Reversible — workspace hidden; reports retained per policy. Revoke the
      // client session and mark local auth state unavailable, then land on the
      // DEDICATED deactivated state (never back into an active workspace).
      try {
        sessionStorage.setItem("rankly_workspace_deactivated", "1");
      } catch {}
      await signOutUser();
      router.replace("/account/reactivate");
    } catch {
      setDeactivatePhase("failure");
      setError("Network issue — please check your connection and try again.");
    }
  };

  /* ------------------------------ delete ------------------------------ */

  const performDelete = async () => {
    setDeletePhase("processing");
    setError(null);
    try {
      const res = await authenticatedFetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: confirmText }),
      });
      const data = (await res.json().catch(() => null)) as
        | { success?: boolean; message?: string; error?: string; deletionScheduledFor?: string }
        | null;
      if (!res.ok || !data?.success) {
        setDeletePhase("failure");
        setError(
          data?.error === "REAUTH_REQUIRED"
            ? "For security, please sign in again, then return here to finish deletion."
            : data?.error === "INVALID_CONFIRMATION"
              ? `Type "${DELETE_PHRASE}" exactly to confirm.`
              : data?.message ?? "Couldn't schedule deletion right now."
        );
        return;
      }
      // Grace-period request accepted — nothing is destroyed yet. Stay signed
      // in and land on the dedicated deletion state, which shows the scheduled
      // date and offers cancellation.
      router.replace("/account/deletion-pending");
    } catch {
      setDeletePhase("failure");
      setError("Network issue — please check your connection and try again.");
    }
  };

  const closeAll = () => {
    if (deactivatePhase === "processing" || deletePhase === "processing") return;
    setDeactivatePhase("idle");
    setDeletePhase("idle");
    setConfirmText("");
    setError(null);
  };

  return (
    <section aria-labelledby="lifecycle-heading" className="border border-[#EFEFEA] bg-[#FCFCFA] p-6 space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="lifecycle-heading" className="font-mono text-[10px] uppercase tracking-widest text-[#66666E]">
          Account Lifecycle
        </h2>
        <span className="font-mono text-[9px] uppercase tracking-widest text-[#B9B9B4]">
          Irreversible actions live here
        </span>
      </div>

      <p className="text-xs text-[#66666E] leading-relaxed max-w-prose">
        These actions affect your entire Rankly workspace. They are protected by
        recent sign-in verification and cannot be triggered accidentally.
      </p>

      {/* Stacked, full-width, ≥44px touch targets — safe at 320px. */}
      <div className="flex flex-col gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => {
            setError(null);
            setDeactivatePhase("confirming");
          }}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 border border-amber-300 bg-amber-50/60 text-left text-xs font-medium text-amber-900 hover:border-amber-400 hover:bg-amber-50 transition-colors cursor-pointer w-full sm:w-auto sm:max-w-sm"
        >
          <UserRoundX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Deactivate account</span>
          <span className="ml-auto font-mono text-[9px] uppercase tracking-wider text-amber-700/80">Reversible</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setConfirmText("");
            setDeletePhase("confirming");
          }}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 border border-rose-200 bg-white text-left text-xs font-medium text-rose-800 hover:border-rose-300 hover:bg-rose-50/50 transition-colors cursor-pointer w-full sm:w-auto sm:max-w-sm"
        >
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Delete account</span>
          <span className="ml-auto font-mono text-[9px] uppercase tracking-wider text-rose-700/80">30-day grace</span>
        </button>
      </div>

      {/* ---------------------- Deactivate confirmation ---------------------- */}
      {deactivatePhase !== "idle" && (
        <LifecycleDialog title="Temporarily hide your Rankly workspace?" labelledBy="dlg-deactivate-title" onClose={closeAll}>
          <p id="dlg-deactivate-title-desc" className="text-xs text-[#66666E] leading-relaxed">
            Your <strong className="text-[#121214]">reports remain stored</strong> under the normal retention policy.
            Your <strong className="text-[#121214]">workspace will be disabled</strong> and you&apos;ll be signed out.
            You <strong className="text-[#121214]">can reactivate later</strong> by signing in — nothing is deleted.
          </p>
          {error && (
            <p role="alert" className="text-xs text-rose-800 bg-rose-50 border border-rose-200 p-2.5">{error}</p>
          )}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={closeAll}
              disabled={deactivatePhase === "processing"}
              data-autofocus-cancel="true"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void performDeactivate()}
              disabled={deactivatePhase === "processing"}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 border border-amber-400 bg-amber-100 text-xs font-medium text-amber-950 hover:bg-amber-200 transition-colors disabled:opacity-60"
            >
              {deactivatePhase === "processing" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              {deactivatePhase === "processing" ? "Deactivating…" : deactivatePhase === "failure" ? "Retry deactivation" : "Deactivate account"}
            </button>
          </div>
        </LifecycleDialog>
      )}

      {/* ------------------------ Delete confirmation ------------------------ */}
      {deletePhase !== "idle" && (
        <LifecycleDialog title="Schedule your Rankly account for deletion?" labelledBy="dlg-delete-title" onClose={closeAll}>
          <div id="dlg-delete-title-desc" className="space-y-2.5">
            <p className="text-xs text-[#66666E] leading-relaxed flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 text-rose-700 shrink-0" aria-hidden="true" />
              <span>
                This starts a <strong className="text-[#121214]">30-day grace period</strong> — nothing is
                deleted today. Your workspace is locked immediately, and everything is permanently
                removed after the grace period. You can cancel any time before then.
              </span>
            </p>
            <ul className="text-[11px] text-[#8C8C94] list-disc pl-6 space-y-1">
              <li>Product access, audits, and private reports are locked during grace.</li>
              <li>After 30 days: reports, profile, photo, and sign-in are permanently deleted.</li>
              <li>Cancellation restores your workspace instantly, before the deadline.</li>
            </ul>
          </div>

          <label className="block space-y-1.5">
            <span className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
              Type <strong className="text-rose-800">{DELETE_PHRASE}</strong> to confirm
            </span>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => {
                setConfirmText(e.target.value);
                if (error) setError(null);
              }}
              autoComplete="off"
              spellCheck={false}
              disabled={deletePhase === "processing"}
              className="w-full min-h-[44px] px-3 py-2 border border-[#E7E7E2] bg-white text-sm font-mono text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none focus:border-rose-400"
              placeholder={DELETE_PHRASE}
            />
          </label>

          {error && (
            <p role="alert" className="text-xs text-rose-800 bg-rose-50 border border-rose-200 p-2.5">{error}</p>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={closeAll}
              disabled={deletePhase === "processing"}
              data-autofocus-cancel="true"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void performDelete()}
              disabled={deletePhase === "processing" || confirmText.trim() !== DELETE_PHRASE}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 border border-rose-400 bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {deletePhase === "processing" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              {deletePhase === "processing" ? "Scheduling…" : deletePhase === "failure" ? "Retry deletion request" : "Schedule deletion (30-day grace)"}
            </button>
          </div>

          <p className="text-[10px] text-[#B9B9B4] leading-relaxed">
            Protected by recent sign-in verification. If you&apos;ve been signed in for a while you may be
            asked to{" "}
            <Link href="/login?next=/account" className="underline underline-offset-2 hover:text-[#66666E]">
              sign in again
            </Link>{" "}
            before completing this.
          </p>
        </LifecycleDialog>
      )}
    </section>
  );
}
