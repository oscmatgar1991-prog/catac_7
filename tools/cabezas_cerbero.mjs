// CERBERO: el modelo tiene tres cabezas pero solo la central traía huesos. Este script añade a las laterales cuello,
// cabeza y mandíbula propios (y mandíbula a la central), reparte el peso de sus vértices y les escribe movimiento
// INDEPENDIENTE en todas las animaciones. No cambia la geometría ni las texturas.
// Uso: node cabezas_cerbero.mjs ENTRADA.glb SALIDA.glb   (necesita @gltf-transform y meshoptimizer)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [, , input, output] = process.argv;
const doc = await io.read(input), root = doc.getRoot(), buffer = root.listBuffers()[0];
const skin = root.listSkins()[0], joints = skin.listJoints();
if (joints.some((j) => j.getName() === 'neck_L')) throw new Error('este modelo ya tiene las cabezas laterales');

// --- matrices 4x4 (por columnas) ---
const mul = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
const ap = (m, p) => [0, 1, 2].map((i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
const oldIbm = skin.getInverseBindMatrices();
const Q = mul(joints[0].getWorldMatrix(), oldIbm.getElement(0, [])); // del espacio de la malla al del esqueleto

// --- vértices en el espacio normalizado (altura 1, pies en y=0, centrado, mirando a +Z) ---
const prims = root.listMeshes().flatMap((m) => m.listPrimitives());
const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
const world = prims.map((p) => { const a = p.getAttribute('POSITION'); return Array.from({ length: a.getCount() }, (_, i) => { const w = ap(Q, a.getElement(i, [])); for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], w[k]); max[k] = Math.max(max[k], w[k]); } return w; }); });
const H = max[1] - min[1], C = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
const toModel = (n) => n.map((v, k) => C[k] + v * H);

// --- articulaciones (normalizadas): base del cuello, nuca, hocico, gozne de la mandíbula y altura de la boca ---
const HEADS = {
  C: { A: [-0.02, 0.55, 0.25], B: [-0.03, 0.7, 0.42], E: [-0.05, 0.66, 0.64], J: [-0.04, 0.6, 0.45], mouth: 0.585, r: 0.11 },
  L: { A: [0.1, 0.49, 0.3], B: [0.18, 0.56, 0.42], E: [0.2, 0.5, 0.63], J: [0.19, 0.49, 0.45], mouth: 0.475, r: 0.1 },
  R: { A: [-0.12, 0.52, 0.28], B: [-0.23, 0.6, 0.37], E: [-0.39, 0.5, 0.5], J: [-0.27, 0.53, 0.4], mouth: 0.515, r: 0.1 },
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const dSeg = (p, a, b) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab))); return Math.hypot(...sub(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t])); };
const dHead = (p, h) => Math.min(dSeg(p, h.A, h.B), dSeg(p, h.B, h.E)) - h.r;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// --- huesos nuevos ---
const byName = Object.fromEntries(joints.map((j) => [j.getName(), j]));
const at = (n) => { const m = byName[n].getWorldMatrix(); return [m[12], m[13], m[14]]; };
const ibm = [...Array(joints.length)].map((_, i) => oldIbm.getElement(i, []));
const add = (name, parent, pos) => {
  const w = toModel(pos), p = at(parent);
  const node = doc.createNode(name).setTranslation(sub(w, p));
  byName[parent].addChild(node); byName[name] = node; skin.addJoint(node);
  ibm.push(mul([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -w[0], -w[1], -w[2], 1], Q));
  return ibm.length - 1;
};
const id = {};
for (const s of ['L', 'R']) {
  id['neck_' + s] = add('neck_' + s, 'chest', HEADS[s].A);
  id['head_' + s] = add('head_' + s, 'neck_' + s, HEADS[s].B);
  id['jaw_' + s] = add('jaw_' + s, 'head_' + s, HEADS[s].J);
}
id.jaw = add('jaw', 'head', HEADS.C.J);
skin.setInverseBindMatrices(doc.createAccessor('ibm').setType('MAT4').setArray(new Float32Array(ibm.flat())).setBuffer(buffer));

// --- pesos ---
const headIdx = joints.findIndex((j) => j.getName() === 'head');
const count = {};
prims.forEach((prim, pi) => {
  const J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0'), n = J.getCount();
  const J2 = new Uint16Array(n * 4), W2 = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    const q = sub(world[pi][v], C).map((x) => x / H);
    const bag = new Map(), je = J.getElement(v, []), we = W.getElement(v, []);
    for (let k = 0; k < 4; k++) if (we[k] > 0) bag.set(je[k], (bag.get(je[k]) || 0) + we[k]);
    const give = (from, to, f) => { const x = (bag.get(from) || 0) * f; if (x > 0) { bag.set(from, bag.get(from) - x); bag.set(to, (bag.get(to) || 0) + x); } };
    if (q[1] > 0.34 && q[2] > 0.12) {
      const d = { C: dHead(q, HEADS.C), L: dHead(q, HEADS.L), R: dHead(q, HEADS.R), body: dSeg(q, [0, 0.4, -0.2], [0, 0.4, 0.18]) - 0.19 };
      for (const s of ['L', 'R']) {
        const other = Math.min(d.C, d[s === 'L' ? 'R' : 'L'], d.body);
        const h = HEADS[s], ab = sub(h.B, h.A), t = dot(sub(q, h.A), ab) / dot(ab, ab);
        const f = ss(-0.035, 0.035, other - d[s]) * ss(-0.05, 0.75, t);
        if (f <= 0.001) continue;
        const hf = ss(0.55, 1.05, t), jf = ss(h.mouth + 0.014, h.mouth - 0.014, q[1]) * ss(h.J[2] - 0.02, h.J[2] + 0.07, q[2]);
        for (const [b, x] of [...bag]) { if (b >= joints.length) continue; bag.set(b, x * (1 - f)); }
        let tot = 0; for (const [b, x] of bag) if (b < joints.length) tot += x;
        const moved = f; // lo que se quitó (los pesos sumaban 1)
        bag.set(id['neck_' + s], (bag.get(id['neck_' + s]) || 0) + moved * (1 - hf));
        bag.set(id['head_' + s], (bag.get(id['head_' + s]) || 0) + moved * hf * (1 - jf));
        bag.set(id['jaw_' + s], (bag.get(id['jaw_' + s]) || 0) + moved * hf * jf);
        if (f > 0.5) count[s] = (count[s] || 0) + 1;
      }
      // mandíbula central
      const jc = ss(HEADS.C.mouth + 0.014, HEADS.C.mouth - 0.014, q[1]) * ss(HEADS.C.J[2], HEADS.C.J[2] + 0.08, q[2]) * ss(-0.02, 0.03, Math.min(d.L, d.R) - d.C);
      give(headIdx, id.jaw, jc);
    }
    const top = [...bag].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, [, x]) => a + x, 0) || 1;
    top.forEach(([b, x], k) => { J2[v * 4 + k] = b; W2[v * 4 + k] = x / s; });
  }
  prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(J2).setBuffer(buffer));
  prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(W2).setBuffer(buffer));
});

// --- movimiento independiente en cada animación ---
const quat = (x, y, z) => { // Euler XYZ (grados) → cuaternión
  const [a, b, c] = [x, y, z].map((v) => v * Math.PI / 360), s1 = Math.sin(a), c1 = Math.cos(a), s2 = Math.sin(b), c2 = Math.cos(b), s3 = Math.sin(c), c3 = Math.cos(c);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
};
const TAU = Math.PI * 2;
const pulse = (u, c, w) => Math.exp(-(((u - c) / w) ** 2));
function pose(name, u, T) { // u: 0..1 de la animación; devuelve giros por hueso [x, y, z] en grados (x+ = morro abajo)
  const P = {};
  const n = Math.max(1, Math.round(T / 2.2)); // vueltas enteras: el ciclo cierra sin saltos
  for (const [s, k, fase] of [['L', 1, 0], ['R', -1, 2.1]]) {
    const w = (m, f = 0) => Math.sin(u * TAU * m + fase + f);
    let nx = w(n, 1) * 5, ny = w(n) * 13 * k, hx = w(n * 2, 0.7) * 6, hy = w(n, 1.6) * 12, hz = w(n, 2.4) * 5, jaw = 4 + Math.max(0, w(n * 2, 2)) * 8;
    if (/walk|turn/.test(name)) { nx = w(2) * 7; ny = w(1) * 9 * k; hx = w(2, 1.2) * 6; hy = w(1, 1) * 10; jaw = 6 + Math.max(0, w(2)) * 6; }
    else if (/run|charge|fly/.test(name)) { nx = 6 + w(2) * 9; ny = w(1) * 7 * k; hx = -4 + w(2, 1.4) * 9; hy = w(1) * 6; jaw = 16 + w(4) * 5; }
    else if (/attack/.test(name)) { const g = pulse(u, s === 'L' ? 0.36 : 0.58, 0.11), prep = pulse(u, s === 'L' ? 0.18 : 0.38, 0.1); nx = -16 * prep + 26 * g; ny = k * (14 * prep - 10 * g); hx = -14 * prep + 8 * g; hy = 0; hz = 0; jaw = 4 + 30 * pulse(u, s === 'L' ? 0.3 : 0.52, 0.1) + 8 * prep; }
    else if (/hit|stagger/.test(name)) { const g = Math.sin(Math.min(1, u * 1.6) * Math.PI); nx = -18 * g; ny = k * 18 * g; hx = -10 * g; hz = k * 14 * g * Math.sin(u * 22); jaw = 4 + 22 * g; }
    else if (/death|die/.test(name)) { const g = Math.min(1, u * (s === 'L' ? 1.5 : 1.2)); nx = 34 * g; ny = k * 16 * g; hx = 20 * g; hy = k * 12 * g; hz = k * 18 * g; jaw = 18 * g; }
    else if (/guard/.test(name)) { nx = 10 + w(1) * 3; ny = k * 8 + w(1) * 5; hx = 8; hy = w(2) * 6; jaw = 12 + w(4) * 5; }
    else if (/cele/.test(name)) { nx = -20 - w(2) * 8; ny = k * 10; hx = -16; hy = w(2) * 8; jaw = 22 + w(4) * 8; }
    P['neck_' + s] = [nx, ny, 0]; P['head_' + s] = [hx, hy, hz]; P['jaw_' + s] = [jaw, 0, 0];
  }
  let j = 3 + Math.max(0, Math.sin(u * TAU * n * 2 + 4)) * 7;
  if (/run|charge/.test(name)) j = 14 + Math.sin(u * TAU * 4 + 1) * 5;
  else if (/attack/.test(name)) j = 4 + 28 * pulse(u, 0.45, 0.14);
  else if (/hit|stagger/.test(name)) j = 4 + 20 * Math.sin(Math.min(1, u * 1.6) * Math.PI);
  else if (/death|die/.test(name)) j = 18 * Math.min(1, u * 1.3);
  else if (/cele/.test(name)) j = 24;
  P.jaw = [j, 0, 0];
  return P;
}
for (const anim of root.listAnimations()) {
  let T = 0;
  for (const s of anim.listSamplers()) T = Math.max(T, s.getInput().getMax([])[0]);
  const frames = Math.max(8, Math.ceil(T * 24));
  const times = new Float32Array(frames + 1).map((_, i) => (i / frames) * T);
  const input = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer);
  const poses = [...times].map((t) => pose(anim.getName(), T ? t / T : 0, T));
  for (const bone of Object.keys(id)) {
    const out = doc.createAccessor().setType('VEC4').setArray(new Float32Array(poses.flatMap((p) => quat(...p[bone])))).setBuffer(buffer);
    const smp = doc.createAnimationSampler().setInput(input).setOutput(out).setInterpolation('LINEAR');
    anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(byName[bone]).setTargetPath('rotation').setSampler(smp));
  }
}
await io.write(output, doc);
console.log('cabezas laterales: vértices L', count.L, 'R', count.R, '· animaciones', root.listAnimations().map((a) => a.getName()).join(' '));
