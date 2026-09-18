"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  reload,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  updateProfile,
  type User,
} from "firebase/auth";
import { getFirebaseAuth, googleProvider } from "@/lib/firebase/client";
import { authenticatedFetch } from "@/lib/firebase/api";
import type { ProfilePhotoSource } from "@/lib/photo/display-photo";
import {
  mapAuthError,
  mapResetAuthError,
  PASSWORD_RESET_NEUTRAL_MESSAGE,
} from "@/lib/firebase/errors";

/**
 * Pre-auth throttle gate (distributed, server-authoritative). Returns the
 * server's decision; on 429/503 the caller must abort with generic messaging
 * BEFORE touching Firebase, so brute-force traffic never reaches Firebase.
 */
async function authGate(
  action: "login" | "signup" | "reset" | "verifyResend",
  email: string
): Promise<{ allowed: boolean; message?: string }> {
  try {
    const res = await fetch("/api/auth/gate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, email }),
    });
    const data = (await res.json().catch(() => null)) as { success?: boolean; message?: string } | null;
    if (res.ok && data?.success) return { allowed: true };
    return {
      allowed: false,
      message:
        data?.message ??
        "Too many attempts. Please wait a few minutes and try again.",
    };
  } catch {
    // Gate unreachable → do not hard-block the product flow; Firebase's own
    // rate limiting still applies server-side at Google's edge.
    return { allowed: true };
  }
}

export interface RanklyUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  /** Verified from Firebase providerData — never inferred from an avatar. */
  isGoogleUser: boolean;
}

export interface RanklyProfile {
  nickname: string | null;
  photoURL: string | null;
  photoSource: ProfilePhotoSource;
  bio: string | null;
  links: Record<string, string> | null;
  onboardingCompleted: boolean;
  onboardingStep: number;
  onboarding: { websiteType: string | null; goals: string | null; website: string | null };
  /** Server-managed lifecycle state — never a localStorage value. */
  accountStatus: "active" | "deactivated" | "deleting";
}

interface AuthContextValue {
  user: RanklyUser | null;
  /** True until the first Firebase auth state resolution completes. */
  loading: boolean;
  /** Firestore profile subset for the signed-in user (null when guest). */
  profile: RanklyProfile | null;
  profileLoading: boolean;
  /** True when the last profile fetch failed (server/config issue). */
  profileError: boolean;
  refreshProfile: () => Promise<void>;
  /** Applies a safe local profile patch and returns a rollback callback. */
  applyOptimisticProfilePatch: (patch: Partial<RanklyProfile>) => () => void;
  /** Re-attempts the post-auth profile sync (used after a recoverable failure). */
  retryProfileSync: () => Promise<boolean>;
  signInWithGoogle: () => Promise<RanklyUser>;
  signInEmail: (email: string, password: string) => Promise<RanklyUser>;
  signUpEmail: (name: string, email: string, password: string) => Promise<RanklyUser>;
  resetPassword: (email: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  /** Reloads the Firebase user; returns the fresh emailVerified state. */
  refreshVerification: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toRanklyUser(u: User): RanklyUser {
  return {
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    photoURL: u.photoURL,
    emailVerified: u.emailVerified,
    isGoogleUser: Boolean(u.providerData?.some((p) => p.providerId === "google.com")),
  };
}

/**
 * Post-auth profile sync state.
 *
 * A uid is marked synced ONLY after /api/users/sync returns 200. A failed
 * attempt never sets the marker, so the next auth event (or an explicit
 * retry) re-attempts — no module-level "done once, never again" flag that
 * could leave a user permanently unsynced after one transient failure.
 */
const syncedUids = new Set<string>();
const inFlightSyncs = new Map<string, Promise<void>>();
const inFlightProfileHydrations = new Map<string, Promise<void>>();

async function postWithRetry(path: string, token: string, attempts = 2): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        // Empty JSON object — endpoints derive identity from the Bearer token
        // alone; the server requires application/json on all POSTs.
        body: JSON.stringify({}),
      });
      // 401 → token rejected server-side; retrying won't help this round.
      if (res.ok) return true;
      if (res.status === 401 || res.status === 400) return false;
      // 5xx/429 → transient; back off and retry.
    } catch {
      // Network error → retry.
    }
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, 600 * (i + 1)));
  }
  return false;
}

/** Fire-and-forget post-auth sync. Failures are recorded, never fatal. */
function syncProfile(fbUser: User): Promise<void> {
  if (syncedUids.has(fbUser.uid)) return Promise.resolve();
  const existing = inFlightSyncs.get(fbUser.uid);
  if (existing) return existing;

  const task = (async () => {
    try {
      const token = await fbUser.getIdToken();
      if (!token) return;

      const syncOk = await postWithRetry("/api/users/sync", token);
      if (!syncOk) {
        console.warn("[AuthProvider] Profile sync failed — will retry on next auth event.");
        return; // marker NOT set → future events retry
      }

      // Guest linking is best-effort but retried independently of the sync
      // result so a first-attempt failure doesn't orphan guest reports forever.
      const linkedOk = await postWithRetry("/api/audits/link-guest", token, 2);
      if (!linkedOk) {
        console.warn("[AuthProvider] Guest audit linking failed — reports remain accessible by direct link.");
      }

      syncedUids.add(fbUser.uid);
    } catch (err) {
      console.error("[AuthProvider] Unexpected sync error:", err);
    } finally {
      inFlightSyncs.delete(fbUser.uid);
    }
  })();

  inFlightSyncs.set(fbUser.uid, task);
  return task;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<RanklyUser | null>(null);
  // Deterministic on server AND client first render: always "loading".
  // (Deriving from `typeof window` caused React #418 — SSR rendered
  // loading=false while the client hydrated with loading=true.)
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<RanklyProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState(false);

  const refreshProfile = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth?.currentUser) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }
    const uid = auth.currentUser.uid;
    const isCurrentUser = () => auth.currentUser?.uid === uid;
    setProfileLoading(true);
    try {
      const res = await authenticatedFetch("/api/me/profile");
      const data = await res.json().catch(() => null);
      if (!isCurrentUser()) return;
      if (res.status === 403 && (data?.error === "ACCOUNT_DEACTIVATED" || data?.error === "ACCOUNT_DELETING")) {
        // The server rejected this workspace (lifecycle guard). Synthesize a
        // disabled profile so client routing sends the user into the
        // reactivation flow instead of treating it as an error.
        setProfile({
          nickname: null,
          photoURL: null,
          photoSource: null,
          bio: null,
          links: null,
          onboardingCompleted: false,
          onboardingStep: 1,
          onboarding: { websiteType: null, goals: null, website: null },
          accountStatus: data?.error === "ACCOUNT_DELETING" ? "deleting" : "deactivated",
        });
        setProfileError(false);
        return;
      }
      if (res.ok && data?.success && data.profile) {
        // Normalize the server subset onto RanklyProfile (photoURL/bio/links
        // power the optional profile layer; absent → null, never undefined).
        const p = data.profile as Partial<RanklyProfile> & {
          onboarding?: { websiteType: string | null; goals: string | null; website: string | null };
        };
        setProfile({
          nickname: p.nickname ?? null,
          photoURL: p.photoURL ?? null,
          photoSource: p.photoSource === "custom" || p.photoSource === "provider" || p.photoSource === "removed" ? p.photoSource : null,
          bio: p.bio ?? null,
          links: p.links ?? null,
          onboardingCompleted: Boolean(p.onboardingCompleted),
          onboardingStep: typeof p.onboardingStep === "number" ? p.onboardingStep : 1,
          onboarding: {
            websiteType: p.onboarding?.websiteType ?? null,
            goals: p.onboarding?.goals ?? null,
            website: p.onboarding?.website ?? null,
          },
          accountStatus:
            p.accountStatus === "deactivated" || p.accountStatus === "deleting"
              ? p.accountStatus
              : "active",
        });
        setProfileError(false);
      } else {
        setProfile(null);
        setProfileError(true);
      }
    } catch {
      if (isCurrentUser()) {
        setProfile(null);
        setProfileError(true);
      }
    } finally {
      if (isCurrentUser()) setProfileLoading(false);
    }
  }, []);

  const applyOptimisticProfilePatch = useCallback((patch: Partial<RanklyProfile>) => {
    let previous: RanklyProfile | null = null;
    setProfile((current) => {
      previous = current;
      return current ? { ...current, ...patch } : current;
    });
    return () => setProfile(previous);
  }, []);

  const retryProfileSync = useCallback(async (): Promise<boolean> => {
    const auth = getFirebaseAuth();
    const current = auth?.currentUser;
    if (!current) return false;
    await syncProfile(current);
    const synced = syncedUids.has(current.uid);
    if (synced) await refreshProfile();
    return synced;
  }, [refreshProfile]);

  /** Firestore work runs after Firebase has already published the user. */
  const schedulePostAuthProfileWork = useCallback((fbUser: User) => {
    const uid = fbUser.uid;
    if (inFlightProfileHydrations.has(uid)) return;
    const task: Promise<void> = (async () => {
      try {
        await syncProfile(fbUser);
        const auth = getFirebaseAuth();
        if (auth?.currentUser?.uid === uid) await refreshProfile();
      } finally {
        inFlightProfileHydrations.delete(uid);
      }
    })();
    inFlightProfileHydrations.set(uid, task);
  }, [refreshProfile]);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      // Firebase client not configured (e.g. missing NEXT_PUBLIC_ vars).
      // setState must happen post-hydration; justified exemption below.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser ? toRanklyUser(fbUser) : null);
      setLoading(false);
      if (fbUser) {
        // Mark workspace state pending in the same auth transition. Without
        // this, a restored user can submit an audit in the gap before the
        // sync/profile read starts and bypass onboarding routing client-side.
        setProfileLoading(true);
        // Strict ordering: resolve auth → sync profile → THEN fetch it.
        // Refreshing concurrently would race /api/me/profile against the
        // users/{uid} write and strand onboarding on a stale/empty profile.
        // A uid already marked synced skips straight to the fetch.
        schedulePostAuthProfileWork(fbUser);
      } else {
        setProfile(null);
        setProfileLoading(false);
        setProfileError(false);
      }
    });
    return unsub;
  }, [schedulePostAuthProfileWork]);

  const afterAuth = useCallback(async (fbUser: User) => {
    schedulePostAuthProfileWork(fbUser);

    try {
      localStorage.removeItem("rankly_guest_audit_used");
    } catch {}
    return toRanklyUser(fbUser);
  }, [schedulePostAuthProfileWork]);

  const signInWithGoogle = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth || !googleProvider) throw new Error("Authentication isn't configured yet.");
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return await afterAuth(cred.user);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, [afterAuth]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error("Authentication isn't configured yet.");
      const gate = await authGate("login", email);
      if (!gate.allowed) throw new Error(gate.message ?? "Too many attempts. Please try again later.");
      try {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        return await afterAuth(cred.user);
      } catch (err) {
        throw new Error(mapAuthError(err));
      }
    },
    [afterAuth]
  );

  const signUpEmail = useCallback(
    async (name: string, email: string, password: string) => {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error("Authentication isn't configured yet.");
      const gate = await authGate("signup", email);
      if (!gate.allowed) throw new Error(gate.message ?? "Too many attempts. Please try again later.");
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() }).catch(() => {});
        }
        if (!cred.user.emailVerified) {
          try {
            const resendGate = await authGate("verifyResend", cred.user.email ?? email);
            if (resendGate.allowed) {
              await sendEmailVerification(cred.user);
            }
          } catch (verifErr) {
            console.warn("[AuthProvider] Immediate verification email send failed on signup:", verifErr);
          }
        }
        return await afterAuth(cred.user);
      } catch (err) {
        throw new Error(mapAuthError(err));
      }
    },
    [afterAuth]
  );

  const resetPassword = useCallback(async (email: string) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error("Authentication isn't configured yet.");
    const gate = await authGate("reset", email);
    if (!gate.allowed) {
      // Same neutral wording as success — reset attempts must never confirm
      // whether an account exists, even when throttled.
      throw new Error(PASSWORD_RESET_NEUTRAL_MESSAGE);
    }
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err) {
      throw new Error(mapResetAuthError(err));
    }
  }, []);

  const sendVerificationEmail = useCallback(async () => {
    const auth = getFirebaseAuth();
    const current = auth?.currentUser;
    if (!current) throw new Error("Your session expired. Please sign in again.");
    if (current.emailVerified) return;
    const gate = await authGate("verifyResend", current.email ?? "");
    if (!gate.allowed) throw new Error(gate.message ?? "Too many attempts. Please try again later.");
    try {
      await sendEmailVerification(current);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, []);

  const refreshVerification = useCallback(async () => {
    const auth = getFirebaseAuth();
    const current = auth?.currentUser;
    if (!current) return false;
    try {
      await reload(current);
      if (current.emailVerified) {
        // Refresh the Firebase ID token so server-side endpoints immediately
        // observe the updated email_verified claim.
        await current.getIdToken(true).catch(() => null);
        // Force a fresh sync so Firestore profile and post-verification audit
        // reconciliation run against the verified token.
        syncedUids.delete(current.uid);
        syncProfile(current).catch(() => null);
        await refreshProfile().catch(() => null);
      }
      setUser(toRanklyUser(current));
      return current.emailVerified;
    } catch {
      return current.emailVerified;
    }
  }, [refreshProfile]);

  const signOutUser = useCallback(async () => {
    const auth = getFirebaseAuth();
    const uid = auth?.currentUser?.uid;
    if (auth) await firebaseSignOut(auth);
    // Reset per-session transient state so a subsequent login re-syncs
    // (refreshing lastLoginAt) instead of being skipped by the synced marker.
    if (uid) {
      syncedUids.delete(uid);
      inFlightSyncs.delete(uid);
      inFlightProfileHydrations.delete(uid);
    }
    setUser(null);
    setProfile(null);
    setProfileLoading(false);
    setProfileError(false);
  }, []);

  const getIdToken = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth?.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      profile,
      profileLoading,
      profileError,
      refreshProfile,
      applyOptimisticProfilePatch,
      retryProfileSync,
      signInWithGoogle,
      signInEmail,
      signUpEmail,
      resetPassword,
      sendVerificationEmail,
      refreshVerification,
      signOutUser,
      getIdToken,
    }),
    [
      user,
      loading,
      profile,
      profileLoading,
      profileError,
      refreshProfile,
      applyOptimisticProfilePatch,
      retryProfileSync,
      signInWithGoogle,
      signInEmail,
      signUpEmail,
      resetPassword,
      sendVerificationEmail,
      refreshVerification,
      signOutUser,
      getIdToken,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
