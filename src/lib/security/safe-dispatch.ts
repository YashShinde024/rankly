import "server-only";

import net from "net";
import dns from "dns";
import { Agent, type Dispatcher } from "undici";
import { isPrivateIPv4, isPrivateIPv6, type ResolvedAddress } from "./ssrf";

/**
 * DNS-pinned HTTP dispatching (DNS-rebinding protection).
 *
 * The classic TOCTOU gap: hostname resolves public during validation, then
 * re-resolves to a private address when the HTTP client actually connects.
 *
 * This module closes the gap: the caller resolves + validates the hostname
 * ONCE and receives the safe record set; the returned undici Agent's custom
 * `connect.lookup` returns ONLY those validated addresses. The socket can
 * therefore never connect to an address that was not explicitly validated —
 * regardless of what fresh DNS says mid-request. TLS/SNI still use the real
 * hostname, so certificate verification is unaffected.
 */

type LookupCallbackSingle = (err: Error | null, address: string, family: number) => void;
type LookupCallbackAll = (
  err: Error | null,
  addresses: Array<{ address: string; family: number }>
) => void;

function makePinnedLookup(validated: ResolvedAddress[]) {
  return (
    _hostname: string,
    options: { all?: boolean; family?: number },
    callback: LookupCallbackSingle | LookupCallbackAll
  ): void => {
    const wantFamily = options?.family === 6 || options?.family === 4 ? options.family : 0;
    const pool = wantFamily === 0 ? validated : validated.filter((r) => r.family === wantFamily);

    if (pool.length === 0) {
      const err = new Error(
        `No validated safe address available for this connection (${wantFamily || "any"})`
      );
      (err as NodeJS.ErrnoException).code = "ESSRF_NO_VALIDATED_ADDRESS";
      if (options?.all) (callback as LookupCallbackAll)(err, []);
      else (callback as LookupCallbackSingle)(err, "", 0);
      return;
    }

    if (options?.all) {
      (callback as LookupCallbackAll)(null, pool.map((r) => ({ address: r.address, family: r.family })));
      return;
    }
    // Happy-eyeballs friendly order: prefer IPv4 first when both exist.
    const preferred =
      pool.find((r) => r.family === 4) ?? pool[0];
    (callback as LookupCallbackSingle)(null, preferred.address, preferred.family);
  };
}

/** Timeouts mirroring the crawler budget — defense in depth at socket level. */
const CONNECT_TIMEOUT_MS = 10_000;
const HEADERS_TIMEOUT_MS = 12_000;
const BODY_TIMEOUT_MS = 16_000;
const KEEP_ALIVE_MS = 4_000;

/**
 * Builds a dispatcher that can ONLY connect to the given validated records.
 * Callers MUST destroy() it after the request (and body read) completes.
 */
export function createPinnedDispatcher(validated: ResolvedAddress[]): Dispatcher {
  return new Agent({
    connect: {
      // undici's LookupFunction type is structurally looser than our callback
      // union; the runtime contract (single/all forms) is honored above.
      lookup: makePinnedLookup(validated) as never,
      timeout: CONNECT_TIMEOUT_MS,
    },
    headersTimeout: HEADERS_TIMEOUT_MS,
    bodyTimeout: BODY_TIMEOUT_MS,
    keepAliveTimeout: KEEP_ALIVE_MS,
    keepAliveMaxTimeout: KEEP_ALIVE_MS,
  });
}

/**
 * Convenience wrapper: performs `fetch` against `url` with a dispatcher whose
 * connections are pinned to freshly resolved + SSRF-validated addresses.
 *
 * Returns [response, dispatcher] — the caller MUST destroy(dispatcher) once
 * the response body has been fully consumed or abandoned.
 */
export async function fetchWithPinnedDns(
  url: string,
  init: RequestInit & { dispatcher?: unknown } = {},
  validatedRecords?: ResolvedAddress[]
): Promise<{ response: Response; dispatcher: Dispatcher }> {
  const parsed = new URL(url);
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  let records: ResolvedAddress[];
  if (validatedRecords?.length) {
    // Reuse the exact records already resolved and validated for this hop.
    // A fresh lookup here would re-open the DNS-rebinding race.
    records = validatedRecords;
  } else if (dns.promises && !net_isIP(hostname)) {
    const resolved = await dns.promises.lookup(hostname, { all: true, verbatim: true });
    records = resolved.map((r) => ({ address: r.address, family: r.family === 6 ? 6 : 4 }));
  } else {
    records = [{ address: hostname, family: net_isIP(hostname) as 4 | 6 }];
  }

  // Final gate — even if the caller forgot to pre-validate.
  for (const rec of records) {
    if (rec.family === 4 && isPrivateIPv4(rec.address)) {
      throw Object.assign(new Error(`SSRF_BLOCKED:${rec.address}`), {
        ssrfBlocked: true,
        blockedAddress: rec.address,
      });
    }
    if (rec.family === 6 && isPrivateIPv6(rec.address)) {
      throw Object.assign(new Error(`SSRF_BLOCKED:${rec.address}`), {
        ssrfBlocked: true,
        blockedAddress: rec.address,
      });
    }
  }

  const dispatcher = createPinnedDispatcher(records);
  try {
    const response = await fetch(url, {
      ...init,
      dispatcher,
    } as RequestInit);
    return { response, dispatcher };
  } catch (err) {
    // A failed request leaves nothing worth keeping alive.
    void dispatcher.destroy();
    throw err;
  }
}

function net_isIP(host: string): 0 | 4 | 6 {
  return net.isIP(host.replace(/^\[|\]$/g, "")) as 0 | 4 | 6;
}
