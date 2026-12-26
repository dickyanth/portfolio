/* The haunted ward. The cursor is the flashlight, and each ghost follows its own rule from the game. */
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
import { pull } from './pets.js';

/* the heavy steps wait until the page stands still with the ward close by, so scrolling past costs nothing. Close by, after four seconds of waiting, they go on anyway */
let rolled = performance.now(), near = true, patience = 4000; addEventListener('scroll', () => { rolled = performance.now(); }, { passive: true });
const breathe = async () => { do { const t = performance.now(), busy = t - rolled < 160; await new Promise(r => setTimeout(r, near && !busy ? 0 : 60)); if (near && busy) patience -= performance.now() - t; } while (!near || (patience > 0 && performance.now() - rolled < 160)); };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3), smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const v3 = (x, y, z) => new T.Vector3(x, y, z);
const W = 19, H = 13.5, BACK = -40, EYE = 6; /* the ward, in the game's own units: a player is about 5 tall */

/* ---------- the models: numbers come as differences, see portfolio-tools/pack-ghosts.mjs ---------- */
async function load() {
  const zip = await pull(new URL('media/ghosts.bin', import.meta.url)), raw = await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const bytes = new Uint8Array(raw), n = new DataView(raw).getUint32(0, true), at = 4 + n, out = {};
  const words = ([o, l]) => { const k = l / 2, r = new Uint16Array(k); for (let i = 0; i < k; i++) r[i] = bytes[at + o + i] | bytes[at + o + k + i] << 8; return r; };
  const undo = (ref, k) => { const d = words(ref), m = d.length / k, a = new Float32Array(d.length); for (let c = 0; c < k; c++) for (let i = 0, p = 0; i < m; i++) { const v = d[c * m + i]; p += (v >>> 1) ^ -(v & 1); a[i * k + c] = p; } return a; };
  for (const m of JSON.parse(new TextDecoder().decode(bytes.subarray(4, at)))) {
    await breathe();
    const g = new T.BufferGeometry(), p = undo(m.p, 3), o = undo(m.o, 2), u = undo(m.u, 2), x = words(m.x), nor = new Float32Array(m.v * 3);
    for (let i = 0; i < m.v; i++) {
      for (let c = 0; c < 3; c++) p[i * 3 + c] = p[i * 3 + c] * m.q + m.min[c]; u[i * 2] /= 4095; u[i * 2 + 1] /= 4095;
      let a = (o[i * 2] - 127) / 127, b = (o[i * 2 + 1] - 127) / 127; const c = 1 - Math.abs(a) - Math.abs(b); if (c < 0) [a, b] = [(1 - Math.abs(b)) * (a < 0 ? -1 : 1), (1 - Math.abs(a)) * (b < 0 ? -1 : 1)]; const l = Math.hypot(a, b, c) || 1; nor[i * 3] = a / l; nor[i * 3 + 1] = b / l; nor[i * 3 + 2] = c / l;
    }
    for (let i = 0, top = 0; i < x.length; i++) { const v = top - x[i]; if (!x[i]) top++; x[i] = v; }
    g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('uv', new T.BufferAttribute(u, 2)); g.setIndex(new T.BufferAttribute(x, 1));
    if (m.w) { const w = undo(m.w, 3), j = new Uint8Array(m.v * 4), k = new Float32Array(m.v * 4); for (let i = 0; i < m.v; i++) { j[i * 4] = w[i * 3]; j[i * 4 + 1] = w[i * 3 + 1]; k[i * 4] = w[i * 3 + 2] / 255; k[i * 4 + 1] = 1 - k[i * 4]; } g.setAttribute('skinIndex', new T.BufferAttribute(j, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(k, 4)); }
    const map = new T.Texture(await createImageBitmap(new Blob([bytes.slice(at + m.t[0], at + m.t[0] + m.t[1])], { type: 'image/webp' }))); map.flipY = false; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
    out[m.n] = { g, map, bones: m.b, at: m.a };
  }
  return out;
}

/* ---------- paint for the room, made here so nothing has to be downloaded ---------- */
function paint(w, h, draw, repeat) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); } return t; }
let salt = 7; const rnd = () => { salt = (salt * 16807) % 2147483647; return salt / 2147483647; };
const blot = (x, X, Y, r, c, a) => { const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, `rgb(${c} / ${a})`); g.addColorStop(1, `rgb(${c} / 0)`); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); };
const speck = (x, w, h, n, c, a) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgb(${c} / ${rnd() * a})`; x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } };
const wallArt = (x, w, h) => {
  x.fillStyle = '#c3c8b4'; x.fillRect(0, 0, w, h); const y = h * .55; for (let i = 0; i < 16; i++) blot(x, rnd() * w, rnd() * y, 40 + rnd() * 90, '92 84 58', .16); /* damp */
  for (let i = 0; i < 9; i++) { const X = rnd() * w, l = 40 + rnd() * 150, g = x.createLinearGradient(0, 0, 0, l); g.addColorStop(0, 'rgb(70 62 44 / .3)'); g.addColorStop(1, 'rgb(70 62 44 / 0)'); x.fillStyle = g; x.fillRect(X, 0, 3 + rnd() * 9, l); }
  x.fillStyle = '#3f6b58'; x.fillRect(0, y, w, h - y); x.fillStyle = '#23362e'; x.fillRect(0, y - 4, w, 8); for (let i = 0; i < 14; i++) blot(x, rnd() * w, y + 40 + rnd() * (h - y), 24 + rnd() * 60, '16 30 24', .34);
  for (let i = 0; i < 8; i++) { const X = rnd() * w, Y = y + 20 + rnd() * (h - y - 60), r = 5 + rnd() * 15; x.fillStyle = '#a9ad97'; x.beginPath(); for (let k = 0; k < 9; k++) { const q = r * (.55 + rnd() * .6), a = k / 9 * 6.283; x.lineTo(X + Math.cos(a) * q * 1.5, Y + Math.sin(a) * q); } x.fill(); }
  x.fillStyle = '#1c2622'; x.fillRect(0, h - 14, w, 14); speck(x, w, h, 2600, '0 0 0', .13); speck(x, w, h, 1500, '255 255 240', .12);
};
const floorArt = (x, w, h) => { const n = 8, s = w / n; x.fillStyle = '#23211c'; x.fillRect(0, 0, w, h); for (let i = 0; i < n * n; i++) { const X = (i % n) * s, Y = (i / n | 0) * s, l = 108 + rnd() * 34 - ((i + (i / n | 0)) % 2) * 26; x.fillStyle = `rgb(${l * 1.02} ${l * .95} ${l * .8})`; x.fillRect(X + 1.5, Y + 1.5, s - 3, s - 3); if (rnd() > .86) { x.strokeStyle = 'rgb(20 16 12 / .6)'; x.beginPath(); x.moveTo(X + rnd() * s, Y + 2); x.lineTo(X + rnd() * s, Y + s * .5); x.lineTo(X + rnd() * s, Y + s - 2); x.stroke(); } } for (let i = 0; i < 14; i++) blot(x, rnd() * w, rnd() * h, 30 + rnd() * 70, '20 18 12', .34); speck(x, w, h, 2200, '0 0 0', .2); };
const doorArt = (x, w, h) => { x.fillStyle = '#2a1d15'; x.fillRect(0, 0, w, h); x.fillStyle = '#5d7a70'; x.fillRect(18, 20, w - 36, h - 24); for (let i = 0; i < 8; i++) blot(x, 18 + rnd() * (w - 36), rnd() * h, 30 + rnd() * 60, '18 28 24', .4); x.strokeStyle = 'rgb(20 32 28 / .7)'; x.lineWidth = 4; x.strokeRect(44, h * .56, w - 88, h * .34); x.fillStyle = '#10201e'; x.fillRect(w * .28, h * .16, w * .44, h * .24); x.strokeStyle = '#2f443d'; x.lineWidth = 8; x.strokeRect(w * .28, h * .16, w * .44, h * .24); x.fillStyle = '#b7a67a'; x.fillRect(w - 58, h * .5, 26, 8); speck(x, w, h, 900, '0 0 0', .22); };
const faceArt = (x, w, h) => { x.fillStyle = '#c99c78'; x.fillRect(0, 0, w, h); x.fillStyle = '#17130f'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(w / 2 + s * w * .055, h * .46, w * .016, h * .075, 0, 0, 7); x.fill(); } x.fillRect(w / 2 - w * .045, h * .7, w * .09, h * .022); };
const shirtArt = (x, w, h) => { x.fillStyle = '#2d6a4a'; x.fillRect(0, 0, w, h); x.fillStyle = '#e6e4d4'; x.font = '800 74px Mona Sans, sans-serif'; x.textAlign = 'center'; x.fillText('8', w / 2, h * .74); x.fillRect(0, h * .9, w, h * .035); for (let i = 0; i < 5; i++) blot(x, rnd() * w, rnd() * h, 40, '10 30 20', .3); };

export async function start(hall, calm) {
  const $ = s => hall.querySelector(s), view = $('.hall-view'), canvas = $('#ward'), film = $('#trailer'), figure = $('.hall-film'), room = hall.closest('.room'), title = room.querySelector('h2');
  const say = $('.hall-say'), count = $('.hall-count'), words = $('.hall-words'), lampB = $('#hall-light'), beanB = $('#hall-beans'), filmB = $('#hall-trailer'), againB = $('#hall-again'), playB = $('#hall-play'), soundB = $('#hall-sound'), backB = $('#hall-back');
  if (typeof DecompressionStream === 'undefined') throw new Error('old browser');
  /* bright light rolls off softly, and what is not lit is exactly the colour of the page */
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(/(vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{)[^}]*\}/, '$1 return 1.0 - exp( - color ); }');
  const nearby = new IntersectionObserver(es => { const en = es.at(-1); near = en.isIntersecting; }, { rootMargin: '900px 0px' }); nearby.observe(hall); await breathe();
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' }); gl.toneMapping = T.CustomToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  const night = new T.Color(getComputedStyle(room).getPropertyValue('--bg').trim()), floorOf = new T.Color(...['r', 'g', 'b'].map(k => -Math.log(1 - night[k]))); gl.setClearColor(night, 1);
  const kit = await load(); await breathe();
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, .5, 90), small = matchMedia('(max-width: 900px)');
  const cloth = (o) => new T.MeshLambertMaterial({ emissive: floorOf, ...o }), add = (o, ...p) => { o.position.set(...p); scene.add(o); return o; };

  /* ---------- the ward ---------- */
  const wall = paint(512, 512, wallArt, [3, 1]); wall.wrapS = T.MirroredRepeatWrapping; await breathe(); const wall2 = wall.clone(); wall2.repeat.set(2.8, 1); const tile = paint(512, 512, floorArt, [3, 4]); await breathe();
  const ground = new T.MeshStandardMaterial({ map: tile, emissive: floorOf, roughness: .42, metalness: 0 }), long = 56, mid = BACK + long / 2;
  const plane = (w, h, m, p, r) => { const o = add(new T.Mesh(new T.PlaneGeometry(w, h), m), ...p); o.rotation.set(...r); o.receiveShadow = true; return o; };
  plane(W * 2, long, ground, [0, 0, mid], [-Math.PI / 2, 0, 0]); plane(W * 2, H, cloth({ map: wall2 }), [0, H / 2, BACK], [0, 0, 0]); const side = cloth({ map: wall }); plane(long, H, side, [-W, H / 2, mid], [0, Math.PI / 2, 0]); plane(long, H, side, [W, H / 2, mid], [0, -Math.PI / 2, 0]); plane(W * 2, long, cloth({ color: 0x5b6058 }), [0, H, mid], [Math.PI / 2, 0, 0]);
  const door = cloth({ map: paint(256, 512, doorArt) }), leaf = new T.BoxGeometry(5, 9, .3); for (const [x, z, r] of [[-14.6, BACK + .1, 0], [14.6, BACK + .1, 0], [-W + .1, -14, 1], [-W + .1, -33, 1], [W - .1, -30, -1], [W - .1, -10, -1]]) { const d = add(new T.Mesh(leaf, door), x, 4.5, z); d.rotation.y = r * Math.PI / 2; d.receiveShadow = true; }
  const tube = cloth({ color: 0xcfd6c8 }), tubes = [-11, -22, -33].map(z => { const b = add(new T.Mesh(new T.BoxGeometry(7, .4, 1.2), tube), 0, H - .35, z); return b; });
  const thing = (name, p, r, s = 1) => { const o = add(new T.Mesh(kit[name].g, cloth({ map: kit[name].map, side: T.DoubleSide })), ...p); o.rotation.y = r; o.scale.setScalar(s); o.castShadow = o.receiveShadow = true; return o; };
  thing('furn_gurney', [-15.4, 0, -24], .12, 1.05); thing('furn_wheelchair', [8.6, 0, -31], -.7, 1.15); await breathe();

  /* ---------- the ghosts ---------- */
  function ghost(name, glow) {
    const k = kit[name], root = new T.Group(), body = new T.SkinnedMesh(k.g, cloth({ map: k.map, side: T.DoubleSide })), bones = k.bones.map(([n]) => Object.assign(new T.Bone(), { name: n })), B = {};
    k.bones.forEach(([n, up, x, y, z], i) => { const p = k.bones[up]; bones[i].position.set(x - (p?.[2] || 0), y - (p?.[3] || 0), z - (p?.[4] || 0)); bones[i].userData.home = bones[i].position.clone(); if (up >= 0) bones[up].add(bones[i]); B[n] = bones[i]; });
    const inner = new T.Group(); inner.add(bones[0], body); root.add(inner); scene.add(root); body.bind(new T.Skeleton(bones, k.bones.map(b => new T.Matrix4().makeTranslation(-b[2], -b[3], -b[4]))), new T.Matrix4()); body.frustumCulled = false; body.castShadow = true;
    const head = k.bones.find(b => b[0] === 'Head'), eyes = glow.map(([key, color, size]) => { const s = new T.Sprite(new T.SpriteMaterial({ map: spark, color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, toneMapped: false })), e = k.at[key]; s.position.set(e[0] - head[2], e[1] - head[3], e[2] - head[4] + .22); s.scale.setScalar(size); B.Head.add(s); return s; });
    return { name, root, inner, body, B, eyes, tall: k.g.boundingBox?.max.y ?? (k.g.computeBoundingBox(), k.g.boundingBox.max.y), p: root.position, found: false, dwell: 0, dark: 9, lit: false, since: 0, mode: 'hide', off: rnd() * 5 };
  }
  const spark = paint(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgb(255 255 255 / .75)'); g.addColorStop(1, 'rgb(255 255 255 / 0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const poc = ghost('pocong', [['EyeL', 0xdfe8ff, .42], ['EyeR', 0xdfe8ff, .42]]), kun = ghost('kuntilanak', [['EyeL', 0xff3b30, .5]]), gen = ghost('genderuwo', [['EyeL', 0xff6a2a, .75], ['EyeR', 0xff6a2a, .75]]), tuy = ghost('tuyul', [['EyeL', 0xe8f3ff, .3], ['EyeR', 0xe8f3ff, .3]]), all = [poc, kun, gen, tuy]; await breathe();
  gen.body.castShadow = false; /* in the game it has no shadow either */
  const crown = thing('relic_mahkota', [0, 0, 0], 0, 1.15), CROWN = v3(-15.3, 3.2, -22.6);

  /* two friends who look the same. One of them is the Genderuwo */
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), skin = cloth({ color: 0xc99c78 }), shirt = cloth({ map: paint(128, 128, shirtArt) }), sleeve = cloth({ color: 0x2d6a4a }), jeans = cloth({ color: 0x2b3140 }), hair = cloth({ color: 0x3a2418 }), face = cloth({ map: paint(512, 128, faceArt) });
  const skull = new T.LatheGeometry([[0, -.62], [.42, -.62], [.58, -.52], [.62, -.34], [.62, .34], [.58, .52], [.42, .62], [0, .62]].map(p => new T.Vector2(...p)), 28), G = { torso: box(2, 2, 1), arm: box(.96, 1.25, .96), hand: box(.94, .75, .94), leg: box(.97, 2, .97), hair: box(1.36, .5, 1.36), lock: box(.48, .34, .3) };
  function friend() {
    const root = new T.Group(), head = new T.Group(), put = (g, m, x, y, z, to = root) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    put(G.torso, shirt, 0, 3, 0); for (const s of [-1, 1]) { put(G.arm, sleeve, s * 1.5, 3.37, 0); put(G.hand, skin, s * 1.5, 2.37, 0); put(G.leg, jeans, s * .5, 1, 0); }
    put(skull, face, 0, 0, 0, head).rotation.y = Math.PI; put(G.hair, hair, 0, .62, -.08, head); put(G.lock, hair, -.4, .56, .52, head).rotation.z = .3; put(G.lock, hair, .1, .6, .56, head).rotation.z = -.2; put(G.lock, hair, .46, .55, .46, head).rotation.z = .15; head.position.y = 4.62; root.add(head); scene.add(root); root.userData.head = head; return root;
  }
  const real = friend(), fake = friend(), layer = (o, n) => o.traverse(c => c.layers.set(n)); layer(fake, 1); fake.traverse(c => { c.castShadow = false; });
  const puffs = Array.from({ length: 14 }, () => { const s = new T.Sprite(new T.SpriteMaterial({ map: spark, color: 0x59685f, transparent: true, depthWrite: false, opacity: 0 })); scene.add(s); return s; });

  /* ---------- the mirror, which shows the Genderuwo as it is ---------- */
  const glassAt = v3(12.8, 5.1, -21), frame = add(new T.Group(), ...glassAt), wood = cloth({ color: 0x5a3d26 }), GW = 5, GH = 8.4, rt = new T.WebGLRenderTarget(320, 540, { samples: 0 }); rt.isXRRenderTarget = true; rt.texture.colorSpace = T.SRGBColorSpace; /* finished colours go straight in, so the mirror needs no second set of shaders */
  for (const [w, h, x, y] of [[GW + 1, .5, 0, GH / 2 + .25], [GW + 1, .5, 0, -GH / 2 - .25], [.5, GH, -GW / 2 - .25, 0], [.5, GH, GW / 2 + .25, 0]]) { const o = new T.Mesh(box(w, h, .5), wood); o.position.set(x, y, 0); o.castShadow = o.receiveShadow = true; frame.add(o); } const back = new T.Mesh(box(GW + .6, GH + .6, .2), wood); back.position.z = -.25; back.castShadow = true; frame.add(back);
  const glassM = new T.Matrix4(), glass = new T.Mesh(new T.PlaneGeometry(GW, GH), new T.ShaderMaterial({ toneMapped: false, uniforms: { map: { value: rt.texture }, m: { value: glassM }, k: { value: 0 }, base: { value: night.clone().convertLinearToSRGB() } }, vertexShader: 'uniform mat4 m; varying vec4 u; varying vec2 q; void main() { q = uv; u = m * vec4(position, 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform sampler2D map; uniform vec3 base; uniform float k; varying vec4 u; varying vec2 q; void main() { vec3 c = texture2DProj(map, u).rgb; float e = smoothstep(0., .09, min(min(q.x, 1. - q.x), min(q.y, 1. - q.y) * 1.6)); gl_FragColor = vec4(mix(base, c * vec3(.93, 1., .97), (.35 + .65 * e) * k), 1.); }' })); glass.position.z = .02; frame.add(glass);
  const mcam = new T.PerspectiveCamera(); mcam.layers.enable(2); cam.layers.enable(1);
  const nrm = v3(0, 0, 1), eye = v3(0, 0, 0), look = v3(0, 0, 0), q4 = new T.Vector4(), crop = new T.Matrix4(), cut = new T.Plane(), a3 = v3(0, 0, 0), b3 = v3(0, 0, 0);
  function reflect() {
    nrm.set(0, 0, 1).applyQuaternion(frame.quaternion); eye.copy(glassAt).sub(cam.position).reflect(nrm).negate().add(glassAt);
    look.set(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position); look.copy(a3.copy(glassAt).sub(look).reflect(nrm).negate().add(glassAt)); mcam.position.copy(eye); mcam.up.set(0, 1, 0).reflect(nrm); mcam.lookAt(look); mcam.projectionMatrix.copy(cam.projectionMatrix); mcam.updateMatrixWorld();
    let l = 1, r = -1, b = 1, t = -1; for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { a3.set(x * GW / 2, y * GH / 2, 0).applyMatrix4(glass.matrixWorld).applyMatrix4(mcam.matrixWorldInverse).applyMatrix4(mcam.projectionMatrix); l = Math.min(l, a3.x); r = Math.max(r, a3.x); b = Math.min(b, a3.y); t = Math.max(t, a3.y); } l = Math.max(l, -1); r = Math.min(r, 1); b = Math.max(b, -1); t = Math.min(t, 1); if (r - l < .01 || t - b < .01) return; /* only the glass itself, so every pixel counts */
    mcam.projectionMatrix.premultiply(crop.set(2 / (r - l), 0, 0, -(r + l) / (r - l), 0, 2 / (t - b), 0, -(t + b) / (t - b), 0, 0, 1, 0, 0, 0, 0, 1));
    glassM.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mcam.projectionMatrix).multiply(mcam.matrixWorldInverse).multiply(glass.matrixWorld);
    cut.setFromNormalAndCoplanarPoint(nrm, glassAt).applyMatrix4(mcam.matrixWorldInverse); q4.set(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant); const P = mcam.projectionMatrix.elements, z = q4.dot({ x: (Math.sign(q4.x) + P[8]) / P[0], y: (Math.sign(q4.y) + P[9]) / P[5], z: -1, w: (1 + P[10]) / P[14] }); q4.multiplyScalar(2 / z); P[2] = q4.x; P[6] = q4.y; P[10] = q4.z + 1; P[14] = q4.w;
    glass.visible = dust.visible = false; const auto = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; gl.setRenderTarget(rt); gl.clear(); gl.render(scene, mcam); gl.setRenderTarget(null); gl.shadowMap.autoUpdate = auto; glass.visible = dust.visible = true;
  }

  /* ---------- light ---------- */
  const cookie = paint(256, 256, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256); const g = x.createRadialGradient(128, 128, 0, 128, 128, 126); for (const [at, c] of [[0, '#fff'], [.3, '#f1e6cd'], [.55, '#a89c84'], [.74, '#8d8371'], [.84, '#766d5f'], [.93, '#2b2722'], [1, '#000']]) g.addColorStop(at, c); x.fillStyle = g; x.fillRect(0, 0, 256, 256); });
  const torch = new T.SpotLight(0xfff0d0, 0, 0, .27, .35, 1); torch.map = cookie; torch.castShadow = true; torch.shadow.mapSize.set(1024, 1024); torch.shadow.camera.near = 2; torch.shadow.camera.far = 70; torch.shadow.bias = -.002; torch.shadow.normalBias = .06; torch.shadow.radius = 3; scene.add(torch, torch.target);
  const bounce = new T.SpotLight(0xe6f2e6, 0, 0, .34, 1, 1); scene.add(bounce, bounce.target); const sky = new T.HemisphereLight(0xe9f2df, 0x6b6a58, 0); scene.add(sky);
  for (const l of [torch, bounce, sky]) l.layers.enableAll();
  const DUST = 110, dustG = new T.BufferGeometry(), dp = new Float32Array(DUST * 3); for (let i = 0; i < DUST; i++) dp.set([(rnd() - .5) * 30, rnd() * 12, -5 - rnd() * 26], i * 3); dustG.setAttribute('position', new T.BufferAttribute(dp, 3));
  const dustU = { t: { value: 0 }, from: { value: v3(0, 0, 0) }, dir: { value: v3(0, 0, -1) }, k: { value: 0 }, s: { value: 1 } }, dust = new T.Points(dustG, new T.ShaderMaterial({ uniforms: dustU, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'uniform float t, s, k; uniform vec3 from, dir; varying float a; void main() { vec3 p = position + vec3(sin(t * .21 + position.y * 3.), sin(t * .17 + position.x), cos(t * .13 + position.z)) * .9; vec3 d = normalize(p - from); a = smoothstep(.968, .992, dot(d, dir)) * k; vec4 m = modelViewMatrix * vec4(p, 1.); gl_PointSize = s * 1.7 / -m.z; gl_Position = projectionMatrix * m; }', fragmentShader: 'varying float a; void main() { float r = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .94, .8) * a * .5 * smoothstep(.5, .1, r), 1.); }' })); dust.frustumCulled = false; scene.add(dust);

  /* ---------- beans, and the wall the trailer plays on ---------- */
  const BEANS = 30, beans = new T.InstancedMesh(new T.SphereGeometry(.17, 8, 6), cloth({ color: 0x93b83e }), BEANS), bean = Array.from({ length: BEANS }, () => ({ p: v3(0, -5, 0), v: v3(0, 0, 0) })), heap = v3(0, 0, -14), m4 = new T.Matrix4(); beans.castShadow = true; beans.frustumCulled = false; beans.visible = false; scene.add(beans);
  const reel = new T.VideoTexture(film); reel.colorSpace = T.SRGBColorSpace; const SW = 19.2, SH = 10.8, SY = 7.1, sheet = add(new T.Mesh(new T.PlaneGeometry(SW, SH), new T.MeshBasicMaterial({ color: 0x000000, toneMapped: false })), 0, SY, BACK + .4); sheet.visible = false;

  /* ---------- where everyone is ---------- */
  let mode = 'dark', lit = 0, wantLit = 0, clock = 0, last = 0, raf = 0, on = true, w = 1, h = 1, yaw = 0, dolly = 0, ready = false, inside = false, touched = false, moved = -99, tip = 0, slow = 0, level = 0, skip = false, frames = 0, climbs = 2, back2 = 'dark', shown = '', hintAt = 14, step = 0;
  const ndc = new T.Vector2(.1, .1), ray = v3(0, 0, -1), spot = v3(0, 4, -30), goal = v3(0, 4, -30), seenGlass = { k: 0 }, home = {}, touch = matchMedia('(hover: none)');
  function deal() { /* the two friends swap places at random, so a second visit is not the same */
    const s = Math.random() < .5 ? 1 : -1; home.real = v3(.6 - s * 2.6, 0, -25); home.fake = v3(.6 + s * 2.6, 0, -25); home.poc = v3(-12.2, 0, -36.5); home.kun = v3(13.4, .5, -35); home.tuy = v3(-15.6, 0, -27.2);
    for (const g of all) { g.found = false; g.dwell = 0; g.dark = 9; g.mode = 'hide'; g.since = clock; g.go = 0; g.inner.scale.set(1, 1, 1); g.inner.position.set(0, 0, 0); }
    poc.p.copy(home.poc); kun.p.copy(home.kun); tuy.p.copy(home.tuy); gen.p.copy(home.fake); real.position.copy(home.real); fake.position.copy(home.fake); kun.stop = 0; tuy.spot = 0; seenGlass.k = 0; beans.visible = false; crownTo('gurney'); crown.userData.back = 0; crown.userData.owed = false; disguise(true);
    a3.copy(cam.position).setZ(0).sub(glassAt).normalize(); b3.copy(home.fake).setY(4.6).sub(glassAt).normalize(); frame.rotation.set(0, 0, 0); nrm.copy(a3).add(b3).setY(0).normalize(); frame.rotation.y = Math.atan2(nrm.x, nrm.z); frame.updateMatrixWorld(true); bounce.position.copy(glassAt).addScaledVector(nrm, .8); bounce.target.position.copy(home.fake).setY(4.4);
  }
  function disguise(v) { gen.masked = v; fake.visible = v; gen.root.traverse(c => c.layers.set(v ? 2 : 0)); }
  function crownTo(place) { crown.userData.at = place; if (place === 'head') { tuy.B.Head.add(crown); crown.position.set(0, 1.05, -.1); crown.rotation.set(-.12, 0, 0); crown.scale.setScalar(1.05); } else { scene.add(crown); crown.position.copy(CROWN); crown.rotation.set(0, .4, 0); crown.scale.setScalar(1.15); } }
  const smoke = p => puffs.forEach((s, i) => { s.userData = { t: clock + i * .015, x: p.x + (rnd() - .5) * 3, y: 1 + rnd() * 6, z: p.z + 1.2 + rnd(), r: 3 + rnd() * 3 }; });

  /* ---------- telling ---------- */
  const tell = (t) => { if (t !== shown) { shown = t; say.textContent = t; } };
  const total = () => all.filter(g => g.found).length;
  const hint = () => touch.matches ? 'Your finger is the flashlight. Four ghosts are hiding in this ward.' : 'Your cursor is the flashlight. Four ghosts are hiding in this ward.';
  function buttons() {
    const n = total(), film2 = mode === 'film', bright = mode === 'bright'; count.textContent = mode === 'dark' ? `${n} of 4 found` : 'All four ghosts'; hall.dataset.mode = mode;
    lampB.hidden = film2; lampB.textContent = bright ? 'Turn them off again' : 'Turn the lights on'; filmB.hidden = film2 || !(bright || n === 4); beanB.hidden = film2 || bright || !tuy.found; againB.hidden = film2 || bright || !n; playB.hidden = soundB.hidden = backB.hidden = !film2;
    filmB.classList.toggle('btn--solid', !bright && n === 4); lampB.classList.toggle('btn--solid', bright || (n < 4 && beanB.hidden)); beanB.classList.toggle('btn--solid', n < 4);
    hall.querySelectorAll('[data-ghost]').forEach(li => li.classList.toggle('on', bright || film2 || all.find(g => g.name === li.dataset.ghost).found));
  }
  const keep = (was, to) => { if (was && (document.activeElement === document.body || document.activeElement?.hidden || document.activeElement === was) && was.hidden) to.focus({ preventScroll: true }); };
  function word(text, p, size, wide, id) {
    b3.copy(p).project(cam); if (b3.z > 1 || Math.abs(b3.x) > 1.1) return; let e = id && words.querySelector(`[data-id="${id}"]`); if (!e) { e = document.createElement('b'); if (id) e.dataset.id = id; else { while (words.children.length > 5) words.firstChild.remove(); e.addEventListener('animationend', () => e.remove()); } words.append(e); }
    e.textContent = text; e.style.cssText = `left:${clamp((b3.x + 1) / 2 * w, 30, w - 30)}px;top:${clamp((1 - b3.y) / 2 * h, 24, h - 24)}px;font-size:${size}rem;font-stretch:${wide}%;` + (id ? 'animation:none' : `--dx:${(Math.random() - .5) * 50}px`);
  }
  const hush = id => words.querySelector(`[data-id="${id}"]`)?.remove();

  function find(g) {
    g.found = true; g.since = clock; tip = clock + 3.2; hintAt = clock + 16; const n = total();
    if (g === poc) { g.mode = 'hop'; tell('It has seen you. It hops closer for as long as your light is on it.'); }
    if (g === kun) { g.mode = 'laugh'; g.go = 0; tell('A loud laugh, so she is still far away. Look away and she comes closer.'); }
    if (g === gen) { unmask(); tell('No shadow. That was never your friend.'); }
    if (g === tuy) { g.mode = 'grab'; tell('He is after your best relic. Mung beans will stop him, because he has to count them.'); }
    if (n === 4) { tip = clock + 7; g.last = true; } buttons();
  }
  function unmask() { smoke(home.fake); disguise(false); gen.mode = 'rise'; gen.since = clock; }

  /* ---------- how each of them moves ---------- */
  const rest = g => { for (const k in g.B) g.B[k].rotation.set(0, 0, 0); }, faceTo = (g, x, z, k) => { const want = Math.atan2(x - g.p.x, z - g.p.z), d = Math.atan2(Math.sin(want - g.root.rotation.y), Math.cos(want - g.root.rotation.y)); g.root.rotation.y += d * k; };
  const watch = (g, max, up = 0) => { a3.copy(mode === 'bright' ? spot : cam.position); if (mode === 'bright') a3.z = Math.max(a3.z, g.p.z + 7); const yawTo = Math.atan2(a3.x - g.p.x, a3.z - g.p.z) - g.root.rotation.y; g.turn = mix(g.turn || 0, clamp(Math.atan2(Math.sin(yawTo), Math.cos(yawTo)), -max, max), .1); g.nod = mix(g.nod || 0, clamp((g.tall * .9 - a3.y) * .05, -.3, .35), .1); g.B.Head.rotation.y += g.turn; g.B.Head.rotation.x += g.nod + up; };
  function movePoc(t, dt) {
    const g = poc, near = b3.set(-4.6, 0, -14.5), HOP = .62; rest(g);
    if (g.mode === 'hop' || g.mode === 'home') {
      const goal2 = g.mode === 'hop' ? near : home.poc, d = Math.hypot(goal2.x - g.p.x, goal2.z - g.p.z);
      if (g.mode === 'hop' && !g.lit && g.dark > .9 && g.go === 0) { g.mode = 'lost'; g.since = t; if (g.p.distanceTo(home.poc) > 3 && !g.last && t > tip) tell('You broke its line of sight, so it lost you.'); }
      else if (d > .3 || g.go > 0) { g.go += dt / HOP; const s = Math.min(d, dt / HOP * 2.7) * (g.go > .2 && g.go < .8 ? 1.65 : 0); if (d > .01) { g.p.x += (goal2.x - g.p.x) / d * s; g.p.z += (goal2.z - g.p.z) / d * s; } if (g.go >= 1) { g.go = 0; } }
      else if (g.mode === 'home') g.mode = g.found ? 'wait' : 'hide';
    } else if (g.mode === 'lost' && t - g.since > 1.6) g.mode = 'home'; if ((g.mode === 'lost' || g.mode === 'home' || g.mode === 'wait') && g.lit && g.go === 0) { g.mode = 'hop'; }
    const u = g.go, air = clamp((u - .2) / .6, 0, 1), y = Math.sin(air * Math.PI), land = u > .8 ? Math.sin((u - .8) / .2 * Math.PI) : 0, crouch = u > 0 && u < .2 ? Math.sin(u / .2 * Math.PI) : 0, sq = (land + crouch) * .07; g.p.y = y * 1.5; g.inner.scale.set(1 + sq * .7, 1 - sq + y * .03, 1 + sq * .7);
    const sway = Math.sin(t * .9) * .03; g.B.Spine1.rotation.set(crouch * .12 - y * .06, 0, sway); g.B.Spine2.rotation.set(crouch * .14 - y * .08, 0, sway); g.B.Head.rotation.set(land * .22 - y * .16, 0, Math.sin(t * .7) * .07); g.B.Knot.rotation.set(land * .5 - y * .4, 0, Math.sin(t * 2.1) * .06 + land * .2); faceTo(g, g.mode === 'home' ? home.poc.x : cam.position.x, g.mode === 'home' ? home.poc.z - 1 : cam.position.z, .12); watch(g, .5);
  }
  const STOPS = [null, v3(9.4, .5, -26), v3(4.6, .4, -13.5)];
  function moveKun(t, dt) {
    const g = kun; rest(g); const at = g.stop ? STOPS[g.stop] : home.kun;
    if (g.mode === 'laugh') {
      if (!g.lit && g.dark > 1.7 && g.stop < 2) { g.stop++; g.dark = 0; g.go = t; } /* she only moves while nobody is looking */
      if (!g.lit && g.stop) g.p.lerp(at, Math.min(1, dt * 3.4)); else if (g.p.distanceTo(at) > .2) g.p.lerp(at, Math.min(1, dt * .5));
      if (g.stop === 2 && t > tip && !g.told && total() < 4) { g.told = true; tip = t + 5; tell('Now her laugh is soft, so she is right here. Shine your light on the mirror.'); }
      if (seenGlass.k > .55 && g.stop) { g.mode = 'flee'; g.since = t; if (total() < 4 || t > tip) { tell('She saw the mirror, and fled.'); tip = t + 4; } }
      if (t - (g.ha || 0) > (g.stop === 2 ? 2.1 : 1.5)) { g.ha = t; a3.copy(g.p); a3.y += 7.6; const near = g.stop === 2 && g.p.distanceTo(at) < 3; for (let i = 0; i < 3; i++) word('hi', a3.clone().add(v3((i - 1) * (near ? .8 : 3.2), i % 2 * (near ? .25 : 1), 0)), near ? 1.1 : g.stop ? 2.2 : 4, near ? 75 : 125); }
    }
    if (g.mode === 'flee') { const k = (t - g.since) / 1.1; g.p.z -= dt * 30 * smooth(k); g.p.y += dt * 9 * k; g.p.x += dt * 9 * k; g.inner.scale.setScalar(Math.max(.001, 1 - ease(k - .1))); if (k >= 1.1) { g.mode = 'laugh'; g.stop = 0; g.dark = 0; g.told = false; g.p.copy(home.kun); g.inner.scale.setScalar(1); } }
    const near = g.stop === 2 ? 1 : 0; g.reach = mix(g.reach || 0, near, .05); g.inner.position.y = Math.sin(t * 1.1) * .22; g.B.Chest.rotation.set(.05, 0, Math.sin(t * .8) * .03); g.B.Head.rotation.set(0, 0, .16 + Math.sin(t * .6) * .1 + (g.mode === 'laugh' && t - g.ha < .7 ? Math.sin((t - g.ha) * 26) * .045 : 0)); g.B.UpperArmR.rotation.set(-.5 * g.reach + Math.sin(t) * .05, 0, 0); g.B.ForearmR.rotation.x = -.3 * g.reach; g.B.UpperArmL.rotation.set(-1.1 * g.reach, 0, .1 * g.reach); g.B.HairFront.rotation.set(Math.sin(t * .9) * .05, 0, Math.sin(t * .7) * .04); g.B.HairBack.rotation.x = Math.sin(t * .8) * .06; g.B.Skirt1.rotation.set(Math.sin(t * 1.1) * .05, 0, Math.sin(t * .9) * .05); g.B.Skirt2.rotation.set(Math.sin(t * 1.1 - .8) * .09, 0, Math.sin(t * .9 - .8) * .08); faceTo(g, cam.position.x, cam.position.z, .1); watch(g, .5);
  }
  function moveGen(t) {
    const g = gen; rest(g); const e = t - g.since; let up = 0;
    if (g.mode === 'rise') { const k = clamp(e / .55, 0, 1), s = mix(.42, 1, 1 + 1.9 * Math.pow(k - 1, 3) + .9 * Math.pow(k - 1, 2)); g.inner.scale.set(s, s, s); up = smooth(e / .4) * (1 - smooth((e - 1.7) / .9)); if (e > 2.8 && !g.lit && g.dark > 2.4 && mode === 'dark' && !g.last) { smoke(home.fake); g.mode = 'mask'; g.since = t; disguise(true); if (t > tip) tell('It has put your friend’s face back on. The mirror still knows.'); } }
    if (g.mode === 'mask' && g.lit && e > .8) unmask(); if (g.masked) g.inner.scale.setScalar(1);
    const b = Math.sin(t * 1.4); g.B.Chest.rotation.x = b * .025; g.B.Spine.rotation.z = Math.sin(t * .5) * .03; for (const [s, k] of [['L', 1], ['R', -1]]) { g.B['UpperArm' + s].rotation.set(-up * .5 + Math.sin(t * .8 + k) * .06, 0, k * (up * 1.25 + .06)); g.B['Forearm' + s].rotation.set(-up * .5 - .08, 0, k * up * .5); } g.B.Head.rotation.set(-up * .15, 0, Math.sin(t * .6) * .04); faceTo(g, cam.position.x, cam.position.z, .1); watch(g, .6);
  }
  const SPOTS = [v3(7.4, 0, -15.5), v3(-7.5, 0, -17), v3(1.6, 0, -13.5)], SIT = v3(0, 0, 0);
  function moveTuy(t, dt) {
    const g = tuy; rest(g); let run = 0, sit = g.mode === 'hide' ? .55 : 0; const e = t - g.since, to = g.mode === 'run' ? SPOTS[g.spot] : g.mode === 'fetch' ? SIT.copy(heap).add(b3.set(1.5, 0, -1.7)) : null;
    if (g.mode === 'grab') { const k = clamp(e / .8, 0, 1); g.p.set(mix(home.tuy.x, -13.2, k), Math.sin(k * Math.PI) * 2.6, mix(home.tuy.z, -21, k)); if (k > .55 && crown.userData.at !== 'head') crownTo('head'); if (k >= 1) { g.mode = 'run'; g.spot = 0; g.p.y = 0; } }
    if (to) { const d = Math.hypot(to.x - g.p.x, to.z - g.p.z), s = Math.min(d, dt * 12.5); run = d > .15 ? 1 : 0; if (d > .01) { g.p.x += (to.x - g.p.x) / d * s; g.p.z += (to.z - g.p.z) / d * s; faceTo(g, to.x, to.z, .3); } if (!run) { g.mode = g.mode === 'run' ? 'tease' : 'count'; g.since = t; g.n = 0; } }
    if (g.mode === 'tease') { faceTo(g, cam.position.x, cam.position.z, .16); g.p.y = Math.abs(Math.sin(e * 5.4)) * .32; if (g.lit && e > 1.5) { g.spot = (g.spot + 1) % 3; g.mode = 'run'; g.p.y = 0; } }
    if (g.mode === 'count') { sit = 1; faceTo(g, heap.x, heap.z + 1.4, .2); const n = Math.floor(e / .36) + 1; if (n !== g.n) { g.n = n; } a3.copy(g.p); a3.y += 4.4; word(String((n - 1) % BEANS + 1), a3, 1.9, 112, 'beans'); if (crown.userData.at === 'head' && e > .9) { crownTo('gurney'); crown.userData.back = t; } }
    if (crown.userData.back) { const k = clamp((t - crown.userData.back) / .9, 0, 1); crown.position.lerpVectors(a3.copy(g.p).setY(4), CROWN, smooth(k)); crown.position.y += Math.sin(k * Math.PI) * 5; crown.rotation.y = .4 + k * 6.283; if (k >= 1) { crown.userData.back = 0; crown.rotation.y = .4; } }
    if (g.mode === 'hide') faceTo(g, cam.position.x, cam.position.z, 1);
    g.sit = mix(g.sit || 0, sit, .16); const s = g.sit, c = t * 15, tap = g.mode === 'count' ? Math.max(0, Math.sin(t * 17.45)) : 0; g.inner.position.y = -s * .62 + (run ? Math.abs(Math.sin(c)) * .18 : 0); g.B.Spine.rotation.x = s * .35 + run * .25; g.B.Chest.rotation.x = s * .2; g.B.Head.rotation.set(-s * .2 - run * .3 + tap * .1, 0, Math.sin(t * 2.3) * .06);
    for (const [k, d] of [['L', 1], ['R', -1]]) { const r = Math.sin(c) * d * run; g.B['Thigh' + k].rotation.x = r * .9 - s * 1.35; g.B['Shin' + k].rotation.x = Math.max(0, -r) * 1.1 + s * 1.75; g.B['Foot' + k].rotation.x = -s * .4; g.B['UpperArm' + k].rotation.x = -r * .7 - run * .3 - s * .3; } g.B.ForearmR.rotation.x = -tap * .5; if (g.mode !== 'count') watch(g, .8); else hush.on = true; if (g.mode !== 'count' && hush.on) { hush.on = false; hush('beans'); }
  }
  function moveBeans(dt) { if (!beans.visible) return; bean.forEach((b, i) => { if (b.p.y > .17 || Math.abs(b.v.y) > .4) { b.v.y -= 38 * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < .17) { b.p.y = .17; b.v.y *= -.34; b.v.x *= .6; b.v.z *= .6; } } beans.setMatrixAt(i, m4.makeTranslation(b.p.x, b.p.y, b.p.z)); }); beans.instanceMatrix.needsUpdate = true; }

  /* ---------- lights on: caught, in a row, looking at you ---------- */
  const ROW = [[poc, -10.2, -25], [tuy, -5.2, -20.5], [gen, 1.9, -26], [kun, 9.2, -24.5]];
  function pose(t, seated) {
    const k = Math.min(1, Math.tan(cam.fov * Math.PI / 360) * cam.aspect * 25 / 12.6), rim = SH / 2 / (cam.position.z - BACK - .4);
    ROW.forEach(([g, x, z], i) => { rest(g); g.inner.position.set(0, 0, 0); g.inner.scale.set(1, 1, 1);
      if (seated) { const d = 8.4, wide = Math.tan(cam.fov * Math.PI / 360) * cam.aspect * d; g.p.set([-.72, -.3, .24, .7][i] * wide, SY - rim * d - g.tall + [.55, .4, .2, .5][i] + Math.sin(t * 1.3 + i) * .05, cam.position.z - d); g.root.rotation.y = Math.PI - [-.3, -.12, .1, .3][i]; g.B.Head.rotation.z = Math.sin(t * .7 + i * 2) * .08; return; }
      g.p.set(x * k, g === kun ? .4 + Math.sin(t * 1.1) * .15 : 0, z - (1 - k) * 8); g.root.rotation.y = Math.atan2(-g.p.x, -g.p.z) * .8; const b = Math.sin(t * 1.3 + i * 1.7); if (g.B.Chest) g.B.Chest.rotation.x = b * .025; g.B.Head.rotation.z = Math.sin(t * .5 + i) * .05 + (g === kun ? .1 : 0); if (g === gen) { g.B.UpperArmL.rotation.z = .1 + b * .02; g.B.UpperArmR.rotation.z = -.1 - b * .02; } if (g === kun) { g.B.Skirt2.rotation.x = b * .07; g.B.HairBack.rotation.x = b * .04; } watch(g, g === kun ? .3 : .75); });
  }
  let kept = null;
  function setMode(m) { /* what the search looked like is kept, so turning the lights off puts everything back */
    if (m === mode) return; if (mode === 'dark') { kept = all.map(g => ({ p: g.p.clone(), y: g.root.rotation.y, masked: gen.masked, s: g.inner.scale.clone() })); hush('beans'); hush.on = false; words.textContent = ''; }
    const from = mode; mode = m; swapped = performance.now(); fresh = true; real.visible = m === 'dark'; beans.visible = m === 'dark' && (tuy.mode === 'count' || tuy.mode === 'fetch'); sheet.visible = m === 'film'; frame.visible = m !== 'film';
    if (m === 'dark') { all.forEach((g, i) => { g.p.copy(kept[i].p); g.root.rotation.y = kept[i].y; g.inner.scale.copy(kept[i].s); g.lit = false; g.dark = 0; }); disguise(kept[2].masked); seenGlass.k = 0; } else { disguise(false); if (crown.userData.at === 'head' || crown.userData.back) { crownTo('gurney'); crown.userData.back = 0; crown.userData.owed = tuy.found && tuy.mode !== 'count'; } }
    if (m === 'dark' && crown.userData.owed) { crownTo('head'); crown.userData.owed = false; } wantLit = m === 'bright' ? 1 : 0; if (from === 'film') film.pause(); buttons();
  }

  /* ---------- one frame ---------- */
  const deg = Math.PI / 180;
  function aim(dt) {
    const idle = !touched || (clock - moved > 14 && !inside && !touch.matches && document.activeElement !== canvas); if (idle && mode === 'dark') ndc.set(Math.sin(clock * .42) * .72, Math.sin(clock * .77) * .3 - .02);
    const half = Math.atan(Math.tan(cam.fov * deg / 2) * cam.aspect), reach = mode === 'film' ? 0 : mode === 'bright' ? 2 * deg : Math.max(4 * deg, 41 * deg - half); yaw = mix(yaw, -ndc.x * reach, 1 - Math.exp(-dt * 6));
    dolly = mix(dolly, mode === 'film' ? 1 : 0, 1 - Math.exp(-dt * 3.2)); if (dolly < .002) dolly = 0; const need = Math.max(SH * .5 * 1.16 / Math.tan(cam.fov * deg / 2), SW * .5 * 1.03 / Math.tan(half)); cam.position.set(0, mix(EYE, SY, dolly), mix(0, BACK + need, dolly)); cam.rotation.set(mix(-.015 + ndc.y * .03, 0, dolly), yaw * (1 - dolly), 0, 'YXZ'); cam.updateMatrixWorld();
    ray.set(ndc.x, ndc.y, .5).unproject(cam).sub(cam.position).normalize(); const o = cam.position; let d = 60; if (ray.z < 0) d = Math.min(d, (BACK - o.z) / ray.z); if (ray.y < 0) d = Math.min(d, -o.y / ray.y); if (ray.y > 0) d = Math.min(d, (H - o.y) / ray.y); if (ray.x) d = Math.min(d, ((ray.x > 0 ? W : -W) - o.x) / ray.x);
    if (mode === 'dark') for (const g of all) { a3.copy(g.p); a3.y += g.tall * .5; a3.sub(o); const l = a3.length(); if (l < d && (g !== gen || !g.masked) && a3.angleTo(ray) < Math.atan(g.tall * .55 / l)) d = l; }
    goal.copy(o).addScaledVector(ray, Math.max(10, d)); spot.lerp(goal, 1 - Math.exp(-dt * 13)); return idle;
  }
  const off = (p, y) => { a3.copy(p); a3.y += y; return a3.sub(cam.position).angleTo(b3.copy(spot).sub(cam.position)) / deg; };
  function hunt(dt, idle) {
    const wide = small.matches ? 8.5 : 7.5;
    for (const g of all) {
      const y = g === gen && g.masked ? 3.2 : g.tall * .62, o = idle ? 99 : Math.min(off(g.p, y), off(g.p, g.tall * .3)); g.lit = o < wide; if (g.lit) g.dark = 0; else g.dark += dt;
      if (!g.found) { g.dwell = g.lit ? g.dwell + dt : Math.max(0, g.dwell - dt * 2); if (g.dwell > (g === gen ? .75 : .32)) find(g); }
    }
    const m = idle ? 99 : off(glassAt, 0); seenGlass.k = mix(seenGlass.k, m < 9 ? 1 : 0, 1 - Math.exp(-dt * 7));
    if (!gen.found && !idle && clock > tip && off(real.position, 3.2) < 4.5 && !gen.lit) { step += dt; if (step > .5) { step = 0; tip = clock + 4; tell('This friend has a shadow. Check the other one.'); } } else step = 0;
    if (seenGlass.k > .9 && gen.found && gen.mode === 'mask' && clock > tip) { tip = clock + 4; tell('The mirror shows what is really standing there.'); }
    if (total() === 4 && clock > tip && !hunt.done) { hunt.done = true; tell('All four found. Now they want to show you the trailer.'); }
    if (touched && total() < 4 && clock > hintAt && clock > tip) { hintAt = clock + 22; tell(total() === 3 && !gen.found ? 'One left, and it looks like a friend. Find the one without a shadow.' : 'Look for eyes in the dark.'); }
  }
  function frameOne(now) {
    raf = 0; if (skip && level > 1) { skip = false; raf = requestAnimationFrame(frameOne); return; } skip = true;
    const gap = now - last, dt = clamp(gap / 1000 || .016, 0, .06); last = now; clock += dt; frames++;
    /* a machine that cannot keep up gets a smaller picture, not a slower one */
    if (gap < 250 && frames > 20) { slow = mix(slow, gap / (level > 1 ? 2 : 1), .04); if (slow > 25 && level < 3) { level++; slow = 17; frames = 0; size(); } else if (level && climbs && frames > 500 && slow < 17.4) { climbs--; level--; frames = 0; size(); } }
    const idle = aim(dt); lit = mix(lit, wantLit, 1 - Math.exp(-dt * (wantLit ? 3.4 : 7))); if (Math.abs(lit - wantLit) < .003) lit = wantLit;
    if (mode === 'dark') { hunt(dt, idle); movePoc(clock, dt); moveKun(clock, dt); moveGen(clock); moveTuy(clock, dt); moveBeans(dt); const t = clock; for (const [f, o] of [[real, 0], [fake, .4]]) { f.rotation.y = Math.atan2(-f.position.x, -f.position.z); f.userData.head.rotation.set(Math.sin(t * .9 + o) * .03, Math.sin(t * .45 + o) * .12, 0); } } else pose(clock, mode === 'film');
    /* eyes catch the light now and then, long enough to notice */
    all.forEach((g, i) => { const t = (clock + g.off + i * 1.7) % 5.2, glint = t < 2.4 && !(t > 1.2 && t < 1.32) ? smooth(t * 3) * smooth((2.4 - t) * 3) : 0, a = mode === 'film' ? 0 : mode === 'bright' ? (g === gen ? .35 : .12) : g === gen ? (g.masked ? 0 : .8) : g.found ? .5 : glint * .9; g.eyes.forEach(e => { e.material.opacity = mix(e.material.opacity, a, .25); }); });
    for (const s of puffs) { const u = s.userData, k = u.t === undefined ? 1 : (clock - u.t) / .9; s.visible = k > 0 && k < 1; if (s.visible) { s.position.set(u.x, u.y + k * 2, u.z); s.scale.setScalar(u.r * (.5 + k)); s.material.opacity = (1 - k) * .55 * (mode === 'dark' ? smooth(1.7 - off(home.fake, 4) / 11) : 0); } }
    /* one light does both jobs: in your hand while it is dark, under the ceiling when the lights are on, so shadows always fall from somewhere real */
    const L = smooth(lit), hand = (1 - smooth(lit * 3)) * (mode === 'dark' ? 1 : 0); if (lit > .34) { torch.position.set(-5, H - .3, -12); torch.target.position.set(0, 0, -27); torch.angle = 1.12; torch.intensity = 190 * L; } else { torch.position.copy(cam.position).add(a3.set(3.4, -2.1, -.5)); torch.target.position.copy(spot); torch.angle = .262; torch.intensity = 215 * hand; }
    sky.intensity = 1.35 * L + (mode === 'film' ? .18 * dolly : 0); tube.emissive.copy(floorOf).lerp(a.setRGB(3, 3.2, 2.8), L); dustU.t.value = clock; dustU.from.value.copy(torch.position); dustU.dir.value.copy(spot).sub(torch.position).normalize(); dustU.k.value = hand; const glow = mode === 'film';
    if (glow) { bounce.position.set(0, SY, BACK + 1); bounce.target.position.set(0, SY, -10); bounce.angle = 1.1; bounce.intensity = film.readyState > 1 ? 9 * dolly : 0; } else { bounce.position.copy(glassAt).addScaledVector(nrm.set(0, 0, 1).applyQuaternion(frame.quaternion), .8); bounce.target.position.copy(home.fake).setY(4.4); bounce.angle = .34; bounce.intensity = 95 * seenGlass.k * hand; }
    if (glow) { const m = sheet.material; if (film.readyState > 1 && !m.map) { m.map = reel; m.color.set(0xffffff); m.needsUpdate = true; } if (m.map && !film.paused) reel.needsUpdate = true; }
    /* under the ceiling light nothing but the ghosts' breathing moves, so shadows and mirror take turns. Nobody can see the difference, but a phone can feel it */
    const calmLight = mode === 'bright' && lit === 1, turn = frames % (level ? 3 : 2); gl.shadowMap.autoUpdate = !calmLight || turn === 0; scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false;
    if (frame.visible && (seenGlass.k > .03 || L > .03) && (calmLight ? turn === 1 : level < 1 || frames & 1)) reflect(); glass.material.uniforms.k.value = smooth((Math.max(seenGlass.k, L) - .03) * 2.5);
    gl.render(scene, cam); scene.matrixWorldAutoUpdate = true; if (on && !document.hidden) raf = requestAnimationFrame(frameOne);
  }
  const a = new T.Color(), kick = () => { if (!raf && on && ready) { last = performance.now(); raf = requestAnimationFrame(frameOne); } };
  function size() {
    w = view.clientWidth; h = view.clientHeight; if (!w || !h) return; const cap = [small.matches ? 1.6 : 1.75, 1.15, .9, .7][level]; gl.setPixelRatio(Math.min(devicePixelRatio || 1, cap)); gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = clamp(64 - cam.aspect * 13, 40, 54); cam.updateProjectionMatrix(); dustU.s.value = canvas.height / 14; if (level > 1 && torch.shadow.mapSize.x > 512) { torch.shadow.mapSize.set(512, 512); torch.shadow.map?.dispose(); torch.shadow.map = null; gl.shadowMap.needsUpdate = true; } kick();
  }

  /* ---------- hands on ---------- */
  const point = e => { const r = canvas.getBoundingClientRect(); ndc.set(clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), clamp(1 - (e.clientY - r.top) / r.height * 2, -1, 1)); if (!touched) hintAt = clock + 14; touched = true; moved = clock; };
  canvas.addEventListener('pointerenter', e => { inside = e.pointerType === 'mouse'; }); canvas.addEventListener('pointerleave', () => { inside = false; moved = clock; });
  canvas.addEventListener('pointermove', point); canvas.addEventListener('pointerdown', e => { if (e.button) return; if (mode === 'film') return playB.click(); point(e); });
  canvas.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (d && mode !== 'film') { ndc.set(clamp(ndc.x + d[0] * .09, -1, 1), clamp(ndc.y + d[1] * .14, -1, 1)); if (!touched) hintAt = clock + 14; touched = true; moved = clock; } else if ((e.key === 'Enter' || e.key === ' ') && !beanB.hidden) { if (!e.repeat) beanB.click(); } else if ((e.key === 'Enter' || e.key === ' ') && mode === 'film') { if (!e.repeat) playB.click(); } else return; e.preventDefault();
  });
  /* the headline is lit by the same flashlight */
  room.addEventListener('pointermove', e => { const r = title.getBoundingClientRect(); title.style.setProperty('--lx', e.clientX - r.left + 'px'); title.style.setProperty('--ly', e.clientY - r.top + 'px'); }, { passive: true });

  /* the second half of a double press would land on whatever button took the first one's place. */
  let swapped = -999, fresh = false; $('.hall-bar').addEventListener('click', e => { const again = e.detail > 1 && fresh; fresh = false; if (again || e.timeStamp - swapped < 400) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  $('.hall-bar').addEventListener('keydown', e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }); /* a held key counts once, or it would flash the lights */
  lampB.addEventListener('click', () => { if (mode === 'bright') { setMode('dark'); tell(total() ? 'Dark again. They are back where you left them.' : hint()); } else { setMode('bright'); tell(touch.matches ? 'There they are, all four. They follow your finger.' : 'There they are, all four. They follow your cursor.'); } tip = clock + 3; kick(); });
  let thrown = -9; beanB.addEventListener('click', () => {
    if (clock - thrown < .8) return; thrown = clock; heap.set(clamp(spot.x, -8, 8), 0, clamp(spot.z, -19, -13)); beans.visible = true; bean.forEach((b, i) => { const r = Math.sqrt(rnd()) * 2.3, q = rnd() * 6.283; b.p.set(heap.x + (rnd() - .5) * 1.4, 7 + rnd() * 3, heap.z + (rnd() - .5) * 1.4); b.v.set(Math.cos(q) * r * 1.5, 0, Math.sin(q) * r * 1.5); });
    tuy.mode = 'fetch'; tuy.p.y = 0; tuy.since = clock; tell(crown.userData.at === 'head' ? 'He has to count every bean, so he lets go of the crown.' : 'More beans. He has to start again from one.'); tip = clock + 5; kick();
  });
  againB.addEventListener('click', () => { hunt.done = false; for (const g of all) { g.last = g.told = false; } hush('beans'); hush.on = false; words.textContent = ''; swapped = performance.now(); fresh = true; deal(); touched = inside = false; /* the light wanders off, or it would find the last one again at once */ tip = clock + 2; hintAt = clock + 16; buttons(); tell('They are hiding again. One of your two friends may have changed places.'); keep(againB, canvas); kick(); });

  /* ---------- the trailer, on the wall, with the four of them in the front row ---------- */
  const label = () => { playB.textContent = film.paused ? 'Play' : 'Pause'; };
  const go = () => { label(); film.play().then(label, e => { label(); if (e?.name === 'NotAllowedError' || e?.name === 'AbortError') return; if (mode === 'film') tell('The trailer did not load. Check the connection and press Play.'); film.load(); }); };
  filmB.addEventListener('click', () => { back2 = mode; setMode('film'); if (film.readyState) film.currentTime = 0; tell('Loading the trailer.'); go(); keep(filmB, playB); kick(); });
  playB.addEventListener('click', () => { if (film.paused) go(); else film.pause(); }); soundB.addEventListener('click', () => { film.muted = !film.muted; soundB.textContent = film.muted ? 'Sound on' : 'Sound off'; if (film.readyState > 2) tell(film.muted ? 'The sound is off.' : 'The sound is on.'); if (!film.muted && film.paused) go(); });
  const leave = () => { if (mode !== 'film') return; const had = [playB, soundB, backB].includes(document.activeElement) ? document.activeElement : null; setMode(back2); hunt.done = true; tell(back2 === 'bright' ? 'Back in the ward, with the lights on.' : 'Back in the ward. They are where you left them.'); tip = clock + 4; keep(had, filmB); };
  backB.addEventListener('click', leave); film.addEventListener('ended', leave); film.addEventListener('playing', () => { if (mode === 'film') tell(film.muted ? 'The trailer, 36 seconds. The sound is off until you turn it on.' : 'The trailer, 36 seconds.'); }); film.addEventListener('waiting', () => { if (mode === 'film') tell('Loading the trailer.'); }); film.addEventListener('play', label); film.addEventListener('pause', label);
  film.controls = false; film.muted = true; film.tabIndex = -1; figure.setAttribute('aria-hidden', 'true');

  /* ---------- ready ---------- */
  scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o !== crown && o !== beans) { o.updateMatrix(); o.matrixAutoUpdate = false; } }); /* walls, doors and furniture never move */
  deal(); size(); aim(.5); gl.setRenderTarget(rt); await Promise.race([gl.compileAsync(scene, cam), new Promise(r => setTimeout(r, 5000))]).catch(() => {}); gl.setRenderTarget(null); torch.intensity = 1;
  /* the first drawing goes one material at a time, so the page keeps scrolling while the graphics card gets ready */
  const parts = new Map(), seen = []; scene.traverse(o => { if (o.isMesh || o.isSprite || o.isPoints) { seen.push([o, o.visible]); o.visible = false; const k = o.isSprite ? spark : o.material; parts.set(k, [...(parts.get(k) || []), o]); } }); cam.layers.enable(2);
  for (const p of parts.values()) { await breathe(); for (const o of p) o.visible = true; gl.render(scene, cam); for (const o of p) o.visible = false; }
  for (const [o, v] of seen) o.visible = v; cam.layers.disable(2); await breathe(); gl.render(scene, cam); await breathe();
  new ResizeObserver(size).observe(view); small.addEventListener?.('change', size);
  new IntersectionObserver(es => { const en = es.at(-1); on = en.isIntersecting; if (on) kick(); else if (!film.paused) film.pause(); }).observe(view);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!film.paused) film.pause(); } else kick(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); on = false; film.pause(); film.controls = true; film.removeAttribute('tabindex'); figure.removeAttribute('aria-hidden'); hall.dataset.state = 'still'; });
  /* where things are on the screen, for the tests */
  canvas.where = n => { const g = { pocong: poc, kuntilanak: kun, genderuwo: gen, tuyul: tuy }[n], p = n === 'mirror' ? glassAt.clone() : n === 'friend' ? real.position.clone().setY(3.2) : g.p.clone().setY(g.p.y + (g === gen && g.masked ? 3.2 : g.tall * .55)); p.project(cam); const r = canvas.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height, mode: g?.mode, stop: g?.stop, masked: g?.masked, z: g?.p.z, level, frames, ax: r.left + (ndc.x + 1) / 2 * r.width, ay: r.top + (1 - ndc.y) / 2 * r.height }; };
  nearby.disconnect(); near = true; buttons(); tell(hint()); hall.dataset.state = 'ready'; ready = true; kick();
}
