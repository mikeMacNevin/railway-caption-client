// Remembers, in this browser only, the newest headline a reader had been
// shown on each page, so the next visit can mark what's been added since.
// Nothing is sent anywhere.
//
// It compares headlines' own created_at times and never the reader's clock:
// the API caches each page for a few minutes, so a headline can be dated
// before someone's last visit and still not have been on the page they saw.

const STORAGE_KEY = 'caption-news-last-visit';

// Coming back within this long is still the same visit, so a reload or a look
// at another section doesn't clear the marks.
const NEW_VISIT_AFTER_MS = 30 * 60 * 1000;

function readAll() {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return all && typeof all === 'object' ? all : {};
  } catch (e) {
    return {};
  }
}

export function visitEnded(page) {
  const record = readAll()[page];
  return Boolean(record) && Date.now() - record.at > NEW_VISIT_AFTER_MS;
}

// The visit to compare against, as { seen, at }: the newest headline shown by
// then and when it ended. Null on a reader's first visit.
export function previousVisit(page) {
  const record = readAll()[page];
  if (!record || !record.seen) return null;
  if (visitEnded(page)) return { seen: record.seen, at: record.at };
  return record.previous || null;
}

// Call while the page is being read, with the headlines it shows.
export function recordVisit(page, articles, previous) {
  const all = readAll();
  const record = all[page];
  const seen = articles.reduce(
    (newest, article) => (article.created_at > newest ? article.created_at : newest),
    (record && record.seen) || ''
  );
  if (!seen) return;
  all[page] = { seen, at: Date.now(), previous };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch (e) {
    // Private browsing / storage disabled - there are just no marks.
  }
}
