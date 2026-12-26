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
  const bar = $('.nav'); let hue = 'amber', queued = false, tops = []; /* written on the bar, not on the page: there it would make the browser restyle everything */
  const paint = () => { queued = false; const y = scrollY, at = rooms.filter((r, i) => tops[i] - y <= 40).pop() || rooms[0]; const n = at.dataset.nav; if (n !== hue) { hue = n; bar.dataset.room = n; $('meta[name=theme-color]').content = hues[n]; } };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(paint); } }, { passive: true });
  new ResizeObserver(() => { tops = rooms.map(r => r.getBoundingClientRect().top + scrollY); paint(); }).observe(document.body);

  /* years keep growing after 2026 */
  const d = new Date(); root.style.setProperty('--now', Math.max(72, (d.getFullYear() - 2021) * 12 + d.getMonth() + 1));
  for (let y = 2027; y <= d.getFullYear(); y++) { const s = document.createElement('span'); s.textContent = y; $('.axis div').append(s); }

  /* Wherever the page watches what is on the screen, it reads the last report (es.at(-1)): a busy browser hands over several at once, and only the last one is still true. */

  /* ---------- a video that goes quiet halfway through its download, without an error, is asked for again from the same place (not the booth's: that one is a camera) ---------- */
  for (const v of $$('video[src]')) {
    let timer = 0, tries = 0; const off = () => { clearTimeout(timer); }, rest = () => { tries = 0; off(); };
    const again = () => { if (v.paused || v.readyState > 2) return; tries++; const t = v.currentTime; v.load(); v.currentTime = t; v.play().catch(e => { if (e.name === 'NotAllowedError') v.dispatchEvent(new Event('pause')); }); };
    const wait = () => { off(); if (!v.paused && v.readyState < 3 && tries < 6) timer = setTimeout(again, 4000 + tries * 2000); };
    for (const n of ['play', 'waiting', 'progress', 'loadedmetadata']) v.addEventListener(n, wait); v.addEventListener('playing', rest); v.addEventListener('pause', rest);
  }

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
      new IntersectionObserver(es => { const en = es.at(-1); near = en.isIntersecting; if (near && wants) go(); else if (!near && !v.paused) v.pause(); }, { rootMargin: '-30% 0px' }).observe($('.reels'));
    }).catch(() => {});
  })();

  /* ---------- the toys under the headline: pictures first, the live stage as soon as the page has settled ---------- */
  const hero = $('.hero'), net = navigator.connection, able = !calm.matches && !net?.saveData && !/2g|3g/.test(net?.effectiveType || '') && (navigator.deviceMemory ?? 8) >= 2;
  if (able) { const go = () => setTimeout(() => import('./cast.js').then(m => m.start(hero)).catch(() => { hero.dataset.stage = 'still'; }), 60); document.readyState === 'complete' ? go() : addEventListener('load', go); }

  /* ---------- the moon and its pets load when they are close ---------- */
  const stage = $('.stage'), io = new IntersectionObserver(es => { const en = es.at(-1); if (en.isIntersecting) { io.disconnect(); import('./pets.js').then(m => m.start(stage, calm)).catch(() => { stage.dataset.state = 'still'; }); } }, { rootMargin: '900px 0px' }); io.observe(stage);

  /* ---------- the haunted ward loads the same way, and stays a lit picture for anyone who prefers no motion ---------- */
  const hall = $('.hall'), still = () => { hall.dataset.state = 'still'; };
  if (calm.matches) still(); else { const io = new IntersectionObserver(es => { const en = es.at(-1); if (en.isIntersecting) { io.disconnect(); import('./ghosts.js').then(m => m.start(hall, calm)).catch(still); } }, { rootMargin: '900px 0px' }); io.observe(hall); }

  /* ---------- copy the address ---------- */
  const copy = $('#copy'); if (navigator.clipboard) { copy.hidden = false; let back; copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText('dickyanthony0812@gmail.com'); copy.textContent = 'Copied'; } catch { copy.textContent = 'Could not copy, select it above'; } clearTimeout(back); back = setTimeout(() => copy.textContent = 'Copy the address', 2200); }); }
})();
