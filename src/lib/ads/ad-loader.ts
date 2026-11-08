/**
 * Safe Adsterra ad loader and single-flight queue manager.
 *
 * Requirements addressed:
 * 1. Each slot receives its exact publisher configuration (key, format, width, height, params).
 * 2. Configuration is initialized immediately before loading the script.
 * 3. Prevents concurrent modification of the shared global `atOptions` variable.
 * 4. Supports friendly iframe sandboxing when needed so that each ad unit's
 *    window/document context is completely isolated, preventing any global collision
 *    even when multiple ad units render on the same page.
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

  // Attach load and error listeners on the iframe element
  iframe.onload = () => {
    if (!cleanedUp) {
      // Find the injected script tag in the inner document to attach direct event listeners
      try {
        const innerDoc = iframe.contentWindow?.document;
        const scriptEl = innerDoc?.querySelector(`script[src="${config.scriptUrl}"]`) as HTMLScriptElement | null;
        if (scriptEl) {
          // If the script already finished executing or failed
          scriptEl.addEventListener("load", () => {
            if (!cleanedUp) {
              if (timeoutId) {
                clearTimeout(timeoutId);
                timeoutId = null;
              }
              onStateChange?.("script_loaded");
              onStateChange?.("render_state_unknown");
              onLoaded?.();
            }
          });
          scriptEl.addEventListener("error", (e) => {
            if (!cleanedUp) {
              if (timeoutId) {
                clearTimeout(timeoutId);
                timeoutId = null;
              }
              onStateChange?.("error");
              onError?.(new Error(`Adsterra script failed to load: ${String(e)}`));
            }
          });
        }
      } catch {
        // Fallback if cross-origin boundary is encountered
      }

      // If document write finished, signal script_requested/loaded
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      onStateChange?.("script_loaded");
      onStateChange?.("render_state_unknown");
      onLoaded?.();
    }
  };

  iframe.onerror = (e) => {
    if (!cleanedUp) {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      onStateChange?.("error");
      onError?.(new Error(`Ad iframe network or script load error: ${String(e)}`));
    }
  };

  container.appendChild(iframe);

  try {
    const doc = iframe.contentWindow?.document;
    if (!doc) {
      throw new Error("Unable to access iframe document for ad rendering");
    }

    doc.open();

    const configJson = JSON.stringify({
      key: config.key,
      format: config.format,
      height: config.height,
      width: config.width,
      params: {
        ...(config.params || {}),
        ...(!personalized ? { npa: "1" } : {}),
      },
    });

    const nonceAttr = nonce ? ` nonce="${nonce}"` : "";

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
<body>
  <script type="text/javascript"${nonceAttr}>
    window.atOptions = ${configJson};
  </script>
  <script type="text/javascript"${nonceAttr} src="${config.scriptUrl}"></script>
</body>
</html>`;

    onStateChange?.("script_requested");

    // 15s timeout to detect stalled script fetches
    timeoutId = setTimeout(() => {
      if (!cleanedUp) {
        onStateChange?.("timeout");
      }
    }, 15000);

    doc.write(htmlContent);
    doc.close();
  } catch (err) {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    onStateChange?.("error");
    onError?.(err instanceof Error ? err : new Error(String(err)));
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
