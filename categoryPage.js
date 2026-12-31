// Server-side rendering for the Front Page and the category pages (/celebs,
// /sports, ...).
//
// Same idea as briefingPage.js: the React app ships an empty shell, so
// without this a crawler's first look at a category page finds no text at
// all. Google was declining to index them ("Crawled - currently not
// indexed"). This writes the day's category overview and the headline list
// into the HTML itself, and leaves both in window globals so the React app's
// first render starts from them instead of blanking the page to refetch.
//
// The markup mirrors src/view/CategoryOverview.js and
// src/view/headlines/Headline.js and uses their class names, so the built
// stylesheet styles it before React takes over.

const { PAGE_META } = require('./src/seoMeta');
const { findSameStory } = require('./src/sameStory');
const { splitHeadline } = require('./src/splitHeadline');
const { getJson, escapeHtml, safeJson } = require('./briefingPage');

// Keep in step with LABELS in src/view/CategoryOverview.js.
const LABELS = {
  politics: 'politics',
  finance: 'finance',
  world: 'world',
  sports: 'sports',
  tech: 'tech',
  celebs: 'celebrity',
  movies: 'movie',
  tv: 'TV',
  videogames: 'video game',
  travel: 'travel',
  health: 'health',
  science: 'science',
};

// The Front Page shows the site-wide daily briefing where a category page
// shows its own overview, as in CategoryOverview.js.
const HOME = 'home';

// The Front Page is re-scraped every 10 minutes, so its copy is kept only
// briefly. It also gives up on a slow API sooner: better to send the plain
// shell than hold up the site's main page.
const HOME_FETCH = { ttlMs: 60 * 1000, timeoutMs: 1500 };

const CATEGORY_ROUTE_RE = /^\/([a-z]+)\/?$/;

function categoryForPath(requestPath) {
  if (requestPath === '/') return HOME;
  const match = requestPath.match(CATEGORY_ROUTE_RE);
  return match && LABELS[match[1]] ? match[1] : null;
}

// Returns null if neither the overview nor the headlines could be loaded -
// the route is then served as the plain shell, exactly as before.
async function loadCategory(page) {
  const options = page === HOME ? HOME_FETCH : undefined;
  const [overview, articlesResponse] = await Promise.all([
    getJson(page === HOME ? '/api/summary' : `/api/summary/category/${page}`, options),
    getJson(`/api/articles/${page}`, options),
  ]);
  const articles = (articlesResponse && articlesResponse.articles) || [];
  const hasOverview = overview && Array.isArray(overview.paragraphs);
  if (!hasOverview && articles.length === 0) return null;
  return { page, overview: hasOverview ? { ...overview, page } : null, articles };
}

function formatDate(isoDate) {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function renderOverview(page, overview) {
  const paragraphs = overview.paragraphs.map((paragraph) => {
    const sources = paragraph.articles
      .map((a) => `<a href="${escapeHtml(a.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(a.source)}</a>`)
      .join(', ');
    const topic = paragraph.topic ? `<h3 class="category-overview-topic">${escapeHtml(paragraph.topic)}</h3>` : '';
    return `<div class="category-overview-paragraph">${topic}<p>${escapeHtml(paragraph.text)}</p>` +
      `<p class="category-overview-sources">Sources: ${sources}</p></div>`;
  }).join('');

  const kicker = page === HOME ? 'Today&#39;s briefing' : `The day in ${escapeHtml(LABELS[page])} news`;
  const more = page === HOME ? '<a class="category-overview-more" href="/briefing">Open the full briefing</a>' : '';

  return `<section class="category-overview server-rendered" aria-label="${kicker}">` +
    `<p class="category-overview-kicker">${kicker} · ${formatDate(overview.date)}</p>` +
    `<h2 class="category-overview-headline">${escapeHtml(overview.headline)}</h2>` +
    `<div class="category-overview-body" id="category-overview-body">${paragraphs}${more}</div>` +
    // Inert until React takes over - it's there so the first paint looks the
    // same as the live page. CategoryOverview.scss uses .server-rendered to
    // collapse this below desktop and leave it open on desktop.
    `<button type="button" class="category-overview-toggle" aria-expanded="false" aria-controls="category-overview-body">Read more</button></section>`;
}

function renderHeadline(article) {
  const { shown, rest } = splitHeadline(article.title);
  const title = escapeHtml(shown) + (rest ? `<span class="headline-rest">${escapeHtml(rest)}</span>` : '');
  return `<div class="headline-item">` +
    `<a href="${escapeHtml(article.url)}" class="headline-text text-decoration-none" target="_blank" rel="noopener noreferrer">${title}</a> ` +
    `<span class="source-badge">` +
    (article.site_icon_url ? `<img src="${escapeHtml(article.site_icon_url)}" alt="" aria-hidden="true" class="source-icon" loading="lazy">` : '') +
    `<a href="${escapeHtml(article.website || '')}" class="source-name text-decoration-none" target="_blank" rel="noopener noreferrer">${escapeHtml(article.source)}</a>` +
    `</span></div>`;
}

// Mirrors src/view/SameStory.js.
function renderSameStory(story) {
  if (!story) return '';
  return `<section class="same-story" aria-labelledby="same-story-title">` +
    `<div class="same-story-heading"><h3 id="same-story-title">Same story, different headlines</h3>` +
    `<p>${story.outlets} politics outlets are on this one</p></div>` +
    `<div class="same-story-headlines">${story.articles.map(renderHeadline).join('')}</div></section>`;
}

function renderCategoryHtml({ page, overview, articles }) {
  // No heading on the Front Page, as in Home.js.
  const title = page === HOME ? '' : (PAGE_META[page] || {}).title || '';
  const sameStory = findSameStory(page, articles);
  const listed = sameStory ? articles.filter((article) => !sameStory.articles.includes(article)) : articles;
  return `<div class="container home-container pt-1">` +
    (title ? `<div class="container-fluid px-0"><h2 class="current-page">${escapeHtml(title)}</h2></div>` : '') +
    renderSameStory(sameStory) +
    `<div class="summary-layout">` +
    (overview ? renderOverview(page, overview) : '') +
    `<div class="headline-feed">${listed.map(renderHeadline).join('')}</div></div></div>`;
}

function renderCategoryPreload({ page, overview, articles }) {
  return `<script>window.__CATEGORY_OVERVIEW__=${safeJson(overview)};` +
    `window.__CATEGORY_ARTICLES__=${safeJson({ page, articles })};</script>`;
}

module.exports = { categoryForPath, loadCategory, renderCategoryHtml, renderCategoryPreload };
