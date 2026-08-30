"use client";

import { useEffect, useRef } from "react";

const MONETAG_SCRIPT_SRC = "https://nap5k.com/tag.min.js";
const MONETAG_ZONE = "11688447";

let globalInjected = false;

function injectMonetag(container: HTMLElement | null) {
  if (typeof document === "undefined" || !container) return;
  if (globalInjected) return;

  const existing = document.querySelector(`script[data-zone="${MONETAG_ZONE}"]`);
  if (existing) {
    globalInjected = true;
    return;
  }

  globalInjected = true;
  const script = document.createElement("script");
  script.dataset.zone = MONETAG_ZONE;
  script.src = MONETAG_SCRIPT_SRC;
  script.async = true;
  container.appendChild(script);
}

export function resetMonetagInjection() {
  globalInjected = false;
}

export function MonetagAd({ className, disabled }: { className?: string; disabled?: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (disabled) return;
    injectMonetag(containerRef.current);
  }, [disabled]);

  if (disabled) {
    return null;
  }

  return (
    <div className={["monetag-ad-wrapper", className].filter(Boolean).join(" ")}>
      <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8C94] mb-2">
        Advertisement
      </p>
      <div
        ref={containerRef}
        className="monetag-ad-container min-h-[250px] w-full overflow-hidden"
      />
    </div>
  );
}
