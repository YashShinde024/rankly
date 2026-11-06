"use client";

import React, { createContext, useContext, useMemo } from "react";
import { usePathname } from "next/navigation";
import { isAdPermittedOnRoute } from "@/lib/ads/ad-routes";
import { useCookieConsent } from "@/components/cookie-consent/cookie-provider";

interface AdContextValue {
  enabled: boolean;
  nonce?: string;
  isPermitted: boolean;
  advertisingConsentGranted: boolean;
  hasConsentDecided: boolean;
  pathname: string;
}

const AdContext = createContext<AdContextValue>({
  enabled: true,
  nonce: undefined,
  isPermitted: true,
  advertisingConsentGranted: false,
  hasConsentDecided: false,
  pathname: "/",
});

export interface AdProviderProps {
  children: React.ReactNode;
  nonce?: string;
  enabled?: boolean;
}

/**
 * Root advertising context provider.
 * Integrates directly with CookieConsent to ensure optional advertising tracking
 * scripts run only when the visitor has explicitly provided consent.
 */
export function AdProvider({
  children,
  nonce,
  enabled = true,
}: AdProviderProps) {
  const pathname = usePathname() || "/";
  const { consent, hasDecided } = useCookieConsent();

  const isPermitted = useMemo(() => isAdPermittedOnRoute(pathname), [pathname]);
  const advertisingConsentGranted = Boolean(consent?.advertising);

  const value = useMemo(
    () => ({
      enabled,
      nonce,
      isPermitted,
      advertisingConsentGranted,
      hasConsentDecided: hasDecided,
      pathname,
    }),
    [enabled, nonce, isPermitted, advertisingConsentGranted, hasDecided, pathname]
  );

  return <AdContext.Provider value={value}>{children}</AdContext.Provider>;
}

export function useAdContext(): AdContextValue {
  return useContext(AdContext);
}
