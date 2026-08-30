"use client";

import { useEffect, useRef, useState } from "react";

const MONETAG_SCRIPT_SRC = "https://nap5k.com/tag.min.js";
const MONETAG_ZONE = "11688447";
const SCRIPT_SELECTOR = `script[data-zone="${MONETAG_ZONE}"]`;

type InjectionStatus = "idle" | "loading" | "loaded" | "failed";

/**
 * Module-level zone state. It deliberately lives OUTSIDE the component:
 * unmount/remount (client navigation) must never create a duplicate script
 * while one is loading or already loaded, and a FAILED load must never be a
 * permanent latch — the next mount retries (unlike the old
 * `globalInjected` boolean, which disabled the ad forever after the very
 * first attempt, successful or not).
 */
let zoneStatus: InjectionStatus = "idle";

/** Attach one-shot outcome listeners exactly once per script element. */
function attachOutcomeListeners(
  script: HTMLScriptElement,
  onSettled: (ok: boolean) => void
): void {
  if (script.dataset.monetagBound === "true") return;
  script.dataset.monetagBound = "true";
  const settle = (ok: boolean) => {
    zoneStatus = ok ? "loaded" : "failed";
    if (!ok) {
      // Drop the dead element so a retry builds a fresh script instead of
      // trusting a node the network already rejected.
      script.remove();
    }
    onSettled(ok);
  };
  script.addEventListener("load", () => settle(true), { once: true });
  script.addEventListener("error", () => settle(false), { once: true });
}

function injectMonetagScript(onSettled: (ok: boolean) => void): void {
  if (typeof document === "undefined") return;

  if (zoneStatus === "loaded") {
    onSettled(true);
    return;
  }
  if (zoneStatus === "failed") {
    // Retry path — "failed" is never terminal.
    zoneStatus = "idle";
  }

  const existing = document.querySelector<HTMLScriptElement>(SCRIPT_SELECTOR);
  if (existing) {
    // A previous mount (client navigation keeps the document alive) already
    // put the tag in the document. Reuse it — never inject a duplicate.
    if (zoneStatus === "idle") zoneStatus = "loading";
    attachOutcomeListeners(existing, onSettled);
    return;
  }

  zoneStatus = "loading";
  const script = document.createElement("script");
  script.src = MONETAG_SCRIPT_SRC;
  script.async = true;
  script.dataset.zone = MONETAG_ZONE;
  attachOutcomeListeners(script, onSettled);
  // Injected into <head>, NOT into a React-managed subtree: React never
  // reconciles document.head, so provider-owned DOM cannot trigger
  // hydration or reconciliation errors. The rendered container below stays
  // an empty React-owned slot used purely for layout height.
  document.head.appendChild(script);
}

/** Test helper — restores the pristine idle state and clears the document. */
export function resetMonetagInjection() {
  zoneStatus = "idle";
  if (typeof document !== "undefined") {
    document.querySelectorAll(SCRIPT_SELECTOR).forEach((s) => s.remove());
  }
}

/**
 * Load-state display copy. The ad itself is provider-rendered; on failure the
 * slot keeps its reserved height and offers an honest status instead of an
 * empty box.
 */
function statusCopy(status: InjectionStatus): string | null {
  if (status === "loading") return "Loading advertisement…";
  if (status === "failed") return "Advertisement unavailable.";
  return null;
}

export function MonetagAd({
  className,
  disabled,
}: {
  className?: string;
  disabled?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<InjectionStatus>("idle");
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    if (disabled) return;
    injectMonetagScript((ok) => {
      if (mountedRef.current) setStatus(ok ? "loaded" : "failed");
    });
    return () => {
      mountedRef.current = false;
    };
  }, [disabled]);

  if (disabled) {
    return null;
  }

  const note = statusCopy(status);

  return (
    <div className={["monetag-ad-wrapper", className].filter(Boolean).join(" ")}>
      <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8C94] mb-2">
        Advertisement
      </p>
      <div
        ref={containerRef}
        className="monetag-ad-container min-h-[250px] w-full overflow-hidden"
      />
      <p
        aria-live="polite"
        className={[
          "mt-2 text-[10px] font-mono tracking-wide text-[#8C8C94]",
          note ? "" : "hidden",
        ].join(" ")}
      >
        {note ?? ""}
      </p>
    </div>
  );
}
