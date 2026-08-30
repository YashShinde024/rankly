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

  let report: Record<string, unknown> | null = null;
  try {
    const body = (await req.json()) as { "csp-report"?: Record<string, unknown> };
    report = body?.["csp-report"] ?? null;
  } catch {
    report = null;
  }

  if (report && typeof report === "object") {
    console.warn(
      "[csp-report]",
      "directive=" + String(report["violated-directive"] ?? "unknown"),
      "blockedOrigin=" + originOnly(report["blocked-uri"]),
      "pageOrigin=" + originOnly(report["document-uri"]),
      "sample=" + String(report["script-sample"] ?? "").slice(0, 64)
    );
  }

  // 204 No Content — the browser needs nothing back.
  return new NextResponse(null, { status: 204 });
}
