import type { Metadata } from "next";
import { resolveVerifiedCertificate } from "@/lib/certification/resolver";
import { renderCertificateDocumentHtml } from "@/components/certificate/certificate-document";
import { CertificatePrintControl } from "@/components/certificate/certificate-print-control";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return {
    title: "Certificate Document — Rankly",
    description: `Official Rankly certificate document ${id}.`,
    // The document resolves per-request against live Firestore state and
    // carries a certificate number — never an indexable stable page.
    robots: { index: false, follow: false },
  };
}

/**
 * Printable certificate document (`/certificate/[id]/print`).
 *
 * The official issued certificate — a framed, seal-stamped, print-ready
 * document, NOT a report page and NOT the verification page. Rendered
 * server-side from the same verified certification record as verification;
 * any non-current state (missing, private, expired, superseded, mismatched)
 * renders the indistinguishable not-found view.
 */
export default async function CertificatePrintPage({ params }: PageProps) {
  const { id } = await params;
  // Printable document consumes the SAME PublicCertificateView as the
  // verification page and badge — never reloads/recalculates scores.
  let resolved: Awaited<ReturnType<typeof resolveVerifiedCertificate>> | null = null;
  try {
    resolved = await resolveVerifiedCertificate(id);
  } catch {
    resolved = null;
  }
  const certificate = resolved?.status === "valid" ? resolved.view : null;
  const errorStatus = resolved && resolved.status !== "valid" ? resolved.httpStatus : null;

  if (!certificate) {
    console.info(
      `[certificate-print:diagnostic] code=${resolved?.status === "invalid" ? resolved.diagnostic : "SERVICE_UNAVAILABLE"} id=${id.slice(0, 64)}`
    );
  }

  if (!certificate && (resolved === null || errorStatus === 503)) {
    return <main className="mx-auto max-w-xl p-10 text-center"><h1 className="text-xl font-semibold">Verification temporarily unavailable</h1><p className="mt-3 text-sm text-neutral-600">The printable document is available only after live verification. Please try again shortly.</p></main>;
  }

  if (!certificate) {
    const lifecycleLabel = errorStatus === 410
      ? "Certification expired"
      : errorStatus === 409
        ? "Certification superseded"
        : "Certificate not found";
    return (
      <main className="mx-auto max-w-xl p-10 text-center">
        <h1 className="text-xl font-semibold">{lifecycleLabel}</h1>
        <p className="mt-3 text-sm text-neutral-600">
          This printable document is available only while the certification is currently valid.
        </p>
      </main>
    );
  }

  return <>
    <CertificatePrintControl />
    <div id="certificate-document-root" aria-label="Rankly certificate document" dangerouslySetInnerHTML={{ __html: renderCertificateDocumentHtml(certificate) }} />
  </>;
}
