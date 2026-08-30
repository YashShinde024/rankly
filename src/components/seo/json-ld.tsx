import { headers } from "next/headers";
import { CSP_NONCE_HEADER } from "@/lib/csp/policy";

/**
 * Server component rendering a nonce-stamped JSON-LD structured-data block.
 *
 * JSON-LD is delivered as an inline <script type="application/ld+json"> and
 * is therefore subject to script-src. Under the nonce-based CSP issued by
 * src/proxy.ts every inline script — including non-executing data blocks —
 * must carry the per-request nonce or the browser reports a CSP violation.
 *
 * Reading headers() makes the enclosing route dynamically rendered, which is
 * a requirement of nonce-based CSP (static HTML cannot contain a per-request
 * nonce).
 */
export async function JsonLd({ data }: { data: object | object[] }) {
  const nonce = (await headers()).get(CSP_NONCE_HEADER) ?? undefined;
  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
