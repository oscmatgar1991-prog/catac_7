// Separa LLAMAS_GEMELAS_ANIMADAS (una sola malla con las dos criaturas) en los nodos gemela_A y gemela_B,
// cada uno con el origen en sus pies, para poder animarlos por separado en el evento de lava.
// Uso: node llamas_gemelas.mjs ENTRADA.glb SALIDA.glb TRIANGULOS TEXTURA
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const [, , input, output, TRI, TEX] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input), root = doc.getRoot(); await MeshoptSimplifier.ready;
await doc.transform(dedup(), weld());
const node = root.listNodes().find((n) => n.getMesh()), prim = node.getMesh().listPrimitives()[0];
const tri = prim.getIndices().getCount() / 3;
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: (+TRI) / tri, error: 0.05 }));
const M = node.getWorldMatrix();
const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), UV = prim.getAttribute('TEXCOORD_0'), idx = prim.getIndices().getArray(), n = P.getCount(), v = [];
const pos = [], nor = [], uv = [];
for (let i = 0; i < n; i++) {
  const p = P.getElement(i, []), q = N.getElement(i, []);
  pos.push([0, 1, 2].map((r) => M[r] * p[0] + M[4 + r] * p[1] + M[8 + r] * p[2] + M[12 + r]));
  const d = [0, 1, 2].map((r) => M[r] * q[0] + M[4 + r] * q[1] + M[8 + r] * q[2]), l = Math.hypot(...d) || 1;
  nor.push(d.map((x) => x / l)); uv.push(UV.getElement(i, []));
}
// piezas conectadas (uniendo también los vértices que coinciden en posición) → cada una va con la criatura de su lado
const par = [...Array(n).keys()], find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
const union = (a, b) => { par[find(a)] = find(b); };
const seen = new Map(); for (let i = 0; i < n; i++) { const k = pos[i].map((x) => x.toFixed(4)).join(); if (seen.has(k)) union(i, seen.get(k)); else seen.set(k, i); }
for (let i = 0; i < idx.length; i += 3) { union(idx[i], idx[i + 1]); union(idx[i], idx[i + 2]); }
const sum = new Map(); for (let i = 0; i < n; i++) { const r = find(i), s = sum.get(r) || [0, 0]; s[0] += pos[i][0]; s[1]++; sum.set(r, s); }
const xs = pos.map((p) => p[0]), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
console.log('piezas', sum.size, 'mayores', [...sum.values()].sort((a, b) => b[1] - a[1]).slice(0, 4).map((s) => s[1] + '@' + (s[0] / s[1]).toFixed(2)).join(' '), 'mitad', mid.toFixed(2));
const mat = prim.getMaterial(), buf = root.listBuffers()[0], scene = root.listScenes()[0];
for (const c of scene.listChildren()) scene.removeChild(c);
['gemela_A', 'gemela_B'].forEach((name, side) => {
  const map = new Map(), P2 = [], N2 = [], U2 = [], I2 = [];
  for (let i = 0; i < idx.length; i += 3) {
    const s = sum.get(find(idx[i])); if ((s[0] / s[1] < mid ? 0 : 1) !== side) continue;
    for (let k = 0; k < 3; k++) { const o = idx[i + k]; if (!map.has(o)) { map.set(o, map.size); P2.push(...pos[o]); N2.push(...nor[o]); U2.push(...uv[o]); } I2.push(map.get(o)); }
  }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; P2.forEach((x, i) => { lo[i % 3] = Math.min(lo[i % 3], x); hi[i % 3] = Math.max(hi[i % 3], x); });
  const c = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]; for (let i = 0; i < P2.length; i++) P2[i] -= c[i % 3];
  const acc = (arr, type) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  const pr = doc.createPrimitive().setMaterial(mat).setIndices(acc(new Uint16Array(I2), 'SCALAR')).setAttribute('POSITION', acc(new Float32Array(P2), 'VEC3')).setAttribute('NORMAL', acc(new Float32Array(N2), 'VEC3')).setAttribute('TEXCOORD_0', acc(new Float32Array(U2), 'VEC2'));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(pr)).setTranslation(c));
  console.log(name, 'tri', I2.length / 3, 'tam', hi.map((x, i) => (x - lo[i]).toFixed(3)).join('x'), 'centro', c.map((x) => x.toFixed(3)).join());
});
for (const e of root.listExtensionsUsed()) if (e.extensionName === 'FB_ngon_encoding') e.dispose();
await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+TEX, +TEX], quality: 90 }));
await io.write(output, doc);
