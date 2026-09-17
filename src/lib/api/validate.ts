import "server-only";

import { NextRequest } from "next/server";

/**
 * Shared API request validation (Phase 2 Step 5).
 *
 * Server validation is AUTHORITATIVE. Every JSON POST endpoint parses its
 * body through readJsonBody, which enforces:
 *   - an application/json Content-Type (415 otherwise),
 *   - a hard byte-size ceiling (413 otherwise) BEFORE parsing,
 *   - well-formed JSON that is a plain object (400 for arrays/null/primitives),
 *   - stable machine-readable error codes with no internal detail.
 */

export interface JsonBodyResult<T> {
  ok: true;
  data: T;
}

export interface JsonBodyError {
  ok: false;
  status: number;
  error: string;
  message: string;
}

const DEFAULT_MAX_BYTES = 16 * 1024;

export async function readJsonBody<T = Record<string, unknown>>(
  req: NextRequest,
  opts: { maxBytes?: number; requireObject?: boolean } = {}
): Promise<JsonBodyResult<T> | JsonBodyError> {
  const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES;
  const requireObject = opts.requireObject ?? true;

  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return {
      ok: false,
      status: 415,
      error: "UNSUPPORTED_MEDIA_TYPE",
      message: "Requests must be sent as application/json.",
    };
  }

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return { ok: false, status: 400, error: "INVALID_JSON", message: "Malformed request body." };
  }

  // Byte-accurate ceiling — checked before any parsing work.
  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: "PAYLOAD_TOO_LARGE",
      message: `Request body exceeds the ${Math.round(maxBytes / 1024)}KB limit.`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, status: 400, error: "INVALID_JSON", message: "Malformed request body." };
  }

  if (
    requireObject &&
    (parsed === null || typeof parsed !== "object" || Array.isArray(parsed))
  ) {
    return {
      ok: false,
      status: 400,
      error: "INVALID_BODY",
      message: "Request body must be a JSON object.",
    };
  }

  return { ok: true, data: parsed as T };
}

/** Strips control characters and collapses whitespace. Bounded by min/max. */
export function cleanStringField(
  value: unknown,
  opts: { min?: number; max?: number } = {}
): string | null {
  if (typeof value !== "string") return null;
  // Remove C0/C1 control characters (except nothing — newlines are collapsed
  // too, these fields are single-line), then trim and collapse whitespace.
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const min = opts.min ?? 0;
  const max = opts.max ?? Infinity;
  if (cleaned.length < min || cleaned.length > max) return null;
  return cleaned;
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/* ------------------------------------------------------------------ */
/*  Profile links (Phase 3 Step 2 §6)                                  */
/* ------------------------------------------------------------------ */

/** Known platform hosts — named link slots accept ONLY these hosts. */
const LINK_HOST_ALLOWLIST: Record<string, readonly string[]> = {
  linkedin: ["linkedin.com"],
  x: ["x.com", "twitter.com"],
  instagram: ["instagram.com"],
  github: ["github.com"],
  youtube: ["youtube.com", "youtu.be"],
};
export const PROFILE_LINK_KEYS = [
  ...Object.keys(LINK_HOST_ALLOWLIST),
  "website",
  "custom",
] as const;

function isPrivateishHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || // IPv4 literals
    hostname.includes(":") // IPv6 literals
  );
}

/**
 * Validates a client-supplied profile links object. Returns a sanitized map
 * containing ONLY provided, valid entries (https:// required; named platforms
 * restricted to their known hosts; website/custom allow any public HTTPS
 * host). Returns null when the input is absent/not an object; an empty object
 * means the user cleared all links.
 */
export function sanitizeProfileLinks(input: unknown): Record<string, string> | null {
  if (input === undefined || input === null) return null;
  if (typeof input !== "object" || Array.isArray(input)) return null;

  const out: Record<string, string> = {};
  for (const [key, raw] of Object.entries(input as Record<string, unknown>)) {
    if (!(PROFILE_LINK_KEYS as readonly string[]).includes(key)) continue;
    // Reject control characters outright rather than silently encoding them.
    if (typeof raw !== "string" || /[\u0000-\u001f\u007f]/.test(raw)) continue;
    const value = cleanStringField(raw, { max: 500 });
    if (!value) continue;

    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      continue;
    }
    if (parsed.protocol !== "https:") continue;
    const hostname = parsed.hostname.toLowerCase();
    if (isPrivateishHostname(hostname)) continue;

    const allowed = LINK_HOST_ALLOWLIST[key];
    if (allowed && !allowed.some((h) => hostname === h || hostname.endsWith(`.${h}`))) continue;

    out[key] = value.slice(0, 500);
  }
  return out;
}

/**
 * Audit report ID parameter gate (Phase 2 §7). Accepts ONLY:
 *   - "demo" (intentionally supported demo route)
 *   - RKL-XXXXXXXXXXXX (12 hex chars, any case → normalized uppercase)
 *   - legacy bare 6-hex refs (normalized to RKL-…)
 * Everything else — path fragments, encoded traversal, oversized strings,
 * arbitrary Firestore-ish paths — is rejected before any storage query.
 */
export function normalizeAuditIdParam(rawId: string): string | null {
  if (typeof rawId !== "string") return null;
  let id: string;
  try {
    id = decodeURIComponent(rawId).trim();
  } catch {
    return null; // malformed percent-encoding
  }
  if (!id || id.length > 64) return null;
  // Only exact, strict shapes are accepted — path fragments, traversal
  // sequences, and arbitrary strings can never match.
  if (id.toLowerCase() === "demo") return "demo";
  if (/^rkl-(?:[0-9a-f]{12}|[0-9a-f]{24})$/i.test(id)) return id.toUpperCase();
  if (/^[0-9a-f]{6}$/i.test(id)) return `RKL-${id.toUpperCase()}`;
  return null;
}

/**
 * Parameter gate for certificate verification and print routes.
 * Accepts:
 *   - "demo"
 *   - RKL-CERT-XXXXXXXXXXXXXXXX (deterministic current certificate ID; legacy 8-hex accepted by resolver)
 *   - RKL-XXXXXXXXXXXX (12-hex audit ID)
 *   - bare 6-hex audit refs (normalized to RKL-…)
 *   - valid canonical domain name (e.g. example.com)
 */
export function normalizeCertificateOrAuditIdParam(rawId: string): string | null {
  if (typeof rawId !== "string") return null;
  let id: string;
  try {
    id = decodeURIComponent(rawId).trim();
  } catch {
    return null;
  }
  if (!id || id.length > 253) return null;
  if (id.includes("/") || id.includes("\\") || id.includes("..")) return null;

  if (id.toLowerCase() === "demo") return "demo";
  if (/^rkl-cert-[0-9a-f]{8}$/i.test(id)) return id.toUpperCase();
  if (/^rkl-(?:[0-9a-f]{12}|[0-9a-f]{24})$/i.test(id)) return id.toUpperCase();
  if (/^[0-9a-f]{6}$/i.test(id)) return `RKL-${id.toUpperCase()}`;

  // Allow domain lookup if it looks like a valid hostname
  if (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(id)) {
    return id.toLowerCase();
  }
  return null;
}
