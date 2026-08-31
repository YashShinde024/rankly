export const MONETAG_SCRIPT_ID = "monetag-ad-channel";
export const MONETAG_SCRIPT_SRC = "https://nap5k.com/tag.min.js";
export const MONETAG_ZONE = "11688447";

/**
 * A deliberately inert visual marker for placements chosen by Rankly's
 * editorial layouts. The document-level Monetag loader belongs in RootLayout,
 * outside this React-owned placement component.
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
