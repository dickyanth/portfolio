/* The headline that gives way to the cursor, the tiled seams between rooms, the approvals inbox, the closing count */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, root = document.documentElement;

  /* ---------- headline: letters near the cursor are pinched, the rest take up the room ----------
     Six widths of the typeface are measured once; everything in between is a transform, so moving costs no layout. */
  (() => {
    if (calm) return;
    const h1 = $('h1'), text = h1.textContent.trim().replace(/\s+/g, ' '), REST = 118, STEPS = [75, 87, 100, 112, 118, 125], words = text.split(' '), table = {};
    let lines = [], raf = 0, at = null, sweep = null, width = 0;
    async function measure() {
      const kinds = [...new Set(text.replace(/ /g, ''))];
      for (const v of STEPS) {
        const ruler = document.createElement('span'), em = parseFloat(getComputedStyle(h1).fontSize); ruler.className = 'ruler'; ruler.setAttribute('aria-hidden', 'true'); ruler.style.fontStretch = v + '%'; ruler.innerHTML = kinds.map(c => `<i>${c}</i>`).join(''); h1.append(ruler);
        [...ruler.children].forEach((i, n) => (table[kinds[n]] ??= []).push(i.getBoundingClientRect().width / em)); ruler.remove(); await new Promise(r => setTimeout(r, 20));
      }
    }
    function split() {
      width = h1.clientWidth; h1.innerHTML = words.map((w, i) => `<span>${w}</span>${i === 2 ? ' <br class="wide">' : ' '}`).join('');
      const rows = []; let y = null; for (const s of h1.children) { if (s.tagName === 'BR') continue; if (y === null || Math.abs(s.offsetTop - y) > 8) { rows.push([]); y = s.offsetTop; } rows.at(-1).push(s.textContent); }
      h1.innerHTML = `<span class="sr">${text}</span>` + rows.map(r => `<span class="line" aria-hidden="true">${[...r.join(' ')].map(c => c === ' ' ? ' ' : `<i>${c}</i>`).join('')}</span>`).join('');
      const top = h1.getBoundingClientRect(), em = parseFloat(getComputedStyle(h1).fontSize);
      lines = $$('.line', h1).map(el => { const b = el.getBoundingClientRect(), k = $$('i', el).map(i => { const r = i.getBoundingClientRect(); return { i, l: r.left - b.left, w: r.width, x: r.left - top.left + r.width / 2, ws: table[i.textContent].map(w => w * em), now: REST, up: 0, put: STEPS.indexOf(REST) }; }); k.forEach((q, j) => q.gap = j ? q.l - k[j - 1].l - k[j - 1].w : q.l); return { el, w: b.width, y: b.top - top.top + b.height / 2, h: b.height, k, calm: true }; });
      for (const L of lines) { L.el.style.width = L.w + 'px'; L.el.style.height = L.h + 'px'; for (const k of L.k) k.i.style.transform = `translateX(${k.l.toFixed(2)}px)`; L.el.classList.add('set'); }
    }
    const span = (k, v) => { let i = 1; while (i < STEPS.length - 1 && v > STEPS[i]) i++; const a = STEPS[i - 1]; return k.ws[i - 1] + (k.ws[i] - k.ws[i - 1]) * (v - a) / (STEPS[i] - a); };
    const nearest = v => STEPS.reduce((b, s, i) => Math.abs(s - v) < Math.abs(STEPS[b] - v) ? i : b, 0);
    function frame(t) {
      raf = 0; let busy = false, p = at;
      if (sweep !== null) { const u = (t - sweep) / 1500; if (u >= 1) sweep = null; else { const n = lines.length, l = Math.max(0, Math.min(n - 1, u * n | 0)), L = lines[l]; p = { x: (u * n - l) * L.w, y: L.y }; busy = true; } }
      for (const L of lines) {
        const s = L.h * .8, near = p ? Math.exp(-(((p.y - L.y) / (L.h * .75)) ** 2)) : 0, far = near < .004; if (far && L.calm) continue;
        const g = L.k.map(k => near * Math.exp(-((((p?.x ?? 0) - k.x) / s) ** 2))), mean = g.reduce((a, b) => a + b, 0) / g.length; let live = false;
        L.k.forEach((k, n) => { const d = Math.max(75, Math.min(125, REST + 96 * (mean - g[n]))) - k.now, e = g[n] - k.up; if (Math.abs(d) > .3 || Math.abs(e) > .008) { live = true; k.now += d * .2; k.up += e * .2; } });
        if (live) busy = true; L.calm = far && !live;
        if (L.calm) { for (const k of L.k) { k.now = REST; k.put = STEPS.indexOf(REST); k.up = 0; k.i.style.fontStretch = ''; k.i.style.transform = `translateX(${k.l.toFixed(2)}px)`; } continue; }
        let sum = 0, x = 0; for (const k of L.k) { const q = nearest(k.now); if (q !== k.put) { k.put = q; k.i.style.fontStretch = STEPS[q] + '%'; } k.d = span(k, k.now); sum += k.gap + k.d; }
        const fit = L.w / sum; for (const k of L.k) { x += k.gap; k.i.style.transform = `translateX(${(x * fit).toFixed(2)}px) scale(${(k.d / k.ws[k.put] * fit).toFixed(4)}, ${(1 + k.up * .3).toFixed(3)})`; x += k.d; }
      }
      if (busy) raf = requestAnimationFrame(frame);
    }
    const kick = () => { if (!raf && lines.length) raf = requestAnimationFrame(frame); };
    const move = e => { const r = h1.getBoundingClientRect(), y = e.clientY - r.top; if (y < -60 || y > r.height + 60) { if (at) { at = null; kick(); } return; } sweep = null; at = { x: e.clientX - r.left, y }; kick(); };
    $('.hero').addEventListener('pointermove', move); $('.hero').addEventListener('pointerdown', move); $('.hero').addEventListener('pointerleave', () => { at = null; kick(); });
    /* the dragon pushes the letters too */
    addEventListener('starlume', e => { const d = e.detail; if (d) move({ clientX: d.x, clientY: d.y }); else if (at) { at = null; kick(); } });
    h1.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') { at = null; sweep = performance.now(); kick(); } });
    (document.fonts?.ready || Promise.resolve()).then(() => new Promise(r => { if (performance.now() > 3500) h1.addEventListener('pointerdown', r, { once: true }); else setTimeout(r, 60); })).then(measure).then(() => { split(); setTimeout(() => { if (!at && scrollY < 200) { sweep = performance.now(); kick(); } }, 150); });
    addEventListener('resize', () => { if (lines.length && h1.clientWidth !== width) { at = sweep = null; split(); } });
  })();

  /* ---------- seams: each room arrives as tiles that turn over while you scroll ---------- */
  (() => {
    if (calm) return; root.classList.add('seams'); const ROWS = 5;
    const seams = $$('.room').map(room => { const c = document.createElement('canvas'); c.className = 'seam'; c.setAttribute('aria-hidden', 'true'); room.prepend(c); return { c, x: c.getContext('2d'), ink: getComputedStyle(room).getPropertyValue('--bg').trim(), last: -1 }; });
    const rnd = (i) => { const s = Math.sin(i * 91.7) * 43758.5453; return s - Math.floor(s); };
    function size() { for (const s of seams) { const k = Math.min(devicePixelRatio || 1, 2); s.c.width = Math.round(s.c.clientWidth * k); s.c.height = Math.round(s.c.clientHeight * k); s.last = -1; s.top = s.c.getBoundingClientRect().top + scrollY; s.tall = s.c.clientHeight; } draw(); }
    function draw() {
      queued = false; const V = innerHeight, at = scrollY;
      for (const s of seams) {
        const y = s.top - at; if (y + s.tall < -40 || y > V + 40) continue;
        const p = Math.max(0, Math.min(1, (V - y) / (V * .72))); if (Math.abs(p - s.last) < .002) continue; s.last = p;
        const W = s.c.width, H = s.c.height, h = H / ROWS, n = Math.max(8, Math.round(W / h)), w = W / n; s.x.clearRect(0, 0, W, H); s.x.fillStyle = s.ink;
        for (let j = 0; j < ROWS; j++) for (let x = 0; x < n; x++) { const q = Math.max(0, Math.min(1, (p - ((ROWS - 1 - j) + rnd(j * n + x) * 3) / (ROWS + 2) * .76) / .24)); if (!q) continue; const e = 1 - (1 - q) ** 2, a = w * e; s.x.fillRect(x * w + (w - a) / 2 - .3, j * h - .3, a + .6, h + .6); }
      }
    }
    let queued = false; const ask = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    addEventListener('scroll', ask, { passive: true }); new ResizeObserver(size).observe(document.body); size();
  })();

  /* ---------- the approvals inbox ---------- */
  (() => {
    const box = $('.inbox'), deck = $('.deck'), end = $('.deck-end'), pile = $('.pile'), say = $('.inbox-say'), yes = $('#ok'), no = $('#nope'), rest = $('#rest'), undo = $('#undo');
    const ASK = [['Leave', '3 days, 12 to 14 January', 'Finance'], ['Overtime', '2 hours, Friday evening', 'Warehouse'], ['Shift change', 'Morning to night, Tuesday', 'Production'], ['Expense claim', 'Rp 450.000, client lunch', 'Sales'], ['Attendance fix', 'Forgot to clock out, Monday', 'Logistics'], ['Business trip', 'Batam to Jakarta, 2 days', 'Engineering'], ['Training', 'Forklift licence, 1 day', 'Warehouse'], ['Sick leave', '1 day, with a doctor’s note', 'Human resources']];
    const cards = ASK.map(([t, d, w]) => { const c = document.createElement('div'); c.className = 'card'; c.innerHTML = '<span class="stamp"></span><b></b><p></p><small></small>'; $('b', c).textContent = t; $('p', c).textContent = d; $('small', c).textContent = 'From ' + w; deck.insertBefore(c, end.nextSibling); return c; });
    cards.forEach(() => pile.append(document.createElement('li'))); const slots = [...pile.children];
    let done = [], began = 0, drag = null, auto = 0;
    const stamp = (c, v, a) => { const s = $('.stamp', c); if (v) { s.textContent = v > 0 ? 'Approved' : 'Rejected'; s.dataset.v = v > 0 ? 'y' : 'n'; } s.style.opacity = a; };
    function lay() {
      const n = done.length; cards.forEach((c, i) => { const k = i - n; c.classList.toggle('out', k < 0); c.inert = k !== 0; c.style.zIndex = 20 - i; if (k < 0) { c.style.transform = `translate(${done[i] * 130}%, -6%) rotate(${done[i] * 16}deg)`; stamp(c, done[i], 1); } else { const m = Math.min(k, 3); c.style.transform = `translateY(${m * 14}px) scale(${1 - m * .045})`; c.style.opacity = k > 3 ? 0 : ''; stamp(c, 0, 0); } if (k < 0) c.style.opacity = ''; });
      slots.forEach((s, i) => s.className = i < n ? (done[i] > 0 ? 'y' : 'n') : ''); const clear = n === cards.length; box.dataset.clear = clear; end.inert = !clear; yes.disabled = no.disabled = rest.disabled = clear; undo.disabled = !n;
      deck.setAttribute('aria-label', clear ? 'Inbox clear' : `Request ${n + 1} of ${cards.length}: ${ASK[n].join(', ')}. Right arrow approves, left arrow rejects.`);
    }
    function decide(v) {
      if (done.length >= cards.length) return; if (!done.length) began = performance.now(); const i = done.length; cards[i].classList.remove('held'); done.push(v); lay(); say.textContent = `${ASK[i][0]} ${v > 0 ? 'approved' : 'rejected'}. ${cards.length - done.length} left.`;
      if (done.length === cards.length) { const s = Math.max(1, Math.round((performance.now() - began) / 1000)), r = done.filter(x => x < 0).length; $('.deck-time').textContent = `${cards.length} requests in ${s} s${r ? `, ${r} rejected` : ''}.`; say.textContent = 'Inbox clear.'; if (deck.contains(document.activeElement) || document.activeElement === document.body || box.contains(document.activeElement)) $('#refill').focus({ preventScroll: true }); }
    }
    const halt = () => { clearInterval(auto); auto = 0; };
    yes.addEventListener('click', () => { halt(); decide(1); }); no.addEventListener('click', () => { halt(); decide(-1); });
    rest.addEventListener('click', () => { if (auto) return; decide(1); if (calm) { while (done.length < cards.length) decide(1); return; } auto = setInterval(() => { if (done.length >= cards.length) return halt(); decide(1); }, 110); });
    const back = () => { halt(); if (!done.length) return; const i = done.length - 1; done.pop(); lay(); say.textContent = `${ASK[i][0]} is back in the inbox.`; if (undo.disabled) yes.focus({ preventScroll: true }); };
    undo.addEventListener('click', back); $('#refill').addEventListener('click', () => { halt(); done = []; lay(); say.textContent = 'Eight new requests.'; deck.focus({ preventScroll: true }); });
    deck.addEventListener('keydown', e => { if (e.target !== deck) return; if (e.key === 'ArrowRight') { halt(); decide(1); } else if (e.key === 'ArrowLeft') { halt(); decide(-1); } else if (e.key === 'Backspace') back(); else return; e.preventDefault(); });
    deck.addEventListener('pointerdown', e => { const c = cards[done.length]; if (drag || !c || !c.contains(e.target) || e.button) return; halt(); drag = { c, id: e.pointerId, x: e.clientX, dx: 0, t: performance.now() }; try { deck.setPointerCapture(e.pointerId); } catch {} c.classList.add('held'); });
    deck.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; drag.dx = e.clientX - drag.x; drag.c.style.transform = `translateX(${drag.dx}px) rotate(${drag.dx * .045}deg)`; stamp(drag.c, Math.sign(drag.dx), Math.min(1, Math.abs(drag.dx) / 90)); });
    const drop = (e, ok) => { if (!drag || e.pointerId !== drag.id) return; const { c, dx, t } = drag; drag = null; c.classList.remove('held'); const flick = Math.abs(dx) / (performance.now() - t) > .6 && Math.abs(dx) > 34; if (ok && (Math.abs(dx) > 96 || flick)) decide(Math.sign(dx)); else lay(); };
    deck.addEventListener('pointerup', e => drop(e, true)); deck.addEventListener('pointercancel', e => drop(e, false)); deck.addEventListener('lostpointercapture', e => drop(e, false));
    lay(); box.hidden = false;
  })();

  /* ---------- how long you stayed, in timeouts ---------- */
  (() => {
    const p = $('.spent'); let timer = 0;
    const tell = () => { const s = Math.floor(performance.now() / 1000), m = Math.floor(s / 60), n = m; p.textContent = `You have been here for ${m ? m + ' min ' : ''}${s % 60} s. ` + (n ? `The old API would have timed out ${n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'} by now.` : 'The old API would still be loading its first answer.'); };
    p.hidden = false; new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting) { tell(); timer = setInterval(tell, 1000); } }).observe($('.contact'));
  })();
})();
