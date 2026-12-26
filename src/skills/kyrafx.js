/* ======================================================================
   KYRA — piezas visuales de sus poderes (solo dibujo): hielo, escarcha, raíces, flores, fuego y viento.
   Colores saturados en mezcla normal para que se vean sobre cielo claro y césped. Cada pieza vive en el
   vfx del juego y libera su memoria al terminar.
   ====================================================================== */
import * as THREE from 'three';
import { rnd, TAU } from './attack.js';
import { rayo, onda } from './picadofx.js';

export { rayo, onda };
export const HIELO = 0x1e7dff, TURQUESA = 0x00d8d0, VIOLETA = 0x8a3dff, FRIO = 0xe8faff;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const movil = () => typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
const cuantos = (n) => (movil() ? Math.ceil(n * 0.55) : n);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const suave = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

const plano = (color, opacity = 0.9, additive = false) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });

// añade un objeto al vfx y libera sus geometrías y materiales cuando desaparece
export function vivo(vfx, obj, life, tick) {
  obj.userData.temp = true;
  obj.traverse((o) => { o.frustumCulled = false; });
  return vfx.add(obj, life, (it, dt) => { tick(clamp01(it.t / life), it.t, dt, it); });
}

export function chispa(fx, p, v, col0, col1, life = 0.5, s = 0.12, grav = 0, drag = 1) {
  fx.spark.emit(p.x, p.y, p.z, v.x, v.y, v.z, life, s, s * 0.15, col0, col1, 1, 0, grav, drag);
}

export function lluvia(fx, c, n, { r = 1, h = 1, sube = 0, vel = 1, col = [FRIO, HIELO], s = 0.09, life = 0.7, grav = 1.2 } = {}) {
  for (let i = 0; i < cuantos(n); i++) {
    const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * r;
    chispa(fx, V(c.x + Math.cos(a) * d, c.y + rnd(0, h), c.z + Math.sin(a) * d), V(rnd(-vel, vel), sube + rnd(-vel, vel) * 0.4, rnd(-vel, vel)), col[0], col[i % col.length], rnd(life * 0.6, life), s, grav);
  }
}

/* media luna gruesa del corte: dos colores y filo frío, con volumen (dos hojas separadas) */
export function medialuna(vfx, p, facing, { y = 1, r = 2.6, arco = 140, vertical = false, color = HIELO, color2 = VIOLETA, life = 0.34 } = {}) {
  const g = new THREE.Group(), N = 40, a = (arco * Math.PI) / 180;
  const banda = (r0, r1, c0, c1, op, alto) => {
    const pos = [], col = [], A = new THREE.Color(c0), B = new THREE.Color(c1), C = new THREE.Color();
    const punto = (k) => {
      const u = -a / 2 + a * k, grosor = Math.sin(Math.PI * (0.08 + 0.92 * k));
      const R1 = r1, R0 = r1 - (r1 - r0) * grosor;
      return vertical
        ? [V(alto, Math.sin(-u) * R0, Math.cos(u) * R0), V(alto, Math.sin(-u) * R1, Math.cos(u) * R1)]
        : [V(Math.sin(u) * R0, alto, Math.cos(u) * R0), V(Math.sin(u) * R1, alto, Math.cos(u) * R1)];
    };
    for (let i = 0; i < N; i++) {
      const [a0, a1] = punto(i / N), [b0, b1] = punto((i + 1) / N);
      C.copy(A).lerp(B, i / N);
      for (const q of [a0, a1, b0, b0, a1, b1]) { pos.push(q.x, q.y, q.z); col.push(C.r, C.g, C.b); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const mat = plano(0xffffff, op); mat.vertexColors = true;
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 6; m.userData.op = op;
    g.add(m);
  };
  banda(r * 0.5, r, color2, color, 0.92, 0);
  banda(r * 0.66, r * 0.9, TURQUESA, TURQUESA, 0.75, 0.09);
  banda(r * 0.93, r * 1.04, FRIO, FRIO, 0.95, 0.04);
  g.position.set(p.x, p.y + y, p.z); g.rotation.y = facing + (vertical ? 0.42 : 0); // el corte vertical, algo ladeado para que se lea desde atrás
  return vivo(vfx, g, life, (k) => {
    for (const m of g.children) m.material.opacity = m.userData.op * (1 - k * k);
    g.scale.setScalar(0.86 + 0.24 * suave(k * 1.6));
  });
}

/* cristales que brotan del suelo y se hunden al terminar */
export function cristales(vfx, c, { n = 14, r0 = 0.2, r1 = 1.6, h = 0.9, life = 1, color = HIELO, suelo } = {}) {
  n = cuantos(n);
  const geo = new THREE.ConeGeometry(0.13, 1, 5); geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0xd8f6ff, emissive: color, emissiveIntensity: 0.75, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.92, flatShading: true });
  const inst = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(), C = new THREE.Color();
  const L = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + rnd(-0.25, 0.25), d = rnd(r0, r1), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
    inst.setColorAt(i, C.setHex([0xffffff, 0x9ae8ff, 0xc9a8ff][i % 3]));
    return { x, z, y: suelo ? suelo(x, z) : c.y, a, h: h * rnd(0.45, 1.15), d: rnd(0, 0.16), s: rnd(0.7, 1.3), t: rnd(0.2, 0.55) };
  });
  return vivo(vfx, inst, life, (k, t) => {
    L.forEach((q, i) => {
      const u = suave((t - q.d) / 0.16) * (1 - suave((k - 0.72) / 0.28));
      o.position.set(q.x, q.y - 0.02, q.z); o.rotation.set(Math.sin(q.a) * q.t, 0, -Math.cos(q.a) * q.t);
      o.scale.set(q.s * Math.max(u, 0.001), q.h * Math.max(u, 0.001), q.s * Math.max(u, 0.001)); o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
  });
}

/* cinta a ras de suelo que se va dibujando (grietas, raíces) */
function trazo(pts, w) {
  const pos = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    const w0 = w * (1 - (i / pts.length) * 0.75), w1 = w * (1 - ((i + 1) / pts.length) * 0.75);
    const p = [a.x + nx * w0, a.y, a.z + nz * w0], q = [a.x - nx * w0, a.y, a.z - nz * w0], r = [b.x + nx * w1, b.y, b.z + nz * w1], s = [b.x - nx * w1, b.y, b.z - nz * w1];
    pos.push(...p, ...q, ...r, ...r, ...q, ...s);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

export function grietasHielo(vfx, c, { n = 7, largo = 2.4, dir = 0, abanico = TAU, life = 1.1, w = 0.09, color = HIELO, suelo } = {}) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const a = dir + (abanico >= TAU ? (i / n) * TAU : -abanico / 2 + (abanico * i) / Math.max(1, n - 1)) + rnd(-0.18, 0.18), L = largo * rnd(0.6, 1.05);
    const pts = Array.from({ length: 8 }, (_, j) => {
      const u = (j / 7) * L, lado = j ? rnd(-0.16, 0.16) : 0, x = c.x + Math.sin(a) * u + Math.cos(a) * lado, z = c.z + Math.cos(a) * u - Math.sin(a) * lado;
      return V(x, (suelo ? suelo(x, z) : c.y) + 0.07, z);
    });
    for (const [ww, col, op, o] of [[w, color, 0.95, 5], [w * 0.38, FRIO, 0.95, 6]]) {
      const m = new THREE.Mesh(trazo(pts, ww), plano(col, op)); m.renderOrder = o; g.add(m);
    }
  }
  return vivo(vfx, g, life, (k) => {
    for (const m of g.children) {
      m.geometry.setDrawRange(0, Math.ceil(suave(k * 6) * 7) * 6);
      m.material.opacity = 0.95 * (1 - suave((k - 0.55) / 0.45));
    }
  });
}

/* escarcha sobre un enemigo ralentizado: cristales en las patas, aro azulado y nieve; no lo congela */
const HELADOS = new WeakMap();
export function escarcha(vfx, fx, t, dur) {
  const ya = HELADOS.get(t);
  if (ya && !ya.it.dead) { ya.hasta = ya.it.t + dur; return; }
  const alto = t.heavy ? (t.S ? t.S.height : 3) : 1.5, R = t.heavy ? alto * 0.28 : 0.42;
  const g = new THREE.Group(), geo = new THREE.OctahedronGeometry(1, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0xe4faff, emissive: 0x0a9ad8, emissiveIntensity: 0.8, roughness: 0.1, transparent: true, opacity: 0.9, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU, m = new THREE.Mesh(geo, mat);
    m.position.set(Math.cos(a) * R, rnd(0.08, alto * 0.35), Math.sin(a) * R);
    m.scale.set(0.055, rnd(0.11, 0.22), 0.055).multiplyScalar(t.heavy ? 1.9 : 1);
    m.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    g.add(m);
  }
  const aro = new THREE.Mesh(new THREE.RingGeometry(R * 0.7, R * 1.45, 28), plano(TURQUESA, 0.55));
  aro.rotation.x = -Math.PI / 2; aro.position.y = 0.06; g.add(aro);
  const E = { hasta: dur };
  g.position.copy(t.pos);
  E.it = vivo(vfx, g, 12, (k, tm, dt, it) => {
    const queda = E.hasta - tm;
    if (queda <= 0 || t.dead) { it.t = it.life; return; }
    g.position.copy(t.pos);
    const u = suave(tm / 0.18) * suave(queda / 0.5);
    for (const m of g.children) if (m !== aro) m.scale.y = Math.max(0.001, u) * (t.heavy ? 0.34 : 0.17);
    mat.opacity = 0.9 * u; aro.material.opacity = 0.55 * u;
    if (Math.random() < dt * 10) lluvia(fx, V(t.pos.x, t.pos.y + alto * 0.5, t.pos.z), 2, { r: R, h: alto * 0.4, vel: 0.3, s: 0.07, grav: 0.8 });
  });
  HELADOS.set(t, E);
}

/* anillo de hielo en volumen que gira (torbellino) */
export function anilloHielo(vfx, sigue, { r = 2.4, life = 0.55, expande = 0 } = {}) {
  const g = new THREE.Group();
  [[r, 0.1, HIELO, 0.12, 0.2], [r * 0.82, 0.07, TURQUESA, -0.2, -0.15], [r * 0.64, 0.055, VIOLETA, 0.24, 0.1]].forEach(([R, w, col, rx, rz], i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(R, w, 8, 56, TAU * 0.82), plano(col, 0.9));
    m.rotation.set(Math.PI / 2 + rx, rz, i * 2.1); m.userData.vel = (i % 2 ? -1 : 1) * (11 + i * 2); g.add(m);
  });
  const geo = new THREE.OctahedronGeometry(0.1, 0), mat = new THREE.MeshStandardMaterial({ color: 0xdff8ff, emissive: HIELO, emissiveIntensity: 0.8, roughness: 0.1, transparent: true });
  const esq = Array.from({ length: cuantos(20) }, (_, i) => { const m = new THREE.Mesh(geo, mat); m.userData = { a: rnd(0, TAU), r: r * rnd(0.6, 1.1), y: rnd(-0.6, 0.8), v: rnd(6, 11) }; m.scale.set(0.6, rnd(1, 2), 0.6); g.add(m); return m; });
  g.position.copy(sigue());
  return vivo(vfx, g, life, (k, t, dt) => {
    g.position.copy(sigue()); g.scale.setScalar(0.5 + 0.5 * suave(k * 3) + expande * suave(k));
    const op = 1 - suave((k - 0.65) / 0.35);
    for (const m of g.children) {
      if (m.userData.vel) { m.rotation.z += m.userData.vel * dt; m.material.opacity = 0.9 * op; continue; }
      const u = m.userData, a = u.a + t * u.v; m.position.set(Math.cos(a) * u.r, u.y, Math.sin(a) * u.r); m.rotation.set(a, a * 0.7, 0);
    }
    mat.opacity = op;
  });
}

/* cinta que une dos puntos en curva (raíces, enredaderas, plasma). `fijo` = crece y permanece */
export function liana(puntos, w, color, emissive = 0x000000) {
  const curva = new THREE.CatmullRomCurve3(puntos);
  const geo = new THREE.TubeGeometry(curva, puntos.length * 6, w, 6, false);
  const mat = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.55, roughness: 0.8, transparent: true });
  const m = new THREE.Mesh(geo, mat);
  m.userData.total = geo.index.count;
  m.userData.crece = (u) => geo.setDrawRange(0, Math.floor((m.userData.total * clamp01(u)) / 3) * 3);
  return m;
}

/* flor que se abre pétalo a pétalo */
export function flor(escala = 1, color = 0xff4fa8) {
  const g = new THREE.Group();
  const forma = new THREE.Shape(); forma.moveTo(0, 0); forma.quadraticCurveTo(0.55, 0.45, 0, 1); forma.quadraticCurveTo(-0.55, 0.45, 0, 0);
  const geo = new THREE.ShapeGeometry(forma, 8);
  const capas = [[6, color, 0, 1], [5, 0xffb4dc, 0.5, 0.66]].map(([n, col, giro, s]) => Array.from({ length: n }, (_, i) => {
    const eje = new THREE.Group(), m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, toneMapped: false }));
    eje.rotation.y = (i / n) * TAU + giro; m.scale.setScalar(s); eje.add(m); g.add(eje); return m;
  }));
  const centro = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd830, toneMapped: false, transparent: true }));
  g.add(centro);
  g.scale.setScalar(escala);
  g.userData.abre = (u, op = 1) => {
    u = suave(u);
    capas.forEach((c, j) => c.forEach((m) => { m.rotation.x = 0.08 + u * (j ? 0.95 : 1.35); m.material.opacity = op; }));
    centro.scale.setScalar(0.5 + 0.7 * u); centro.material.opacity = op;
  };
  g.userData.abre(0);
  return g;
}

/* estelas de viento curvas que giran hacia el centro (otoño) */
export function viento(vfx, c, { r = 7, n = 14, life = 0.9, colores = [0xff7a1a, 0xffc22a, 0xd8441a] } = {}) {
  const g = new THREE.Group();
  for (let i = 0; i < cuantos(n); i++) {
    const a0 = rnd(0, TAU), y = rnd(0.2, 2.4), R = r * rnd(0.55, 1);
    const pts = Array.from({ length: 9 }, (_, j) => { const u = j / 8, a = a0 + u * 2.4, d = R * (1 - 0.75 * u); return V(Math.cos(a) * d, y * (1 - 0.3 * u), Math.sin(a) * d); });
    const m = liana(pts, rnd(0.025, 0.055), colores[i % colores.length], colores[i % colores.length]);
    m.userData.d = rnd(0, 0.3); g.add(m);
  }
  g.position.copy(c);
  return vivo(vfx, g, life, (k, t) => {
    g.rotation.y = -t * 3.2;
    for (const m of g.children) { const u = clamp01((k - m.userData.d) / 0.6); m.userData.crece(u); m.material.opacity = 0.9 * (1 - suave((k - 0.7) / 0.3)); }
  });
}

/* corona de fuego: llamas en volumen en un aro que se expande */
export function coronaFuego(vfx, c, { r = 8, life = 0.9, n = 34, suelo } = {}) {
  const g = new THREE.Group();
  // lengua de fuego: panza abajo y punta que se retuerce
  const geo = new THREE.LatheGeometry([[0.02, 0], [0.24, 0.1], [0.3, 0.24], [0.22, 0.44], [0.12, 0.66], [0.05, 0.84], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
  { const P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); P.setX(i, P.getX(i) + Math.sin(y * 7) * 0.13 * y); P.setZ(i, P.getZ(i) * 0.75 + Math.cos(y * 6) * 0.09 * y); } }
  const mats = [plano(0xff3d00, 0.85), plano(0xff9a00, 0.9), plano(0xffd84a, 0.9, true)];
  const L = Array.from({ length: cuantos(n) }, (_, i) => { const m = new THREE.Mesh(geo, mats[i % 3]); g.add(m); return { m, a: (i / cuantos(n)) * TAU + rnd(-0.08, 0.08), h: rnd(0.8, 2.2), f: rnd(0, TAU) }; });
  return vivo(vfx, g, life, (k, t) => {
    const R = 0.5 + (r - 0.5) * (1 - (1 - k) * (1 - k));
    for (const q of L) {
      const x = c.x + Math.cos(q.a) * R, z = c.z + Math.sin(q.a) * R, l = 1 + 0.3 * Math.sin(t * 22 + q.f), h = q.h * l * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.88));
      q.m.position.set(x, suelo ? suelo(x, z) : c.y, z); q.m.scale.set(1 - k * 0.4, Math.max(0.001, h), 1 - k * 0.4);
      q.m.rotation.set(Math.sin(q.a) * 0.35, t * 4 + q.f, -Math.cos(q.a) * 0.35);
    }
    mats[0].opacity = 0.85 * (1 - k * k); mats[1].opacity = mats[2].opacity = 0.9 * (1 - k * k);
  });
}
