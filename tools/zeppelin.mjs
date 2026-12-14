// ZEPPELIN de Camp Fire: copia aligerada del original (misma forma y mismas texturas, reducidas) con la HÉLICE separada
// en su propio nodo para que pueda girar. Uso: node zeppelin.mjs ZEPPELIN.glb SALIDA.glb TRIANGULOS TEX_COLOR TEX_RESTO
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [, , input, output, TRI, BASE, OTHER] = process.argv;
const HUB = [0.34, 0.166, 0];   // cubo de la hélice en las unidades del modelo (largo = 1, proa hacia -x)
const inProp = (x, y, z) => x > 0.322 && y < 0.275 && Math.hypot(y - HUB[1], z - HUB[2]) < 0.15;
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(input), root = doc.getRoot(), buffer = root.listBuffers()[0];
await MeshoptSimplifier.ready;
await doc.transform(dedup(), weld());
const tri = root.listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3;
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: +TRI / tri, error: 0.02 }), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+BASE, +BASE], quality: 90, slots: /baseColor/ }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+OTHER, +OTHER], quality: 88, slots: /normal|metallicRoughness|occlusion|emissive/ }));

const mesh = root.listMeshes()[0], prim = mesh.listPrimitives()[0], I = prim.getIndices().getArray(), P = prim.getAttribute('POSITION');
const body = [], prop = [], a = [], b = [], c = [];
for (let t = 0; t < I.length; t += 3) {
  P.getElement(I[t], a); P.getElement(I[t + 1], b); P.getElement(I[t + 2], c);
  (inProp((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3) ? prop : body).push(I[t], I[t + 1], I[t + 2]);
}
const part = (idx, offset) => {
  const map = new Map(), order = [];
  const out = idx.map((i) => { if (!map.has(i)) { map.set(i, order.length); order.push(i); } return map.get(i); });
  const p = doc.createPrimitive().setMaterial(prim.getMaterial()).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(out)).setBuffer(buffer));
  for (const sem of prim.listSemantics()) {
    const src = prim.getAttribute(sem), n = src.getElementSize(), arr = new (src.getArray().constructor)(order.length * n);
    order.forEach((v, k) => { for (let j = 0; j < n; j++) arr[k * n + j] = src.getArray()[v * n + j] - (sem === 'POSITION' ? offset[j] : 0); });
    p.setAttribute(sem, doc.createAccessor().setType(src.getType()).setNormalized(src.getNormalized()).setArray(arr).setBuffer(buffer));
  }
  return p;
};
const node = root.listNodes().find((n) => n.getMesh());
const hull = doc.createMesh('casco').addPrimitive(part(body, [0, 0, 0])), blades = doc.createMesh('helice_malla').addPrimitive(part(prop, HUB));
node.setMesh(hull).setName('zeppelin');
const pivot = doc.createNode('helice').setTranslation(HUB).addChild(doc.createNode('helice_malla').setMesh(blades));
node.addChild(pivot);
mesh.dispose();
await doc.transform(prune());
await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(output, doc);
console.log('triángulos', tri, '->', (body.length + prop.length) / 3, '· hélice', prop.length / 3);
