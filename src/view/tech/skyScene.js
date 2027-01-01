// Draws the Tech page's topic constellation (TopicSky.js) and handles turning
// and tapping it. No libraries: the 3D is a little maths on a 2D canvas, and
// topic names are ordinary HTML on top. It lives outside React because it
// changes on every frame.
//
// Big stars are topics, sized by how many headlines they have. Small stars are
// headlines, each joined to its topics, so a headline about two things links
// them. Stars from earlier in the week only come out for their own topic.

const TAU = Math.PI * 2;

// `found` is findTopics() (techTopics.js). `onTopic` gets a topic's name when
// its label is tapped, and `onStar` the article for a star, or null.
export function createSky({ sky, canvas, labels, keepClear, articles, found, grown, onTopic, onStar }) {
  const ctx = canvas.getContext('2d');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const { signal } = listeners;
  const topics = found.map((topic) => ({ ...topic }));
  let chosen = null, lit = null;

  // Same sky for the same headlines: random-looking numbers from a fixed seed.
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1e-3;

  // ---- where things sit ----
  // Topics start spread over a ball. Shared headlines pull them together and
  // everything else pushes apart.
  const pos = topics.map((_, i) => {
    const y = 1 - (2 * (i + 0.5)) / topics.length, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
  const shared = (a, b) => a.articles.some((article) => b.articles.includes(article));
  for (let n = 0; n < 160; n++) {
    topics.forEach((a, i) => topics.forEach((b, j) => {
      if (i === j) return;
      const d = dist(pos[i], pos[j]);
      const f = (shared(a, b) ? 0.012 * (d - 0.75) : 0) - 0.01 / (d * d);
      for (let k = 0; k < 3; k++) pos[i][k] += ((pos[j][k] - pos[i][k]) / d) * f;
    }));
    pos.forEach((p) => { const l = Math.hypot(...p); for (let k = 0; k < 3; k++) p[k] *= 1 + (1 - l) * 0.2; });
  }
  topics.forEach((t, i) => { t.p = [pos[i][0], pos[i][1] * 0.8, pos[i][2]]; t.size = Math.sqrt(t.current); });

  const near = (c, r) => {
    const z = rnd() * 2 - 1, a = rnd() * TAU, s = Math.sqrt(1 - z * z);
    return [c[0] + Math.cos(a) * s * r, c[1] + z * r * 0.8, c[2] + Math.sin(a) * s * r];
  };
  const all = [...new Set([...articles, ...topics.flatMap((t) => t.articles)])];
  const stars = all.map((article) => {
    const old = !articles.includes(article);
    const mine = topics.filter((t) => t.articles.includes(article));
    const mid = [0, 1, 2].map((k) => mine.reduce((sum, t) => sum + t.p[k], 0) / (mine.length || 1));
    const p = mine.length ? near(mid, mine.length > 1 ? 0.14 : (old ? 0.36 : 0.24) + rnd() * 0.14) : near([0, 0, 0], 1.35);
    return { article, old, mine, p, beat: rnd(), show: 0 };
  });
  const dust = Array.from({ length: 260 }, () => ({ p: near([0, 0, 0], 2 + rnd() * 1.6), r: 0.4 + rnd() * 0.9, beat: rnd() * TAU }));

  // A soft glow drawn once and stamped many times, which is far cheaper than blurring.
  const glow = (rgb) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.12, `rgba(${rgb},.75)`);
    g.addColorStop(0.35, `rgba(${rgb},.2)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return c;
  };
  const BLUE = glow('89,165,216'), PALE = glow('170,224,250'), WHITE = glow('255,255,255');

  // ---- names ----
  const pickLabel = (name) => { if (!moved) onTopic(name); }; // not at the end of a drag
  labels.replaceChildren();
  for (const t of topics) {
    const b = document.createElement('button');
    b.type = 'button';
    b.tabIndex = -1; // the chips are the same buttons, for keyboards and screen readers
    b.textContent = t.name;
    const n = document.createElement('small');
    n.textContent = t.articles.length;
    b.append(n);
    b.style.fontSize = `${Math.min(21, 13 + t.size * 2.3)}px`;
    b.addEventListener('click', () => pickLabel(t.name));
    labels.append(b);
    t.label = b;
    t.show = 0;
  }

  // ---- camera ----
  let W = 0, H = 0, dpr = 1, unitX = 0, unitY = 0, midY = 0;
  const cam = { yaw: 0.5, pitch: 0.18, zoom: 1, y: 0 };
  const goal = { yaw: 0.5, pitch: 0.18, zoom: 1, y: 0 };
  let spin = 0.1, born = grown || still.matches ? 9 : 0, clock = 0, last = 0, frame = 0, paused = false, visible = true, destroyed = false;
  const FAR = 3.4;

  function aim(t) {
    spin = 0;
    if (!t) { Object.assign(goal, { zoom: 1, y: 0, pitch: 0.18 }); return; }
    // Turn the short way round until the topic faces the front, and centre it.
    const want = Math.atan2(t.p[0], -t.p[2]);
    goal.yaw = cam.yaw + Math.atan2(Math.sin(want - cam.yaw), Math.cos(want - cam.yaw));
    Object.assign(goal, { pitch: 0, zoom: 1.5, y: t.p[1] });
  }

  let cy, sy, cp, sp;
  const project = (p) => {
    const grow = born >= 1.4 ? 1 : 1 - Math.pow(1 - born / 1.4, 4);
    const x = p[0] * cy + p[2] * sy, z0 = -p[0] * sy + p[2] * cy;
    const y0 = p[1] - cam.y, y = y0 * cp - z0 * sp, z = y0 * sp + z0 * cp;
    const s = FAR / (FAR + z * 1.15);
    return { x: W / 2 + x * grow * s * unitX * cam.zoom, y: midY + y * grow * s * unitY * cam.zoom, s, z };
  };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = sky.clientWidth;
    H = sky.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    unitY = H * 0.36;
    unitX = Math.min(W * (W < 600 ? 0.36 : 0.33), H * 1.05);
    midY = H * 0.52;
  }

  // ---- drawing ----
  const stamp = (img, p, r, a) => {
    if (a <= 0.01) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(img, p.x - r, p.y - r, r * 2, r * 2);
  };
  const depth = (p) => Math.max(0.16, Math.min(1, 0.62 - p.z * 0.48)); // 1 in front, faint behind

  function draw(dt) {
    cy = Math.cos(cam.yaw); sy = Math.sin(cam.yaw); cp = Math.cos(cam.pitch); sp = Math.sin(cam.pitch);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    ctx.fillStyle = '#a9d4f0';
    for (const d of dust) {
      const p = project(d.p);
      if (p.s < 0 || p.s > 4) continue;
      ctx.globalAlpha = 0.28 + 0.22 * Math.sin(clock * 1.3 + d.beat);
      ctx.fillRect(p.x, p.y, d.r * 1.5, d.r * 1.5);
    }

    for (const t of topics) { t.at = project(t.p); t.on = !chosen || t === chosen ? 1 : 0.28; }
    for (const s of stars) {
      s.at = project(s.p);
      const mine = s.mine.includes(chosen);
      // Stars from earlier in the week only come out for their own topic.
      const want = s.old ? (mine ? 0.8 : 0) : !chosen ? 1 : mine ? 1.5 : 0.14;
      s.show += (want - s.show) * (still.matches ? 1 : Math.min(1, dt * 4));
      s.on = s.show;
    }

    // Threads, with a pulse of light travelling out from each topic.
    ctx.lineWidth = 1;
    for (const s of stars) for (const t of s.mine) {
      if (s.old && t !== chosen) continue;
      const strong = s.old ? s.on : !chosen ? 1 : t === chosen ? 1.9 : s.on > 1 ? 0.7 : 0.12;
      const fade = Math.min(depth(s.at), depth(t.at));
      ctx.globalAlpha = Math.min(1, fade * 0.42 * strong * (s === lit ? 2.5 : 1));
      ctx.strokeStyle = '#59a5d8';
      ctx.beginPath();
      ctx.moveTo(t.at.x, t.at.y);
      ctx.lineTo(s.at.x, s.at.y);
      ctx.stroke();
      if (still.matches) continue;
      const k = (clock * (t === chosen ? 0.55 : 0.28) + s.beat * 3) % 2;
      if (k < 1) stamp(PALE, { x: t.at.x + (s.at.x - t.at.x) * k, y: t.at.y + (s.at.y - t.at.y) * k }, 5 * s.at.s, fade * strong * Math.sin(k * Math.PI));
    }

    for (const s of stars) {
      const a = depth(s.at) * s.on * (s.mine.length ? 1 : 0.45), r = (s.mine.length ? 9 : 6) * s.at.s * Math.sqrt(cam.zoom);
      stamp(PALE, s.at, r, a * (0.8 + 0.2 * Math.sin(clock * 2 + s.beat * TAU)));
      stamp(WHITE, s.at, r * 0.42, a);
      if (s === lit) {
        stamp(WHITE, s.at, r * 2.2, 0.9);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#f8f6f0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(s.at.x, s.at.y, 11, 0, TAU);
        ctx.stroke();
        ctx.lineWidth = 1;
      }
    }
    for (const t of topics) {
      const r = (16 + t.size * 9) * t.at.s * (t === chosen ? 1.35 : 1), a = depth(t.at) * t.on;
      stamp(BLUE, t.at, r, a);
      stamp(WHITE, t.at, r * 0.34, a);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // Names: the nearest ones win, and any that would overlap them fade out.
    const taken = [...keep];
    for (const t of [...topics].sort((a, b) => (b === chosen) - (a === chosen) || a.at.z - b.at.z)) {
      t.w ||= t.label.offsetWidth;
      t.h ||= t.label.offsetHeight;
      const k = Math.max(0.72, Math.min(1.25, t.at.s * (t === chosen ? 1.1 : 1)));
      const w = t.w * k, h = t.h * k;
      const x = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, t.at.x)), y = t.at.y + 8 * t.at.s + h * 0.42;
      const box = { l: x - w / 2 + 8, t: y - h / 2 + 7, r: x + w / 2 - 8, b: y + h / 2 - 7 };
      const clash = taken.some((o) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t) || Math.abs(t.at.x - x) > w / 2;
      if (!clash) taken.push(box);
      const want = clash ? 0 : (chosen && t !== chosen ? 0.45 : 1) * Math.max(0.35, depth(t.at)) * Math.min(1, born);
      t.show += (want - t.show) * (still.matches ? 1 : Math.min(1, dt * 7));
      t.label.style.transform = `translate(${x - t.w / 2}px,${y - t.h / 2}px) scale(${k})`;
      t.label.style.opacity = t.show.toFixed(3);
      t.label.style.pointerEvents = t.show > 0.15 ? 'auto' : 'none';
      t.label.style.zIndex = Math.round(100 - t.at.z * 40);
    }
  }

  const busy = () => dragging || Math.abs(goal.yaw - cam.yaw) + Math.abs(goal.pitch - cam.pitch) + Math.abs(goal.zoom - cam.zoom) + Math.abs(goal.y - cam.y) > 0.002;
  function tick(now) {
    frame = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const calm = paused || still.matches;
    if (!calm) { clock += dt; born += dt; if (!dragging) goal.yaw += (spin + (chosen ? Math.sin(clock * 0.9) * 0.05 : 0)) * dt; }
    if (!dragging) spin += ((chosen ? 0 : 0.1 * Math.sign(spin || 1)) - spin) * Math.min(1, dt * 1.6);
    const ease = still.matches ? 1 : 1 - Math.exp(-dt * (dragging ? 22 : 4.5));
    for (const k in cam) cam[k] += (goal[k] - cam[k]) * ease;
    draw(dt);
    const fading = topics.some((t) => t.show > 0.02 && t.show < 0.2);
    if (visible && !document.hidden && (!calm || busy() || (fading && !still.matches))) frame = requestAnimationFrame(tick);
  }
  function start() {
    if (frame || destroyed) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  // ---- touch and mouse ----
  let dragging = false, moved = false, px = 0, py = 0, pt = 0, downX = 0, downY = 0;
  const pickStar = (e, reach) => {
    const r = sky.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, near2 = reach;
    for (const s of stars) {
      if (!s.at || (chosen && !s.mine.includes(chosen))) continue;
      const d = Math.hypot(s.at.x - x, s.at.y - y) + Math.max(0, s.at.z) * 5;
      if (d < near2) { near2 = d; best = s; }
    }
    return best;
  };
  const light = (s) => {
    if (s === lit) return;
    lit = s;
    onStar(s ? s.article : null);
    start();
  };

  sky.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, .topic-sky-tools') || e.button) return;
    dragging = true;
    moved = false;
    px = downX = e.clientX;
    py = downY = e.clientY;
    pt = e.timeStamp;
    spin = 0;
  }, { signal });
  window.addEventListener('pointermove', (e) => {
    if (dragging) {
      if (!moved && Math.hypot(e.clientX - downX, e.clientY - downY) < 6) return;
      moved = true;
      sky.classList.add('dragging');
      const dx = e.clientX - px, k = 2.4 / Math.max(W, 420);
      goal.yaw -= dx * k * 1.4;
      if (e.pointerType === 'mouse') goal.pitch = Math.max(-0.9, Math.min(0.9, goal.pitch - (e.clientY - py) * 0.005));
      const dt = Math.max(8, e.timeStamp - pt) / 1000;
      spin = Math.max(-3, Math.min(3, (-dx * k * 1.4) / dt));
      px = e.clientX;
      py = e.clientY;
      pt = e.timeStamp;
      start();
    } else if (e.pointerType === 'mouse' && sky.contains(e.target) && !e.target.closest('a, .topic-sky-tools')) {
      const s = e.target.closest('button') ? null : pickStar(e, 20);
      if (s) light(s);
      sky.style.cursor = s ? 'pointer' : '';
    }
  }, { signal });
  const release = (e) => {
    if (!dragging) return;
    dragging = false;
    sky.classList.remove('dragging');
    if (still.matches || paused || e.timeStamp - pt > 90) spin = 0.1 * Math.sign(spin || 1);
    start();
  };
  window.addEventListener('pointerup', release, { signal });
  window.addEventListener('pointercancel', release, { signal });
  sky.addEventListener('click', (e) => {
    if (moved || e.target.closest('a, button')) return;
    light(pickStar(e, 30));
  }, { signal });

  // ---- keeping it in step with the page ----
  let keep = []; // the title and the line at the bottom, which names stay clear of
  const measure = () => {
    const o = sky.getBoundingClientRect();
    keep = keepClear().map((el) => {
      const r = el.getBoundingClientRect();
      return { l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top };
    });
  };
  const inView = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); });
  inView.observe(sky);
  const resized = new ResizeObserver(() => { resize(); measure(); start(); });
  resized.observe(sky);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); }, { signal });
  still.addEventListener('change', start, { signal });

  resize();
  measure();
  start();

  return {
    choose(name) {
      const t = topics.find((topic) => topic.name === name) || null;
      if (t === chosen) return;
      chosen = t;
      lit = null;
      aim(t);
      start();
    },
    pause(on) { paused = on; start(); },
    measure,
    destroy() {
      listeners.abort();
      inView.disconnect();
      resized.disconnect();
      cancelAnimationFrame(frame);
      destroyed = true;
      labels.replaceChildren();
    },
  };
}
