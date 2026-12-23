/**
 * Safe Adsterra ad loader and single-flight queue manager.
 *
 * Requirements addressed:
 * 1. Each slot receives its exact publisher configuration (key, format, width, height, params).
 * 2. Configuration is initialized immediately before loading the script.
 * 3. Prevents concurrent modification of the shared global `atOptions` variable.
 * 4. Supports friendly iframe isolation so that each ad unit's
 *    window/document context is completely isolated, preventing any global collision
 *    even when multiple ad units render on the same page.
 *    NOTE: Friendly iframes isolate globals and script environments, but are same-origin
 *    and deliberately not HTML5 sandbox restricted so that ad scripts can function.
 * 5. Handles cleanup when components unmount.
 * 6. Prevents re-running during React re-renders or navigation.
 */

import { AD_UNITS, type AdSlotType } from "./ad-config";

export interface RenderAdOptions {
  container: HTMLElement;
  slotType: AdSlotType;
  nonce?: string;
  personalized?: boolean;
  onStateChange?: (state: AdLifecycleState) => void;
  onLoaded?: () => void;
  onError?: (err: Error) => void;
}

export type AdLifecycleState =
  | "mounted"
  | "script_requested"
  | "script_loaded"
  | "render_state_unknown"
  | "error"
  | "timeout";

/**
 * Renders an Adsterra ad unit into a target container element using an isolated
 * friendly iframe.
 *
 * WHY FRIENDLY IFRAME:
 * Adsterra publisher tags rely on a global `atOptions` variable and synchronous
 * `document.currentScript` or script tags to inject their iframe/markup.
 * Rendering directly into the top-level window when 2+ units are on a page causes
 * race conditions with `window.atOptions` and DOM placement.
 * By constructing a clean, friendly <iframe> matching the exact publisher dimensions,
 * each ad unit has its OWN isolated `window` and `document`. In this isolated document:
 *  - `window.atOptions` is completely isolated to this specific unit.
 *  - `window.atOptions.key` matches this exact ad unit.
 *  - The script executes in its own document scope without interfering with any other unit.
 *  - Friendly iframes isolate JavaScript execution contexts without applying HTML5 sandbox
 *    restrictions (which would break third-party ad script execution and redirects).
 *  - Cleanup on component unmount simply destroys the iframe.
 *  - The top-level Rankly page remains pristine, secure, and resilient.
 */
export function renderAdsterraUnit(options: RenderAdOptions): () => void {
  const { container, slotType, nonce, personalized = true, onStateChange, onLoaded, onError } = options;
  const config = AD_UNITS[slotType];

  if (!config || !container) {
    onStateChange?.("error");
    onError?.(new Error(`Invalid ad slot configuration for ${slotType}`));
    return () => {};
  }

  let cleanedUp = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let terminalStateReached = false;
  onStateChange?.("mounted");

  // Clear existing children in container
  container.innerHTML = "";

  // Create friendly iframe (unrestricted same-origin document for Adsterra script execution)
  const iframe = document.createElement("iframe");
  iframe.width = String(config.width);
  iframe.height = String(config.height);
  iframe.title = `Advertisement - ${config.name}`;
  iframe.setAttribute("scrolling", "no");
  iframe.setAttribute("frameborder", "0");
  iframe.setAttribute("marginwidth", "0");
  iframe.setAttribute("marginheight", "0");
  iframe.style.border = "none";
  iframe.style.overflow = "hidden";
  iframe.style.width = `${config.width}px`;
  iframe.style.height = `${config.height}px`;
  iframe.style.maxWidth = "100%";
  iframe.style.display = "block";

  const markScriptLoaded = () => {
    if (cleanedUp || terminalStateReached) return;
    terminalStateReached = true;
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    onStateChange?.("script_loaded");
    onStateChange?.("render_state_unknown");
    onLoaded?.();
  };

  const markScriptError = (err: unknown) => {
    if (cleanedUp || terminalStateReached) return;
    terminalStateReached = true;
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    onStateChange?.("error");
    onError?.(err instanceof Error ? err : new Error(`Adsterra script failed: ${String(err)}`));
  };

  const markTimeout = () => {
    if (cleanedUp || terminalStateReached) return;
    terminalStateReached = true;
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    onStateChange?.("timeout");
  };

  // Note: We do NOT use iframe.onload as proof of external script execution.
  // The iframe itself finishes loading its initial blank/doc.write structure almost immediately,
  // whereas the external script load/error events trigger via direct script listeners or bridge callbacks.
  iframe.onerror = (e) => {
    markScriptError(e);
  };

  container.appendChild(iframe);

  try {
    const doc = iframe.contentWindow?.document;
    if (!doc) {
      throw new Error("Unable to access iframe document for ad rendering");
    }

    // Expose lifecycle bridge callbacks on the iframe window before writing content
    const win = iframe.contentWindow as unknown as {
      __rklAdLoaded?: () => void;
      __rklAdError?: (e: unknown) => void;
    };
    if (win) {
      win.__rklAdLoaded = markScriptLoaded;
      win.__rklAdError = markScriptError;
    }

    doc.open();

    const atOptions = {
      key: config.key,
      format: config.format,
      height: config.height,
      width: config.width,
      params: {
        ...(config.params || {}),
        ...(!personalized ? { npa: "1" } : {}),
      },
    };

    const htmlContent = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <base target="_blank">
  <style>
    body {
      margin: 0;
      padding: 0;
      overflow: hidden;
      background: transparent;
      display: flex;
      align-items: center;
      justify-content: center;
    }
  </style>
</head>
<body></body>
</html>`;

    onStateChange?.("script_requested");

    // 15s timeout to detect stalled script fetches
    timeoutId = setTimeout(() => {
      markTimeout();
    }, 15000);

    doc.write(htmlContent);
    doc.close();

    // Assign publisher options directly on the isolated friendly-iframe window
    // and load the external script via DOM API. Avoids inline <script> tags and
    // inline event-handler attributes (onload/onerror), keeping Adsterra compatible
    // with strict CSP + 'strict-dynamic' even on static pages without a nonce.
    (win as unknown as { atOptions?: typeof atOptions }).atOptions = atOptions;
    const script = doc.createElement("script");
    script.type = "text/javascript";
    if (nonce) {
      script.nonce = nonce;
    }
    script.src = config.scriptUrl;
    script.addEventListener("load", () => markScriptLoaded());
    script.addEventListener("error", (event) => markScriptError(event));
    doc.body.appendChild(script);
  } catch (err) {
    markScriptError(err);
  }

  return () => {
    cleanedUp = true;
    if (timeoutId) clearTimeout(timeoutId);
    try {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    } catch {
      // Ignore unmount errors
    }
  };
}
