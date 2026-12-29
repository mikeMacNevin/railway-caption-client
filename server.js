// Lightweight production server for the client.
//
// Serves the static CRA build like `serve -s build` did, but additionally
// rewrites the <head> SEO block (title/description/OG/Twitter/canonical) in
// index.html per-route before sending it. This exists because CRA is a pure
// client-side-rendered app: the raw HTML it ships has no per-page meta, and
// most link-unfurlers (Facebook, X/Twitter, Slack, Discord, iMessage) never
// execute JavaScript, so they only ever see the raw HTML. Googlebot does
// execute JS eventually, but only after a slower second-pass render queue.
//
// This is intentionally NOT a full SSR/Next.js migration - it doesn't
// render any React, it just fixes what crawlers and previews see in <head>
// for each route, using the same PAGE_META that react-helmet-async uses
// client-side (see src/seoMeta.js) so the two can't drift apart.

const express = require('express');
const path = require('path');
const fs = require('fs');
const { PAGE_META, SITE_URL, DEFAULT_IMAGE } = require('./src/seoMeta');
const briefingPage = require('./briefingPage');
const categoryPage = require('./categoryPage');
const { renderBriefingImage } = require('./ogImage');

const app = express();
const port = process.env.PORT || 3000;

// caption.news -> www.caption.news, so every page has one address. Only the
// bare apex host is redirected; localhost and the *.up.railway.app domain
// are left alone.
const CANONICAL_HOST = new URL(SITE_URL).hostname;
const APEX_HOST = CANONICAL_HOST.replace(/^www\./, '');
app.use((req, res, next) => {
  const host = String(req.headers.host || '').split(':')[0].toLowerCase();
  if (host === APEX_HOST && host !== CANONICAL_HOST) {
    return res.redirect(301, `${SITE_URL}${req.originalUrl}`);
  }
  next();
});
const buildDir = path.join(__dirname, 'build');

// Read the built index.html once at startup and keep it in memory - it
// doesn't change while the server is running.
const indexTemplate = fs.readFileSync(path.join(buildDir, 'index.html'), 'utf8');

// HTML comments get stripped by CRA's build minifier, so we can't rely on a
// comment marker surviving into build/index.html - match the default
// <title> + description <meta> pair itself instead (see public/index.html).
const SEO_BLOCK_RE = /<title>[\s\S]*?<\/title>\s*<meta\s+name="description"\s+content="[^"]*"\s*\/?>/;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSeoBlock(meta, canonicalUrl, { ogType = 'website', extraHead = '', image = DEFAULT_IMAGE } = {}) {
  const title = `${meta.title} | caption.news`;
  const description = escapeHtml(meta.description);
  const safeTitle = escapeHtml(title);

  return `<title>${safeTitle}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${canonicalUrl}" />
    <link rel="alternate" type="application/rss+xml" title="caption.news Daily News Briefing" href="${SITE_URL}/briefing/feed.xml" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${canonicalUrl}" />
    <meta property="og:type" content="${ogType}" />
    <meta property="og:site_name" content="caption.news" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />${extraHead}`;
}

let warnedNoMatch = false;

function renderHtmlForPath(requestPath) {
  const slug = requestPath.split('/').filter(Boolean)[0] || 'home';
  const meta = PAGE_META[slug] || PAGE_META.home;
  const canonicalUrl = `${SITE_URL}${requestPath === '/' ? '' : requestPath}`;

  if (!SEO_BLOCK_RE.test(indexTemplate) && !warnedNoMatch) {
    warnedNoMatch = true;
    console.warn(
      'server.js: SEO_BLOCK_RE did not match build/index.html - falling back to default meta for every route. ' +
      'Check that <title> is immediately followed by the description <meta> tag (see public/index.html).'
    );
  }

  return indexTemplate.replace(SEO_BLOCK_RE, renderSeoBlock(meta, canonicalUrl));
}

// /briefing and /briefing/YYYY-MM-DD. Unlike every other route these have
// real content to hand crawlers, so the briefing text goes into the HTML
// itself (see briefingPage.js), along with per-briefing title/description/
// structured data. If the API is unreachable this returns null and the route
// is served exactly like any other - the client-rendered page still works.
const BRIEFING_ROUTE_RE = /^\/briefing(?:\/(\d{4}-\d{2}-\d{2}))?\/?$/;

async function renderBriefingHtmlForPath(requestPath) {
  const match = requestPath.match(BRIEFING_ROUTE_RE);
  if (!match) return null;

  const loaded = await briefingPage.loadBriefing(match[1]);
  if (!loaded) return null;

  const { briefing } = loaded;
  const routePath = match[1] ? `/briefing/${match[1]}` : '/briefing';
  // /briefing is "whatever is latest today", which is the same text as the
  // dated page - point search engines at the dated URL so they index one copy.
  const canonicalUrl = `${SITE_URL}/briefing/${briefing.date}`;
  const seo = renderSeoBlock(
    { title: briefing.headline, description: briefing.dek },
    canonicalUrl,
    {
      ogType: 'article',
      image: `${SITE_URL}/og/briefing/${briefing.date}.png`,
      extraHead: `\n    <script type="application/ld+json">${briefingPage.renderJsonLd(briefing, canonicalUrl)}</script>` +
        `\n    ${briefingPage.renderPreload(routePath, loaded)}`,
    }
  );

  return indexTemplate
    .replace(SEO_BLOCK_RE, () => seo)
    .replace('<div id="root"></div>', () => `<div id="root">${briefingPage.renderBriefingHtml(loaded)}</div>`);
}

// The Front Page, /celebs, /sports, ... - the day's briefing or category
// overview and the headline list go into the HTML (see categoryPage.js), with
// the usual per-page meta.
async function renderCategoryHtmlForPath(requestPath) {
  const page = categoryPage.categoryForPath(requestPath);
  if (!page) return null;

  const loaded = await categoryPage.loadCategory(page);
  if (!loaded) return null;

  const seo = renderSeoBlock(PAGE_META[page], page === 'home' ? SITE_URL : `${SITE_URL}/${page}`, {
    extraHead: `\n    ${categoryPage.renderCategoryPreload(loaded)}`,
  });
  return indexTemplate
    .replace(SEO_BLOCK_RE, () => seo)
    .replace('<div id="root"></div>', () => `<div id="root">${categoryPage.renderCategoryHtml(loaded)}</div>`);
}

const ARCHIVE_ROUTE_RE = /^\/briefing\/archive\/?$/;

async function renderArchiveHtmlForPath(requestPath) {
  if (!ARCHIVE_ROUTE_RE.test(requestPath)) return null;

  const briefings = await briefingPage.loadArchive();
  if (!briefings) return null;

  const seo = renderSeoBlock(
    PAGE_META.briefingArchive,
    `${SITE_URL}/briefing/archive`,
    { extraHead: `\n    ${briefingPage.renderArchivePreload(briefings)}` }
  );

  return indexTemplate
    .replace(SEO_BLOCK_RE, () => seo)
    .replace('<div id="root"></div>', () => `<div id="root">${briefingPage.renderArchiveHtml(briefings)}</div>`);
}

// The static sitemap plus one entry per dated briefing, so the archive pages
// are discoverable. Registered before express.static so it wins over the
// plain build/sitemap.xml.
let sitemapCache = { xml: null, builtAt: 0 };
app.get('/sitemap.xml', async (req, res) => {
  try {
    if (!sitemapCache.xml || Date.now() - sitemapCache.builtAt > 60 * 60 * 1000) {
      const base = fs.readFileSync(path.join(buildDir, 'sitemap.xml'), 'utf8');
      sitemapCache = { xml: await briefingPage.buildSitemap(base), builtAt: Date.now() };
    }
    res.set('Content-Type', 'application/xml').send(sitemapCache.xml);
  } catch (err) {
    console.error('sitemap.xml failed:', err.message);
    res.sendFile(path.join(buildDir, 'sitemap.xml'));
  }
});

// Share image for a dated briefing, used as og:image / twitter:image.
app.get('/og/briefing/:date.png', async (req, res) => {
  const { date } = req.params;
  try {
    const loaded = /^\d{4}-\d{2}-\d{2}$/.test(date) ? await briefingPage.loadBriefing(date) : null;
    if (!loaded) return res.status(404).send('Not found');
    const png = renderBriefingImage(loaded.briefing);
    res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' }).send(png);
  } catch (err) {
    console.error('og image failed:', err.message);
    res.redirect(302, DEFAULT_IMAGE);
  }
});

// RSS feed of the latest briefings.
let feedCache = { xml: null, builtAt: 0 };
app.get('/briefing/feed.xml', async (req, res) => {
  try {
    if (!feedCache.xml || Date.now() - feedCache.builtAt > 10 * 60 * 1000) {
      const xml = await briefingPage.buildFeed();
      if (!xml) return res.status(404).send('No briefings yet');
      feedCache = { xml, builtAt: Date.now() };
    }
    res.set('Content-Type', 'application/rss+xml; charset=utf-8').send(feedCache.xml);
  } catch (err) {
    console.error('feed.xml failed:', err.message);
    res.status(500).send('Feed unavailable');
  }
});

// Serve real static assets (JS/CSS/images/manifest/etc). index:false stops
// this from auto-serving build/index.html for "/" so our route below - which
// injects per-page meta - handles every HTML request instead.
app.use(express.static(buildDir, { index: false }));

// Everything else is a client-side (React Router) route - hand back
// index.html with the right <head> for that route, and let the browser's
// React app take over routing from there.
app.get('*', async (req, res) => {
  res.set('Content-Type', 'text/html');
  try {
    const archiveHtml = await renderArchiveHtmlForPath(req.path);
    if (archiveHtml) return res.send(archiveHtml);
    const briefingHtml = await renderBriefingHtmlForPath(req.path);
    if (briefingHtml) return res.send(briefingHtml);
    const categoryHtml = await renderCategoryHtmlForPath(req.path);
    if (categoryHtml) return res.send(categoryHtml);
  } catch (err) {
    // Never let a problem rendering the briefing or a category page take the
    // page down - fall through to the normal shell.
    console.error('page render failed:', err.message);
  }
  res.send(renderHtmlForPath(req.path));
});

app.listen(port, () => {
  console.log(`Client server (with per-route SEO head) running on port ${port}`);
});
