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
import { mapAuthError } from "@/lib/firebase/errors";

export interface RanklyUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}

export interface RanklyProfile {
  nickname: string | null;
  onboardingCompleted: boolean;
  onboardingStep: number;
  onboarding: { websiteType: string | null; goals: string | null };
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

async function postWithRetry(path: string, token: string, attempts = 3): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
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
      return;
    }
    setProfileLoading(true);
    try {
      const res = await authenticatedFetch("/api/me/profile");
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data.profile) {
        setProfile(data.profile as RanklyProfile);
        setProfileError(false);
      } else {
        setProfile(null);
        setProfileError(true);
      }
    } catch {
      setProfile(null);
      setProfileError(true);
    } finally {
      setProfileLoading(false);
    }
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

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      // Firebase client not configured (e.g. missing NEXT_PUBLIC_ vars).
      // setState must happen post-hydration; justified exemption below.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
      return;
    }
    // Track whether this is a fresh page load (sync profile) vs later changes.
    let first = true;
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser ? toRanklyUser(fbUser) : null);
      setLoading(false);
      if (fbUser) {
        void refreshProfile();
        if (first) void syncProfile(fbUser);
      } else {
        setProfile(null);
      }
      first = false;
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const afterAuth = useCallback(async (fbUser: User) => {
    await syncProfile(fbUser);

    try {
      localStorage.removeItem("rankly_guest_audit_used");
    } catch {}
    return toRanklyUser(fbUser);
  }, []);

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
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() }).catch(() => {});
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
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }, []);

  const sendVerificationEmail = useCallback(async () => {
    const auth = getFirebaseAuth();
    const current = auth?.currentUser;
    if (!current) throw new Error("Your session expired. Please sign in again.");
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
      setUser(toRanklyUser(current));
      return current.emailVerified;
    } catch {
      return current.emailVerified;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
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
