/* One history request on two versions of the same API, at real speed. The bars share one scale, so their length is the time you wait */
(() => {
  const $ = (s, r = document) => r.querySelector(s), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, NEW = 5, OLD = 60;
  const box = $('.wait'), deck = $('.deck'), rows = $('.run-rows'), ticker = $('.ticker'), tickT = $('.ticker-text'), stopB = $('#race-stop'), againB = $('#race-again');
  const lane = (name, end) => { const el = $('.run--' + name); return { el, end, fill: $('i', el), time: $('.run-time', el), say: $(`#${name}-say`), track: $('.run-track', el), shown: '' }; };
  const fast = lane('new', NEW), slow = lane('old', OLD), lanes = [fast, slow];
  let t0 = 0, over = null, endAt = 0, seen = false, raf = 0, slowClock = 0, wide = 0;

  /* the answer is the inbox above: whatever was approved or rejected there comes back here */
  const fill = () => { rows.replaceChildren(...(deck.asks || []).map(([name, v], i) => { const li = document.createElement('li'); li.dataset.v = v > 0 ? 'y' : v < 0 ? 'n' : ''; li.style.setProperty('--i', i); li.innerHTML = '<b></b><span></span>'; li.firstChild.textContent = name; li.lastChild.textContent = v > 0 ? 'approved' : v < 0 ? 'rejected' : 'waiting'; return li; })); };
  deck.addEventListener('asks', fill); fill();

  const since = () => (performance.now() - t0) / 1000, passed = () => over ?? Math.min(OLD, since()); /* giving up on the old one does not stop the new one */
  function put(l, s, done) {
    const p = Math.min(1, s / OLD), head = p * wide, text = String(done && l === fast ? 5 : Math.floor(s)); l.fill.style.transform = `scaleX(${p})`;
    if (text !== l.shown) { l.shown = text; l.time.firstChild.data = text; l.w = l.time.offsetWidth; }
    /* the number walks ahead of the bar, and steps inside once there is room for it */
    const room = l === slow ? Math.max(0, Math.min(1, (head - l.w - 40) / 140)) : 0, inside = room * room * (3 - 2 * room); l.time.style.transform = `translateX(${head - inside * (l.w + 48)}px)`;
  }
  function draw() {
    const e = passed(), n = Math.min(NEW, since()), done = n >= NEW; put(fast, n, done); put(slow, e, false);
    if (done !== (fast.el.dataset.done === '1')) { fast.el.dataset.done = done ? 1 : 0; fast.say.textContent = done ? 'answered' : 'loading'; }
    if (over === null && e >= OLD) finish(OLD);
  }
  function frame() { raf = 0; if (!t0) return; draw(); if ((over === null || since() < NEW + .1) && seen && !document.hidden) raf = requestAnimationFrame(frame); }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  /* the clock in the bar at the top keeps counting while you read on */
  let said = '';
  function clock() {
    clearTimeout(slowClock); if (!t0) return; const e = passed(), s = Math.floor(e); if (over === null && e >= OLD) finish(OLD);
    const txt = over === null ? `Old API, ${s} s` : over >= OLD ? 'Old API, timed out' : `Old API, stopped at ${over} s`; if (txt !== said) { said = txt; tickT.textContent = txt; ticker.setAttribute('aria-label', txt + '. Back to the race'); }
    ticker.style.setProperty('--p', e / OLD); ticker.hidden = seen || (over !== null && performance.now() - endAt > 8000);
    if (over === null || performance.now() - endAt < 8400) slowClock = setTimeout(clock, 250);
  }
  function finish(at) { over = at; endAt = performance.now(); slow.el.classList.add('over'); slow.say.textContent = at >= OLD ? 'timed out' : 'you gave up'; stopB.hidden = true; kick(); clock(); }
  function start() { t0 = performance.now(); over = null; slow.el.classList.remove('over'); slow.say.textContent = 'still loading'; fast.say.textContent = 'loading'; stopB.hidden = false; fast.el.dataset.done = ''; box.dataset.run = '1'; kick(); clock(); }

  if (calm) return; /* the page already shows how it ended */
  const size = () => { wide = fast.track.clientWidth; for (const l of lanes) { l.w = l.time.offsetWidth; } if (t0) draw(); else for (const l of lanes) put(l, 0, false); };
  box.dataset.run = '0'; slow.el.classList.remove('over'); fast.say.textContent = slow.say.textContent = 'ready'; $('.wait-tools').hidden = false; stopB.hidden = true;
  againB.addEventListener('click', start); stopB.addEventListener('click', () => { if (over === null) { finish(Math.max(1, Math.floor(passed()))); againB.focus({ preventScroll: true }); } });
  new ResizeObserver(size).observe(fast.track); size();
  new IntersectionObserver(es => { const en = es.at(-1); seen = en.isIntersecting; if (seen && t0) kick(); ticker.hidden = !t0 || seen || (over !== null && performance.now() - endAt > 8000); }).observe(box);
  const first = new IntersectionObserver(es => { const en = es.at(-1); if (en.isIntersecting) { first.disconnect(); if (!t0) start(); } }, { threshold: .45 }); first.observe(fast.el);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && t0) { kick(); clock(); } });
})();
