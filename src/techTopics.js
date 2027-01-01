// Sorts the Tech page's headlines into topics by the words they use, for the
// constellation at the top of the page (src/view/tech/).
//
// Plain CommonJS because categoryPage.js uses it on the server too. There's no
// model call. A headline can have several topics, or none.

// To add a topic, add a line. Order doesn't matter.
const TOPICS = [
  ['AI', /\bAI\b|ChatGPT|OpenAI|Anthropic|Claude|Gemini|chatbot|\bLLMs?\b|neocloud/],
  ['Apple', /\bApple\b|iPhone|iPad|\biOS\b|\bMacs?\b|MacBook|AirPods|Vision Pro/],
  ['Phones', /iPhone|smartphone|\bphones?\b|Galaxy (S|Z|A)\d*|\bPixel \d|Android/i],
  ['CES', /\bCES\b/],
  ['Chips & parts', /Nvidia|\bGPUs?\b|graphics card|\bSSDs?\b|\bchips?\b|\bRTX\b|V?RAM\b|\bIntel\b|\bAMD\b|processor/],
  ['Security', /hack(s|ed|ers?)?\b|breach|cyberattack|privacy|listening to you|malware|spyware|ransomware|password/i],
  ['Startups', /startup|unicorn|investor|\bventures?\b|\bfunded\b|funding|valuation|\bIPO\b/i],
  ['Government', /Congress|government|\bFCC\b|\bFTC\b|\bban(s|ned)?\b|regulat|lawsuit|antitrust|\bMAHA\b|Senate/i],
  ['TV & audio', /\bTVs?\b|Netflix|HDMI|headphone|earbud|soundbar|open-back|speaker/i],
  ['PCs', /Windows|\bPCs?\b|Ethernet|laptop|Linux/],
  ['Gaming', /PlayStation|Xbox|Nintendo|\bGTA\b|console|gamers?\b|gaming|Steam Deck/i],
  ['Big Tech', /\bMeta\b|Google|Microsoft|Amazon|Big Tech|\bTesla\b|SpaceX/],
  ['Gadgets', /gadget|\bdrones?\b|3D Print|\bRing\b|smartwatch|wearable|smart home|robot/i],
  ['Reviews', /\breview(ed)?\b|tested|compare|hands-on/i],
];

const MIN_HEADLINES = 2; // current ones, for a topic to appear
const MAX_HEADLINES = 16; // in one topic, older ones included
const MIN_TOPICS = 3; // below this there's nothing worth drawing

// `articles` is what the page shows now. `week` is everything from the last 7
// days: it fills out topics that are in the news now, newest first, but never
// makes a topic appear by itself. Returns [] on a day with too few topics.
function findTopics(articles, week = []) {
  const shown = new Set(articles.map((article) => article.url));
  const older = week.filter((article) => !shown.has(article.url));
  const topics = TOPICS.map(([name, words]) => {
    const matches = (article) => words.test(article.title);
    const now = articles.filter(matches);
    const earlier = older.filter(matches).slice(0, Math.max(0, MAX_HEADLINES - now.length));
    return { name, current: now.length, articles: [...now, ...earlier].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)) };
  })
    .filter((topic) => topic.current >= MIN_HEADLINES)
    .sort((a, b) => b.articles.length - a.articles.length);
  return topics.length >= MIN_TOPICS ? topics : [];
}

module.exports = { findTopics };
