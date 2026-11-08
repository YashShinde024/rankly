# Security Policy

## Reporting Security Vulnerabilities

If you discover a security vulnerability within Rankly, please send an email to:

**security@nyxen.in** (or `support@nyxen.in`)

Please include:
- A detailed description of the vulnerability.
- Step-by-step reproduction steps or proof-of-concept payload.
- Potential impact and affected endpoints or components.

We ask that you do not disclose security issues publicly until they have been reviewed and addressed. We take all reports seriously and will acknowledge receipt within 48 hours.

## Security Architecture Highlights

- **SSRF Protection**: Strict URL normalization, IP pinning, private address range blocking (RFC 1918, RFC 3927, RFC 4193, loopback, link-local), and redirect following validation.
- **Certification Authority**: Server-side criteria enforcement, non-transferable immutable audit records, HMAC-SHA256 badge signatures, timing-safe validation, and automatic reconciliation.
- **Least Privilege**: Firebase Client vs Admin SDK boundaries strictly maintained. Admin credentials never leak to client bundles.
- **Privacy**: Timing-safe credential comparisons, privacy-first cookie consent, and bounded data retention with account cleanup lifecycle.
