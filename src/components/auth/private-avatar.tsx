"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";

type Props = Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string;
};

const PRIVATE_AVATAR_PATH = "/api/profile-photo/";

/**
 * Loads Rankly-managed private avatars with a Firebase bearer token. Native
 * image requests cannot attach that token, so successful responses are kept as
 * page-local object URLs and are revoked when the image changes or unmounts.
 */
export function PrivateAvatar({ src, alt = "", ...props }: Props) {
  const { getIdToken } = useAuth();
  const [privateObjectUrl, setPrivateObjectUrl] = useState<string | null>(null);
  const isPrivateAvatar = src.startsWith(PRIVATE_AVATAR_PATH);

  useEffect(() => {
    if (!src.startsWith(PRIVATE_AVATAR_PATH)) return;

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
      if (active) setPrivateObjectUrl(objectUrl);
    })().catch(() => {
      // A missing/expired session should render the surrounding fallback, not
      // leak a private route URL into an unauthenticated image request.
    });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [getIdToken, src]);

  if (isPrivateAvatar && !privateObjectUrl) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={isPrivateAvatar ? privateObjectUrl! : src} alt={alt} {...props} />;
}
