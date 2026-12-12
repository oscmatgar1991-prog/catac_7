// Gira la GEOMETRÍA de un modelo para que mire a +Z (convención de los esqueletos del juego). No cambia la forma,
// los UV ni los materiales. Uso: node girar_modelo.mjs ENTRADA.glb SALIDA.glb GRADOS_EN_Y
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [, , input, output, deg] = process.argv;
const a = (Number(deg) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const done = new Set();
for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
  for (const sem of ['POSITION', 'NORMAL', 'TANGENT']) {
    const acc = prim.getAttribute(sem);
    if (!acc || done.has(acc)) continue;
    done.add(acc);
    const arr = acc.getArray().slice(), es = acc.getElementSize();
    for (let i = 0; i < arr.length; i += es) {
      const x = arr[i], z = arr[i + 2];
      arr[i] = x * c + z * s;
      arr[i + 2] = -x * s + z * c;
    }
    acc.setArray(arr);
  }
}
await io.write(output, doc);
console.log('girado', deg, '->', output);
