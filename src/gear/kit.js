/* PIEZAS COMUNES DEL EQUIPO: materiales PBR, placas curvas con grosor y biselado, y unión de mallas por material
   (cada objeto queda con muy pocas llamadas de dibujo, pensando en el móvil). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
export const DEG = Math.PI / 180;

export function pbr(color, { metal = 0.2, rough = 0.5, emissive = 0x000000, ei = 0, opacity = 1, add = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive, emissiveIntensity: ei, transparent: opacity < 1 || add, opacity });
  if (add) m.blending = THREE.AdditiveBlending;
  if (opacity < 1 || add) m.depthWrite = false;
  return m;
}

/* paleta compartida: el mismo lenguaje de materiales en todo el equipo. Se crea un juego nuevo por objeto (las luces de cada uno laten por separado) */
export const PAL = {
  ceramica: () => pbr(0xe8eef7, { metal: 0.45, rough: 0.28 }),
  plata: () => pbr(0xc6d0dd, { metal: 0.95, rough: 0.24 }),
  azul: () => pbr(0x1f55c8, { metal: 0.75, rough: 0.3 }),
  negro: () => pbr(0x181b22, { metal: 0.55, rough: 0.45 }),
  grafito: () => pbr(0x343a45, { metal: 0.85, rough: 0.36 }),
  oro: () => pbr(0xd8a93a, { metal: 0.95, rough: 0.28 }),
  tela: (c) => pbr(c, { metal: 0.02, rough: 0.82 }),
  eter: () => pbr(0x0c3b45, { metal: 0.1, rough: 0.15, emissive: 0x45e8ff, ei: 1.6 }),
  luz: (c, ei = 1.4) => pbr(0x101418, { metal: 0.1, rough: 0.3, emissive: c, ei }),
  cristal: (c, e) => pbr(c, { metal: 0.1, rough: 0.06, emissive: e, ei: 0.9, opacity: 0.55 }),
  brillo: (c, o) => pbr(c, { add: true, opacity: o, emissive: c, ei: 1 }),
};

/* acumulador: cada pieza se apunta con su material y al final se funden en una malla por material */
export class Bag {
  constructor() { this.map = new Map(); }
  add(geo, mat, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4().compose(
      V(o.x || 0, o.y || 0, o.z || 0),
      o.q || new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ')),
      V(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1),
    );
    g = g.clone().applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!this.map.has(mat)) this.map.set(mat, []);
    this.map.get(mat).push(g);
    return this;
  }
  into(parent) {
    for (const [mat, list] of this.map) {
      const mesh = new THREE.Mesh(list.length > 1 ? mergeGeometries(list) : list[0], mat);
      mesh.castShadow = false; mesh.receiveShadow = false;
      parent.add(mesh);
    }
    this.map.clear();
    return parent;
  }
}

export const rbox = (w, h, d, r = Math.min(w, h, d) * 0.3, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const cyl = (r1, r2, h, n = 16, open = false) => new THREE.CylinderGeometry(r1, r2, h, n, 1, open);
export const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
export const torus = (r, t, a = 8, b = 28, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc);
export const gem = (r) => new THREE.OctahedronGeometry(r, 0);
export const tube = (pts, r, seg = 24, n = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, n, false);

/* placa curva con grosor: `surf(u, v)` devuelve el punto de la superficie base y `nrm(u, v)` su normal hacia fuera (u, v de 0 a 1).
   La cara exterior va a `lift + thick` y se redondea en los bordes (bisel), la interior a `lift`. */
export function plate(surf, nrm, { nu = 14, nv = 10, lift = 0, thick = 0.012, bevel = 0.12 } = {}) {
  const pos = [];
  const pt = (u, v, outer) => {
    const e = Math.min(u, 1 - u, v, 1 - v) / bevel;
    const t = outer ? thick * (0.35 + 0.65 * Math.sin(clamp01(e) * Math.PI / 2)) : 0;
    return surf(u, v).addScaledVector(nrm(u, v), lift + t);
  };
  const tri = (a, b, c) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  const outer = [], inner = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { outer.push(pt(i / nu, j / nv, true)); inner.push(pt(i / nu, j / nv, false)); }
  const id = (i, j) => j * (nu + 1) + i;
  // el sentido de los triángulos depende de cómo recorra (u, v) la superficie: se comprueba en el centro
  const a0 = surf(0.5, 0.5), du = surf(0.51, 0.5).sub(a0), dv = surf(0.5, 0.51).sub(a0);
  const flip = du.cross(dv).dot(nrm(0.5, 0.5)) < 0;
  const quad = (a, b, c, d, rev) => { if (rev !== flip) { tri(a, c, b); tri(a, d, c); } else { tri(a, b, c); tri(a, c, d); } };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    quad(outer[id(i, j)], outer[id(i + 1, j)], outer[id(i + 1, j + 1)], outer[id(i, j + 1)], false);
    quad(inner[id(i, j)], inner[id(i + 1, j)], inner[id(i + 1, j + 1)], inner[id(i, j + 1)], true);
  }
  const outerN = pos.length / 3;
  for (let i = 0; i < nu; i++) {
    quad(inner[id(i, 0)], inner[id(i + 1, 0)], outer[id(i + 1, 0)], outer[id(i, 0)], false);
    quad(outer[id(i, nv)], outer[id(i + 1, nv)], inner[id(i + 1, nv)], inner[id(i, nv)], false);
  }
  for (let j = 0; j < nv; j++) {
    quad(outer[id(0, j)], outer[id(0, j + 1)], inner[id(0, j + 1)], inner[id(0, j)], false);
    quad(inner[id(nu, j)], inner[id(nu, j + 1)], outer[id(nu, j + 1)], outer[id(nu, j)], false);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();   // sin índice: aristas vivas y facetas suaves a la vez
  smoothNormals(g, outerN);
  return g;
}
// suaviza solo las caras exterior e interior (los cantos quedan marcados)
function smoothNormals(g, count) {
  const p = g.attributes.position, n = g.attributes.normal, acc = new Map(), key = (i) => `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`;
  for (let i = 0; i < count; i++) { const k = key(i); const a = acc.get(k) || V(0, 0, 0); a.x += n.getX(i); a.y += n.getY(i); a.z += n.getZ(i); acc.set(k, a); }
  for (let i = 0; i < count; i++) { const a = acc.get(key(i)).clone().normalize(); n.setXYZ(i, a.x, a.y, a.z); }
}

/* objeto articulado en una malla por material: cada vértice sigue al nodo del que colgaba su pieza (que hace de hueso), así los nodos se
   animan igual que antes con muchas menos llamadas de dibujo. Para ocultar una parte se pone su nodo a escala 0 (`visible` no le afecta). */
export function fundir(root) {
  const meshes = [], bones = [], porMat = new Map();
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    let b = bones.indexOf(o.parent); if (b < 0) b = bones.push(o.parent) - 1;
    o.updateMatrix();
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrix);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const n = g.attributes.position.count, idx = new Uint16Array(n * 4), w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { idx[i * 4] = b; w[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    if (!porMat.has(o.material)) porMat.set(o.material, []);
    porMat.get(o.material).push(g);
    o.parent.remove(o); o.geometry.dispose();
  }
  // la geometría ya está en las coordenadas de cada nodo: las matrices de enlace son la identidad
  const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
  for (const [mat, list] of porMat) {
    const mesh = new THREE.SkinnedMesh(mergeGeometries(list), mat);
    root.add(mesh); mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    list.forEach((g) => g.dispose());
  }
  return root;
}

/* libera la memoria de un objeto de equipo (al cambiar de héroe se vuelve a construir a su medida) */
export function dispose(obj) {
  obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.skeleton) o.skeleton.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); });
  if (obj.parent) obj.parent.remove(obj);
}
