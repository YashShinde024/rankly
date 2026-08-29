"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { isPrivateRanklyAvatarUrl } from "@/lib/photo/display-photo";

type Props = Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string;
};

/**
 * Loads Rankly-managed private avatars with a Firebase bearer token. Native
 * image requests cannot attach that token, so successful responses are kept as
 * page-local object URLs and are revoked when the image changes or unmounts.
 */
export function PrivateAvatar({ src, alt = "", ...props }: Props) {
  const { getIdToken } = useAuth();
  const [privateAvatar, setPrivateAvatar] = useState<{ source: string; objectUrl: string } | null>(null);
  const isPrivateAvatar = isPrivateRanklyAvatarUrl(src);

  useEffect(() => {
    if (!isPrivateRanklyAvatarUrl(src)) return;

    let active = true;
    let objectUrl: string | null = null;
    void (async () => {
      const token = await getIdToken();
      if (!token) return;
      const response = await fetch(src, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!response.ok) return;
      objectUrl = URL.createObjectURL(await response.blob());
      if (active) setPrivateAvatar({ source: src, objectUrl });
    })().catch(() => {
      // A missing/expired session should render the surrounding fallback, not
      // leak a private route URL into an unauthenticated image request.
    });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [getIdToken, src]);

  // Do not briefly show a previous image after replacement while the new
  // authenticated fetch is in flight.
  if (isPrivateAvatar && (!privateAvatar || privateAvatar.source !== src)) return null;
  const renderedSrc = isPrivateAvatar ? privateAvatar?.objectUrl : src;
  if (!renderedSrc) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={renderedSrc} alt={alt} {...props} />;
}
