import { RawFetchResult, AuxiliaryFetchResult } from "@/types/audit";
import {
  assertResolvableAndSafe,
  isIpSafe,
  validateAndNormalizeUrl,
} from "@/lib/security/ssrf";
import { fetchWithPinnedDns } from "@/lib/security/safe-dispatch";

const MAX_RESPONSE_SIZE_BYTES = 2.5 * 1024 * 1024; // 2.5 MB HTML cap
const FETCH_TIMEOUT_MS = 10_000; // connection + response headers
const BODY_READ_EXTRA_MS = 4_000; // additional grace while streaming the body
const AUX_TIMEOUT_MS = 4_000; // robots.txt / sitemap.xml header deadline
const AUX_BODY_EXTRA_MS = 3_000; // abortable body grace for auxiliary files
const AUX_MAX_BYTES = 100_000; // 100KB preview cap for auxiliary content
const MAX_REDIRECTS = 5;
const USER_AGENT =
  "RanklyBot/1.0 (+https://rankly.nyxen.in; Website Intelligence & Diagnostic Crawler)";

/**
 * Reads only the bounded preview needed for robots.txt/sitemap analysis.
 * Calling Response.text() first would buffer an attacker-controlled auxiliary
 * document in full and apply AUX_MAX_BYTES only after memory was spent.
 */
async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body || typeof response.body.getReader !== "function") {
    // Node/undici exposes a stream. This fallback is for non-streaming test
    // doubles only; production requests take the bounded reader path.
    return (await response.text()).slice(0, maxBytes);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      const take = Math.min(value.byteLength, maxBytes - totalBytes);
      chunks.push(value.slice(0, take));
      totalBytes += take;
      if (take < value.byteLength || totalBytes === maxBytes) {
        await reader.cancel();
        break;
      }
    }
    return Buffer.concat(chunks).toString("utf-8");
  } finally {
    reader.releaseLock();
  }
}

/** Machine-readable failure categories for production diagnostics. */
export type NetworkFailureCode =
  | "DNS_FAILURE"
  | "TLS_FAILURE"
  | "CONNECTION_REFUSED"
  | "CONNECTION_RESET"
  | "TIMEOUT"
  | "NETWORK_FAILURE"
  | "HTTP_ERROR"
  | "INVALID_CONTENT"
  | "EMPTY_RESPONSE"
  | "TOO_LARGE"
  | "REDIRECT_ERROR"
  | "SSRF_BLOCKED";

export class FetchError extends Error {
  public statusCode: number;
  public userMessage: string;
  /** Stable machine-readable category for logs and API responses. */
  public internalCode: NetworkFailureCode;

  constructor(
    message: string,
    statusCode = 500,
    userMessage?: string,
    internalCode: NetworkFailureCode = "NETWORK_FAILURE"
  ) {
    super(message);
    this.name = "FetchError";
    this.statusCode = statusCode;
    this.userMessage = userMessage || message;
    this.internalCode = internalCode;
  }
}

/* ------------------------------------------------------------------ */
/*  Network error classification                                       */
/* ------------------------------------------------------------------ */

interface CauseInfo {
  code: string;
  hostname?: string;
  syscall?: string;
}

/**
 * Classifies an unknown fetch/network exception into a stable category,
 * extracting Node's `error.cause` diagnostics when present.
 * Pure function — unit-testable without network access.
 */
export function classifyNetworkError(err: unknown): {
  code: NetworkFailureCode;
  cause: CauseInfo;
} {
  const causeErr =
    err instanceof Error && err.cause instanceof Error ? err.cause : null;
  const causeObj = (
    err instanceof Error ? (err.cause as Record<string, unknown> | undefined) : undefined
  ) ?? {};
  const rawCode = String(
    causeObj.code ?? (causeErr as unknown as { code?: string })?.code ?? ""
  );
  const info: CauseInfo = {
    code: rawCode || "UNKNOWN",
    hostname:
      (causeObj.hostname as string) ??
      ((causeErr as unknown as { hostname?: string })?.hostname ?? undefined),
    syscall: (causeObj.syscall as string) ?? undefined,
  };

  const name = err instanceof Error ? err.name : "";
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();

  if (name === "AbortError" || msg.includes("abort") || rawCode === "ABORT_ERR") {
    return { code: "TIMEOUT", cause: info };
  }
  // Undici connect/response timeouts surface as UND_ERR_* on the cause.
  if (/UND_ERR_CONNECT_TIMEOUT|ETIMEDOUT|ESOCKETTIMEDOUT/.test(rawCode + " " + msg)) {
    return { code: "TIMEOUT", cause: info };
  }
  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/.test(rawCode + " " + msg)) {
    return { code: "DNS_FAILURE", cause: info };
  }
  if (/CERT|TLS|SSL|EPROTO|ERR_TLS|wrong version number|certificate/.test(rawCode + " " + msg)) {
    return { code: "TLS_FAILURE", cause: info };
  }
  if (rawCode === "ECONNREFUSED") return { code: "CONNECTION_REFUSED", cause: info };
  if (rawCode === "ECONNRESET") return { code: "CONNECTION_RESET", cause: info };
  if (/EHOSTUNREACH|ENETUNREACH|ECONNABORTED/.test(rawCode)) {
    return { code: "NETWORK_FAILURE", cause: info };
  }
  return { code: "NETWORK_FAILURE", cause: info };
}

function userCopyFor(code: NetworkFailureCode): string {
  switch (code) {
    case "DNS_FAILURE":
      return "That domain name couldn't be resolved. Check the spelling — the website may not exist or its DNS isn't configured.";
    case "TLS_FAILURE":
      return "The website's security certificate couldn't be validated.";
    case "CONNECTION_REFUSED":
      return "The website refused the connection. It may be offline or blocking automated visitors.";
    case "CONNECTION_RESET":
      return "The website dropped the connection mid-request. This is often temporary — please try again.";
    case "TIMEOUT":
      return "The target website took too long to respond (10 second timeout exceeded).";
    default:
      return "Unable to establish a connection to the target website. Check the domain name and try again.";
  }
}

/** Transient failures are worth exactly one retry. */
function isTransient(code: NetworkFailureCode, rawCode: string): boolean {
  return code === "CONNECTION_RESET" || rawCode === "EAI_AGAIN";
}

/* ------------------------------------------------------------------ */
/*  Main fetcher                                                       */
/* ------------------------------------------------------------------ */

/**
 * Server-side website fetcher with SSRF checking on every redirect hop,
 * classified network diagnostics, one transient retry, timeout limits,
 * and size caps.
 */
export async function fetchWebsite(
  targetUrl: string,
  opts?: { deadlineMs?: number }
): Promise<RawFetchResult> {
  const norm = validateAndNormalizeUrl(targetUrl);
  if (!norm.isValid || !norm.normalizedUrl) {
    // Private/loopback/metadata targets are a SECURITY rejection — classified
    // distinctly from ordinary invalid input.
    throw new FetchError(
      norm.error || "Invalid URL",
      norm.ssrfBlocked ? 422 : 400,
      norm.ssrfBlocked
        ? "Access to private, loopback, or cloud internal destinations is blocked."
        : "Please provide a valid, publicly reachable website address.",
      norm.ssrfBlocked ? "SSRF_BLOCKED" : "NETWORK_FAILURE"
    );
  }

  let currentUrl = norm.normalizedUrl;
  let previousWasHttps = currentUrl.startsWith("https:");
  let redirectCount = 0;
  const startTime = Date.now();
  let attempt = 0;
  const remainingMs = () => (opts?.deadlineMs ? opts.deadlineMs - Date.now() : Number.POSITIVE_INFINITY);

  while (redirectCount <= MAX_REDIRECTS) {
    const parsed = new URL(currentUrl);
    if (!isIpSafe(parsed.hostname)) {
      throw new FetchError(
        "Blocked target host (SSRF)",
        422,
        "Access to private, loopback, or cloud internal destinations is blocked.",
        "SSRF_BLOCKED"
      );
    }

    // Resolve DNS up front and validate EVERY A/AAAA record before connecting.
    // Closes hostname→private-IP (DNS rebinding / internal-name) SSRF paths.
    // The validated records then PIN the actual connection (below) so fresh
    // DNS between this check and connect() cannot redirect us to a private
    // address.
    let validatedRecords;
    try {
      if (remainingMs() <= 0) {
        throw new FetchError("Request budget exhausted", 408, "The website took too long to respond.", "TIMEOUT");
      }
      validatedRecords = await assertResolvableAndSafe(parsed.hostname);
    } catch (err) {
      if (err instanceof FetchError) throw err;
      throw new FetchError(
        "Blocked resolved address (SSRF)",
        422,
        "This hostname resolves to a private or restricted network address, which Rankly blocks.",
        "SSRF_BLOCKED"
      );
    }

    const controller = new AbortController();
    const hopBudget = Math.max(1, Math.min(FETCH_TIMEOUT_MS + BODY_READ_EXTRA_MS, remainingMs()));
    const timeoutId = setTimeout(() => controller.abort(), hopBudget);
    const headersTimeoutId = setTimeout(() => controller.abort(), Math.min(FETCH_TIMEOUT_MS, hopBudget));

    // DNS-pinned dispatcher: connections may only use addresses resolved and
    // validated for THIS hop. Destroyed when the hop completes (finally).
    let dispatcher: import("undici").Dispatcher | null = null;
    let response: Response;

    try {
      ({ response, dispatcher } = await fetchWithPinnedDns(currentUrl, {
        method: "GET",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        },
        redirect: "manual",
        signal: controller.signal,
        cache: "no-store",
      }, validatedRecords));

      clearTimeout(headersTimeoutId);

      // Manual redirects: validate + SSRF-check every hop, block downgrades.
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        // Release the redirect response's unconsumed body so the underlying
        // socket returns to the pool instead of leaking on every hop.
        try {
          await response.body?.cancel();
        } catch {
          /* ignore */
        }
        const location = response.headers.get("location");
        if (!location) {
          throw new FetchError(
            "Redirect missing location header",
            422,
            "The website returned an invalid redirect response.",
            "REDIRECT_ERROR"
          );
        }

        const nextUrl = new URL(location, currentUrl).toString();

        // Redirect-target host gate FIRST: a redirect toward a private /
        // loopback / metadata address is an SSRF rejection, classified as
        // such rather than as a generic redirect error.
        if (!isIpSafe(new URL(nextUrl).hostname)) {
          throw new FetchError(
            "Redirect toward private address blocked (SSRF)",
            422,
            "The website redirected toward a private or restricted network address, which Rankly blocks.",
            "SSRF_BLOCKED"
          );
        }

        const nextNorm = validateAndNormalizeUrl(nextUrl);
        if (!nextNorm.isValid || !nextNorm.normalizedUrl) {
          throw new FetchError(
            "Invalid redirect target URL",
            422,
            "Redirected to an invalid or blocked location.",
            "REDIRECT_ERROR"
          );
        }

        // Protocol of the DESTINATION — computed from the redirect target,
        // not the current URL (previous bug masked real downgrades).
        const nextIsHttps = nextUrl.startsWith("https:");
        const downgrade = previousWasHttps && !nextIsHttps;
        if (downgrade) {
          throw new FetchError(
            "HTTPS → HTTP redirect blocked",
            422,
            "The website redirected from a secure address to an insecure one, which Rankly doesn't follow.",
            "REDIRECT_ERROR"
          );
        }

        currentUrl = nextNorm.normalizedUrl;
        previousWasHttps = nextIsHttps;
        redirectCount++;
        continue;
      }

      // Target HTTP errors are NOT networking failures. A 403/404/500 (with or
      // without an HTML error page) is the site's own response — classify as
      // HTTP_ERROR carrying the target's status instead of analyzing a garbage
      // error page or blaming the network.
      if (!response.ok) {
        try {
          await response.body?.cancel();
        } catch {
          /* ignore */
        }
        throw new FetchError(
          `Server responded with HTTP ${response.status}`,
          422,
          `The website responded with HTTP status ${response.status} (${response.statusText || "Error"}). Rankly can only audit pages that load successfully.`,
          "HTTP_ERROR"
        );
      }

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
        try {
          await response.body?.cancel();
        } catch {
          /* ignore */
        }
        throw new FetchError(
          `Unsupported Content-Type: ${contentType}`,
          422,
          "The target URL does not appear to return an HTML webpage.",
          "INVALID_CONTENT"
        );
      }

      // Read buffer with max size limit and a REAL abortable deadline.
      // A timestamp check after reader.read() cannot fire if read() itself
      // hangs — the deadline aborts the underlying request instead, so any
      // in-flight read() rejects immediately.
      let html = "";
      let totalBytes = 0;
      try {
        if (response.body && typeof response.body.getReader === "function") {
          const reader = response.body.getReader();
          const chunks: Uint8Array[] = [];

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              totalBytes += value.length;
              if (totalBytes > MAX_RESPONSE_SIZE_BYTES) {
                try {
                  reader.cancel();
                } catch {
                  /* cancel errors ignored */
                }
                throw new FetchError(
                  "Page payload exceeds maximum limit (2.5MB)",
                  422,
                  "The webpage HTML exceeds the maximum allowed scan size of 2.5MB.",
                  "TOO_LARGE"
                );
              }
              chunks.push(value);
            }
          }

          const htmlBuffer = Buffer.concat(chunks);
          html = htmlBuffer.toString("utf-8");
        } else {
          html = await response.text();
          totalBytes = Buffer.byteLength(html, "utf-8");
        }
      } catch (readErr: unknown) {
        // Deadline fired while the stream was stalled → classify as timeout.
        if (controller.signal.aborted && !(readErr instanceof FetchError)) {
          throw new FetchError(
            "Body read exceeded time budget",
            408,
            "The target website was too slow delivering its page content.",
            "TIMEOUT"
          );
        }
        throw readErr;
      } finally {
        // Keep timeoutId live through body consumption so headers + body stay
        // inside this hop's one bounded allocation.
      }

      if (!html || html.trim().length === 0) {
        throw new FetchError(
          "Empty response body",
          422,
          "The target website returned an empty HTML document.",
          "EMPTY_RESPONSE"
        );
      }
      const responseTimeMs = Date.now() - startTime;

      const headerObj: Record<string, string> = {};
      response.headers.forEach((val, key) => {
        headerObj[key.toLowerCase()] = val;
      });

      return {
        url: norm.normalizedUrl,
        finalUrl: currentUrl,
        status: response.status,
        statusText: response.statusText,
        headers: headerObj,
        html,
        responseTimeMs,
        redirectCount,
        isHttps: currentUrl.startsWith("https:"),
        contentType,
        contentLength: totalBytes,
      };
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      clearTimeout(headersTimeoutId);
      if (err instanceof FetchError) throw err;

      // SSRF rejection raised while pinning DNS for this hop.
      if (err instanceof Error && err.message.startsWith("SSRF_BLOCKED")) {
        throw new FetchError(
          "Blocked resolved address (SSRF)",
          422,
          "This hostname resolves to a private or restricted network address, which Rankly blocks.",
          "SSRF_BLOCKED"
        );
      }

      const { code, cause } = classifyNetworkError(err);

      // One retry for transient network-level failures only.
      if (attempt === 0 && isTransient(code, cause.code)) {
        attempt++;
        console.warn(
          `[fetchWebsite] transient retry host=${parsed.hostname} path=${parsed.pathname} code=${cause.code}`
        );
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }

      // Production-grade diagnostic log — safe fields only.
      console.error(
        `[fetchWebsite] Network failure\n` +
          `  host=${parsed.hostname}\n` +
          `  protocol=${parsed.protocol}\n` +
          `  path=${parsed.pathname}\n` +
          `  code=${code}\n` +
          `  rawCode=${cause.code}\n` +
          `  syscall=${cause.syscall ?? "-"}\n` +
          `  causeHost=${cause.hostname ?? "-"}\n` +
          `  elapsedMs=${Date.now() - startTime}`
      );

      throw new FetchError(
        `Network failure (${code}): ${cause.code}`,
        502,
        userCopyFor(code),
        code
      );
    } finally {
      clearTimeout(timeoutId);
      clearTimeout(headersTimeoutId);
      // Release the pinned dispatcher's sockets on every exit path
      // (return, redirect-continue, retry-continue, throw).
      void dispatcher?.destroy();
    }
  }

  throw new FetchError(
    "Exceeded maximum redirects",
    422,
    "The website caused too many redirect loops (> 5 redirects).",
    "REDIRECT_ERROR"
  );
}

/**
 * Connectivity diagnostic — classifies why a host is unreachable WITHOUT
 * performing another full page fetch. Runs only after a primary failure.
 * Returns an actionable internal error code.
 */
export async function diagnoseConnectivity(hostname: string): Promise<NetworkFailureCode> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 5000);
  let dispatcher: import("undici").Dispatcher | null = null;
  try {
    // Minimal probe: HEAD to the origin over HTTPS with the same DNS-pinning
    // protection as the main crawler.
    const result = await fetchWithPinnedDns(`https://${hostname}/`, {
      method: "HEAD",
      signal: controller.signal,
      redirect: "manual",
      cache: "no-store",
      headers: { "User-Agent": USER_AGENT },
    });
    dispatcher = result.dispatcher;
    try {
      await result.response.body?.cancel();
    } catch {
      /* ignore */
    }
    return "NETWORK_FAILURE"; // reachable here but failed in the main flow — likely content/stage-specific
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith("SSRF_BLOCKED")) {
      return "SSRF_BLOCKED";
    }
    const { code } = classifyNetworkError(err);
    return code === "NETWORK_FAILURE" ? "NETWORK_FAILURE" : code;
  } finally {
    clearTimeout(t);
    void dispatcher?.destroy();
  }
}

/**
 * Lightweight helper to fetch robots.txt and sitemap.xml.
 * Safety: SSRF/DNS validation, manual redirects re-validated per hop,
 * HTTPS→HTTP downgrade blocked, real abortable body-read deadline.
 * Failures are NON-FATAL by design — callers degrade gracefully.
 */
export async function fetchAuxiliaryFile(
  baseUrl: string,
  path: string,
  opts?: { deadlineMs?: number }
): Promise<AuxiliaryFetchResult> {
  let currentUrl = new URL(path, baseUrl).toString();
  try {
    const initial = validateAndNormalizeUrl(currentUrl);
    if (!initial.isValid || !initial.normalizedUrl || !initial.domain) {
      return { url: currentUrl, status: 400, content: "", exists: false };
    }
    currentUrl = initial.normalizedUrl;

    for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
      const parsed = new URL(currentUrl);
      if (!isIpSafe(parsed.hostname)) {
        return { url: currentUrl, status: 422, content: "", exists: false };
      }
      let validatedRecords;
      try {
        if (opts?.deadlineMs && opts.deadlineMs <= Date.now()) {
          return { url: currentUrl, status: 408, content: "", exists: false };
        }
        validatedRecords = await assertResolvableAndSafe(parsed.hostname);
      } catch {
        return { url: currentUrl, status: 422, content: "", exists: false };
      }

      const controller = new AbortController();
      // Header deadline + body grace under ONE controller so a stalled body
      // read is always abortable.
      const remaining = opts?.deadlineMs ? opts.deadlineMs - Date.now() : Number.POSITIVE_INFINITY;
      const deadline = setTimeout(
        () => controller.abort(),
        Math.max(1, Math.min(AUX_TIMEOUT_MS + AUX_BODY_EXTRA_MS, remaining))
      );

      // DNS-pinned dispatcher — identical rebinding protection as the main
      // crawler, applied to every robots.txt/sitemap.xml hop.
      let res: Response;
      let dispatcher: import("undici").Dispatcher;
      try {
        ({ response: res, dispatcher } = await fetchWithPinnedDns(currentUrl, {
          method: "GET",
          headers: { "User-Agent": USER_AGENT },
          signal: controller.signal,
          cache: "no-store",
          redirect: "manual",
        }, validatedRecords));
      } catch (err) {
        clearTimeout(deadline);
        const { code, cause } = classifyNetworkError(err);
        console.warn(
          `[fetchAuxiliaryFile] ${path} probe failed · host=${parsed.hostname} path=${parsed.pathname} · code=${code} · rawCode=${cause.code}`
        );
    return { url: currentUrl, status: 500, content: "", exists: false };
      }

      try {

        if ([301, 302, 303, 307, 308].includes(res.status)) {
          const location = res.headers.get("location");
          if (!location) {
            return { url: currentUrl, status: res.status, content: "", exists: false };
          }
          const nextNorm = validateAndNormalizeUrl(new URL(location, currentUrl).toString());
          if (
            !nextNorm.isValid ||
            !nextNorm.normalizedUrl ||
            (currentUrl.startsWith("https:") && !nextNorm.normalizedUrl.startsWith("https:"))
          ) {
            return { url: currentUrl, status: 422, content: "", exists: false };
          }
          currentUrl = nextNorm.normalizedUrl;
          continue;
        }

        if (!res.ok) {
          return { url: currentUrl, status: res.status, content: "", exists: false };
        }

        const text = await readBoundedText(res, AUX_MAX_BYTES);
        return {
          url: currentUrl,
          status: res.status,
          content: text,
          exists: true,
        };
      } catch (err) {
        // Non-fatal by design, but the production log should still say WHY.
        const { code, cause } = classifyNetworkError(err);
        console.warn(
          `[fetchAuxiliaryFile] ${path} probe failed · host=${parsed.hostname} path=${parsed.pathname} · code=${code} · rawCode=${cause.code}`
        );
        return { url: currentUrl, status: 500, content: "", exists: false };
      } finally {
        clearTimeout(deadline);
        void dispatcher.destroy();
      }
    }
    // Redirect loop exhausted.
    return { url: currentUrl, status: 422, content: "", exists: false };
  } catch {
    return { url: `${new URL(baseUrl).origin}${path}`, status: 500, content: "", exists: false };
  }
}
