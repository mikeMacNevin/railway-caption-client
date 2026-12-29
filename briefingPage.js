// Server-side rendering for the /briefing pages.
//
// The site is a client-rendered React app, so the HTML it ships is an empty
// shell - a crawler that doesn't run JavaScript (or runs it late) would see
// none of the briefing text, which is the one page of original content on the
// site. server.js uses this module to write the real briefing into the HTML it
// sends, so the text and its source links are in the page itself.
//
// Plain CommonJS on purpose (like seoMeta.js): it's required by the Node
// server, not bundled by React. The markup mirrors
// src/view/briefing/Briefing.js and uses the same class names, so the built
// stylesheet styles it before React takes over.

const { SITE_URL } = require('./src/seoMeta');

const API_URL = process.env.API_URL || process.env.REACT_APP_API_URL || '';
const CACHE_TTL_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 4000;
const cache = new Map(); // url -> { data, fetchedAt }

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Fetches JSON from the API with a short timeout and a small cache. Returns
// the last good copy if the API is down, or null if there has never been one -
// the page then just falls back to the normal client-rendered shell.
async function getJson(pathAndQuery, { ttlMs = CACHE_TTL_MS, timeoutMs = FETCH_TIMEOUT_MS } = {}) {
  if (!API_URL || typeof fetch !== 'function') return null;

  const url = `${API_URL.replace(/\/$/, '')}${pathAndQuery}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.fetchedAt < ttlMs) return hit.data;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return hit ? hit.data : null;
    const data = await response.json();
    cache.set(url, { data, fetchedAt: Date.now() });
    return data;
  } catch (err) {
    return hit ? hit.data : null;
  }
}

// `date` is 'YYYY-MM-DD' for an archive page, or undefined for the latest.
async function loadBriefing(date) {
  const [briefing, archive] = await Promise.all([
    getJson(date ? `/api/summary/${date}` : '/api/summary'),
    getJson('/api/summary/archive'),
  ]);
  if (!briefing || !Array.isArray(briefing.paragraphs)) return null;
  return { briefing, archive: (archive && archive.briefings) || [] };
}

function formatDate(isoDate) {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString('en-US', {
    timeZone: 'America/New_York',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

// Two links from one outlet get a number so they're distinguishable.
function sourceLabels(articles) {
  const totals = {};
  articles.forEach((a) => { totals[a.source] = (totals[a.source] || 0) + 1; });
  const seen = {};
  return articles.map((a) => {
    seen[a.source] = (seen[a.source] || 0) + 1;
    return totals[a.source] > 1 ? `${a.source} ${seen[a.source]}` : a.source;
  });
}

function renderBriefingHtml({ briefing, archive }) {
  const paragraphs = briefing.paragraphs.map((paragraph) => {
    const labels = sourceLabels(paragraph.articles);
    const links = paragraph.articles.map((article, i) =>
      `<a href="${escapeHtml(article.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(article.title)}">${escapeHtml(labels[i])}</a>`
    ).join('');
    const topic = paragraph.topic ? `<h2 class="briefing-topic">${escapeHtml(paragraph.topic)}</h2>` : '';
    return `<section class="briefing-paragraph">${topic}<p>${escapeHtml(paragraph.text)}</p>` +
      `<p class="briefing-sources"><span class="briefing-sources-label">Sources</span>${links}</p></section>`;
  }).join('');

  const earlier = archive.filter((item) => item.date !== briefing.date).slice(0, 7);
  const archiveHtml = earlier.length === 0 ? '' :
    `<nav class="briefing-archive" aria-label="Earlier briefings"><h3>Earlier briefings</h3><ul>` +
    earlier.map((item) =>
      `<li><a href="/briefing/${escapeHtml(item.date)}"><span class="briefing-archive-date">${escapeHtml(formatDate(item.date))}</span>` +
      `<span class="briefing-archive-headline">${escapeHtml(item.headline)}</span></a></li>`
    ).join('') + `</ul><a class="briefing-archive-all" href="/briefing/archive">All briefings</a></nav>`;

  return `<div class="container briefing-container pt-1">` +
    `<div class="container-fluid px-0"><h2 class="current-page">Daily News Briefing</h2></div>` +
    `<article class="briefing">` +
    `<p class="briefing-meta">${escapeHtml(formatDate(briefing.date))} · Updated ${escapeHtml(formatTime(briefing.generatedAt))}</p>` +
    `<h1 class="briefing-headline">${escapeHtml(briefing.headline)}</h1>` +
    `<p class="briefing-dek">${escapeHtml(briefing.dek)}</p>` +
    paragraphs +
    `<p class="briefing-note">This briefing is written by AI from the ${escapeHtml(briefing.articleCount)} most relevant headlines currently on caption.news, weighted toward the front page and the newest stories. It can make mistakes — follow the source links for the full reporting.</p>` +
    `</article>` + archiveHtml + `</div>`;
}

// schema.org Article. `citation` lists the reporting the briefing is built
// from, which is exactly what makes this page more than a link list.
function renderJsonLd(briefing, canonicalUrl) {
  const citations = [...new Set(briefing.paragraphs.flatMap((p) => p.articles.map((a) => a.url)))];
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: briefing.headline,
    description: briefing.dek,
    datePublished: new Date(briefing.generatedAt).toISOString(),
    dateModified: new Date(briefing.generatedAt).toISOString(),
    mainEntityOfPage: canonicalUrl,
    author: { '@type': 'Organization', name: 'caption.news', url: SITE_URL },
    publisher: { '@type': 'Organization', name: 'caption.news', url: SITE_URL },
    citation: citations,
  }).replace(/</g, '\\u003c');
}

// `<` is escaped so nothing in the data can close the surrounding <script>
// tag. U+2028/2029 are valid in JSON but were line terminators in JS before
// ES2019 - strip them rather than depend on the engine.
function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .split(String.fromCharCode(0x2028)).join('')
    .split(String.fromCharCode(0x2029)).join('');
}

// Data the React page starts from, so it doesn't refetch and flash empty
// after the server-rendered copy is replaced.
function renderPreload(path, payload) {
  return `<script>window.__BRIEFING__=${safeJson({ path, ...payload })};</script>`;
}

// /briefing/archive: every briefing, newest first, so each dated page is
// linked from somewhere crawlers can reach - not only the sitemap.
async function loadArchive() {
  const archive = await getJson('/api/summary/archive');
  return archive && Array.isArray(archive.briefings) ? archive.briefings : null;
}

function renderArchiveHtml(briefings) {
  const items = briefings.length === 0
    ? `<p class="briefing-empty-note">No briefings yet — check back soon.</p>`
    : `<ul>` + briefings.map((item) =>
      `<li><a href="/briefing/${escapeHtml(item.date)}"><span class="briefing-archive-date">${escapeHtml(formatDate(item.date))}</span>` +
      `<span class="briefing-archive-headline">${escapeHtml(item.headline)}</span></a></li>`
    ).join('') + `</ul>`;

  return `<div class="container briefing-container pt-1">` +
    `<div class="container-fluid px-0"><h2 class="current-page">Briefing Archive</h2></div>` +
    `<nav class="briefing-archive briefing-archive-full" aria-label="All briefings">${items}</nav>` +
    `<p class="briefing-archive-back"><a href="/briefing">Today’s briefing</a></p></div>`;
}

function renderArchivePreload(briefings) {
  return `<script>window.__BRIEFING_ARCHIVE__=${safeJson(briefings)};</script>`;
}

// RSS 2.0 feed of the latest briefings, full text included so a reader or
// newsletter tool can show them without a click-through.
//
// Also shaped to Flipboard's RSS guidelines (about.flipboard.com/rss-guidelines):
// 20+ items, an author (dc:creator), a distinct image per item (enclosure -
// each day's share image, 1200x630) and a 300+ character excerpt.
const FEED_ITEMS = 30;
const FEED_AUTHOR = 'caption.news';

// The dek alone is ~150 characters; adding the opening paragraph gives feed
// readers a fuller excerpt.
function feedExcerpt(briefing) {
  const opening = briefing.paragraphs[0] && briefing.paragraphs[0].text;
  return opening ? `${briefing.dek} ${opening}` : briefing.dek;
}

async function buildFeed() {
  const archive = await getJson('/api/summary/archive');
  const dates = ((archive && archive.briefings) || []).slice(0, FEED_ITEMS).map((item) => item.date);
  const briefings = (await Promise.all(dates.map((date) => getJson(`/api/summary/${date}`))))
    .filter((briefing) => briefing && Array.isArray(briefing.paragraphs));
  if (briefings.length === 0) return null;

  const items = briefings.map((briefing) => {
    const url = `${SITE_URL}/briefing/${briefing.date}`;
    const body = briefing.paragraphs.map((paragraph) => {
      const sources = paragraph.articles
        .map((article) => `<a href="${escapeHtml(article.url)}">${escapeHtml(article.source)}</a>`)
        .join(', ');
      const topic = paragraph.topic ? `<h3>${escapeHtml(paragraph.topic)}</h3>` : '';
      return `${topic}<p>${escapeHtml(paragraph.text)}</p><p><small>Sources: ${sources}</small></p>`;
    }).join('');
    return `    <item>
      <title>${escapeHtml(briefing.headline)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${new Date(briefing.generatedAt).toUTCString()}</pubDate>
      <description>${escapeHtml(feedExcerpt(briefing))}</description>
      <dc:creator>${FEED_AUTHOR}</dc:creator>
      <enclosure url="${SITE_URL}/og/briefing/${briefing.date}.png" type="image/png" length="0" />
      <content:encoded><![CDATA[${body}]]></content:encoded>
    </item>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>caption.news Daily News Briefing</title>
    <link>${SITE_URL}/briefing/archive</link>
    <atom:link href="${SITE_URL}/briefing/feed.xml" rel="self" type="application/rss+xml" />
    <description>A short written overview of the day’s top news, summarized by AI from the day’s headlines, with links to the original reporting.</description>
    <language>en-us</language>
    <lastBuildDate>${new Date(briefings[0].generatedAt).toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

// Adds each dated briefing to the sitemap so search engines can find the
// archive pages. Falls back to the plain static sitemap if the API is down.
async function buildSitemap(baseXml) {
  const archive = (await getJson('/api/summary/archive')) || {};
  const entries = (archive.briefings || []).map((item) =>
    `  <url>\n    <loc>${SITE_URL}/briefing/${escapeHtml(item.date)}</loc>\n    <changefreq>never</changefreq>\n    <priority>0.6</priority>\n  </url>\n`
  ).join('');
  return baseXml.replace('</urlset>', `${entries}</urlset>`);
}

module.exports = {
  loadBriefing, renderBriefingHtml, renderJsonLd, renderPreload,
  loadArchive, renderArchiveHtml, renderArchivePreload,
  buildFeed, buildSitemap, escapeHtml, getJson, safeJson,
};
