// Picks the biggest story on a page that outlets on both sides of politics
// are running, and one headline from each, for the "Same story, different
// headlines" box (src/view/SameStory.js).
//
// Plain CommonJS for the same reason as seoMeta.js: the React app and
// server.js (through categoryPage.js) both use it, so the box is the same
// before and after React takes over.
//
// It works only from the headlines the page already has. There's no model
// call and no extra request.

// Pages that get the box, and which of their outlets sit on either side.
// This is only used to make sure the box shows a real contrast. It's never
// displayed: readers see the outlet's name, not a rating. Outlets that aren't
// listed count as neither. Names must match newsSites.js in the server repo.
const SIDES = {
  politics: {
    left: ['Daily Kos', 'HuffPost', 'Mother Jones', 'Vox'],
    right: ['Breitbart', 'Epoch Times', 'Washington Examiner'],
  },
};

// Below this many outlets it isn't "the story of the day", so no box.
const MIN_OUTLETS = 4;
const MAX_HEADLINES = 6;

const STOPWORDS = new Set((
  'the and for with that this from will has have had are was were its his her their after over into about than ' +
  'how why what who when where which while says said say new not but can could would should more most just out ' +
  'your you they them our here now may all one two three get gets live news amid against before being been did ' +
  'does don won didn isn off back still even ever some any other first last next year day week time watch video ' +
  'photo opinion analysis exclusive report update know need make take want look call tell show going really ' +
  // In so many politics headlines that sharing one says nothing about
  // whether two of them are the same story.
  'trump donald president presidential white house senate congress congressional lawmaker republican democrat ' +
  'democratic gop maga administration american america americans states state united government official ' +
  'political politics washington federal bill law vote'
).split(' '));

// "Cuba's" and "Cuba", "strikes" and "strike" are the same word here.
function words(title) {
  const found = new Set();
  const plain = title.toLowerCase().replace(/[’']s\b/g, '').replace(/[^a-z0-9\s]/g, ' ');
  for (let word of plain.split(/\s+/)) {
    if (word.length > 4 && word.endsWith('s') && !word.endsWith('ss')) word = word.slice(0, -1);
    if (word.length < 3 || /^\d+$/.test(word) || STOPWORDS.has(word)) continue;
    found.add(word);
  }
  return found;
}

function outletCount(items) {
  return new Set(items.map((item) => item.article.source)).size;
}

// Every word that at least `min` outlets use, with the headlines using it.
function commonWords(items, min) {
  const byWord = new Map();
  for (const item of items) {
    for (const word of item.words) {
      if (!byWord.has(word)) byWord.set(word, []);
      byWord.get(word).push(item);
    }
  }
  return [...byWord].filter(([, using]) => outletCount(using) >= min);
}

// A story is one word many outlets share ("Cuba"), narrowed to headlines that
// also use another word that recurs alongside it ("strike", "attack"). One
// shared word alone would pull in anything else about the same subject.
function storyAround(word, using) {
  const others = new Set(
    commonWords(using, 2).map(([other]) => other).filter((other) => other !== word)
  );
  return using
    .map((item) => ({ ...item, matches: [...item.words].filter((w) => others.has(w)).length }))
    .filter((item) => item.matches > 0);
}

// The newest headline that's clearly about the story: one sharing two or more
// of its other words beats one sharing a single word, and past that the newest
// wins. Otherwise a headline from before the story moved on could be picked.
function better(a, b) {
  const clear = (item) => Math.min(item.matches, 2);
  return clear(b) - clear(a) || (a.article.created_at < b.article.created_at ? 1 : -1);
}

function bestPerOutlet(story) {
  const best = new Map();
  for (const item of story) {
    const current = best.get(item.article.source);
    if (!current || better(item, current) < 0) best.set(item.article.source, item);
  }
  return [...best.values()].sort(better).map((item) => item.article);
}

// Returns { articles, outlets } or null when no story qualifies. `outlets` is
// how many are covering it, which can be more than the headlines shown.
function findSameStory(page, articles) {
  const sides = SIDES[page];
  if (!sides) return null;

  const items = articles.map((article) => ({ article, words: words(article.title) }));
  let top = null;
  for (const [word, using] of commonWords(items, MIN_OUTLETS)) {
    const story = storyAround(word, using);
    const picks = bestPerOutlet(story);
    if (picks.length < MIN_OUTLETS) continue;

    const left = picks.filter((article) => sides.left.includes(article.source));
    const right = picks.filter((article) => sides.right.includes(article.source));
    if (left.length === 0 || right.length === 0) continue;

    if (!top || picks.length > top.outlets || (picks.length === top.outlets && story.length > top.size)) {
      top = { outlets: picks.length, size: story.length, picks, left, right };
    }
  }
  if (!top) return null;

  // Deal from each group in turn, so neighbours differ and neither side can
  // fill the box.
  const rest = top.picks.filter((article) => !top.left.includes(article) && !top.right.includes(article));
  const groups = [top.left, top.right, rest];
  const dealt = [];
  for (let i = 0; dealt.length < MAX_HEADLINES && i < top.picks.length; i++) {
    for (const group of groups) {
      if (group[i] && dealt.length < MAX_HEADLINES) dealt.push(group[i]);
    }
  }
  return { articles: dealt, outlets: top.outlets };
}

module.exports = { findSameStory };
