"use client";

import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
import {
  type CookieConsentPreferences,
  CONSENT_COOKIE_NAME,
  CONSENT_STORAGE_KEY,
  CURRENT_CONSENT_VERSION,
  CONSENT_RETENTION_DAYS,
  DEFAULT_CONSENT,
} from "./cookie-consent-config";

interface CookieConsentContextValue {
  consent: CookieConsentPreferences | null;
  hasDecided: boolean;
  isBannerOpen: boolean;
  isSettingsOpen: boolean;
  acceptAll: () => void;
  rejectOptional: () => void;
  saveCustomPreferences: (prefs: { preferences: boolean; analytics: boolean; advertising: boolean }) => void;
  openSettings: () => void;
  closeSettings: () => void;
}

const CookieConsentContext = createContext<CookieConsentContextValue>({
  consent: null,
  hasDecided: false,
  isBannerOpen: false,
  isSettingsOpen: false,
  acceptAll: () => {},
  rejectOptional: () => {},
  saveCustomPreferences: () => {},
  openSettings: () => {},
  closeSettings: () => {},
});

export function readStoredConsent(): CookieConsentPreferences | null {
  if (typeof window === "undefined" || typeof document === "undefined") return null;

  try {
    // 1. Try reading from primary key in localStorage ('pref')
    let rawValue: string | null = null;
    try {
      rawValue = localStorage.getItem(CONSENT_STORAGE_KEY) || localStorage.getItem(CONSENT_COOKIE_NAME);
    } catch {
      // Storage restricted
    }

    // 2. Fallback to 1st-party cookie
    if (!rawValue) {
      const cookies = document.cookie.split(";").map((c) => c.trim());
      const match = cookies.find((c) => c.startsWith(`${CONSENT_COOKIE_NAME}=`));
      if (match) {
        rawValue = decodeURIComponent(match.substring(CONSENT_COOKIE_NAME.length + 1));
      }
    }

    if (!rawValue) return null;

    const parsed = JSON.parse(rawValue) as CookieConsentPreferences;
    // Check version and shape validity
    if (
      parsed &&
      parsed.version === CURRENT_CONSENT_VERSION &&
      parsed.essential === true &&
      typeof parsed.advertising === "boolean"
    ) {
      return parsed;
    }
  } catch {
    // Invalid JSON or blocked storage
  }

  return null;
}

export function persistConsent(prefs: CookieConsentPreferences) {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  try {
    const jsonStr = JSON.stringify(prefs);
    const maxAge = CONSENT_RETENTION_DAYS * 24 * 60 * 60;
    // Persist as 1st-party cookie with SameSite=Lax and Secure
    const isSecure = window.location.protocol === "https:";
    document.cookie = `${CONSENT_COOKIE_NAME}=${encodeURIComponent(jsonStr)}; path=/; max-age=${maxAge}; SameSite=Lax${
      isSecure ? "; Secure" : ""
    }`;

    // Store in localStorage under 'pref' as requested, plus legacy key for backward compatibility
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, jsonStr);
      localStorage.setItem(CONSENT_COOKIE_NAME, jsonStr);
    } catch {
      // Storage quota or restriction
    }
  } catch {
    // Handled gracefully if storage is restricted
  }
}

export function CookieConsentProvider({ children }: { children: React.ReactNode }) {
  const [consent, setConsent] = useState<CookieConsentPreferences | null>(DEFAULT_CONSENT);
  const [hasDecided, setHasDecided] = useState(false);
  const [isBannerOpen, setIsBannerOpen] = useState(true);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  // The initial client render must match static server HTML; storage is only
  // available after hydration and may differ from the server's default.
  useEffect(() => {
    const stored = readStoredConsent();
    if (stored) {
      // Reading browser-only storage after the server-matching render is
      // required for hydration; this one-time synchronization is intentional.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConsent(stored);
      setHasDecided(true);
      setIsBannerOpen(false);
    }
  }, []);

  const acceptAll = useCallback(() => {
    const newPrefs: CookieConsentPreferences = {
      essential: true,
      preferences: true,
      analytics: true,
      advertising: true,
      version: CURRENT_CONSENT_VERSION,
      timestamp: new Date().toISOString(),
    };
    persistConsent(newPrefs);
    setConsent(newPrefs);
    setHasDecided(true);
    setIsBannerOpen(false);
    setIsSettingsOpen(false);
  }, []);

  const rejectOptional = useCallback(() => {
    const newPrefs: CookieConsentPreferences = {
      essential: true,
      preferences: false,
      analytics: false,
      advertising: false,
      version: CURRENT_CONSENT_VERSION,
      timestamp: new Date().toISOString(),
    };
    persistConsent(newPrefs);
    setConsent(newPrefs);
    setHasDecided(true);
    setIsBannerOpen(false);
    setIsSettingsOpen(false);
  }, []);

  const saveCustomPreferences = useCallback(
    (prefs: { preferences: boolean; analytics: boolean; advertising: boolean }) => {
      const newPrefs: CookieConsentPreferences = {
        essential: true,
        preferences: prefs.preferences,
        analytics: prefs.analytics,
        advertising: prefs.advertising,
        version: CURRENT_CONSENT_VERSION,
        timestamp: new Date().toISOString(),
      };
      persistConsent(newPrefs);
      setConsent(newPrefs);
      setHasDecided(true);
      setIsBannerOpen(false);
      setIsSettingsOpen(false);
    },
    []
  );

  const openSettings = useCallback(() => {
    setIsSettingsOpen(true);
  }, []);

  const closeSettings = useCallback(() => {
    setIsSettingsOpen(false);
  }, []);

  return (
    <CookieConsentContext.Provider
      value={{
        consent,
        hasDecided,
        isBannerOpen,
        isSettingsOpen,
        acceptAll,
        rejectOptional,
        saveCustomPreferences,
        openSettings,
        closeSettings,
      }}
    >
      {children}
    </CookieConsentContext.Provider>
  );
}

export function useCookieConsent() {
  return useContext(CookieConsentContext);
}
