/* DISCO DE COMBATE de Ámbar — corona de cuchillas doradas en espiral, cuerpo de placas de grafito y núcleo rojo.
   Cada parte es un nodo propio con su giro: cuchillas, cuerpo (en sentido contrario), dos anillos de energía,
   núcleo que late, onda expansiva y estelas. Las piezas de cada nodo se funden por material (pocas llamadas de
   dibujo). Disco en el plano XY, cara hacia +Z, radio exterior ≈ 0,53 antes de escalar. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const polar = (r, a) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);

let G = null; // geometrías y materiales: se hacen una vez y los comparten todos los discos

function extruir(pts, depth, bevel) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  return g;
}
// CUCHILLA: nace en el cuerpo, se curva en espiral y termina en punta. Sección de rombo (filos agudos y nervio
// central) con malla fina a lo largo: reflejos continuos, sin caras planas. La punta se adelanta en profundidad.
function cuchilla(escala, depth, ancho = 1, dientes = true) {
  const N = 40;
  const ext = (u) => (0.312 + 0.218 * u ** 1.25 - (dientes ? 0.03 * Math.max(0, 1 - Math.abs(u - 0.42) / 0.07) + 0.026 * Math.max(0, 1 - Math.abs(u - 0.68) / 0.06) : 0)) * escala;
  const int = (u) => (0.53 - (0.53 - (0.27 + 0.258 * u ** 2.3)) * ancho) * escala;
  const alza = (r) => Math.max(0, r - 0.29) ** 2 * 1.35;
  const punto = (r, u, z) => V(Math.cos(u * 1.36) * r, Math.sin(u * 1.36) * r, alza(r) + z);
  const fila = (u, v, cara) => { // v: 0 borde interior · 1 borde exterior
    const r = int(u) + (ext(u) - int(u)) * v;
    const grueso = v === 0 || v === 1 ? 0.0015 : depth * (v === 0.55 ? 1 : 0.55) * (1 - 0.75 * u ** 3);
    return punto(r, u, cara * grueso);
  };
  const pos = [], idx = [];
  const tira = (a, b, vuelta) => {
    const n0 = pos.length / 3;
    for (let i = 0; i <= N; i++) { const u = i / N; for (const q of [a(u), b(u)]) pos.push(q.x, q.y, q.z); }
    for (let i = 0; i < N; i++) { const n = n0 + i * 2; if (vuelta) idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); else idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  };
  const V_ = [0, 0.3, 0.55, 1];
  for (const cara of [1, -1]) for (let k = 0; k < 3; k++) tira((u) => fila(u, V_[k], cara), (u) => fila(u, V_[k + 1], cara), cara > 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals(); // cada tira tiene sus vértices: el nervio y los filos quedan marcados
  return { g, filo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => { const u = i / 15; return punto(ext(u), u, 0); })), 32, 0.0042 * escala, 4) };
}
// PLACA del cuerpo: escama en espiral
function placa(r0, r1, a, sesgo, depth) {
  const pts = [];
  for (let i = 0; i <= 5; i++) pts.push(polar(r0, (i / 5) * a));
  for (let i = 5; i >= 0; i--) pts.push(polar(r1 - 0.018 * (i / 5), (i / 5) * a + sesgo));
  return extruir(pts, depth, 0.007);
}
const arco = (r, tubo, largo, ang, z) => { const g = new THREE.TorusGeometry(r, tubo, 5, Math.max(6, Math.round(largo * 14)), largo); g.rotateZ(ang); g.translate(0, 0, z); return g; };
// estela curva que se desvanece hacia la cola
function estela(r, ancho, largo, ang, color, k, z) {
  const N = 30, pos = [], col = [], idx = [], c = new THREE.Color(color).multiplyScalar(k);
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = ang + t * largo, w = ancho * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.05)), rr = r + 0.045 * t;
    pos.push(Math.cos(a) * (rr - w), Math.sin(a) * (rr - w), z, Math.cos(a) * rr, Math.sin(a) * rr, z);
    for (let j = 0; j < 2; j++) col.push(c.r * t * t, c.g * t * t, c.b * t * t);
    if (i < N) { const n = i * 2; idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function crear() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const luz = (color, k, extra = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false, ...extra });
  const M = {
    oro: std({ color: 0xffd044, metalness: 0.9, roughness: 0.2, emissive: 0x8a5600, emissiveIntensity: 0.62 }),
    oroHondo: std({ color: 0xe09a14, metalness: 0.94, roughness: 0.32, emissive: 0x4a2400, emissiveIntensity: 0.5 }),
    filo: luz(0xffd650, 1.5),
    grafito: std({ color: 0x25252b, metalness: 0.88, roughness: 0.34, emissive: 0x240404 }),
    negro: std({ color: 0x0c0c10, metalness: 0.8, roughness: 0.5, emissive: 0x1a0203 }),
    acero: std({ color: 0x55565e, metalness: 0.95, roughness: 0.28 }),
    rojo: luz(0xff1c10, 2.2),
    brasa: luz(0xc80a08, 1.3),
    blanco: luz(0xffc4a8, 2.2),
    onda: luz(0xff2a14, 1.8, { transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    estela: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  };
  const nodos = {};
  const pon = (nodo, mat, geo, { z = 0, rz = 0, ry = 0 } = {}) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    if (z) g.translate(0, 0, z);
    const n = nodos[nodo] || (nodos[nodo] = {});
    (n[mat] || (n[mat] = [])).push(g);
  };
  // CUCHILLAS: 6 grandes delante, 6 detrás (más hondas) y 6 espolones cortos
  const grande = cuchilla(1, 0.022), media = cuchilla(0.93, 0.016, 0.8), nervio = cuchilla(0.955, 0.032, 0.3, false), espolon = cuchilla(0.82, 0.014, 0.7, false);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    pon('blades', 'oro', grande.g, { rz: a, z: 0.022 });
    pon('blades', 'oroHondo', nervio.g, { rz: a + 0.02, z: 0.026 });
    pon('blades', 'filo', grande.filo, { rz: a, z: 0.022 });
    pon('blades', 'oroHondo', media.g, { rz: a + TAU / 12, z: -0.034 });
    pon('blades', 'filo', media.filo, { rz: a + TAU / 12, z: -0.034 });
    pon('blades', 'oro', espolon.g, { rz: a + 0.36, z: -0.006 });
  }
  // CUERPO: aro torneado, dos coronas de escamas, pernos y líneas de energía
  const perfil = [[0.17, -0.028], [0.25, -0.05], [0.31, -0.03], [0.325, 0], [0.31, 0.03], [0.25, 0.05], [0.17, 0.028]].map(([x, y]) => new THREE.Vector2(x, y));
  const aro = new THREE.LatheGeometry(perfil, 40); aro.rotateX(Math.PI / 2);
  pon('body', 'negro', aro);
  for (const s of [1, -1]) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      pon('body', i % 2 ? 'grafito' : 'negro', placa(0.232, 0.338, 0.4, 0.3, 0.018), { rz: a, z: s * (0.046 + (i % 2) * 0.007) });
      if (i % 2 === 0) pon('body', 'rojo', arco(0.262, 0.0035, 0.26, a + 0.08, 0), { z: s * 0.062 });
    }
    for (let i = 0; i < 10; i++) pon('body', 'grafito', placa(0.18, 0.232, 0.5, 0.16, 0.014), { rz: (i / 10) * TAU + 0.2, z: s * 0.052 });
    for (let i = 0; i < 14; i++) { const p = polar(0.3, (i / 14) * TAU + 0.26); const g = new THREE.SphereGeometry(0.0085, 6, 4); g.translate(p.x, p.y, 0); pon('body', 'oro', g, { z: s * 0.062 }); }
    pon('body', 'acero', arco(0.176, 0.011, TAU, 0, 0), { z: s * 0.046 });
  }
  // NÚCLEO (fijo): cúpula oscura, anillos concéntricos, marcas y el corazón incandescente, en las dos caras
  const cupula = new THREE.LatheGeometry([[0.001, 0.07], [0.05, 0.064], [0.11, 0.05], [0.17, 0.03]].map(([x, y]) => new THREE.Vector2(x, y)), 32); cupula.rotateX(Math.PI / 2);
  const corazon = new THREE.SphereGeometry(0.038, 16, 10), chispa = new THREE.SphereGeometry(0.019, 10, 8);
  for (const s of [1, -1]) {
    pon('core', 'negro', cupula, { ry: s < 0 ? Math.PI : 0 });
    for (const [r, t, z] of [[0.052, 0.006, 0.07], [0.086, 0.0038, 0.062], [0.146, 0.0042, 0.046]]) pon('core', 'rojo', arco(r, t, TAU, 0, 0), { z: s * z });
    for (let i = 0; i < 8; i++) { const g = new THREE.BoxGeometry(0.05, 0.006, 0.004); g.translate(0.11, 0, 0); pon('core', i % 2 ? 'brasa' : 'rojo', g, { rz: (i / 8) * TAU, z: s * 0.056 }); }
    pon('heart', 'rojo', corazon, { z: s * 0.064 });
    pon('heart', 'blanco', chispa, { z: s * 0.094 });
    // ANILLOS DE ENERGÍA independientes
    for (let i = 0; i < 3; i++) pon('ringA', 'rojo', arco(0.11, 0.0055, 1.35, (i / 3) * TAU, 0), { z: s * 0.074 });
    for (let i = 0; i < 5; i++) pon('ringB', 'brasa', arco(0.166, 0.008, 0.82, (i / 5) * TAU, 0), { z: s * 0.064 });
    for (let i = 0; i < 5; i++) { const g = new THREE.BoxGeometry(0.026, 0.02, 0.014); g.translate(0.166, 0, 0); pon('ringB', 'acero', g, { rz: (i / 5) * TAU + 1.0, z: s * 0.064 }); }
  }
  pon('wave', 'onda', new THREE.RingGeometry(0.34, 0.37, 48));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    pon('blur', 'estela', estela(0.52, 0.026, 1.7, a, 0xff1a0a, 2.2, 0.03));
    pon('blur', 'estela', estela(0.47, 0.014, 1.3, a + 0.9, 0xffc030, 1.7, -0.02));
  }
  const piezas = {};
  for (const [n, mats] of Object.entries(nodos)) piezas[n] = Object.entries(mats).map(([mat, lista]) => {
    if (mat !== 'estela') for (const g of lista) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    return { geo: mergeGeometries(lista, false), mat: M[mat] };
  });
  return { M, piezas };
}

// monta un disco dentro de `raiz` (cada llamada tiene sus materiales animados: los dos discos laten por separado)
export function montarDisco(raiz, halo) {
  G = G || crear();
  const onda = G.M.onda.clone(), rastro = G.M.estela.clone();
  for (const [nombre, lista] of Object.entries(G.piezas)) {
    const nodo = new THREE.Group(); nodo.name = `d_${nombre}`;
    for (const { geo, mat } of lista) {
      const m = new THREE.Mesh(geo, mat === G.M.onda ? onda : mat === G.M.estela ? rastro : mat);
      m.userData.arma = true; // no es un efecto: el disco en vuelo no lo oculta
      nodo.add(m);
    }
    raiz.add(nodo);
  }
  for (const s of [1, -1]) { // resplandor contenido del núcleo (no tapa los anillos)
    const b = halo(); b.name = s > 0 ? 'd_halo' : 'd_halo2'; b.position.set(0, 0, s * 0.11); raiz.add(b);
  }
}

const CACHE = new WeakMap();
/* ANIMACIÓN. poder: 0 = en reposo (núcleo latiendo, anillos lentos, cuchillas quietas) · 1 = lanzado a toda potencia */
export function animaDisco(raiz, t, dt, poder = 0) {
  let n = CACHE.get(raiz);
  if (!n) {
    const q = (x) => raiz.getObjectByName(x);
    n = { blades: q('d_blades'), body: q('d_body'), ringA: q('d_ringA'), ringB: q('d_ringB'), heart: q('d_heart'), wave: q('d_wave'), blur: q('d_blur'), halo: q('d_halo'), halo2: q('d_halo2'), p: 0 };
    if (!n.blades) return;
    CACHE.set(raiz, n);
  }
  // acelera deprisa al activarse y frena poco a poco
  n.p += (poder - n.p) * (1 - Math.exp(-(poder > n.p ? 12 : 4) * dt));
  const p = n.p, late = 0.5 + 0.5 * Math.sin(t * (5 + 9 * p));
  n.blades.rotation.z += dt * 19 * p;
  n.body.rotation.z -= dt * (0.25 * p + 8.5 * p);
  n.ringA.rotation.z += dt * (1.3 + 13 * p);
  n.ringB.rotation.z -= dt * (0.8 + 10 * p);
  n.heart.scale.setScalar(1 + 0.12 * late + 0.2 * p);
  const k = (t * (0.7 + 1.3 * p)) % 1;
  n.wave.scale.setScalar(0.45 + 1.35 * k);
  n.wave.children[0].material.opacity = (0.04 + 0.6 * p) * (1 - k);
  n.blur.rotation.z += dt * 24 * p;
  n.blur.children[0].material.opacity = 0.1 + 0.85 * p;
  for (const h of [n.halo, n.halo2]) { h.scale.setScalar(0.2 + 0.05 * late + 0.14 * p); h.material.opacity = 0.42 + 0.2 * late + 0.25 * p; }
}
