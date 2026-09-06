import { AuditCheck, AuxiliaryFetchResult, ParsedSeoDoc, RawFetchResult } from "@/types/audit";

export function runTechnicalChecks(
  fetchResult: RawFetchResult,
  parsedDoc: ParsedSeoDoc,
  robotsTxt: AuxiliaryFetchResult,
  sitemapXml: AuxiliaryFetchResult
): AuditCheck[] {
  const checks: AuditCheck[] = [];

  // 1. HTTPS Check
  if (fetchResult.isHttps) {
    checks.push({
      id: "tech-https",
      category: "technical",
      title: "HTTPS & SSL Encryption",
      description: "Verifies whether the website enforces valid SSL/TLS encryption for search security and user privacy.",
      status: "pass",
      severity: "info",
      value: "Enabled (HTTPS)",
      details: `Website is served over HTTPS protocol. Response status: ${fetchResult.status}.`,
      impact: "high",
    });
  } else {
    checks.push({
      id: "tech-https",
      category: "technical",
      title: "HTTPS & SSL Encryption",
      description: "Verifies whether the website enforces valid SSL/TLS encryption.",
      status: "error",
      severity: "critical",
      value: "Insecure (HTTP)",
      expected: "Page served over HTTPS with a valid certificate",
      actual: `Served over plain HTTP (${fetchResult.finalUrl})`,
      details: "The website is loaded over insecure HTTP. Search engines treat HTTPS as a core ranking signal and flag insecure sites in browser address bars.",
      recommendation: "Install an SSL/TLS certificate and configure an automatic 301 redirect from HTTP to HTTPS.",
      impact: "high",
      effort: "medium",
    });
  }

  // 2. HTTP Status Code
  if (fetchResult.status === 200) {
    checks.push({
      id: "tech-status",
      category: "technical",
      title: "HTTP Status Code",
      description: "Ensures the server responds with a healthy 200 OK status without errors.",
      status: "pass",
      severity: "info",
      value: `200 OK (${fetchResult.responseTimeMs}ms)`,
      details: `Page returned HTTP 200 OK with a response latency of ${fetchResult.responseTimeMs}ms.`,
      impact: "high",
    });
  } else if (fetchResult.status >= 300 && fetchResult.status < 400) {
    checks.push({
      id: "tech-status",
      category: "technical",
      title: "HTTP Status Code",
      description: "Checks for unnecessary redirect status codes on the target URL.",
      status: "warning",
      severity: "medium",
      value: `HTTP ${fetchResult.status}`,
      expected: "Direct HTTP 200 response for the analyzed URL",
      actual: `Redirect chain of ${fetchResult.redirectCount} hop(s), final status ${fetchResult.status}`,
      details: `Target URL returned redirect status ${fetchResult.status}. Multiple redirects increase crawl latency.`,
      recommendation: "Point direct links to the final canonical destination URL.",
      impact: "medium",
      effort: "low",
    });
  } else {
    checks.push({
      id: "tech-status",
      category: "technical",
      title: "HTTP Status Code",
      description: "Checks if the server responds with a successful status code.",
      status: "error",
      severity: "critical",
      value: `HTTP ${fetchResult.status}`,
      expected: "HTTP 200 OK",
      actual: `${fetchResult.status} ${fetchResult.statusText}`,
      details: `Server returned an error status (${fetchResult.status} ${fetchResult.statusText}).`,
      recommendation: "Fix server configuration errors so the page returns a clean 200 OK status.",
      impact: "high",
      effort: "medium",
    });
  }

  // 3. Canonical Tag (+ host-consistency forensics)
  if (parsedDoc.canonicalUrl) {
    let canonicalHost = "";
    let finalHost = "";
    try {
      canonicalHost = new URL(parsedDoc.canonicalUrl).hostname.toLowerCase();
      finalHost = new URL(fetchResult.finalUrl).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      // malformed canonical falls through to the mismatch branch below
    }
    const normalizedCanonical = canonicalHost.replace(/^www\./, "");
    const crossHost = Boolean(normalizedCanonical) && normalizedCanonical !== finalHost;
    if (!canonicalHost) {
      checks.push({
        id: "tech-canonical",
        category: "technical",
        title: "Canonical Link Tag",
        description: "Verifies the canonical URL resolves consistently.",
        status: "error",
        severity: "high",
        value: parsedDoc.canonicalUrl,
        expected: "A resolvable canonical URL on the analyzed hostname",
        actual: `Unparseable canonical value: ${parsedDoc.canonicalUrl}`,
        codeSnippet: `<link rel="canonical" href="${parsedDoc.canonicalUrl}" />`,
        details: "A rel='canonical' tag is present but its href cannot be resolved to a valid absolute URL.",
        recommendation: "Point the canonical tag at an absolute https:// URL of this page.",
        impact: "high",
        effort: "low",
      });
    } else if (crossHost && !finalHost.endsWith(`.${normalizedCanonical}`)) {
      checks.push({
        id: "tech-canonical",
        category: "technical",
        title: "Canonical Host Consistency",
        description: "Verifies the canonical URL points at the analyzed hostname.",
        status: "error",
        severity: "critical",
        value: parsedDoc.canonicalUrl,
        expected: `Canonical resolving consistently to ${finalHost}`,
        actual: `Canonical points to another host (${normalizedCanonical})`,
        codeSnippet: `<link rel="canonical" href="${parsedDoc.canonicalUrl}" />`,
        details:
          "A cross-host canonical tells search engines the authoritative copy of this page lives on a DIFFERENT domain. This page will likely never rank and may be excluded from indexing entirely.",
        recommendation: `Update the canonical tag to reference ${fetchResult.finalUrl} unless consolidation to another domain is intentional.`,
        impact: "high",
        effort: "low",
      });
    } else {
      // CANONICAL QUALITY: a valid-host canonical is only a full pass when it
      // self-references (same URL as the fetched page). A canonical pointing
      // to a different path on the same host declares this page a duplicate —
      // legitimate for pagination/params, but a genuine dedup signal that
      // must not earn full canonical credit on its own page.
      let selfReferencing = false;
      try {
        const finalNorm = new URL(fetchResult.finalUrl);
        const canonNorm = new URL(parsedDoc.canonicalUrl);
        selfReferencing =
          canonNorm.hostname.replace(/^www\./, "") === finalNorm.hostname.replace(/^www\./, "") &&
          canonNorm.pathname.replace(/\/$/, "") === finalNorm.pathname.replace(/\/$/, "");
      } catch {
        selfReferencing = false;
      }
      if (selfReferencing) {
        checks.push({
          id: "tech-canonical",
          category: "technical",
          title: "Canonical Link Tag",
          description: "Verifies the canonical URL to prevent duplicate content indexing penalties.",
          status: "pass",
          severity: "info",
          value: parsedDoc.canonicalUrl,
          codeSnippet: `<link rel="canonical" href="${parsedDoc.canonicalUrl}" />`,
          details: "A valid self-referencing canonical link tag points at this exact page.",
          impact: "high",
        });
      } else {
        checks.push({
          id: "tech-canonical",
          category: "technical",
          title: "Canonical Link Tag",
          description: "Evaluates canonical self-reference for the analyzed page.",
          status: "warning",
          severity: "medium",
          value: parsedDoc.canonicalUrl,
          expected: `Canonical resolving to this page (${fetchResult.finalUrl})`,
          actual: `Canonical points to a different page on the same host: ${parsedDoc.canonicalUrl}`,
          codeSnippet: `<link rel="canonical" href="${parsedDoc.canonicalUrl}" />`,
          details: "The canonical tag resolves to the analyzed host but points at a DIFFERENT page. Search engines will treat this page as a duplicate and consolidate signals to the canonical target — this page itself may never rank.",
          recommendation: `If this page should rank on its own, update the canonical to self-reference ${fetchResult.finalUrl}. Keep the cross-page canonical only for intentional deduplication (parameters, pagination).`,
          impact: "high",
          effort: "low",
        });
      }
    }
  } else {
    checks.push({
      id: "tech-canonical",
      category: "technical",
      title: "Canonical Link Tag",
      description: "Verifies the canonical URL to prevent duplicate content indexing penalties.",
      status: "warning",
      severity: "medium",
      value: "Missing",
      expected: `<link rel="canonical" href="${fetchResult.url}" />`,
      actual: "No rel=canonical element found in the document head",
      details: "No rel='canonical' tag found. Search engines may index duplicate variations (e.g. trailing slashes, query parameters).",
      recommendation: `Add a canonical tag to the <head>: <link rel="canonical" href="${fetchResult.finalUrl}" />`,
      impact: "high",
      effort: "low",
    });
  }

  // 4. Viewport Meta Tag
  if (parsedDoc.viewport) {
    const isResponsive = parsedDoc.viewport.includes("width=device-width");
    checks.push({
      id: "tech-viewport",
      category: "technical",
      title: "Mobile Viewport Configuration",
      description: "Confirms responsive viewport configuration for mobile search bots and mobile-first indexing.",
      status: isResponsive ? "pass" : "warning",
      severity: isResponsive ? "info" : "high",
      value: parsedDoc.viewport,
      codeSnippet: `<meta name="viewport" content="${parsedDoc.viewport}" />`,
      details: isResponsive
        ? "Mobile viewport tag is properly configured with width=device-width."
        : "Viewport tag is present but missing standard width=device-width parameter.",
      recommendation: isResponsive
        ? undefined
        : 'Update viewport meta tag: <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
      impact: "high",
    });
  } else {
    checks.push({
      id: "tech-viewport",
      category: "technical",
      title: "Mobile Viewport Configuration",
      description: "Confirms responsive viewport configuration for mobile search bots.",
      status: "error",
      severity: "high",
      value: "Missing",
      expected: '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
      actual: "No viewport meta element present",
      details: "Page lacks a viewport meta tag, causing mobile search engines to render the page with desktop scaling.",
      recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0" /> to your <head>.',
      impact: "high",
      effort: "low",
    });
  }

  // 5. Indexability / Robots Directives
  const robotsMeta = parsedDoc.robotsMeta?.toLowerCase() || "";
  const isNoindex = robotsMeta.includes("noindex");
  if (isNoindex) {
    checks.push({
      id: "tech-indexability",
      category: "technical",
      title: "Indexability Directives",
      description: "Verifies if the page explicitly permits search engines to index its content.",
      status: "error",
      severity: "critical",
      value: `Blocked: ${parsedDoc.robotsMeta}`,
      expected: "No noindex directive on an indexable page",
      actual: `<meta name="robots" content="${parsedDoc.robotsMeta}" />`,
      codeSnippet: `<meta name="robots" content="${parsedDoc.robotsMeta}" />`,
      details: "A 'noindex' directive was detected. This prevents Google and search engines from indexing this page in search results.",
      recommendation: "Remove the 'noindex' directive from your robots meta tag or HTTP response headers if this page should rank.",
      impact: "high",
      effort: "low",
    });
  } else {
    checks.push({
      id: "tech-indexability",
      category: "technical",
      title: "Indexability Directives",
      description: "Verifies if the page explicitly permits search engines to index its content.",
      status: "pass",
      severity: "info",
      value: parsedDoc.robotsMeta ? `Allowed (${parsedDoc.robotsMeta})` : "Allowed (Implicit index, follow)",
      details: "No restrictive noindex tags were found. Search engine crawlers can index this page.",
      impact: "high",
    });
  }

  // 6. robots.txt Availability
  if (robotsTxt.exists) {
    checks.push({
      id: "tech-robots",
      category: "technical",
      title: "robots.txt Configuration",
      description: "Checks if a valid robots.txt file exists to guide search engine crawlers.",
      status: "pass",
      severity: "info",
      value: "Accessible (HTTP 200)",
      codeSnippet: robotsTxt.content.slice(0, 150),
      details: "Accessible robots.txt found at standard location.",
      impact: "high",
    });
  } else {
    checks.push({
      id: "tech-robots",
      category: "technical",
      title: "robots.txt Configuration",
      description: "Checks if a valid robots.txt file exists to guide search engine crawlers.",
      status: "warning",
      severity: "low",
      value: "Not detected or unreachable",
      expected: "A reachable /robots.txt with crawl directives",
      actual: `GET ${robotsTxt.url} returned no usable response`,
      details: "robots.txt was not found at standard /robots.txt path. While not strictly fatal, having one helps manage crawler crawl budgets.",
      recommendation: "Create a robots.txt file at the root of your domain specifying sitemap location and crawl directives.",
      impact: "medium",
      effort: "low",
    });
  }

  // 7b. Sitemap — distinguish "absent" from "could not verify".
  if (sitemapXml.exists) {
    checks.push({
      id: "tech-sitemap",
      category: "technical",
      title: "XML Sitemap",
      description: "Detects accessible XML sitemap for efficient search engine URL discovery.",
      status: "pass",
      severity: "info",
      value: "Accessible (HTTP 200)",
      details: "XML Sitemap located and reachable at standard /sitemap.xml path.",
      impact: "medium",
    });
  } else if (sitemapXml.status === 0) {
    // Probe itself failed (network/timeout) — never scored as the site's fault.
    checks.push({
      id: "tech-sitemap",
      category: "technical",
      title: "XML Sitemap",
      description: "Detects accessible XML sitemap for search engine URL discovery.",
      status: "warning",
      severity: "low",
      value: "Could not be verified",
      notVerified: true,
      details: "Rankly could not reach /sitemap.xml during this audit, so sitemap presence could not be confirmed. No points were awarded or deducted for this signal.",
      impact: "medium",
    });
  } else {
    checks.push({
      id: "tech-sitemap",
      category: "technical",
      title: "XML Sitemap",
      description: "Detects accessible XML sitemap for search engine URL discovery.",
      status: "warning",
      severity: "medium",
      value: "Not found at /sitemap.xml",
      expected: "An XML sitemap reachable at a standard path",
      actual: "No sitemap responded at /sitemap.xml",
      details: "No XML sitemap responded at /sitemap.xml. Sitemaps allow crawlers to discover all your indexable URLs quickly.",
      recommendation: "Generate an XML sitemap and reference it in your robots.txt or submit it in Google Search Console.",
      impact: "medium",
      effort: "medium",
    });
  }

  // 8. Response Time Performance — 5 deterministic quality tiers:
  // < 400ms = excellent (pass, info)
  // 400–600ms = strong (warning, low)
  // 600–800ms = acceptable (warning, medium)
  // 800–1200ms = weak (warning, medium)
  // > 1200ms = poor (error, high)
  const rt = fetchResult.responseTimeMs;
  if (rt > 1200) {
    checks.push({
      id: "tech-response-time",
      category: "technical",
      title: "Server Response Time",
      description: "Measures full-response latency (request start until the complete page body is received) of the analyzed page.",
      status: "error",
      severity: "high",
      value: `${rt}ms`,
      expected: "< 400ms top-tier latency (<1200ms acceptable)",
      actual: `${rt}ms`,
      details: `The server took ${rt}ms to respond — poor response latency exceeding 1200ms. Slow responses degrade crawl efficiency and user engagement.`,
      recommendation: "Investigate backend bottleneck, caching layers, and CDN edge configuration to bring response time below 600ms.",
      impact: "high",
      effort: "high",
    });
  } else if (rt > 800) {
    checks.push({
      id: "tech-response-time",
      category: "technical",
      title: "Server Response Time",
      description: "Measures full-response latency (request start until the complete page body is received) of the analyzed page.",
      status: "warning",
      severity: "medium",
      value: `${rt}ms`,
      expected: "< 400ms top-tier latency (<800ms baseline)",
      actual: `${rt}ms`,
      details: `First response took ${rt}ms — weak response latency. Leaves little margin for peak traffic or crawler rate limits.`,
      recommendation: "Enable edge caching and optimize origin response rendering to reduce latency below 600ms.",
      impact: "medium",
      effort: "medium",
    });
  } else if (rt > 600) {
    checks.push({
      id: "tech-response-time",
      category: "technical",
      title: "Server Response Time",
      description: "Measures full-response latency (request start until the complete page body is received) of the analyzed page.",
      status: "warning",
      severity: "medium",
      value: `${rt}ms`,
      expected: "< 400ms top-tier latency (<600ms strong)",
      actual: `${rt}ms`,
      details: `First response took ${rt}ms — acceptable baseline, but leaves little margin for network variance and falls short of top-tier performance (<400ms).`,
      recommendation: "Deploy edge caching via a CDN to bring first response into the strong/excellent band (<400ms).",
      impact: "medium",
      effort: "medium",
    });
  } else if (rt > 400) {
    checks.push({
      id: "tech-response-time",
      category: "technical",
      title: "Server Response Time",
      description: "Measures full-response latency (request start until the complete page body is received) of the analyzed page.",
      status: "warning",
      severity: "low",
      value: `${rt}ms`,
      expected: "< 400ms for top-tier response",
      actual: `${rt}ms`,
      details: `First response took ${rt}ms — strong performance, but slightly above the top-tier <400ms band achievable with edge cache hits.`,
      recommendation: "Ensure static and dynamic assets are served directly from edge CDN cache points to drop under 400ms.",
      impact: "low",
      effort: "low",
    });
  } else {
    checks.push({
      id: "tech-response-time",
      category: "technical",
      title: "Server Response Time",
      description: "Measures full-response latency (request start until the complete page body is received) of the analyzed page.",
      status: "pass",
      severity: "info",
      value: `${rt}ms`,
      details: `Excellent first response in ${rt}ms — within top-tier performance band (<400ms).`,
      impact: "medium",
    });
  }

  // 9. Content-Type Sanity
  const isHtml = /^text\/html/i.test(fetchResult.contentType);
  if (!isHtml) {
    checks.push({
      id: "tech-content-type",
      category: "technical",
      title: "HTML Content Type",
      description: "Confirms the analyzed resource is served as HTML.",
      status: "warning",
      severity: "medium",
      value: fetchResult.contentType || "Unknown",
      expected: "text/html; charset=utf-8",
      actual: fetchResult.contentType || "(no content-type header)",
      details: "The URL did not respond as text/html, which limits how search engines render and index the page.",
      recommendation: "Ensure the audited page is served with a text/html Content-Type header including charset.",
      impact: "medium",
      effort: "low",
    });
  } else {
    checks.push({
      id: "tech-content-type",
      category: "technical",
      title: "HTML Content Type",
      description: "Confirms the analyzed resource is served as HTML.",
      status: "pass",
      severity: "info",
      value: fetchResult.contentType,
      details: "Resource served as HTML.",
      impact: "medium",
    });
  }

  return checks;
}
