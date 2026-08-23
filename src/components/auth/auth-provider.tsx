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

/** Track the last profile-synced UID so StrictMode double-effects and
 *  re-renders never fire duplicate /api/users/sync + link-guest requests. */
let lastSyncedUid: string | null = null;

/** Fire-and-forget post-auth sync. Never throws; failures are non-fatal. */
async function syncProfile(fbUser: User) {
  if (lastSyncedUid === fbUser.uid) return; // dedupe StrictMode/re-render
  lastSyncedUid = fbUser.uid;
  try {
    const token = await fbUser.getIdToken();
    if (!token) return;

    // Profile sync — safe to skip silently on failure.
    await authenticatedFetch("/api/users/sync", { method: "POST" }).catch(() => {});

    // Link guest-created audits (cookie-verified server-side). Skipped when
    // no token could be acquired — a header-less call would always 401.
    await authenticatedFetch("/api/audits/link-guest", { method: "POST" }).catch(() => {});
  } catch {
    // Optional post-login sync must never crash or sign the user out.
  }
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
