import * as T from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';

const PETS = [
  { id: 'Starlume', rarity: 'Legendary', line: 'a dragon of the night sky' },
  { id: 'Puffling', rarity: 'Common', line: 'cloud-soft' },
  { id: 'Mossling', rarity: 'Common', line: 'a shy forest pet' },
  { id: 'Embercub', rarity: 'Uncommon', line: 'fire-breathing' },
  { id: 'Glimmerwing', rarity: 'Rare', line: 'dances on the wind' },
];
/* the game's own letter pieces, from its Content module */
const HOSTS = ['Maple', 'Juniper', 'Biscuit', 'Clover', 'Luna'];
const ACTIONS = ['made me a cushion fort', 'shared berry pancakes with me', 'played hide-and-seek with me', 'told me stories about faraway inns', 'let me ring the front-desk bell'];
const EVENTS = ['We had warm cocoa by the fireplace.', 'Another guest taught me a silly dance.', 'It rained, so we counted raindrops on the window.', 'I napped on the softest cushion ever.', 'We watched the lanterns light up at night.'];
const GIFTS = ['Seashell', 'Pinecone', 'Tiny Lantern'], TRAITS = ['Curious', 'Brave', 'Cozy', 'Cheerful', 'Chatty', 'Sleepy'];
const pick = (a) => a[Math.random() * a.length | 0];
/* lets the page draw a frame between two pieces of work */
const breathe = () => new Promise(r => setTimeout(r));

/* A weak connection can go quiet halfway through a file and never say so. After a few silent seconds this asks again, from where it stopped, for as long as it keeps getting further. */
export async function pull(url, quiet = 3000, tries = 6) {
  let parts = [], got = 0, far = 0;
  for (let n = 1; ; n++) {
    const stop = new AbortController(); let timer = setTimeout(() => stop.abort(), quiet * 2);
    try {
      const r = await fetch(url, { signal: stop.signal, ...(got ? { headers: { Range: `bytes=${got}-` } } : {}) });
      const whole = got && r.status === 416; /* nothing left to send: it was complete */
      if (!r.ok && !whole) throw Object.assign(new Error('status ' + r.status), { final: r.status === 404 });
      if (got && r.status === 200) { parts = []; got = 0; } /* the whole file came again */
      if (!whole) for (const reader = r.body.getReader(); ;) { clearTimeout(timer); timer = setTimeout(() => stop.abort(), quiet); const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; }
      clearTimeout(timer); const all = new Uint8Array(got); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all.buffer;
    } catch (e) { clearTimeout(timer); if (got > far) { far = got; n = 0; } if (e.final || n >= tries) throw e; quiet = Math.max(quiet / 2, Math.min(quiet, 1500)); await new Promise(r => setTimeout(r, 200 * n)); }
  }
}

/* one download, shared by the stage at the top and the moon further down. Each asks for its own copy, in its own light */
let file = null; const plain = (m) => { const c = new T.Color().setRGB(...m.c, T.LinearSRGBColorSpace); return new T.MeshStandardMaterial({ color: c, roughness: Math.max(.45, m.r), emissive: m.e ? c : 0x000000, emissiveIntensity: m.e ? .7 : 0 }); };
export async function load(paint = plain) {
  const buf = await (file ??= pull(new URL('media/pets.bin', import.meta.url)).catch(e => { file = null; throw e; }));
  const n = new DataView(buf).getUint32(0, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = 4 + n;
  const mats = j.mats.map(paint);
  const pets = {}; let count = 0;
  for (const m of j.meshes) {
    if (++count % 12 === 0) await breathe();
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Int16Array(buf, at + m.p, m.v * 4), 4), 3, 0, true));
    g.setAttribute('normal', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Int8Array(buf, at + m.o, m.v * 4), 4), 3, 0, true));
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf, at + m.x, m.i), 1));
    const [pet, part] = m.n.split('_'), P = pets[pet] ??= { root: new T.Group(), parts: {} }, mesh = new T.Mesh(g, mats[m.m]); mesh.scale.setScalar(m.s); mesh.frustumCulled = false;
    (P.parts[pet === 'Egg' ? 'Shell' : part] ??= new T.Group()).add(mesh);
  }
  for (const P of Object.values(pets)) {
    await breathe(); for (const [name, g] of Object.entries(P.parts)) {
      const box = new T.Box3().setFromObject(g), c = box.getCenter(new T.Vector3());
      if (/^Leg|^Ear|^Antennae/.test(name)) c.y = name.startsWith('Leg') ? box.max.y : box.min.y; if (/^Head/.test(name) && !P.parts.Seg1) c.y = box.min.y; if (/^Tail/.test(name)) c.z = box.min.z; if (/^Wing/.test(name)) c.x = Math.abs(box.min.x) < Math.abs(box.max.x) ? box.min.x : box.max.x;
      const pivot = new T.Group(); pivot.position.copy(c); g.position.copy(c).negate(); pivot.add(g); pivot.userData.home = c; P.root.add(pivot); P.parts[name] = pivot;
    }
    const box = new T.Box3().setFromObject(P.root); P.size = box.getSize(new T.Vector3()); P.mid = box.getCenter(new T.Vector3()); P.low = box.min.y;
  }
  return pets;
}

export async function start(stage, calm) {
  const $ = (s) => stage.querySelector(s), canvas = $('canvas'), moon = document.querySelector('.moon');
  const gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  await breathe(); const pets = await load(); await breathe();
  gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); gl.toneMapping = T.NoToneMapping;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 200), turn = new T.Group(), hold = new T.Group(); scene.add(turn); turn.add(hold);
  scene.add(new T.HemisphereLight(0xffffff, 0xffdf9a, 1.25)); const sun = new T.DirectionalLight(0xfff3d6, 2.1); sun.position.set(4, 9, 8); scene.add(sun); const rim = new T.DirectionalLight(0x9db0ff, 3); rim.position.set(-6, 5, -7); scene.add(rim); const glow = new T.DirectionalLight(0xffe2a0, .9); glow.position.set(0, -6, 5); scene.add(glow); /* the moon shines back from below */
  const shade = new T.Mesh(new T.CircleGeometry(1, 48), new T.MeshBasicMaterial({ color: 0xd9b75c, transparent: true, opacity: .55, depthWrite: false })); shade.rotation.x = -Math.PI / 2; turn.add(shade);

  /* the timer is there in case the graphics card never answers */
  await Promise.race([Promise.all([gl.compileAsync(pets.Starlume.root, cam, scene), gl.compileAsync(shade, cam, scene)]), new Promise(r => setTimeout(r, 4000))]).catch(() => {}); await breathe();

  /* the dragon's round: up over the moon on the right, down past the name, over the left edge, then back behind the horizon in one high arch */
  const FLY = .72, path = new T.CatmullRomCurve3([[6.3, .3, -.3], [5.3, 2.9, -.2], [3, 4, .3], [.5, 3.1, .8], [-1.6, 2, .6], [-3.7, 2.2, 0], [-5.3, 1, -.7], [-5.5, -1.3, -1.6], [-4, -1.5, -2.3], [-2, .5, -2.6], [.4, 1.4, -2.7], [2.8, .6, -2.6], [4.4, -1.5, -2.1], [5.6, -2.2, -1]].map(p => new T.Vector3(...p).divideScalar(FLY)), true, 'centripetal'); path.arcLengthDivisions = 400;
  /* its back is up on both sides of the moon, so it has to roll over at each end, and does that where the moon hides it */
  const long = path.getLength(), STEPS = 240, spot = new T.Vector3(), way = new T.Vector3(), ups = Array.from({ length: STEPS }, (_, i) => { path.getPointAt(i / STEPS, spot); path.getTangentAt(i / STEPS, way); const near = Math.max(-1, Math.min(1, (spot.z * FLY + 1.7) / .4)), up = new T.Vector3(way.y * near, -way.x * near, 1.25 - Math.abs(near)); return up.addScaledVector(way, -up.dot(way)).normalize(); });
  /* a moon nobody sees, exactly where the one on the page is: it hides whatever passes behind */
  const disc = new T.Mesh(new T.CircleGeometry(1, 160), new T.MeshBasicMaterial({ colorWrite: false })); disc.renderOrder = -1; disc.visible = false; scene.add(disc);
  let cur = null, state = 'idle', since = 0, pat = -9, yaw = 0, spin = 0, dragging = null, on = true, raf = 0, last = 0, heavy = 0, odd = false, W = 0, H = 0, wide = 12, clock = 0, next = null;
  const START = 8.5, nameB = $('.pet-name b'), nameS = $('.pet-name span'), picker = $('.picker'), letter = $('.letter'), tripB = $('#trip'), hatchB = $('#hatch');

  function put(id) { hold.clear(); cur = id; const P = pets[id]; hold.add(P.root); hold.scale.setScalar(1); hold.position.set(0, 0, 0); hold.rotation.set(0, 0, 0); const s = id === 'Starlume' ? FLY : (id === 'Egg' ? 2.5 : 3.4) / P.size.y; P.root.scale.setScalar(s); P.root.rotation.y = id === 'Starlume' ? 0 : Math.PI; /* the models face away from the camera */ if (id !== 'Starlume') P.root.position.set(P.mid.x * s, -P.low * s, P.mid.z * s); else P.root.position.set(0, 0, 0); shade.visible = id !== 'Starlume'; disc.visible = !shade.visible; shade.scale.set(P.size.x * s * .5, P.size.z * s * .5, 1); room(); }
  function name(p, extra) { nameB.textContent = p.id; nameS.textContent = p.rarity + ', ' + (extra || p.line); picker.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.textContent === p.id)); }
  function set(s) { state = s; since = clock; tripB.disabled = s !== 'idle'; hatchB.disabled = s === 'crack' || s === 'leave'; hatchB.textContent = s === 'egg' ? 'Crack it open' : 'Hatch an egg'; }
  function choose(p) { if (fly.on) land(); letter.hidden = true; put(p.id); name(p); yaw = p.id === 'Starlume' ? 0 : .45; set('idle'); kick(); }
  PETS.forEach(p => { const b = document.createElement('button'); b.type = 'button'; b.textContent = p.id; b.addEventListener('click', () => choose(p)); picker.append(b); });
  hatchB.addEventListener('click', () => {
    if (fly.on) land();
    if (state === 'egg') { next = pick(PETS.filter(p => p !== next)); set('crack'); }
    else { next = PETS.find(p => p.id === cur) || next; letter.hidden = true; put('Egg'); yaw = 0; nameB.textContent = 'An egg'; nameS.textContent = 'Something is moving inside'; picker.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false')); set('egg'); }
    kick();
  });
  tripB.addEventListener('click', () => { if (state === 'idle') { set('leave'); kick(); } });
  function write() {
    const inn = pick(HOSTS), gift = pick(GIFTS); letter.querySelector('.letter-body').textContent = `Dear visitor,\n\nI made it to ${inn}’s inn! ${inn} ${pick(ACTIONS)}. ${pick(EVENTS)}\n\nI brought you a ${gift}. I think I feel a little more ${pick(TRAITS)} now.\n\nLove,\n${cur}`; letter.hidden = false; $('#letter-close').focus({ preventScroll: true });
  }
  $('#letter-close').addEventListener('click', () => { letter.hidden = true; set('back'); tripB.focus({ preventScroll: true }); kick(); });

  function hearts(x, y) { if (calm.matches) return; for (let i = 0; i < 5; i++) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'heart'); s.innerHTML = '<path fill="currentColor" d="M12 21S3 14.500 3 8.500A4.800 4.800 0 0 1 12 6a4.800 4.800 0 0 1 9 2.500C21 14.500 12 21 12 21z"/>'; s.style.left = x + (Math.random() - .5) * 60 + 'px'; s.style.top = y + (Math.random() - .5) * 30 + 'px'; s.style.setProperty('--dx', (Math.random() - .5) * 120 + 'px'); s.style.animationDelay = i * 60 + 'ms'; s.addEventListener('animationend', () => s.remove()); stage.append(s); } }
  const ray = new T.Raycaster();
  function touch(x, y) { ray.setFromCamera(new T.Vector2(x / W * 2 - 1, 1 - y / H * 2), cam); const b = new T.Box3().setFromObject(hold); return ray.ray.intersectsBox(b.expandByScalar(.3)); }
  function doPat(x, y) { if (state === 'egg') return hatchB.click(); if (state !== 'idle') return; pat = clock; hearts(x, y); kick(); }
  canvas.addEventListener('pointerdown', e => { dragging = { x: e.clientX, y: e.clientY, last: e.clientX, moved: false }; });
  addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - dragging.last; dragging.last = e.clientX; if (Math.abs(e.clientX - dragging.x) > 6) dragging.moved = true; yaw += dx * .011; spin = dx * .011; kick(); });
  addEventListener('pointerup', e => { if (!dragging) return; const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (!dragging.moved && Math.abs(e.clientY - dragging.y) < 8 && touch(x, y)) doPat(x, y); dragging = null; });
  addEventListener('pointercancel', () => { dragging = null; });
  canvas.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') yaw -= .3; else if (e.key === 'ArrowRight') yaw += .3; else if (e.key === 'Enter' || e.key === ' ') { const p = hold.getWorldPosition(new T.Vector3()); p.y += 2; p.project(cam); doPat((p.x + 1) / 2 * W, (1 - p.y) / 2 * H); } else return; e.preventDefault(); kick(); });

  function size() {
    if (fly.on) return skySize();
    W = stage.clientWidth; H = stage.clientHeight; if (!W || !H) return; gl.setSize(W, H, false); cam.aspect = W / H;
    /* the moon always rises just above the controls */
    moon.style.top = $('.dock').getBoundingClientRect().top - stage.getBoundingClientRect().top - Math.min(48, W * .1) + 'px';
    /* world y = 0 sits on the moon's edge, x = 0 on its centre */
    const css = getComputedStyle(moon), ground = parseFloat(css.top) / H + .014, narrow = W < 900;
    const h = Math.max(narrow ? 11.5 : 10.4, 8.6 / cam.aspect), D = h / 2 / Math.tan(cam.fov * Math.PI / 360), cx = moon.offsetLeft / W + moon.offsetWidth / W / 2 - .5;
    cam.position.set(-cx * h * cam.aspect, (ground - .5) * h, D); cam.lookAt(cam.position.x, cam.position.y, 0); cam.updateProjectionMatrix(); wide = h * cam.aspect; const R = moon.offsetWidth / 2 * h / H; disc.scale.setScalar(R); disc.position.y = .014 * h - R; room(); kick();
  }
  /* the dragon needs ten units of sky, so it shrinks on a phone */
  function room() { const far = cur === 'Starlume'; turn.scale.setScalar(far ? Math.min(1, wide / 12.5) : 1); turn.position.x = far ? Math.min(1.2, Math.max(0, (wide - 12) * .14)) : 0; }
  const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3), tmp = new T.Vector3(), tan = new T.Vector3();
  function pose(t) {
    const P = pets[cur], A = P.parts, k = calm.matches ? 0 : 1, sq = Math.exp(-(clock - pat) * 5) * Math.sin((clock - pat) * 18) * .16;
    if (cur === 'Starlume') {
      const lift = Math.max(0, Math.exp(-(clock - pat) * 2)) * 2.2 * k;
      for (const g of Object.values(A)) { const u = (((t * 2.4 * k + START + lift - g.userData.home.z) / long) % 1 + 1) % 1, q = u * STEPS, i = q | 0; path.getPointAt(u, g.position); path.getTangentAt(u, tan); g.up.lerpVectors(ups[i % STEPS], ups[(i + 1) % STEPS], q - i).applyQuaternion(turn.quaternion); g.lookAt(P.root.localToWorld(tmp.copy(g.position).sub(tan))); }
      return;
    }
    hold.scale.set(1 - sq * .6, 1 + sq + Math.sin(t * 2.6) * .012 * k, 1 - sq * .6);
    for (const [n, g] of Object.entries(A)) {
      const h = g.userData.home; if (n === 'Head') g.rotation.set(Math.sin(t * 1.3) * .05 * k, Math.sin(t * .8) * .16 * k, Math.sin(t * 1.1) * .05 * k); else if (/^Tail/.test(n)) g.rotation.set(0, Math.sin(t * 4) * .3 * k, 0); else if (/^Ear/.test(n)) g.rotation.z = (n === 'EarL' ? 1 : -1) * Math.sin(t * 2.2) * .08 * k; else if (/^Wing/.test(n)) g.rotation.y = (h.x < 0 ? 1 : -1) * Math.sin(t * 9) * .5 * k; else if (/^Ante/.test(n)) g.rotation.x = Math.sin(t * 2) * .08 * k;
    }
    if (cur === 'Glimmerwing') hold.position.y = (.7 + Math.sin(t * 1.8) * .25) * (k || .5);
  }
  function step(now) {
    raf = 0; if (heavy > 7 && (odd = !odd)) { raf = requestAnimationFrame(step); return; } /* a phone that struggles draws every second frame */
    const began = performance.now(), dt = Math.max(0, Math.min(.1, (now - last) / 1000 || .016)); /* the first frame can be stamped before the click that asked for it */ last = now; clock += dt; if (fly.on) return flyStep(dt, began); const e = clock - since;
    if (!dragging) { yaw += spin; spin *= .93; if (cur !== 'Starlume' && state === 'idle' && !calm.matches) yaw += Math.cos(clock * .5) * dt * .12; }
    turn.rotation.y = yaw; if (state === 'idle') { hold.position.set(0, 0, 0); hold.rotation.set(0, 0, 0); } pose(clock);
    if (state === 'egg' && !calm.matches) hold.rotation.z = Math.sin(e * 11) * .09 * Math.max(0, Math.sin(e * 1.7));
    if (state === 'crack') { const d = calm.matches ? 0 : .9; hold.rotation.z = Math.sin(e * 38) * .14 * (d ? e / d : 0); if (e >= d) { const p = next; choose(p); set('pop'); name(p, 'fresh out of the egg'); } }
    if (state === 'pop') { const x = calm.matches ? 1 : e / .7, s = x >= 1 ? 1 : 1 + Math.pow(2, -9 * x) * Math.sin((x * 9 - .75) * 2.1) * -1; hold.scale.setScalar(Math.max(.01, s)); if (x >= 1) set('idle'); }
    if (state === 'leave') { const x = calm.matches ? 1 : e / 1.3, u = x * x; hold.position.y = u * 7; hold.position.x = u * 4; hold.scale.setScalar(Math.max(.001, 1 - u)); shade.visible = false; if (x >= 1) { set('away'); write(); } }
    if (state === 'away') hold.scale.setScalar(.001);
    if (state === 'back') { const x = calm.matches ? 1 : ease(e / .9); hold.position.y = (1 - x) * 7; hold.position.x = (1 - x) * 4; hold.scale.setScalar(Math.max(.001, x)); if (x >= 1) { shade.visible = cur !== 'Starlume'; set('idle'); } }
    gl.render(scene, cam); heavy += (Math.min(25, performance.now() - began) - heavy) * .08;
    const still = calm.matches && state !== 'crack' && state !== 'pop' && state !== 'leave' && state !== 'back' && !dragging && Math.abs(spin) < .0005 && clock - pat > 1.5;
    if ((on || fly.on) && !document.hidden && !still) raf = requestAnimationFrame(step);
  }
  /* ---------- the dragon over the whole page ----------
     The head leaves a trail and every segment follows it at its own distance, so it bends like one animal. */
  const D = pets.Starlume, parts = Object.values(D.parts), nose = Math.min(...parts.map(g => g.userData.home.z)), S = .5, sky = new T.Group(); sky.visible = false; scene.add(sky);
  const fly = { on: null }, freeB = $('#free'), callB = document.querySelector('#callback'), look = new T.Vector3(), lift = new T.Vector3();
  const world = (x, y) => new T.Vector3((x - W / 2) / H * fly.U, (H / 2 - y) / H * fly.U, 0);
  function skySize() { W = innerWidth; H = innerHeight; gl.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); gl.setSize(W, H, false); cam.aspect = W / H; fly.U = Math.max(13, 8.6 / cam.aspect); cam.position.set(0, 0, fly.U / 2 / Math.tan(cam.fov * Math.PI / 360)); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); }
  function takeOff(from) {
    Object.assign(fly, { on: true, back: cur, t: 0, d: 0, trail: [], up: new T.Vector3(0, .4, 1).normalize(), ang: Math.PI / 2, v: 5, aim: null });
    hold.clear(); turn.visible = false; D.root.scale.setScalar(S); D.root.position.set(0, 0, 0); D.root.rotation.set(0, 0, 0); sky.add(D.root); sky.visible = true; parts.forEach(g => g.scale.setScalar(.001));
    canvas.classList.add('fly'); canvas.tabIndex = -1; canvas.setAttribute('aria-hidden', 'true'); disc.visible = false; document.body.append(canvas); skySize(); fly.head = world(...from); set('fly'); kick();
  }
  function land() {
    const back = PETS.find(p => p.id === fly.back) || PETS[0]; fly.on = null; sky.visible = false; sky.clear(); turn.visible = true; parts.forEach(g => { g.scale.setScalar(1); g.up.set(0, 1, 0); g.rotation.set(0, 0, 0); });
    canvas.classList.remove('fly'); canvas.tabIndex = 0; canvas.removeAttribute('aria-hidden'); stage.insertBefore(canvas, $('.stage-ui')); gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); callB.hidden = true; dispatchEvent(new CustomEvent('starlume')); freeB.textContent = 'Set Starlume free'; put(back.id); name(back); set('idle'); size();
  }
  function trail(d, out, up) { const a = fly.trail; let i = a.length - 1; while (i > 0 && a[i - 1].d > d) i--; const q = a[i], p = a[Math.max(0, i - 1)], k = q.d > p.d ? Math.min(1, Math.max(0, (d - p.d) / (q.d - p.d))) : 1; out.lerpVectors(p.p, q.p, k); up?.lerpVectors(p.u, q.u, k); return out; }
  function flyStep(dt, now0) {
    fly.t += dt; const was = fly.head.clone();
    const a = fly.aim && fly.t - fly.seen < 6 ? fly.aim : world(W * (.5 + Math.cos(fly.t * .42) * .36), H * (.5 + Math.sin(fly.t * .77) * .32)), dx = a.x - fly.head.x, dy = a.y - fly.head.y, want = Math.atan2(dy, dx), off = Math.atan2(Math.sin(want - fly.ang), Math.cos(want - fly.ang)), max = 3 * dt;
    fly.ang += Math.max(-max, Math.min(max, off)); fly.v += (4.6 + Math.min(9, Math.hypot(dx, dy) * .9) - fly.v) * dt * 2.4; fly.head.x += Math.cos(fly.ang) * fly.v * dt; fly.head.y += Math.sin(fly.ang) * fly.v * dt; fly.head.z = Math.sin(fly.t * 1.4) * .9;
    const go = tmp.copy(fly.head).sub(was), n = go.length(); if (n > 1e-5) { go.divideScalar(n); fly.up.lerp(lift.set(0, 1, .55).normalize(), Math.min(1, dt * 1.6)); fly.up.addScaledVector(go, -fly.up.dot(go)).normalize(); fly.d += n; }
    fly.trail.push({ p: fly.head.clone(), u: fly.up.clone(), d: fly.d }); while (fly.trail.length > 4 && fly.trail[1].d < fly.d - 12 * S - 1) fly.trail.shift();
    for (const g of parts) { const at = fly.d - (g.userData.home.z - nose) * S, k = Math.min(1, Math.max(.001, at / .7)); g.scale.setScalar(k); if (at <= 0) continue; trail(at, tmp, g.up); trail(at - .22, look).sub(trail(at + .22, tan)); if (look.lengthSq() < 1e-8) look.copy(tmp).sub(fly.head); g.position.copy(tmp).divideScalar(S); g.updateMatrixWorld(); g.lookAt(look.normalize().add(tmp)); }
    dispatchEvent(new CustomEvent('starlume', { detail: { x: W / 2 + fly.head.x * H / fly.U, y: H / 2 - fly.head.y * H / fly.U } }));
    gl.render(scene, cam); heavy += (Math.min(25, performance.now() - now0) - heavy) * .08; if (!document.hidden) raf = requestAnimationFrame(step);
  }
  const aim = e => { if (fly.on) { fly.aim = world(e.clientX, e.clientY); fly.seen = fly.t; } };
  addEventListener('pointermove', aim, { passive: true }); addEventListener('pointerdown', aim, { passive: true });
  const callBack = () => { if (!fly.on) return; const here = document.activeElement === callB; land(); choose(PETS[0]); const r = freeB.getBoundingClientRect(); if (here && r.top > 0 && r.bottom < innerHeight) freeB.focus({ preventScroll: true }); };
  /* the floating button is only for when the one on the moon is out of sight */
  let near = false; new IntersectionObserver(es => { const en = es.at(-1); near = en.isIntersecting; callB.hidden = !fly.on || near; }).observe(freeB);
  freeB.hidden = calm.matches;
  freeB.addEventListener('click', () => { if (fly.on) return callBack(); choose(PETS[0]); const r = moon.getBoundingClientRect(); takeOff([r.left + r.width / 2, Math.min(innerHeight * .9, Math.max(innerHeight * .1, r.top))]); nameS.textContent = 'Legendary, out for a flight'; freeB.textContent = 'Call it back'; callB.hidden = near; });
  callB.addEventListener('click', callBack); addEventListener('keydown', e => { if (e.key === 'Escape') callBack(); });
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
  addEventListener('resize', () => { if (fly.on) skySize(); });
  const url = new URLSearchParams(location.search).get('pet'), first = PETS.find(p => p.id.toLowerCase() === url) || PETS[0];
  $('.dock').hidden = false; choose(first); size(); const ro = new ResizeObserver(size); ro.observe(stage); ro.observe($('.dock'));
  new IntersectionObserver(es => { const en = es.at(-1); on = en.isIntersecting; if (on) kick(); }).observe(stage);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (fly.on) land(); stage.dataset.state = 'still'; $('.dock').hidden = true; });
  stage.dataset.state = 'ready';
}
