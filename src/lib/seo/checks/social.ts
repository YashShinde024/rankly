import { AuditCheck, ParsedSeoDoc } from "@/types/audit";

export function runSocialChecks(parsedDoc: ParsedSeoDoc, baseUrl?: string): AuditCheck[] {
  const checks: AuditCheck[] = [];

  // 1. Open Graph Title — presence + meaningful (non-generic, ≥10 chars).
  if (parsedDoc.ogTitle) {
    const meaningful = parsedDoc.ogTitle.trim().length >= 10 && !/^(home|welcome|untitled)$/i.test(parsedDoc.ogTitle.trim());
    checks.push({
      id: "social-og-title",
      category: "social",
      title: "Open Graph Title",
      description: "Checks og:title metadata for social sharing cards on platforms like LinkedIn, Slack, and Facebook.",
      status: meaningful ? "pass" : "warning",
      severity: meaningful ? "info" : "medium",
      value: parsedDoc.ogTitle,
      codeSnippet: `<meta property="og:title" content="${parsedDoc.ogTitle}" />`,
      details: meaningful
        ? "Open Graph title tag is properly declared with meaningful content."
        : "Open Graph title exists but is too short or generic to make share cards compelling.",
      recommendation: meaningful ? undefined : "Use a specific og:title (10+ characters) naming the page topic.",
      impact: "medium",
    });
  } else {
    checks.push({
      id: "social-og-title",
      category: "social",
      title: "Open Graph Title",
      description: "Checks og:title metadata for social card sharing.",
      status: "warning",
      severity: "medium",
      value: "Missing",
      details: "No og:title meta tag found. Social platforms may default to using standard HTML titles or fallback text.",
      recommendation: 'Add <meta property="og:title" content="Your Page Title" /> to the <head>.',
      impact: "medium",
    });
  }

  // 2. Open Graph Description — presence + meaningful (≥30 chars).
  if (parsedDoc.ogDescription) {
    const meaningful = parsedDoc.ogDescription.trim().length >= 30;
    checks.push({
      id: "social-og-desc",
      category: "social",
      title: "Open Graph Description",
      description: "Checks og:description metadata for rich previews.",
      status: meaningful ? "pass" : "warning",
      severity: meaningful ? "info" : "low",
      value: `${parsedDoc.ogDescription.slice(0, 60)}...`,
      codeSnippet: `<meta property="og:description" content="${parsedDoc.ogDescription}" />`,
      details: meaningful
        ? "Open Graph description is configured with meaningful content."
        : "Open Graph description is too short to add real preview context.",
      recommendation: meaningful ? undefined : "Write a 30+ character og:description summarizing the page value.",
      impact: "medium",
    });
  } else {
    checks.push({
      id: "social-og-desc",
      category: "social",
      title: "Open Graph Description",
      description: "Checks og:description metadata for rich social previews.",
      status: "warning",
      severity: "low",
      value: "Missing",
      details: "No og:description tag detected.",
      recommendation: 'Add <meta property="og:description" content="Your description" />.',
      impact: "medium",
    });
  }

  // 3. Open Graph Image — presence + absolute URL (relative og:image breaks
  // many platforms' scrapers; only an absolute https URL is a full pass).
  if (parsedDoc.ogImage) {
    let absoluteImage = false;
    try {
      absoluteImage = Boolean(new URL(parsedDoc.ogImage));
    } catch {
      absoluteImage = false;
    }
    checks.push({
      id: "social-og-image",
      category: "social",
      title: "Open Graph Image",
      description: "Checks og:image for visually compelling social share cards.",
      status: absoluteImage ? "pass" : "warning",
      severity: absoluteImage ? "info" : "medium",
      value: parsedDoc.ogImage,
      codeSnippet: `<meta property="og:image" content="${parsedDoc.ogImage}" />`,
      details: absoluteImage
        ? "Open Graph image tag declared as an absolute URL."
        : "Open Graph image uses a relative URL — several platforms (LinkedIn, WhatsApp) fail to resolve relative og:image values, breaking share previews.",
      recommendation: absoluteImage ? undefined : "Use an absolute https:// URL for og:image so every platform can fetch the preview.",
      impact: "high",
    });
  } else {
    checks.push({
      id: "social-og-image",
      category: "social",
      title: "Open Graph Image",
      description: "Checks og:image for visually compelling social share cards.",
      status: "warning",
      severity: "medium",
      value: "Missing",
      details: "No og:image tag found. Social networks will not display a preview thumbnail when your link is shared.",
      recommendation: "Provide a 1200x630px high-resolution banner via og:image.",
      impact: "high",
    });
  }

  // 4. Twitter / X Card
  if (parsedDoc.twitterCard) {
    checks.push({
      id: "social-twitter-card",
      category: "social",
      title: "Twitter/X Card Configuration",
      description: "Checks twitter:card meta tag for timeline presentation.",
      status: "pass",
      severity: "info",
      value: parsedDoc.twitterCard,
      codeSnippet: `<meta name="twitter:card" content="${parsedDoc.twitterCard}" />`,
      details: `Twitter card set to "${parsedDoc.twitterCard}".`,
      impact: "medium",
    });
  } else {
    checks.push({
      id: "social-twitter-card",
      category: "social",
      title: "Twitter/X Card Configuration",
      description: "Checks twitter:card meta tag for timeline presentation.",
      status: "warning",
      severity: "low",
      value: "Missing",
      expected: '<meta name="twitter:card" content="summary_large_image">',
      actual: "No twitter:card element found",
      details: "No twitter:card tag found. Twitter/X defaults to small summary cards unless summary_large_image is defined.",
      recommendation: 'Add <meta name="twitter:card" content="summary_large_image" />.',
      impact: "medium",
      effort: "low",
    });
  }

  // 4b. Extended Twitter/X card completeness — twitter:title (or twitter:image)
  // gives X explicit card content instead of falling back to Open Graph values.
  if (parsedDoc.twitterTitle || parsedDoc.twitterImage) {
    checks.push({
      id: "social-twitter-title",
      category: "social",
      title: "Twitter/X Card Content",
      description: "Checks for explicit twitter:title/twitter:image card content beyond Open Graph fallbacks.",
      status: "pass",
      severity: "info",
      value: parsedDoc.twitterTitle ?? parsedDoc.twitterImage,
      codeSnippet: `<meta name="twitter:title" content="${parsedDoc.twitterTitle ?? ""}" />`,
      details: "The Twitter/X card declares explicit content rather than relying on Open Graph fallbacks.",
      impact: "low",
    });
  } else {
    checks.push({
      id: "social-twitter-title",
      category: "social",
      title: "Twitter/X Card Content",
      description: "Checks for explicit twitter:title/twitter:image card content beyond Open Graph fallbacks.",
      status: "warning",
      severity: "low",
      value: "Missing",
      expected: 'Explicit <meta name="twitter:title"> (or twitter:image) card content',
      actual: "No twitter:title and no twitter:image declared",
      details: "The Twitter/X card has no explicit title or image, so X falls back to Open Graph values. Explicit card content renders more reliably across X clients.",
      recommendation: 'Add <meta name="twitter:title"> (and twitter:image) so X cards render intentionally, not via fallback.',
      impact: "low",
      effort: "low",
    });
  }

  // 5. og:url host consistency — social shares should resolve to the same
  // identity the page declares. The check is ALWAYS emitted so the rubric row
  // is stable; unparseable/missing og:url earns the warning tier.
  let ogHost = "";
  let baseHost = "";
  if (parsedDoc.ogUrl) {
    try {
      ogHost = new URL(parsedDoc.ogUrl).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      ogHost = "";
    }
  }
  try {
    baseHost = new URL(baseUrl ?? "").hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    baseHost = "";
  }
  let consistent: boolean;
  if (parsedDoc.ogUrl && ogHost && baseHost) {
    consistent = ogHost === baseHost || baseHost.endsWith(`.${ogHost}`) || ogHost.endsWith(`.${baseHost}`);
  } else {
    // Missing or unparseable og:url — verifiable host identity is absent.
    consistent = false;
  }
  checks.push({
    id: "social-og-url-consistency",
    category: "social",
    title: "Open Graph URL Consistency",
    description: "Verifies og:url resolves to the analyzed hostname for coherent share identity.",
    status: consistent ? "pass" : "warning",
    severity: consistent ? "info" : "low",
    value: parsedDoc.ogUrl ?? "Missing",
    expected: `og:url on ${baseHost || "the analyzed host"}`,
    actual: parsedDoc.ogUrl
      ? `og:url points at ${ogHost || "(unparseable value)"}`
      : "No og:url element found",
    details: consistent
      ? "og:url matches the analyzed hostname."
      : parsedDoc.ogUrl
      ? "og:url points at a different host than the analyzed page. Social platforms may attribute shared links to the wrong site identity."
      : "No og:url tag found. Declaring it pins the share identity to the canonical host.",
    recommendation: consistent ? undefined : `Set <meta property="og:url"> to the canonical URL on ${baseHost || "the analyzed host"}.`,
    impact: "low",
    effort: "low",
  });

  return checks;
}
