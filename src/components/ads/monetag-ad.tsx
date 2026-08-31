export const MONETAG_SCRIPT_ID = "monetag-ad-channel";
export const MONETAG_SCRIPT_SRC = "https://n6wxm.com/vignette.min.js";
export const MONETAG_ZONE = "11697149";

/**
 * A deliberately inert visual marker for editorial placement references.
 * The Monetag Vignette format is a provider-controlled vignette banner whose
 * document-level loader belongs in RootLayout, outside this React-owned component.
 * It does not require or occupy a fixed-height ad slot container.
 */
export function MonetagAd({ className }: { className?: string }) {
  return (
    <aside
      aria-label="Advertisement"
      className={["monetag-ad-wrapper", className].filter(Boolean).join(" ")}
    >
      <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8C94]">
        Advertisement
      </p>
    </aside>
  );
}
