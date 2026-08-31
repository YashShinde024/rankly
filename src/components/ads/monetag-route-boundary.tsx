"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isMonetagAllowedPath } from "@/lib/monetag/routes";

/**
 * Root layouts persist across App Router client navigation. Crossing between
 * ad-supported and excluded routes therefore needs a document navigation so
 * the head-only tag is added or omitted for the new document. This component
 * never creates, removes, or mutates provider DOM.
 */
export function MonetagRouteBoundary() {
  const pathname = usePathname();
  const previousPathname = useRef(pathname);

  useEffect(() => {
    const previous = previousPathname.current;
    previousPathname.current = pathname;

    if (
      previous !== pathname &&
      isMonetagAllowedPath(previous) !== isMonetagAllowedPath(pathname)
    ) {
      window.location.reload();
    }
  }, [pathname]);

  return null;
}
