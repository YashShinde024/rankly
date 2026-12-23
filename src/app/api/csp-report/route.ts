import { NextRequest, NextResponse } from "next/server";

/**
 * CSP violation reporting sink (`report-uri` on the Proxy-issued CSP).
 *
 * Observability contract (task: make CSP failures observable WITHOUT exposing
 * sensitive information):
 *  - accepted fields are limited to the W3C "csp-report" body shape;
 *  - `blocked-uri` / `document-uri` are reduced to their ORIGIN so URLs can
 *    never carry query strings, tokens, or private paths into the logs;
 *  - nothing from headers (cookies, authorization, referrer) is read or
 *    logged;
 *  - unknown/malformed bodies are silently dropped (415) so this endpoint
 *    cannot become a log-injection surface.
 *
 * Violations of REQUIRED Rankly runtime scripts should never occur (nonce +
 * strict-dynamic cover them); anything reported here indicates either a
 * third-party change (e.g. edge-injected scripts) or an actual injection
 * attempt — both worth seeing in server logs.
 */
export const dynamic = "force-dynamic";

const MAX_REPORT_BYTES = 4096;
const DEDUP_WINDOW_MS = 60_000;
const MAX_LOGS_PER_WINDOW = 20;
const MAX_DEDUP_KEYS = 200;

/**
 * Lightweight per-instance deduplication & rate cap so noisy browser
 * extensions, ad scripts, or abuse floods cannot cause log spam or waste CPU.
 */
const recentReports = new Map<string, number>();
let logWindowStartMs = 0;
let logsInWindow = 0;

function shouldLogViolation(key: string): boolean {
  const now = Date.now();
  if (now - logWindowStartMs >= DEDUP_WINDOW_MS) {
    logWindowStartMs = now;
    logsInWindow = 0;
    recentReports.clear();
  }
  if (logsInWindow >= MAX_LOGS_PER_WINDOW) return false;
  const lastSeen = recentReports.get(key);
  if (lastSeen !== undefined && now - lastSeen < DEDUP_WINDOW_MS) {
    return false;
  }
  if (recentReports.size >= MAX_DEDUP_KEYS) {
    const oldest = recentReports.keys().next().value;
    if (oldest !== undefined) recentReports.delete(oldest);
  }
  recentReports.set(key, now);
  logsInWindow++;
  return true;
}

function originOnly(value: unknown): string {
  if (typeof value !== "string" || !value) return "unknown";
  try {
    return new URL(value).origin;
  } catch {
    // Inline/data URIs appear verbatim as pseudo-schemes ("inline", "data").
    return value.split("?")[0].slice(0, 64);
  }
}

export async function POST(req: NextRequest) {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.includes("application/csp-report")) {
    return NextResponse.json({ success: false }, { status: 415 });
  }

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_REPORT_BYTES) {
    return new NextResponse(null, { status: 413 });
  }

  // Stream-bounded read so chunked requests without Content-Length can never
  // buffer arbitrarily large bodies into serverless memory.
  let raw = "";
  try {
    if (req.body && typeof req.body.getReader === "function") {
      const reader = req.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          totalBytes += value.byteLength;
          if (totalBytes > MAX_REPORT_BYTES) {
            await reader.cancel().catch(() => {});
            return new NextResponse(null, { status: 413 });
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      raw = Buffer.concat(chunks).toString("utf-8");
    } else {
      raw = await req.text();
      if (Buffer.byteLength(raw, "utf-8") > MAX_REPORT_BYTES) {
        return new NextResponse(null, { status: 413 });
      }
    }
  } catch {
    return new NextResponse(null, { status: 204 });
  }

  let report: Record<string, unknown> | null = null;
  try {
    const body = JSON.parse(raw) as { "csp-report"?: Record<string, unknown> };
    report = body?.["csp-report"] ?? null;
  } catch {
    report = null;
  }

  if (report && typeof report === "object") {
    const directive = String(report["violated-directive"] ?? "unknown").slice(0, 64);
    const blockedOrigin = originOnly(report["blocked-uri"]);
    const pageOrigin = originOnly(report["document-uri"]);
    const dedupKey = `${directive}|${blockedOrigin}|${pageOrigin}`;
    if (shouldLogViolation(dedupKey)) {
      console.warn(
        "[csp-report]",
        "directive=" + directive,
        "blockedOrigin=" + blockedOrigin,
        "pageOrigin=" + pageOrigin,
        "sample=" + String(report["script-sample"] ?? "").slice(0, 64)
      );
    }
  }

  // 204 No Content — the browser needs nothing back.
  return new NextResponse(null, { status: 204 });
}
