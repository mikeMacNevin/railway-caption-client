// "Decoding" headlines on the Tech page: each one starts as scrambled
// characters and settles into words.
//
// The real text is there from the start and never moves or changes, so lines
// can't re-wrap and the page can't jump. Each letter is see-through until it
// settles, with a scrambled one sitting in its exact place. What the reader
// sees settle is the real letter, so nothing shifts at the end either.

// How long a full-length headline takes. Turn this up for slower, down for faster.
const DECODE_SECONDS = 1;

const SWAP_MS = 55; // how often a letter that hasn't settled changes

// The letters that haven't settled, which TechPage.scss makes see-through with
// ::highlight(undecoded). Browsers without highlights (before 2023 or so)
// hide the whole line with .decoding instead, and show it all at the end.
const undecoded = window.Highlight && CSS.highlights ? new window.Highlight() : null;
if (undecoded) CSS.highlights.set('undecoded', undecoded);

const decoding = new WeakSet();

// Scrambles the text at the start of `el`. The letters are placed inside
// `host`, which needs position: relative. Nothing settles until `holdUntil`
// (a performance.now() time), for rows that are still moving into place.
export function decodeText(el, host = el, holdUntil = 0) {
  const text = el.firstChild;
  if (!text || text.nodeType !== Node.TEXT_NODE || decoding.has(el)) return;
  const str = text.data;
  const pool = `${str.replace(/\s/g, '')}0123456789#%&<>/`;
  const pick = () => pool[Math.floor(Math.random() * pool.length)];
  const base = host.getBoundingClientRect();
  const css = getComputedStyle(el);

  const layer = document.createElement('div');
  layer.className = 'decode-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.font = css.font;
  layer.style.color = css.color;

  // Left to right, with a little randomness so it doesn't look like a wipe.
  const total = DECODE_SECONDS * 1000;
  const perLetter = (total * 0.7) / Math.max(str.length, 30);
  const letters = [];
  for (let i = 0; i < str.length; i++) {
    if (/\s/.test(str[i])) continue;
    const range = document.createRange();
    range.setStart(text, i);
    range.setEnd(text, i + 1);
    const r = range.getBoundingClientRect();
    if (!r.width) continue;
    const span = document.createElement('span');
    span.style.cssText = `left:${r.left - base.left}px;top:${r.top - base.top}px;width:${r.width}px;height:${r.height}px;line-height:${r.height}px`;
    span.textContent = pick();
    layer.append(span);
    letters.push({ span, range, real: str[i], at: total * (0.11 + Math.random() * 0.19) + i * perLetter });
  }
  if (letters.length === 0) return;
  host.append(layer);
  decoding.add(el);
  if (undecoded) letters.forEach(({ range }) => undecoded.add(range));
  else el.classList.add('decoding');

  let swapped = performance.now();
  const start = Math.max(swapped, holdUntil);
  const step = (now) => {
    const swap = now - swapped > SWAP_MS;
    if (swap) swapped = now;
    let left = 0;
    for (const letter of letters) {
      if (letter.done) continue;
      if (now - start >= letter.at) {
        letter.done = true;
        if (undecoded) {
          undecoded.delete(letter.range);
          letter.span.remove();
        } else {
          letter.span.textContent = letter.real;
          letter.span.className = 'settled';
        }
      } else {
        left++;
        if (swap) letter.span.textContent = pick();
      }
    }
    if (left > 0) {
      requestAnimationFrame(step);
    } else {
      layer.remove();
      decoding.delete(el);
      el.classList.remove('decoding');
    }
  };
  requestAnimationFrame(step);
}

// Decodes every headline inside `root` once, as it comes into view. Returns a
// function that stops watching.
export function decodeHeadlines(root, holdUntil) {
  // Don't play it behind the phone's fixed bottom bar (BottomNavbar.js).
  const covered = window.matchMedia('(max-width: 767px)').matches ? 124 : 20;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      decodeText(entry.target.querySelector('.headline-text'), entry.target, holdUntil);
    }
  }, { rootMargin: `0px 0px -${covered}px 0px` });
  root.querySelectorAll('.headline-item').forEach((row) => observer.observe(row));
  return () => observer.disconnect();
}
