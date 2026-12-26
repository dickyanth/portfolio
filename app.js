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
  new ResizeObserver(() => { tops = rooms.map(r => r.getBoundingClientRect().top + scrollY); paint(); }).observe(document.body);

  /* years keep growing after 2026 */
  const d = new Date(); root.style.setProperty('--now', Math.max(72, (d.getFullYear() - 2021) * 12 + d.getMonth() + 1));
  for (let y = 2027; y <= d.getFullYear(); y++) { const s = document.createElement('span'); s.textContent = y; $('.axis div').append(s); }

  /* ---------- the race: 5 s against a 60 s timeout, in real time. Both panels fill from the left at their own true speed ---------- */
  const NEW = 5000, OLD = 60000, SLIDE = 850, SPARE = .06;
  const newC = $('#race-new'), oldC = $('#race-old'), newT = $('#new-time'), oldT = $('#old-time'), oldS = $('#old-state');
  const lane = $('.lane--old'), stopB = $('#race-stop'), againB = $('#race-again'), nextB = $('#race-next'), ticker = $('.ticker'), tickT = $('.ticker-text');
  const pics = ['images/hero-inn.webp', 'images/angels-tablet.webp', 'images/hero-reel.webp'].map((src, i) => { const im = new Image(); im.onload = () => { size(); kick(); }; if (i) im.fetchPriority = 'low'; im.src = src; return im; });
  let t0 = 0, over = null, base = 0, slides = [], box = null, obox = null, covers = [], leaving = null, raf = 0, seen = true, oldAt = 0;
  const lean = { x: 0, y: 0, tx: 0, ty: 0 }, clamp = (n) => Math.max(0, Math.min(1, n)), ease = (p) => 1 - (1 - clamp(p)) ** 4;

  const prep = (cv) => { const r = cv.parentElement.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(r.width * k); cv.height = Math.round(r.height * k); return { W: cv.width, H: cv.height, k }; };
  function size() {
    const a = prep(newC), b = prep(oldC); if (!a.W || !a.H) return; box = a; obox = b; oldAt = 0;
    /* each picture is a little larger than the panel, so it can lean without showing an edge */
    covers = pics.map((im, i) => { if (!im.complete || !im.naturalWidth) return null; const c = document.createElement('canvas'); c.width = Math.ceil(a.W * (1 + SPARE)); c.height = Math.ceil(a.H * (1 + SPARE)); const s = Math.max(c.width / im.naturalWidth, c.height / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s, x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, (c.width - w) * (i === 1 ? .9 : .5), (c.height - h) * .4, w, h); return c; }); /* a narrow panel keeps the tablet's keypad */
  }
  const loaded = (now) => now - t0 >= NEW;
  const put = (x, k, dx = 0, zoom = 1) => { const c = covers[k]; if (!c) return false; const { W, H } = box, w = c.width * zoom, h = c.height * zoom; x.drawImage(c, (W - w) / 2 - lean.x * SPARE * W + dx, (H - h) / 2 - lean.y * SPARE * H, w, h); return true; };
  function drawNew(now) {
    const x = newC.getContext('2d'), { W, H } = box, e = now - t0;
    lean.x += (lean.tx - lean.x) * .12; lean.y += (lean.ty - lean.y) * .12; const leaning = Math.abs(lean.tx - lean.x) + Math.abs(lean.ty - lean.y) > .002;
    x.fillStyle = '#ffc95c'; x.fillRect(0, 0, W, H);
    if (e < NEW) { /* the answer arrives: a soft edge crosses the panel in exactly five seconds */
      if (leaving !== null && e < 350) { x.globalAlpha = 1 - clamp(e / 350); put(x, leaving); x.globalAlpha = 1; }
      const p = clamp(e / NEW), soft = W * .16, at = p * (W + soft); x.save(); x.beginPath(); x.rect(0, 0, at, H); x.clip();
      if (put(x, base, 0, 1 + .07 * (1 - p) ** 2)) { const g = x.createLinearGradient(at - soft, 0, at, 0); g.addColorStop(0, 'rgb(255 201 92 / 0)'); g.addColorStop(1, 'rgb(255 201 92)'); x.fillStyle = g; x.fillRect(at - soft, 0, soft + 1, H); }
      x.restore(); return true;
    }
    /* the next project slides over the last one, which gives way at a third of the speed */
    const q = slides.map(s => ease((now - s.s) / SLIDE)); for (let i = q.length - 1; i > 0; i--) if (q[i] >= 1) { slides.splice(0, i); q.splice(0, i); break; }
    slides.forEach((s, i) => {
      const left = i ? (1 - q[i]) * W : 0, push = q[i + 1] || 0; x.save(); x.beginPath(); x.rect(left, 0, W - left, H); x.clip(); put(x, s.k, left - push * W * .3); x.restore();
      if (i && left > 0) { const d = Math.min(left, W * .1), g = x.createLinearGradient(left - d, 0, left, 0); g.addColorStop(0, 'rgb(23 19 10 / 0)'); g.addColorStop(1, `rgb(23 19 10 / ${.38 * (1 - q[i])})`); x.fillStyle = g; x.fillRect(left - d, 0, d, H); }
    });
    return leaning || slides.length > 1;
  }
  function drawOld(now) {
    const x = oldC.getContext('2d'), { W, H } = obox, dead = over !== null, p = dead ? over / 60 : clamp((now - t0) / OLD); if (!dead && now >= oldAt && now - oldAt < 30) return true; oldAt = now;
    x.fillStyle = dead ? '#17130a' : '#ffc95c'; x.fillRect(0, 0, W, H); x.fillStyle = dead ? '#2b2312' : '#f3a100'; x.fillRect(0, 0, W * p, H);
    if (!dead) { const b = W * .5, at = ((now - t0) / 2200 % 1) * (W + b) - b, g = x.createLinearGradient(at, 0, at + b, 0); g.addColorStop(0, 'rgb(255 236 190 / 0)'); g.addColorStop(.5, 'rgb(255 236 190 / .5)'); g.addColorStop(1, 'rgb(255 236 190 / 0)'); x.fillStyle = g; x.fillRect(at, 0, b, H); }
    return !dead;
  }
  function frame(now) { raf = 0; if (!box) return; const a = drawNew(now), b = drawOld(now); if ((a || b) && seen && !document.hidden) raf = requestAnimationFrame(frame); }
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
    leaving = t0 && loaded(performance.now()) ? base : null; t0 = performance.now(); over = null; base = 0; slides = [{ k: 0, s: 0 }]; told = calm.matches; born = 0; lane.classList.remove('over'); stopB.hidden = false; nextB.hidden = true;
    if (calm.matches) { t0 -= OLD; finish(60); }
    clearTimeout(timer); clock(); kick();
  }
  function next() {
    const now = performance.now(), k = [1, 2].map(n => (base + n) % 3).find(k => covers[k]); if (!loaded(now) || k === undefined) return;
    base = k; if (calm.matches) slides = [{ k, s: 0 }]; else slides.push({ k, s: now }); kick();
  }
  newC.addEventListener('pointermove', ev => { if (ev.pointerType === 'touch' || calm.matches) return; const r = newC.getBoundingClientRect(); lean.tx = clamp((ev.clientX - r.left) / r.width) - .5; lean.ty = clamp((ev.clientY - r.top) / r.height) - .5; kick(); });
  newC.addEventListener('pointerleave', () => { lean.tx = lean.ty = 0; kick(); });
  newC.addEventListener('click', next); nextB.addEventListener('click', next);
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
