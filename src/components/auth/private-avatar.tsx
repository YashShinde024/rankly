"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { isPrivateRanklyAvatarUrl } from "@/lib/photo/display-photo";

type Props = Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string;
  /**
   * Rendered for EVERY non-photo state: loading, token unavailable, expired
   * session, non-200 response, object-URL failure, decode failure, and
   * non-private URLs. Callers pass deterministic initials; the built-in
   * default is a neutral "?" disc (never a broken icon, blank box, provider
   * image, or stale photo).
   */
  fallback?: ReactNode;
};

/**
 * Loads Rankly-managed private avatars with a Firebase bearer token. Native
 * image requests cannot attach that token, so successful responses are kept as
 * page-local object URLs and are revoked when the image changes or unmounts.
 *
 * Hard-fallback contract: while a replacement is loading the FALLBACK shows
 * (never the stale photo, never blank), and any failure permanently shows the
 * fallback for that src. A missing/expired session renders the fallback, not
 * a leaked private-route URL in an unauthenticated image request.
 */
export function PrivateAvatar({ src, alt = "", fallback, ...props }: Props) {
  const { getIdToken } = useAuth();
  const [loaded, setLoaded] = useState<{ forSrc: string; url: string } | null>(null);
  // Failure is tracked per-src (set only from async callbacks) so a failed
  // src never poisons its replacement and no synchronous effect setState is
  // needed — while loading, `loaded.forSrc !== src` already shows fallback.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const isPrivateAvatar = isPrivateRanklyAvatarUrl(src);

  useEffect(() => {
    if (!isPrivateRanklyAvatarUrl(src)) return;
    let active = true;
    let objectUrl: string | null = null;
    void (async () => {
      const fail = () => {
        if (active) setFailedSrc(src);
      };
      try {
        const token = await getIdToken();
        if (!token) {
          fail();
          return;
        }
        const response = await fetch(src, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!response.ok) {
          fail();
          return;
        }
        const blob = await response.blob();
        try {
          objectUrl = URL.createObjectURL(blob);
        } catch {
          fail();
          return;
        }
        if (active) setLoaded({ forSrc: src, url: objectUrl });
      } catch {
        fail();
      }
    })();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [getIdToken, src]);

  const renderFallback = (
    <>
      {fallback ?? (
        <span
          aria-hidden="true"
          className={`inline-flex items-center justify-center rounded-full bg-[#121214] text-white font-mono font-semibold ${props.className ?? ""}`}
        >
          ?
        </span>
      )}
    </>
  );

  if (!isPrivateAvatar || failedSrc === src || loaded?.forSrc !== src) return renderFallback;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={loaded.url} alt={alt} onError={() => setFailedSrc(src)} {...props} />;
}
