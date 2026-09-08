"use client";

import React, { useState } from "react";
import { Check, Copy, Download, ExternalLink, ShieldCheck } from "lucide-react";
import type { PublicCertificateView } from "@/lib/certification/records";

interface BadgeEmbedSectionProps {
  certificate: PublicCertificateView;
  siteUrl?: string;
}

type Variant = "compact" | "standard" | "detailed";

const VARIANTS: { id: Variant; label: string; desc: string; width: number; height: number }[] = [
  {
    id: "standard",
    label: "Standard",
    desc: "Recommended for website footers, hero sections, and about pages.",
    width: 280,
    height: 92,
  },
  {
    id: "compact",
    label: "Compact",
    desc: "Optimized for minimal footers, sidebars, and sub-navigation bars.",
    width: 170,
    height: 44,
  },
  {
    id: "detailed",
    label: "Detailed",
    desc: "Shows full SEO, AEO, and GEO pillar scores for landing pages.",
    width: 320,
    height: 150,
  },
];

export function BadgeEmbedSection({
  certificate,
  siteUrl = "https://rankly.nyxen.in",
}: BadgeEmbedSectionProps) {
  const [selectedVariant, setSelectedVariant] = useState<Variant>("standard");
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  type PreviewState = "loading" | "ready" | "unavailable" | "retrying";
  const [previewState, setPreviewState] = useState<PreviewState>("loading");
  const [retryNonce, setRetryNonce] = useState(0);

  const activeMeta = VARIANTS.find((v) => v.id === selectedVariant) || VARIANTS[0];

  const previewBadgeUrl = `/api/badge/${certificate.certificateId}.svg?variant=${selectedVariant}${
    retryNonce > 0 ? `&_r=${retryNonce}` : ""
  }`;
  const badgeUrl = `${siteUrl}/api/badge/${certificate.certificateId}.svg?variant=${selectedVariant}`;
  const verifyUrl = `${siteUrl}/certificate/${certificate.certificateId}`;

  const embedSnippet = `<a href="${verifyUrl}" target="_blank" rel="noopener noreferrer" aria-label="Rankly Certified">\n  <img src="${badgeUrl}" alt="Rankly Certified — Exceptional Web Visibility" width="${activeMeta.width}" height="${activeMeta.height}" />\n</a>`;

  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const handleRetryPreview = () => {
    setPreviewState("retrying");
    setRetryNonce((n) => n + 1);
  };

  const copyToClipboard = async (text: string, isHtml: boolean) => {
    try {
      await navigator.clipboard.writeText(text);
      if (isHtml) {
        setCopiedHtml(true);
        setTimeout(() => setCopiedHtml(false), 2000);
      } else {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2000);
      }
    } catch {
      // Fallback for clipboard failure
      alert("Unable to copy to clipboard automatically. Please copy the code manually.");
    }
  };

  const handleDownloadSvg = async () => {
    setDownloadError(null);
    setDownloading(true);
    let objectUrl: string | null = null;
    try {
      const res = await fetch(badgeUrl);
      if (!res.ok) {
        if (res.status === 503) {
          throw new Error("Badge signing service is temporarily unavailable (503). Please retry shortly.");
        }
        throw new Error(`Failed to download badge (HTTP ${res.status}).`);
      }
      const svgText = await res.text();
      if (!svgText.trim().startsWith("<svg") && !svgText.trim().startsWith("<?xml")) {
        throw new Error("Received invalid SVG payload from server.");
      }
      const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      objectUrl = URL.createObjectURL(blob);
      const safeDomain = certificate.domain.replace(/[^a-z0-9.-]/gi, "_");
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = `rankly-certified-${safeDomain}-${selectedVariant}.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Failed to download SVG badge.");
    } finally {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      setDownloading(false);
    }
  };

  return (
    <section
      id="badge"
      aria-label="Display your Rankly certification"
      className="mt-12 border border-[#EFEFEA] bg-white p-6 sm:p-8 text-left space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFEFEA] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm sm:text-base font-semibold text-[#121214]">
              Display Your Rankly Certification
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#66666E]">
            Live, server-verified badge for your website. Clicking the badge opens this official credential.
          </p>
        </div>
        <span className="font-mono text-[11px] text-[#8C8C94] self-start sm:self-auto">
          Badge v1 · Verified Live
        </span>
      </div>

      {/* Variant Selector */}
      <div>
        <label className="block text-xs font-mono uppercase tracking-wider text-[#8C8C94] mb-2.5">
          Select Badge Variant
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {VARIANTS.map((v) => {
            const isSelected = selectedVariant === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVariant(v.id)}
                className={`p-3 text-left border transition-all cursor-pointer ${
                  isSelected
                    ? "border-[#121214] bg-[#FBFBFA] shadow-xs"
                    : "border-[#EFEFEA] bg-white hover:border-[#D4D4D0]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#121214]">{v.label}</span>
                  <span className="font-mono text-[10px] text-[#8C8C94]">
                    {v.width}×{v.height}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#66666E] leading-snug">{v.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Badge Preview Area */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-[#8C8C94]">
              Live Preview
            </span>
            {previewState === "loading" || previewState === "retrying" ? (
              <span className="font-mono text-[10px] text-[#8C8C94] animate-pulse">
                {previewState === "retrying" ? "Retrying…" : "Loading badge…"}
              </span>
            ) : previewState === "ready" ? (
              <span className="font-mono text-[10px] text-emerald-700 font-medium">
                Badge ready
              </span>
            ) : null}
          </div>
          <a
            href={previewBadgeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-mono text-[#66666E] hover:text-[#121214]"
          >
            <span>Open raw SVG</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        {previewState === "unavailable" && (
          <div className="mb-2 p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-mono flex items-center justify-between gap-3">
            <span>Unable to generate the live badge right now.</span>
            <button
              type="button"
              onClick={handleRetryPreview}
              className="underline font-semibold hover:text-amber-950 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        <div className="p-8 border border-dashed border-[#D4D4D0] bg-[#FBFBFA] flex items-center justify-center min-h-[160px] overflow-x-auto relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={previewBadgeUrl}
            src={previewBadgeUrl}
            alt={`Rankly Certified — ${certificate.domain}`}
            width={activeMeta.width}
            height={activeMeta.height}
            onLoad={() => setPreviewState("ready")}
            onError={() => setPreviewState("unavailable")}
            className={`select-none shadow-xs max-w-full h-auto transition-opacity duration-200 ${
              previewState === "loading" || previewState === "retrying" ? "opacity-40" : "opacity-100"
            }`}
          />
        </div>
      </div>

      {/* Embed Code Snippet */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label
            htmlFor="badge-embed-code"
            className="text-xs font-mono uppercase tracking-wider text-[#8C8C94]"
          >
            Embed HTML Snippet
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyToClipboard(badgeUrl, false)}
              className="inline-flex items-center gap-1 text-xs font-mono text-[#66666E] hover:text-[#121214] px-2 py-1 border border-[#EFEFEA] bg-white transition-colors cursor-pointer"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" />
                  <span>URL Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy Image URL</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              disabled={downloading}
              className="inline-flex items-center gap-1 text-xs font-mono text-[#66666E] hover:text-[#121214] px-2 py-1 border border-[#EFEFEA] bg-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3 w-3" />
              <span>{downloading ? "Downloading..." : "Download SVG"}</span>
            </button>
          </div>
        </div>

        {downloadError && (
          <div className="mb-2 p-2.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-mono flex items-center justify-between gap-2">
            <span>{downloadError}</span>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="underline font-semibold hover:text-rose-900 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        <div className="relative">
          <textarea
            id="badge-embed-code"
            readOnly
            rows={4}
            value={embedSnippet}
            className="w-full p-3 font-mono text-xs bg-[#121214] text-[#EFEFEA] border border-[#121214] selection:bg-purple-500 selection:text-white resize-none focus:outline-none"
          />
          <button
            type="button"
            onClick={() => copyToClipboard(embedSnippet, true)}
            className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-[#121214] font-mono text-xs font-medium hover:bg-[#FBFBFA] transition-colors cursor-pointer shadow-xs"
          >
            {copiedHtml ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy HTML</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Trust & Authority Notice */}
      <div className="border-t border-[#EFEFEA] pt-4 text-[11px] text-[#8C8C94] space-y-1">
        <p>
          <strong className="text-[#66666E]">Authoritative Verification:</strong> Certification is
          verified live on every badge request directly by Rankly servers. Customer markup cannot alter
          scores, domain, or certification status.
        </p>
        <p>
          If the underlying audit expires, is superseded by a newer failing audit, or becomes non-qualifying,
          the embedded badge automatically renders an uncertified state within the standard cache window.
        </p>
      </div>
    </section>
  );
}
