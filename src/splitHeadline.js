// Splits a long headline where phones cut it off. Headline.scss hides `rest`
// on phones and puts an ellipsis there instead. The full text stays in the
// page, so wider screens and crawlers still get all of it.
//
// Plain CommonJS because categoryPage.js uses it on the server too.

const PHONE_LIMIT = 100;

// Returns { shown, rest }. `rest` is empty when the headline fits.
function splitHeadline(title) {
  if (title.length <= PHONE_LIMIT) return { shown: title, rest: '' };

  // Cut between words, unless the last one is so long that would lose a lot.
  let end = PHONE_LIMIT;
  const inWord = (i) => /[^\s.,;:!?…]/.test(title[i]);
  if (inWord(end) && inWord(end - 1)) {
    const space = title.lastIndexOf(' ', end);
    if (space > PHONE_LIMIT / 2) end = space;
  }

  // No space, comma or dots left hanging before the ellipsis.
  const shown = title.slice(0, end).replace(/[\s.,;:…–—-]+$/, '');
  return { shown, rest: title.slice(shown.length) };
}

module.exports = { splitHeadline };
