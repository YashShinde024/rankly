"use client";

import React, { useRef, useState } from "react";
import { Camera, Check, Loader2, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";

const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const BIO_MAX = 240;
const LINK_FIELDS = [
  ["linkedin", "LinkedIn"],
  ["x", "X"],
  ["instagram", "Instagram"],
  ["github", "GitHub"],
  ["youtube", "YouTube"],
  ["website", "Website"],
  ["custom", "Custom link"],
] as const;

/**
 * Compact Rankly workspace profile editor for the Account page.
 *
 * Reuses the EXISTING server plumbing — no new profile APIs:
 *   - /api/users/sync  → nickname, bio, links (server validates hosts/https)
 *   - /api/me/photo    → upload/change/remove (magic-byte validation,
 *                        ownership pinned server-side)
 * uid/provider/timestamps are never displayed or sent — identity comes from
 * the verified Bearer token alone.
 */
export function RanklyProfileSection() {
  const { profile, refreshProfile, getIdToken } = useAuth();

  const [nickname, setNickname] = useState(profile?.nickname ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [photoUrl, setPhotoUrl] = useState(profile?.photoURL ?? "");
  const [linkDrafts, setLinkDrafts] = useState<Record<string, string>>(() => {
    const base: Record<string, string> = {};
    for (const [key] of LINK_FIELDS) base[key] = profile?.links?.[key] ?? "";
    return base;
  });

  // NOTE: incoming profile changes are applied via a keyed remount from the
  // parent (see AccountView) — no setState-in-effect here.

  const [saving, setSaving] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const save = async () => {
    setError(null);
    // Client-side pre-checks mirror server rules for fast feedback; the
    // server remains authoritative.
    if (bio.length > BIO_MAX) {
      setError(`Bio must be ${BIO_MAX} characters or fewer.`);
      return;
    }
    const links: Record<string, string> = {};
    for (const [key, value] of Object.entries(linkDrafts)) {
      const v = value.trim();
      if (!v) continue;
      if (!/^https:\/\/[^\s]+[^\s]*\.[^\s]+/i.test(v)) {
        setError(`${LINK_FIELDS.find(([k]) => k === key)?.[1] ?? key}: enter a full https:// URL.`);
        return;
      }
      links[key] = v;
    }

    setSaving(true);
    try {
      const token = await getIdToken();
      if (!token) {
        setError("Your session expired — please sign in again.");
        return;
      }
      const res = await fetch("/api/users/sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(nickname.trim() ? { nickname: nickname.trim() } : {}),
          bio,
          links,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { success?: boolean; message?: string }
        | null;
      if (res.ok && data?.success) {
        setSavedOnce(true);
        void refreshProfile();
      } else {
        setError(data?.message ?? "Couldn't save your profile right now. Please try again.");
      }
    } catch {
      setError("Network issue — please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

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
        | { success?: boolean; photoURL?: string; message?: string }
        | null;
      if (res.ok && data?.success && data.photoURL) {
        setPhotoUrl(data.photoURL);
        void refreshProfile();
      } else {
        setPhotoError(data?.message ?? "Couldn't update your photo right now.");
      }
    } catch {
      setPhotoError("Network issue — please try again.");
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removePhoto = async () => {
    setPhotoError(null);
    const token = await getIdToken();
    if (!token) return;
    setPhotoBusy(true);
    try {
      await fetch("/api/me/photo", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      setPhotoUrl("");
      void refreshProfile();
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <section className="border border-[#EFEFEA] bg-white p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-[#121214]">Rankly Profile</h2>
        <span className="font-mono text-[9px] uppercase tracking-widest text-[#9E9EA4]">
          Optional · Private
        </span>
      </div>

      {/* Photo row */}
      <div className="flex items-center gap-4 min-w-0">
        {photoUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoUrl}
              alt="Your Rankly profile"
              width={56}
              height={56}
              className="h-14 w-14 rounded-full object-cover border border-[#EFEFEA] shrink-0"
            />
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 min-h-[44px] px-3 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#B9B9B4] cursor-pointer transition-colors">
                {photoBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Camera className="h-3.5 w-3.5" aria-hidden="true" />}
                Change
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void pickPhoto(e.target.files?.[0])}
                  disabled={photoBusy || saving}
                />
              </label>
              <button
                type="button"
                onClick={() => void removePhoto()}
                disabled={photoBusy || saving}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs font-mono text-[#66666E] hover:text-rose-700 transition-colors disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            </div>
          </>
        ) : (
          <label className="inline-flex items-center gap-2 min-h-[44px] px-4 border border-[#D4D4D0] bg-white text-xs font-medium text-[#121214] hover:border-[#B9B9B4] cursor-pointer transition-colors">
            {photoBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
            Add photo
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => void pickPhoto(e.target.files?.[0])}
              disabled={photoBusy || saving}
            />
          </label>
        )}
      </div>
      {photoError && (
        <p role="alert" className="text-[11px] text-red-700 flex items-center gap-1.5">
          <span aria-hidden="true">·</span>
          {photoError}
        </p>
      )}

      {/* Nickname */}
      <label className="block max-w-md">
        <span className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E] mb-1.5">Nickname</span>
        <input
          type="text"
          value={nickname}
          maxLength={80}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="Your nickname or organization"
          autoComplete="nickname"
          className="w-full min-h-[44px] px-3 py-2 border border-[#E7E7E2] bg-white text-sm font-mono text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none focus:border-[#121214]"
        />
      </label>

      {/* Bio */}
      <label className="block max-w-md">
        <span className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E] mb-1.5">Short bio</span>
        <textarea
          value={bio}
          rows={2}
          maxLength={BIO_MAX}
          onChange={(e) => setBio(e.target.value)}
          placeholder="A line or two about you or your team"
          className="w-full min-h-[72px] px-3 py-2 border border-[#E7E7E2] bg-white text-sm font-mono text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none focus:border-[#121214] resize-y"
        />
        <span className="mt-1 flex justify-between text-[11px] text-[#8C8C94]">
          <span>Plain text only.</span>
          <span className="font-mono">{bio.length}/{BIO_MAX}</span>
        </span>
      </label>

      {/* Links — collapsible to keep the page compact */}
      <details className="border border-[#EFEFEA] group">
        <summary className="px-4 min-h-[44px] flex items-center justify-between cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#66666E]">Profile links</span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-violet-700">
            {Object.values(linkDrafts).some((v) => v.trim()) ? `${Object.values(linkDrafts).filter((v) => v.trim()).length} added` : "None"}
          </span>
        </summary>
        <div className="px-4 pb-4 grid sm:grid-cols-2 gap-3 pt-1">
          {LINK_FIELDS.map(([key, label]) => (
            <label key={key} className="block">
              <span className="block font-mono text-[9px] uppercase tracking-wider text-[#66666E] mb-1">{label}</span>
              <input
                type="url"
                inputMode="url"
                value={linkDrafts[key]}
                onChange={(e) => setLinkDrafts((d) => ({ ...d, [key]: e.target.value }))}
                placeholder={`https://${key === "custom" || key === "website" ? "example.com" : `${key}.com/…`}`}
                className="w-full min-h-[44px] px-3 py-2 border border-[#E7E7E2] bg-white text-xs font-mono text-[#121214] placeholder:text-[#B9B9B4] focus:outline-none focus:border-[#121214]"
              />
            </label>
          ))}
        </div>
      </details>

      {/* Save row — stable layout, explicit states */}
      <div className="flex flex-wrap items-center gap-3 border-t border-[#EFEFEA] pt-4">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || photoBusy}
          className="inline-flex items-center gap-2 min-h-[44px] px-5 bg-[#121214] text-white text-xs font-medium hover:bg-black transition-colors disabled:opacity-60"
        >
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          Save changes
        </button>
        {savedOnce && !saving && !error && (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-800">
            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
            Saved
          </span>
        )}
      </div>
      {/* Reserved status strip — errors never shift the layout */}
      <div className="min-h-[1.75rem]" aria-live="polite">
        {error && (
          <p role="alert" className="text-xs text-rose-800 bg-rose-50 border border-rose-200 p-2.5">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
