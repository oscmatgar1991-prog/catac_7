// MEDUSA H4.2: desenrolla la cola (el modelo la trae como un anillo cerrado que hace de base) y quita los orbes de las manos.
// La cola nueva nace en la pelvis, baja hasta el suelo y se arrastra hacia atrás en S; su color se copia rayo a rayo de la
// cola original (lomo, vientre y escamas). El resto de la malla no cambia. Cintas y cola quedan con huesos propios.
// Uso: node medusa_serpiente.mjs ENTRADA_rig.glb SALIDA.glb   (ENTRADA: la Medusa con esqueleto y sin comprimir)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)('sharp');

const [, , input, output] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const root = doc.getRoot(), buffer = root.listBuffers()[0];
const meshNode = root.listNodes().find((n) => n.getMesh()), prim = meshNode.getMesh().listPrimitives()[0];
const P = prim.getAttribute('POSITION').getArray(), U = prim.getAttribute('TEXCOORD_0'), IDX = prim.getIndices().getArray();
const NV = P.length / 3;
const oldSkin = root.listSkins()[0], oldNames = oldSkin.listJoints().map((n) => n.getName());
const J0 = prim.getAttribute('JOINTS_0').getArray(), W0 = prim.getAttribute('WEIGHTS_0');

const tex = await sharp(prim.getMaterial().getBaseColorTexture().getImage()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const texel = (u, v) => { const { width: w, height: h } = tex.info, x = Math.min(w - 1, Math.floor((u % 1 + 1) % 1 * w)), y = Math.min(h - 1, Math.floor((v % 1 + 1) % 1 * h)), o = (y * w + x) * 4; return [tex.data[o], tex.data[o + 1], tex.data[o + 2]]; };
const UV = new Float32Array(NV * 2), COL = [], e2 = [0, 0];
for (let i = 0; i < NV; i++) { U.getElement(i, e2); UV.set(e2, i * 2); COL.push(texel(e2[0], e2[1])); }

/* ---------- vectores y curvas ---------- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a), nor = (a) => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function curve(pts) {   // Catmull-Rom parametrizada por longitud (0..1)
  const d = [], cr = (p0, p1, p2, p3, t) => p1.map((_, k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t));
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 20; j++) d.push(cr(pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)], j / 20));
  d.push(pts[pts.length - 1]);
  const L = [0];
  for (let i = 1; i < d.length; i++) L.push(L[i - 1] + len(sub(d[i], d[i - 1])));
  const total = L[L.length - 1];
  const at = (s) => { const x = Math.max(0, Math.min(1, s)) * total; let i = 1; while (i < L.length - 1 && L[i] < x) i++; const k = (x - L[i - 1]) / (L[i] - L[i - 1] || 1); return add(d[i - 1], mul(sub(d[i], d[i - 1]), k)); };
  return { at, total, tan: (s) => nor(sub(at(s + 0.004), at(s - 0.004))) };
}
// marco de la sección: "lomo" (espalda al bajar, arriba en el suelo) y costado
function frame(c, s, ground) {
  const t = c.tan(s), g = ss(ground - 0.08, ground + 0.08, s);
  const ref = nor([0, g, -(1 - g) - 0.05]);
  const up = nor(sub(ref, mul(t, dot(ref, t)))), side = nor(cross(t, up));
  return { t, up, side };
}

/* ---------- cola original: baja por delante y da la vuelta completa ---------- */
const ring = [];
for (let a = 100; a <= 425; a += 25) { const r = a * Math.PI / 180; ring.push([0.002 + 0.205 * Math.cos(r), 0.064, -0.018 + 0.163 * Math.sin(r)]); }
const OLD = curve([[0, 0.34, 0.025], [0, 0.26, 0.047], [-0.008, 0.18, 0.055], [0, 0.105, 0.07], ...ring]);
/* ---------- cola nueva ---------- */
const NEW = curve([[0, 0.40, 0.018], [0, 0.31, 0.036], [0, 0.22, 0.055], [0, 0.13, 0.048], [0, 0.072, -0.01], [0.025, 0.063, -0.11], [0.09, 0.058, -0.21], [0.105, 0.054, -0.32],
  [0.035, 0.05, -0.42], [-0.075, 0.044, -0.50], [-0.11, 0.037, -0.60], [-0.055, 0.029, -0.70], [0.045, 0.022, -0.77], [0.095, 0.016, -0.84], [0.085, 0.013, -0.90]]);
const radius = (s) => s < 0.3 ? 0.064 - 0.006 * (s / 0.3) : s < 0.6 ? 0.058 - 0.008 * ((s - 0.3) / 0.3) : Math.max(0.006, 0.05 * Math.pow(1 - (s - 0.6) / 0.4, 0.8));
const gOld = 0.17, gNew = 0.27;

/* ---------- copia del color: rayos desde el eje de la cola vieja ---------- */
const CELL = 0.03, grid = new Map(), ck = (x, y, z) => x + ',' + y + ',' + z;
for (let t = 0; t < IDX.length; t += 3) {
  const v = [IDX[t], IDX[t + 1], IDX[t + 2]];
  if (v.every((i) => P[i * 3 + 1] > 0.45)) continue;
  const mn = [0, 1, 2].map((k) => Math.floor(Math.min(...v.map((i) => P[i * 3 + k])) / CELL)), mx = [0, 1, 2].map((k) => Math.floor(Math.max(...v.map((i) => P[i * 3 + k])) / CELL));
  for (let x = mn[0]; x <= mx[0]; x++) for (let y = mn[1]; y <= mx[1]; y++) for (let z = mn[2]; z <= mx[2]; z++) { const k = ck(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); }
}
const V = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
function ray(o, d, max) {
  let best = max, hit = null; const seen = new Set();
  for (let r = 0; r <= max; r += CELL * 0.5) {
    const p = add(o, mul(d, r));
    for (const t of grid.get(ck(...p.map((v) => Math.floor(v / CELL)))) || []) {
      if (seen.has(t)) continue; seen.add(t);
      const a = V(IDX[t]), e1 = sub(V(IDX[t + 1]), a), e3 = sub(V(IDX[t + 2]), a), h = cross(d, e3), det = dot(e1, h);
      if (Math.abs(det) < 1e-12) continue;
      const s = sub(o, a), u = dot(s, h) / det; if (u < 0 || u > 1) continue;
      const q = cross(s, e1), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue;
      const k = dot(e3, q) / det; if (k > 0.012 && k < best) { best = k; hit = [t, u, v]; }
    }
  }
  return hit;
}
const TW = 192, TH = 1536, img = Buffer.alloc(TW * TH * 3);
let huecos = 0;
function sample(so, a) {
  const h = ray(OLD.at(so), (() => { const f = frame(OLD, so, gOld); return add(mul(f.up, Math.cos(a)), mul(f.side, Math.sin(a))); })(), 0.095);
  if (!h) return null;
  const [t, u, v] = h, w = 1 - u - v, A = IDX[t] * 2, B = IDX[t + 1] * 2, C = IDX[t + 2] * 2;
  return texel(UV[A] * w + UV[B] * u + UV[C] * v, UV[A + 1] * w + UV[B + 1] * u + UV[C + 1] * v);
}
// parche de la cola original (s0..s1 y ángulo a0..a1) sin huecos
function patch(s0, s1, a0, a1, w, h) {
  const px = new Array(w * h).fill(null);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { px[j * w + i] = sample(s0 + (s1 - s0) * j / (h - 1), a0 + (a1 - a0) * i / (w - 1)); if (!px[j * w + i]) huecos++; }
  for (let it = 0; it < 60; it++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!px[j * w + i]) px[j * w + i] = px[Math.max(0, j - 1) * w + i] || px[j * w + Math.max(0, i - 1)] || px[Math.min(h - 1, j + 1) * w + i] || px[j * w + Math.min(w - 1, i + 1)];
  return (u, v) => px[Math.round(v * (h - 1)) * w + Math.round(u * (w - 1))] || [60, 30, 120];
}
const mirror = (x) => { const m = ((x % 2) + 2) % 2; return m > 1 ? 2 - m : m; };
const LOMO = patch(0.47, 0.72, -1.45, 1.45, 128, 256), VIENTRE = patch(0.04, 0.15, Math.PI - 0.55, Math.PI + 0.55, 64, 96);
for (let j = 0; j < TH; j++) {
  const s = j / (TH - 1), d = s * 1.45;   // distancia recorrida (misma escala de escamas que la original)
  for (let i = 0; i < TW; i++) {
    const a = i / TW * Math.PI * 2, off = Math.abs(a - Math.PI);   // 0 = vientre, PI = lomo
    let c = LOMO(mirror((a / Math.PI) * 1.15), mirror(d / 0.34));
    const k = (1 - ss(0.5, 0.85, off)) * (1 - ss(0.3, 0.55, s));
    if (k > 0) { const b = VIENTRE(mirror((a - Math.PI) / 1.1 + 0.5), mirror(d / 0.15)); c = c.map((v, n) => v * (1 - k) + b[n] * k); }
    img.set(c, (j * TW + i) * 3);
  }
}
const tailPng = await sharp(img, { raw: { width: TW, height: TH, channels: 3 } }).webp({ quality: 90 }).toBuffer();

/* ---------- qué se quita de la malla: el anillo de la base y los orbes ---------- */
const distTo = (c, p, n = 120) => { let m = 9; for (let i = 0; i <= n; i++) m = Math.min(m, len(sub(c.at(i / n), p))); return m; };
const stem = curve([[0, 0.34, 0.025], [0, 0.26, 0.047], [-0.008, 0.18, 0.055], [0, 0.105, 0.07]]);
const ORBS = [[0.203, 0.745, 0.045], [-0.2, 0.74, 0.045]];
const drop = new Uint8Array(NV);
for (let i = 0; i < NV; i++) {
  const p = V(i), [r, g, b] = COL[i], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (p[1] < 0.175 || (p[1] < 0.265 && distTo(stem, p) < 0.1)) drop[i] = 1;
  for (const o of ORBS) {
    const dd = len(sub(p, o));
    const vivo = (b > 135 && b - r > 60) || (b > 165 && g < 100 && r > 140) || (b > 200 && g > 160);   // fuego azul, magenta o su brillo
    if (p[1] > 0.655 && (dd < 0.062 || (dd < 0.12 && vivo))) drop[i] = 1;
  }
}
// MANOS: bajo el orbe el modelo no tiene palma; se cortan en la muñeca (donde acaba el brazalete) y se rehacen
const HAND = {};
{ const walk = (n) => { let t = [0, 0, 0], x = n; while (x && x.listParents) { t = add(t, x.getTranslation()); x = x.getParentNode(); } return t; };
  const at = Object.fromEntries(oldSkin.listJoints().map((n) => [n.getName(), walk(n)]));
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const E = at[`forearm_${s}`], d = nor(sub(at[`hand_${s}`], E));
    const oro = [];
    for (let i = 0; i < NV; i++) { const p = V(i), q = sub(p, E), t = dot(q, d), lat = len(sub(q, mul(d, t))), [r, g, b] = COL[i]; if (k * p[0] > 0.1 && t > 0.03 && t < 0.14 && lat < 0.05 && r > 95 && g > 60 && b < r * 0.75) oro.push(t); }
    oro.sort((a, b) => a - b);
    const tw = oro.length ? oro[Math.floor(oro.length * 0.93)] : len(sub(at[`hand_${s}`], E)) * 0.85;
    for (let i = 0; i < NV; i++) { const p = V(i), q = sub(p, E), t = dot(q, d), lat = len(sub(q, mul(d, t))); if (k * p[0] > 0.1 && t > tw && t < tw + 0.14 && lat < 0.062) drop[i] = 1; }
    const W0p = add(E, mul(d, tw - 0.006));
    const n = nor(sub([0, 1, 0.25], mul(d, dot([0, 1, 0.25], d)))), l = nor(cross(d, n));   // palma hacia arriba
    HAND[s] = { d, n, l: mul(l, dot(l, [0, 0, 1]) >= 0 ? 1 : -1), W: W0p };
  }
}

/* ---------- esqueleto nuevo ---------- */
const oldPos = {};
{ const walk = (n) => { let t = [0, 0, 0], x = n; while (x && x.listParents) { t = add(t, x.getTranslation()); x = x.getParentNode(); } return t; }; for (const n of oldSkin.listJoints()) oldPos[n.getName()] = walk(n); }
const BONES = [];
const bone = (name, parent, pos) => BONES.push([name, parent, pos]);
bone('root', null, oldPos.root); bone('spine', 'root', oldPos.spine); bone('chest', 'spine', oldPos.chest); bone('neck', 'chest', oldPos.neck); bone('head', 'neck', oldPos.head); bone('head_end', 'head', oldPos.head_end);
const mano = (s, x, y, z) => { const h = HAND[s]; return add(h.W, add(mul(h.d, x), add(mul(h.n, y), mul(h.l, z)))); };
for (const s of ['L', 'R']) {
  let par = 'chest';
  for (const b of ['clavicle', 'upper_arm', 'forearm']) { bone(`${b}_${s}`, par, oldPos[`${b}_${s}`]); par = `${b}_${s}`; }
  bone(`hand_${s}`, `forearm_${s}`, mano(s, 0, 0, 0)); bone(`hand_end_${s}`, `hand_${s}`, mano(s, 0.03, 0, 0));
  bone(`dedos_${s}_1`, `hand_${s}`, mano(s, 0.03, 0.001, 0)); bone(`dedos_${s}_2`, `dedos_${s}_1`, mano(s, 0.046, 0.005, 0));
  bone(`pulgar_${s}`, `hand_${s}`, mano(s, 0.01, 0, 0.011));
}
const NT = 16;
for (let k = 1; k <= NT; k++) bone(`tail_${k}`, k === 1 ? 'root' : `tail_${k - 1}`, NEW.at((k - 1) / NT));
bone('tail_end', `tail_${NT}`, NEW.at(1));
const RIB = [0.56, 0.45, 0.34, 0.23];
for (const [s, k] of [['L', 1], ['R', -1]]) { let par = 'chest'; RIB.forEach((y, i) => { bone(`cinta_${s}_${i + 1}`, par, [k * (0.12 + i * 0.015), y, -0.005]); par = `cinta_${s}_${i + 1}`; }); }
const id = Object.fromEntries(BONES.map((b, i) => [b[0], i]));

/* ---------- pesos de la malla original (se conservan los geodésicos; cintas y pelvis se reasignan) ---------- */
const J = new Uint16Array(NV * 4), W = new Float32Array(NV * 4), w4 = [0, 0, 0, 0];
const put = (Ja, Wa, v, w) => { const top = Object.entries(w).filter(([, x]) => x > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4); const sum = top.reduce((a, [, x]) => a + x, 0) || 1; top.forEach(([b, x], k) => { Ja[v * 4 + k] = id[b]; Wa[v * 4 + k] = x / sum; }); };
for (let i = 0; i < NV; i++) {
  W0.getElement(i, w4);
  const p = V(i), w = {};
  for (let k = 0; k < 4; k++) {
    if (!w4[k]) continue;
    let n = oldNames[J0[i * 4 + k]];
    if (/^tail/.test(n)) n = p[1] > 0.34 ? 'tail_1' : 'tail_2';
    if (/^snake/.test(n)) n = 'head';
    if (/^hand_end/.test(n)) n = n.replace('_end', '');
    w[n] = (w[n] || 0) + w4[k];
  }
  const lado = p[0] > 0 ? 'L' : 'R', [cr, cg, cb] = COL[i], oro = cr > 70 && cb < cr * 0.9;   // las cadenas doradas siguen a la cadera, no a las cintas
  const cinta = oro ? 0 : ss(0.085, 0.11, Math.abs(p[0])) * (1 - ss(0.52, 0.6, p[1]));
  if (cinta > 0) {
    const y = p[1]; let a = 0; while (a < RIB.length - 1 && y < RIB[a + 1]) a++;
    const b = Math.min(RIB.length - 1, a + 1), t = a === b ? 0 : ss(RIB[a], RIB[b], y);
    for (const n in w) w[n] *= 1 - cinta;
    w[`cinta_${lado}_${a + 1}`] = (w[`cinta_${lado}_${a + 1}`] || 0) + cinta * (1 - t);
    w[`cinta_${lado}_${b + 1}`] = (w[`cinta_${lado}_${b + 1}`] || 0) + cinta * t;
  }
  put(J, W, i, w);
}
const acc = (name, type, array) => doc.createAccessor(name).setType(type).setArray(array).setBuffer(buffer);
const keep = [];
for (let t = 0; t < IDX.length; t += 3) if (!(drop[IDX[t]] || drop[IDX[t + 1]] || drop[IDX[t + 2]])) keep.push(IDX[t], IDX[t + 1], IDX[t + 2]);
{ const key = new Map(), weld = new Int32Array(NV), par = Int32Array.from({ length: NV }, (_, i) => i);
  for (let i = 0; i < NV; i++) { const k = V(i).map((c) => Math.round(c * 2000)).join(); if (!key.has(k)) key.set(k, i); weld[i] = key.get(k); }
  const find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (let t = 0; t < keep.length; t += 3) { const a = find(weld[keep[t]]); par[find(weld[keep[t + 1]])] = a; par[find(weld[keep[t + 2]])] = a; }
  const size = {}, alto = {};
  for (let t = 0; t < keep.length; t += 3) { const r = find(weld[keep[t]]); size[r] = (size[r] || 0) + 1; alto[r] = Math.max(alto[r] || 0, P[keep[t] * 3 + 1]); }
  const limpio = [];
  for (let t = 0; t < keep.length; t += 3) if (size[find(weld[keep[t]])] > 250 && alto[find(weld[keep[t]])] > 0.42) limpio.push(keep[t], keep[t + 1], keep[t + 2]);
  keep.length = 0; for (const i of limpio) keep.push(i); }
prim.setIndices(acc('idx', 'SCALAR', new Uint32Array(keep)));
prim.setAttribute('JOINTS_0', acc('j', 'VEC4', J)).setAttribute('WEIGHTS_0', acc('w', 'VEC4', W));
prim.setAttribute('TANGENT', null);

/* ---------- malla de la cola nueva ---------- */
const AR = 40, AL = 200, s0 = 0.075;   // arranca dentro del muñón original para que no se vea la unión
const n2 = (AR + 1) * (AL + 1), TP = new Float32Array(n2 * 3), TN = new Float32Array(n2 * 3), TU = new Float32Array(n2 * 2), TJ = new Uint16Array(n2 * 4), TWt = new Float32Array(n2 * 4), TI = [];
const NB = 24, collar = new Array(NB).fill(0);
{ const sj = 0.12, c = NEW.at(sj), f = frame(NEW, sj, gNew);
  for (const i of keep) { const p = V(i); if (p[1] < 0.262 || p[1] > 0.3) continue; if (Math.abs(p[0]) > 0.085) continue; const q = sub(p, c), lat = sub(q, mul(f.t, dot(q, f.t))), r = len(lat); if (r > 0.08) continue;
    const bin = Math.floor(((Math.atan2(dot(lat, f.side), dot(lat, f.up)) / (2 * Math.PI)) + 1) % 1 * NB); collar[bin] = Math.max(collar[bin], r); }
  for (let k = 0; k < NB; k++) collar[k] = Math.max(radius(sj), collar[k]);
  for (let it = 0; it < 2; it++) { const c2 = collar.slice(); for (let k = 0; k < NB; k++) collar[k] = Math.max(c2[k], (c2[(k + NB - 1) % NB] + c2[(k + 1) % NB]) / 2); } }
for (let j = 0; j <= AL; j++) {
  const s = s0 + (1 - s0) * j / AL, c = NEW.at(s), f = frame(NEW, s, gNew), r = j === AL ? 0.0015 : radius(s);
  const x = s * NT + 0.5 - 1, a = Math.max(0, Math.min(NT - 1, Math.floor(x))), b = Math.min(NT - 1, a + 1), k = ss(0, 1, x - a);
  for (let i = 0; i <= AR; i++) {
    const v = j * (AR + 1) + i, ang = i / AR * Math.PI * 2, dir = add(mul(f.up, Math.cos(ang)), mul(f.side, Math.sin(ang)));
    const flat = 1 - 0.12 * Math.max(0, -Math.cos(ang)) * ss(gNew, gNew + 0.1, s);   // vientre algo plano: apoya en el suelo
    const u = (i / AR) * NB, k0 = Math.floor(u) % NB, rc = collar[k0] + (collar[(k0 + 1) % NB] - collar[k0]) * (u - Math.floor(u));
    const rr = r + Math.max(0, rc - r) * (1 - ss(0.13, 0.3, s)) - 0.009 * (1 - ss(s0, s0 + 0.035, s));
    const p = add(c, mul(dir, rr * flat));
    p[1] = Math.max(0.0015, p[1]);
    TP.set(p, v * 3); TN.set(dir, v * 3); TU.set([i / AR, s], v * 2);
    put(TJ, TWt, v, a === b ? { [`tail_${a + 1}`]: 1 } : { [`tail_${a + 1}`]: 1 - k, [`tail_${b + 1}`]: k });
  }
}
for (let j = 0; j < AL; j++) for (let i = 0; i < AR; i++) { const a = j * (AR + 1) + i, b = a + AR + 1; TI.push(a, b, a + 1, a + 1, b, b + 1); }
// orientación de las caras hacia fuera
{ const [a, b, c] = [TI[0], TI[1], TI[2]].map((i) => [TP[i * 3], TP[i * 3 + 1], TP[i * 3 + 2]]);
  if (dot(cross(sub(b, a), sub(c, a)), [TN[TI[0] * 3], TN[TI[0] * 3 + 1], TN[TI[0] * 3 + 2]]) < 0) for (let t = 0; t < TI.length; t += 3) { const x = TI[t + 1]; TI[t + 1] = TI[t + 2]; TI[t + 2] = x; } }
const om = prim.getMaterial();
const mat = doc.createMaterial('cola').setBaseColorTexture(doc.createTexture('cola').setImage(tailPng).setMimeType('image/webp')).setRoughnessFactor(0.34).setMetallicFactor(0.22).setDoubleSided(om.getDoubleSided());
const tp = doc.createPrimitive().setMaterial(mat).setIndices(acc('ti', 'SCALAR', new Uint32Array(TI)))
  .setAttribute('POSITION', acc('tp', 'VEC3', TP)).setAttribute('NORMAL', acc('tn', 'VEC3', TN)).setAttribute('TEXCOORD_0', acc('tu', 'VEC2', TU))
  .setAttribute('JOINTS_0', acc('tj', 'VEC4', TJ)).setAttribute('WEIGHTS_0', acc('tw', 'VEC4', TWt));
meshNode.getMesh().addPrimitive(tp);

/* ---------- manos nuevas ---------- */
{ const piel = []; for (let i = 0; i < NV; i++) { const p = V(i), [r, g, b] = COL[i]; if (Math.abs(p[0]) > 0.085 && Math.abs(p[0]) < 0.14 && p[1] > 0.56 && p[1] < 0.68 && !drop[i] && r > 95 && r > g && b > g && r > b * 0.75) piel.push([r, g, b]); }
  const med = [0, 1, 2].map((c) => { const v = piel.map((x) => x[c]).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length * 0.72)] : [165, 115, 150][c]; });
  const GW = 64, grad = Buffer.alloc(GW * 8 * 3);
  for (let j = 0; j < 8; j++) for (let i = 0; i < GW; i++) { const u = i / (GW - 1), k = ss(0.55, 0.85, u), n = ss(0.86, 0.9, u), tinte = [105, 55, 150], una = [42, 18, 62];
    grad.set(med.map((c, m) => Math.round((c * (1 - k) + tinte[m] * k) * (1 - n) + una[m] * n)), (j * GW + i) * 3); }
  const png = await sharp(grad, { raw: { width: GW, height: 8, channels: 3 } }).png().toBuffer();
  const HP = [], HN = [], HU = [], HJ = [], HW = [], HI = [];
  const SEG = 10;
  // tubo por puntos [posición, radio, u, pesos]; aplana = sección elíptica (palma)
  function tubo(h, pts, ancho = 1, alto = 1) {
    const base = HP.length / 3;
    pts.forEach(([p, r, u, w], j) => {
      const t = nor(sub(pts[Math.min(pts.length - 1, j + 1)][0], pts[Math.max(0, j - 1)][0]));
      const sd = nor(cross(t, h.n)), up = nor(cross(sd, t));
      for (let i = 0; i <= SEG; i++) {
        const a = i / SEG * Math.PI * 2, o = add(mul(sd, Math.cos(a) * r * ancho), mul(up, Math.sin(a) * r * alto)), v = HP.length / 3;
        HP.push(...add(p, o)); HN.push(...nor(add(mul(sd, Math.cos(a) / ancho), mul(up, Math.sin(a) / alto)))); HU.push(u, 0.5);
        const ja = [0, 0, 0, 0], wa = [0, 0, 0, 0]; put(ja, wa, 0, w); HJ.push(...ja); HW.push(...wa);
      }
    });
    for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < SEG; i++) { const a = base + j * (SEG + 1) + i, b = a + SEG + 1; HI.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  for (const s of ['L', 'R']) {
    const h = HAND[s], P3 = (x, y, z) => mano(s, x, y, z);
    const H = { [`hand_${s}`]: 1 }, D1 = { [`dedos_${s}_1`]: 1 }, D2 = { [`dedos_${s}_2`]: 1 };
    tubo(h, [[P3(-0.022, 0, 0), 0.0125, 0.05, { [`forearm_${s}`]: 1 }], [P3(-0.004, 0, 0), 0.0105, 0.1, { [`forearm_${s}`]: 0.5, [`hand_${s}`]: 0.5 }], [P3(0.008, 0, 0), 0.0115, 0.15, H], [P3(0.022, 0, 0), 0.0135, 0.25, H], [P3(0.031, 0.001, 0), 0.0115, 0.3, H], [P3(0.035, 0.001, 0), 0.001, 0.32, H]], 1.15, 0.55);
    [[0.0105, 0.031], [0.0035, 0.037], [-0.0035, 0.035], [-0.0105, 0.028]].forEach(([z, L]) => {
      const zz = z * 1.12;
      tubo(h, [[P3(0.024, 0, z * 0.85), 0.0046, 0.3, H], [P3(0.031, 0.001, z), 0.0042, 0.45, { [`hand_${s}`]: 0.5, [`dedos_${s}_1`]: 0.5 }], [P3(0.031 + L * 0.45, 0.005, zz), 0.0036, 0.62, { [`dedos_${s}_1`]: 0.5, [`dedos_${s}_2`]: 0.5 }],
        [P3(0.031 + L * 0.75, 0.009, zz), 0.003, 0.82, D2], [P3(0.031 + L, 0.016, zz), 0.0017, 0.9, D2], [P3(0.031 + L * 1.22, 0.022, zz), 0.0002, 1, D2]]);
    });
    const T = { [`pulgar_${s}`]: 1 };
    tubo(h, [[P3(0.008, -0.001, 0.007), 0.006, 0.2, H], [P3(0.018, 0.002, 0.018), 0.0052, 0.45, T], [P3(0.028, 0.007, 0.023), 0.0038, 0.68, T], [P3(0.037, 0.013, 0.025), 0.0022, 0.9, T], [P3(0.043, 0.018, 0.026), 0.0002, 1, T]]);
  }
  const mm = doc.createMaterial('mano').setBaseColorTexture(doc.createTexture('mano').setImage(png).setMimeType('image/png')).setRoughnessFactor(0.45).setMetallicFactor(0.08).setDoubleSided(true);
  meshNode.getMesh().addPrimitive(doc.createPrimitive().setMaterial(mm).setIndices(acc('hi', 'SCALAR', new Uint32Array(HI)))
    .setAttribute('POSITION', acc('hp', 'VEC3', new Float32Array(HP))).setAttribute('NORMAL', acc('hn', 'VEC3', new Float32Array(HN))).setAttribute('TEXCOORD_0', acc('hu', 'VEC2', new Float32Array(HU)))
    .setAttribute('JOINTS_0', acc('hj', 'VEC4', new Uint16Array(HJ))).setAttribute('WEIGHTS_0', acc('hw', 'VEC4', new Float32Array(HW))));
}

/* ---------- sustituye esqueleto y animaciones ---------- */
for (const a of root.listAnimations()) { for (const c of a.listChannels()) c.dispose(); for (const s of a.listSamplers()) s.dispose(); a.dispose(); }
meshNode.setSkin(null);
const oldNodes = oldSkin.listJoints();
oldSkin.dispose();
for (const n of oldNodes) n.dispose();
const nodes = {};
for (const [name, parent, pos] of BONES) { nodes[name] = doc.createNode(name).setTranslation(parent ? sub(pos, BONES[id[parent]][2]) : pos); if (parent) nodes[parent].addChild(nodes[name]); }
root.listScenes()[0].addChild(nodes.root);
const skin = doc.createSkin('rig').setSkeleton(nodes.root);
const ibm = new Float32Array(BONES.length * 16);
BONES.forEach(([name, , p], i) => { skin.addJoint(nodes[name]); ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1], i * 16); });
skin.setInverseBindMatrices(acc('ibm', 'MAT4', ibm));
meshNode.setSkin(skin);
await io.write(output, doc);
console.log(`huesos ${BONES.length} · triángulos quitados ${(IDX.length - keep.length) / 3} · cola nueva ${TI.length / 3} · largo ${NEW.total.toFixed(2)} (antes ${OLD.total.toFixed(2)}) · texeles del parche sin rayo ${huecos}`);
