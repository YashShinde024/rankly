import { AuditCheck, ParsedSeoDoc } from "@/types/audit";

export function runContentChecks(parsedDoc: ParsedSeoDoc): AuditCheck[] {
  const checks: AuditCheck[] = [];

  // 1. Visible Word Count & Content Depth — three-tier, quality-based.
  // Only substantive depth earns a full pass: thin pages now WARN instead of
  // silently passing at a low bar, and "decent" pages no longer earn parity
  // with genuinely deep content.
  const wordCount = parsedDoc.wordCount;
  if (wordCount < 150) {
    checks.push({
      id: "content-word-count",
      category: "content",
      title: "Content Depth & Word Count",
      description: "Analyzes textual content depth to ensure substantial value for search queries.",
      status: "warning",
      severity: "medium",
      value: `${wordCount} words`,
      expected: "Minimum 300+ words of topical copy",
      details: `The page contains only ${wordCount} words of visible body text. Thin content can struggle to rank for relevant search terms.`,
      recommendation: "Expand on-page content with clear explanations, feature benefits, and FAQs.",
      impact: "medium",
    });
  } else if (wordCount < 300) {
    checks.push({
      id: "content-word-count",
      category: "content",
      title: "Content Depth & Word Count",
      description: "Analyzes textual content depth to ensure substantial value for search queries.",
      status: "warning",
      severity: "low",
      value: `${wordCount} words`,
      expected: "Minimum 300+ words of topical copy",
      actual: `${wordCount} words of visible body text`,
      details: `Content depth is moderate (${wordCount} words). Pages below ~300 words rarely demonstrate enough topical substance for strong search or AI visibility.`,
      recommendation: "Expand on-page content with clear explanations, feature benefits, and FAQs to reach 300+ words.",
      impact: "medium",
    });
  } else {
    checks.push({
      id: "content-word-count",
      category: "content",
      title: "Content Depth & Word Count",
      description: "Analyzes textual content depth.",
      status: "pass",
      severity: "info",
      value: `${wordCount} words`,
      details: `Substantive body text volume (${wordCount} words) detected — enough for topical depth.`,
      impact: "medium",
    });
  }

  // 2. Structured Data (JSON-LD) — presence, parse validity, AND specificity.
  // Generic/untyped or graph-less markup earns less than typed entities that
  // describe what the page actually is.
  const jsonLdCount = parsedDoc.jsonLdBlocks.length;
  if (jsonLdCount > 0 && parsedDoc.invalidJsonLdCount > 0) {
    checks.push({
      id: "content-schema",
      category: "content",
      title: "Structured Data (Schema.org JSON-LD)",
      description: "Verifies JSON-LD structured data for rich snippet eligibility in search engines.",
      status: "warning",
      severity: "medium",
      value: `${jsonLdCount} valid + ${parsedDoc.invalidJsonLdCount} broken JSON-LD block(s)`,
      expected: "All application/ld+json scripts parse as valid JSON",
      actual: `${parsedDoc.invalidJsonLdCount} script(s) failed to parse`,
      details: "Some JSON-LD blocks could not be parsed. Broken structured data is ignored by search engines and may suppress rich results.",
      recommendation: "Validate all JSON-LD blocks (e.g. via the Rich Results Test) and fix syntax errors.",
      impact: "medium",
      effort: "low",
    });
  } else if (jsonLdCount > 0) {
    const namedType = parsedDoc.schemaTypes.some((t) =>
      ["organization", "product", "softwareapplication", "article", "blogposting", "newsarticle", "person", "website", "corporation", "localbusiness", "webpage", "webapplication", "faqpage", "qapage", "breadcrumblist", "itempage", "collectionpage", "profilepage"].includes(t.toLowerCase())
    );
    if (namedType) {
      const types = parsedDoc.schemaTypes.join(", ");
      checks.push({
        id: "content-schema",
        category: "content",
        title: "Structured Data (Schema.org JSON-LD)",
        description: "Verifies JSON-LD structured data for rich snippet eligibility in search engines.",
        status: "pass",
        severity: "info",
        value: `${jsonLdCount} JSON-LD block(s) [${types}]`,
        details: "Valid Schema.org JSON-LD scripts with named entity types found in page markup.",
        impact: "medium",
      });
    } else {
      checks.push({
        id: "content-schema",
        category: "content",
        title: "Structured Data (Schema.org JSON-LD)",
        description: "Evaluates structured-data specificity for rich result eligibility.",
        status: "warning",
        severity: "low",
        value: `${jsonLdCount} JSON-LD block(s) — no named entity type`,
        expected: "At least one JSON-LD block with a specific Schema.org @type (Organization, Product, Article, …)",
        actual: `Schema types found: ${parsedDoc.schemaTypes.join(", ") || "(none named)"}`,
        details: "JSON-LD is present but declares no specific Schema.org entity type, so search engines cannot map it to a rich result category.",
        recommendation: "Declare a specific @type (e.g. Organization, Product, Article) inside the JSON-LD block.",
        impact: "medium",
        effort: "low",
      });
    }
  } else {
    checks.push({
      id: "content-schema",
      category: "content",
      title: "Structured Data (Schema.org JSON-LD)",
      description: "Checks for rich snippet schema definitions such as Organization, WebSite, or Product.",
      status: "warning",
      severity: "low",
      value: "No JSON-LD detected",
      expected: "At least one valid JSON-LD block describing the page entity",
      actual: "No application/ld+json script found in the document",
      details: "No JSON-LD structured data blocks were found. Adding structured markup helps search engines parse product entities and unlock rich snippets.",
      recommendation: "Add a JSON-LD schema block (e.g. Organization, WebSite, or SoftwareApplication) to the HTML head.",
      impact: "medium",
      effort: "medium",
    });
  }

  // 3. HTML Lang Attribute
  if (parsedDoc.lang) {
    checks.push({
      id: "content-lang",
      category: "content",
      title: "HTML Lang Declaration",
      description: "Verifies the html element specifies an explicit language code.",
      status: "pass",
      severity: "info",
      value: `lang="${parsedDoc.lang}"`,
      codeSnippet: `<html lang="${parsedDoc.lang}">`,
      details: "HTML lang attribute is properly set.",
      impact: "low",
    });
  } else {
    checks.push({
      id: "content-lang",
      category: "content",
      title: "HTML Lang Declaration",
      description: "Verifies the html element specifies an explicit language code.",
      status: "warning",
      severity: "low",
      value: "Missing",
      expected: '<html lang="en">',
      details: "The <html> tag is missing a lang attribute. Language declarations assist search engines with geographic targeting and screen reader pronunciation.",
      recommendation: 'Add a lang attribute to your root <html> tag (e.g., <html lang="en">).',
      impact: "low",
    });
  }

  // 4. Structural content balance — paragraphs must exist in meaningful
  // proportion to words, or the "content" is decorative filler.
  if (parsedDoc.wordCount >= 300 && parsedDoc.paragraphCount < 3) {
    checks.push({
      id: "content-paragraph-structure",
      category: "content",
      title: "Paragraph Structure & Readability",
      description: "Verifies body text is organized into readable paragraph units.",
      status: "warning",
      severity: "low",
      value: `${parsedDoc.paragraphCount} <p> element(s) across ${parsedDoc.wordCount} words`,
      expected: "3+ paragraph elements when the page carries 300+ words",
      actual: `${parsedDoc.paragraphCount} paragraph(s) detected`,
      details: "The page carries substantial text but almost no paragraph structure. Unbroken text blocks are hard to read, hard to quote, and hard for answer engines to extract discrete answers from.",
      recommendation: "Break long copy into <p> paragraphs of 2-4 sentences each; lead each section with a direct summary sentence.",
      impact: "medium",
      effort: "low",
    });
  } else if (parsedDoc.wordCount >= 100 && parsedDoc.paragraphCount === 0) {
    checks.push({
      id: "content-paragraph-structure",
      category: "content",
      title: "Paragraph Structure & Readability",
      description: "Verifies body text is organized into readable paragraph units.",
      status: "warning",
      severity: "low",
      value: `0 <p> elements across ${parsedDoc.wordCount} words`,
      expected: "Paragraph elements organizing the visible copy",
      actual: "No <p> paragraph elements detected",
      details: "The page carries visible text but no <p> paragraph elements. Unstructured text is hard to read and hard for answer engines to extract discrete answers from.",
      recommendation: "Wrap copy in <p> paragraphs of 2-4 sentences each.",
      impact: "medium",
      effort: "low",
    });
  } else {
    checks.push({
      id: "content-paragraph-structure",
      category: "content",
      title: "Paragraph Structure & Readability",
      description: "Verifies body text is organized into readable paragraph units.",
      status: "pass",
      severity: "info",
      value: `${parsedDoc.paragraphCount} paragraph(s)`,
      details: "Body text is organized into paragraph units suitable for reading and answer extraction.",
      impact: "medium",
    });
  }

  return checks;
}
