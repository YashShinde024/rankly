import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
  let certificate = null;
  try {
    const resolved = await resolveVerifiedCertificate(id);
    certificate = resolved.status === "valid" ? resolved.view : null;
  } catch {
    certificate = null;
  }

  if (!certificate) notFound();

  return <>
    <CertificatePrintControl />
    <div id="certificate-document-root" aria-label="Rankly certificate document" dangerouslySetInnerHTML={{ __html: renderCertificateDocumentHtml(certificate) }} />
  </>;
}
