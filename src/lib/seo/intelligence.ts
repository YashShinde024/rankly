import type { RawFetchResult, ParsedSeoDoc, PageIntelligence } from "@/types/audit";

/**
 * Deterministic PAGE INTELLIGENCE builder.
 *
 * Every value is a measurable fact about THE ONE FETCHED PAGE. Nothing here
 * may be inferred from data Rankly does not have:
 *   - No Core Web Vitals, traffic, rankings, or competitor claims (we never
 *     crawled the whole site — link signals are explicitly page-level).
 *   - Answer coverage is mathematically defined:
 *       round(100 × questionHeadingsWithAnswer ÷ questionHeadings)
 *     and is null when the page exposes zero question headings.
 *   - Freshness dates exist ONLY when the page publishes them trustworthily.
 * The AI layer never writes or mutates any of these values.
 */
export function buildPageIntelligence(
  doc: ParsedSeoDoc,
  fetchResult: Pick<RawFetchResult, "finalUrl">
): PageIntelligence {
  // The crawler/parser supplies the full shape. Keep this boundary defensive
  // so an older fixture or interrupted parser deployment cannot turn an
  // otherwise valid audit into a 500; unavailable signals stay neutral.
  const headings = {
    h1: doc.h1s ?? [], h2: doc.h2s ?? [], h3: doc.h3s ?? [],
    h4: doc.h4s ?? [], h5: doc.h5s ?? [], h6: doc.h6s ?? [],
  };
  const images = doc.images ?? [];
  const internalLinks = doc.internalLinks ?? [];
  const externalLinks = doc.externalLinks ?? [];
  const schemaTypes = doc.schemaTypes ?? [];
  const jsonLdBlocks = doc.jsonLdBlocks ?? [];
  const wordCount = doc.wordCount ?? 0;
  /* ---------------------------- content ----------------------------- */
  const headingDistribution = {
    h1: headings.h1.length,
    h2: headings.h2.length,
    h3: headings.h3.length,
    h4plus: headings.h4.length + headings.h5.length + headings.h6.length,
  };
  const imagesPer100Words =
    wordCount > 0 ? round1((images.length / wordCount) * 100) : null;

  /* ----------------------------- links ------------------------------ */
  // Weak anchors are generic or too short to describe a destination. Image-only
  // links (the parser's isEmpty accounts for them) are NOT counted as weak —
  // an image carries its own signal via alt text.
  const WEAK_ANCHORS = new Set([
    "click here",
    "read more",
    "learn more",
    "more",
    "here",
    "this",
    "this link",
    "link",
    "website",
    "click",
    "details",
    "see more",
    "continue",
    "view",
  ]);
  const isWeakAnchor = (text: string) => {
    const t = text.trim().toLowerCase();
    return t.length < 3 || WEAK_ANCHORS.has(t);
  };
  const weakExamples: string[] = [];
  let weakAnchorCount = 0;
  let emptyAnchorCount = 0;
  const allLinks = [
    ...internalLinks.map((link) =>
      typeof link === "string"
        ? { text: link, isEmpty: false }
        : { text: link.text ?? "", isEmpty: Boolean(link.isEmpty) }
    ),
    ...externalLinks.map((link) => ({ text: link.text ?? "", isEmpty: !link.text })),
  ];
  for (const l of allLinks) {
    if (l.isEmpty) {
      emptyAnchorCount++;
      continue;
    }
    if (isWeakAnchor(l.text)) {
      weakAnchorCount++;
      if (weakExamples.length < 5) {
        weakExamples.push(l.text.length > 40 ? `${l.text.slice(0, 37)}…` : l.text);
      }
    }
  }

  /* ----------------------------- images ----------------------------- */
  let missingAlt = 0;
  let emptyAlt = 0;
  let withDims = 0;
  const formats: Record<string, number> = {};
  for (const img of images) {
    if (img.alt === undefined) {
      // No alt attribute at all.
      missingAlt++;
    } else if (img.alt === "") {
      // alt="" — the decorative-image marker (distinct from missing).
      emptyAlt++;
    }
    if (img.hasDimensions) withDims++;
    const fmt = imageFormat(img.src);
    formats[fmt] = (formats[fmt] ?? 0) + 1;
  }

  /* ------------------------- structured data ------------------------ */
  const typeCounts = new Map<string, number>();
  for (const t of schemaTypes) {
    const key = t.toLowerCase();
    typeCounts.set(key, (typeCounts.get(key) ?? 0) + 1);
  }
  let duplicateTypeCount = 0;
  for (const n of typeCounts.values()) if (n > 1) duplicateTypeCount++;

  /* ------------------------------ entity ---------------------------- */
  const schemaName = extractSchemaOrgName(doc);
  const normalize = (v: string) => v.toLowerCase().replace(/\s+/g, "");
  let namesAgree: boolean | null = null;
  if (doc.siteName && schemaName) namesAgree = normalize(doc.siteName) === normalize(schemaName);

  const canonicalHostConsistent = (() => {
    if (!doc.canonicalUrl) return null;
    try {
      return (
        new URL(doc.canonicalUrl).hostname.replace(/^www\./, "") ===
        new URL(fetchResult.finalUrl).hostname.replace(/^www\./, "")
      );
    } catch {
      return null;
    }
  })();

  /* ------------------------------- AEO ------------------------------ */
  const q = doc.questionHeadingsCount ?? 0;
  const answered = doc.answerBlocksCount ?? 0;
  const answerCoveragePercent = q > 0 ? Math.round((answered / q) * 100) : null;

  return {
    content: {
      wordCount,
      headingDistribution,
      paragraphCount: doc.paragraphCount ?? 0,
      imagesPer100Words,
      ogCoverage: {
        title: Boolean(doc.ogTitle),
        description: Boolean(doc.ogDescription),
        image: Boolean(doc.ogImage),
      },
      twitterCoverage: {
        card: Boolean(doc.twitterCard),
        title: Boolean(doc.twitterTitle),
        image: Boolean(doc.twitterImage),
      },
    },
    links: {
      internalCount: internalLinks.length,
      externalCount: externalLinks.length,
      weakAnchorCount,
      weakAnchorExamples: weakExamples,
      emptyAnchorCount,
    },
    images: {
      total: images.length,
      missingAlt,
      emptyAlt,
      imagesWithDimensions: withDims,
      imagesWithoutDimensions: images.length - withDims,
      formats,
    },
    structuredData: {
      validBlocks: jsonLdBlocks.length,
      invalidBlocks: doc.invalidJsonLdCount ?? 0,
      schemaTypes: [...schemaTypes],
      duplicateTypeCount,
      organization: Boolean(doc.hasOrganizationSchema),
      website: Boolean(doc.hasWebSiteSchema),
      breadcrumb: Boolean(doc.hasBreadcrumbSchema),
      faq: Boolean(doc.faqSchemaDetected),
      article: Boolean(doc.hasArticleSchema),
    },
    entity: {
      metaSiteName: doc.siteName ?? null,
      schemaName,
      namesAgree,
      sameAsCount: doc.sameAsCount ?? 0,
      hasAuthorSignals: Boolean(doc.hasAuthor),
      canonicalHostConsistent,
    },
    aeo: {
      questionHeadings: q,
      questionHeadingsWithAnswer: answered,
      answerCoveragePercent,
      faqLikePatterns: Boolean(doc.faqDetected),
      faqSchemaPresent: Boolean(doc.faqSchemaDetected),
      visibleFaqWithoutSchema:
        doc.visibleFaqOnly === true ? true : doc.faqDetected ? false : null,
      uncoveredQuestions: doc.uncoveredQuestions ?? [],
    },
    freshness: {
      publishedAt: doc.publishedAt ?? null,
      modifiedAt: doc.modifiedAt ?? null,
      source: doc.dateSource ?? null,
    },
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Derive a display format from the fetched image URL without fetching it. */
function imageFormat(src?: string): string {
  if (!src) return "unknown";
  try {
    const pathname = new URL(src, "https://rankly.invalid").pathname.toLowerCase();
    const match = pathname.match(/\.([a-z0-9]{2,5})$/);
    if (!match) return "unknown";
    const ext = match[1] === "jpeg" ? "jpg" : match[1];
    return ["jpg", "png", "webp", "gif", "avif", "svg", "ico"].includes(ext)
      ? ext
      : "other";
  } catch {
    return "unknown";
  }
}

/**
 * Return the first explicitly declared Organization/WebSite name in JSON-LD.
 * We do not infer an entity name from unrelated structured-data blocks.
 */
function extractSchemaOrgName(doc: ParsedSeoDoc): string | null {
  const visit = (value: unknown): string | null => {
    if (!value || typeof value !== "object") return null;
    if (Array.isArray(value)) {
      for (const entry of value) {
        const name = visit(entry);
        if (name) return name;
      }
      return null;
    }

    const record = value as Record<string, unknown>;
    const rawType = record["@type"];
    const types = (Array.isArray(rawType) ? rawType : [rawType])
      .filter((type): type is string => typeof type === "string")
      .map((type) => type.toLowerCase());
    if (
      types.some((type) => type === "organization" || type === "website") &&
      typeof record.name === "string" &&
      record.name.trim()
    ) {
      return record.name.trim();
    }

    return visit(record["@graph"]);
  };

  for (const block of doc.jsonLdBlocks ?? []) {
    const name = visit(block);
    if (name) return name;
  }
  return null;
}
