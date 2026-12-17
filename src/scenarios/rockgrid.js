import * as THREE from 'three';
import { pieceInfo } from './modelos3d.js';

/* ======================================================================
   RELIEVE CAMINABLE DE LAS FORMACIONES ROCOSAS (modelos instanciados)
   Convierte la cara de arriba de cada roca (las mismas mallas que se dibujan) en un mapa de alturas de 1 m de celda:
   el terreno de colisión sigue el relieve REAL de cada formación (picos, laderas, mesetas), no un suelo plano.
   Se rasteriza cada triángulo que mira hacia arriba, con la misma matriz con la que se instancia en pantalla.
   ====================================================================== */
export function buildRockGrid(file, piece, items, { x0 = -128, z0 = -128, size = 256, cell = 1 } = {}) {
  const info = pieceInfo(file, piece);
  if (!info) return null;
  const n = Math.ceil(size / cell), data = new Float32Array(n * n).fill(-1e9);
  const root = info.proto; root.updateMatrixWorld(true);
  const Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nrm = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const put = (ix, iz, y) => { if (ix < 0 || iz < 0 || ix >= n || iz >= n) return; const i = iz * n + ix; if (y > data[i]) data[i] = y; };
  const tri = () => {
    e1.subVectors(b, a); e2.subVectors(c, a); nrm.crossVectors(e1, e2);
    if (nrm.y <= 0) return;                                         // caras de abajo y de lado: no son suelo
    const minx = Math.min(a.x, b.x, c.x), maxx = Math.max(a.x, b.x, c.x), minz = Math.min(a.z, b.z, c.z), maxz = Math.max(a.z, b.z, c.z);
    const ix0 = Math.floor((minx - x0) / cell - 0.5), ix1 = Math.ceil((maxx - x0) / cell + 0.5), iz0 = Math.floor((minz - z0) / cell - 0.5), iz1 = Math.ceil((maxz - z0) / cell + 0.5);
    if (ix1 < 0 || iz1 < 0 || ix0 >= n || iz0 >= n) return;
    const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    if (Math.abs(det) < 1e-9) return;
    for (let iz = Math.max(0, iz0); iz <= Math.min(n - 1, iz1); iz++) for (let ix = Math.max(0, ix0); ix <= Math.min(n - 1, ix1); ix++) {
      const px = x0 + (ix + 0.5) * cell, pz = z0 + (iz + 0.5) * cell;
      const l1 = ((b.z - c.z) * (px - c.x) + (c.x - b.x) * (pz - c.z)) / det, l2 = ((c.z - a.z) * (px - c.x) + (a.x - c.x) * (pz - c.z)) / det, l3 = 1 - l1 - l2;
      const m = -0.06;                                                // un pelo de margen: sin agujeros entre triángulos
      if (l1 < m || l2 < m || l3 < m) continue;
      put(ix, iz, l1 * a.y + l2 * b.y + l3 * c.y);
    }
  };
  for (const it of items) {
    if (it.x < x0 - 300 || it.x > x0 + size + 300 || it.z < z0 - 300 || it.z > z0 + size + 300) continue;
    E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ');
    const base = new THREE.Matrix4().compose(P.set(it.x, it.y, it.z), Q.setFromEuler(E), S.set(it.h, it.h * (it.sy || 1), it.h));
    root.traverse((o) => {
      if (!o.isMesh) return;
      Mx.multiplyMatrices(base, o.matrixWorld);
      const pos = o.geometry.attributes.position, idx = o.geometry.index;
      const cnt = idx ? idx.count : pos.count;
      for (let t = 0; t < cnt; t += 3) {
        const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(Mx); b.fromBufferAttribute(pos, i1).applyMatrix4(Mx); c.fromBufferAttribute(pos, i2).applyMatrix4(Mx);
        tri();
      }
    });
  }
  const NONE = -1e8;
  const g = {
    n, cell, x0, z0, data,
    // altura del relieve en (x, z): NaN si no hay roca debajo. Interpolación bilineal si las cuatro celdas tienen roca
    at(x, z) {
      const fx = (x - x0) / cell - 0.5, fz = (z - z0) / cell - 0.5, ix = Math.floor(fx), iz = Math.floor(fz);
      if (ix < -1 || iz < -1 || ix >= n || iz >= n) return NaN;
      const get = (i, j) => (i < 0 || j < 0 || i >= n || j >= n) ? -1e9 : data[j * n + i];
      const v00 = get(ix, iz), v10 = get(ix + 1, iz), v01 = get(ix, iz + 1), v11 = get(ix + 1, iz + 1);
      const tx = fx - ix, tz = fz - iz;
      if (v00 > NONE && v10 > NONE && v01 > NONE && v11 > NONE) return (v00 * (1 - tx) + v10 * tx) * (1 - tz) + (v01 * (1 - tx) + v11 * tx) * tz;
      const nx = tx < 0.5 ? v00 : v10, nz = tx < 0.5 ? v01 : v11, v = tz < 0.5 ? nx : nz;   // borde de la roca: celda más cercana
      return v > NONE ? v : NaN;
    },
  };
  // despeja la roca de debajo de un rectángulo (lo ya construido sobre la isla conserva su suelo)
  g.carve = (ax0, ax1, az0, az1) => {
    const i0 = Math.max(0, Math.floor((ax0 - x0) / cell)), i1 = Math.min(n - 1, Math.floor((ax1 - x0) / cell)), j0 = Math.max(0, Math.floor((az0 - z0) / cell)), j1 = Math.min(n - 1, Math.floor((az1 - z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) data[j * n + i] = -1e9;
  };
  return g;
}
