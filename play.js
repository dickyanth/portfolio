/* The headline that gives way to the cursor, the curved seams between rooms, the approvals inbox, the closing count */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, root = document.documentElement;

  /* ---------- headline: letters near the cursor are pinched, the rest take up the room ----------
     Six widths of the typeface are measured once; everything in between is a transform, so moving costs no layout. */
  (() => {
    if (calm) return;
    const h1 = $('h1'), text = h1.textContent.trim().replace(/\s+/g, ' '), REST = 118, STEPS = [75, 87, 100, 112, 118, 125], words = text.split(' '), table = {};
    let lines = [], raf = 0, at = null, sweep = null, width = 0, marks = [], ox = 0, oy = 0;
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
      const top = h1.getBoundingClientRect(), em = parseFloat(getComputedStyle(h1).fontSize), dots = devicePixelRatio || 1, snap = v => Math.round(v * dots) / dots; /* on whole pixels, so a resting letter is sharp */
      lines = $$('.line', h1).map(el => { const b = el.getBoundingClientRect(), k = $$('i', el).map(i => { const r = i.getBoundingClientRect(); return { i, l: snap(r.left - b.left), w: r.width, x: r.left - top.left + r.width / 2, ws: table[i.textContent].map(w => w * em), now: REST, up: 0, put: STEPS.indexOf(REST), s: [0, 0, 0], v: [0, 0, 0], swing: '' }; }); k.forEach((q, j) => q.gap = j ? q.l - k[j - 1].l - k[j - 1].w : q.l); return { el, w: b.width, y: b.top - top.top + b.height / 2, h: b.height, k, calm: true }; });
      const home = $('.hero').getBoundingClientRect(); ox = top.left - home.left; oy = top.top - home.top;
      for (const L of lines) { L.el.style.width = L.w + 'px'; L.el.style.height = L.h + 'px'; for (const k of L.k) k.i.style.transform = `translateX(${k.l.toFixed(2)}px)`; L.el.classList.add('set'); }
    }
    const span = (k, v) => { let i = 1; while (i < STEPS.length - 1 && v > STEPS[i]) i++; const a = STEPS[i - 1]; return k.ws[i - 1] + (k.ws[i] - k.ws[i - 1]) * (v - a) / (STEPS[i] - a); };
    const nearest = v => STEPS.reduce((b, s, i) => Math.abs(s - v) < Math.abs(STEPS[b] - v) ? i : b, 0);
    /* a letter that is brushed leans away from the dragon, then swings back and settles */
    function swing(k, L) {
      const X = ox + k.x, Y = oy + L.y, R = L.h * .8, to = [0, 0, 0]; let d = R, m = -1; for (let i = 0; i < marks.length; i += 2) { const q = Math.hypot(X - marks[i], Y - marks[i + 1]); if (q < d) { d = q; m = i; } }
      if (m >= 0) { const f = 1 - d / R, dx = X - marks[m], dy = Y - marks[m + 1]; to[0] = dx / (d || 1) * f * L.h * .07; to[1] = (dy < 0 ? -1 : 1) * f * L.h * .1; to[2] = Math.max(-1, Math.min(1, dx / R * 2)) * f * 9; }
      let live = false; for (let i = 0; i < 3; i++) { k.v[i] = (k.v[i] + (to[i] - k.s[i]) * .16) * .82; k.s[i] += k.v[i]; if (Math.abs(k.v[i]) + Math.abs(to[i] - k.s[i]) > .02) live = true; else k.s[i] = to[i]; }
      k.swing = k.s.some(n => Math.abs(n) > .01) ? ` translate(${k.s[0].toFixed(2)}px, ${k.s[1].toFixed(2)}px) rotate(${k.s[2].toFixed(2)}deg)` : ''; return live;
    }
    function frame(t) {
      raf = 0; let busy = false, p = at;
      if (sweep !== null) { const u = (t - sweep) / 1500; if (u >= 1) sweep = null; else { const n = lines.length, l = Math.max(0, Math.min(n - 1, u * n | 0)), L = lines[l]; p = { x: (u * n - l) * L.w, y: L.y }; busy = true; } }
      for (const L of lines) {
        const s = L.h * .8, near = p ? Math.exp(-(((p.y - L.y) / (L.h * .75)) ** 2)) : 0, far = near < .004; for (const k of L.k) { const was = k.swing; if (swing(k, L)) busy = true; if (k.swing !== was) { if (far && L.calm) k.i.style.transform = `translateX(${k.l.toFixed(2)}px)${k.swing}`; } } if (far && L.calm) continue;
        const g = L.k.map(k => near * Math.exp(-((((p?.x ?? 0) - k.x) / s) ** 2))), mean = g.reduce((a, b) => a + b, 0) / g.length; let live = false;
        L.k.forEach((k, n) => { const d = Math.max(75, Math.min(125, REST + 96 * (mean - g[n]))) - k.now, e = g[n] - k.up; if (Math.abs(d) > .3 || Math.abs(e) > .008) { live = true; k.now += d * .2; k.up += e * .2; } });
        if (live) busy = true; if (L.calm !== (far && !live)) { L.calm = !L.calm; L.el.classList.toggle('near', !L.calm); }
        if (L.calm) { for (const k of L.k) { k.now = REST; k.put = STEPS.indexOf(REST); k.up = 0; k.i.style.fontStretch = ''; k.i.style.transform = `translateX(${k.l.toFixed(2)}px)${k.swing}`; } continue; }
        let sum = 0, x = 0; for (const k of L.k) { const q = nearest(k.now); if (q !== k.put) { k.put = q; k.i.style.fontStretch = STEPS[q] + '%'; } k.d = span(k, k.now); sum += k.gap + k.d; }
        const fit = L.w / sum; for (const k of L.k) { x += k.gap; k.i.style.transform = `translateX(${(x * fit).toFixed(2)}px)${k.swing} scale(${(k.d / k.ws[k.put] * fit).toFixed(4)}, ${(1 + k.up * .3).toFixed(3)})`; x += k.d; }
      }
      if (busy) raf = requestAnimationFrame(frame);
    }
    const kick = () => { if (!raf && lines.length) raf = requestAnimationFrame(frame); };
    const move = e => { const r = h1.getBoundingClientRect(), y = e.clientY - r.top; if (y < -60 || y > r.height + 60) { if (at) { at = null; kick(); } return; } sweep = null; at = { x: e.clientX - r.left, y }; kick(); };
    $('.hero').addEventListener('pointermove', move); $('.hero').addEventListener('pointerdown', move); $('.hero').addEventListener('pointerleave', () => { at = null; kick(); });
    /* the dragon pushes the letters too */
    addEventListener('starlume', e => { const d = e.detail; if (d) move({ clientX: d.x, clientY: d.y }); else if (at) { at = null; kick(); } });
    $('.hero').addEventListener('brush', e => { const had = marks.length; marks = e.detail; if (had || marks.length) kick(); });
    h1.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') { at = null; sweep = performance.now(); kick(); } });
    (document.fonts?.ready || Promise.resolve()).then(() => new Promise(r => { if (performance.now() > 3500) h1.addEventListener('pointerdown', r, { once: true }); else setTimeout(r, 60); })).then(measure).then(() => { split(); setTimeout(() => { if (!at && scrollY < 200) { sweep = performance.now(); kick(); } }, 150); });
    addEventListener('resize', () => { if (lines.length && h1.clientWidth !== width) { at = sweep = null; split(); } });
  })();

  /* ---------- seams: each room swells over the end of the one before, and settles flat as it comes up ---------- */
  (() => {
    if (calm) return; root.classList.add('seams');
    const seams = $$('.room').map(room => { const el = document.createElement('div'); el.className = 'seam'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 100Q50-100 100 100Z"/></svg>'; room.prepend(el); return { room, el, top: 0, d: 1, v: 0, last: -1 }; });
    let raf = 0, tall = 0; const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const size = () => { tall = seams[0].el.clientHeight; const at = scrollY; for (const s of seams) s.top = s.room.getBoundingClientRect().top + at; kick(); };
    function draw() {
      raf = 0; const V = innerHeight, at = scrollY; let busy = false;
      for (const s of seams) {
        const y = s.top - at, p = Math.max(0, Math.min(1, (V - y) / (V * .7))), to = 1 - p * p * (3 - 2 * p);
        if (y < -40 || y - tall > V + 40) { s.d = to; s.v = 0; } /* out of sight: no need to swing */
        else { s.v = (s.v + (to - s.d) * .09) * .74; s.d += s.v; if (Math.abs(to - s.d) + Math.abs(s.v) < .001) { s.d = to; s.v = 0; } else busy = true; }
        const d = Math.max(0, s.d); if (Math.abs(d - s.last) > .0005) { s.last = d; s.el.style.transform = `scaleY(${d.toFixed(4)})`; }
      }
      if (busy) kick();
    }
    addEventListener('scroll', kick, { passive: true }); addEventListener('resize', size); new ResizeObserver(size).observe(document.body); size();
  })();

  /* ---------- the approvals inbox ---------- */
  (() => {
    const box = $('.inbox'), deck = $('.deck'), end = $('.deck-end'), pile = $('.pile'), say = $('.inbox-say'), yes = $('#ok'), no = $('#nope'), rest = $('#rest'), undo = $('#undo');
    /* every card draws what it asks for: the days, the hours, the bill, the route */
    const cells = (list, on = [], kind = '') => `<div class="gist ${kind}">${list.map((t, i) => `<i class="${on.includes(i) ? 'on' : ''}">${t}</i>`).join('')}</div>`, week = (day, mark) => cells([...'MTWTFSS'].map((d, i) => i === day && mark ? mark : d), [day]);
    const hours = (then, now) => `<div class="gist gist--h">${Array.from({ length: 24 }, (_, h) => `<i class="${now(h) ? 'on' : then(h) ? 'then' : ''}"></i>`).join('')}</div><div class="gist-axis">${[0, 6, 12, 18, 24].map(h => `<span>${h}</span>`).join('')}</div>`;
    const plane = '<svg viewBox="0 0 24 24" width="34" height="34"><path fill="currentColor" d="M8 21v-2l5-8H7.500L6 13H4l1-3.500L4 6h2l1.500 2H13L8 0h2l7 8h4.500a1.500 1.500 0 0 1 0 3H17l-7 10z"/></svg>';
    const ASK = [
      ['Leave', '3 days, 12 to 14 January', 'Finance', cells([10, 11, 12, 13, 14, 15, 16], [2, 3, 4], 'gist--run')], ['Overtime', '2 hours, Friday evening', 'Warehouse', hours(h => h > 7 && h < 17, h => h > 16 && h < 19)],
      ['Shift change', 'Morning to night, Tuesday', 'Production', hours(h => h > 6 && h < 15, h => h > 21 || h < 6)], ['Expense claim', 'Rp 450.000, client lunch', 'Sales', '<div class="gist gist--bill"><span>Client lunch</span><span>450.000</span><span>Total</span><span>Rp 450.000</span></div>'],
      ['Attendance fix', 'Forgot to clock out, Monday', 'Logistics', '<div class="gist"><i class="on">In 08.00</i><i class="open">Out ?</i></div>'], ['Business trip', 'Batam to Jakarta, 2 days', 'Engineering', `<div class="gist gist--way"><i class="on">BTH</i><i class="way">${plane}</i><i class="on">CGK</i></div>`],
      ['Training', 'Forklift licence, 1 day', 'Warehouse', week(2)], ['Sick leave', '1 day, with a doctor’s note', 'Human resources', week(3, '<svg viewBox="0 0 24 24" width="34" height="34"><path fill="currentColor" d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>')],
    ];
    const cards = ASK.map(([t, d, w, gist]) => { const c = document.createElement('div'); c.className = 'card'; c.innerHTML = `<span class="stamp"></span><div aria-hidden="true">${gist}</div><b></b><p></p><small></small>`; $('b', c).textContent = t; $('p', c).textContent = d; $('small', c).textContent = 'From ' + w; deck.insertBefore(c, end.nextSibling); return c; });
    cards.forEach(() => pile.append(document.createElement('li'))); const slots = [...pile.children];
    let done = [], began = 0, drag = null, auto = 0;
    const stamp = (c, v, a) => { const s = $('.stamp', c); if (v) { s.textContent = v > 0 ? 'Approved' : 'Rejected'; s.dataset.v = v > 0 ? 'y' : 'n'; } s.style.opacity = a; };
    function lay() {
      const n = done.length; cards.forEach((c, i) => { const k = i - n; c.classList.toggle('out', k < 0); c.inert = k !== 0; c.style.zIndex = 20 - i; if (k < 0) { c.style.transform = `translate(${done[i] * 130}%, -6%) rotate(${done[i] * 16}deg)`; stamp(c, done[i], 1); } else { const m = Math.min(k, 3); c.style.transform = `translateY(${m * 14}px) scale(${1 - m * .045})`; c.style.opacity = k > 3 ? 0 : ''; stamp(c, 0, 0); } if (k < 0) c.style.opacity = ''; });
      slots.forEach((s, i) => s.className = i < n ? (done[i] > 0 ? 'y' : 'n') : ''); const clear = n === cards.length; box.dataset.clear = clear; end.inert = !clear; yes.disabled = no.disabled = rest.disabled = clear; undo.disabled = !n;
      deck.asks = ASK.map(([t], i) => [t, done[i] ?? 0]); deck.dispatchEvent(new CustomEvent('asks'));
      deck.setAttribute('aria-label', clear ? 'Inbox clear' : `Request ${n + 1} of ${cards.length}: ${ASK[n].slice(0, 3).join(', ')}. Right arrow approves, left arrow rejects.`);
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
    p.hidden = false; new IntersectionObserver(es => { const e = es.at(-1); clearInterval(timer); if (e.isIntersecting) { tell(); timer = setInterval(tell, 1000); } }).observe($('.contact'));
  })();
})();
