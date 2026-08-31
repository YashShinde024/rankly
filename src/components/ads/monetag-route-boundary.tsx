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
      // Monetag injects route-scoped scripts that cannot be reliably removed
      // during a client transition. A full reload costs one navigation, but
      // prevents stale ad state; ad failures remain isolated from auditing.
      window.location.reload();
    }
  }, [pathname]);

  return null;
}
