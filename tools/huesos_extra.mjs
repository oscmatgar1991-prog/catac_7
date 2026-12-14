// HUESOS QUE FALTABAN: serpientes del pelo de MEDUSA y mandíbula de LONG, con su movimiento en todas las animaciones.
// No cambia geometría ni texturas. Uso: node huesos_extra.mjs medusa|long ENTRADA.glb SALIDA.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [, , which, input, output] = process.argv;
const TAU = Math.PI * 2;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// bones: [nombre, padre, posición normalizada]; weights(q) → { hueso: 0..1 }; pose(anim, u, vueltas) → { hueso: [x,y,z] grados }
const MODELS = {
  medusa: (() => {
    const C = [0, 0.875, 0.015]; // centro de la cabeza
    const DIRS = { arriba: [0, 1, 0], arriba_L: [0.75, 0.66, 0], arriba_R: [-0.75, 0.66, 0], lado_L: [1, -0.25, 0], lado_R: [-1, -0.25, 0], atras: [0, 0.1, -1] };
    const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
    const bones = Object.entries(DIRS).map(([n, d]) => ['snake_' + n, 'head', C.map((v, i) => v + unit(d)[i] * 0.05)]);
    return {
      bones,
      weights(q) {
        if (q[1] < 0.79) return null;
        const d = [q[0] - C[0], q[1] - C[1], q[2] - C[2]], r = Math.hypot(...d);
        const face = d[2] > -0.01 && Math.abs(d[0]) < 0.062 && d[1] < 0.085; // cara y diadema no se mueven
        const f = face ? 0 : ss(0.055, 0.095, r) * ss(0.79, 0.82, q[1]);
        if (f <= 0) return null;
        const u = unit(d), w = {};
        let tot = 0;
        for (const [n, dir] of Object.entries(DIRS)) { const x = Math.max(0, u.reduce((a, v, i) => a + v * unit(dir)[i], 0)) ** 10; w['snake_' + n] = x; tot += x; }
        if (tot <= 1e-6) return null;
        for (const k in w) w[k] = (w[k] / tot) * f;
        return w;
      },
      pose(name, u, n) {
        const P = {}, a = /attack|charge|hit|stagger|cele/.test(name) ? 2 : /death/.test(name) ? 1 - u : 1;
        bones.forEach(([b], i) => {
          const m = /attack|charge|hit|stagger/.test(name) ? n * 3 : n * 2, f = i * 1.9;
          P[b] = [Math.sin(u * TAU * m + f) * 11 * a, Math.sin(u * TAU * n + f * 1.7) * 14 * a, Math.sin(u * TAU * m + f * 0.6 + 1) * 13 * a];
        });
        return P;
      },
    };
  })(),
  long: {
    bones: [['jaw', 'head', [0, 0.628, 0.355]]],
    weights(q) {
      const f = ss(0.618, 0.595, q[1]) * ss(0.54, 0.57, q[1]) * ss(0.355, 0.4, q[2]) * ss(0.06, 0.04, Math.abs(q[0]));
      return f > 0 ? { jaw: f } : null;
    },
    pose(name, u, n) {
      const pulse = (c, w) => Math.exp(-(((u - c) / w) ** 2));
      let j = 2 + Math.max(0, Math.sin(u * TAU * n * 2)) * 6;
      if (/attack|charge/.test(name)) j = 4 + 24 * pulse(0.45, 0.2);
      else if (/hit|stagger/.test(name)) j = 4 + 18 * Math.sin(Math.min(1, u * 1.6) * Math.PI);
      else if (/death/.test(name)) j = 16 * Math.min(1, u * 1.3);
      else if (/cele/.test(name)) j = 22;
      return { jaw: [j, 0, 0] };
    },
  },
};

const cfg = MODELS[which];
const doc = await io.read(input), root = doc.getRoot(), buffer = root.listBuffers()[0];
const skin = root.listSkins()[0], joints = skin.listJoints();
if (joints.some((j) => j.getName() === cfg.bones[0][0])) throw new Error('este modelo ya tiene esos huesos');
const mul = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
const ap = (m, p) => [0, 1, 2].map((i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
const oldIbm = skin.getInverseBindMatrices();
const Q = mul(joints[0].getWorldMatrix(), oldIbm.getElement(0, []));
const prims = root.listMeshes().flatMap((m) => m.listPrimitives());
const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
const world = prims.map((p) => { const a = p.getAttribute('POSITION'); return Array.from({ length: a.getCount() }, (_, i) => { const w = ap(Q, a.getElement(i, [])); for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], w[k]); max[k] = Math.max(max[k], w[k]); } return w; }); });
// CAJA="alto,cx,cy,cz" (opcional): fija la caja de referencia cuando el modelo la cambió (Medusa H4.2: la cola estirada)
const caja = process.env.CAJA?.split(',').map(Number);
const H = caja ? caja[0] : max[1] - min[1], C = caja ? caja.slice(1) : [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];

const byName = Object.fromEntries(joints.map((j) => [j.getName(), j]));
const ibm = [...Array(joints.length)].map((_, i) => oldIbm.getElement(i, []));
const id = {};
for (const [name, parent, pos] of cfg.bones) {
  const w = pos.map((v, k) => C[k] + v * H), pm = byName[parent].getWorldMatrix();
  const node = doc.createNode(name).setTranslation([w[0] - pm[12], w[1] - pm[13], w[2] - pm[14]]);
  byName[parent].addChild(node); byName[name] = node; skin.addJoint(node);
  id[name] = ibm.length;
  ibm.push(mul([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -w[0], -w[1], -w[2], 1], Q));
}
skin.setInverseBindMatrices(doc.createAccessor('ibm').setType('MAT4').setArray(new Float32Array(ibm.flat())).setBuffer(buffer));

let moved = 0;
prims.forEach((prim, pi) => {
  const J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0'), n = J.getCount();
  const J2 = new Uint16Array(n * 4), W2 = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    const bag = new Map(), je = J.getElement(v, []), we = W.getElement(v, []);
    for (let k = 0; k < 4; k++) if (we[k] > 0) bag.set(je[k], (bag.get(je[k]) || 0) + we[k]);
    const add = cfg.weights(world[pi][v].map((x, k) => (x - C[k]) / H));
    if (add) {
      const f = Math.min(1, Object.values(add).reduce((a, b) => a + b, 0));
      for (const [b, x] of bag) bag.set(b, x * (1 - f));
      for (const [b, x] of Object.entries(add)) if (x > 0) bag.set(id[b], x);
      if (f > 0.5) moved++;
    }
    const top = [...bag].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, [, x]) => a + x, 0) || 1;
    top.forEach(([b, x], k) => { J2[v * 4 + k] = b; W2[v * 4 + k] = x / s; });
  }
  prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(J2).setBuffer(buffer));
  prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(W2).setBuffer(buffer));
});

const quat = (x, y, z) => {
  const [a, b, c] = [x, y, z].map((v) => v * Math.PI / 360), s1 = Math.sin(a), c1 = Math.cos(a), s2 = Math.sin(b), c2 = Math.cos(b), s3 = Math.sin(c), c3 = Math.cos(c);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
};
for (const anim of root.listAnimations()) {
  let T = 0;
  for (const s of anim.listSamplers()) T = Math.max(T, s.getInput().getMax([])[0]);
  const frames = Math.max(8, Math.ceil(T * 24));
  const times = new Float32Array(frames + 1).map((_, i) => (i / frames) * T);
  const inp = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer);
  const poses = [...times].map((t) => cfg.pose(anim.getName(), T ? t / T : 0, Math.max(1, Math.round(T / 2.2))));
  for (const [bone] of cfg.bones) {
    const out = doc.createAccessor().setType('VEC4').setArray(new Float32Array(poses.flatMap((p) => quat(...p[bone])))).setBuffer(buffer);
    const smp = doc.createAnimationSampler().setInput(inp).setOutput(out).setInterpolation('LINEAR');
    anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(byName[bone]).setTargetPath('rotation').setSampler(smp));
  }
}
await io.write(output, doc);
console.log(which, 'huesos nuevos', cfg.bones.length, '· vértices reasignados', moved);
