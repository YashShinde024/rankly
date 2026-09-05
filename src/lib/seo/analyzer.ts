import {
  AuditCheck,
  AuxiliaryFetchResult,
  ParsedSeoDoc,
  RawFetchResult,
  PageType,
} from "@/types/audit";
import { runTechnicalChecks } from "./checks/technical";
import { runOnPageChecks } from "./checks/on-page";
import { runSocialChecks } from "./checks/social";
import { runContentChecks } from "./checks/content";

/**
 * Deterministic SEO / AEO / GEO signal analysis.
 *
 * Rules of the engine (do not violate when extending):
 *  1. Every non-pass check carries evidence (`expected` + `actual`), an
 *     `effort` estimate, and a stable `id` used by the scorer.
 *  2. Points are NEVER awarded for signals Rankly cannot verify reliably.
 *  3. AEO: FAQ/Question schema alone never earns high marks — visible
 *     question→answer structure is scored independently.
 *  4. GEO is a deterministic READINESS model ("generative visibility
 *     readiness"); no claim is made that any LLM will cite the page.
 */
export function analyzeSeo(
  fetchResult: RawFetchResult,
  doc: ParsedSeoDoc,
  robotsTxt: AuxiliaryFetchResult,
  sitemapXml: AuxiliaryFetchResult,
  pageType: PageType = "Unknown"
): AuditCheck[] {
  // 1. Traditional SEO checks
  const technicalChecks = runTechnicalChecks(fetchResult, doc, robotsTxt, sitemapXml).map((c) => ({
    ...c,
    area: "SEO" as const,
  }));

  const onPageChecks = runOnPageChecks(doc).map((c) => ({
    ...c,
    area: "SEO" as const,
  }));

  const socialChecks = runSocialChecks(doc, fetchResult.finalUrl).map((c) => ({
    ...c,
    area: "SEO" as const,
  }));

  const contentChecks = runContentChecks(doc).map((c) => ({
    ...c,
    area: "SEO" as const,
  }));

  /* ------------------------------------------------------------------ */
  /* 2. AEO — Answer Engine Optimization (rigorous)                      */
  /* ------------------------------------------------------------------ */
  const aeoChecks: AuditCheck[] = [];

  // Page-type awareness: a product or portfolio page legitimately carries no
  // Q&A structure, so a missing question structure softens from ERROR to
  // WARNING there. Homepage / blog / docs / SaaS pages genuinely need it.
  const softensMissingQa = pageType === "Portfolio" || pageType === "E-commerce";

  const qCount = doc.questionHeadingsCount;
  aeoChecks.push({
    id: "aeo-qa-structure",
    category: "aeo",
    area: "AEO",
    title: "Question-Oriented Heading Structure",
    description: "Evaluates whether headings ask direct user questions that answer engines map to response blocks.",
    status: qCount >= 2 ? "pass" : qCount === 1 ? "warning" : softensMissingQa ? "warning" : "error",
    severity: qCount >= 2 ? "info" : qCount === 1 ? "medium" : softensMissingQa ? "medium" : "high",
    value: `${qCount} question-formatted heading(s)`,
    expected: ">= 2 question-oriented headings (e.g. 'How does X work?')",
    actual: `${qCount} heading(s) phrased as a question`,
    details:
      qCount >= 2
        ? "Interrogative headings let answer engines pair user query intent directly to page sections."
        : qCount === 1
        ? "Only one question-formatted heading was detected. Answer engines struggle to extract multiple standalone answers."
        : softensMissingQa
        ? "No question-formatted headings. For this page type Q&A structure is optional, but adding a short FAQ improves answer-engine eligibility."
        : "No question-formatted headings were detected. The page lacks direct query-to-answer signposts.",
    recommendation: "Structure key subheadings as explicit questions searchers type into search & answer engines.",
    impact: "high",
    effort: qCount >= 2 ? undefined : "low",
  });

  // Answerability — the deterministic question→answer relationship.
  // This is what separates real answer readiness from decorative FAQ schema.
  const ab = doc.answerBlocksCount;
  aeoChecks.push({
    id: "aeo-answer-blocks",
    category: "aeo",
    area: "AEO",
    title: "Question-to-Answer Structure",
    description: "Verifies that question headings are followed by substantive, self-contained answers.",
    status: ab >= 2 ? "pass" : ab === 1 ? "warning" : softensMissingQa ? "warning" : "error",
    severity: ab >= 2 ? "info" : ab === 1 ? "high" : softensMissingQa ? "medium" : "high",
    value: `${ab} complete Q&A block(s)`,
    expected: ">= 2 question headings each followed by a direct ≥80-character answer",
    actual: `${ab} question heading(s) paired with an immediate substantive paragraph`,
    details:
      ab >= 2
        ? "Questions resolve into concise standalone paragraphs — exactly the unit shape answer engines quote."
        : ab === 1
        ? "Only one question resolves into a direct answer. Other question headings leave their answers buried or missing."
        : softensMissingQa
        ? "No extractable direct answers detected. For this page type that is not fatal, but concise answers below key questions improve AI readability."
        : "No question heading on this page is followed by an extractable direct answer. FAQ markup without adjacent answer text cannot be quoted.",
    recommendation: "Place a direct 40–60 word answer immediately beneath every question heading.",
    impact: "high",
    effort: ab >= 2 ? undefined : "medium",
  });

  aeoChecks.push({
    id: "aeo-faq-pattern",
    category: "aeo",
    area: "AEO",
    title: "FAQ & Direct Answer Blocks",
    description: "Checks for dedicated FAQ sections or accordion markup for snippet extraction.",
    status: doc.faqDetected ? "pass" : pageType === "Blog / Article" || pageType === "Documentation" ? "warning" : "warning",
    severity: doc.faqDetected ? "info" : pageType === "Blog / Article" || pageType === "Documentation" ? "medium" : "low",
    value: doc.faqDetected ? "FAQ / Q&A structure detected" : "No dedicated FAQ pattern found",
    expected: "A structured FAQ section answering core user questions",
    actual: doc.faqDetected ? "FAQ-style markup or section detected in the DOM" : "No FAQ section or Q&A pattern found",
    details: doc.faqDetected
      ? "Direct FAQ structures provide bite-sized factual answers that voice & AI answer engines can quote."
      : "No dedicated FAQ section or accordion pattern detected. Adding a concise FAQ improves snippet eligibility.",
    recommendation: "Include a 3–5 item FAQ section with direct 1–2 sentence answers to core questions.",
    impact: "medium",
    effort: doc.faqDetected ? undefined : "low",
  });

  // Schema-gap: visible FAQ content WITHOUT FAQPage/QAPage schema.
  if (doc.visibleFaqOnly) {
    aeoChecks.push({
      id: "aeo-faq-schema-consistency",
      category: "aeo",
      area: "AEO",
      title: "FAQ Schema Consistency",
      description: "Detects visible FAQ content that lacks matching FAQPage/QAPage structured data.",
      status: "warning",
      severity: "medium",
      value: "Visible FAQ without FAQ schema",
      expected: "FAQPage (or QAPage) JSON-LD mirroring the visible questions and answers",
      actual: "FAQ-style content present in the DOM but no FAQ schema declared",
      details: "The page shows FAQ content but declares no FAQPage/QAPage structured data, so answer engines may not recognize it as a quotable FAQ unit.",
      recommendation: "Add FAQPage JSON-LD whose Question/Answer entries match the visible FAQ text exactly.",
      impact: "medium",
      effort: "low",
    });
  } else if (doc.faqSchemaDetected && (doc.visibleFaqEntries ?? []).length > 0) {
    // FAQ schema IS declared AND visible FAQ pairs exist — award the
    // documented pass points ONLY when every declared Question/Answer
    // faithfully mirrors visible content. Schema with no visible
    // counterpart stays absent (never rewarded, never passed).
    const schemaEntries = doc.faqSchemaEntries ?? [];
    const visibleEntries = doc.visibleFaqEntries ?? [];
    const normFaqText = (s: string): string =>
      s.toLowerCase().replace(/\s+/g, " ").replace(/^["'“”‘’\s]+|["'“”‘’\s?.!…]+$/g, "").trim();
    let faithful = schemaEntries.length > 0 && schemaEntries.length === visibleEntries.length;
    if (faithful) {
      const remaining = visibleEntries.map((e) => ({
        q: normFaqText(e.question),
        a: normFaqText(e.answer),
      }));
      for (const s of schemaEntries) {
        const sq = normFaqText(s.question);
        const sa = normFaqText(s.answer);
        const idx = remaining.findIndex((v) => v.q.length > 0 && v.q === sq && v.a.length > 0 && v.a === sa);
        if (idx === -1 || !sq || !sa) {
          faithful = false;
          break;
        }
        remaining.splice(idx, 1);
      }
    }
    if (faithful) {
      aeoChecks.push({
        id: "aeo-faq-schema-consistency",
        category: "aeo",
        area: "AEO",
        title: "FAQ Schema Consistency",
        description: "Verifies declared FAQPage/QAPage structured data mirrors the visible FAQ content.",
        status: "pass",
        severity: "info",
        value: `${schemaEntries.length}/${schemaEntries.length} FAQ entries mirror visible content`,
        expected: "FAQPage (or QAPage) JSON-LD mirroring the visible questions and answers",
        actual: "Every declared Question/Answer pair matches a visible FAQ question and answer",
        details: "Declared FAQ structured data faithfully mirrors the visible FAQ content, so answer engines can quote it as a verified FAQ unit.",
        impact: "medium",
      });
    } else {
      aeoChecks.push({
        id: "aeo-faq-schema-consistency",
        category: "aeo",
        area: "AEO",
        title: "FAQ Schema Consistency",
        description: "Detects FAQPage/QAPage structured data that does not match the visible FAQ content.",
        status: "warning",
        severity: "medium",
        value: "FAQ schema does not mirror visible content",
        expected: "FAQPage (or QAPage) JSON-LD mirroring the visible questions and answers",
        actual:
          schemaEntries.length === 0
            ? "FAQ schema declared but no extractable Question/Answer entries found"
            : visibleEntries.length === 0
            ? "FAQ schema declared but no visible FAQ questions with answers detected"
            : "Declared Question/Answer entries differ from the visible FAQ text",
        details: "The page declares FAQ structured data, but the declared entries do not faithfully correspond to visible questions and answers. Mismatched or bot-only schema cannot be quoted reliably.",
        recommendation: "Align every FAQPage Question/Answer entry exactly with the visible FAQ text — no invented, hidden, or stale entries.",
        impact: "medium",
        effort: "low",
      });
    }
  }

  // Answer coverage: what fraction of question headings actually resolve into
  // extractable answers? Partial coverage now warns — every question without
  // an adjacent answer is a missed extraction unit.
  if (qCount > 0 && ab < qCount) {
    const uncovered = (doc.uncoveredQuestions ?? []).slice(0, 4);
    const uncoveredList = uncovered.length > 0
      ? ` Uncovered: ${uncovered.map((q) => `"${q}"`).join(", ")}${doc.uncoveredQuestions.length > 4 ? ` (+${doc.uncoveredQuestions.length - 4} more)` : ""}.`
      : "";
    aeoChecks.push({
      id: "aeo-answer-coverage",
      category: "aeo",
      area: "AEO",
      title: "Answer Coverage Completeness",
      description: "Measures the fraction of question headings followed by extractable answers.",
      status: "warning",
      severity: "medium",
      value: `${ab}/${qCount} question(s) answered`,
      expected: "Every question heading resolves into an extractable direct answer",
      actual: `${qCount - ab} question heading(s) left without an adjacent answer.${uncoveredList}`,
      details: `Not every question heading on the page resolves into a direct answer.${uncoveredList} Answer engines index the extractable pairs they find; uncovered questions waste their query-mapping potential.`,
      recommendation: uncovered.length > 0
        ? `Add a direct 40–60 word answer paragraph beneath each uncovered question: ${uncovered.map((q) => `"${q}"`).join(", ")}.`
        : "Add a direct 40–60 word answer paragraph beneath every remaining question heading.",
      impact: "medium",
      effort: "low",
    });
  } else if (qCount > 0 && ab >= qCount) {
    aeoChecks.push({
      id: "aeo-answer-coverage",
      category: "aeo",
      area: "AEO",
      title: "Answer Coverage Completeness",
      description: "Measures the fraction of question headings followed by extractable answers.",
      status: "pass",
      severity: "info",
      value: `${ab}/${qCount} question(s) answered`,
      details: "Every question heading resolves into an extractable direct answer.",
      impact: "medium",
    });
  }

  const hasSufficientDepth = doc.wordCount >= 300;
  const isTooThinForAnswers = doc.wordCount < 150;
  aeoChecks.push({
    id: "aeo-concise-answers",
    category: "aeo",
    area: "AEO",
    title: "Answer Depth & Paragraph Proximity",
    description: "Evaluates if explanatory text contains sufficient depth for standalone snippet quotation.",
    status: hasSufficientDepth ? "pass" : isTooThinForAnswers ? "error" : "warning",
    severity: hasSufficientDepth ? "info" : isTooThinForAnswers ? "high" : "medium",
    value: `${doc.wordCount} words analyzed`,
    expected: ">= 300 words with concise explanatory paragraphs",
    actual: `${doc.wordCount} words of body text`,
    details: hasSufficientDepth
      ? "Substantial textual depth supports extractable, standalone answers."
      : isTooThinForAnswers
      ? "Content is too thin (< 150 words) to provide definitive standalone answers to user queries."
      : "Moderate content volume. Expanding topical depth will improve answer extraction.",
    recommendation: "Expand topical depth and place direct summary sentences beneath major headings.",
    impact: "high",
    effort: hasSufficientDepth ? undefined : "high",
  });

  /* ------------------------------------------------------------------ */
  /* 3. GEO — Generative visibility readiness (deterministic model)      */
  /* ------------------------------------------------------------------ */
  const geoChecks: AuditCheck[] = [];

  // GEO-1: Entity Clarity & Schema.org graph
  const hasJsonLd = doc.jsonLdBlocks.length > 0;
  const hasSpecificEntity = doc.schemaTypes.some((t) =>
    ["organization", "product", "softwareapplication", "article", "person", "website", "corporation", "webpage"].includes(t.toLowerCase())
  );
  geoChecks.push({
    id: "geo-structured-data",
    category: "geo",
    area: "GEO",
    title: "Entity Clarity & Schema.org Graph",
    description: "Verifies explicit JSON-LD entity definitions for generative-model grounding.",
    status: hasJsonLd && hasSpecificEntity ? "pass" : hasJsonLd ? "warning" : "error",
    severity: hasJsonLd && hasSpecificEntity ? "info" : hasJsonLd ? "medium" : "high",
    value: hasJsonLd ? `${doc.jsonLdBlocks.length} JSON-LD block(s) [${doc.schemaTypes.join(", ") || "Generic"}]` : "No Schema JSON-LD detected",
    expected: "Explicit Organization, Product, Person, or WebSite Schema.org JSON-LD",
    actual: hasJsonLd ? `Schema types found: ${doc.schemaTypes.join(", ") || "(none named)"}` : "No application/ld+json blocks",
    details: hasJsonLd && hasSpecificEntity
      ? "Explicit structured entities allow generative models to anchor brand identity without inference errors."
      : hasJsonLd
      ? "JSON-LD is present but lacks explicit named entity types (Organization, Product, Person)."
      : "Without Schema.org JSON-LD, generative AI models must infer company, product, and author entities solely from unverified body text.",
    recommendation: "Implement Organization or Product Schema.org JSON-LD to anchor entity definitions.",
    impact: "high",
    effort: hasJsonLd && hasSpecificEntity ? undefined : "medium",
  });

  // GEO-2: Entity corroboration — Organization/WebSite schema + sameAs.
  // A SINGLE sameAs reference is a start, not corroboration: cross-hosted
  // profiles (2+) give generative systems verifiable identity evidence.
  const corroborated = (doc.hasOrganizationSchema || doc.hasWebSiteSchema) && doc.sameAsCount >= 2;
  const entityDeclared = doc.hasOrganizationSchema || doc.hasWebSiteSchema;
  geoChecks.push({
    id: "geo-entity-corroboration",
    category: "geo",
    area: "GEO",
    title: "Entity Corroboration (sameAs)",
    description: "Checks whether the site's Organization/WebSite schema corroborates its identity via sameAs references.",
    status: corroborated ? "pass" : (entityDeclared || doc.sameAsCount >= 1) ? "warning" : "error",
    severity: corroborated ? "info" : (entityDeclared || doc.sameAsCount >= 1) ? "medium" : "high",
    value: entityDeclared
      ? `${doc.hasOrganizationSchema ? "Organization" : "WebSite"} schema · ${doc.sameAsCount} sameAs reference(s)`
      : doc.sameAsCount >= 1
      ? `${doc.sameAsCount} sameAs reference(s) · no Organization/WebSite schema`
      : "No Organization/WebSite schema",
    expected: "Organization/WebSite schema with 2+ sameAs links to official profiles",
    actual: entityDeclared || doc.sameAsCount >= 1
      ? `sameAs references found: ${doc.sameAsCount}`
      : "Neither an Organization nor a WebSite entity is declared in structured data",
    details: corroborated
      ? "Cross-referenced official profiles give generative systems verifiable evidence tying the site to its brand identity."
      : entityDeclared || doc.sameAsCount >= 1
      ? doc.sameAsCount < 2
        ? "Identity signals exist but are weak: fewer than two sameAs references cannot corroborate the brand against third-party profiles."
        : "An entity schema exists but carries no sameAs references, leaving the brand's external footprint unverifiable."
      : "Without a declared entity and sameAs references, generative engines have no corroborated identity to attach citations to.",
    recommendation: 'Add at least two sameAs properties (official social profiles, GitHub organization, verified directories) inside your Organization JSON-LD.',
    impact: "high",
    effort: corroborated ? undefined : "low",
  });

  // GEO-3: Semantic Topical Hierarchy
  const hasValidH1 = doc.h1s.length === 1;
  const hasH2Hierarchy = doc.h2s.length >= 2;
  const hasH3Depth = doc.h3s.length >= 2;
  const isHierarchyStrong = hasValidH1 && hasH2Hierarchy && doc.headingTree.length >= 4 && hasH3Depth;
  geoChecks.push({
    id: "geo-semantic-structure",
    category: "geo",
    area: "GEO",
    title: "Topical Hierarchy & Knowledge Structure",
    description: "Checks if headings and sections create a well-defined conceptual tree for model parsing.",
    status: isHierarchyStrong ? "pass" : hasValidH1 ? "warning" : "error",
    severity: isHierarchyStrong ? "info" : hasValidH1 ? "medium" : "high",
    value: `${doc.h1s.length} H1, ${doc.h2s.length} H2s, ${doc.h3s.length} H3s`,
    expected: "1 descriptive H1, 2+ ordered H2 subsections, and 2+ H3 sub-points",
    actual: `${doc.h1s.length} H1 · ${doc.h2s.length} H2 · ${doc.h3s.length} H3`,
    details: isHierarchyStrong
      ? "Clean semantic hierarchy with genuine sub-point depth enables generative models to build accurate conceptual summaries."
      : hasValidH1
      ? "Heading order is valid but the conceptual tree is shallow — without H3-level sub-points the hierarchy is too flat for detailed knowledge extraction."
      : "Weak or non-standard heading structure creates ambiguities when AI summarizers parse page hierarchy.",
    recommendation: "Structure page topics with a single descriptive H1, at least 2 H2 sub-topics, and H3 sub-points beneath major sections.",
    impact: "high",
    effort: isHierarchyStrong ? undefined : "medium",
  });

  // GEO-4: Citation & Source Provenance (page-type aware)
  const isEditorial = pageType === "Blog / Article" || pageType === "Documentation";
  if (isEditorial) {
    geoChecks.push({
      id: "geo-author-provenance",
      category: "geo",
      area: "GEO",
      title: "Author Attribution & Citation Readiness",
      description: "Checks for verifiable author metadata for editorial source credibility.",
      status: doc.hasAuthor ? "pass" : "error",
      severity: doc.hasAuthor ? "info" : "high",
      value: doc.hasAuthor ? "Author/publisher attribution detected" : "No explicit author metadata found",
      expected: "Author meta tag, rel=author, or Schema Person/Organization author",
      actual: doc.hasAuthor ? "Attribution signals present in markup" : "No author element, meta tag, or Person schema detected",
      details: doc.hasAuthor
        ? "Explicit attribution signals editorial authority (E-E-A-T), strengthening citation readiness."
        : "Editorial articles without author attribution are heavily discounted in generative citation selection.",
      recommendation: "Declare explicit author/publisher meta tags or Schema.org author properties.",
      impact: "high",
      effort: doc.hasAuthor ? undefined : "low",
    });
  } else {
    const hasOutboundOrBrand = doc.externalLinks.length > 0 || doc.hasAuthor || hasJsonLd;
    geoChecks.push({
      id: "geo-author-provenance",
      category: "geo",
      area: "GEO",
      title: "Brand Authority & Entity References",
      description: "Checks for verified entity metadata and brand attribution signals.",
      status: hasOutboundOrBrand ? "pass" : "warning",
      severity: hasOutboundOrBrand ? "info" : "medium",
      value: hasJsonLd ? "Entity defined in Schema" : `${doc.externalLinks.length} outbound reference(s)`,
      expected: "At least one verifiable brand attribution signal",
      actual: hasOutboundOrBrand ? "Brand/entity signals present" : "No schema entity, author metadata, or outbound references found",
      details: hasOutboundOrBrand
        ? "Page provides verifiable brand reference signals for AI knowledge discovery."
        : "Limited brand identity signals detected. Add Schema.org Organization data to strengthen entity recognition.",
      recommendation: "Include Organization Schema.org with official social profiles (sameAs).",
      impact: "medium",
      effort: hasOutboundOrBrand ? undefined : "medium",
    });
  }

  // GEO-4b: Entity graph depth — a bare stub ({"@type":"Organization","name":"X"})
  // gives generative systems almost nothing to anchor. Depth is measured by
  // the number of DISTINCT descriptive properties the structured data exposes.
  const DESCRIPTIVE_KEYS = new Set([
    "name", "alternatename", "description", "url", "logo", "image", "sameas",
    "founder", "parentorganization", "address", "telephone", "email",
    "datepublished", "datemodified", "author", "publisher", "identifier",
    "knowsabout", "areaserved", "mainentity", "breadcrumb", "offer",
    "aggregate Rating", "aggregaterating", "applicationcategory", "operatingsystem",
  ]);
  const distinctProperties = (() => {
    const found = new Set<string>();
    const visit = (node: unknown): void => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const entry of node) visit(entry);
        return;
      }
      for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
        const k = key.toLowerCase();
        if (k === "@context" || k === "@type") continue;
        if (DESCRIPTIVE_KEYS.has(k) && value !== null && value !== undefined) found.add(k);
        if (k === "@graph" || k === "mainentity") visit(value);
      }
    };
    for (const block of doc.jsonLdBlocks) visit(block);
    return found.size;
  })();
  geoChecks.push({
    id: "geo-entity-depth",
    category: "geo",
    area: "GEO",
    title: "Entity Graph Depth",
    description: "Measures how many descriptive properties the structured-data entity graph exposes for model grounding.",
    status: distinctProperties >= 6 ? "pass" : distinctProperties >= 3 ? "warning" : distinctProperties >= 1 ? "warning" : "error",
    severity: distinctProperties >= 6 ? "info" : distinctProperties >= 1 ? "medium" : "high",
    value: `${distinctProperties} descriptive propert${distinctProperties === 1 ? "y" : "ies"} in JSON-LD`,
    expected: "6+ distinct descriptive properties (name, description, url, logo, sameAs, founder, publisher, …)",
    actual: `Distinct properties found: ${distinctProperties}`,
    details:
      distinctProperties >= 6
        ? "The entity graph exposes rich descriptive context — name, identity references, and descriptive attributes — giving generative models solid grounding."
        : distinctProperties >= 1
        ? "The entity graph is a thin stub: it names the entity but exposes too few descriptive properties for reliable model grounding."
        : "No descriptive structured-data properties were found, so generative systems have nothing to anchor the page's entities to.",
    recommendation: "Enrich your Organization/Product JSON-LD with description, url, logo, founder, and sameAs properties.",
    impact: "high",
    effort: distinctProperties >= 1 ? "low" : "medium",
  });

  // GEO-5: Identity consistency — declared site name vs schema vs hostname.
  // Passes ONLY when an identity is actually declared and consistent; a page
  // with no declared identity anywhere no longer earns free points.
  const hostLabel = (() => {
    try {
      return new URL(fetchResult.finalUrl).hostname.replace(/^www\./, "").split(".")[0];
    } catch {
      return "";
    }
  })();
  const schemaOrgName = (() => {
    const visit = (node: unknown): string | null => {
      if (!node || typeof node !== "object") return null;
      // Top-level JSON-LD arrays are valid structured data — walk each member.
      if (Array.isArray(node)) {
        for (const entry of node) {
          const found = visit(entry);
          if (found) return found;
        }
        return null;
      }
      const rec = node as Record<string, unknown>;
      const type = String(rec["@type"] ?? "").toLowerCase();
      const name = rec.name;
      if (/organization|corporation|localbusiness|website/.test(type) && typeof name === "string" && name.trim()) {
        return name.trim();
      }
      const graph = rec["@graph"];
      if (Array.isArray(graph)) {
        for (const g of graph as Record<string, unknown>[]) {
          const gt = String(g?.["@type"] ?? "").toLowerCase();
          if (/organization|website/.test(gt) && typeof g?.name === "string") return (g.name as string).trim();
        }
      }
      return null;
    };
    for (const block of doc.jsonLdBlocks) {
      const found = visit(block);
      if (found) return found;
    }
    return null;
  })();
  const identitySources = [doc.siteName, schemaOrgName].filter((v): v is string => Boolean(v));
  const identitiesAgree =
    identitySources.length <= 1 ||
    identitySources.every((v) => v.toLowerCase().replace(/\s+/g, "") === identitySources[0].toLowerCase().replace(/\s+/g, ""));
  if (identitySources.length > 0 && !identitiesAgree) {
    geoChecks.push({
      id: "geo-identity-consistency",
      category: "geo",
      area: "GEO",
      title: "Identity Consistency",
      description: "Compares declared site names across metadata and structured data.",
      status: "warning",
      severity: "medium",
      value: identitySources.join(" vs "),
      expected: "One consistent organization/site name across og:site_name and JSON-LD",
      actual: `Conflicting declarations: ${identitySources.join(" vs ")}`,
      details: "Different identity strings across metadata and schema create ambiguity about which organization the page belongs to.",
      recommendation: "Use the exact same official name in og:site_name and every Organization/WebSite schema block.",
      impact: "medium",
      effort: "low",
    });
  } else if (identitySources.length > 0 && identitiesAgree) {
    geoChecks.push({
      id: "geo-identity-consistency",
      category: "geo",
      area: "GEO",
      title: "Identity Consistency",
      description: "Compares declared site names across metadata and structured data.",
      status: "pass",
      severity: "info",
      value: identitySources[0],
      details: "An explicit identity is declared and consistent across available sources.",
      impact: "medium",
    });
  } else {
    // No identity declared anywhere — previously an automatic pass; now a
    // documented gap: the page declares no og:site_name and no schema entity
    // name, so engines must guess who owns the page.
    geoChecks.push({
      id: "geo-identity-consistency",
      category: "geo",
      area: "GEO",
      title: "Identity Consistency",
      description: "Compares declared site names across metadata and structured data.",
      status: "warning",
      severity: "medium",
      value: hostLabel || "No declared identity",
      expected: "og:site_name and/or a named Organization/WebSite schema entity",
      actual: "Neither og:site_name nor a schema entity name is declared",
      details: "The page declares no identity in metadata or structured data. Generative systems must infer the brand from URL structure alone, which weakens entity resolution.",
      recommendation: 'Add <meta property="og:site_name"> and a named Organization/WebSite JSON-LD block.',
      impact: "medium",
      effort: "low",
    });
  }

  return [
    ...technicalChecks,
    ...onPageChecks,
    ...socialChecks,
    ...contentChecks,
    ...aeoChecks,
    ...geoChecks,
  ];
}
