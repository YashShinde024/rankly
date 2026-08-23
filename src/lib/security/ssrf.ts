import net from "net";
import dns from "dns";

/**
 * SSRF protection — DNS-aware, rebinding-resistant.
 *
 * Protection layers:
 *   1. String-level hostname/URL validation (validateAndNormalizeUrl).
 *   2. DNS resolution with EVERY A/AAAA record inspected before connecting
 *      (resolveAndValidateHostname / assertResolvableAndSafe).
 *   3. Connection pinning: the resolved+validated addresses are handed to the
 *      HTTP client so the socket can ONLY connect to what was validated —
 *      fresh DNS between check and connect cannot redirect us to a private
 *      address (DNS-rebinding protection). See createPinnedDispatcher().
 *
 * Never trust user-supplied IPs; never bypass TLS verification.
 */

export interface UrlValidationResult {
  isValid: boolean;
  normalizedUrl?: string;
  /** URL preserving the user-submitted raw hostname — the address to fetch. */
  fetchUrl?: string;
  /** Canonical (www-stripped) identity hostname — cooldown / indexing key. */
  domain?: string;
  error?: string;
  /** True when rejection was a SECURITY decision (private/loopback/metadata),
   *  as opposed to ordinary malformed input. Machine-readable distinction. */
  ssrfBlocked?: boolean;
}

/** One resolved DNS record, already classified as safe to connect to. */
export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

// Blocked exact hostnames and internal patterns
const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "local",
  "broadcasthost",
  "ip6-localhost",
  "ip6-loopback",
  "instance-data",
  "metadata.google.internal",
  "metadata",
]);

/* ------------------------------------------------------------------ */
/*  IPv4 classification                                                */
/* ------------------------------------------------------------------ */

/** Blocked IPv4 ranges as [networkAddress, prefixBits]. */
const BLOCKED_IPV4_RANGES: ReadonlyArray<readonly [network: string, bits: number]> = [
  ["0.0.0.0", 8], // "this network" — includes 0.0.0.0
  ["10.0.0.0", 8], // RFC1918 private
  ["100.64.0.0", 10], // CGNAT / shared address space (carrier NAT)
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local — AWS/GCP/Azure metadata lives here
  ["172.16.0.0", 12], // RFC1918 private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // TEST-NET-1 (documentation)
  ["192.88.99.0", 24], // deprecated 6to4 relay anycast
  ["192.168.0.0", 16], // RFC1918 private
  ["198.18.0.0", 15], // device benchmarking
  ["198.51.100.0", 24], // TEST-NET-2 (documentation)
  ["203.0.113.0", 24], // TEST-NET-3 (documentation)
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved (incl. limited broadcast 255.255.255.255)
];

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value >>> 0;
}

export function isPrivateIPv4(ip: string): boolean {
  const value = ipv4ToInt(ip);
  if (value === null) return true; // unparseable → treat as unsafe
  for (const [networkStr, bits] of BLOCKED_IPV4_RANGES) {
    const network = ipv4ToInt(networkStr);
    if (network === null) continue;
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    if ((value & mask) === (network & mask)) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/*  IPv6 classification                                                */
/* ------------------------------------------------------------------ */

/**
 * Expands any valid IPv6 literal (including :: compression and an embedded
 * dotted-quad tail) into eight lowercase hex groups. Returns null when the
 * input is not valid IPv6.
 */
export function expandIpv6(input: string): string[] | null {
  let ip = input.toLowerCase().replace(/^\[|\]$/g, "");
  let embeddedV4: number | null = null;

  // Embedded dotted-quad tail (::ffff:192.168.0.1 style).
  const v4Match = ip.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Match) {
    embeddedV4 = ipv4ToInt(v4Match[2]);
    if (embeddedV4 === null) return null;
    const hi = (embeddedV4 >>> 16).toString(16);
    const lo = (embeddedV4 & 0xffff).toString(16);
    ip = `${v4Match[1]}${hi}:${lo}`;
  }

  const sections = ip.split("::");
  if (sections.length > 2) return null;

  let head = sections[0] ? sections[0].split(":").filter(Boolean) : [];
  let tail = sections.length === 2 && sections[1] ? sections[1].split(":").filter(Boolean) : [];

  if (sections.length === 1) {
    // No "::" — must be exactly 8 groups.
    if (head.length !== 8) return null;
    tail = [];
  } else {
    const missing = 8 - head.length - tail.length;
    if (missing < 0) return null;
    head = [...head, ...Array.from({ length: missing }, () => "0")];
  }

  const groups = [...head, ...tail];
  if (groups.length !== 8) return null;
  for (let i = 0; i < groups.length; i++) {
    if (!/^[0-9a-f]{1,4}$/.test(groups[i])) return null;
    groups[i] = groups[i].padStart(4, "0");
  }
  return groups.map((g) => g.trim());
}

function ipv6GroupsToInts(groups: string[]): [number, number] {
  const g = groups.map((s) => parseInt(s, 16) & 0xffff);
  // Build the two 32-bit halves with multiply (stays within float53 safety).
  const hi = (g[0] * 0x10000 + g[1]) >>> 0;
  const lo = (g[2] * 0x10000 + g[3]) >>> 0;
  return [hi, lo];
}

function inPrefix(groups: string[], prefixHex: string, bits: number): boolean {
  const [hi, lo] = ipv6GroupsToInts(groups);
  const [pHi, pLo] = ipv6GroupsToInts(expandIpv6(prefixHex)!);
  if (bits <= 0) return true;
  if (bits >= 128) return hi === pHi && lo === pLo;
  if (bits <= 32) {
    const shift = 32 - bits;
    return shift === 0 ? hi === pHi : hi >>> shift === pHi >>> shift;
  }
  if (hi !== pHi) return false;
  const remBits = bits - 32; // 1..96 → remaining bits live in lo
  if (remBits >= 32) return lo === pLo;
  const shift = 32 - remBits;
  return lo >>> shift === pLo >>> shift;
}

export function isPrivateIPv6(ip: string): boolean {
  const groups = expandIpv6(ip);
  if (!groups) return true; // unparseable → treat as unsafe

  // Unspecified ::
  if (groups.every((g) => g === "0000")) return true;
  // Loopback ::1
  if (groups.slice(0, 7).every((g) => g === "0000") && groups[7] === "0001") return true;
  // IPv4-mapped ::ffff:0:0/96 — validate the EMBEDDED IPv4 address.
  if (inPrefix(groups, "::ffff:0.0.0.0", 96)) {
    const g6 = parseInt(groups[6], 16);
    const g7 = parseInt(groups[7], 16);
    const v4 = `${(g6 >>> 8) & 0xff}.${g6 & 0xff}.${(g7 >>> 8) & 0xff}.${g7 & 0xff}`;
    return isPrivateIPv4(v4);
  }
  // Deprecated IPv4-compatible ::/96 — always unsafe.
  if (inPrefix(groups, "::0.0.0.0", 96)) return true;
  // Link-local fe80::/10
  if (inPrefix(groups, "fe80:0:0:0:0:0:0:0", 10)) return true;
  // Deprecated site-local fec0::/10
  if (inPrefix(groups, "fec0:0:0:0:0:0:0:0", 10)) return true;
  // Unique local fc00::/7
  if (inPrefix(groups, "fc00:0:0:0:0:0:0:0", 7)) return true;
  // Multicast ff00::/8
  if (inPrefix(groups, "ff00:0:0:0:0:0:0:0", 8)) return true;
  // Documentation 2001:db8::/32
  if (inPrefix(groups, "2001:db8:0:0:0:0:0:0", 32)) return true;
  // Discard-only 100::/64
  if (inPrefix(groups, "100:0:0:0:0:0:0:0", 64)) return true;
  // Tunneling ranges that embed arbitrary IPv4 (6to4 / Teredo) — unsafe.
  if (inPrefix(groups, "2002:0:0:0:0:0:0:0", 16)) return true;
  if (inPrefix(groups, "2001:0:0:0:0:0:0:0", 32)) return true;
  // NAT64 well-known prefix 64:ff9b::/96 maps IPv4 — conservative block.
  if (inPrefix(groups, "64:ff9b:0:0:0:0:0:0", 96)) return true;

  return false;
}

/* ------------------------------------------------------------------ */
/*  Hostname / URL validation                                          */
/* ------------------------------------------------------------------ */

import { normalizeWebsiteIdentity } from "@/lib/url";

/**
 * Normalizes and checks if a URL string is safe to crawl.
 */
export function validateAndNormalizeUrl(input: string): UrlValidationResult {
  // SECURITY PRE-GATE: classify the hostname BEFORE generic validation so
  // private/loopback/metadata targets (including dotless names like
  // "localhost" and IPv6 literals) are always reported as SSRF rejections,
  // never as mere malformed input.
  try {
    let probe = input.trim();
    if (!/^https?:\/\//i.test(probe)) probe = `https://${probe}`;
    const parsedProbe = new URL(probe);
    const host = parsedProbe.hostname.toLowerCase().trim().replace(/^\[|\]$/g, "");
    const ipType = net.isIP(host);
    const blocked =
      BLOCKED_HOSTNAMES.has(host) ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      (ipType === 4 && isPrivateIPv4(host)) ||
      ((ipType === 6 || host.includes(":")) && isPrivateIPv6(host));
    if (blocked) {
      return {
        isValid: false,
        ssrfBlocked: true,
        error: "Access to local, internal, or loopback destinations is prohibited.",
      };
    }
  } catch {
    // Not parseable as a URL — fall through to standard validation messaging.
  }

  const norm = normalizeWebsiteIdentity(input);
  if (!norm.isValid || !norm.target) {
    return { isValid: false, error: norm.error || "Please enter a valid website URL." };
  }

  const cleanHost = norm.target.hostname;

  // Reject blocked hostnames
  if (BLOCKED_HOSTNAMES.has(cleanHost) || cleanHost.endsWith(".local") || cleanHost.endsWith(".internal")) {
    return { isValid: false, error: "Access to local, internal, or loopback hostnames is prohibited." };
  }

  // Check if hostname is an IP address
  const ipType = net.isIP(cleanHost);
  if (ipType === 4 && isPrivateIPv4(cleanHost)) {
    return { isValid: false, error: "Access to private, loopback, or metadata IP ranges is prohibited." };
  }
  if ((ipType === 6 || cleanHost.includes(":")) && isPrivateIPv6(cleanHost)) {
    return { isValid: false, error: "Access to IPv6 loopback, link-local, or private addresses is prohibited." };
  }

  return {
    isValid: true,
    // normalizedUrl preserves the user's reachable host (fetch address);
    // domain stays the canonical www-stripped identity key.
    normalizedUrl: norm.target.normalizedUrl,
    fetchUrl: norm.target.normalizedUrl,
    domain: cleanHost,
  };
}

/**
 * Classifies a single resolved DNS record. Throws Error("SSRF_BLOCKED:<ip>")
 * when the record points anywhere private/reserved.
 */
export function assertRecordSafe(record: ResolvedAddress): void {
  const address = record.address.replace(/^\[|\]$/g, "");
  if (record.family === 4 && isPrivateIPv4(address)) {
    throw new Error(`SSRF_BLOCKED:${address}`);
  }
  if (record.family === 6 && isPrivateIPv6(address)) {
    throw new Error(`SSRF_BLOCKED:${address}`);
  }
  // Belt-and-braces: net-classified oddities (e.g. zone indices).
  if (address.includes("%")) {
    throw new Error(`SSRF_BLOCKED:${address}`);
  }
}

/**
 * Validates EVERY resolved A/AAAA record. Throws on any unsafe address.
 * Pure over its inputs — unit-testable without network access.
 */
export function validateResolvedRecords(records: ResolvedAddress[]): void {
  for (const rec of records) assertRecordSafe(rec);
}

/**
 * Resolves a hostname and validates EVERY returned A/AAAA record against the
 * SSRF blocklists. Returns the VALIDATED records so the caller can pin the
 * actual connection to exactly these addresses (DNS-rebinding protection).
 *
 * Throws Error("SSRF_BLOCKED[:ip]") on any unsafe resolution.
 * DNS lookup failures propagate to the caller so they surface through the
 * normal fetch path classified as DNS_FAILURE.
 */
export async function resolveAndValidateHostname(hostname: string): Promise<ResolvedAddress[]> {
  const cleanHost = hostname.toLowerCase().trim().replace(/^\[|\]$/g, "");

  if (net.isIP(cleanHost)) {
    // Literal IPs: static classification suffices.
    assertRecordSafe({ address: cleanHost, family: net.isIP(cleanHost) as 4 | 6 });
    return [{ address: cleanHost, family: net.isIP(cleanHost) as 4 | 6 }];
  }
  if (BLOCKED_HOSTNAMES.has(cleanHost) || cleanHost.endsWith(".local") || cleanHost.endsWith(".internal")) {
    throw new Error("SSRF_BLOCKED");
  }

  const records = await dns.promises.lookup(cleanHost, { all: true, verbatim: true });
  const normalized: ResolvedAddress[] = records.map((r) => ({
    address: r.address,
    family: r.family === 6 ? 6 : 4,
  }));
  if (normalized.length === 0) {
    throw new Error(`SSRF_BLOCKED:no-addresses:${cleanHost}`);
  }
  validateResolvedRecords(normalized);
  return normalized;
}

/**
 * Back-compat wrapper used by the crawler: resolves + validates and returns
 * the safe records (or throws). Previously void — the return value enables
 * connection pinning.
 */
export async function assertResolvableAndSafe(hostname: string): Promise<ResolvedAddress[]> {
  return resolveAndValidateHostname(hostname);
}

/**
 * Checks if a target IP / hostname is safe before performing fetch requests.
 */
export function isIpSafe(ipOrHost: string): boolean {
  const cleanHost = ipOrHost.toLowerCase().trim().replace(/^\[|\]$/g, "");
  if (BLOCKED_HOSTNAMES.has(cleanHost)) return false;

  const ipType = net.isIP(cleanHost);
  if (ipType === 4) return !isPrivateIPv4(cleanHost);
  if (ipType === 6 || cleanHost.includes(":")) return !isPrivateIPv6(cleanHost);

  // Plain hostnames pass here only for the cheap string-level gate; real
  // protection comes from resolveAndValidateHostname before connecting.
  return !cleanHost.endsWith(".local") && !cleanHost.endsWith(".internal");
}
