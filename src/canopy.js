/* ======================================================================
   COPAS DE ÁRBOL Y CÁMARA
   Los árboles grandes (Camp Fire) se ven siempre opacos y nítidos: en vez de volverlos transparentes, la cámara pasa
   por DEBAJO de las copas (baja) y, si hace falta, se acerca al héroe. Cada árbol registra aquí el cilindro de su copa.
   ====================================================================== */
import * as THREE from 'three';

export const CANOPIES = [];
export function addCanopy(x, z, ground, h) { CANOPIES.push({ x, z, r: h * 0.32, y0: ground + h * 0.17, y1: ground + h }); }

// fracción (0..1) del segmento origen → origen+d que queda libre antes de entrar en la primera copa
export function canopyFree(ox, oy, oz, dx, dy, dz) {
  let best = 1;
  const a = dx * dx + dz * dz;
  for (const c of CANOPIES) {
    const px = ox - c.x, pz = oz - c.z;
    if (Math.abs(px) > 14 || Math.abs(pz) > 14) continue;
    let t0 = 0, t1 = 1;
    if (a > 1e-6) {
      const b = px * dx + pz * dz, k = b * b - a * (px * px + pz * pz - c.r * c.r);
      if (k <= 0) continue;
      const q = Math.sqrt(k); t0 = Math.max(t0, (-b - q) / a); t1 = Math.min(t1, (-b + q) / a);
    } else if (px * px + pz * pz > c.r * c.r) continue;
    if (Math.abs(dy) > 1e-6) {
      const u = (c.y0 - oy) / dy, v = (c.y1 - oy) / dy;
      t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    } else if (oy < c.y0 || oy > c.y1) continue;
    if (t0 < t1 && t0 < best) best = t0;
  }
  return best;
}

/* SILUETA DEL HÉROE TRAS LAS HOJAS: las hojas más bajas cuelgan a la altura del héroe. Sin tocar los árboles (siguen
   opacos y nítidos), se dibuja la silueta del héroe solo en los píxeles que las hojas le tapan. Se crea al hacer falta y
   se retira en cuanto se le ve bien. */
const SIL = new THREE.MeshBasicMaterial({ color: 0xffb45a, depthFunc: THREE.GreaterDepth, depthWrite: false, toneMapped: false, fog: false });
let sil = null; // { root, list }
export function heroOutline(root, on) {
  if (sil && (!on || sil.root !== root)) { for (const m of sil.list) if (m.parent) m.parent.remove(m); sil = null; }
  if (!on || sil || !root) return;
  const meshes = [], list = [];
  root.traverse((o) => { if (o.isMesh && o.visible && !o.userData.silueta) meshes.push(o); });
  for (const o of meshes) {
    const m = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, SIL) : new THREE.Mesh(o.geometry, SIL);
    if (o.isSkinnedMesh) m.bind(o.skeleton, o.bindMatrix);
    m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
    m.userData.silueta = true; m.frustumCulled = false; m.castShadow = false;
    m.renderOrder = 1; o.renderOrder = 2; // escenario (0) → silueta → héroe: así no se pinta sobre sí mismo
    o.parent.add(m); list.push(m);
  }
  sil = { root, list };
}
