import * as cheerio from "cheerio";
import { HeadingItem, ParsedSeoDoc } from "@/types/audit";

export function parseHtml(html: string, baseUrl: string): ParsedSeoDoc {
  const $ = cheerio.load(html);

  // 1. Basic Metadata
  const title = $("title").first().text().trim() || undefined;
  const metaDescription =
    $('meta[name="description" i]').attr("content")?.trim() ||
    $('meta[property="og:description" i]').attr("content")?.trim() ||
    undefined;

  // 2. Canonical & Viewport
  let canonicalUrl = $('link[rel="canonical" i]').attr("href")?.trim() || undefined;
  if (canonicalUrl) {
    try {
      canonicalUrl = new URL(canonicalUrl, baseUrl).href;
    } catch {
      // keep as is if malformed
    }
  }

  const viewport = $('meta[name="viewport" i]').attr("content")?.trim() || undefined;
  const robotsMeta = $('meta[name="robots" i]').attr("content")?.trim() || undefined;
  const lang = $("html").attr("lang")?.trim() || undefined;

  // 3. Headings & Heading Hierarchy Tree
  const h1s: string[] = [];
  $("h1").each((_, el) => {
    const text = $(el).text().trim();
    if (text) h1s.push(text);
  });

  const h2s: string[] = [];
  $("h2").each((_, el) => {
    const text = $(el).text().trim();
    if (text) h2s.push(text);
  });

  const h3s: string[] = [];
  $("h3").each((_, el) => {
    const text = $(el).text().trim();
    if (text) h3s.push(text);
  });

  const h4s: string[] = [];
  $("h4").each((_, el) => {
    const text = $(el).text().trim();
    if (text) h4s.push(text);
  });

  const h5s: string[] = [];
  $("h5").each((_, el) => {
    const text = $(el).text().trim();
    if (text) h5s.push(text);
  });

  const h6s: string[] = [];
  $("h6").each((_, el) => {
    const text = $(el).text().trim();
    if (text) h6s.push(text);
  });

  const allHeadingsInOrder: { tag: string; text: string }[] = [];
  const headingTree: HeadingItem[] = [];

  $("h1, h2, h3, h4, h5, h6").each((_, el) => {
    const tag = (el.tagName ? el.tagName.toLowerCase() : "h2") as HeadingItem["tag"];
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (text) {
      allHeadingsInOrder.push({ tag, text });
      const level = parseInt(tag.replace("h", ""), 10) || 2;
      headingTree.push({ tag, text, level });
    }
  });

  // Count question-oriented headings (AEO readiness)
  const questionPattern = /^(how|what|why|when|where|who|can|is|are|does|which|should|will)\b|\?$/i;
  const questionHeadingsCount = allHeadingsInOrder.filter((h) => questionPattern.test(h.text)).length;

  // 4. Images & Alt Attributes (+ declared dimension attributes)
  const images: { src?: string; alt?: string; hasAlt: boolean; hasDimensions: boolean }[] = [];
  $("img").each((_, el) => {
    const src = $(el).attr("src")?.trim();
    const alt = $(el).attr("alt");
    const hasAlt = typeof alt === "string" && alt.trim().length > 0;
    const hasDimensions =
      Boolean($(el).attr("width") && $(el).attr("height"));
    images.push({
      src,
      alt: alt?.trim(),
      hasAlt,
      hasDimensions,
    });
  });

  // 5. Internal and External Links
  let baseHostname = "";
  try {
    baseHostname = new URL(baseUrl).hostname.toLowerCase();
  } catch {
    baseHostname = "";
  }

  const internalLinks: { href: string; text: string; isEmpty: boolean }[] = [];
  const externalLinks: { href: string; text: string; rel?: string; target?: string }[] = [];

  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")?.trim();
    const text = $(el).text().trim();
    const rel = $(el).attr("rel")?.trim();
    const target = $(el).attr("target")?.trim();

    if (!href || href.startsWith("javascript:") || href.startsWith("#") || href.startsWith("tel:") || href.startsWith("mailto:")) {
      return;
    }

    const isEmpty = text.length === 0 && $(el).find("img[alt]").length === 0;

    try {
      const resolved = new URL(href, baseUrl);
      if (resolved.hostname.toLowerCase() === baseHostname || !resolved.hostname) {
        internalLinks.push({ href: resolved.href, text, isEmpty });
      } else {
        externalLinks.push({ href: resolved.href, text, rel, target });
      }
    } catch {
      // Relative link fallback
      if (href.startsWith("/")) {
        internalLinks.push({ href, text, isEmpty });
      }
    }
  });

  // 6. Social Meta Tags
  const ogTitle = $('meta[property="og:title" i]').attr("content")?.trim() || undefined;
  const ogDescription = $('meta[property="og:description" i]').attr("content")?.trim() || undefined;
  const ogImage = $('meta[property="og:image" i]').attr("content")?.trim() || undefined;
  const ogUrl = $('meta[property="og:url" i]').attr("content")?.trim() || undefined;
  const siteName =
    $('meta[property="og:site_name" i]').attr("content")?.trim() ||
    $('meta[name="application-name" i]').attr("content")?.trim() ||
    undefined;

  const twitterCard =
    $('meta[name="twitter:card" i]').attr("content")?.trim() ||
    $('meta[property="twitter:card" i]').attr("content")?.trim() ||
    undefined;
  const twitterTitle =
    $('meta[name="twitter:title" i]').attr("content")?.trim() ||
    $('meta[property="twitter:title" i]').attr("content")?.trim() ||
    undefined;
  const twitterDescription =
    $('meta[name="twitter:description" i]').attr("content")?.trim() ||
    $('meta[property="twitter:description" i]').attr("content")?.trim() ||
    undefined;
  const twitterImage =
    $('meta[name="twitter:image" i]').attr("content")?.trim() ||
    $('meta[property="twitter:image" i]').attr("content")?.trim() ||
    undefined;

  // 7. Schema.org JSON-LD Blocks & Schema Types
  const jsonLdBlocks: Record<string, unknown>[] = [];
  const schemaTypes: string[] = [];
  let invalidJsonLdCount = 0;

  /** Recursively collect `sameAs` arrays (entity corroboration signals). */
  const collectSameAs = (obj: unknown): number => {
    if (!obj || typeof obj !== "object") return 0;
    // Top-level JSON-LD arrays are valid structured data — walk each member.
    if (Array.isArray(obj)) {
      let n = 0;
      for (const entry of obj) n += collectSameAs(entry);
      return n;
    }
    let count = 0;
    const rec = obj as Record<string, unknown>;
    if (Array.isArray(rec.sameAs)) count += rec.sameAs.filter((u) => typeof u === "string").length;
    if (Array.isArray(rec["@graph"])) {
      for (const g of rec["@graph"]) count += collectSameAs(g);
    }
    return count;
  };

  /** Flatten any JSON-LD node (object, @graph, or top-level array) into objects. */
  const flattenNodes = (obj: unknown): Record<string, unknown>[] => {
    if (!obj || typeof obj !== "object") return [];
    if (Array.isArray(obj)) return obj.flatMap(flattenNodes);
    const rec = obj as Record<string, unknown>;
    const nodes: Record<string, unknown>[] = [rec];
    if (Array.isArray(rec["@graph"])) {
      for (const g of rec["@graph"]) nodes.push(...flattenNodes(g));
    }
    return nodes;
  };

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html()?.trim();
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        jsonLdBlocks.push(parsed);

        const extractType = (obj: Record<string, unknown>) => {
          if (!obj) return;
          for (const node of flattenNodes(obj)) {
            if (node["@type"]) {
              if (Array.isArray(node["@type"])) {
                schemaTypes.push(...(node["@type"] as string[]));
              } else {
                schemaTypes.push(node["@type"] as string);
              }
            }
          }
        };
        extractType(parsed);
      } catch {
        // Structurally broken JSON-LD is itself a finding — counted, not ignored.
        invalidJsonLdCount++;
      }
    }
  });

  const typeList = schemaTypes.map((t) => t.toLowerCase());
  const faqSchemaDetected = typeList.some((t) =>
    ["faqpage", "qapage", "question", "answer"].includes(t)
  );
  const hasOrganizationSchema = typeList.some((t) =>
    ["organization", "corporation", "localbusiness", "person", "brand"].includes(t)
  );
  const hasWebSiteSchema = typeList.includes("website") || typeList.includes("webpage");
  const sameAsCount = jsonLdBlocks.reduce((acc, b) => acc + collectSameAs(b), 0);
  // ENTITY STRUCTURE FLAGS — breadcrumb & article coverage are tracked
  // separately so the report can distinguish "schema present" per type
  // instead of treating all schema equally.
  const hasBreadcrumbSchema = typeList.some((t) => t.includes("breadcrumb"));
  const hasArticleSchema = typeList.some(
    (t) => ["article", "blogposting", "newsarticle"].includes(t)
  );

  // FRESHNESS from JSON-LD — trustworthy only when the page itself declares
  // datePublished/dateModified. Meta article:* tags are checked first; JSON-LD
  // is the fallback source, and `dateSource` records which one supplied values.
  let publishedAt: string | undefined;
  let modifiedAt: string | undefined;
  let dateSource: "meta" | "jsonld" | undefined;
  const metaPublished =
    $('meta[property="article:published_time" i]').attr("content")?.trim() ||
    $('meta[name="datePublished" i]').attr("content")?.trim() ||
    $('meta[itemprop="datePublished" i]').attr("content")?.trim();
  const metaModified =
    $('meta[property="article:modified_time" i]').attr("content")?.trim() ||
    $('meta[name="dateModified" i]').attr("content")?.trim() ||
    $('meta[itemprop="dateModified" i]').attr("content")?.trim();
  if (metaPublished || metaModified) {
    if (metaPublished) publishedAt = metaPublished;
    if (metaModified) modifiedAt = metaModified;
    dateSource = "meta";
  } else {
    /** Depth-first search for a date-ish key inside JSON-LD (incl. @graph and top-level arrays). */
    const findJsonLdDate = (obj: unknown, key: string): string | undefined => {
      if (!obj || typeof obj !== "object") return undefined;
      if (Array.isArray(obj)) {
        for (const entry of obj) {
          const found = findJsonLdDate(entry, key);
          if (found) return found;
        }
        return undefined;
      }
      const rec = obj as Record<string, unknown>;
      if (typeof rec[key] === "string" && rec[key]) return rec[key] as string;
      if (Array.isArray(rec["@graph"])) {
        for (const g of rec["@graph"] as Record<string, unknown>[]) {
          const found = findJsonLdDate(g, key);
          if (found) return found;
        }
      }
      return undefined;
    };
    for (const block of jsonLdBlocks) {
      const jp = findJsonLdDate(block, "datePublished");
      const jm = findJsonLdDate(block, "dateModified");
      if (jp || jm) {
        if (!publishedAt && jp) publishedAt = jp;
        if (!modifiedAt && jm) modifiedAt = jm;
        dateSource = "jsonld";
        break;
      }
    }
  }


  const faqDetected =
    faqSchemaDetected ||
    $("details, .faq, #faq, [class*='faq' i], [id*='faq' i]").length > 0;

  const hasAuthor =
    schemaTypes.some((t) => /person|author|organization/i.test(t)) ||
    $('meta[name="author" i]').length > 0 ||
    $("[rel='author']").length > 0 ||
    $("[class*='author' i]").length > 0;

  // 8. Favicon
  const faviconUrl =
    $('link[rel="icon" i]').attr("href")?.trim() ||
    $('link[rel="shortcut icon" i]').attr("href")?.trim() ||
    $('link[rel="apple-touch-icon" i]').attr("href")?.trim() ||
    undefined;

  // 9. Content Depth & Word Count
  // Paragraph count is captured BEFORE decorative nodes are stripped so the
  // content-density signal reflects the page as served.
  const paragraphCount = $("p").length;
  $("script, style, noscript, nav, header, footer, svg").remove();
  const bodyText = $("body").text().replace(/\s+/g, " ").trim();
  const rawTextLength = bodyText.length;
  const wordCount = bodyText ? bodyText.split(/\s+/).filter(Boolean).length : 0;

  // 10. Answer blocks — question headings immediately followed by a
  // substantive paragraph (≥80 chars before the next heading). This is the
  // deterministic question→answer relationship AEO scoring requires;
  // FAQ schema alone never substitutes for it.
  let answerBlocksCount = 0;
  const uncoveredQuestions: string[] = [];
  const QUESTION_RE =
    /^(how|what|why|when|where|who|can|is|are|does|which|should|will)\b|\?$/i;
  $("h1, h2, h3").each((_, el) => {
    const headingText = $(el).text().replace(/\s+/g, " ").trim();
    if (!headingText || !QUESTION_RE.test(headingText)) return;
    let answerLen = 0;
    let node = $(el).next();
    while (node.length > 0) {
      const tag = ((node.get(0) as { tagName?: string } | null)?.tagName ?? "").toLowerCase();
      if (/^h[1-6]$/.test(tag)) break;
      answerLen += node.text().replace(/\s+/g, " ").trim().length;
      if (answerLen >= 80) break;
      node = node.next();
    }
    if (answerLen >= 80) {
      answerBlocksCount++;
    } else {
      uncoveredQuestions.push(headingText);
    }
  });

  // Visible FAQ markup WITHOUT any FAQ/QA schema — scored separately from
  // faqSchemaDetected so "schema exists" can never masquerade as answerability.
  const visibleFaqOnly = !faqSchemaDetected && faqDetected;

  // 11. FAQ correspondence data — structured entries vs visible entries.
  // Used ONLY by the FAQ schema-consistency check to verify that declared
  // FAQPage/QAPage data faithfully mirrors questions users can actually see.
  const cleanText = (s: string): string => s.replace(/\s+/g, " ").trim();

  /** Question/answer pairs declared inside FAQPage/QAPage JSON-LD. */
  const faqSchemaEntries: { question: string; answer: string }[] = [];
  for (const block of jsonLdBlocks) {
    for (const node of flattenNodes(block)) {
      const nodeType = String(node["@type"] ?? "").toLowerCase();
      const entities: unknown[] = [];
      if (nodeType === "faqpage" || nodeType === "qapage") {
        const main = node.mainEntity;
        if (Array.isArray(main)) entities.push(...main);
        else if (main && typeof main === "object") entities.push(main);
      } else if (nodeType === "question") {
        entities.push(node);
      }
      for (const e of entities) {
        if (!e || typeof e !== "object") continue;
        const q = e as Record<string, unknown>;
        const question = typeof q.name === "string" ? cleanText(q.name) : "";
        let answer = "";
        const accepted = q.acceptedAnswer;
        const answerSources: unknown[] = Array.isArray(accepted) ? accepted : [accepted, q.suggestedAnswer];
        for (const src of answerSources) {
          if (src && typeof src === "object" && typeof (src as Record<string, unknown>).text === "string") {
            answer = cleanText((src as Record<string, unknown>).text as string);
            if (answer) break;
          }
        }
        if (question) faqSchemaEntries.push({ question, answer });
      }
    }
  }

  /**
   * Question/answer pairs from VISIBLE FAQ markup. Only question-shaped
   * headings (or details/summary pairs) with a non-empty adjacent answer
   * count — decorative headings can never satisfy schema correspondence.
   */
  const visibleFaqEntries: { question: string; answer: string }[] = [];
  const seenFaqPairs = new Set<string>();
  const pushVisibleFaq = (question: string, answer: string) => {
    const q = cleanText(question);
    const a = cleanText(answer);
    if (!q || !a) return;
    const key = `${q}|||${a}`;
    if (seenFaqPairs.has(key)) return;
    seenFaqPairs.add(key);
    visibleFaqEntries.push({ question: q, answer: a });
  };
  // Native disclosure accordions: <summary> is the question by semantics.
  $("details").each((_, el) => {
    const summary = $(el).children("summary").first().text();
    const full = $(el).text();
    const answer = full.replace(summary, "");
    pushVisibleFaq(summary, answer);
  });
  // FAQ sections: question-shaped headings paired with following content.
  $("#faq, [id*='faq' i]").each((_, container) => {
    $(container).find("h2, h3, h4").each((_, hel) => {
      // Skip headings nested inside a <details> (already paired above).
      if ($(hel).closest("details").length > 0) return;
      const headingText = $(hel).text().replace(/\s+/g, " ").trim();
      if (!headingText || !QUESTION_RE.test(headingText)) return;
      let answerLen = "";
      let node = $(hel).next();
      while (node.length > 0) {
        const tag = ((node.get(0) as { tagName?: string } | null)?.tagName ?? "").toLowerCase();
        if (/^h[1-6]$/.test(tag)) break;
        answerLen += ` ${node.text().replace(/\s+/g, " ").trim()}`;
        node = node.next();
      }
      pushVisibleFaq(headingText, answerLen);
    });
  });

  return {
    title,
    metaDescription,
    canonicalUrl,
    viewport,
    robotsMeta,
    h1s,
    h2s,
    h3s,
    h4s,
    h5s,
    h6s,
    allHeadingsInOrder,
    headingTree,
    images,
    internalLinks,
    externalLinks,
    ogTitle,
    ogDescription,
    ogImage,
    ogUrl,
    twitterCard,
    twitterTitle,
    twitterDescription,
    twitterImage,
    jsonLdBlocks,
    schemaTypes: Array.from(new Set(schemaTypes)),
    invalidJsonLdCount,
    faviconUrl,
    lang,
    wordCount,
    rawTextLength,
    questionHeadingsCount,
    faqDetected,
    faqSchemaDetected,
    visibleFaqOnly,
    faqSchemaEntries,
    visibleFaqEntries,
    answerBlocksCount,
    uncoveredQuestions,
    hasAuthor,
    hasOrganizationSchema,
    hasWebSiteSchema,
    sameAsCount,
    siteName,
    paragraphCount,
    ...(publishedAt ? { publishedAt } : {}),
    ...(modifiedAt ? { modifiedAt } : {}),
    ...(dateSource ? { dateSource } : {}),
    hasBreadcrumbSchema,
    hasArticleSchema,
  };
}
