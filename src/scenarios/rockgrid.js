import * as THREE from 'three';
import { pieceInfo } from './modelos3d.js';

/* ======================================================================
   RELIEVE CAMINABLE DE LAS FORMACIONES ROCOSAS (modelos instanciados)
   Convierte la cara de arriba de cada roca (las mismas mallas que se dibujan) en un mapa de alturas de 1 m de celda:
   el terreno de colisión sigue el relieve REAL de cada formación (picos, laderas, mesetas), no un suelo plano.
   Se rasteriza cada triángulo que mira hacia arriba, con la misma matriz con la que se instancia en pantalla.
   ====================================================================== */
export function buildRockGrid(file, piece, items, { x0 = -128, z0 = -128, size = 256, cell = 1, grow = 1 } = {}) {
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
  // el personaje tiene cuerpo: en las celdas CON roca, el suelo sube hasta la roca vecina menos 1,5 m por metro (solo en paredes muy
  // empinadas, para no quedar a medias dentro de un saliente). Nunca se extiende el suelo fuera de la roca: el héroe no flota junto a los bordes.
  if (grow) {
    const src = data.slice();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let m = src[j * n + i];
      if (m < -1e8) continue;
      for (let dj = -grow; dj <= grow; dj++) for (let di = -grow; di <= grow; di++) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const v = src[jj * n + ii] - 1.5 * Math.hypot(di, dj) * cell;
        if (src[jj * n + ii] > -1e8 && v > m) m = v;
      }
      data[j * n + i] = m;
    }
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

/* ----------------------------------------------------------------------
   ROCAS SUELTAS DE LA ISLA (rocas, montones, rocas de runas): una malla de alturas pequeña (celda de 0,3 m) POR ROCA, hecha con
   sus propios triángulos. Sustituye a las cajas de colisión: la superficie física coincide con la visible (sin escalones invisibles
   ni partes atravesables). Se consulta con un índice por zonas de 8 m, así que una consulta lejos de cualquier roca no cuesta nada.
   items: [{ file, piece, x, y, z, h, ry, rx, rz }] (las mismas transformaciones con las que se dibujan)
   ---------------------------------------------------------------------- */
export function buildLocalRocks(items, cell = 0.3) {
  const grids = [], hash = new Map(), Z = 8;
  const Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), Mx = new THREE.Matrix4();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nrm = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (const it of items) {
    const info = pieceInfo(it.file, it.piece);
    if (!info) continue;
    const root = info.proto; root.updateMatrixWorld(true);
    E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ');
    const base = new THREE.Matrix4().compose(P.set(it.x, it.y, it.z), Q.setFromEuler(E), S.set(it.h, it.h, it.h));
    // caja de la roca en planta (esquinas de la caja de la pieza normalizada)
    const bb = new THREE.Box3().setFromObject(root), v = new THREE.Vector3();
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    for (const x of [bb.min.x, bb.max.x]) for (const z of [bb.min.z, bb.max.z]) { v.set(x, 0, z).applyMatrix4(base); minx = Math.min(minx, v.x); maxx = Math.max(maxx, v.x); minz = Math.min(minz, v.z); maxz = Math.max(maxz, v.z); }
    const x0 = minx - cell, z0 = minz - cell, nx = Math.ceil((maxx - minx) / cell) + 3, nz = Math.ceil((maxz - minz) / cell) + 3;
    const data = new Float32Array(nx * nz).fill(-1e9), g = { x0, z0, nx, nz, data, minx: minx - cell, maxx: maxx + cell, minz: minz - cell, maxz: maxz + cell };
    root.traverse((o) => {
      if (!o.isMesh) return;
      Mx.multiplyMatrices(base, o.matrixWorld);
      const pos = o.geometry.attributes.position, idx = o.geometry.index, cnt = idx ? idx.count : pos.count;
      for (let t = 0; t < cnt; t += 3) {
        a.fromBufferAttribute(pos, idx ? idx.getX(t) : t).applyMatrix4(Mx); b.fromBufferAttribute(pos, idx ? idx.getX(t + 1) : t + 1).applyMatrix4(Mx); c.fromBufferAttribute(pos, idx ? idx.getX(t + 2) : t + 2).applyMatrix4(Mx);
        e1.subVectors(b, a); e2.subVectors(c, a); nrm.crossVectors(e1, e2);
        if (nrm.y <= 0) continue;
        const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
        if (Math.abs(det) < 1e-12) continue;
        const ix0 = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) - x0) / cell - 0.5)), ix1 = Math.min(nx - 1, Math.ceil((Math.max(a.x, b.x, c.x) - x0) / cell + 0.5));
        const iz0 = Math.max(0, Math.floor((Math.min(a.z, b.z, c.z) - z0) / cell - 0.5)), iz1 = Math.min(nz - 1, Math.ceil((Math.max(a.z, b.z, c.z) - z0) / cell + 0.5));
        for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
          const px = x0 + (ix + 0.5) * cell, pz = z0 + (iz + 0.5) * cell;
          const l1 = ((b.z - c.z) * (px - c.x) + (c.x - b.x) * (pz - c.z)) / det, l2 = ((c.z - a.z) * (px - c.x) + (a.x - c.x) * (pz - c.z)) / det, l3 = 1 - l1 - l2;
          if (l1 < -0.08 || l2 < -0.08 || l3 < -0.08) continue;
          const y = l1 * a.y + l2 * b.y + l3 * c.y, i = iz * nx + ix;
          if (y > data[i]) data[i] = y;
        }
      }
    });
    const gi = grids.length; grids.push(g);
    for (let zx = Math.floor(g.minx / Z); zx <= Math.floor(g.maxx / Z); zx++) for (let zz = Math.floor(g.minz / Z); zz <= Math.floor(g.maxz / Z); zz++) {
      const k = zx * 4096 + zz; let l = hash.get(k); if (!l) hash.set(k, (l = [])); l.push(gi);
    }
  }
  const NONE = -1e8;
  return {
    count: grids.length,
    // altura de la roca más alta en (x, z); NaN si no hay roca
    at(x, z) {
      const l = hash.get(Math.floor(x / Z) * 4096 + Math.floor(z / Z));
      if (!l) return NaN;
      let best = NaN;
      for (const gi of l) {
        const g = grids[gi];
        if (x < g.minx || x > g.maxx || z < g.minz || z > g.maxz) continue;
        const fx = (x - g.x0) / cell - 0.5, fz = (z - g.z0) / cell - 0.5, ix = Math.floor(fx), iz = Math.floor(fz);
        const get = (i, j) => (i < 0 || j < 0 || i >= g.nx || j >= g.nz) ? -1e9 : g.data[j * g.nx + i];
        const v00 = get(ix, iz), v10 = get(ix + 1, iz), v01 = get(ix, iz + 1), v11 = get(ix + 1, iz + 1), tx = fx - ix, tz = fz - iz;
        let h;
        if (v00 > NONE && v10 > NONE && v01 > NONE && v11 > NONE) h = (v00 * (1 - tx) + v10 * tx) * (1 - tz) + (v01 * (1 - tx) + v11 * tx) * tz;
        else { const r0 = tx < 0.5 ? v00 : v10, r1 = tx < 0.5 ? v01 : v11, vv = tz < 0.5 ? r0 : r1; h = vv > NONE ? vv : NaN; }
        if (h === h && !(h <= best)) best = h;
      }
      return best;
    },
  };
}
