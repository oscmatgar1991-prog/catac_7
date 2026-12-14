// ESQUELETO DE LOS GÓLEMS DE LOS EVENTOS (GOLEM_MAGMA y GOLEM_TIERRA): cuadrúpedos de una sola pieza con
// cabeza, mandíbula y cuatro patas de dos tramos. Los pesos se asignan por zonas del cuerpo (no cambia la
// geometría, los UV ni las texturas). Uso: node rig_golem.mjs magma|tierra ENTRADA.glb SALIDA.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [, , which, input, output] = process.argv;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// medidas en unidades del modelo (alto ≈ 0,82; mira a +Z)
const M = {
  magma: { headZ: 0.19, mouth: 0.232, jawHinge: [0, 0.25, 0.2], head: [0, 0.38, 0.2], headW: 0.2, legX: 0.17, legTop: 0.4, front: [0.27, 0.34, 0.08], rear: [0.27, 0.27, -0.22] },
  tierra: { headZ: 0.23, mouth: 0.24, jawHinge: [0, 0.255, 0.25], head: [0, 0.36, 0.22], headW: 0.22, legX: 0.19, legTop: 0.35, front: [0.3, 0.3, 0.1], rear: [0.3, 0.28, -0.26] },
}[which];

const BONES = [['root', null, [0, 0.36, -0.08]], ['spine', 'root', [0, 0.4, 0.04]], ['head', 'spine', M.head], ['jaw', 'head', M.jawHinge]];
for (const [s, k] of [['L', 1], ['R', -1]]) {
  for (const [a, b, [x, y, z]] of [['upper_arm', 'forearm', M.front], ['thigh', 'shin', M.rear]]) {
    BONES.push([`${a}_${s}`, a === 'thigh' ? 'root' : 'spine', [k * (x - 0.05), y, z]], [`${b}_${s}`, `${a}_${s}`, [k * x, y * 0.5, z + 0.01]]);
  }
}
const id = Object.fromEntries(BONES.map((b, i) => [b[0], i]));

function weights([x, y, z]) {
  const w = {};
  const side = x >= 0 ? 'L' : 'R', ax = Math.abs(x);
  // cabeza y mandíbula (delante del cuerpo y en el centro)
  const hz = ss(M.headZ - 0.04, M.headZ + 0.04, z) * (1 - ss(M.headW, M.headW + 0.05, ax));
  const bajo = 1 - ss(M.mouth - 0.012, M.mouth + 0.012, y);
  const quij = hz * bajo * ss(M.jawHinge[2] - 0.02, M.jawHinge[2] + 0.05, z);
  if (quij > 0) w.jaw = quij;
  const cab = hz * (1 - bajo);
  if (cab > 0) w.head = cab;
  // patas: a los lados y abajo
  const front = z > (M.front[2] + M.rear[2]) / 2;
  const P = front ? M.front : M.rear;
  const leg = ss(M.legX - 0.03, M.legX + 0.04, ax) * (1 - ss(M.legTop - 0.08, M.legTop + 0.02, y)) * (1 - ss(0.14, 0.24, Math.abs(z - P[2]))) * (1 - hz);
  if (leg > 0) {
    const low = 1 - ss(P[1] * 0.4, P[1] * 0.65, y);
    w[`${front ? 'upper_arm' : 'thigh'}_${side}`] = leg * (1 - low);
    w[`${front ? 'forearm' : 'shin'}_${side}`] = leg * low;
  }
  const rest = Math.max(0, 1 - Object.values(w).reduce((a, b) => a + b, 0));
  const sp = ss(-0.14, 0.1, z);
  w.spine = (w.spine || 0) + rest * sp;
  w.root = rest * (1 - sp);
  return w;
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const root = doc.getRoot(), buffer = root.listBuffers()[0];
const meshNode = root.listNodes().find((n) => n.getMesh());
const mt = meshNode.getWorldMatrix();
if ([0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14].some((i) => Math.abs(mt[i] - ([0, 5, 10].includes(i) ? 1 : 0)) > 1e-4)) throw new Error('el nodo de la malla tiene transformación');
const use = new Array(BONES.length).fill(0);
for (const prim of meshNode.getMesh().listPrimitives()) {
  const P = prim.getAttribute('POSITION'), n = P.getCount(), J = new Uint16Array(n * 4), W = new Float32Array(n * 4), p = [0, 0, 0];
  for (let v = 0; v < n; v++) {
    P.getElement(v, p);
    const top = Object.entries(weights(p)).filter(([, x]) => x > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const s = top.reduce((a, [, x]) => a + x, 0);
    top.forEach(([b, x], k) => { J[v * 4 + k] = id[b]; W[v * 4 + k] = x / s; use[id[b]] += x / s; });
  }
  prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(J).setBuffer(buffer));
  prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(W).setBuffer(buffer));
}
const nodes = {};
for (const [name, parent, pos] of BONES) {
  const pp = parent ? BONES[id[parent]][2] : [0, 0, 0];
  nodes[name] = doc.createNode(name).setTranslation(pos.map((v, k) => v - pp[k]));
  if (parent) nodes[parent].addChild(nodes[name]);
}
root.listScenes()[0].addChild(nodes.root);
const skin = doc.createSkin('rig').setSkeleton(nodes.root);
const ibm = new Float32Array(BONES.length * 16);
BONES.forEach(([name, , p], i) => { skin.addJoint(nodes[name]); ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1], i * 16); });
skin.setInverseBindMatrices(doc.createAccessor('ibm').setType('MAT4').setArray(ibm).setBuffer(buffer));
meshNode.setSkin(skin);
await io.write(output, doc);
console.log(which, BONES.length, 'huesos ·', BONES.map((b, i) => `${b[0]}:${Math.round(use[i])}`).join(' '));
