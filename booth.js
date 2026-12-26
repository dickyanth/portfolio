/* The photo booth: code, who is in the photo, three shots, a 4R print you can keep. Camera frames never leave the page. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const booth = $('.booth'), view = $('.view'), cam = $('.view img'), video = $('.view video'), tick = $('.tick'), status = $('#booth-status'), box = $('.digits'), cells = $$('i', box), paper = $('#print'), save = $('#save'), note = $('.tab-who .note');
  const tabs = { code: $('.tab-code'), who: $('.tab-who'), shoot: $('.tab-shoot'), done: $('.tab-done') }, NOTE = note.textContent;
  const cast = ['puffling', 'mossling', 'embercub'], tint = ['#ffc4dd', '#cfe6b8', '#bcd8ff'], able = !!navigator.mediaDevices?.getUserMedia;
  const pets = cast.map(c => { const i = new Image(); i.src = `images/pet-${c}.webp`; return i; });
  let typed = '', timers = [], stream = null, run = 0, shots = [], url = '';
  const later = (f, ms) => timers.push(setTimeout(f, ms));
  const show = (s) => { booth.dataset.state = s; for (const k in tabs) tabs[k].hidden = k !== s; };
  const off = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; video.hidden = true; cam.hidden = false; };
  const stop = () => { run++; timers.forEach(clearTimeout); timers = []; off(); view.classList.remove('flash'); };
  const draw = () => { cells.forEach((c, i) => { c.textContent = typed[i] || ''; c.classList.toggle('on', i === Math.min(typed.length, 2)); }); box.setAttribute('aria-label', typed ? 'Digits typed: ' + typed.split('').join(' ') : 'No digits yet'); };
  const reset = (focus) => { stop(); typed = ''; shots = []; if (url) { URL.revokeObjectURL(url); url = ''; } save.hidden = true; draw(); show('code'); if (focus) $('.keys button').focus({ preventScroll: true }); };
  const ask = (text) => { stop(); note.textContent = text || NOTE; $('[data-key=me]').hidden = !able; $('[data-key=me]').disabled = false; show('who'); status.textContent = 'Who is in the photo?' + (text ? ' ' + text : ''); $(able && !text ? '[data-key=me]' : '[data-key=pets]').focus({ preventScroll: true }); };

  const cover = (x, src, sw, sh, X, Y, W, H, fill) => { x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); if (fill) { x.fillStyle = fill; x.fillRect(X, Y, W, H); } const s = fill ? Math.min(W / sw, H / sh) * 1.02 : Math.max(W / sw, H / sh); x.drawImage(src, X + (W - sw * s) / 2, Y + (H - sh * s) * (fill ? .5 : .4), sw * s, sh * s); x.restore(); };
  async function print(mine, me) {
    await document.fonts?.ready; if (me !== run) return; const x = paper.getContext('2d'), P = paper.width, Q = paper.height, m = 48, g = 24, top = 980, w = P - 2 * m, small = (w - g) / 2, low = Q - 2 * m - top - g - 110;
    x.fillStyle = '#fff'; x.fillRect(0, 0, P, Q); const one = (i, ...r) => mine ? cover(x, shots[i], shots[i].width, shots[i].height, ...r) : cover(x, pets[i], 480, 480, ...r, tint[i]);
    one(0, m, m, w, top); one(1, m, m + top + g, small, low); one(2, m + small + g, m + top + g, small, low);
    const f = getComputedStyle(document.body).fontFamily; x.fillStyle = '#1f1720'; x.textBaseline = 'alphabetic'; x.font = `800 48px ${f}`; x.fillText('The Angels Studio', m, Q - m - 14); x.font = `500 40px ${f}`; x.textAlign = 'right'; x.fillText(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), P - m, Q - m - 14); x.textAlign = 'left';
    $('.tab-done .tab-say').textContent = mine ? 'That is you, on the studio’s 4R paper. The camera is off again.' : 'Three pets from my other project came in for a photo.';
    off(); show('done'); status.textContent = 'Your 4R print is ready.'; $('[data-key=again]').focus({ preventScroll: true });
    paper.toBlob(b => { if (!b || me !== run || booth.dataset.state !== 'done') return; url = URL.createObjectURL(b); save.href = url; save.hidden = false; }, 'image/jpeg', .92);
    const y = booth.getBoundingClientRect().top - 110; if (y < 0) scrollBy({ top: y, behavior: calm.matches ? 'auto' : 'smooth' });
  }
  const snap = () => { const c = document.createElement('canvas'), k = Math.min(1, 1280 / (video.videoWidth || 1280)); c.width = Math.max(2, video.videoWidth * k); c.height = Math.max(2, video.videoHeight * k); const x = c.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(video, 0, 0, c.width, c.height); return c; };
  function shoot(mine) {
    const me = run; show('shoot'); status.textContent = 'Taking three photos.'; $('[data-key=cancel]').focus({ preventScroll: true }); shots = []; view.style.background = tint[0]; cam.src = pets[0].src; tick.textContent = '';
    if (calm.matches && !mine) return later(() => print(false, me), 300);
    const gap = mine ? 3100 : 2100, n = mine ? 800 : 500;
    cast.forEach((c, i) => {
      const at = i * gap; later(() => { if (!mine) { cam.src = pets[i].src; view.style.background = tint[i]; } view.classList.remove('flash'); tick.textContent = '3'; }, at); later(() => tick.textContent = '2', at + n); later(() => tick.textContent = '1', at + 2 * n);
      later(() => { tick.textContent = ''; if (mine) shots.push(snap()); view.classList.add('flash'); }, at + 3 * n);
    });
    later(() => print(mine, me), 3 * gap);
  }
  async function camera() {
    stop(); const me = run; $('[data-key=me]').disabled = true; note.textContent = 'Waiting for your browser to allow the camera.'; status.textContent = note.textContent;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      if (me !== run) return s.getTracks().forEach(t => t.stop()); /* they went back while the question was open */
      stream = s; s.getVideoTracks()[0].addEventListener('ended', () => { if (stream === s && booth.dataset.state === 'shoot') ask('The camera stopped. Try again, or let the pets pose.'); });
      video.srcObject = s; video.hidden = false; cam.hidden = true; await video.play(); if (me !== run) return; shoot(true);
    } catch (e) { if (me === run) ask(e?.name === 'NotAllowedError' ? 'The camera was not allowed. The pets can step in.' : 'No working camera here. The pets can step in.'); }
  }
  const press = (k) => { if (booth.dataset.state !== 'code' || timers.length) return; if (k === 'del') typed = typed.slice(0, -1); else if (k === 'clear') typed = ''; else if (typed.length < 3) typed += k; draw(); if (typed.length === 3) later(() => { timers = []; ask(); }, 380); };
  booth.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; const k = b.dataset.key || b.textContent.trim(); if (k === 'cancel') ask(); else if (k === 'again' || k === 'back') reset(true); else if (k === 'me') camera(); else if (k === 'pets') { stop(); shoot(false); } else press(k); });
  booth.addEventListener('keydown', ev => { const s = booth.dataset.state; if (s === 'code' && /^\d$/.test(ev.key)) press(ev.key); else if (s === 'code' && ev.key === 'Backspace') { ev.preventDefault(); press('del'); } else if (ev.key === 'Escape' && s === 'shoot') ask(); else if (ev.key === 'Escape' && s === 'who') reset(true); });
  /* never film a tab nobody is looking at */
  document.addEventListener('visibilitychange', () => { if (document.hidden && stream) ask('Paused because you left the page. The camera is off.'); }); addEventListener('pagehide', () => stop());
  draw();
})();
