/**
 * Server component rendering a JSON-LD structured-data block.
 *
 * JSON-LD uses type="application/ld+json", which is a non-executing data
 * block per the HTML & CSP Level 3 specifications (browsers skip script-src
 * checks for non-JavaScript MIME types). Removing the per-request headers()
 * read allows enclosing public pages to be statically prerendered at build
 * time while keeping structured data valid and indexable.
 *
 * An optional `nonce` prop is still accepted for callers that explicitly
 * want to stamp a nonce on dynamically rendered routes.
 */
export function JsonLd({ data, nonce }: { data: object | object[]; nonce?: string }) {
  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
