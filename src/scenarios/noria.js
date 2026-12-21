// NORIA FUNCIONAL (Terremoto). El GLB de la noria es una sola malla. Se aprovechan sus piezas limpias: apoyos, los dos
// aros, los radios, el cubo del eje, la plataforma, la caseta y las 4 cabinas que vienen sueltas (se repiten en las 18
// posiciones). Los radios van en el plano de cada aro y los travesaños dentro de cada caballete, para que nada cruce el
// interior de las cabinas ni su recorrido. Toda la estructura es sólida y sus colisiones giran con ella.
import * as THREE from 'three';
import { terrainH } from '../terrain.js';
import { pieceInfo, centerOf } from './modelos3d.js';

// medidas en unidades del modelo normalizado (altura 1): x = plano de la rueda, z = eje de giro
const HUB_Y = 0.562, ZC = 0.031, N = 18, PASO = Math.PI * 2 / N;
const RX = 0.415, RY = 0.409, ELIPSE = RY / RX;            // aro (un poco elíptico: se respeta)
const ANCHO = 1.2;                                          // la rueda y los caballetes, algo más anchos
const Z_ARO = 0.066 * ANCHO;                               // cada aro, a este lado y al otro del centro
const CAB = new THREE.Vector3(0.96, 0.95, 1.05);           // cabinas un poco más amplias para que quepa el héroe
const OMEGA = Math.PI * 2 / 46;   // una vuelta cada 46 s
const VENTANA = 0.13;             // ± radianes en los que la cabina está al alcance de la plataforma (≈ 1,9 s)
const HUEVO_EN = 5;               // cabina que lleva el huevo
const PLAT = 0.35;                // la plataforma, rebajada para que las cabinas pasen por encima
const patas = (sx, delante) => [[sx * 0.242, 0.0, delante ? 0.124 : -0.078], [sx * 0.012, HUB_Y, delante ? 0.082 : -0.016]];
const ancha = (p) => [p[0], p[1], ZC + (p[2] - ZC) * ANCHO];
// ángulo real de cada radio del modelo (no están repartidos exactamente cada 20°)
const RADIOS = [6.5, 27, 47.5, 68, 90, 112, 133, 153, 173, 192, 212, 231.5, 251, 270, 288, 309, 328, 348].map((g) => g * Math.PI / 180);
const TRAVESANOS = [[0.17, 0.121, -0.064], [0.28, 0.113, -0.052], [0.39, 0.105, -0.045]]; // [y, z delante, z detrás]

// reparte los triángulos originales por piezas
function repartir(mesh, mw) {
  const g = mesh.geometry, pos = g.attributes.position, uv = g.attributes.uv, idx = g.index.array;
  const map = mesh.material.map, img = map && map.image;
  let px = null, W = 0, H = 0;
  if (img) {
    const c = document.createElement('canvas'); W = c.width = Math.min(1024, img.width); H = c.height = Math.min(1024, img.height);
    const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, W, H); px = cx.getImageData(0, 0, W, H).data;
    map.updateMatrix();
  }
  const V = new Array(pos.count), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(mw); V[i] = [p.x, p.y, p.z]; }
  // componentes conexas: las cabinas que vienen sueltas del resto
  const ids = new Map(), w = V.map((v) => { const k = `${v[0].toFixed(4)},${v[1].toFixed(4)},${v[2].toFixed(4)}`; if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); });
  const par = Array.from({ length: ids.size }, (_, i) => i);
  const raiz = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  for (let i = 0; i < idx.length; i += 3) { const a = raiz(w[idx[i]]); par[raiz(w[idx[i + 1]])] = a; par[raiz(w[idx[i + 2]])] = a; }
  const comps = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    const r = raiz(w[idx[i]]);
    let c = comps.get(r); if (!c) comps.set(r, c = { tris: [], box: new THREE.Box3() });
    for (let j = 0; j < 3; j++) { c.tris.push(idx[i + j]); c.box.expandByPoint(p.fromArray(V[idx[i + j]])); }
  }
  const sueltas = [...comps.values()].filter((c) => { const s = c.box.getSize(new THREE.Vector3()); return c.tris.length > 1800 && s.x < 0.13 && s.y > 0.1 && s.y < 0.16; });
  const enSueltas = new Set(sueltas.map((c) => raiz(w[c.tris[0]])));

  const t2 = new THREE.Vector2();
  const color = (a, b, c) => {
    if (!px || !uv) return [128, 128, 128];
    t2.set((uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3).applyMatrix3(map.matrix);
    const x = Math.min(W - 1, Math.floor(((t2.x % 1) + 1) % 1 * W)), y = Math.min(H - 1, Math.floor(((t2.y % 1) + 1) % 1 * H)), k = (y * W + x) * 4;
    return [px[k], px[k + 1], px[k + 2]];
  };
  const piezas = { patas: [], aros: [], radiosA: [], radiosB: [], cubo: [], tapas: [], plataforma: [], caseta: [] };
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    if (enSueltas.has(raiz(w[a]))) continue;
    const va = V[a], vb = V[b], vc = V[c];
    const x = (va[0] + vb[0] + vc[0]) / 3, y = (va[1] + vb[1] + vc[1]) / 3, z = (va[2] + vb[2] + vc[2]) / 3;
    const [cr, cg, cb] = color(a, b, c);
    const turquesa = cg > 90 && cb > 90 && cr < cg * 0.62;
    const hr = Math.hypot(x, y - HUB_Y), dz = Math.abs(z - ZC);
    const meter = (l) => l.push(a, b, c);
    if (y < 0.038 && Math.abs(x) < 0.175) { meter(piezas.plataforma); continue; }
    if (y < 0.062 && Math.abs(x) > 0.175 && dz > 0.062) { meter(piezas.patas); continue; }                                  // pies rojos
    if (turquesa && y < 0.56 && dz > (y < 0.45 ? 0.062 : 0.028) && Math.abs(Math.abs(x) - (HUB_Y - y) * 0.43) < 0.03) { meter(piezas.patas); continue; }
    if (y >= 0.038 && y < 0.11 && Math.abs(x) < 0.07 && z > -0.145 && z < -0.012 && !turquesa) { meter(piezas.caseta); continue; }
    if (hr < 0.056) { meter(dz > 0.05 ? piezas.tapas : piezas.cubo); continue; }
    if (turquesa) continue;
    if (dz > 0.052 && dz < 0.092 && Math.abs(Math.hypot(x / RX, (y - HUB_Y) / RY) - 1) < 0.045) { meter(piezas.aros); continue; }
    if (hr < 0.405) {
      const ang = Math.atan2(y - HUB_Y, x);
      if (RADIOS.some((r) => Math.cos(ang - r) > 0 && hr * Math.abs(Math.sin(ang - r)) < 0.0095)) {
        if (Math.abs(z) < 0.012) meter(piezas.radiosA); else if (Math.abs(z - 0.062) < 0.012) meter(piezas.radiosB);
      }
    }
  }
  return { piezas, sueltas, V };
}

// geometría que comparte los atributos del modelo y solo cambia los índices
function subGeo(src, indices) {
  const g = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
  g.setIndex(indices);
  const box = new THREE.Box3(), p = new THREE.Vector3();
  for (const i of indices) box.expandByPoint(p.fromBufferAttribute(src.attributes.position, i));
  g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  return g;
}

// puntos más cercanos entre los segmentos p1-q1 y p2-q2
const _d1 = new THREE.Vector3(), _d2 = new THREE.Vector3(), _r = new THREE.Vector3();
function cercanos(p1, q1, p2, q2, c1, c2) {
  _d1.subVectors(q1, p1); _d2.subVectors(q2, p2); _r.subVectors(p1, p2);
  const a = _d1.lengthSq(), e = _d2.lengthSq(), f = _d2.dot(_r), c = _d1.dot(_r), b = _d1.dot(_d2), den = a * e - b * b;
  let s = den > 1e-9 ? THREE.MathUtils.clamp((b * f - c * e) / den, 0, 1) : 0;
  let t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-9 ? THREE.MathUtils.clamp(-c / a, 0, 1) : 0; } else if (t > 1) { t = 1; s = a > 1e-9 ? THREE.MathUtils.clamp((b - c) / a, 0, 1) : 0; }
  c1.copy(p1).addScaledVector(_d1, s); c2.copy(p2).addScaledVector(_d2, t);
  return c1.distanceTo(c2);
}

export function montarNoria(K, sc, scene, { x, z, h, ry, mobile }) {
  const info = pieceInfo('noria', '*');
  if (!info) return null;
  const proto = info.proto;
  proto.updateMatrixWorld(true);
  let src = null;
  proto.traverse((o) => { if (o.isMesh && !src) src = o; });
  if (!src || !src.geometry.index) return null;
  const mw = src.matrixWorld.clone();
  const { piezas, sueltas, V } = repartir(src, mw);
  if (!sueltas.length) return null;

  const co = centerOf(info, h, ry);
  let lo = 1e9;
  for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) lo = Math.min(lo, terrainH(x + dx * h * 0.14, z + dz * h * 0.14));
  const gy = lo - 0.1;
  const root = new THREE.Group(); root.name = 'noria';
  root.position.set(x - co.ox, gy, z - co.oz); root.rotation.y = ry; root.scale.setScalar(h);
  const malla = (indices, sombra = true) => {
    const m = new THREE.Mesh(subGeo(src.geometry, indices), src.material);
    m.matrixAutoUpdate = false; m.matrix.copy(mw);
    m.castShadow = sombra; m.receiveShadow = true;
    return m;
  };
  const grupo = (padre, sy = 1, sz = 1, dx = 0, dy = 0, dz = 0) => { const g = new THREE.Group(); g.scale.set(1, sy, sz); g.position.set(dx, dy, dz); padre.add(g); return g; };
  const ensanchado = grupo(root, 1, ANCHO, 0, 0, ZC * (1 - ANCHO));
  ensanchado.add(malla(piezas.patas), malla(piezas.tapas));
  grupo(root, PLAT).add(malla(piezas.plataforma));
  grupo(root, 1, 1, 0, -0.022, -0.045).add(malla(piezas.caseta));   // la caseta, más atrás: fuera del paso de las cabinas
  const metal = new THREE.MeshStandardMaterial({ color: 0x8d9296, metalness: 0.5, roughness: 0.5 });
  const pintura = new THREE.MeshStandardMaterial({ color: 0x17999c, metalness: 0.2, roughness: 0.55 });
  const barra = (padre, p, q, r, mat) => {
    const va = new THREE.Vector3(...p), vb = new THREE.Vector3(...q), d = vb.clone().sub(va);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), mat);
    m.position.copy(va).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = !mobile; m.receiveShadow = true; padre.add(m);
    return m;
  };
  // travesaños: dentro de cada caballete (los originales cruzaban el plano de la rueda)
  const FIJOS = []; // [a, b, radio] en unidades del modelo
  for (const [y, zf, zb] of TRAVESANOS) for (const zz of [zf, zb]) {
    const w2 = (HUB_Y - y) * 0.43, p = ancha([-w2, y, zz]), q = ancha([w2, y, zz]);
    barra(root, p, q, 0.0055, pintura); FIJOS.push([p, q, 0.007]);
  }
  for (const sx of [-1, 1]) for (const d of [true, false]) { const [p, q] = patas(sx, d); FIJOS.push([ancha(p), ancha(q), 0.017]); }
  FIJOS.push([ancha([0, HUB_Y, -0.04]), ancha([0, HUB_Y, 0.11]), 0.045]); // eje y cubo

  // rueda: T(eje) · S(elipse) · giro · S(1/elipse) · T(-eje) → gira conservando la forma del aro
  const eje = new THREE.Group(); eje.position.set(0, HUB_Y, 0); eje.scale.set(1, ELIPSE, 1); root.add(eje);
  const giro = new THREE.Group(); eje.add(giro);
  const base = grupo(giro, 1 / ELIPSE, 1, 0, -HUB_Y / ELIPSE, 0);
  const rueda = grupo(base, 1, ANCHO, 0, 0, ZC * (1 - ANCHO));
  rueda.add(malla(piezas.aros), malla(piezas.cubo));
  // los dos juegos de radios, al plano de su aro
  grupo(rueda, 1, 1, 0, 0, -0.035).add(malla(piezas.radiosA, !mobile));
  grupo(rueda, 1, 1, 0, 0, 0.035).add(malla(piezas.radiosB, !mobile));

  // las 4 cabinas sueltas del modelo, repetidas en las 18 posiciones
  const plantillas = sueltas.slice(0, 4).map((c) => ({ geo: subGeo(src.geometry, c.tris), c: c.box.getCenter(new THREE.Vector3()), t: c.box.getSize(new THREE.Vector3()) }));
  const ALTO = Math.max(...plantillas.map((t) => t.t.y)) * CAB.y, MEDIO = new THREE.Vector3(Math.max(...plantillas.map((t) => t.t.x)) * CAB.x / 2, ALTO / 2, Math.max(...plantillas.map((t) => t.t.z)) * CAB.z / 2);
  const COLGAR = ALTO / 2 + 0.008; // del eje de suspensión al centro de la cabina
  // suelo interior de la cabina (donde apoyan los pies): rayo desde dentro hacia abajo
  let SUELO = -ALTO * 0.3;
  {
    const t = plantillas[0], m = new THREE.Mesh(t.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    m.matrixAutoUpdate = false; m.matrix.copy(mw); m.matrixWorld.copy(mw);
    const rc = new THREE.Raycaster(), hits = [];
    for (const [dx, dz] of [[0.012, 0.012], [-0.012, 0.012], [0.012, -0.012], [-0.012, -0.012]]) {
      rc.set(new THREE.Vector3(t.c.x + dx, t.c.y, t.c.z + dz), new THREE.Vector3(0, -1, 0));
      const hit = rc.intersectObject(m, false)[0]; if (hit) hits.push((hit.point.y - t.c.y) * CAB.y);
    }
    if (hits.length) SUELO = Math.max(...hits);
  }
  SUELO += 0.75 / h; // piso de la cabina, a la altura que deja ver al héroe por encima del borde
  const piso = new THREE.CylinderGeometry(1.05 / h, 1.05 / h, 0.1 / h, 20), madera = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.85 });
  const cabinas = [];
  for (let k = 0; k < N; k++) {
    const t = plantillas[k % plantillas.length];
    const g = new THREE.Group(), dentro = new THREE.Group();
    dentro.scale.copy(CAB); dentro.position.set(-t.c.x * CAB.x, -t.c.y * CAB.y, -t.c.z * CAB.z);
    const m = new THREE.Mesh(t.geo, src.material); m.matrixAutoUpdate = false; m.matrix.copy(mw); m.castShadow = !mobile; m.receiveShadow = true;
    dentro.add(m); g.add(dentro); root.add(g);
    const tabla = new THREE.Mesh(piso, madera); tabla.position.y = SUELO - 0.05 / h; tabla.receiveShadow = true; g.add(tabla);
    const a = -Math.PI / 2 + k * PASO;
    cabinas.push({ g, a });
    // eje de suspensión, de aro a aro, por encima del techo
    const bx = RX * Math.cos(a), by = HUB_Y + RY * Math.sin(a);
    barra(base, [bx, by, ZC - Z_ARO], [bx, by, ZC + Z_ARO], 0.0042, metal);
  }
  scene.add(root);
  root.updateMatrixWorld(true);

  // soporte del huevo, fijado al suelo de su cabina (a un lado; se sube por el otro)
  const HUEVO_U = 0.78; // metros desde el centro de la cabina, en el plano de la rueda
  {
    const g = cabinas[HUEVO_EN].g, oro = new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 0.55, roughness: 0.4 });
    for (const [r0, r1, alto, y, mat] of [[0.2, 0.28, 0.08, 0.04, madera], [0.1, 0.13, 0.3, 0.23, madera], [0.27, 0.16, 0.1, 0.43, oro]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(r0 / h, r1 / h, alto / h, 14), mat);
      p.position.set(HUEVO_U / h, SUELO + y / h, 0); p.receiveShadow = true; g.add(p);
    }
  }

  const cos = Math.cos(ry), sin = Math.sin(ry);
  const mundo = (lx, ly, lz, out = new THREE.Vector3()) => out.set(root.position.x + (lx * cos + lz * sin) * h, gy + ly * h, root.position.z + (-lx * sin + lz * cos) * h);
  // ---- colisiones del suelo: plataforma y caseta. El resto de la estructura, en solidez() ----
  const bloque = (lx, lz, half, y1, tag) => { const p = mundo(lx, 0, lz); return K.solid(p.x - half, p.x + half, gy - 1, gy + y1 * h, p.z - half, p.z + half, tag); };
  const paso = 1.1 / h;
  for (let lx = -0.11; lx <= 0.111; lx += paso) for (let lz = -0.15; lz <= 0.075; lz += paso) bloque(lx, lz, 0.6, 0.036 * PLAT, 'mundo');
  for (const lx of [-0.028, 0.028]) bloque(lx, -0.12, 0.85, 0.075, 'mundo');

  const salida = mundo(0, 0, 0.155);
  salida.y = Math.max(terrainH(salida.x, salida.z), gy + 0.036 * PLAT * h);
  const centro = (k, th, out) => { const a = cabinas[k].a + th; return out.set(RX * Math.cos(a), HUB_Y + RY * Math.sin(a) - COLGAR, ZC); };
  const tmp = new THREE.Vector3(), w = new THREE.Vector3();
  const angAbajo = (k, th) => { const d = cabinas[k].a + th + Math.PI / 2; return Math.atan2(Math.sin(d), Math.cos(d)); };
  // punto del aro (o del radio, a una fracción f) en unidades del modelo
  const enAro = (ang, f, lado, out) => mundo(RX * f * Math.cos(ang), HUB_Y + RY * f * Math.sin(ang), ZC + lado * Z_ARO, out);
  const fijosW = FIJOS.map(([p, q, r]) => [mundo(...p), mundo(...q), r * h]);
  const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), C1 = new THREE.Vector3(), C2 = new THREE.Vector3(), A0 = new THREE.Vector3(), A1 = new THREE.Vector3(), D = new THREE.Vector3();
  const centroRueda = mundo(0, HUB_Y, ZC);
  // todas las barras de la estructura en el instante actual (las móviles giran con la rueda)
  const barras = (th, fn) => {
    for (const [p, q, r] of fijosW) fn(p, q, r);
    for (let i = 0; i < 36; i++) { const a = th + i * Math.PI / 18, b = a + Math.PI / 18; for (const l of [-1, 1]) fn(enAro(a, 1, l, A0), enAro(b, 1, l, A1), 0.008 * h); }
    for (const a of RADIOS) for (const l of [-1, 1]) fn(enAro(a + th, 0.1, l, A0), enAro(a + th, 0.98, l, A1), 0.0065 * h);
    for (let k = 0; k < N; k++) {
      const a = cabinas[k].a + th;
      fn(enAro(a, 1, -1, A0), enAro(a, 1, 1, A1), 0.0045 * h);
    }
  };
  // SOLIDEZ: empuja al héroe fuera de cualquier barra o cabina; si cae encima, se apoya
  const apoyar = (P, ny) => { if (ny > 0.6 && P.vy <= 0) { P.vy = 0; P.grounded = true; } else if (ny < -0.6 && P.vy > 0) P.vy = 0; };
  const solidez = (P, th, omit) => {
    if (Math.hypot(P.pos.x - centroRueda.x, P.pos.z - centroRueda.z) > h * 0.56 || P.pos.y > gy + h * 1.1) return;
    const R = P.R || 0.5, H = P.H || 1.8;
    let tocado = false;
    for (let pass = 0; pass < 1; pass++) {
      barras(th, (p, q, r) => {
        P0.copy(P.pos); P0.y += R; P1.copy(P.pos); P1.y += Math.max(R, H - R);
        const d = cercanos(P0, P1, p, q, C1, C2);
        if (d >= R + r || d < 1e-5) return;
        D.subVectors(C1, C2).divideScalar(d);
        P.pos.addScaledVector(D, R + r - d); tocado = true; apoyar(P, D.y);
      });
      for (let k = 0; k < N; k++) {
        if (k === omit) continue;
        centro(k, th, tmp); mundo(tmp.x, tmp.y, tmp.z, C2);
        const dx = P.pos.x - C2.x, dz = P.pos.z - C2.z, u = dx * cos - dz * sin, v = dx * sin + dz * cos; // ejes de la rueda
        const hx = MEDIO.x * h + R, hz = MEDIO.z * h + R, y0 = C2.y - MEDIO.y * h, y1 = C2.y + MEDIO.y * h;
        if (Math.abs(u) >= hx || Math.abs(v) >= hz || P.pos.y >= y1 || P.pos.y + H <= y0) continue;
        const su = hx - Math.abs(u), sv = hz - Math.abs(v), arriba = y1 - P.pos.y, abajo = P.pos.y + H - y0;
        const m = Math.min(su, sv, arriba, abajo);
        tocado = true;
        if (m === arriba) { P.pos.y = y1; apoyar(P, 1); }
        else if (m === abajo && y0 - H >= terrainH(P.pos.x, P.pos.z) - 0.05) { P.pos.y = y0 - H; apoyar(P, -1); }
        else if (su < sv) { const s2 = Math.sign(u || 1) * Math.min(su, 0.2); /* empujón suave, nunca un salto */ P.pos.x += s2 * cos; P.pos.z -= s2 * sin; }
        else { const s2 = Math.sign(v || 1) * Math.min(sv, 0.2); P.pos.x += s2 * sin; P.pos.z += s2 * cos; }
      }
    }
    const suelo = terrainH(P.pos.x, P.pos.z);
    if (P.pos.y < suelo) P.pos.y = suelo;
    if (tocado && P.model) P.model.root.position.copy(P.pos);
  };
  // CÁMARA DEL VIAJE: entre varios ángulos, el que deja la línea de visión más despejada
  const ANGULOS = [-0.85, -0.6, -0.4, -0.2, 0.2, 0.4, 0.6, 0.85];
  const despeje = (yaw, P, th, dist, propia) => {
    const fin = new THREE.Vector3(P.pos.x + Math.sin(yaw) * dist, P.pos.y + 1.2 + dist * 0.1, P.pos.z + Math.cos(yaw) * dist);
    const ini = new THREE.Vector3(), c1 = new THREE.Vector3(), c2 = new THREE.Vector3(), cab = new THREE.Vector3();
    let malo = 0;
    for (const alto of [0.5, 1.0, 1.5]) { // pies, cuerpo y cabeza
      ini.set(P.pos.x, P.pos.y + alto, P.pos.z);
      barras(th, (p, q, r) => { const d = cercanos(ini, fin, p, q, c1, c2) - r; if (d < 0.6) malo += 0.6 - d; });
      for (let k = 0; k < N; k++) { // otras cabinas en medio
        if (k === propia) continue;
        centro(k, th, tmp); mundo(tmp.x, tmp.y, tmp.z, cab);
        const d = cercanos(ini, fin, cab, cab, c1, c2); if (d < 2) malo += (2 - d) * 3;
      }
    }
    return malo;
  };
  for (let k = 0; k < N; k++) centro(k, 0, cabinas[k].g.position);
  root.updateMatrixWorld(true);

  // punto (u, v) en metros desde el centro del suelo de la cabina k, ya en el mundo
  const sitio = (k, th, out, u = 0, v = 0) => { centro(k, th, tmp); mundo(tmp.x, tmp.y + SUELO, tmp.z, out); out.x += u * cos + v * sin; out.z += -u * sin + v * cos; return out; };
  // zona transitable: elipse interior de la cesta, descontando el cuerpo del héroe
  const andar = (k, P, u) => ({
    x: u, z: 0, y: 0, vx: 0, vz: 0, vy: 0, fijo: true, cos, sin,
    a: Math.max(0.3, MEDIO.x * h - 0.34 - P.R), b: Math.max(0.3, MEDIO.z * h - 0.55 - P.R),
    techo: Math.max(0.12, ALTO * h * 0.62 + 0.25 - P.H),
    obst: k === HUEVO_EN ? [{ u: HUEVO_U, v: 0, r: 0.24 }] : [],
  });
  const N3 = {
    root, salida, th: 0, rider: -1, t: 0, anim: null, camT: 0, camYaw: 0,
    medidas: { h, suelo: SUELO * h, medio: MEDIO.clone().multiplyScalar(h), alto: ALTO * h },
    solidez, sitio, centroCabina: (k, out = new THREE.Vector3()) => { centro(k, N3.th, tmp); return mundo(tmp.x, tmp.y, tmp.z, out); },
    reset(game) {
      this.rider = -1; this.anim = null;
      if (game.player.noria) { game.player.noria = false; game.player.locked = false; }
      game.player.cabina = null;
      if (game.chase) game.chase.libre = false;
    },
    // cabina más cercana a la plataforma si está dentro de la ventana
    enEstacion() {
      let best = 0, bd = 9;
      for (let k = 0; k < N; k++) { const d = Math.abs(angAbajo(k, this.th)); if (d < bd) { bd = d; best = k; } }
      return bd < VENTANA ? best : -1;
    },
    posCabina(k, out = new THREE.Vector3()) { return this.centroCabina(k, out); },
    cerca(p) { return Math.hypot(p.pos.x - salida.x, p.pos.z - salida.z) < 5.5 && Math.abs(p.pos.y - salida.y) < 3; },
    huevo(game) { return game.levelRt && game.levelRt.items.find((it) => it.noria && !it.taken); },
    update(dt, game) {
      this.th = (this.th + OMEGA * dt) % (Math.PI * 2);
      giro.rotation.z = this.th;
      for (let k = 0; k < N; k++) centro(k, this.th, cabinas[k].g.position);
      const it = this.huevo(game);
      if (it) {
        this.centroCabina(HUEVO_EN, w);
        it.x = w.x + cos * HUEVO_U; it.y = w.y + SUELO * h + 0.92; it.z = w.z - sin * HUEVO_U; // sobre su soporte
      }
      const P = game.player;
      // si la misión termina o empieza el jefe en pleno viaje, el héroe baja a la plataforma (no se queda atrapado)
      if (this.rider >= 0 && (game.boss || game.state !== 'playing')) this.bajar(game);
      const an = this.anim;
      if (an) { // entrada o salida: un salto corto entre la plataforma y la cabina
        an.t = Math.min(1, an.t + dt / 0.6);
        const u = an.t * an.t * (3 - 2 * an.t);
        if (an.sale) w.copy(salida); else sitio(this.rider, this.th, w, P.cabina.x, P.cabina.z);
        P.pos.lerpVectors(an.desde, w, u); P.pos.y += Math.sin(Math.PI * an.t) * 0.9;
        P.vx = P.vy = P.vz = 0;
        if (an.t >= 1) { this.anim = null; if (an.sale) { this.rider = -1; P.cabina = null; P.noria = false; P.locked = false; P.grounded = true; game.chase.libre = false; } else P.cabina.fijo = false; }
      } else if (this.rider >= 0) {
        const c = P.cabina;
        sitio(this.rider, this.th, P.pos, c.x, c.z); P.pos.y += c.y;
        P.vx = P.vy = P.vz = 0;
      }
      if (this.rider >= 0) {
        P.grounded = !P.cabina || P.cabina.y <= 0.001;
        if (P.model) { P.model.root.position.copy(P.pos); P.model.root.rotation.y = P.facing; }
        this.camara(dt, game);
      } else if (!P.scripted && !P.driving) solidez(P, this.th, -1);
    },
    camara(dt, game) {
      const ch = game.chase;
      ch.libre = true; // las barras no acercan la cámara de golpe
      const c = game.player.cabina;
      if (ch.manualT < 1.5 || (c && Math.hypot(c.vx, c.vz) > 0.3)) return; // si el jugador la mueve o camina, no se gira sola (WASD no cambia de rumbo)
      this.camT -= dt;
      if (this.camT <= 0) {
        this.camT = 0.25;
        let mejor = this.camYaw, nota = despeje(this.camYaw, game.player, this.th, 6, this.rider) - 1.2;
        const fuera = Math.sign(Math.cos(cabinas[this.rider].a + this.th)) || 1;
        for (const d of ANGULOS) {
          const y = ry + d, v = despeje(y, game.player, this.th, 6, this.rider) + Math.abs(d) * 0.4 + (Math.sign(d) === fuera ? 0 : 0.3);
          if (v < nota) { nota = v; mejor = y; }
        }
        this.camYaw = mejor;
      }
      const k = 1 - Math.exp(-2.2 * dt), dif = Math.atan2(Math.sin(this.camYaw - ch.yaw), Math.cos(this.camYaw - ch.yaw));
      ch.yaw += dif * k; ch.pitch += (0.1 - ch.pitch) * k;
    },
    bajar(game) { // salida inmediata (fin de misión, jefe, reinicio)
      const P = game.player;
      this.rider = -1; this.anim = null; P.cabina = null; P.noria = false; P.locked = false; game.chase.libre = false;
      if (this.camAntes) game.chase.distTarget = this.camAntes;
      P.pos.copy(salida); P.pos.y += 0.05; P.vx = P.vy = P.vz = 0; P.support = null;
      if (P.model) P.model.root.position.copy(P.pos);
    },
    interact(game) { // E
      const P = game.player;
      if (this.anim) return true;
      if (this.rider >= 0) {
        if (Math.abs(angAbajo(this.rider, this.th)) > VENTANA * 1.4) { game.noriaAviso('🎡 Espera a llegar abajo para bajar'); return true; }
        P.cabina.fijo = true;
        this.anim = { t: 0, desde: P.pos.clone(), sale: true };
        if (this.camAntes) game.chase.distTarget = this.camAntes;
        return true;
      }
      if (!this.cerca(P) || P.locked || P.scripted || P.rescueT > 0) return false;
      const k = this.enEstacion();
      if (k < 0) { game.noriaAviso('🎡 Espera a que la cabina llegue abajo'); return true; }
      this.rider = k; P.noria = true; P.locked = true; P.support = null; P.fly = null;
      this.anim = { t: 0, desde: P.pos.clone(), sale: false };
      P.cabina = andar(k, P, k === HUEVO_EN ? -0.55 : 0); P.facing = Math.atan2(cos, -sin); // entra mirando hacia el huevo
      const ch = game.chase;
      this.camAntes = ch.distTarget; ch.distTarget = 6; this.camYaw = ry; this.camT = 0; ch.manualT = 9;
      return true;
    },
    rescatar(game) { // F
      if (this.rider < 0) return false;
      const it = this.huevo(game);
      if (it && this.rider === HUEVO_EN && !this.anim && this.alHuevo(game.player)) {
        if (game.guard && game.guard.blocked()) { game.noriaAviso('🛡️ Vence antes a los guardianes del huevo'); return true; }
        game.levelRt.collect(it);
      }
      return true;
    },
    // ¿está el héroe, dentro de la cabina del huevo, lo bastante cerca para cogerlo?
    alHuevo(P) { return this.rider === HUEVO_EN && !!P.cabina && Math.hypot(P.cabina.x - HUEVO_U, P.cabina.z) < 0.29 + P.R + 0.3; },
    prompt(game, KEY) {
      const P = game.player, it = this.huevo(game);
      if (this.rider >= 0) {
        if (it && this.rider === HUEVO_EN) {
          if (this.alHuevo(P)) return `${KEY('F', '🥚')} Rescatar huevo`;
          if (Math.abs(angAbajo(this.rider, this.th)) > VENTANA * 1.4) return '🥚 Acércate caminando al huevo';
        }
        if (Math.abs(angAbajo(this.rider, this.th)) <= VENTANA * 1.4) return `${KEY('E', '🎡')} Bajar de la noria`;
        return '🎡 Dando la vuelta…';
      }
      if (!this.cerca(P)) return null;
      const k = this.enEstacion();
      if (k < 0) return it ? '🎡 Fíjate en la cabina del huevo y súbete cuando llegue abajo' : '🎡 Espera a la siguiente cabina';
      return `${KEY('E', '🎡')} Subir a la noria${it && k === HUEVO_EN ? ' · ¡es la cabina del huevo!' : ''}`;
    },
  };
  sc.noria = N3;
  return N3;
}
