/* ======================================================================
   SÓLIDOS QUE FALTABAN
   Arbustos, cactus, rocas sueltas, setas, troncos caídos y cristales se
   veían pero no tenían colisión: héroes y enemigos pasaban a través.
   Se mide cada copia sobre SU malla, en la franja del cuerpo, y se le
   pone un cilindro (`round`: empuja hacia fuera y se puede saltar).
   No mueve ni cambia nada del escenario. Se hace después de repartir
   todo, para que el mapa quede exactamente igual.
   ====================================================================== */
import * as THREE from 'three';
import { terrainH, CFG } from './terrain.js';

// modelos que deben ser sólidos (nombre del archivo o tipo con el que se colocan)
const SOLIDOS = new Set(['shrub', 'cactus', 'hongos', 'rock', 'rocas', 'rock_pile', 'roca_desierto', 'arbol_caido', 'arbusto_nieve', 'hielo']);
const BAJO = 0.25, ALTO = 1.4;     // franja del cuerpo sobre el suelo
const MINIMO = 0.6;                // más bajo que esto se pisa sin problema
const ANCHO_MAX = 7;               // más grande que esto no es un objeto suelto

export function solidosExtra(scene, K, sc) {
  const solids = sc.solids || K.solids;
  const M = new THREE.Matrix4(), v = new THREE.Vector3();
  let puestos = 0;
  const cubierto = (x, z, r, g) => solids.some((s) => s.y1 > g + 0.45 && s.y0 < g + ALTO && s.x0 < x - r * 0.6 && s.x1 > x + r * 0.6 && s.z0 < z - r * 0.6 && s.z1 > z + r * 0.6);
  const poner = (x, z, r, g, top) => {
    if (cubierto(x, z, r, g)) return;
    if ((K.libre || []).some((q) => Math.hypot(q.x - x, q.z - z) < q.r)) return; // pasos que deben quedar abiertos
    if (Math.hypot(CFG.START.x - x, CFG.START.z - z) < r + 2.5 || Math.hypot(CFG.SAFE.x - x, CFG.SAFE.z - z) < r + 4) return; // ni en la salida ni en el portal
    solids.push({ x0: x - r, x1: x + r, y0: g - 1, y1: top, z0: z - r, z1: z + r, tag: 'deco', round: r, noMantle: true, dyn: false, dx: 0, dy: 0, dz: 0, _q: 0 });
    puestos++;
  };
  // una copia: puntos de su malla dentro de la franja → eje largo, largo y ancho
  const medir = (mesh, mundo) => {
    const P = mesh.geometry.attributes.position;
    const paso = Math.max(1, Math.floor(P.count / 1500));
    const xs = [], zs = [];
    let alto = -1e9;
    const c = v.set(0, 0, 0).applyMatrix4(mundo);
    const g = terrainH(c.x, c.z);
    for (let i = 0; i < P.count; i += paso) {
      v.fromBufferAttribute(P, i).applyMatrix4(mundo);
      const h = v.y - terrainH(v.x, v.z);
      if (h > alto) alto = h;
      if (h >= BAJO && h <= ALTO) { xs.push(v.x); zs.push(v.z); }
    }
    if (alto < MINIMO || xs.length < 4) return;
    const n = xs.length;
    let mx = 0, mz = 0;
    for (let i = 0; i < n; i++) { mx += xs[i] / n; mz += zs[i] / n; }
    let xx = 0, xz = 0, zz = 0;
    for (let i = 0; i < n; i++) { const a = xs[i] - mx, b = zs[i] - mz; xx += a * a; xz += a * b; zz += b * b; }
    const ang = 0.5 * Math.atan2(2 * xz, xx - zz), ux = Math.cos(ang), uz = Math.sin(ang);
    let l0 = 1e9, l1 = -1e9, w0 = 1e9, w1 = -1e9;
    for (let i = 0; i < n; i++) {
      const l = (xs[i] - mx) * ux + (zs[i] - mz) * uz, w = -(xs[i] - mx) * uz + (zs[i] - mz) * ux;
      l0 = Math.min(l0, l); l1 = Math.max(l1, l); w0 = Math.min(w0, w); w1 = Math.max(w1, w);
    }
    const L = l1 - l0, W = w1 - w0;
    if (L > ANCHO_MAX || L < 0.3) return;
    const cl = (l0 + l1) / 2, cw = (w0 + w1) / 2, cx = mx + ux * cl - uz * cw, cz = mz + uz * cl + ux * cw;
    const top = g + Math.min(alto, 3);
    if (L > W * 1.7) { // alargado (tronco caído): varios cilindros a lo largo
      const r = Math.max(0.25, (W / 2) * 0.85), k = Math.max(2, Math.ceil((L - 2 * r) / r) + 1);
      for (let i = 0; i < k; i++) { const s = -L / 2 + r + ((L - 2 * r) * i) / (k - 1); poner(cx + ux * s, cz + uz * s, r, g, top); }
    } else poner(cx, cz, Math.max(0.25, ((L + W) / 4) * 0.8), g, top);
  };
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const file = o.userData.file;
    let suelto = false;
    for (let q = o.parent; q && !suelto; q = q.parent) if (q.name === 'cristales_y_torre') suelto = true;
    if (!(file && SOLIDOS.has(file)) && !suelto) return;
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); M.premultiply(o.matrixWorld); medir(o, M); }
    } else medir(o, o.matrixWorld);
  });
  // rocas sueltas del kit (van fundidas en una sola malla: se anotan al crearlas)
  for (const p of K.sueltos || []) poner(p.x, p.z, p.r, terrainH(p.x, p.z), p.top);
  return puestos;
}
