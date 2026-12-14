// LONG nuevo (LONG_DRAGON.glb): le pasa al dragón ya riggeado las animaciones EXACTAS del Long anterior.
//  · Cuerpo, cuello, cabeza, cola y mandíbula: mismas pistas. Columna y cuello tienen un hueso más (spine2, neck2) y el
//    giro original se reparte a partes iguales entre los dos: el total es el mismo y la curva queda más suave.
//  · Patas: la postura de reposo es distinta, así que cada giro se corrige en parte hacia la dirección que tenía antes
//    (la corrección entera, de más de 100°, aplastaba la malla en la rodilla).
//  · Melena: dos huesos nuevos con vaivén propio.
// Uso: node long_dragon.mjs RIG.glb LONG_ANTERIOR.glb SALIDA.glb   (RIG = tools/rig_geo.mjs con rigspecs/long_dragon)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const [, , rigged, previous, output] = process.argv;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(rigged), old = await io.read(previous);
const root = doc.getRoot(), buffer = root.listBuffers()[0];
const byName = (d) => Object.fromEntries(d.getRoot().listSkins()[0].listJoints().map((n) => [n.getName(), n]));
const B = byName(doc), O = byName(old);
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- cuaterniones ----------
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
const norm = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
const half = (q) => { const s = q[3] < 0 ? -1 : 1; return norm([q[0] * s, q[1] * s, q[2] * s, q[3] * s + 1]); };
const euler = (x, y, z) => { const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2); return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3]; };
const between = (u, v) => { const a = norm(u), b = norm(v); const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; return norm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + d]); };

// ---------- corrección de reposo de las patas ----------
const CHAINS = [['upper_arm', 'forearm', 'hand', 'hand_end'], ['thigh', 'shin', 'foot', 'toe', 'toe_end']];
const dir = (set, a, b) => { const p = set[a].getWorldTranslation(), q = set[b].getWorldTranslation(); return [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; };
const fix = {}, parentFix = {};
for (const side of ['L', 'R']) for (const chain of CHAINS) {
  let prev = [0, 0, 0, 1];
  for (let i = 0; i < chain.length - 1; i++) {
    const n = `${chain[i]}_${side}`, c = `${chain[i + 1]}_${side}`;
    const f = between(dir(B, n, c), dir(O, n, c)), K = side && chain[0] === 'thigh' ? 0.25 : 0.55;
    fix[n] = norm([f[0] * K, f[1] * K, f[2] * K, 1 - K + f[3] * K]); parentFix[n] = prev; prev = fix[n];
  }
}

// ---------- melena ----------
const MANE = [['mane_1', 'head', [0.0, 0.455, 0.29]], ['mane_2', 'neck2', [-0.02, 0.375, 0.245]]];
const skin = root.listSkins()[0];
const ibm = [...Array(skin.listJoints().length)].map((_, i) => skin.getInverseBindMatrices().getElement(i, []));
const id = {};
for (const [name, parent, w] of MANE) {
  const p = B[parent].getWorldTranslation();
  const node = doc.createNode(name).setTranslation([w[0] - p[0], w[1] - p[1], w[2] - p[2]]);
  B[parent].addChild(node); skin.addJoint(node); B[name] = node; id[name] = ibm.length;
  ibm.push([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -w[0], -w[1], -w[2], 1]);
}
skin.setInverseBindMatrices(doc.createAccessor('ibm').setType('MAT4').setArray(new Float32Array(ibm.flat())).setBuffer(buffer));
for (const prim of root.listMeshes().flatMap((m) => m.listPrimitives())) {
  const P = prim.getAttribute('POSITION'), J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0');
  const p = [], j = [], w = [];
  for (let v = 0; v < P.getCount(); v++) {
    P.getElement(v, p); J.getElement(v, j); W.getElement(v, w);
    const back = ss(0.31, 0.21, p[2]), z0 = ss(0.12, 0.17, p[2]);
    const f1 = back * z0 * ss(0.40, 0.45, p[1]) * 0.85;
    const f2 = ss(0.27, 0.19, p[2]) * z0 * ss(0.31, 0.35, p[1]) * ss(0.45, 0.40, p[1]) * 0.7;
    if (f1 + f2 < 0.02) continue;
    const bag = new Map(); for (let k = 0; k < 4; k++) if (w[k] > 0) bag.set(j[k], (bag.get(j[k]) || 0) + w[k] * (1 - f1 - f2));
    if (f1 > 0) bag.set(id.mane_1, f1); if (f2 > 0) bag.set(id.mane_2, f2);
    const top = [...bag].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, [, x]) => a + x, 0);
    J.setElement(v, [0, 1, 2, 3].map((k) => top[k]?.[0] ?? 0)); W.setElement(v, [0, 1, 2, 3].map((k) => (top[k]?.[1] ?? 0) / s));
  }
}

// ---------- animaciones ----------
const height = (set) => set.head_end.getWorldTranslation()[1];
const scale = height(B) / height(O), oldRoot = O.root.getTranslation(), newRoot = B.root.getTranslation();
const SPLIT = { spine: 'spine2', neck: 'neck2' };
for (const src of old.getRoot().listAnimations()) {
  const name = src.getName(), anim = doc.createAnimation(name);
  const add = (node, path, times, values) => {
    const inp = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer);
    const out = doc.createAccessor().setType(path === 'rotation' ? 'VEC4' : 'VEC3').setArray(values).setBuffer(buffer);
    const smp = doc.createAnimationSampler().setInput(inp).setOutput(out).setInterpolation('LINEAR');
    anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(smp));
  };
  let T = 0;
  for (const ch of src.listChannels()) {
    const bone = ch.getTargetNode().getName(), path = ch.getTargetPath(), s = ch.getSampler(), I = s.getInput(), V = s.getOutput();
    const n = I.getCount(), times = new Float32Array(n).map((_, i) => I.getScalar(i));
    T = Math.max(T, times[n - 1]);
    const vals = [...Array(n)].map((_, i) => V.getElement(i, []));
    if (path === 'translation') { add(B[bone], path, times, new Float32Array(vals.flatMap((v) => v.map((x, k) => newRoot[k] + (x - oldRoot[k]) * scale)))); continue; }
    if (!B[bone]) continue;
    let qs = vals.map(norm);
    // la boca del modelo nuevo ya está entreabierta: mismo gesto, pero abre menos para no romper la malla de los labios
    if (bone === 'jaw') qs = qs.map((q) => { const k = 0.35, v = q[3] < 0 ? -1 : 1; return norm([q[0] * v * k, q[1] * v * k, q[2] * v * k, 1 - k + q[3] * v * k]); });
    if (fix[bone]) qs = qs.map((q) => norm(qmul(conj(parentFix[bone]), qmul(q, fix[bone]))));
    if (SPLIT[bone]) { qs = qs.map(half); add(B[SPLIT[bone]], path, times, new Float32Array(qs.flat())); }
    add(B[bone], path, times, new Float32Array(qs.flat()));
  }
  // melena al viento: mismo ciclo que el clip
  const frames = Math.max(8, Math.ceil(T * 24)), times = new Float32Array(frames + 1).map((_, i) => (i / frames) * T);
  const cyc = Math.max(1, Math.round(T / 1.1)), k = /death/.test(name) ? 0.2 : /attack|charge|run|stagger/.test(name) ? 1.6 : 1;
  MANE.forEach(([bone], i) => add(B[bone], 'rotation', times, new Float32Array([...times].flatMap((t) => {
    const a = (t / T) * Math.PI * 2 * cyc - i * 1.3;
    return euler(Math.sin(a) * 0.07 * k, Math.sin(a + 1.1) * 0.09 * k, Math.sin(a + 2) * 0.03 * k);
  }))));
}
await io.write(output, doc);
console.log('clips', root.listAnimations().map((a) => a.getName()).join(','), '· escala', scale.toFixed(3));
