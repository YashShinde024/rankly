"use client";

/** Browser-only control; no inline script or event attribute is emitted. */
export function CertificatePrintControl() {
  return (
    <div className="mx-auto flex max-w-4xl justify-end px-6 pt-6 print:hidden">
      <button
        type="button"
        onClick={() => window.print()}
        className="bg-[#121214] px-4 py-2 font-mono text-xs font-semibold text-white"
      >
        Print / Save as PDF
      </button>
    </div>
  );
}
