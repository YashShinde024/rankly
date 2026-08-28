import "server-only";

import { normalizeWebsiteIdentity } from "@/lib/url";

/**
 * Converts a hostname to the exact form used for cooldown-bypass matching.
 * `normalizeWebsiteIdentity` remains the application's source of hostname
 * parsing/canonicalization. Its fetch URL preserves the submitted hostname,
 * keeping www.example.com distinct from example.com for this allowlist.
 */
function normalizeExactHostname(hostname: string): string | null {
  if (typeof hostname !== "string") return null;

  const candidate = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!candidate) return null;

  const identity = normalizeWebsiteIdentity(candidate);
  if (!identity.isValid || !identity.target) return null;

  try {
    return new URL(identity.target.fetchUrl).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return null;
  }
}

function getCooldownBypassDomains(): Set<string> {
  const raw = process.env.RANKLY_COOLDOWN_BYPASS_DOMAINS;
  if (!raw) return new Set();

  const domains = new Set<string>();
  for (const entry of raw.split(",")) {
    const hostname = normalizeExactHostname(entry);
    if (hostname) domains.add(hostname);
  }
  return domains;
}

/**
 * Returns true only when the exact submitted hostname is present in the
 * server-controlled cooldown allowlist. No other safeguard is affected.
 */
export function isCooldownBypassDomain(hostname: string): boolean {
  const normalized = normalizeExactHostname(hostname);
  return normalized !== null && getCooldownBypassDomains().has(normalized);
}
