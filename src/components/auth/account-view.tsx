"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  LogOut,
  ShieldCheck,
  FileText,
  Camera,
  Loader2,
  AlertCircle,
  Check,
  Globe,
  Pencil,
  Search,
  Trash2,
  MailWarning,
} from "lucide-react";
import { SpectralEnding } from "@/components/ui/spectral-ending";
import { useAuth } from "@/components/auth/auth-provider";
import { authenticatedFetch } from "@/lib/firebase/api";
import { AccountLifecycleSection } from "@/components/auth/account-lifecycle";
import { PhotoCropDialog } from "@/components/auth/photo-crop-dialog";
import { PrivateAvatar } from "@/components/auth/private-avatar";
import { ProfileLinksEditor } from "@/components/auth/profile-links-editor";
import { MAX_PHOTO_BYTES } from "@/lib/photo/constants";
import { photoErrorMessage } from "@/lib/photo/error-message";
import { getDisplayPhotoUrl, initialsFor } from "@/lib/photo/display-photo";
import {
  GitHubIcon,
  InstagramIcon,
  LinkedInIcon,
  XIcon,
  YouTubeIcon,
} from "@/components/ui/social-icons";

const PROVIDER_LABELS: Record<string, string> = {
  "google.com": "Google",
  password: "Email & password",
};

const LINK_FIELDS = [
  ["linkedin", "LinkedIn", LinkedInIcon],
  ["x", "X", XIcon],
  ["instagram", "Instagram", InstagramIcon],
  ["github", "GitHub", GitHubIcon],
  ["youtube", "YouTube", YouTubeIcon],
] as const;

function formatReportDate(ms: number): string {
  const d = new Date(ms);
  return Number.isNaN(d.getTime())
    ? "—"
    : `${d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}

interface ReportRow {
  auditId: string;
  hostname: string;
  pageTitle: string;
  scores: { overall: number; seo: number; aeo: number; geo: number };
  createdAtMs: number;
}

export function AccountView() {
  const router = useRouter();
  const {
    user,
    loading,
    profile,
    profileLoading,
    refreshProfile,
    applyOptimisticProfilePatch,
    signOutUser,
    resetPassword,
    sendVerificationEmail,
    refreshVerification,
    getIdToken,
  } = useAuth();
  const displayPhotoUrl = getDisplayPhotoUrl({
    profilePhotoURL: profile?.photoURL,
    profilePhotoSource: profile?.photoSource,
    providerPhotoURL: user?.photoURL,
  });

  /* ------------------------- routing guards -------------------------- */

  useEffect(() => {
    if (!loading && !user) router.replace("/login?next=/account");
  }, [loading, user, router]);

  // Deactivated accounts never reach normal workspace pages; accounts with a
  // pending grace-period deletion land on the dedicated deletion state.
  useEffect(() => {
    if (!profileLoading && user && profile && profile.accountStatus === "deactivated") {
      router.replace("/account/reactivate");
    } else if (!profileLoading && user && profile && profile.accountStatus === "deleting") {
      router.replace("/account/deletion-pending");
    }
  }, [profileLoading, user, profile, router]);

  /* --------------------------- report summary ------------------------ */

  const [reports, setReports] = useState<ReportRow[] | null>(null);
  const [reportsError, setReportsError] = useState(false);

  const loadReports = useCallback(async () => {
    try {
      const res = await authenticatedFetch("/api/me/reports");
      const data = await res.json().catch(() => null);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (res.ok && data?.success) setReports(data.reports);
      else setReports([]);
    } catch {
      setReports([]);
      setReportsError(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user && reports === null) void loadReports();
  }, [user, reports, loadReports]);

  /* --------------------------- edit mode ----------------------------- */

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [nicknameDraft, setNicknameDraft] = useState("");
  const [bioDraft, setBioDraft] = useState("");
  const [linksOpenEdit, setLinksOpenEdit] = useState(false);
  const [linkDrafts, setLinkDrafts] = useState<Record<string, string>>({});

  const beginEdit = () => {
    setNicknameDraft(profile?.nickname ?? "");
    setBioDraft(profile?.bio ?? "");
    setLinkDrafts({
      linkedin: "",
      x: "",
      instagram: "",
      github: "",
      youtube: "",
      website: "",
      custom: "",
      ...(profile?.links ?? {}),
    });
    setLinksOpenEdit(Object.keys(profile?.links ?? {}).length > 0);
    setSaveError(null);
    setSaveSuccess(false);
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setSaveError(null);
  };

  /** PATCH-style save: only DIRTY fields are sent — nothing else is touched. */
  const saveEdits = async () => {
    const currentProfile = profile;
    if (!currentProfile || saving) return;
    setSaving(true);
    setSaveError(null);
    let rollback: (() => void) | null = null;
    try {
      const body: Record<string, unknown> = {};
      const nextNickname = nicknameDraft.trim();
      if (nextNickname !== (currentProfile.nickname ?? "")) body.nickname = nextNickname;
      const nextBio = bioDraft.trim();
      if (nextBio !== (currentProfile.bio ?? "")) body.bio = nextBio; // empty string clears
      const nextLinks: Record<string, string> = {};
      for (const [k, v] of Object.entries(linkDrafts)) {
        if (typeof v === "string" && v.trim()) nextLinks[k] = v.trim();
      }
      const prevLinks = currentProfile.links ?? {};
      const linksChanged =
        JSON.stringify(nextLinks) !== JSON.stringify(prevLinks);
      if (linksChanged) body.links = nextLinks; // empty object clears

      if (Object.keys(body).length === 0) {
        setEditing(false);
        return;
      }

      rollback = applyOptimisticProfilePatch({
        ...(Object.prototype.hasOwnProperty.call(body, "nickname") ? { nickname: nextNickname || null } : {}),
        ...(Object.prototype.hasOwnProperty.call(body, "bio") ? { bio: nextBio || null } : {}),
        ...(Object.prototype.hasOwnProperty.call(body, "links") ? { links: Object.keys(nextLinks).length ? nextLinks : null } : {}),
      });
      // The server remains authoritative, but close the editor and reflect
      // the safe local change before waiting on a remote Firestore write.
      setEditing(false);

      const res = await authenticatedFetch("/api/users/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        rollback();
        setSaveError("Couldn't save your changes.");
        return;
      }
      await refreshProfile();
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch {
      // A network or server failure restores the precise profile snapshot
      // captured immediately before the optimistic patch.
      rollback?.();
      setSaveError("Couldn't save your changes.");
    } finally {
      setSaving(false);
    }
  };

  /* ---------------------------- photo -------------------------------- */

  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoToCrop, setPhotoToCrop] = useState<File | null>(null);

  const changePhoto = async (file: File | undefined) => {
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
    setPhotoBusy(true);
    try {
      const body = new FormData();
      body.append("photo", file);
      const res = await fetch("/api/me/photo", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      const data = (await res.json().catch(() => null)) as
        | { success?: boolean; error?: string; message?: string }
        | null;
      if (res.ok && data?.success) {
        await refreshProfile();
      } else {
        const message = photoErrorMessage(data?.error, data?.message ?? "Couldn't update your photo.");
        setPhotoError(message);
        throw new Error(message);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Network issue — please try again.";
      setPhotoError(message);
      throw new Error(message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = async () => {
    setPhotoError(null);
    const token = await getIdToken();
    if (!token) return;
    setPhotoBusy(true);
    try {
      const res = await fetch("/api/me/photo", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => null)) as { success?: boolean; blobCleanupPending?: boolean; message?: string } | null;
      if (res.ok && data?.success) {
        await refreshProfile();
        if (data.blobCleanupPending) setPhotoError("Photo removed. Storage cleanup will retry automatically.");
      }
      else setPhotoError(data?.message ?? "Couldn't remove your photo right now.");
    } catch {
      setPhotoError("Couldn't remove your photo right now.");
    } finally {
      setPhotoBusy(false);
    }
  };

  /* --------------------- verification & security ---------------------- */

  const [verifyState, setVerifyState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [resetState, setResetState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const handleVerify = async () => {
    setVerifyState("sending");
    try {
      await sendVerificationEmail();
      setVerifyState("sent");
    } catch {
      setVerifyState("error");
    }
  };

  const handleReset = async () => {
    const email = user?.email;
    if (!email) return;
    setResetState("sending");
    try {
      await resetPassword(email);
      setResetState("sent");
    } catch {
      setResetState("error");
    }
  };

  /* ---------------------------- loading ------------------------------ */

  if (loading || (profileLoading && !profile)) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-7 w-44 bg-[#EFEFEA] animate-pulse rounded-sm" />
        <div className="border border-[#EFEFEA] bg-white p-6 space-y-5">
          <div className="flex items-center gap-5">
            <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full bg-[#EFEFEA] animate-pulse" />
            <div className="space-y-2 min-w-0">
              <div className="h-4 w-40 bg-[#EFEFEA] animate-pulse rounded-sm" />
              <div className="h-3 w-52 bg-[#F3F3EF] animate-pulse rounded-sm" />
            </div>
          </div>
          <div className="h-px spectrum-line opacity-40" aria-hidden="true" />
          <div className="h-3 w-64 bg-[#F3F3EF] animate-pulse rounded-sm" />
        </div>
        <div className="border border-[#EFEFEA] bg-white p-6 space-y-3">
          <div className="h-3 w-28 bg-[#EFEFEA] animate-pulse rounded-sm" />
          <div className="h-10 bg-[#F3F3EF] animate-pulse rounded-sm" />
        </div>
      </div>
    );
  }

  if (!user) return null;

  // Verified Firebase provider data — a Google-linked avatar is NOT evidence
  // of Google sign-in (users can link photos independently).
  const isGoogleUser = Boolean(user.isGoogleUser);

  /* Profile failed to load entirely → explicit retry, never blank fields.
     The skeleton above already covers the transient (profileLoading) case,
     so reaching this point with no profile means the load failed. */
  if (!profile) {
    return (
      <div className="py-12 text-center space-y-4" role="alert">
        <AlertCircle className="h-6 w-6 text-[#8C8C94] mx-auto" aria-hidden="true" />
        <p className="text-sm text-[#66666E]">Couldn&apos;t load your workspace profile.</p>
        <button
          type="button"
          onClick={() => void refreshProfile()}
          className="inline-flex items-center justify-center min-h-[44px] px-6 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors"
        >
          Try again
        </button>
      </div>
    );
  }

  const displayName = user.displayName || profile.nickname || "Rankly user";
  const configuredLinks = Object.entries(profile.links ?? {}).filter(([, v]) => v);

  const linkIconFor = (key: string) => {
    switch (key) {
      case "linkedin": return <LinkedInIcon />;
      case "x": return <XIcon />;
      case "instagram": return <InstagramIcon />;
      case "github": return <GitHubIcon />;
      case "youtube": return <YouTubeIcon />;
      default: return <Globe className="h-4 w-4" aria-hidden="true" />;
    }
  };

  const latest = reports && reports.length > 0 ? reports[0] : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-10"
    >
      {/* ── PROFILE HERO ─────────────────────────────────────────────── */}
      <header>
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#66666E] inline-flex items-center gap-2">
          <span className="spectral-dot" aria-hidden="true" />
          Your Rankly workspace
        </span>

        <section aria-labelledby="profile-heading" className="mt-4 border border-[#EFEFEA] bg-white p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-6">
            {/* Photo — large circular identity with inline actions */}
            <div className="shrink-0">
              {displayPhotoUrl ? (
                <PrivateAvatar
                  src={displayPhotoUrl}
                  alt=""
                  width={80}
                  height={80}
                  className="h-16 w-16 sm:h-20 sm:w-20 rounded-full object-cover border border-[#E7E7E2]"
                  fallback={
                    <span className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-[#121214] text-white text-xl font-mono font-semibold">
                      {initialsFor(displayName, user.email)}
                    </span>
                  }
                />
              ) : (
                <span className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-[#121214] text-white text-xl font-mono font-semibold">
                  {displayName.slice(0, 1).toUpperCase()}
                </span>
              )}
              {!editing && (
                <div className="mt-2 flex items-center justify-center gap-1">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={photoBusy}
                    aria-label={displayPhotoUrl ? "Change profile photo" : "Add profile photo"}
                    className="inline-flex items-center gap-1 min-h-[36px] px-2 font-mono text-[10px] uppercase tracking-wider text-[#66666E] hover:text-[#121214] transition-colors disabled:opacity-50"
                  >
                    {photoBusy ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        Uploading…
                      </>
                    ) : (
                      <>
                        <Camera className="h-3 w-3" aria-hidden="true" />
                        {displayPhotoUrl ? "Change" : "Add"}
                      </>
                    )}
                  </button>
                  {displayPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => void removePhoto()}
                      disabled={photoBusy}
                      aria-label="Remove profile photo"
                      className="inline-flex items-center justify-center min-h-[36px] px-2 text-[#9E9EA4] hover:text-rose-700 transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
              <input
                ref={photoInputRef}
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
                disabled={photoBusy}
                aria-label="Upload profile photo (JPEG, PNG or WebP)"
              />
            </div>

            {/* Identity */}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 id="profile-heading" className="text-lg sm:text-xl font-light tracking-tight break-words">
                  {displayName}
                </h2>
                {profile.nickname && profile.nickname !== displayName && (
                  <span className="font-mono text-xs text-[#8C8C94]">@{profile.nickname}</span>
                )}
              </div>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#66666E] break-all">
                <span>{user.email}</span>
                {user.emailVerified ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700">
                    <MailWarning className="h-3 w-3" aria-hidden="true" />
                    Not verified
                  </span>
                )}
              </p>

              {/* Bio — editorial text when not editing */}
              {profile.bio ? (
                <p className="mt-3 text-sm text-[#3B3B40] leading-relaxed max-w-prose">{profile.bio}</p>
              ) : (
                !editing && (
                  <p className="mt-3 text-xs text-[#B9B9B4] italic">
                    Add a short bio to personalize your workspace.
                  </p>
                )
              )}

              {/* Links — only configured ones, quiet row */}
              {false && !editing &&
                (configuredLinks.length > 0 ? (
                  <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                    {configuredLinks.map(([key, url]) => {
                      const label =
                        LINK_FIELDS.find(([k]) => k === key)?.[1] ??
                        (key === "website" ? "Website" : key === "custom" ? "Link" : key);
                      return (
                        <li key={key}>
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs text-[#66666E] hover:text-[#2563EB] transition-colors"
                            aria-label={`${label} (opens in a new tab)`}
                          >
                            {linkIconFor(key)}
                            <span>{label}</span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-4 text-xs text-[#B9B9B4]">No links added yet.</p>
                ))}
              {!editing && <ProfileLinksEditor links={profile.links ?? {}} onRefresh={refreshProfile} />}
            </div>

            {/* Actions */}
            <div className="shrink-0 sm:ml-auto">
              {!editing ? (
                <button
                  type="button"
                  onClick={beginEdit}
                  className="group inline-flex items-center justify-center gap-1.5 min-h-[44px] w-full sm:w-auto px-5 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit profile
                </button>
              ) : (
                <span className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] font-mono text-[10px] uppercase tracking-wider text-violet-700">
                  Editing
                </span>
              )}
            </div>
          </div>

          {/* Spectral signature line under the profile header */}
          <div aria-hidden="true" className="mt-6 h-px w-full spectrum-line opacity-50" />

          {/* ── EDIT MODE ──────────────────────────────────────────────── */}
          {editing && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="mt-5 space-y-5 relative"
            >
              {/* Subtle spectral perimeter while editing — 1px animated
                  blue→purple→pink ring, zero layout impact */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-2 -inset-y-2 spectrum-border"
                style={{
                  borderRadius: 2,
                  padding: 1,
                  WebkitMask:
                    "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
                  WebkitMaskComposite: "xor",
                  maskComposite: "exclude",
                }}
              />

              <div className="relative space-y-5 p-1">
                <div className="space-y-1.5">
                  <label htmlFor="acct-nickname" className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
                    Nickname
                  </label>
                  <input
                    id="acct-nickname"
                    type="text"
                    value={nicknameDraft}
                    onChange={(e) => setNicknameDraft(e.target.value)}
                    maxLength={80}
                    autoComplete="nickname"
                    className="w-full min-h-[48px] px-4 py-3 border border-[#E7E7E2] bg-white text-sm font-mono text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none focus:border-[#121214]"
                    placeholder="Your nickname or organization"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="acct-bio" className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]">
                      Bio
                    </label>
                    <span className="font-mono text-[10px] text-[#9E9EA4]" aria-live="polite">
                      {bioDraft.length}/240
                    </span>
                  </div>
                  <textarea
                    id="acct-bio"
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value.slice(0, 240))}
                    rows={3}
                    maxLength={240}
                    className="w-full min-h-[88px] px-4 py-3 border border-[#E7E7E2] bg-white text-sm font-mono text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none focus:border-[#121214] resize-y"
                    placeholder="A line or two about you or your team (optional)"
                  />
                </div>

                {/* Compact links editor */}
                {false && <div>
                  <button
                    type="button"
                    onClick={() => setLinksOpenEdit((o) => !o)}
                    aria-expanded={linksOpenEdit}
                    className="w-full min-h-[44px] flex items-center justify-between border border-[#EFEFEA] bg-[#FCFCFB] px-4 text-left"
                  >
                    <span className="text-xs font-medium text-[#121214]">Social links</span>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-violet-700">
                      {linksOpenEdit ? "Hide" : "Add / edit"}
                    </span>
                  </button>
                  {linksOpenEdit && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                            value={linkDrafts[key] ?? ""}
                            onChange={(e) => setLinkDrafts((d) => ({ ...d, [key]: e.target.value }))}
                            placeholder={`https://${key === "custom" || key === "website" ? "example.com" : key + ".com/…"}`}
                            className="w-full min-h-[44px] px-3 py-2 border border-[#E7E7E2] bg-white text-xs font-mono text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none focus:border-[#121214]"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                  <p className="mt-1.5 text-[11px] text-[#8C8C94]">
                    Only the fields you change will be updated.
                  </p>
                </div>}

                {saveError && (
                  <p role="alert" className="flex items-start gap-1.5 text-xs text-rose-800">
                    <AlertCircle className="h-3.5 w-3.5 mt-px shrink-0" aria-hidden="true" />
                    <span>
                      {saveError}{" "}
                      <button type="button" onClick={() => void saveEdits()} className="underline underline-offset-2">
                        Try again
                      </button>
                    </span>
                  </p>
                )}

                <div className="flex flex-col-reverse sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={cancelEdit}
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveEdits()}
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 bg-[#121214] text-white text-xs font-medium hover:bg-black transition-colors disabled:opacity-60"
                  >
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    Save changes
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* Save confirmation — subtle, screen-reader friendly */}
          <p role="status" aria-live="polite" className="sr-only">
            {saveSuccess ? "Changes saved." : ""}
          </p>
          {saveSuccess && !editing && (
            <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-emerald-800">
              <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
              Saved
            </p>
          )}
          {photoError && (
            <p role="alert" className="mt-3 flex items-start gap-1.5 text-xs text-rose-800">
              <AlertCircle className="h-3.5 w-3.5 mt-px shrink-0" aria-hidden="true" />
              <span>
                {photoError}{" "}
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="underline underline-offset-2"
                >
                  Try again
                </button>
              </span>
            </p>
          )}
        </section>
      </header>

      {/* ── YOUR REPORTS ─────────────────────────────────────────────── */}
      <section aria-labelledby="reports-heading" className="border border-[#EFEFEA] bg-white p-6 sm:p-8">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="reports-heading" className="font-mono text-[11px] uppercase tracking-widest text-[#121214]">
            Your Reports
          </h3>
          {reports !== null && (
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#B9B9B4]">
              {reports.length} saved
            </span>
          )}
        </div>

        {reports === null ? (
          <div className="mt-4 space-y-2" aria-busy="true">
            <div className="h-4 w-40 bg-[#EFEFEA] animate-pulse rounded-sm" />
            <div className="h-3 w-64 bg-[#F3F3EF] animate-pulse rounded-sm" />
          </div>
        ) : latest ? (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-lg font-semibold text-[#121214]">{latest.scores.overall}</span>
                <Link
                  href={`/audit/${encodeURIComponent(latest.auditId)}`}
                  className="text-sm font-medium text-[#121214] hover:text-[#2563EB] transition-colors truncate"
                >
                  {latest.hostname}
                </Link>
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-[#66666E]">
                SEO {latest.scores.seo} · AEO {latest.scores.aeo} · GEO {latest.scores.geo} — analyzed{" "}
                {formatReportDate(latest.createdAtMs)}
              </p>
            </div>
            <Link
              href="/my-reports"
              className="group shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors"
            >
              View all reports →
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-[#66666E]">
              {reportsError
                ? "Your reports couldn't be loaded just now."
                : "No reports yet. Your first report will appear here."}
            </p>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 bg-[#121214] text-white text-xs font-medium hover:bg-black transition-colors"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              Analyze your website →
            </Link>
          </div>
        )}
      </section>

      {/* ── QUICK ACTIONS ────────────────────────────────────────────── */}
      <nav aria-label="Workspace shortcuts" className="grid grid-cols-1 sm:grid-cols-3 gap-px border border-[#EFEFEA] bg-[#EFEFEA]">
        {[
          { href: "/", label: "Analyze website", Icon: Search },
          { href: "/my-reports", label: "My Reports", Icon: FileText },
          { href: "/resources", label: "Resources", Icon: BookMark },
        ].map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            className="flex items-center justify-center sm:justify-start gap-2 min-h-[48px] bg-white px-5 text-xs font-medium text-[#121214] hover:bg-[#FCFCFB] transition-colors"
          >
            <Icon className="h-3.5 w-3.5 text-[#66666E]" aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>

      {/* ── ACCOUNT INFORMATION ──────────────────────────────────────── */}
      <section aria-labelledby="account-info-heading" className="border border-[#EFEFEA] bg-white p-6 sm:p-8">
        <h3 id="account-info-heading" className="font-mono text-[11px] uppercase tracking-widest text-[#121214]">
          Account Information
        </h3>
        <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-4 text-xs">
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-[#9E9EA4]">Email</dt>
            <dd className="mt-0.5 text-[#121214] break-all">{user.email}</dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-[#9E9EA4]">Status</dt>
            <dd className={`mt-0.5 inline-flex items-center gap-1 ${user.emailVerified ? "text-emerald-700" : "text-amber-700"}`}>
              {user.emailVerified ? (
                <>
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Verified
                </>
              ) : (
                <>
                  <MailWarning className="h-3 w-3" aria-hidden="true" /> Unverified
                </>
              )}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-[#9E9EA4]">Sign-in</dt>
            <dd className="mt-0.5 text-[#121214]">
              {PROVIDER_LABELS[isGoogleUser ? "google.com" : "password"] ?? "Email & password"}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-[#9E9EA4]">Plan</dt>
            <dd className="mt-0.5 text-[#121214]">Free</dd>
          </div>
        </dl>

        {/* Email verification flow */}
        {!user.emailVerified && (
          <div className="mt-5 pt-4 border-t border-[#EFEFEA] flex flex-wrap items-center gap-3">
            <span className="text-xs text-amber-800 inline-flex items-center gap-1.5">
              <MailWarning className="h-3.5 w-3.5" aria-hidden="true" />
              Verify your email to secure your workspace.
            </span>
            {verifyState === "sent" ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-800">
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                Verification email sent
                <button
                  type="button"
                  onClick={() => void refreshVerification()}
                  className="underline underline-offset-2 text-[#66666E]"
                >
                  I&apos;ve verified
                </button>
              </span>
            ) : verifyState === "error" ? (
              <button
                type="button"
                onClick={() => void handleVerify()}
                className="inline-flex items-center min-h-[44px] px-4 border border-amber-300 bg-amber-50 text-xs font-medium text-amber-900 hover:bg-amber-100 transition-colors"
              >
                Try again
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleVerify()}
                disabled={verifyState === "sending"}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 border border-amber-300 bg-amber-50 text-xs font-medium text-amber-900 hover:bg-amber-100 transition-colors disabled:opacity-60"
              >
                {verifyState === "sending" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                Verify email
              </button>
            )}
          </div>
        )}

        {/* Security */}
        <div className="mt-6 pt-5 border-t border-[#EFEFEA]">
          <h4 className="font-mono text-[11px] uppercase tracking-widest text-[#121214]">Security</h4>
          <p className="mt-2 text-xs text-[#66666E] leading-relaxed max-w-prose">
            Signed in via{" "}
            {isGoogleUser ? (
              <>Google — password management is handled through your Google account.</>
            ) : (
              <>email &amp; password. Use a strong, unique password and keep your email verified.</>
            )}
          </p>
          {!isGoogleUser && user.email && (
            <div className="mt-3">
              {resetState === "sent" ? (
                <p className="text-xs text-emerald-800 inline-flex items-center gap-1.5">
                  <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                  Password reset email sent
                </p>
              ) : resetState === "error" ? (
                <button
                  type="button"
                  onClick={() => void handleReset()}
                  className="inline-flex items-center min-h-[44px] px-4 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors"
                >
                  Try again
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleReset()}
                  disabled={resetState === "sending"}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#121214] transition-colors disabled:opacity-60"
                >
                  {resetState === "sending" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  Reset password
                </button>
              )}
            </div>
          )}
        </div>

        {/* Sign out — normal secondary action */}
        <div className="mt-6 pt-5 border-t border-[#EFEFEA]">
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 border border-[#D4D4D0] bg-white text-xs font-medium text-[#66666E] hover:border-rose-300 hover:text-rose-700 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </section>

      {/* ── ACCOUNT LIFECYCLE / DANGER ZONE ──────────────────────────── */}
      <AccountLifecycleSection />

      <p className="text-[11px] text-[#B9B9B4] leading-relaxed">
        Account data is stored securely in Firebase and governed by our{" "}
        <Link href="/legal?tab=privacy" className="underline underline-offset-2 hover:text-[#66666E]">
          Privacy Policy
        </Link>
        .
      </p>
      <PhotoCropDialog file={photoToCrop} onCancel={() => setPhotoToCrop(null)} onSave={changePhoto} />
    </motion.div>
  );
}

function BookMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className={className ?? "h-3.5 w-3.5"} aria-hidden="true">
      <path d="M8 3.5C7 2.6 5.4 2.2 2.5 2.4v10.2c2.9-.2 4.5.2 5.5 1.1 1-.9 2.6-1.3 5.5-1.1V2.4C10.6 2.2 9 2.6 8 3.5Zv10.2" />
    </svg>
  );
}
