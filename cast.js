/* The stage under the headline: five things I built, as toys to poke, pick up and throw, and Starlume threading through the letters.
   One unit is 100 CSS pixels at the depth of the toys, so each one stands exactly where the page puts its caption. */
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
import { load } from './pets.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
/* the stage is built in small steps, and only for somebody who is looking at it and not scrolling: whoever moves on at once gets a page with nothing else to do */
let seen = true, moved = 0, wake = null; const nap = (ms) => new Promise(r => setTimeout(r, ms));
async function breathe() { await nap(); while (!seen || performance.now() - moved < 160) await (seen ? nap(80) : new Promise(r => { wake = r; })); }
const AWAY = 30, TILT = .15, GRAVITY = 17;

/* ---------- shapes ---------- */
/* The whole stage is one mesh. Every point carries its own colour and finish and knows which part it belongs to; where the parts are travels in a tiny texture.
   So however much there is to see, the graphics card is asked to draw once. */
const clay = (color, { roughness = .5, metalness = 0, glow = 0 } = {}) => ({ color: new T.Color(color), look: [roughness, metalness, glow] });
const loose = (o) => { const g = o.isGroup ? o : new T.Group().add(o); g.userData.loose = true; return g; }; /* a part that moves on its own */
const PLACE = `
  uniform highp sampler2D parts; attribute vec4 look; vec4 more;
  mat4 place() { int id = int(look.w * 255. + .5); more = texelFetch(parts, ivec2(3, id), 0); return transpose(mat4(texelFetch(parts, ivec2(0, id), 0), texelFetch(parts, ivec2(1, id), 0), texelFetch(parts, ivec2(2, id), 0), vec4(0., 0., 0., 1.))); }`;
const VERTEX = `
  #include <common>
  #include <shadowmap_pars_vertex>
  attribute vec4 tint; varying vec3 vN, vP, vTint, vLook; varying vec2 vAt; ${PLACE}
  void main() {
    mat4 m = place(); vec4 worldPosition = m * vec4(position, 1.); vN = mat3(m) * normal; vP = worldPosition.xyz; vTint = pow(tint.rgb, vec3(2.2)); vLook = vec3(look.xy, look.z + more.x); vAt = uv;
    vec3 transformedNormal = mat3(viewMatrix) * normalize(vN); gl_Position = projectionMatrix * viewMatrix * worldPosition;
    #include <shadowmap_vertex>
  }`;
/* The studio: an amber floor, a warm room, four soft lamps and one sun, all written as formulas instead of a reflection map */
const FRAGMENT = `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform sampler2D page; varying vec3 vN, vP, vTint, vLook; varying vec2 vAt;
  const vec3 SUN = vec3(-.344, .688, .639);
  vec3 lamp(vec3 d, vec3 to, vec3 light, float size, float blur) { float w = size + blur; return light * (size / w) * exp((dot(d, to) - 1.) / w); }
  vec3 shine(vec3 d, float rough) {
    float b = rough * rough * .55; vec3 c = mix(vec3(.62, .29, .01), vec3(.46, .38, .26), smoothstep(-.3 - rough * .5, .2 + rough * .5, d.y));
    return c + lamp(d, vec3(-.47, .705, .529), vec3(7.), .05, b) + lamp(d, vec3(0., .06, .998), vec3(.7), .16, b) + lamp(d, vec3(.905, .3, .3), vec3(2.1, 2.4, 3.), .06, b) + lamp(d, vec3(.24, .48, -.843), vec3(3.4), .03, b);
  }
  vec3 bask(vec3 n) {
    vec3 c = mix(vec3(.62, .30, .06), vec3(.55, .45, .30), smoothstep(-.9, .7, n.y));
    return c + .92 * max(0., dot(n, vec3(-.47, .705, .529))) + .40 * max(0., n.z) + vec3(.26, .30, .38) * max(0., dot(n, vec3(.905, .3, .3))) + .19 * max(0., dot(n, vec3(.24, .48, -.843)));
  }
  void main() {
    vec3 n = normalize(vN), v = normalize(cameraPosition - vP), bend = max(abs(dFdx(n)), abs(dFdy(n))), base = vTint * texture2D(page, vAt).rgb;
    float rough = min(1., max(vLook.x, .0525) + max(max(bend.x, bend.y), bend.z)), nv = clamp(dot(n, v), 0., 1.), nl = max(dot(n, SUN), 0.), lit = nl * getShadowMask();
    vec3 f0 = mix(vec3(.04), base, vLook.y);
    vec4 q = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); vec2 ab = vec2(-1.04, 1.04) * (min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y) + q.zw; vec3 sheen = (f0 * ab.x + ab.y) * (1. - smoothstep(.95, 1., vLook.x)); /* fully rough is the dark inside of the ward: nothing shines there */
    float a = rough * rough, nh = max(dot(n, normalize(SUN + v)), 0.), k = nh * nh * (a * a - 1.) + 1., spark = a * a / (PI * k * k) * .5 / max(mix(2. * nl * nv, nl + nv, a), .001);
    gl_FragColor = vec4(base * (1. - vLook.y) * (1. - sheen.g) * bask(n) + base * (1. - vLook.y) * .6366 * lit + shine(reflect(-v, n), rough) * sheen + f0 * min(spark, 60.) * 2. * lit + base * vLook.z, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
/* melts everything under these roots into that mesh. Returns it with the list of parts to keep in place */
function fuse(roots, page) {
  const parts = [], found = []; let points = 0, corners = 0;
  const walk = (o, m, id) => { for (const k of [...o.children]) { if (k.userData.loose) { walk(k, new T.Matrix4(), parts.push(k) - 1); continue; } k.updateMatrix(); const at = new T.Matrix4().multiplyMatrices(m, k.matrix); walk(k, at, id); if (k.isMesh && k.material.look) { found.push([k, at, id]); points += k.geometry.attributes.position.count; corners += k.geometry.index ? k.geometry.index.count : k.geometry.attributes.position.count; o.remove(k); } } };
  for (const r of roots) walk(r, new T.Matrix4(), parts.push(r) - 1);
  const pos = new Float32Array(points * 3), nor = new Int8Array(points * 4), tint = new Uint8Array(points * 4), look = new Uint8Array(points * 4), at = new Float32Array(points * 2), idx = points > 65535 ? new Uint32Array(corners) : new Uint16Array(corners), v = new T.Vector3(), nm = new T.Matrix3(), rgb = {}; let p = 0, q = 0;
  for (const [o, m, id] of found) {
    const { position: P, normal: N, uv: U } = o.geometry.attributes, I = o.geometry.index, { look: L, cell } = o.material; nm.getNormalMatrix(m); o.material.color.getRGB(rgb, T.SRGBColorSpace);
    for (let i = 0; i < (I ? I.count : P.count); i++) idx[q++] = p + (I ? I.getX(i) : i);
    for (let i = 0; i < P.count; i++, p++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(pos, p * 3); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.set([v.x * 127, v.y * 127, v.z * 127], p * 4);
      tint.set([rgb.r * 255 + .5, rgb.g * 255 + .5, rgb.b * 255 + .5], p * 4); look.set([L[0] * 255 + .5, L[1] * 255 + .5, L[2] * 255 + .5, id], p * 4); if (cell) { at[p * 2] = mix(cell[0], cell[2], U.getX(i)); at[p * 2 + 1] = mix(cell[1], cell[3], U.getY(i)); } else at.set(WHITE, p * 2);
    }
  }
  const g = new T.BufferGeometry(); for (const [n, a, s, norm] of [['position', pos, 3, false], ['normal', nor, 4, true], ['tint', tint, 4, true], ['look', look, 4, true], ['uv', at, 2, false]]) g.setAttribute(n, new T.BufferAttribute(a, s, norm)); g.setIndex(new T.BufferAttribute(idx, 1));
  const data = new Float32Array(parts.length * 16), places = new T.DataTexture(data, 4, parts.length, T.RGBAFormat, T.FloatType), u = { parts: { value: places }, page: { value: page } };
  const skin = new T.ShadowMaterial(); skin.transparent = false; skin.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = VERTEX; s.fragmentShader = FRAGMENT; };
  const dark = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); dark.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + PLACE).replace('#include <begin_vertex>', 'mat4 m = place(); vec3 transformed = (m * vec4(position, 1.)).xyz * more.y;'); };
  const all = new T.Mesh(g, skin); all.customDepthMaterial = dark; all.castShadow = all.receiveShadow = true; all.frustumCulled = false;
  return { all, sync() { parts.forEach((o, i) => { const e = o.matrixWorld.elements, k = i * 16; if (!o.visible) data.fill(0, k, k + 16); else for (let r = 0; r < 3; r++) for (let n = 0; n < 4; n++) data[k + r * 4 + n] = e[n * 4 + r]; data[k + 12] = o.userData.glow || 0; data[k + 13] = o.userData.unshaded ? 0 : 1; }); places.needsUpdate = true; } };
}
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); return o; };
const group = (...kids) => { const g = new T.Group(); g.add(...kids); return g; };
/* a box with round edges: the corners of a finely cut cube are pushed out onto small spheres */
function block(w, h, d, r = .08, cuts = 3) {
  const n = cuts * 2 + 1, g = new T.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, q = g.attributes.normal, v = new T.Vector3(), s = new T.Vector3();
  r = Math.min(r, w / 2, h / 2, d / 2);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); s.set(Math.sign(v.x), Math.sign(v.y), Math.sign(v.z)); v.addScaledVector(s, -.5 / n).normalize();
    q.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, s.x * (w / 2 - r) + v.x * r, s.y * (h / 2 - r) + v.y * r, s.z * (d / 2 - r) + v.z * r);
  }
  return g;
}
/* a flat face with round corners, for anything printed */
function sheet(w, h, r = .05) {
  const s = new T.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new T.ShapeGeometry(s, 6), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return g;
}
const lathe = (points, cuts = 36) => new T.LatheGeometry(new T.SplineCurve(points.map(p => new T.Vector2(...p))).getPoints(points.length * 5), cuts);
const tube = (a, b, h, cuts = 40) => new T.CylinderGeometry(a, b, h, cuts);

/* ---------- print ---------- */
/* all of it on one sheet, so it needs one texture. The bottom right corner stays white, for the clay */
const SHEET = 1024, WHITE = [.97, .03], desk = document.createElement('canvas'), pen = desk.getContext('2d');
function paint(X, Y, w, h, W, draw) { /* drawn W wide, kept w wide. The edge runs on a little, so no neighbour shines through */
  const k = w / W, H = h / k; pen.save(); pen.beginPath(); pen.rect(X - 5, Y - 5, w + 10, h + 10); pen.clip(); pen.translate(X, Y); pen.scale(k, k); draw(pen, W, H); pen.restore(); return [X / SHEET, 1 - (Y + h) / SHEET, (X + w) / SHEET, 1 - Y / SHEET];
}
const glowing = (px, draw) => { const c = document.createElement('canvas'); c.width = c.height = px; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
const type = (x, px, weight = 800, stretch = 'expanded') => { x.font = `${weight} ${px}px "Mona Sans", system-ui, sans-serif`; try { x.fontStretch = stretch; x.letterSpacing = `${-px * .035}px`; } catch { /* the plain width will do */ } };
const printed = (cell, roughness = .75) => ({ ...clay('#fff', { roughness }), cell });
const photo = (src) => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });

/* ---------- the five toys. Each stands on y = 0, faces the reader, and knows how wide and tall it is ---------- */
function forms() { /* Haermes: a leave request, and the stamp that settles it */
  const ink = clay('#2a251b', { roughness: .42 }), white = clay('#fffdf6', { roughness: .8 }), steel = clay('#dfe3ea', { metalness: .9, roughness: .24 }), red = clay('#e23d2a', { roughness: .3 });
  const form = paint(8, 8, 456, 596, 760, (x, w) => {
    x.fillStyle = '#fffdf6'; x.fillRect(-9, -9, w + 18, 1018); x.fillStyle = '#17130a'; type(x, 150); x.fillText('Leave', 52, 250);
    type(x, 50, 700, 'semi-expanded'); x.fillText('3 days, 12 to 14 January', 56, 334); x.fillStyle = '#4c4229'; type(x, 42, 600, 'normal'); x.fillText('From Finance', 56, 396);
    const days = [10, 11, 12, 13, 14, 15]; days.forEach((d, i) => { const on = d > 11 && d < 15, X = 56 + i * 110, Y = 456; x.fillStyle = on ? '#ffa90a' : '#e9e4d3'; x.beginPath(); x.roundRect(X, Y, 98, 108, 16); x.fill(); x.fillStyle = on ? '#17130a' : '#7c7460'; type(x, 48, 750, 'semi-expanded'); x.textAlign = 'center'; x.fillText(d, X + 48, Y + 72); x.textAlign = 'left'; });
    x.fillStyle = '#d3ccb8'; for (const [y, l] of [[640, 640], [690, 560], [740, 300]]) { x.beginPath(); x.roundRect(56, y, l, 18, 9); x.fill(); }
  });
  const okay = paint(480, 496, 280, 110, 512, (x, w, h) => { x.fillStyle = '#fffdf6'; x.fillRect(-9, -9, w + 18, h + 18); x.strokeStyle = x.fillStyle = '#0f7a43'; x.lineWidth = 16; x.beginPath(); x.roundRect(12, 12, w - 24, h - 24, 26); x.stroke(); type(x, 100); x.textAlign = 'center'; x.fillText('Approved', w / 2, 134, w - 70); });
  const under = mesh(block(1.84, 2.4, .03, .015, 1), white, -.03, 1.3, .1); under.rotation.z = .035;
  const mark = loose(mesh(sheet(1.12, .44, .01), printed(okay))); mark.position.set(.22, .5, .145); mark.rotation.z = .12; mark.visible = false;
  const loop = mesh(new T.TorusGeometry(.2, .045, 12, 32, Math.PI), steel, 0, 2.9, .12);
  const board = group(mesh(block(2.16, 2.9, .16, .14), ink, 0, 1.45, 0), under, mesh(block(1.84, 2.4, .03, .015, 1), white, 0, 1.3, .118), mesh(sheet(1.84, 2.4, .02), printed(form), 0, 1.3, .136), mark, mesh(block(1, .32, .13, .06), steel, 0, 2.72, .16), mesh(tube(.085, .085, 1).rotateZ(Math.PI / 2), steel, 0, 2.86, .13), loop);
  board.rotation.x = -.13; loose(board); const lean = group(board); lean.position.set(-.18, 0, -.2);
  const stamp = group(mesh(block(.84, .1, .5, .04, 2), clay('#b3261a', { roughness: .8 }), 0, .05, 0), mesh(block(.92, .3, .58, .1), ink, 0, .24, 0), mesh(tube(.13, .18, .3), red, 0, .5, 0), mesh(lathe([[0, 1.28], [.17, 1.25], [.29, 1.1], [.3, .95], [.2, .78], [.13, .62]]), red)); loose(stamp);
  const rest = new T.Vector3(.98, 0, .85), press = new T.Vector3(.04, .52, 1.02); stamp.position.copy(rest);
  return { w: 2.62, h: 3.1, shift: -.1, body: group(lean, stamp), yaw: .2, long: 1.5, act(a) {
    const go = smooth(a / .28), hit = smooth((a - .34) / .1), back = smooth((a - .72) / .42), k = go - back; if (a > .43) mark.visible = true; if (a < .3) mark.visible = false;
    stamp.position.lerpVectors(rest, press, k); stamp.position.y += Math.sin(k * Math.PI) * .7 + (1 - hit) * k * .25; stamp.position.z += (1 - hit) * k * .6 - hit * (1 - back) * .3; stamp.rotation.x = k * 1.44;
    mark.scale.setScalar(1 + .14 * (1 - smooth((a - .43) / .12))); board.rotation.x = -.13 - Math.sin(clamp((a - .44) / .4, 0, 1) * Math.PI) * .09;
  }, idle() { stamp.position.copy(rest); stamp.rotation.x = 0; board.rotation.x = -.13; } };
}

async function camera() { /* The Angels Studio: the camera and the print it just made */
  const pink = clay('#ff8fbd', { roughness: .36 }), plum = clay('#3a2238', { roughness: .55 }), cream = clay('#fff2e2', { roughness: .4 }), dark = clay('#17121b', { roughness: .3 }), lamp = loose(mesh(block(.62, .24, .06, .05, 2), clay('#fff6d8', { roughness: .4, glow: .25 }), -.1, 1.82, .37));
  const shots = (await Promise.all(['puffling', 'embercub', 'mossling'].map(n => photo(`images/pet-${n}.webp`)))).map((img, i) => paint(8 + i * 280, 616, 264, 396, 480, (x, w, h) => { x.fillStyle = '#fffdf8'; x.fillRect(-9, -9, w + 18, h + 18); const g = x.createLinearGradient(0, 0, 0, h); [['#cfe0ff', '#eef3ff'], ['#ffd1e4', '#fff0f6'], ['#cdeedd', '#f1fbf4']][i].forEach((c, k) => g.addColorStop(k, c)); x.fillStyle = g; x.beginPath(); x.roundRect(26, 26, w - 52, h - 150, 14); x.fill(); if (img) x.drawImage(img, 44, 120, w - 88, w - 88); x.fillStyle = '#d33c7c'; type(x, 38, 750); x.textAlign = 'center'; x.fillText('The Angels Studio', w / 2, h - 50, w - 70); }));
  const faces = shots.map((s, i) => { const f = loose(mesh(sheet(1.3, 1.95, .03), printed(s), 0, .97, .024)); f.visible = !i; return f; }), print = group(mesh(block(1.3, 1.95, .04, .02, 1), clay('#fffdf8'), 0, .97, 0), ...faces); print.position.set(.86, 1.02, -.62); print.rotation.z = -.13; loose(print);
  const ring = (a, b, h, m, z) => mesh(tube(a, b, h).rotateX(Math.PI / 2), m, 0, 0, z), glass = mesh(new T.SphereGeometry(.5, 40, 20, 0, Math.PI * 2, 0, .95).rotateX(Math.PI / 2), clay('#2c1f66', { roughness: .08, metalness: .4 }), 0, 0, .18), glint = mesh(new T.CircleGeometry(.085, 24), clay('#fff', { glow: 1 }), -.17, .19, .66);
  const lens = group(ring(.74, .78, .24, cream, .06), ring(.64, .68, .34, dark, .2), mesh(new T.TorusGeometry(.585, .06, 14, 44), cream, 0, 0, .4), ring(.5, .5, .42, dark, .2), glass, glint); lens.position.set(-.1, .86, .5);
  const button = loose(mesh(tube(.17, .17, .16), clay('#ffb51f', { roughness: .3 }), .86, 0, .05)), burst = new T.Sprite(new T.SpriteMaterial({ map: glowing(128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(.3, 'rgb(255 255 255 / .8)'); g.addColorStop(1, 'rgb(255 255 255 / 0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }), transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); burst.position.set(-.1, 1.86, .7); burst.renderOrder = 5; burst.visible = false; button.position.y = 1.72;
  const shell = group(mesh(block(2.7, 1.62, .92, .26, 5), pink, 0, .88, 0), mesh(block(2.74, .84, .96, .2, 4), plum, 0, .8, 0), mesh(block(1.06, .52, .74, .16, 4), pink, -.1, 1.78, 0), lamp, mesh(tube(.24, .24, .16, 28), cream, -.98, 1.74, 0), mesh(block(.34, .24, .05, .04, 2), dark, .84, 1.38, .46), button, lens); loose(shell);
  let n = 0, next = 0; return { w: 2.72, h: 3.05, body: group(print, shell, burst), yaw: .16, long: 1.5, begin() { next = ++n % shots.length; }, act(a) {
    const click = Math.max(0, 1 - Math.abs(a - .16) / .1), f = a < .2 ? 0 : Math.exp(-(a - .2) * 6.5), down = smooth(a / .22), up = clamp((a - .5) / .6, 0, 1), rise = up ? 1 + Math.pow(2, -9 * up) * Math.sin((up * 8 - .75) * 2.1) : 0;
    button.position.y = 1.72 - click * .09; burst.material.opacity = f; burst.visible = f > .01; burst.scale.setScalar(1.4 + f * 4.2); lamp.userData.glow = f * 4; shell.scale.set(1 + f * .02, 1 - f * .035, 1);
    if (a > .4) faces.forEach((o, i) => { o.visible = i === next; }); print.position.y = 1.02 - down * 1.05 + rise * 1.05; print.rotation.z = -.13 * (1 - down) - .13 * rise;
  }, idle() { burst.visible = false; lamp.userData.glow = 0; shell.scale.setScalar(1); button.position.y = 1.72; print.position.y = 1.02; print.rotation.z = -.13; } };
}

function pack(kit, heart) { /* Pet Inn: three of the pets, straight from the game */
  const stand = (id, tall, x, z, yaw) => { const P = kit[id], s = tall / P.size.y, g = new T.Group(); P.root.scale.setScalar(s); P.root.rotation.y = Math.PI; P.root.position.set(P.mid.x * s, -P.low * s, P.mid.z * s); g.add(P.root); g.position.set(x, 0, z); g.rotation.y = yaw; for (const [n, q] of Object.entries(P.parts)) if (!/^(Base|Leg)/.test(n)) loose(q); loose(g); return { g, P, x, z, yaw, tall }; };
  const puff = stand('Puffling', 2.15, -.98, .35, .22), cub = stand('Embercub', 2.05, 1.16, .5, -.3), glim = stand('Glimmerwing', 1.75, .16, -.9, 0), all = [puff, cub, glim];
  const hearts = [0, 1, 2, 3, 4].map(() => { const s = new T.Sprite(new T.SpriteMaterial({ map: heart, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); s.renderOrder = 5; s.visible = false; return s; });
  return { w: 4.05, h: 3.35, body: group(...all.map(p => p.g), ...hearts), yaw: 0, long: 1.5, look: .5, act(a) {
    all.forEach((p, i) => { const b = clamp((a - i * .13) / .5, 0, 1); p.hop = Math.sin(b * Math.PI) * .5; p.sq = b < 1 ? 0 : Math.exp(-(a - i * .13 - .5) * 9) * .13; });
    hearts.forEach((s, i) => { const b = clamp((a - .1 - i * .09) / 1, 0, 1); s.position.set((i - 2) * .62 + Math.sin(a * 5 + i) * .1, 1.9 + b * 1.5, 1.3); s.scale.setScalar(.36 + (i % 2) * .12); s.material.opacity = b > 0 ? 1 - b * b : 0; s.visible = b > 0 && b < 1; });
  }, idle() { all.forEach(p => { p.hop = 0; p.sq = 0; }); hearts.forEach(s => { s.visible = false; }); }, live(t, look) {
    all.forEach((p, i) => {
      const b = Math.sin(t * 2.4 + i * 2) * .012, sq = p.sq || 0; p.g.position.y = (p.hop || 0) + (p === glim ? 1.52 + Math.sin(t * 1.7) * .12 : 0); p.g.scale.set(1 + sq * .7 - b, 1 - sq + b, 1 + sq * .7 - b); p.g.rotation.y = p.yaw + look.x * .34;
      for (const [n, q] of Object.entries(p.P.parts)) { const h = q.userData.home; if (n === 'Head') q.rotation.set(look.y * -.28 + Math.sin(t * 1.3 + i) * .04, look.x * .5, Math.sin(t * 1.1 + i) * .05); else if (/^Tail/.test(n)) q.rotation.y = Math.sin(t * 4 + i) * .3; else if (/^Ear/.test(n)) q.rotation.z = (n === 'EarL' ? 1 : -1) * Math.sin(t * 2.2) * .08; else if (/^Wing/.test(n)) q.rotation.y = (h.x < 0 ? 1 : -1) * Math.sin(t * 10) * .45; else if (/^Ante/.test(n)) q.rotation.x = Math.sin(t * 2) * .08; }
    });
  } };
}

function ward() { /* Ghosts of Java: a hospital door that never quite closes */
  const frame = clay('#1d4336', { roughness: .45 }), leafM = clay('#3f8069', { roughness: .42 }), panel = clay('#2c6350', { roughness: .5 }), brass = clay('#e8b64c', { metalness: .85, roughness: .26 }), inside = clay('#0f2f26', { roughness: 1 }), cloth = clay('#fffaf0', { roughness: .8 }), tie = clay('#d8453a', { roughness: .7 }), eye = clay('#ffffff', { roughness: .4, glow: .8 });
  const box = group(mesh(block(.26, 3.5, 1.05, .08), frame, -.94, 1.75, -.35), mesh(block(.26, 3.5, 1.05, .08), frame, .94, 1.75, -.35), mesh(block(2.3, .3, 1.15, .09), frame, 0, 3.52, -.35), mesh(block(2.2, .14, 1.15, .05), frame, 0, .07, -.35), mesh(new T.PlaneGeometry(1.66, 3.3), inside, 0, 1.75, -.72), mesh(block(1.7, 3.4, .1, .02, 1), frame, 0, 1.75, -.82));
  for (const [x, r] of [[-.808, 1], [.808, -1]]) { const p = mesh(new T.PlaneGeometry(.92, 3.3), inside, x, 1.75, -.32); p.rotation.y = r * Math.PI / 2; box.add(p); } const top = mesh(new T.PlaneGeometry(1.66, .92), inside, 0, 3.365, -.32); top.rotation.x = Math.PI / 2; box.add(top); const base = mesh(new T.PlaneGeometry(1.66, .92), inside, 0, .145, -.32); base.rotation.x = -Math.PI / 2; box.add(base);
  const leaf = group(mesh(block(1.58, 3.16, .13, .05), leafM, .79, 1.74, 0), mesh(block(.86, .82, .16, .06), panel, .79, 2.54, 0), mesh(block(.7, .66, .18, .04), clay('#d7ecc9', { roughness: .2, glow: .2 }), .79, 2.54, 0), mesh(block(1.06, 1.18, .16, .06), panel, .79, 1.04, 0), mesh(new T.SphereGeometry(.085, 20, 14), brass, 1.42, 1.78, .13), mesh(tube(.035, .035, .16).rotateX(Math.PI / 2), brass, 1.42, 1.78, .06)); leaf.position.set(-.8, 0, .2); loose(leaf);
  /* a pocong is a shroud tied at the ankles, the neck and the top of the head. This one has the same big eyes as the pets */
  const ghost = group(mesh(lathe([[0, .02], [.27, .03], [.33, .12], [.31, .22], [.4, .5], [.47, .95], [.47, 1.25], [.42, 1.42], [.45, 1.56], [.53, 1.82], [.53, 2.06], [.44, 2.3], [.2, 2.5], [.12, 2.57], [.18, 2.7], [.27, 2.82], [.16, 2.8], [0, 2.7]]), cloth)); loose(ghost);
  for (const [y, r, m, tilt, thick] of [[1.43, .425, tie, 0, .042], [2.56, .135, tie, 0, .045], [.21, .315, tie, 0, .042], [1.1, .465, cloth, .2, .022], [.8, .445, cloth, -.17, .022], [.52, .4, cloth, .14, .022]]) { const o = mesh(new T.TorusGeometry(r, thick, 10, 40), m, 0, y, 0); o.rotation.set(Math.PI / 2, tilt, 0); ghost.add(o); }
  const hood = mesh(new T.TorusGeometry(.335, .05, 12, 40), cloth, 0, 1.95, .4), faceM = mesh(new T.SphereGeometry(.34, 32, 24), clay('#c9d6bd', { roughness: .6 }), 0, 1.95, .33); hood.scale.set(1, 1.06, 1); hood.rotation.x = -.06; faceM.scale.set(1, 1.06, .72); ghost.add(hood, faceM);
  const eyes = new T.Group(); for (const s of [-1, 1]) { const e = group(mesh(new T.SphereGeometry(.088, 24, 18), clay('#120e0c', { roughness: .16 })), mesh(new T.SphereGeometry(.028, 12, 10), eye, .026, .04, .075), mesh(new T.SphereGeometry(.014, 10, 8), eye, -.03, -.035, .08)); e.children[0].scale.set(1, 1.35, .7); e.position.set(s * .135, 0, .545); e.rotation.y = s * .28; eyes.add(e); } eyes.position.y = 1.98; ghost.add(loose(eyes));
  const mouth = mesh(new T.SphereGeometry(.036, 16, 12), clay('#120e0c', { roughness: .3 }), 0, 1.81, .555); mouth.scale.set(.9, 1.25, .5); ghost.add(mouth); for (const s of [-1, 1]) { const m = mesh(new T.SphereGeometry(.045, 14, 10), clay('#f39aa8'), s * .23, 1.855, .5); m.scale.set(1, .7, .4); ghost.add(m); }
  ghost.scale.setScalar(.92); ghost.position.set(.2, .1, -.2); const REST = -1.2;
  return { w: 2.64, h: 3.72, body: group(box, leaf, ghost), yaw: -.24, long: 2.5, swing: 0, act(a) {
    const open = smooth(a / .3) - smooth((a - 1.75) / .22), out = smooth((a - .22) / .3) - smooth((a - 1.35) / .35), slam = a > 1.95 ? Math.exp(-(a - 1.95) * 7) * Math.sin((a - 1.95) * 26) * .1 : 0;
    leaf.rotation.y = mix(REST, -1.85, open) + slam - (a > 1.75 && a < 2.4 ? -.45 * smooth((a - 1.75) / .2) * (1 - smooth((a - 2.05) / .35)) : 0); ghost.position.set(.2 - out * .1, .1 + Math.abs(Math.sin(a * 11)) * .16 * out, -.2 + out * .8); ghost.rotation.set(out * .06, 0, Math.sin(a * 11) * .07 * out);
  }, idle() { ghost.rotation.set(0, 0, 0); }, live(t, look, busy) { const wink = t % 4.3 > 4.18 ? .1 : 1; eyes.scale.y = wink; if (busy) return; leaf.rotation.y = REST + Math.sin(t * .9) * .07; ghost.position.set(.2 + Math.sin(t * .7) * .04, .1, -.2); ghost.rotation.z = -.03 + Math.sin(t * .9) * .035; ghost.rotation.y = look.x * .5 + .1; } };
}

function clapper() { /* the reel factory */
  const ink = clay('#231d1c', { roughness: .42 }), steel = clay('#dfe3ea', { metalness: .9, roughness: .24 });
  const slate = paint(480, 8, 536, 306, 1000, (x, w, h) => {
    x.fillStyle = '#231d1c'; x.fillRect(-10, -10, w + 20, h + 20); x.strokeStyle = '#ffeede'; x.lineWidth = 6; for (const y of [186, 380]) { x.beginPath(); x.moveTo(30, y); x.lineTo(w - 30, y); x.stroke(); } for (const X of [352, 676]) { x.beginPath(); x.moveTo(X, 204); x.lineTo(X, 362); x.stroke(); }
    x.fillStyle = '#ffeede'; type(x, 112); x.fillText('Reel factory', 42, 132, w - 84); [['Scenes', '12'], ['Sounds', '42'], ['Seconds', '73']].forEach(([a, b], i) => { const X = 42 + i * 324; x.fillStyle = '#dfb0a2'; type(x, 40, 600, 'normal'); x.fillText(a, X, 240); x.fillStyle = '#ffeede'; type(x, 112); x.fillText(b, X, 346); }); x.fillStyle = '#ff6a58'; type(x, 84, 750, 'semi-expanded'); x.fillText('Rendered in React', 42, 492, w - 84);
  });
  const stripes = (flip) => paint(480, flip ? 418 : 328, 536, 67, 1024, (x, w, h) => { x.fillStyle = '#ffeede'; x.fillRect(-10, -10, w + 20, h + 20); x.fillStyle = '#f2402d'; for (let i = -1; i < 9; i++) { const X = i * 146; x.beginPath(); if (flip) { x.moveTo(X, 0); x.lineTo(X + 73, 0); x.lineTo(X + 143, h); x.lineTo(X + 70, h); } else { x.moveTo(X + 70, 0); x.lineTo(X + 143, 0); x.lineTo(X + 73, h); x.lineTo(X, h); } x.fill(); } });
  const bar = (map) => group(mesh(block(2.84, .36, .2, .06), clay('#ffeede')), mesh(sheet(2.8, .34, .05), printed(map, .4), 0, 0, .104));
  const arm = bar(stripes(false)); arm.position.set(1.36, .19, 0); const hinge = loose(group(arm)); hinge.position.set(-1.36, 2.06, 0); const low = bar(stripes(true)); low.position.set(0, 1.86, 0);
  const plate = mesh(block(.34, .5, .06, .04, 2), steel, -1.2, 1.98, .12), pin = mesh(new T.SphereGeometry(.07, 18, 12), steel, -1.24, 2.06, .16);
  const all = group(mesh(block(2.84, 1.68, .2, .1), ink, 0, .84, 0), mesh(sheet(2.62, 1.5, .06), printed(slate), 0, .84, .104), low, hinge, plate, pin); all.rotation.x = -.1; loose(all); const OPEN = .34;
  return { w: 2.8, h: 3.1, body: group(all), yaw: -.26, long: 1.3, act(a) { const wide = smooth(a / .24), shut = smooth((a - .28) / .07), again = smooth((a - .75) / .4); hinge.rotation.z = OPEN + wide * .3 - shut * (OPEN + .3) + again * OPEN; const kick = a > .35 ? Math.exp(-(a - .35) * 10) : 0; all.scale.set(1 + kick * .05, 1 - kick * .07, 1); all.rotation.z = Math.sin(a * 40) * kick * .03; }, idle() { all.scale.setScalar(1); all.rotation.z = 0; }, live(t, look, busy) { if (!busy) hinge.rotation.z = OPEN + Math.sin(t * 1.3) * .035; } };
}

/* the soft dark patch under each toy: all of them drawn at once, and paler the higher the toy jumps */
function patches(n) {
  const at = [], idx = []; for (let i = 0; i < n; i++) { at.push(-1, -1, i, 1, -1, i, 1, 1, i, -1, 1, i); idx.push(...[0, 1, 2, 0, 2, 3].map(k => k + i * 4)); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(at), 3)); g.setIndex(idx); const spots = Array.from({ length: n }, () => new T.Vector4());
  const o = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { spots: { value: spots } }, vertexShader: `uniform vec4 spots[${n}]; varying vec2 vAt; varying float vLift; void main() { vec4 s = spots[int(position.z + .5)]; vAt = position.xy; vLift = s.w; float w = s.z * mix(.85, .62, s.w), d = s.z * mix(.5, .31, s.w); gl_Position = projectionMatrix * viewMatrix * vec4(s.x + position.x * w, s.y + position.y * d * ${Math.sin(TILT).toFixed(4)}, -.1 - position.y * d * ${Math.cos(TILT).toFixed(4)}, 1.); }`,
    fragmentShader: 'varying vec2 vAt; varying float vLift; void main() { float r = length(vAt); gl_FragColor = vec4(.369, .173, 0., (r < .45 ? mix(.62, .3, r / .45) : mix(.3, 0., min(1., (r - .45) / .55))) * vLift * vLift); }' }));
  o.frustumCulled = false; o.renderOrder = -1; return { o, spots };
}

export async function start(hero) {
  const canvas = hero.querySelector('.toys'), items = [...hero.querySelectorAll('.cast li')], small = innerWidth < 900;
  addEventListener('scroll', () => { moved = performance.now(); }, { passive: true });
  new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; if (seen) { wake?.(); wake = null; } }).observe(hero); await breathe();
  /* no graphics card, no stage: drawn by the processor alone it would only stutter */
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true }); if (!context) throw new Error('no graphics card');
  const gl = new T.WebGLRenderer({ canvas, context });
  gl.toneMapping = T.NeutralToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.autoUpdate = false; gl.shadowMap.type = T.VSMShadowMap; /* one look-up per pixel, and soft */
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(20, 1, 1, 80); scene.matrixWorldAutoUpdate = false;
  const sun = new T.DirectionalLight('#fff', 1); sun.castShadow = true; sun.shadow.mapSize.set(small ? 512 : 1024, 512); sun.shadow.radius = 3; sun.shadow.blurSamples = 8; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.position.set(-7, 14, 13); scene.add(sun, sun.target);
  const floor = new T.Mesh(new T.PlaneGeometry(60, 9), new T.ShadowMaterial({ color: '#7a3c00', opacity: .34, depthWrite: false })); floor.rotation.x = -Math.PI / 2 + TILT; floor.receiveShadow = true; floor.renderOrder = -2; scene.add(floor);
  await breathe();

  /* ---------- the cast ---------- */
  await Promise.race([document.fonts?.load('800 100px "Mona Sans"') ?? 0, new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  desk.width = desk.height = SHEET; pen.fillStyle = '#fff'; pen.fillRect(0, 0, SHEET, SHEET);
  const kit = await load((m) => clay(new T.Color().setRGB(...m.c, T.LinearSRGBColorSpace), { roughness: clamp(m.r, .42, .7), glow: m.e ? .3 : 0 })); await breathe();
  const heart = glowing(96, (x) => { x.scale(4, 4); x.fillStyle = '#ff4f7b'; x.fill(new Path2D('M12 21S3 14.500 3 8.500A4.800 4.800 0 0 1 12 6a4.800 4.800 0 0 1 9 2.500C21 14.500 12 21 12 21z')); });
  const make = { forms, camera, pets: () => pack(kit, heart), ward, clapper }, toys = [];
  for (const li of items) {
    const t = await make[li.dataset.toy](), hold = group(t.body), spin = group(hold); await breathe(); t.body.position.x = t.shift || 0; scene.add(spin);
    const hit = new T.Mesh(new T.BoxGeometry(t.w * .94, t.h * .96, 1.4)); hit.position.y = t.h * .48; hit.visible = false; hold.add(hit); hit.userData.toy = t;
    toys.push(Object.assign(t, { li, slot: li.querySelector('.slot'), hold, spin, hit, home: new T.Vector3(), k: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, sq: 0, vs: 0, roll: 0, turn: { x: 0, y: 0 }, a: -1, held: false }));
  }
  const { o: soft, spots } = patches(toys.length); scene.add(soft);

  /* ---------- Starlume ---------- */
  const D = kit.Starlume, parts = Object.values(D.parts), nose = Math.min(...parts.map(g => g.userData.home.z)), tail = Math.max(...parts.map(g => g.userData.home.z)); parts.forEach(loose); scene.add(D.root);
  const fly = { d: 0, trail: [], head: new T.Vector3(), up: new T.Vector3(0, .4, 1).normalize(), S: .5, path: null, long: 1, free: false, low: false };

  const page = new T.CanvasTexture(desk); page.colorSpace = T.SRGBColorSpace; page.anisotropy = 8; const { all, sync } = fuse([...toys.map(t => t.body), D.root], page); scene.add(all); await breathe();

  let sharp = 1, slow = 16, calmFor = 0, W = 0, H = 0, was = '', raf = 0, last = 0, clock = 0, on = true, live = false, heavy = 0, odd = false, beat = 0, pointer = null, grab = null, over = null;
  const world = (x, y, z = 0) => new T.Vector3((x - W / 2) / 100, (H / 2 - y) / 100, z);
  function size() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return; const dots = Math.min(devicePixelRatio || 1, small ? 2 : 1.75) * sharp, key = [W, H, dots].join();
    if (key !== was) { was = key; gl.setPixelRatio(dots); gl.setSize(W, H, false); cam.aspect = W / H; cam.fov = Math.atan(H / 200 / AWAY) * 360 / Math.PI; cam.position.set(0, 0, AWAY); cam.updateProjectionMatrix(); }
    const at = hero.getBoundingClientRect();
    for (const t of toys) { const r = t.slot.getBoundingClientRect(); t.home.copy(world(r.left - at.left + r.width / 2, r.bottom - at.top)); t.k = Math.min(r.width / 100 / t.w, r.height / 100 / t.h); }
    floor.visible = new Set(toys.map(t => Math.round(t.home.y * 4))).size === 1; floor.position.set(0, toys[0].home.y, 0);
    const s = sun.shadow.camera, half = W / 200 + 1; Object.assign(s, { left: -half, right: half, top: H / 200 + 2, bottom: -H / 200 - 2, near: 1, far: 50 }); s.updateProjectionMatrix();
    course(at); if (live) { beat = 0; draw(0); kick(); } /* a new size wipes the picture, so it is painted again before anyone can see */
  }
  /* the way through the headline, out over the toys and back */
  function course(at) {
    const h1 = hero.querySelector('h1').getBoundingClientRect(), row = hero.querySelector('.hero-row').getBoundingClientRect(), cast = hero.querySelector('.cast').getBoundingClientRect(), n = Math.max(2, Math.round(h1.height / parseFloat(getComputedStyle(hero.querySelector('h1')).lineHeight)));
    const line = (i) => h1.top - at.top + h1.height * (i + .5) / n, L = h1.left - at.left, R = L + h1.width, X = (k) => mix(L, R, k), lh = h1.height / n, w = lh * .3, stage = (k) => cast.top - at.top + cast.height * k, a = line(n - 1), b = line(0), out = W + 260 + 360 * Math.min(1, W / 1500);
    fly.S = clamp(lh / 126, .3, 1) * .46;
    const P = [[out, a - lh, 0], [X(.92), a - w, .6], [X(.72), a + w, -.4], [X(.52), a - w, .6], [X(.32), a + w, -.4], [X(.12), a - w * .6, .5], [L - lh * .95, (a + b) / 2, 0], [X(.1), b + w * .4, .5], [X(.27), b - w, -.4], [X(.45), b + w, .6], [X(.64), b - w * .2, 0], [X(.86), mix(b, a, .6), 1.2], [X(.99), stage(.02), 2.2], [X(.84), stage(.24), 1.6], [X(.7), stage(.12), -2.6], [X(.5), stage(.02), -2.8], [X(.33), stage(.3), -2.4], [X(.2), stage(.2), 1.2], [X(.06), stage(-.02), 2.4], [X(.2), row.top - at.top - 6, 1.8], [X(.5), row.top - at.top + row.height * .4, .6], [X(.8), row.top - at.top + row.height * .2, 0], [out, row.top - at.top + 40, 0], [out + 260, a, 0]];
    const part = fly.d / fly.long; fly.path = new T.CatmullRomCurve3(P.map(p => world(...p)), true, 'centripetal'); fly.path.arcLengthDivisions = 600; fly.long = fly.path.getLength(); fly.d = part % 1 * fly.long; fly.trail = [];
  }

  /* ---------- poke, pick up, throw ---------- */
  const ray = new T.Raycaster(), spotOf = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const find = (p) => { ray.setFromCamera(new T.Vector2(p.x / W * 2 - 1, 1 - p.y / H * 2), cam); return ray.intersectObjects(toys.map(t => t.hit), false)[0]?.object.userData.toy ?? null; };
  const poke = (t, hop = 2.6) => { if (t.a >= 0 && t.a < t.long * .8) return; t.begin?.(); t.a = 0; if (t.y <= .01 && !t.held) t.vy = hop; kick(); };
  const mine = (e) => !e.target.closest('a, button');
  hero.addEventListener('pointermove', e => {
    if (!live) return; const p = spotOf(e); if (e.pointerType !== 'touch') pointer = p;
    if (grab && e.pointerId === grab.id) { grab.p = p; if (!grab.moved && Math.hypot(p.x - grab.x, p.y - grab.y) > 6) { grab.moved = true; grab.t.held = true; hero.classList.add('holding'); } kick(); return; }
    if (e.pointerType === 'touch') return; const t = mine(e) ? find(p) : null; if (t !== over) { over = t; hero.classList.toggle('can-hold', !!t); if (t) poke(t); } kick();
  });
  hero.addEventListener('pointerdown', e => { if (!live || grab || e.button || !mine(e)) return; const p = spotOf(e), t = find(p); if (!t) return; if (e.pointerType === 'mouse') e.preventDefault(); grab = { t, id: e.pointerId, x: p.x, y: p.y, p, dx: t.home.x + t.x - (p.x - W / 2) / 100, dy: t.home.y + t.y - (H / 2 - p.y) / 100, moved: false }; try { hero.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } });
  const drop = (e, ok) => { if (!grab || e.pointerId !== grab.id) return; const { t, moved } = grab; grab = null; t.held = false; hero.classList.remove('holding'); if (moved) { const v = Math.hypot(t.vx, t.vy), k = v > 16 ? 16 / v : 1; t.vx *= k; t.vy *= k; } else if (ok) { t.a = -1; poke(t, 3.4); } kick(); };
  addEventListener('pointerup', e => drop(e, true)); addEventListener('pointercancel', e => drop(e, false)); hero.addEventListener('lostpointercapture', e => drop(e, false));
  hero.addEventListener('pointerleave', () => { pointer = null; over = null; hero.classList.remove('can-hold'); });
  toys.forEach(t => { const a = t.li.querySelector('a'); a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') poke(t); }); a.addEventListener('focus', () => { if (a.matches(':focus-visible')) poke(t); }); });

  function move(t, dt) {
    if (t.held && grab) {
      const x = (grab.p.x - W / 2) / 100 + grab.dx - t.home.x, y = Math.max(-.2, (H / 2 - grab.p.y) / 100 + grab.dy - t.home.y); t.vx = mix(t.vx, clamp((x - t.x) * 18, -30, 30), .5); t.vy = mix(t.vy, clamp((y - t.y) * 18, -30, 30), .5); t.x += t.vx * dt; t.y += t.vy * dt; t.z = mix(t.z, 2, Math.min(1, dt * 10));
    } else {
      const flying = t.y > 0 || t.vy > 0; if (flying) t.vy -= GRAVITY * dt; t.x += t.vx * dt; t.y += t.vy * dt;
      const edge = W / 200 - t.w * t.k * .4; for (const s of [-1, 1]) if ((t.home.x + t.x) * s > edge && t.vx * s > 0) { t.x = edge * s - t.home.x; t.vx *= -.55; }
      if (t.y <= 0) {
        if (t.vy < -1.4) { t.vs -= Math.min(4.2, -t.vy * .55); if (t.vy < -5) for (const o of toys) if (o !== t && !o.held && o.y <= 0 && Math.abs(o.home.x + o.x - t.home.x - t.x) < 3.2 && Math.abs(o.home.y - t.home.y) < .5) o.vy = Math.min(3, -t.vy * .22); }
        t.y = 0; t.vy = t.vy < -3 ? -t.vy * .34 : 0; t.vx *= Math.exp(-dt * 9);
        if (!t.vy && Math.abs(t.vx) < .7 && Math.abs(t.x) > .03) { if (Math.abs(t.x) > .25) { t.vy = 2.5; t.vx = clamp(-t.x / .3, -4.4, 4.4); } else { t.x *= Math.exp(-dt * 8); t.vx = 0; } } /* hop back home */
        else if (Math.abs(t.x) <= .03 && !t.vy) { t.x = 0; if (Math.abs(t.vx) < .7) t.vx = 0; }
      }
      if (t.y <= 0) t.z = mix(t.z, 0, Math.min(1, dt * 7));
    }
    t.vs += (-t.sq * 260 - t.vs * 15) * dt; t.sq += t.vs * dt;
  }
  const look = { x: 0, y: 0 };
  function pose(t, dt) {
    move(t, dt); if (t.a >= 0) { t.a += dt; if (t.a >= t.long) { t.a = -1; t.idle?.(); } else t.act(t.a); }
    const cx = t.home.x + t.x, cy = t.home.y + t.y + t.h * t.k * .5, to = pointer && !grab ? world(pointer.x, pointer.y) : fly.free ? null : fly.head, near = to ? 1 : 0;
    const lx = to ? clamp((to.x - cx) / 6, -1, 1) : 0, ly = to ? clamp((to.y - cy) / 5, -1, 1) : 0, k = Math.min(1, dt * 5); t.turn.x += (lx * near - t.turn.x) * k; t.turn.y += (ly * near - t.turn.y) * k; look.x = t.turn.x; look.y = t.turn.y;
    t.live?.(clock, look, t.a >= 0); const roll = clamp(-t.vx * .045, -.6, .6); t.roll += (roll - t.roll) * Math.min(1, dt * 9);
    t.spin.position.set(cx, t.home.y + t.y, t.z); t.spin.rotation.x = TILT - look.y * .07; t.hold.rotation.set(0, t.yaw + look.x * (t.look ? .06 : .36), t.roll); const s = clamp(t.sq, -.3, .3) + clamp(t.vy * .012, -.08, .08) * (t.y > 0 ? 1 : 0); t.hold.scale.set(t.k * (1 - s * .55), t.k * (1 + s), t.k * (1 - s * .55));
    spots[toys.indexOf(t)].set(cx + t.y * .1, t.home.y, t.w * t.k, clamp(1 - t.y / 4.5, 0, 1));
  }

  /* the head leaves a trail, and each part follows it at its own distance */
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), lift = new T.Vector3();
  function sample(d, out, up) { const tr = fly.trail; let i = tr.length - 1; while (i > 0 && tr[i - 1].d > d) i--; const q = tr[i], p = tr[Math.max(0, i - 1)], k = q.d > p.d ? clamp((d - p.d) / (q.d - p.d), 0, 1) : 1; out.lerpVectors(p.p, q.p, k); up?.lerpVectors(p.u, q.u, k); return out; }
  function glide(dt) {
    for (const g of parts) g.visible = !fly.free; if (fly.free) { fly.low = false; return; } const S = fly.S, body = (tail - nose) * S;
    const put = (d) => { const was = c.copy(fly.head), first = !fly.trail.length; fly.path.getPointAt((d / fly.long % 1 + 1) % 1, fly.head); if (!first) { const go = was.sub(fly.head).negate(), n = go.length(); if (n > 1e-6) { go.divideScalar(n); fly.up.lerp(lift.set(0, 1, .6).normalize(), Math.min(1, n * .35)); fly.up.addScaledVector(go, -fly.up.dot(go)).normalize(); } } fly.trail.push({ p: fly.head.clone(), u: fly.up.clone(), d }); };
    if (!fly.trail.length) for (let d = fly.d - body - 1; d < fly.d; d += .12) put(d); /* the body is already stretched out behind it */
    fly.d += dt * (3 + Math.sin(clock * .6) * .5); put(fly.d); while (fly.trail.length > 4 && fly.trail[1].d < fly.d - body - 1) fly.trail.shift();
    D.root.scale.setScalar(S); fly.low = false; const marks = [];
    for (const g of parts) {
      const d = fly.d - (g.userData.home.z - nose) * S; sample(d, a, g.up); sample(d - .16, b).sub(sample(d + .16, c)); g.position.copy(a).divideScalar(S); g.updateMatrixWorld(); g.lookAt(b.normalize().add(a));
      marks.push(a.x * 100 * AWAY / (AWAY - a.z) + W / 2, H / 2 - a.y * 100 * AWAY / (AWAY - a.z)); const low = a.y - toys[0].home.y < 2.4; g.userData.unshaded = !low; if (low && Math.abs(a.x) < W / 200) fly.low = true; /* it only shades the toys when it flies low over them */
    }
    hero.dispatchEvent(new CustomEvent('brush', { detail: marks }));
  }
  addEventListener('starlume', e => { const f = !!e.detail; if (f !== fly.free) { fly.free = f; if (f) hero.dispatchEvent(new CustomEvent('brush', { detail: [] })); kick(); } }); /* there is only one: while it roams the page, the stage waits */

  function draw(dt) {
    for (const t of toys) pose(t, dt); glide(dt); scene.updateMatrixWorld(); sync();
    /* shadows are soft, so they may lag: only something flying needs a fresh one every time */
    if (beat++ % (grab || toys.some(t => t.y > .02) ? 1 : fly.low || toys.some(t => t.a >= 0) ? 2 : 5) === 0) gl.shadowMap.needsUpdate = true; gl.render(scene, cam);
  }
  function step(now) {
    raf = 0; if (heavy > 9 && (odd = !odd)) { raf = requestAnimationFrame(step); return; } /* a phone that struggles draws every second frame */
    const t0 = performance.now(), gap = now - last, dt = clamp(gap / 1000 || .016, 0, .05); last = now; clock += dt; draw(dt); heavy += (Math.min(30, performance.now() - t0) - heavy) * .06;
    slow += (clamp(gap, 0, 250) - slow) * .03; calmFor += clamp(gap, 0, 250) / 1000; /* real seconds: counted in frames, the slowest machine would wait longest */
    if (slow > 23 && calmFor > 2 && sharp > .75) { sharp -= .12; calmFor = 0; slow = 18; size(); return; }
    if (slow > 70 && calmFor > 4) return rest();
    if (on && !document.hidden) raf = requestAnimationFrame(step);
  }
  /* a machine that cannot keep up even with the smallest picture gets the still ones, and its time back */
  function rest() { if (!live) return; freeze(); ro.disconnect(); gl.dispose(); gl.forceContextLoss(); }
  function freeze() { live = false; cancelAnimationFrame(raf); raf = 0; if (grab) grab.t.held = false; grab = pointer = over = null; hero.classList.remove('can-hold', 'holding'); hero.dispatchEvent(new CustomEvent('brush', { detail: [] })); hero.dataset.stage = 'still'; }
  const kick = () => { if (!raf && on && live && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(step); } };

  size(); await Promise.race([gl.compileAsync(scene, cam), new Promise(r => setTimeout(r, 4000))]).catch(() => {}); await breathe();
  live = true; draw(.016); kick(); hero.dataset.stage = 'live';
  toys.forEach((t, i) => setTimeout(() => { if (t.y <= 0 && !t.held) { t.vy = 3.4; kick(); } }, 60 + i * 110)); /* a wave, once */
  const ro = new ResizeObserver(size); ro.observe(hero); ro.observe(hero.querySelector('.cast'));
  new IntersectionObserver(e => { on = e.at(-1).isIntersecting; if (on) kick(); else hero.dispatchEvent(new CustomEvent('brush', { detail: [] })); }).observe(hero);
  /* where each toy is on the screen and what it is doing, for the checks that play with the page */
  canvas.where = () => ({ toys: toys.map(t => ({ x: W / 2 + (t.home.x + t.x) * 100, y: H / 2 - (t.home.y + t.y + t.h * t.k * .4) * 100, up: t.y, side: t.x, held: !!t.held, act: t.a })), dragon: fly.free ? null : { x: W / 2 + fly.head.x * 100, y: H / 2 - fly.head.y * 100 }, clock, sharp });
  document.addEventListener('visibilitychange', kick); matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', e => { if (e.matches) rest(); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); freeze(); }); canvas.addEventListener('webglcontextrestored', () => { live = true; hero.dataset.stage = 'live'; was = ''; size(); });
}
