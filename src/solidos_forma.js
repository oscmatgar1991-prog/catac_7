/* ======================================================================
   COLISIONES SEGÚN LA FORMA REAL
   Red de seguridad para todos los mundos: mira lo que de verdad se ve
   entre la rodilla y el pecho (cada malla y cada copia instanciada) y
   hace sólido lo que todavía no lo era: troncos y ramas bajas, cactus,
   palmeras, bordes de casas, rocas, adornos…
   No mueve ni cambia nada del escenario. Va después de repartirlo todo.
   ====================================================================== */
import * as THREE from 'three';
import { terrainH, CFG } from './terrain.js';

const C = 0.4, MITAD = 124, N = Math.ceil((MITAD * 2) / C);
const BAJO = 0.6, ALTO = 1.4;          // franja del cuerpo sobre el suelo: por debajo se pisa, por encima se pasa
const HUECO = 60;                      // huecos cerrados de menos casillas que esto (interior de un tronco…) también son macizos
// plantas blandas que se atraviesan a propósito, y lo que ya tiene colisión propia o se mueve
const BLANDOS = new Set(['helecho', 'mechon_hierba', 'shrub', 'arbusto_nieve', 'planta_tropical', 'palm']);
const APARTE = /castillo_puertas|noria|puente|cascada|terreno|portal-roca|rescue-portal|vehiculo|heli|rueda|escalera/i;

export function solidosForma(scene, K, sc) {
  const solids = sc.solids || K.solids;
  const alto = new Float32Array(N * N);  // altura sobre el suelo de lo que ocupa cada casilla (0 = libre)
  const chico = new Uint8Array(N * N);   // 1: pieza pequeña (los jefes, que son mucho más grandes, la pisan)
  const v = new THREE.Vector3(), M = new THREE.Matrix4(), bb = new THREE.Box3();
  const celda = (a) => Math.floor((a + MITAD) / C);
  // la altura del terreno es cara de calcular y se consulta millones de veces: se guarda por casilla
  const suelo = new Float32Array(N * N).fill(NaN);
  const alturaCasilla = (i, j) => { const k = j * N + i; let g = suelo[k]; if (g !== g) g = suelo[k] = terrainH((i + 0.5) * C - MITAD, (j + 0.5) * C - MITAD); return g; };

  const marcar = (x, y, z, pieza) => {
    const i = celda(x), j = celda(z);
    if (i < 0 || j < 0 || i >= N || j >= N) return;
    const h = y - alturaCasilla(i, j);
    if (h < BAJO || h > ALTO) return;
    const k = j * N + i, t = Math.min(3, Math.max(h, pieza));
    if (t > alto[k]) alto[k] = t;
    if (pieza < 2.2) chico[k] = chico[k] === 2 ? 2 : 1; else chico[k] = 2;
  };

  // muestrea la superficie de una copia cada ~0,25 m, solo en los triángulos que tocan la franja
  let P2 = new Float32Array(3000);
  const rasterizar = (geo, mundo) => {
    const P = geo.attributes.position, I = geo.index;
    if (!geo.boundingBox) geo.computeBoundingBox();
    bb.copy(geo.boundingBox).applyMatrix4(mundo);
    if (bb.min.x > MITAD || bb.max.x < -MITAD || bb.min.z > MITAD || bb.max.z < -MITAD) return;
    if (bb.max.x - bb.min.x < 20 && bb.max.z - bb.min.z < 20) { // pieza suelta que queda entera por encima o por debajo: ni se mira
      const g = [0, 0.5, 1].flatMap((a) => [0, 0.5, 1].map((b) => terrainH(bb.min.x + (bb.max.x - bb.min.x) * a, bb.min.z + (bb.max.z - bb.min.z) * b)));
      if (bb.max.y < Math.min(...g) + BAJO - 0.5 || bb.min.y > Math.max(...g) + ALTO + 0.5) return;
    }
    if (P.count * 3 > P2.length) P2 = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mundo); P2[i * 3] = v.x; P2[i * 3 + 1] = v.y; P2[i * 3 + 2] = v.z; }
    const pieza = Math.min(3, bb.max.y - bb.min.y);
    const n = I ? I.count : P.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const a = (I ? I.getX(t) : t) * 3, b = (I ? I.getX(t + 1) : t + 1) * 3, c = (I ? I.getX(t + 2) : t + 2) * 3;
      const ax = P2[a], ay = P2[a + 1], az = P2[a + 2], bx = P2[b], by = P2[b + 1], bz = P2[b + 2], cx = P2[c], cy = P2[c + 1], cz = P2[c + 2];
      const gi = celda((ax + bx + cx) / 3), gj = celda((az + bz + cz) / 3);
      const g = gi >= 0 && gj >= 0 && gi < N && gj < N ? alturaCasilla(gi, gj) : 0;
      if (Math.max(ay, by, cy) < g + BAJO - 0.4 || Math.min(ay, by, cy) > g + ALTO + 0.4) continue;
      const lado = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - ax, cy - ay, cz - az), Math.hypot(cx - bx, cy - by, cz - bz));
      const s = Math.min(80, Math.max(1, Math.ceil(lado / 0.38)));
      for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) {
        const u = i / s, w = j / s, r = 1 - u - w;
        marcar(ax * r + bx * u + cx * w, ay * r + by * u + cy * w, az * r + bz * u + cz * w, pieza);
      }
    }
  };

  // una malla que sigue el terreno (el suelo, una alfombra, un río) no es un obstáculo
  const esSuelo = (o) => {
    const P = o.geometry.attributes.position, paso = Math.max(1, Math.floor(P.count / 300));
    let n = 0, pegados = 0;
    for (let i = 0; i < P.count; i += paso) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); n++; if (Math.abs(v.y - terrainH(v.x, v.z)) < 0.3) pegados++; }
    return pegados > n * 0.8;
  };

  scene.updateMatrixWorld(true);
  scene.traverseVisible((o) => {
    if (!o.isMesh || o.isSkinnedMesh || !o.geometry?.attributes.position) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.visible === false || m.isShaderMaterial || m.side === THREE.BackSide) return;
    if (m.transparent && (m.opacity < 0.85 || m.blending === THREE.AdditiveBlending)) return;
    if (BLANDOS.has(o.userData.file)) return;
    for (let q = o; q && q !== scene; q = q.parent) if (APARTE.test(q.name) || APARTE.test(q.userData.file || '')) return;
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); M.premultiply(o.matrixWorld); rasterizar(o.geometry, M); }
    } else if (!esSuelo(o)) rasterizar(o.geometry, o.matrixWorld);
  });

  // huecos encerrados dentro de una pieza: macizos, para que nadie aparezca ni se quede dentro
  const visto = new Uint8Array(N * N), cola = new Int32Array(N * N);
  for (let k0 = 0; k0 < N * N; k0++) {
    if (alto[k0] || visto[k0]) continue;
    let ini = 0, fin = 0; cola[fin++] = k0; visto[k0] = 1;
    while (ini < fin) {
      const k = cola[ini++], i = k % N;
      for (const q of [i ? k - 1 : -1, i < N - 1 ? k + 1 : -1, k - N, k + N]) if (q >= 0 && q < N * N && !alto[q] && !visto[q]) { visto[q] = 1; cola[fin++] = q; }
    }
    if (fin < HUECO) for (let n = 0; n < fin; n++) { const k = cola[n]; alto[k] = 1.5; chico[k] = 1; }
  }

  // fuera lo que ya tenía colisión y los sitios que deben quedar abiertos
  const borrar = (x0, x1, z0, z1, si) => {
    for (let j = Math.max(0, celda(z0)); j <= Math.min(N - 1, celda(z1)); j++)
      for (let i = Math.max(0, celda(x0)); i <= Math.min(N - 1, celda(x1)); i++) {
        const k = j * N + i; if (alto[k] && si((i + 0.5) * C - MITAD, (j + 0.5) * C - MITAD)) alto[k] = 0;
      }
  };
  for (const s of solids) {
    const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
    borrar(s.x0, s.x1, s.z0, s.z1, (x, z) => {
      const g = terrainH(x, z);
      if (s.y1 <= g + 0.45 || s.y0 >= g + ALTO) return false;
      if (s.round) return Math.hypot(x - cx, z - cz) <= s.round;
      return x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1;
    });
  }
  const abrir = (x, z, r) => borrar(x - r, x + r, z - r, z + r, (a, b) => Math.hypot(a - x, b - z) < r);
  abrir(CFG.START.x, CFG.START.z, 3);
  abrir(CFG.SAFE.x, CFG.SAFE.z, 4.5);
  for (const q of K.libre || []) abrir(q.x, q.z, q.r);
  for (const q of K.cands || []) abrir(q.x, q.z, 1.4); // donde esperan las personas y animales
  for (const q of sc.medals || []) abrir(q.x, q.z, 1.2);

  // casillas → pocas cajas: tiras por fila, unidas con la fila anterior cuando coinciden
  let puestos = 0, abiertas = new Map();
  const cerrar = (c) => {
    const x0 = c.i0 * C - MITAD, x1 = c.i1 * C - MITAD, z0 = c.j0 * C - MITAD, z1 = c.j1 * C - MITAD;
    // en pendiente la tapa va sobre el punto MÁS ALTO de la caja: nunca queda como un escalón al que subirse
    const g = Math.max(terrainH((x0 + x1) / 2, (z0 + z1) / 2), terrainH(x0, z0), terrainH(x1, z0), terrainH(x0, z1), terrainH(x1, z1));
    solids.push({ x0, x1, y0: g - 2.5, y1: g + Math.max(c.t, 1.3), z0, z1, tag: c.peq ? 'deco' : 'forma', noMantle: true, dyn: false, dx: 0, dy: 0, dz: 0, _q: 0 });
    puestos++;
  };
  const valor = (k) => (alto[k] ? Math.ceil(alto[k] * 2) * 4 + (chico[k] === 2 ? 0 : 1) : 0);
  for (let j = 0; j < N; j++) {
    const ahora = new Map();
    for (let i = 0; i < N;) {
      const val = valor(j * N + i);
      if (!val) { i++; continue; }
      let i1 = i + 1;
      while (i1 < N && i1 - i < 8 && valor(j * N + i1) === val) i1++;
      const key = i + ':' + i1 + ':' + val, c = abiertas.get(key);
      if (c && j + 1 - c.j0 <= 8) { c.j1 = j + 1; ahora.set(key, c); abiertas.delete(key); }
      else ahora.set(key, { i0: i, i1, j0: j, j1: j + 1, t: (val >> 2) / 2, peq: val & 1 });
      i = i1;
    }
    for (const c of abiertas.values()) cerrar(c);
    abiertas = ahora;
  }
  for (const c of abiertas.values()) cerrar(c);
  return puestos;
}
