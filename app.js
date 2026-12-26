(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  window.__up = true; root.classList.add('js');

  /* ---------- type that fills its line ---------- */
  const fit = () => { /* all reads together, all writes together: two layouts instead of two per line */
    const els = $$('.row, .fit'), room = els.map(el => el.parentElement.clientWidth - (parseFloat(getComputedStyle(el.parentElement).paddingLeft) || 0) * 2);
    els.forEach(el => { el.style.fontSize = '100px'; el.style.width = 'max-content'; }); const w = els.map(el => el.getBoundingClientRect().width);
    els.forEach((el, i) => { el.style.width = ''; el.style.fontSize = Math.floor(room[i] / w[i] * 99.4 * 10) / 10 + 'px'; });
  };
  fit(); document.fonts?.ready.then(fit);
  let fitW = innerWidth; addEventListener('resize', () => { if (innerWidth !== fitW) { fitW = innerWidth; fit(); } });

  /* ---------- nav colour follows the room ---------- */
  const rooms = $$('[data-nav]'), hues = { amber: '#ffb51f', paper: '#f2f3f1', pink: '#ffd9ea', sky: '#3a4bd0', night: '#08110f', red: '#5e0c14' };
  let hue = 'amber', queued = false, tops = [];
  const paint = () => { queued = false; const y = scrollY, at = rooms.filter((r, i) => tops[i] - y <= 40).pop() || rooms[0]; const n = at.dataset.nav; if (n !== hue) { hue = n; root.dataset.room = n; $('meta[name=theme-color]').content = hues[n]; } };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(paint); } }, { passive: true });
  new ResizeObserver(() => { tops = rooms.map(r => r.getBoundingClientRect().top + scrollY - ($('.seam', r)?.clientHeight || 0)); paint(); }).observe(document.body);

  /* years keep growing after 2026 */
  const d = new Date(); root.style.setProperty('--now', Math.max(72, (d.getFullYear() - 2021) * 12 + d.getMonth() + 1));
  for (let y = 2027; y <= d.getFullYear(); y++) { const s = document.createElement('span'); s.textContent = y; $('.axis div').append(s); }

  /* ---------- the race: 5 s against a 60 s timeout, in real time ---------- */
  const ROWS = 20, NEW = 5000, OLD = 60000, FLIP = 380;
  const newC = $('#race-new'), oldC = $('#race-old'), newT = $('#new-time'), oldT = $('#old-time'), oldS = $('#old-state');
  const lane = $('.lane--old'), stopB = $('#race-stop'), againB = $('#race-again'), nextB = $('#race-next'), ticker = $('.ticker'), tickT = $('.ticker-text');
  const pics = ['images/hero-inn.webp', 'images/angels-tablet.webp', 'images/hero-reel.webp'].map((src, i) => { const im = new Image(); im.onload = () => { size(); kick(); }; if (i) im.fetchPriority = 'low'; im.src = src; return im; });
  let t0 = 0, over = null, base = 0, tiles = [], grid = { c: 1, w: 1, h: 1 }, covers = [], og = null, pointer = null, raf = 0, seen = true, oldAt = 0;
  const seed = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };

  const prep = (cv) => { const r = cv.parentElement.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(r.width * k); cv.height = Math.round(r.height * k); return { W: cv.width, H: cv.height, k }; };
  function size() {
    const a = prep(newC), b = prep(oldC); if (!a.W || !a.H) return;
    const cell = (s) => { const h = s.H / ROWS, c = Math.max(6, Math.round(s.W / h)); return { ...s, h, c, w: s.W / c }; };
    grid = cell(a); og = cell(b);
    const n = grid.c * ROWS; if (tiles.length !== n) tiles = Array.from({ length: n }, (_, i) => ({ at: ((i % grid.c) / grid.c * .82 + seed(i) * .18) * (NEW - FLIP), from: -1, to: 0, s: -1, peek: 0 }));
    tiles.forEach(t => t.drawn = null); /* a resized canvas is an empty one */
    covers = pics.map(im => { if (!im.complete || !im.naturalWidth) return null; const c = document.createElement('canvas'); c.width = grid.W; c.height = grid.H; const s = Math.max(c.width / im.naturalWidth, c.height / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s; c.getContext('2d').drawImage(im, (c.width - w) / 2, (c.height - h) * .4, w, h); return c; });
  }
  const loaded = (now) => now - t0 >= NEW;
  function drawNew(now) {
    const x = newC.getContext('2d'), g = grid, e = now - t0, live = e < NEW + 60; let busy = live;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i], cx = i % g.c, cy = (i / g.c) | 0; let p, a, b;
      if (live) { p = (e - t.at) / FLIP; a = -1; b = base; }
      else { p = t.s < 0 ? 1 : (now - t.s) / FLIP; a = t.from; b = t.to; if (p >= 1 && t.peek && now > t.peek) { t.peek = 0; t.from = t.to; t.to = base; t.s = now; p = 0; a = t.from; b = t.to; } if (p < 1 || t.peek) busy = true; }
      p = Math.max(0, Math.min(1, p)); const face = p < .5 ? a : b, flat = p === 0 || p === 1; if (flat && t.drawn === face) continue; t.drawn = flat ? face : null;
      const X = Math.round(cx * g.w), Y = Math.round(cy * g.h), W = Math.round((cx + 1) * g.w) - X, H = Math.round((cy + 1) * g.h) - Y, w = W * Math.abs(Math.cos(Math.PI * p)), src = face >= 0 && covers[face]; x.clearRect(X, Y, W, H);
      if (src) x.drawImage(src, X, Y, W, H, X + (W - w) / 2, Y, w, H);
      else { x.fillStyle = '#ffc95c'; x.fillRect(X + (W - w) / 2 + g.k, Y + g.k, Math.max(0, w - 2 * g.k), H - 2 * g.k); }
    }
    return busy;
  }
  function drawOld(now) {
    const x = oldC.getContext('2d'), g = og, e = now - t0, dead = over !== null; if (!dead && now >= oldAt && now - oldAt < 30) return true; oldAt = now; x.clearRect(0, 0, g.W, g.H);
    for (let i = 0; i < g.c * ROWS; i++) {
      const cx = i % g.c, cy = (i / g.c) | 0;
      if (dead) x.fillStyle = seed(i) > .86 ? '#2f2716' : '#211b0f';
      else { const v = Math.max(0, Math.sin(e / 420 - cx * .32 - cy * .12)); x.fillStyle = `rgb(255 ${201 - 14 * v | 0} ${92 - 52 * v | 0})`; }
      x.fillRect(cx * g.w + g.k, cy * g.h + g.k, g.w - 2 * g.k, g.h - 2 * g.k);
    }
    return !dead;
  }
  function frame(now) { raf = 0; if (!og || !covers.length) return; const a = drawNew(now), b = drawOld(now); if ((a || b) && seen && !document.hidden) raf = requestAnimationFrame(frame); }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  const say = (n) => { oldT.innerHTML = `${n}<small>s</small>`; };
  let shown = '';
  function clock() {
    const e = performance.now() - t0, s = Math.min(60, Math.floor(e / 1000));
    if (over === null && e >= OLD) finish(60);
    const a = e >= NEW ? 'about 5 s' : (e / 1000).toFixed(1) + ' s'; if (newT.textContent !== a) newT.textContent = a;
    nextB.hidden = e < NEW; if (e >= NEW && !told) { told = true; hatchHero(); }
    if (over === null) { say(s); oldS.textContent = 'still loading'; }
    const txt = over === null ? `Old API, ${s} s` : over >= 60 ? 'Old API, timed out' : `Old API, stopped at ${over} s`;
    if (txt !== shown) { shown = txt; tickT.textContent = txt; ticker.setAttribute('aria-label', txt + '. Back to the race'); }
    ticker.style.setProperty('--p', over === null ? Math.min(1, e / OLD) : over / 60);
    ticker.hidden = seen || (over !== null && performance.now() - endAt > 8000);
    if (over === null || e < NEW + 200 || performance.now() - endAt < 8400) timer = setTimeout(clock, over === null && e < NEW ? 100 : 250); else timer = 0;
  }
  let timer = 0, endAt = 0, told = false;
  function finish(at) { over = at; endAt = performance.now(); say(at); lane.classList.add('over'); oldS.textContent = at >= 60 ? 'timed out' : 'you gave up'; stopB.hidden = true; kick(); }
  function start() {
    t0 = performance.now(); over = null; base = 0; told = calm.matches; born = 0; lane.classList.remove('over'); stopB.hidden = false; nextB.hidden = true;
    tiles.forEach(t => { t.from = -1; t.to = 0; t.s = -1; t.peek = 0; });
    if (calm.matches) { t0 -= OLD; finish(60); }
    clearTimeout(timer); clock(); kick();
  }
  const hit = (ev) => { const r = newC.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * grid.c, (ev.clientY - r.top) / r.height * ROWS]; };
  function ripple(x, y) {
    if (!loaded(performance.now())) return; const now = performance.now(), next = [1, 2, 0].map(k => (base + k) % 3).find(k => covers[k] && k !== base); if (next === undefined) return;
    tiles.forEach((t, i) => { const dx = i % grid.c - x, dy = ((i / grid.c) | 0) - y; t.from = t.s >= 0 && now < t.s + FLIP / 2 ? t.from : (t.s > now ? t.from : t.to); t.to = next; t.peek = 0; t.s = calm.matches ? now - FLIP : now + Math.hypot(dx, dy) * 22; });
    base = next; kick();
  }
  newC.addEventListener('pointermove', ev => {
    if (ev.pointerType === 'touch' || calm.matches || !loaded(performance.now())) return; const now = performance.now(), [x, y] = hit(ev), up = (base + 1) % 3; if (!covers[up]) return;
    tiles.forEach((t, i) => { if (Math.hypot(i % grid.c + .5 - x, ((i / grid.c) | 0) + .5 - y) > 2.6) return; if (t.peek) { t.peek = now + 700; return; } if (t.s >= 0 && now < t.s + FLIP) return; t.from = base; t.to = up; t.s = now; t.peek = now + 700; }); kick();
  });
  newC.addEventListener('click', ev => ripple(...hit(ev)));
  nextB.addEventListener('click', () => ripple(0, ROWS / 2));
  againB.addEventListener('click', start);
  stopB.addEventListener('click', () => { finish(Math.max(1, Math.floor((performance.now() - t0) / 1000))); againB.focus({ preventScroll: true }); });
  $('.race-tools').hidden = false;
  new ResizeObserver(() => { size(); kick(); }).observe($('.race'));
  new IntersectionObserver(([en]) => { seen = en.isIntersecting; ticker.hidden = seen || (over !== null && performance.now() - endAt > 8000); if (seen) kick(); }).observe($('.race'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
  size();

  /* ---------- the reel and its timeline ---------- */
  (() => {
    const v = $('#reel'), tl = $('.timeline'), seek = $('#tl-seek'), lanes = $('.lanes'), play = $('#tl-play'), sound = $('#tl-sound'), live = $('.live'), clk = $('#tl-clock'), fx = $('#tl-fx');
    let data = null, wants = !calm.matches && !navigator.connection?.saveData, near = false, drag = false, pend = null;
    const pc = (n) => n / data.length * 100 + '%', block = (at, len, txt) => { const b = document.createElement('b'); b.style.left = pc(at); if (len) b.style.width = pc(len); if (txt) b.textContent = txt; return b; };
    const track = (kind, items) => { const t = document.createElement('div'); t.className = 'track track--' + kind; t.append(...items); return t; };
    const now = () => pend ?? v.currentTime;
    const sync = () => {
      const t = now(); lanes.style.setProperty('--at', t / data.length); if (!drag) seek.value = t;
      const mm = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); clk.textContent = mm; seek.setAttribute('aria-valuetext', mm + ' of 1:13');
      const c = caps.filter(c => c[0] <= t + .05).pop(); live.textContent = t < 68.3 ? (c || caps[0])[1] : ''; const f = cues.filter(c => c[0] <= t + .05 && t - c[0] < 1.6).pop(); fx.textContent = f ? 'Sound: ' + f[1] : '';
    };
    let caps = [], cues = [], loop = 0;
    const run = () => { loop = 0; sync(); if (!v.paused) loop = requestAnimationFrame(run); };
    const label = () => { play.textContent = v.paused ? 'Play' : 'Pause'; };
    const go = () => { const p = v.play(); if (p) p.catch(() => { label(); }); };
    fetch('media/reel.json').then(r => { if (!r.ok) throw r; return r.json(); }).then(j => {
      data = j; caps = j.scenes.flatMap(s => s.cap); cues = j.scenes.flatMap(s => s.fx);
      $('.tracks').append(track('sc', [...j.scenes.map(s => block(s.t, s.d, s.in)), block(68.27, 5.13, 'end card')]), track('cap', caps.map((c, i) => block(c[0], (caps[i + 1]?.[0] ?? 68.27) - c[0], c[1]))), track('vo', j.scenes.flatMap(s => s.vo).map(o => block(o[0], o[1], 'Narrator'))), track('fx', cues.map(c => block(c[0]))));
      v.controls = false; v.loop = true; tl.hidden = false; sync();
      v.addEventListener('play', () => { label(); if (!loop) run(); }); v.addEventListener('pause', label); v.addEventListener('seeked', () => { pend = null; sync(); });
      const jump = () => { pend = +seek.value; if (v.readyState < 1) { v.preload = 'metadata'; v.load(); v.addEventListener('loadedmetadata', () => { v.currentTime = pend ?? 0; }, { once: true }); } else v.currentTime = pend; sync(); };
      seek.addEventListener('input', () => { drag = true; jump(); }); seek.addEventListener('change', () => { drag = false; });
      play.addEventListener('click', () => { if (v.paused) { wants = true; go(); } else { wants = false; v.pause(); } }); v.addEventListener('click', () => play.click());
      sound.addEventListener('click', () => { v.muted = !v.muted; sound.textContent = v.muted ? 'Sound on' : 'Sound off'; if (!v.muted && v.paused) { wants = true; go(); } });
      new IntersectionObserver(([en]) => { near = en.isIntersecting; if (near && wants) go(); else if (!near && !v.paused) v.pause(); }, { rootMargin: '-30% 0px' }).observe($('.reels'));
    }).catch(() => {});
  })();

  /* ---------- 3D pets load when they are close, or early on a machine that can take it ---------- */
  const stage = $('.stage'), net = navigator.connection; let pets = null, born = 0;
  const wake = () => pets ??= import('./pets.js').then(m => m.start(stage, calm)).catch(() => { stage.dataset.state = 'still'; return null; });
  const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { io.disconnect(); wake(); } }, { rootMargin: '900px 0px' }); io.observe(stage);
  const early = !calm.matches && !net?.saveData && !/2g|3g/.test(net?.effectiveType || '') && (navigator.deviceMemory ?? 8) >= 4;
  /* after the headline has had its moment, and well before the race hands over */
  if (early) { const go = () => performance.now() < 3500 && setTimeout(() => window.requestIdleCallback ? requestIdleCallback(wake, { timeout: 800 }) : wake(), 1900); document.readyState === 'complete' ? go() : addEventListener('load', go); }
  /* the fast answer comes back alive: the dragon leaves the finished panel */
  function hatchHero() { if (!early || !pets) return; const mine = born = performance.now(); pets.then(p => { if (p && mine === born && seen && !document.hidden && performance.now() - mine < 7000 && scrollY < innerHeight * .4) p.flyby(newC.getBoundingClientRect()); }); }

  /* ---------- the haunted ward loads the same way, and stays a lit picture for anyone who prefers no motion ---------- */
  const hall = $('.hall'), still = () => { hall.dataset.state = 'still'; };
  if (calm.matches) still(); else { const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { io.disconnect(); import('./ghosts.js').then(m => m.start(hall, calm)).catch(still); } }, { rootMargin: '900px 0px' }); io.observe(hall); }

  start();

  /* ---------- copy the address ---------- */
  const copy = $('#copy'); if (navigator.clipboard) { copy.hidden = false; let back; copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText('dickyanthony0812@gmail.com'); copy.textContent = 'Copied'; } catch { copy.textContent = 'Could not copy, select it above'; } clearTimeout(back); back = setTimeout(() => copy.textContent = 'Copy the address', 2200); }); }
})();
