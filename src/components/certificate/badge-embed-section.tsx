"use client";

import React, { useEffect, useState } from "react";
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

  // Preview lifecycle: loading → valid | temporarily_unavailable | invalid.
  // Driven by a fetch probe (response.ok + SVG content-type + certified
  // marker), NOT by <img> onLoad alone — a valid certificate must never be
  // labelled "unavailable" merely because the endpoint returned non-200.
  type PreviewState = "loading" | "valid" | "temporarily_unavailable" | "invalid" | "retrying";
  const [previewState, setPreviewState] = useState<PreviewState>("loading");
  const [previewDetail, setPreviewDetail] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const activeMeta = VARIANTS.find((v) => v.id === selectedVariant) || VARIANTS[0];

  // Cache-busting nonce applies ONLY to the preview probe — never to the
  // canonical public embed URL below.
  const previewBadgeUrl = `/api/badge/${certificate.certificateId}.svg?variant=${selectedVariant}${
    retryNonce > 0 ? `&_r=${retryNonce}` : ""
  }`;
  const badgeUrl = `${siteUrl}/api/badge/${certificate.certificateId}.svg?variant=${selectedVariant}`;
  const verifyUrl = `${siteUrl}/certificate/${certificate.certificateId}`;

  useEffect(() => {
    let cancelled = false;
    // Preview state transitions happen only in async continuations below
    // (and in the retry handler above) — never synchronously in the effect.
    fetch(previewBadgeUrl, { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        const ct = res.headers.get("content-type") ?? "";
        const text = await res.text().catch(() => "");
        if (!res.ok) {
          // 5xx / signing misconfiguration → temporarily unavailable (retryable).
          // 4xx (410 expired, 409 superseded, 404 not found) → invalid.
          if (res.status === 503 || res.status === 500 || res.status === 502) {
            setPreviewState("temporarily_unavailable");
            setPreviewDetail(`Badge service temporarily unavailable (HTTP ${res.status}).`);
          } else {
            setPreviewState("invalid");
            setPreviewDetail(
              res.status === 410
                ? "This certificate has expired."
                : res.status === 409
                  ? "This certificate has been superseded by a newer audit."
                  : "This certificate is not currently valid."
            );
          }
          return;
        }
        if (!ct.includes("image/svg+xml") || !text.includes("RANKLY CERTIFIED")) {
          setPreviewState("temporarily_unavailable");
          setPreviewDetail("Badge payload was not a certified badge. Please retry.");
          return;
        }
        setPreviewState("valid");
        setPreviewDetail(null);
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewState("temporarily_unavailable");
          setPreviewDetail("Network error while loading the badge.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [previewBadgeUrl, retryNonce]);

  const embedSnippet = `<a href="${verifyUrl}" target="_blank" rel="noopener noreferrer" aria-label="Rankly Certified">\n  <img src="${badgeUrl}" alt="Rankly Certified — Exceptional Web Visibility" width="${activeMeta.width}" height="${activeMeta.height}" />\n</a>`;

  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const handleRetryPreview = () => {
    setPreviewState("retrying");
    setPreviewDetail(null);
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
        if (res.status === 410) throw new Error("Certificate expired — badge is no longer issued.");
        if (res.status === 409) throw new Error("Certificate superseded — a newer audit replaced it.");
        throw new Error(`Badge unavailable (HTTP ${res.status}). Only valid certified badges can be downloaded.`);
      }
      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.includes("image/svg+xml")) {
        throw new Error("Server did not return an SVG badge (unexpected content type).");
      }
      const svgText = await res.text();
      if (!svgText.trim().startsWith("<svg") && !svgText.trim().startsWith("<?xml")) {
        throw new Error("Received invalid SVG payload from server.");
      }
      // Never silently download an inactive/error SVG named as certified.
      if (!svgText.includes("RANKLY CERTIFIED")) {
        throw new Error("Badge is not currently certified — download blocked.");
      }
      if (/CERTIFICATION (UNAVAILABLE|EXPIRED|NO LONGER VALID)/.test(svgText)) {
        throw new Error("Badge is not currently certified — download blocked.");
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
                onClick={() => {
                  setSelectedVariant(v.id);
                  setPreviewState("loading");
                  setPreviewDetail(null);
                }}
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
            ) : previewState === "valid" ? (
              <span className="font-mono text-[10px] text-emerald-700 font-medium">
                Valid certified badge
              </span>
            ) : previewState === "temporarily_unavailable" ? (
              <span className="font-mono text-[10px] text-amber-700 font-medium">
                Temporarily unavailable
              </span>
            ) : previewState === "invalid" ? (
              <span className="font-mono text-[10px] text-rose-700 font-medium">
                Certificate invalid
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

        {(previewState === "temporarily_unavailable" || previewState === "invalid") && (
          <div className="mb-2 p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs font-mono flex items-center justify-between gap-3">
            <span>{previewDetail ?? "Unable to generate the live badge right now."}</span>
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
