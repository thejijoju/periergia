// Crawler user-agents shared by middleware.ts (403 on page routes) and
// generationGuard.ts (no paid generation from the content API).
//
// Named crawlers: AI-training bots, SEO scrapers, raw HTTP libraries, and every
// Meta/Facebook crawler (meta-webindexer, facebookexternalhit, … — Meta's
// AS32934 crawled the site hard in Nov 2026). Search engines (Googlebot,
// Bingbot, DuckDuckBot, Applebot) and the AI search/assistant fetchers that cite
// and link pages (OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-SearchBot,
// Claude-User) are deliberately absent — they send readers.
export const BLOCKED_UA =
  /GPTBot|ClaudeBot|Claude-Web|anthropic-ai|CCBot|Bytespider|Amazonbot|Omgilibot|Omgili|Diffbot|ImagesiftBot|cohere-ai|YouBot|Meta-ExternalAgent|Meta-ExternalFetcher|Meta-WebIndexer|FacebookBot|facebookexternalhit|facebookcatalog|Timpibot|VelenPublicWebCrawler|Scrapy|AhrefsBot|SemrushBot|MJ12bot|DotBot|DataForSeoBot|BLEXBot|PetalBot|serpstatbot|ZoominfoBot|Seekr|SERankingBacklinksBot|ElevenlabsCrawler|RiverBot|Reflectionbot|python-requests|Go-http-client|node-fetch/i;

// Anything that identifies as automated at all. Too broad for page routes (it
// would catch Googlebot), but right for generation: no crawler, welcome or not,
// should spend Claude credit — they can still read articles already cached.
export const ANY_BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|curl\/|wget/i;
