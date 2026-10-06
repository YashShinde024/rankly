export interface FaqItem {
  q: string;
  a: string;
}

export const HOMEPAGE_FAQS: FaqItem[] = [
  {
    q: "What is Rankly?",
    a: "Rankly is a website visibility analyzer developed by Nyxen that evaluates Search Engine Optimization (SEO), Answer Engine Optimization (AEO), and Generative Engine Optimization (GEO) signals from publicly accessible web pages using deterministic scoring rules.",
  },
  {
    q: "What is the difference between SEO, AEO, and GEO?",
    a: "SEO (Search Engine Optimization) remains the foundation: it covers crawlability, indexing, metadata, links, and page structure. AEO and GEO are useful optimization lenses for newer discovery experiences. AEO focuses on clear, extractable answers to real questions, while GEO focuses on entity clarity, attribution, and context that help generative systems interpret a site accurately. Rankly evaluates all three without claiming any guaranteed ranking or citation outcome.",
  },
  {
    q: "How does Rankly calculate its website visibility score?",
    a: "Scores are calculated using transparent deterministic TypeScript rules against publicly accessible signals: HTTP response codes, SSL/TLS security, canonical URLs, robots.txt directives, XML sitemaps, metadata length, heading structure, paragraph extractability, and Schema.org JSON-LD validity. Foundational crawl blocks apply strict score ceilings. An optional AI layer explains verified findings in plain language, but never alters scores.",
  },
  {
    q: "What makes a website answer-ready for Answer Engine Optimization (AEO)?",
    a: "A website is more answer-ready when important topics use clear question-shaped headings and are followed by concise, self-contained answers with supporting context and semantic HTML. Rankly also measures answer proximity, visible FAQ structure, and FAQ schema consistency; its 40–60 word range is a scoring heuristic, not a universal search-engine requirement.",
  },
  {
    q: "Can Rankly guarantee AI citations or top search rankings?",
    a: "No tool can guarantee rankings or AI citations. Commercial AI engines (like ChatGPT, Gemini, and Perplexity) and search engines use dynamic algorithms, real-time embeddings, and proprietary ranking criteria. Rankly evaluates the objective technical, structural, and entity signals that make content crawlable, extractable, and discoverable.",
  },
  {
    q: "Do I need an account to run a website audit on Rankly?",
    a: "No. Your first public website audit is completely free without requiring an account or credit card. Creating a free registered account unlocks saved audit history in My Reports, additional scans, and shareable report links.",
  },
  {
    q: "How often can a domain be audited on Rankly?",
    a: "Each domain can receive one new public audit every 7 days. This domain cooldown prevents crawler abuse and ensures fair server capacity. Requesting an audit for a domain within its 7-day window instantly returns the existing verified report without re-crawling.",
  },
  {
    q: "How does Rankly inspect a website without tracking visitors?",
    a: "Rankly performs read-only server-side HTTP fetches of publicly declared assets: raw HTML, response headers, robots.txt, and sitemap.xml. No tracking scripts, browser cookies, or tracking pixels are ever injected into your website, and your end users are never monitored.",
  },
];
