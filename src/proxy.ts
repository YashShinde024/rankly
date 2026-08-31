import { NextRequest, NextResponse } from "next/server";
import {
  buildContentSecurityPolicy,
  CSP_NONCE_HEADER,
  CSP_PATHNAME_HEADER,
} from "@/lib/csp/policy";

/**
 * Per-request Content-Security-Policy with a nonce (Next.js App Router).
 *
 * A fresh, unpredictable nonce is generated for every document request:
 *  1. it is embedded in the CSP header value,
 *  2. the CSP header is set on the REQUEST so Next.js extracts the nonce
 *     during rendering and attaches it to its own inline runtime scripts,
 *  3. the CSP header is set on the RESPONSE so the browser enforces it,
 *  4. the raw nonce is exposed via a request header so server components can
 *     read it with headers() and stamp custom inline scripts (JSON-LD).
 *
 * Pages that read the nonce are dynamically rendered (a requirement of
 * nonce-based CSP — static HTML cannot contain a per-request nonce).
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const csp = buildContentSecurityPolicy(nonce, isDev);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(CSP_NONCE_HEADER, nonce);
  // RootLayout needs the requested document path to scope the head-only
  // Monetag tag. This overwrites any browser-supplied value.
  requestHeaders.set(CSP_PATHNAME_HEADER, request.nextUrl.pathname);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    // Document requests only — never API routes, static assets, or
    // next/link prefetches (which don't render documents and would only
    // waste a nonce).
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
