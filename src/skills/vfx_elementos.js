/* ======================================================================
   EFECTOS ELEMENTALES DE LOS SIETE HÉROES (todos menos Jaglion)
   Capa SOLO VISUAL sobre los ataques de arma: el combate (etapas, golpes,
   daño, proyectiles, recarga) es el de siempre. Se sustituyen los anillos,
   esferas, conos y medias lunas planas por:
     KAIRO magma · KYRA hielo y aurora · DONA roca y sismo · BADA arena
     VOYA éter · NILO agua · ÁMBAR viento y rayo
   ====================================================================== */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { texturas, hojas, astillas, particulas, estela, tajoArco, corte, fogonazo, grietas, lamina, MOVIL, sat, out3 } from './vfx_obsidiana.js';
import { R as REMATES } from './remates.js';
import { rnd, TAU } from './attack.js';
import { lerp, V } from './base.js';
import { terrainH } from '../terrain.js';
import { espejismo } from '../mirage.js';

const ARRIBA = V(0, 1, 0);
const n_ = (n) => (MOVIL ? Math.ceil(n * 0.6) : n);
const suelo = (p, x, z) => (p.floorY ? p.floorY(x, z, p.pos.y + 0.8) : terrainH(x, z));

/* ---------- paletas y materia de cada elemento ---------- */
const E = {
  kairo: { pal: { o: [0.03, 0.004, 0.0], m: [0.50, 0.07, 0.0], a: [1.0, 0.35, 0.02], f: [1.0, 0.62, 0.06], f2: [0.80, 0.05, 0.0], b: [1.0, 0.95, 0.70] }, chispa: 0xff9020, humo: 0x2a1d18, solido: 'roca', mat: { color: 0x1c1210, rugoso: 0.75, metal: 0.15, borde: [0.6, 0.12, 0.0], veta: [1.0, 0.30, 0.02], fuerza: 3.2 } },
  kyra: { pal: { o: [0.01, 0.08, 0.20], m: [0.10, 0.42, 0.75], a: [0.40, 0.85, 1.0], f: [0.65, 0.95, 1.0], f2: [0.45, 0.20, 0.90], b: [1.0, 1.0, 1.0] }, chispa: 0xcff4ff, humo: 0xbfe0f0, solido: 'hielo', mat: { color: 0x4a9fe0, rugoso: 0.06, metal: 0.35, borde: [0.20, 0.55, 1.0], veta: [0.45, 0.80, 1.0], fuerza: 0.6, alfa: 0.78 } },
  lira: { pal: { o: [0.035, 0.02, 0.006], m: [0.24, 0.14, 0.04], a: [0.30, 0.80, 0.30], f: [0.70, 0.95, 0.30], f2: [0.40, 0.24, 0.06], b: [1.0, 0.97, 0.80] }, chispa: 0xc8e860, humo: 0x8a6e50, solido: 'roca', mat: { color: 0x6b4a2e, rugoso: 0.92, metal: 0.02, borde: [0.10, 0.22, 0.05], veta: [0.20, 0.85, 0.35], fuerza: 0.9 } },
  // Bada — ESPEJISMO CREPUSCULAR: cobre rosado, rosa empolvado, amatista, champán y ciruela (colores de su pelaje y su traje)
  halley: { pal: { o: [0.10, 0.02, 0.14], m: [0.36, 0.13, 0.62], a: [0.96, 0.46, 0.46], f: [1.0, 0.84, 0.70], f2: [0.82, 0.34, 0.58], b: [1.0, 0.95, 0.88] }, chispa: 0xf4a6b4, humo: 0xc090b8, solido: 'hielo', mat: { color: 0x7a34a8, rugoso: 0.1, metal: 0.35, borde: [0.95, 0.45, 0.55], veta: [1.0, 0.78, 0.68], fuerza: 1.3, alfa: 0.85 } },
  voya: { pal: { o: [0.01, 0.01, 0.09], m: [0.10, 0.14, 0.62], a: [0.35, 0.60, 1.0], f: [1.0, 0.82, 0.42], f2: [0.55, 0.25, 1.0], b: [1.0, 0.97, 0.92] }, chispa: 0xa8c8ff, humo: 0x3a3a80, solido: 'hoja', mat: { color: 0x141a40, rugoso: 0.1, metal: 0.6, borde: [0.3, 0.5, 1.0], veta: [1.0, 0.8, 0.4], fuerza: 2.0 } },
  nilo: { pal: { o: [0.0, 0.07, 0.18], m: [0.02, 0.36, 0.66], a: [0.35, 0.85, 1.0], f: [0.85, 0.98, 1.0], f2: [0.05, 0.45, 0.90], b: [1.0, 1.0, 1.0] }, chispa: 0xbfeaff, humo: 0xd8f2ff, solido: null },
  ambar: { pal: { o: [0.02, 0.12, 0.22], m: [0.06, 0.42, 0.62], a: [0.35, 0.95, 1.0], f: [1.0, 0.70, 0.06], f2: [0.10, 0.60, 0.95], b: [1.0, 0.98, 0.90] }, chispa: 0xffe070, humo: 0xe8f4ff, solido: null },
};

// estela de los discos de Ámbar: viento dorado y anaranjado (solo ellos; el resto de sus efectos no cambia)
E.ambarDisco = { ...E.ambar, pal: { o: [0.20, 0.07, 0.0], m: [0.80, 0.36, 0.02], a: [1.0, 0.66, 0.08], f: [1.0, 0.90, 0.45], f2: [1.0, 0.45, 0.02], b: [1.0, 0.97, 0.85] }, chispa: 0xffc030, humo: 0xffe2a8 };

const AURORA = { o: [0.0, 0.08, 0.10], m: [0.0, 0.35, 0.40], a: [0.02, 0.85, 0.45], f: [0.10, 0.45, 1.0], f2: [0.55, 0.10, 0.90], b: [0.35, 0.90, 0.75] };

/* ---------- ROCA tallada: esfera densa con relieve y caras fracturadas ---------- */
function azar(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
function rocaGeo(seed, detalle) {
  const r = azar(seed);
  const planos = Array.from({ length: 9 }, () => ({ n: V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(), d: 0.30 + r() * 0.16 }));
  const ondas = Array.from({ length: 7 }, (_, i) => ({ n: V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(), f: 6 + i * 4.5, a: 0.07 / (1 + i * 0.6), o: r() * 6 }));
  let g = new THREE.IcosahedronGeometry(0.5, detalle);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g);
  const at = g.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    for (const q of planos) { const d = v.dot(q.n) - q.d; if (d > 0) v.addScaledVector(q.n, -d * 0.92); }
    let k = 1; for (const w of ondas) k += w.a * (1 - 2 * Math.abs(Math.sin(v.dot(w.n) * w.f + w.o)));
    v.multiplyScalar(k);
    at.setXYZ(i, v.x, v.y * 0.82, v.z);
  }
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(new Float32Array(at.count), 1));
  g.computeVertexNormals();
  return g;
}
/* ---------- HIELO: racimo de cristales irregulares con punta asimétrica (base en z = 0, crece hacia +Z) ---------- */
function hieloGeo(seed) {
  const r = azar(seed), pos = [], edge = [];
  const prisma = (largo, radio, inc, giro, base) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(inc * Math.sin(giro), inc * Math.cos(giro), 0));
    const lados = 6, fases = Array.from({ length: lados }, () => 0.75 + r() * 0.5), punta = V((r() - 0.5) * radio, (r() - 0.5) * radio, largo);
    const anillos = [[0, 0.9], [largo * 0.34, 1.12], [largo * 0.62, 0.86], [largo * 0.8, 0.62]];
    const V3 = (z, k, j) => { const a = (j / lados) * TAU + z * 0.6, m = radio * k * fases[j % lados]; return V(Math.cos(a) * m, Math.sin(a) * m, z).applyQuaternion(q).add(base); };
    const tri = (a, b, c, e) => { for (const [p, ed] of [[a, e[0]], [b, e[1]], [c, e[2]]]) { pos.push(p.x, p.y, p.z); edge.push(ed); } };
    for (let i = 0; i < anillos.length - 1; i++) for (let j = 0; j < lados; j++) {
      const a = V3(anillos[i][0], anillos[i][1], j), b = V3(anillos[i][0], anillos[i][1], j + 1), c = V3(anillos[i + 1][0], anillos[i + 1][1], j), d = V3(anillos[i + 1][0], anillos[i + 1][1], j + 1);
      tri(a, b, c, [0.9, 0.2, 0.9]); tri(b, d, c, [0.2, 0.9, 0.9]);
    }
    const tip = punta.clone().applyQuaternion(q).add(base), u = anillos[anillos.length - 1];
    for (let j = 0; j < lados; j++) tri(V3(u[0], u[1], j), V3(u[0], u[1], j + 1), tip, [0.9, 0.3, 1]);
  };
  prisma(1, 0.13, 0.05, r() * 6, V(0, 0, 0));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + r(); prisma(0.32 + r() * 0.36, 0.055 + r() * 0.035, 0.35 + r() * 0.45, a, V(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  g.setIndex([...Array(pos.length / 3).keys()]);
  g.computeVertexNormals();
  return g;
}
let GEOS = null;
function geos() {
  if (GEOS) return GEOS;
  return (GEOS = {
    roca: [1, 2, 3].map((s) => rocaGeo(s, MOVIL ? 6 : 10)),
    guijarro: [4, 5, 6].map((s) => rocaGeo(s, 3)),
    hielo: [1, 2, 3].map(hieloGeo),
    hoja: null, // las hojas talladas de vfx_obsidiana
  });
}

/* ---------- material con relieve de color, borde luminoso, vetas y disolución ---------- */
const MATS = {};
function material(sk, hero) {
  const { ruido } = texturas(sk.g.renderer), d = E[hero].mat;
  if (MATS[hero] && MATS[hero].userData.ruido === ruido) return MATS[hero];
  const m = new THREE.MeshStandardMaterial({ color: d.color, roughness: d.rugoso, metalness: d.metal, envMapIntensity: 1.8, transparent: !!d.alfa, opacity: d.alfa || 1 });
  m.userData.ruido = ruido;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRuido: { value: ruido }, uBorde: { value: new THREE.Vector3(...d.borde) }, uVeta: { value: new THREE.Vector3(...d.veta) }, uFuerza: { value: d.fuerza } });
    sh.vertexShader = 'attribute float aEdge; attribute vec2 aFx; varying float vEdge; varying vec2 vFx; varying vec3 vObj;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vEdge = aEdge; vFx = aFx; vObj = position;');
    sh.fragmentShader = 'uniform sampler2D uRuido; uniform vec3 uBorde, uVeta; uniform float uFuerza; varying float vEdge; varying vec2 vFx; varying vec3 vObj;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec4 nz = texture2D(uRuido, vObj.xy*1.7 + vObj.z*vec2(0.9, 1.3));
      float mm = nz.r*0.8 + fract(vObj.z*0.37 + vObj.x*0.53)*0.2;
      if (mm < vFx.x*1.05) discard;
      float quema = smoothstep(0.09, 0.0, mm - vFx.x*1.05) * step(0.005, vFx.x);
      float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.4);
      vec4 nv = texture2D(uRuido, vObj.yz*1.3 + vObj.x*vec2(1.1, 0.7) + 0.21);
      float veta = smoothstep(0.085, 0.0, nv.b);
      diffuseColor.rgb *= 0.45 + nz.g*0.75 + nv.a*0.5;
      totalEmissiveRadiance += uBorde*(fr*0.8 + smoothstep(0.82, 1.0, vEdge)*0.35) + uVeta*veta*uFuerza*(0.35 + vFx.y) + uBorde*quema*4.0;`);
  };
  m.customProgramCacheKey = () => 'elemento-solido';
  MATS[hero] = m;
  return m;
}

/* ---------- ayudantes ---------- */
// lo que necesitan los efectos: el juego, el héroe y el sistema de efectos REAL (no el filtrado)
const real = (v) => v.real || v;
const base = (sk) => ({ g: sk.g, p: sk.p, vfx: real(sk.vfx), get fwd() { return sk.fwd; } });
function materia(S) {
  let M = S.g.__materia;
  if (!M || !M.vivo() || M.de !== S.vfx) { M = S.g.__materia = particulas(S, 5); M.de = S.vfx; }
  return M;
}
function fragmentos(S, hero, at, dir, n, o = {}) {
  const tipo = E[hero].solido;
  if (!tipo) return;
  const G = geos();
  astillas(S, at, dir, n, { ...o, mat: material(S, hero), geos: tipo === 'roca' ? G.guijarro : tipo === 'hielo' ? G.hielo : null });
}
function solidos(S, hero, n, life, iniciar, paso) {
  const tipo = E[hero].solido, G = geos();
  hojas(S, n_(n), life, iniciar, paso, { mat: material(S, hero), geos: tipo === 'hoja' ? null : G[tipo] });
}
const rv = (v) => V(rnd(-v, v), rnd(-v, v), rnd(-v, v));
function humos(S, hero, at, n, { radio = 0.4, v = 1.6, tam = 0.7, alfa = 0.6, life = 0.7, color } = {}) {
  const M = materia(S);
  for (let i = 0; i < n_(n); i++) { const a = rnd(0, TAU), r = rnd(0, radio); M.humo(V(at.x + Math.sin(a) * r, at.y + tam * 0.22 + rnd(0, 0.3), at.z + Math.cos(a) * r), V(Math.sin(a) * rnd(0.2, v), rnd(0.1, 0.9), Math.cos(a) * rnd(0.2, v)), { tam: tam * rnd(0.6, 1.3), life: life * rnd(0.7, 1.3), color: color || E[hero].humo, alfa }); }
}
function chispas(S, hero, at, n, { v = 6, grav = 9, sube = 1, tam = 0.06, life = 0.4, color } = {}) {
  const M = materia(S);
  for (let i = 0; i < n_(n); i++) M.chispa(at, V(rnd(-1, 1), rnd(-0.2, sube), rnd(-1, 1)).normalize().multiplyScalar(rnd(v * 0.4, v * 1.2)), { color: color || E[hero].chispa, tam: tam * rnd(0.6, 1.5), life: life * rnd(0.6, 1.4), grav });
}
function llamas(S, at, n, { radio = 0.4, v = 1, tam = 0.7, life = 0.45, sube = 2.5, color = 0xff5a0a } = {}) {
  const M = materia(S);
  for (let i = 0; i < n_(n); i++) { const a = rnd(0, TAU), r = rnd(0, radio); M.fuego(V(at.x + Math.cos(a) * r, at.y + rnd(0, 0.3), at.z + Math.sin(a) * r), V(Math.cos(a) * rnd(0, v), rnd(0.3, sube), Math.sin(a) * rnd(0, v)), { tam: tam * rnd(0.6, 1.3), life: life * rnd(0.7, 1.3), color: i % 3 ? color : 0xffa81e, alfa: 0.85 }); }
}
// temporizador ligado a los efectos (se cancela si se cambia de mundo)
function luego(S, secs, fn) { let hecho = false; S.vfx.add(new THREE.Group(), secs + 0.05, (it) => { if (!hecho && it.t >= secs) { hecho = true; fn(); } }); }
function durante(S, secs, fn) { S.vfx.add(new THREE.Group(), secs, (it, dt) => fn(it.t, dt)); }

/* ---------- formas de cinta: hélice, arco, rayo, chorro ---------- */
function helice(S, hero, c, { r0 = 1, r1 = 1, h0 = 0, h1 = 2, vueltas = 1.2, fase = 0, ancho = 0.4, barrido = 0.25, resto = 0.3, retraso = 0, cuerpo = true } = {}) {
  tajoArco(S, (s, p, w) => {
    const a = fase + s * vueltas * TAU, r = lerp(r0, r1, s);
    p.set(c.x + Math.cos(a) * r, c.y + lerp(h0, h1, s), c.z + Math.sin(a) * r);
    w.set(Math.cos(a) * 0.35, 0.94, Math.sin(a) * 0.35);
  }, { pal: E[hero].pal, grosor: ancho, barrido, resto, retraso, cuerpo });
}
function chorro(S, hero, a, b, { curva = V(0, 0, 0), ancho = 0.35, barrido = 0.14, resto = 0.2, retraso = 0, onda = 0, fase = 0 } = {}) {
  const d = b.clone().sub(a), lado = d.clone().cross(ARRIBA).normalize();
  tajoArco(S, (s, p, w) => {
    const k = Math.sin(Math.PI * s), o = Math.sin(s * 9 + fase) * onda * k;
    p.copy(a).addScaledVector(d, s).addScaledVector(curva, k).addScaledVector(lado, o);
    w.copy(lado).multiplyScalar(0.6); w.y = 0.8;
  }, { pal: E[hero].pal, grosor: ancho, barrido, resto, retraso });
}
function rayo(S, hero, a, b, { ancho = 0.16, salto = 0.5, life = 0.16, retraso = 0, ramas = 2 } = {}) {
  const N = 11, pts = Array.from({ length: N }, (_, i) => a.clone().lerp(b, i / (N - 1)).add(i && i < N - 1 ? rv(salto) : V(0, 0, 0)));
  const lado = b.clone().sub(a).cross(V(0.3, 0.2, 1)).normalize();
  tajoArco(S, (s, p, w) => { const x = sat(s) * (N - 1), i = Math.min(N - 2, x | 0); p.lerpVectors(pts[i], pts[i + 1], x - i); w.copy(lado); }, { pal: E[hero].pal, grosor: ancho, barrido: 0.04, resto: life, retraso, cuerpo: false });
  for (let i = 0; i < ramas; i++) { const q = pts[2 + ((Math.random() * (N - 4)) | 0)]; rayo(S, hero, q, q.clone().add(rv(1.1)), { ancho: ancho * 0.55, salto: salto * 0.4, life: life * 0.7, retraso, ramas: 0 }); }
}

// anillo abierto de agua o viento, perpendicular al vuelo (se ve de frente)
function remolino(S, hero, c, dir, fase) {
  const o = c.clone(), u = dir.clone().cross(ARRIBA).normalize(), w0 = u.clone().cross(dir).normalize(), eje = dir.clone();
  tajoArco(S, (s, p, w) => {
    const a = fase + s * 4.6, r = 0.45 + s * 0.4;
    p.copy(o).addScaledVector(u, Math.cos(a) * r).addScaledVector(w0, Math.sin(a) * r).addScaledVector(eje, -s * 0.3);
    w.set(0, 0, 0).addScaledVector(u, Math.cos(a)).addScaledVector(w0, Math.sin(a));
  }, { pal: E[hero].pal, grosor: 0.55, barrido: 0.06, resto: 0.24 });
}

/* ---------- TAJO del arma (sustituye a las medias lunas planas) ---------- */
function tajo(sk, hero, y, { r = 3, arc = 120, vertical = false } = {}) {
  const S = base(sk), p = sk.p, f = p.facing, x0 = p.pos.x, z0 = p.pos.z, y0 = y, sentido = sk.step === 1 ? -1 : 1;
  const radio = r * 0.82, mitad = (Math.min(359, arc) / 2) * (Math.PI / 180), completo = arc >= 300;
  const fx = Math.sin(f), fz = Math.cos(f), lx = Math.cos(f), lz = -Math.sin(f);
  const forma = (rad, baja) => vertical
    ? (s, pt, w) => { const a = lerp(2.3, -0.55, s), av = Math.cos(a) * rad, al = Math.sin(a) * rad * 0.8, l = lerp(-0.9, 0.55, s); pt.set(x0 + fx * av + lx * l, y0 + al - baja, z0 + fz * av + lz * l); w.set(lx * 0.7 + fx * Math.cos(a) * 0.5, Math.sin(a) * 0.5, lz * 0.7 + fz * Math.cos(a) * 0.5); }
    : (s, pt, w) => { const a = completo ? f + sentido * s * TAU : f + sentido * lerp(-mitad, mitad, s), dx = Math.sin(a), dz = Math.cos(a), k = rad * (0.9 + 0.16 * Math.sin(Math.PI * s)); pt.set(x0 + dx * k, y0 + (completo ? Math.sin(s * TAU) * 0.25 : (0.5 - s) * 0.9) - baja, z0 + dz * k); w.set(dx * 0.55, 0.83, dz * 0.55); };
  const dur = completo ? 0.26 : 0.16, grosor = hero === 'ambar' ? 0.9 : hero === 'lira' ? 1.7 : 1.25;
  let n = 0;
  tajoArco(S, forma(radio, 0), { pal: E[hero].pal, barrido: dur, resto: 0.22, grosor, alAvanzar: (at) => {
    if (hero === 'kairo') llamas(S, at, 3, { radio: 0.1, tam: 0.5, life: 0.35, sube: 1.4 });
    chispas(S, hero, at, 3, { v: 3, grav: hero === 'nilo' || hero === 'lira' ? 10 : 2, tam: 0.05, life: 0.35 });
    if (hero === 'lira') { // la siega revienta el suelo a su paso: polvo y piedras
      const g = V(at.x, suelo(p, at.x, at.z) + 0.1, at.z);
      humos(S, hero, g, 2, { radio: 0.3, v: 1.4, tam: 0.8, alfa: 0.6, life: 0.55 });
      fragmentos(S, hero, g, V(0, 1, 0), 2, { v: 4, abre: 0.7, largo: 0.24, life: 0.65, sube: 2.2 });
    }
    if (n++ % 2 === 0) { fragmentos(S, hero, at.clone(), V(0, 0, 0), 2, { v: 3.5, abre: 1, largo: hero === 'kyra' ? 0.24 : 0.14, life: 0.5, sube: 0.6 }); humos(S, hero, at, 1, { radio: 0.1, v: 0.4, tam: 0.5, alfa: 0.35, life: 0.35 }); }
  } });
  tajoArco(S, forma(radio * 0.74, 0.2), { pal: E[hero].pal, barrido: dur, resto: 0.14, grosor: grosor * 0.4, retraso: 0.035 });
}

/* ---------- IMPACTO del arma sobre el enemigo o el suelo ---------- */
const ultimo = new WeakMap();
function impacto(S, hero, P, k) {
  const ahora = performance.now(), prev = ultimo.get(S.g) || 0, denso = ahora - prev > 60;
  ultimo.set(S.g, ahora);
  const c = E[hero], pal = c.pal;
  corte(S, P, 1.5 * k, rnd(-1, 1), 0.22, pal);
  if (!denso) return;
  fogonazo(S, P, 1.25 * k, 0.16, pal);
  chispas(S, hero, P, Math.round(12 * k), { v: 7 });
  const dir = V(0, 0, 0);
  if (hero === 'kairo') { llamas(S, P, 7 * k, { radio: 0.3, tam: 0.7 }); fragmentos(S, hero, P, dir, 4, { v: 5, abre: 1, largo: 0.18 }); humos(S, hero, P, 3, { alfa: 0.5 }); }
  else if (hero === 'kyra') { fragmentos(S, hero, P, dir, 6, { v: 5.5, abre: 1, largo: 0.3 }); humos(S, hero, P, 4, { alfa: 0.45, tam: 0.6 }); }
  else if (hero === 'lira') { fragmentos(S, hero, P, dir, 7, { v: 5.5, abre: 1, largo: 0.22 }); humos(S, hero, P, 4, { alfa: 0.65 }); }
  else if (hero === 'halley') { humos(S, hero, P, 7, { v: 3, tam: 0.6, alfa: 0.7, life: 0.55 }); chispas(S, hero, P, 14, { v: 4, grav: 6, tam: 0.04 }); fragmentos(S, hero, P, dir, 3, { v: 5, abre: 1, largo: 0.2 }); }
  else if (hero === 'voya') { for (let i = 0; i < 3; i++) chorro(S, hero, P, P.clone().add(V(rnd(-1.4, 1.4), rnd(0, 1.2), rnd(-1.4, 1.4))), { curva: rv(0.7), ancho: 0.22, resto: 0.18 }); }
  else if (hero === 'nilo') { chispas(S, hero, P, 26, { v: 6, grav: 14, sube: 1.6, tam: 0.07, life: 0.55 }); humos(S, hero, P, 5, { v: 2.4, tam: 0.55, alfa: 0.55, life: 0.45 }); for (let i = 0; i < 3; i++) { const a = rnd(0, TAU); chorro(S, hero, P, P.clone().add(V(Math.cos(a) * 1.2, -0.5, Math.sin(a) * 1.2)), { curva: V(0, 0.8, 0), ancho: 0.24, resto: 0.18 }); } }
  else { for (let i = 0; i < 2; i++) rayo(S, hero, P, P.clone().add(V(rnd(-1.3, 1.3), rnd(-0.2, 1.3), rnd(-1.3, 1.3))), { ramas: 1 }); humos(S, hero, P, 3, { v: 3, alfa: 0.35, life: 0.35 }); }
}

/* ---------- SISTEMA DE EFECTOS FILTRADO mientras ataca uno de los siete ----------
   El código de combate sigue llamando a sus anillos, esferas y chispas; aquí se
   convierten en materia del elemento (o no se dibujan). Las mallas primitivas que
   crea se ocultan y, si se mueven (proyectiles, ondas), las sigue una estela. */
const PRIM = /^(Ring|Circle|Cylinder|Cone|Octahedron|Sphere|Torus|Dodecahedron|Icosahedron|Box)Geometry$/;
function seguidor(S, hero, obj, onUpdate) {
  const clase = hero; if (obj.userData.disco) hero = 'ambarDisco';
  const prev = V(0, 0, 0), dir = V(0, 0, 0), lado = V(0, 0, 0);
  let puesto = false, viva = true, previo = false, ancho = 0.3, acum = 0, vuelta = 0;
  const caja = obj.userData.ancho || 0.34;
  estela(S, 3.2, (t, a, b) => {
    if (!viva || !previo) return false;
    lado.crossVectors(dir, ARRIBA).normalize(); lado.y += 0.9; lado.setLength(ancho * 1.25); // cruzada: se ve también desde detrás
    a.copy(obj.position).sub(lado); b.copy(obj.position).add(lado);
    return true;
  }, { vida: 0.34, poder: 1.6, pal: E[hero].pal });
  return (it, dt) => {
    if (onUpdate) onUpdate(it, dt);
    viva = !!obj.parent && (it.life <= 0 || it.t < it.life - 0.02);
    if (!puesto) { // salida: ráfaga o chorro en el punto de lanzamiento
      puesto = true; prev.copy(obj.position); ancho = caja;
      if (S.lanzada && obj.userData.disco) { // discos: salida corta, que no los tape
        fogonazo(S, obj.position.clone(), 0.7, 0.12, E[hero].pal); chispas(S, hero, obj.position, 10, { v: 5, grav: 3 });
      } else if (S.lanzada) { fogonazo(S, obj.position.clone(), 1.6, 0.18, E[hero].pal); chispas(S, hero, obj.position, 14, { v: 5, grav: hero === 'nilo' ? 12 : 3 }); humos(S, hero, obj.position, 4, { v: 2.2, tam: 0.6, alfa: 0.5, life: 0.4 }); for (let i = 0; i < 2; i++) helice(S, hero, obj.position, { r0: 0.3, r1: 1.1, h0: -0.5, h1: 0.5, vueltas: 0.9, fase: i * 3.14, ancho: 0.4, barrido: 0.14, resto: 0.22 }); }
      return;
    }
    dir.subVectors(obj.position, prev); prev.copy(obj.position);
    previo = dir.lengthSq() > 0.0004;
    if (!previo) return;
    dir.normalize();
    acum += dt;
    if (acum < 0.03) return;
    acum = 0;
    vuelta += 1.9;
    if (clase === 'nilo' || (clase === 'ambar' && !obj.userData.disco)) remolino(S, hero, obj.position, dir, vuelta); // en los discos tapaba el arma
    chispas(S, hero, obj.position, 2, { v: 2, grav: 4, life: 0.3 });
    if (hero === 'nilo') { // el agua gira con el arma y va soltando espuma y gotas
      humos(S, hero, obj.position, 1, { radio: 0.2, v: 0.7, tam: 0.6, alfa: 0.5, life: 0.45 });
      chispas(S, hero, obj.position, 4, { v: 3.5, grav: 14, sube: 1.4, tam: 0.08, life: 0.5 });
      helice(S, hero, obj.position, { r0: 0.55, r1: 0.75, h0: -0.1, h1: 0.1, vueltas: 0.75, fase: vuelta, ancho: 0.22, barrido: 0.07, resto: 0.14, cuerpo: false });
    } else if (clase === 'ambar') { // el disco va envuelto en viento y suelta descargas
      if (!obj.userData.disco) helice(S, hero, obj.position, { r0: 0.3, r1: 0.42, h0: -0.1, h1: 0.1, vueltas: 0.6, fase: vuelta, ancho: 0.09, barrido: 0.07, resto: 0.1, cuerpo: false });
      if (Math.random() < 0.4) rayo(S, hero, obj.position.clone(), obj.position.clone().add(rv(0.9)), { ramas: 0, ancho: 0.12, salto: 0.25, life: 0.09 });
    } else if (hero === 'halley') humos(S, hero, obj.position, 1, { radio: 0.15, v: 0.5, tam: 0.6, alfa: 0.5, life: 0.4 });
    if (hero === 'kairo') llamas(S, obj.position, 1, { tam: 0.4 });
  };
}
function filtro(sk, hero, V0) {
  const q = Object.create(V0);
  q.real = V0;
  const S = () => base(sk);
  q.ring = () => ({});
  q.orb = () => ({});
  q.ice = () => {};
  q.sand = () => {};
  q.splash = (x, y, z) => { chispas(S(), hero, V(x, y, z), 14, { v: 5, grav: 14, sube: 1.6, life: 0.5 }); humos(S(), hero, V(x, y, z), 2, { tam: 0.55, alfa: 0.5 }); };
  q.dust = (x, y, z) => humos(S(), hero, V(x, y, z), 9, { radio: 1.2, v: 2.4, tam: 0.9 });
  q.sparks = (x, y, z) => chispas(S(), hero, V(x, y, z), 10, { v: 6 });
  q.bolt = (a, b) => rayo(S(), hero === 'lira' ? 'lira' : hero, a.clone(), b.clone(), { ramas: 0, ancho: 0.14, salto: 0.3, life: 0.1 });
  q.add = (obj, life, onUpdate) => {
    let oculto = false, ancho = 0;
    obj.traverse((o) => { if (o.isMesh && o.geometry && !o.userData.arma && PRIM.test(o.geometry.type)) { o.visible = false; oculto = true; if (o.geometry.type === 'RingGeometry') ancho = 1.4; } });
    if (ancho) obj.userData.ancho = ancho;
    if (oculto || q.seguir) { const s = S(); s.lanzada = !!q.seguir; return V0.add(obj, life, seguidor(s, hero, obj, onUpdate)); }
    return V0.add(obj, life, onUpdate);
  };
  return q;
}

/* ---------- REMATES (3.er golpe): sustituyen a los de remates.js ---------- */
const sobre = (c) => ({ g: c.g, p: c.p, vfx: real(c.vfx), get fwd() { return c.fwd; } });
// carga común: la materia del elemento sube del suelo y gira hacia el arma; el suelo se resiente
function carga(c, hero, k) {
  const S = sobre(c), p = c.p, t = c.tipPos(), a = k * 11 + rnd(0, TAU), r = 1.6 * (1 - k * 0.55);
  const at = V(p.pos.x + Math.cos(a) * r, p.pos.y + 0.15 + k * 0.9, p.pos.z + Math.sin(a) * r);
  materia(S).chispa(at, t.clone().sub(at).multiplyScalar(2.6), { color: E[hero].chispa, tam: 0.07, life: 0.3, grav: 0, freno: 0 });
  if (Math.random() < 0.6) humos(S, hero, V(p.pos.x + Math.cos(a) * r, suelo(p, p.pos.x, p.pos.z), p.pos.z + Math.sin(a) * r), 1, { v: 0.4, tam: 0.6, alfa: 0.45, life: 0.45 });
  if (Math.random() < 0.3) helice(S, hero, p.pos, { r0: 1.7, r1: 0.5, h0: 0.1, h1: 1.6, vueltas: 0.6, fase: a, ancho: 0.2, barrido: 0.2, resto: 0.12, cuerpo: false });
}
function onda(S, hero, x, y, z, n, vel, color) {
  const M = materia(S);
  for (let i = 0; i < n_(n); i++) { const a = (i / n_(n)) * TAU + rnd(-0.1, 0.1), v = vel * rnd(0.85, 1.15); M.humo(V(x + Math.sin(a) * 0.5, y + 0.4, z + Math.cos(a) * 0.5), V(Math.sin(a) * v, rnd(0, 0.5), Math.cos(a) * v), { tam: rnd(0.6, 1), crece: 1.5, life: rnd(0.5, 0.75), color: color || E[hero].humo, alfa: 0.6, freno: 4.5 }); }
}

const REM = {
  kairo(c, P) { // cráter: grietas al rojo, erupción de fuego, lenguas de lava y bombas de roca
    const S = sobre(c), pal = E.kairo.pal, y = suelo(c.p, P.x, P.z), at = V(P.x, y + 0.2, P.z);
    grietas(S, P.x, P.z, c.p.facing, 4.2, 3.3, 1.7, pal);
    fogonazo(S, V(P.x, y + 1, P.z), 5, 0.28, pal);
    durante(S, 0.45, (t) => { llamas(S, at, 5, { radio: 0.8 * (1 - t), v: 0.8, tam: 1.25, life: 0.55, sube: 9 * (1 - t) + 3 }); if (t > 0.15) humos(S, 'kairo', V(P.x, y + 2 + t * 3, P.z), 1, { radio: 0.8, v: 0.8, tam: 1.4, alfa: 0.7, life: 1.1 }); });
    for (let i = 0; i < 4; i++) helice(S, 'kairo', at, { r0: 0.3, r1: 1.7, h0: 0, h1: 3.6, vueltas: 0.75, fase: (i / 4) * TAU, ancho: 0.75, barrido: 0.3, resto: 0.35, retraso: i * 0.025 });
    solidos(S, 'kairo', 11, 1.2, (q) => { const a = (q.i / 11) * TAU + rnd(-0.3, 0.3), v = rnd(2.2, 5); q.pos.copy(at); q.vel = V(Math.cos(a) * v, rnd(4, 8), Math.sin(a) * v); q.eje = rv(1).normalize(); q.w = rnd(5, 12); q.l = rnd(0.25, 0.55); q.calor = 1.4; },
      (q, t, dt) => { q.vel.y -= 14 * dt; q.pos.addScaledVector(q.vel, dt); if (q.pos.y < y + 0.12) { q.pos.y = y + 0.12; q.vel.set(0, 0, 0); q.w = 0; } else if (Math.random() < 0.5) llamas(S, q.pos, 1, { radio: 0.05, tam: 0.4, life: 0.25, sube: 0.4 }); q.dir.applyAxisAngle(q.eje, q.w * dt); q.largo = q.l; q.dis = sat((t - 0.75) / 0.45); q.calor = 1.4 * (1 - sat(t / 1.2)); });
    onda(S, 'kairo', P.x, y, P.z, 20, 7, 0x5a3426);
    chispas(S, 'kairo', at, 60, { v: 11, grav: 8, sube: 2, life: 0.8 });
    c.sfx('boom');
  },
  kyra(c) { // flor de hielo a su alrededor, escarcha en el suelo y cortinas de aurora
    const S = sobre(c), p = c.p, cx = p.pos.x, cz = p.pos.z, y = suelo(p, cx, cz), pal = E.kyra.pal;
    grietas(S, cx, cz, p.facing, 4.6, 3.3, 1.8, pal);
    for (const [n, rad, alto, espera] of [[9, 1.7, 0.85, 0], [14, 3.1, 1.35, 0.09]]) {
      luego(S, espera, () => {
        solidos(S, 'kyra', n, 1.3, (q) => { const a = (q.i / n_(n)) * TAU + espera * 4 + rnd(-0.12, 0.12), r = rad * rnd(0.92, 1.1), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; q.pos.set(x, suelo(p, x, z) - 0.05, z); q.dir.set(Math.cos(a) * rnd(0.25, 0.6), 1, Math.sin(a) * rnd(0.25, 0.6)).normalize(); q.l = alto * rnd(0.7, 1.15); },
          (q, t) => { const g = out3(t / 0.14); q.largo = q.l * (g + 0.12 * Math.sin(g * Math.PI)); q.dis = sat((t - 0.85) / 0.45); q.calor = 1 - sat(t / 0.5); });
        onda(S, 'kyra', cx, y, cz, 14, rad * 3);
        c.sfx('crack');
      });
    }
    for (const [rad, al, giro, ret] of [[2.3, 2.5, 1, 0], [3.1, 3.1, -1, 0.1], [3.8, 2.2, 1, 0.2]]) {
      tajoArco(S, (s, pt, w) => { const a = p.facing + giro * s * TAU * 0.8 + rad, r = rad + Math.sin(s * 17 + rad) * 0.22; pt.set(cx + Math.cos(a) * r, y + al + Math.sin(s * 11 + rad) * 0.4, cz + Math.sin(a) * r); w.set(0, 1, 0); },
        { pal: AURORA, grosor: 1.3, barrido: 0.45, resto: 0.6, retraso: ret, cuerpo: false });
    }
    durante(S, 0.9, () => { for (let i = 0; i < 2; i++) materia(S).chispa(V(cx + rnd(-4, 4), y + rnd(2, 3.5), cz + rnd(-4, 4)), V(rnd(-0.5, 0.5), rnd(-1.4, -0.6), rnd(-0.5, 0.5)), { color: 0xffffff, tam: 0.07, life: 1, grav: 0.4, freno: 0.5 }); });
    fogonazo(S, V(cx, y + 1, cz), 4.5, 0.25, pal);
  },
  lira(c) { // tres ondas sísmicas que levantan losas de roca
    const S = sobre(c), p = c.p, cx = p.pos.x, cz = p.pos.z, y = suelo(p, cx, cz), pal = E.lira.pal;
    grietas(S, cx, cz, p.facing, 5.2, 3.3, 1.9, pal);
    for (let w = 0; w < 3; w++) luego(S, w * 0.12, () => {
      const rad = 1.5 + w * 1.35, n = 8 + w * 4;
      solidos(S, 'lira', n, 0.95, (q) => { const a = (q.i / n_(n)) * TAU + w * 0.4 + rnd(-0.15, 0.15), x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad; q.a = a; q.y = suelo(p, x, z); q.pos.set(x, q.y, z); q.l = rnd(0.55, 0.95) + w * 0.14; q.dir.set(Math.cos(a) * 0.7, rnd(0.4, 0.9), Math.sin(a) * 0.7).normalize(); },
        (q, t) => { const u = Math.sin(Math.min(1, t / 0.6) * Math.PI * 0.62); q.pos.y = q.y - 0.3 + u * 0.75; q.largo = q.l; q.calor = 1 - sat(t / 0.6); q.dis = sat((t - 0.6) / 0.35); });
      onda(S, 'lira', cx, y, cz, 18, rad * 3.2);
      helice(S, 'lira', V(cx, y, cz), { r0: rad * 1.05, r1: rad * 1.25, h0: 0.25, h1: 0.45, vueltas: 1, fase: w * 2, ancho: 0.7, barrido: 0.22, resto: 0.18, cuerpo: false });
      for (let i = 0; i < 5; i++) { const a = rnd(0, TAU); fragmentos(S, 'lira', V(cx + Math.cos(a) * rad, y + 0.2, cz + Math.sin(a) * rad), V(Math.cos(a), 0, Math.sin(a)), 3, { v: 6, abre: 0.6, largo: 0.2, sube: 2 }); }
      c.sfx(w === 2 ? 'boom' : 'rumble');
    });
    fogonazo(S, V(cx, y + 0.8, cz), 3.5, 0.22, pal);
  },
  halley(c, P) { // espejismo crepuscular: espirales rosa-violeta, cristales de luz y refracción
    const S = sobre(c), y = suelo(c.p, P.x, P.z), pie = V(P.x, y, P.z), pal = E.halley.pal;
    espejismo({ pos: V(P.x, y + 1.1, P.z), r: 1.2, crece: 2.6, fuerza: 1, vida: 1.0 });
    luego(S, 0.8, () => espejismo({ pos: V(P.x, y + 1, P.z), r: 0.8, crece: 4.5, fuerza: 1.2, vida: 0.55, onda: true }));
    for (let i = 0; i < 7; i++) helice(S, 'halley', pie, { r0: 0.4 + i * 0.05, r1: 1.4 + i * 0.22, h0: i * 0.12, h1: 2.4 + i * 0.25, vueltas: 1.5, fase: i * 0.9, ancho: 0.55, barrido: 0.42, resto: 0.45, retraso: i * 0.05 });
    durante(S, 0.85, (t) => { for (let j = 0; j < 3; j++) { const h = rnd(0, 3), r = 0.5 + h * 0.5, a = t * 12 + j * 2.1 + h; materia(S).humo(V(P.x + Math.cos(a) * r, y + h, P.z + Math.sin(a) * r), V(-Math.sin(a) * 5, rnd(0.2, 1), Math.cos(a) * 5), { tam: rnd(0.45, 0.85), crece: 0.8, life: 0.45, color: j ? 0x9a5ab0 : 0xd890b0, alfa: 0.4, freno: 2 }); materia(S).chispa(V(P.x + Math.cos(a) * r, y + h, P.z + Math.sin(a) * r), V(-Math.sin(a) * 7, 0.5, Math.cos(a) * 7), { color: j ? 0xf4a6b4 : 0xffe6cc, tam: 0.05, life: 0.3, grav: 0 }); } });
    solidos(S, 'halley', 10, 1.15, (q) => { q.a = (q.i / 10) * TAU; q.h = rnd(0.4, 2.6); q.r = rnd(1.1, 2.2); q.l = rnd(0.5, 0.85); },
      (q, t) => { const a = q.a + t * 8, r = q.r * (0.5 + 0.5 * out3(t / 0.3)); q.pos.set(P.x + Math.cos(a) * r, y + q.h * out3(t / 0.35), P.z + Math.sin(a) * r); q.dir.set(-Math.sin(a), 0.15, Math.cos(a)).normalize(); q.largo = q.l; q.calor = 0.8; q.dis = sat((t - 0.75) / 0.4) || 1 - sat(t / 0.12); });
    luego(S, 0.8, () => { onda(S, 'halley', P.x, y, P.z, 24, 7.5); fogonazo(S, V(P.x, y + 1, P.z), 3.5, 0.2, pal); chispas(S, 'halley', V(P.x, y + 0.8, P.z), 40, { v: 8, grav: 7 }); });
    c.sfx('wind');
  },
  voya(c, P) { // singularidad con látigos de éter que se cierran y estallan
    const S = sobre(c), y = suelo(c.p, P.x, P.z), cy = y + 2, centro = V(P.x, cy, P.z), pal = E.voya.pal;
    lamina(S, centro, 3.4, 0.66, VORTICE, 0, 0.15, pal);
    for (let i = 0; i < 6; i++) helice(S, 'voya', centro, { r0: 3.4, r1: 0.15, h0: (i % 2 ? 1 : -1) * rnd(0.7, 1.7), h1: 0, vueltas: 0.9, fase: (i / 6) * TAU, ancho: 0.45, barrido: 0.48, resto: 0.18, retraso: i * 0.02 });
    durante(S, 0.55, () => { const d = rv(1).normalize().multiplyScalar(3.2); materia(S).chispa(centro.clone().add(d), d.clone().multiplyScalar(-3.4), { color: Math.random() < 0.5 ? 0xa8c8ff : 0xffe2a8, tam: 0.07, life: 0.3, grav: 0, freno: 0 }); });
    c.sfx('warp');
    luego(S, 0.62, () => {
      fogonazo(S, centro, 7, 0.3, pal);
      grietas(S, P.x, P.z, c.p.facing, 4.6, 3.3, 1.3, pal);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; chorro(S, 'voya', centro, V(P.x + Math.cos(a) * rnd(2.8, 4.4), y + rnd(0.1, 1), P.z + Math.sin(a) * rnd(2.8, 4.4)), { curva: V(0, rnd(0.6, 1.8), 0), ancho: 0.4, onda: 0.35, fase: i, resto: 0.28 }); }
      corte(S, centro, 5, 0.6, 0.3, pal); corte(S, centro, 5, -0.9, 0.34, pal);
      chispas(S, 'voya', centro, 60, { v: 11, grav: 3, life: 0.7 });
      onda(S, 'voya', P.x, y, P.z, 22, 7.5);
      c.sfx('boom');
    });
  },
  nilo(c, P) { // géiser a presión con corona de agua
    const S = sobre(c), y = suelo(c.p, P.x, P.z), pie = V(P.x, y, P.z), pal = E.nilo.pal;
    grietas(S, P.x, P.z, c.p.facing, 3.4, 3.3, 1.2, pal);
    for (let i = 0; i < 5; i++) helice(S, 'nilo', pie, { r0: 0.7, r1: 0.25 + i * 0.1, h0: 0, h1: 4 + rnd(-0.4, 0.8), vueltas: 0.7, fase: (i / 5) * TAU, ancho: 0.8, barrido: 0.22, resto: 0.45, retraso: i * 0.03 });
    const corona = (ret, rad) => { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + ret * 5; chorro(S, 'nilo', V(P.x, y + 0.3, P.z), V(P.x + Math.cos(a) * rad, y + 0.1, P.z + Math.sin(a) * rad), { curva: V(0, rnd(1.1, 1.9), 0), ancho: 0.55, barrido: 0.2, resto: 0.22, retraso: ret }); } };
    corona(0, 2.6); corona(0.45, 3.4);
    durante(S, 0.6, (t) => { for (let j = 0; j < 7; j++) { const a = rnd(0, TAU); materia(S).chispa(V(P.x, y + 0.3, P.z), V(Math.cos(a) * rnd(0.3, 3), rnd(5, 12) * (1 - t), Math.sin(a) * rnd(0.3, 3)), { color: j % 2 ? 0xffffff : 0x8ad8ff, tam: rnd(0.06, 0.12), life: 0.9, grav: 14, freno: 0.6 }); } humos(S, 'nilo', V(P.x, y + t * 5, P.z), 2, { radio: 0.4, v: 1.2, tam: 0.9, alfa: 0.55, life: 0.5 }); });
    luego(S, 0.55, () => { onda(S, 'nilo', P.x, y, P.z, 24, 6.5); fogonazo(S, V(P.x, y + 3.2, P.z), 3, 0.2, pal); });
    fogonazo(S, V(P.x, y + 0.8, P.z), 3.5, 0.2, pal);
    c.sfx('boom');
  },
  ambar(c, P) { // ciclón de viento que llama a dos rayos
    const S = sobre(c), y = suelo(c.p, P.x, P.z), pie = V(P.x, y, P.z), pal = E.ambar.pal;
    for (let i = 0; i < 7; i++) helice(S, 'ambar', pie, { r0: 0.35, r1: 1.2 + i * 0.25, h0: i * 0.1, h1: 2.6 + i * 0.3, vueltas: 1.7, fase: i * 1.1, ancho: 0.45, barrido: 0.35, resto: 0.4, retraso: i * 0.035, cuerpo: i % 2 === 0 });
    const cae = () => {
      const top = V(P.x + rnd(-0.6, 0.6), y + 11, P.z + rnd(-0.6, 0.6)), foot = V(P.x, y + 0.1, P.z);
      rayo(S, 'ambar', top, foot, { ancho: 0.55, salto: 0.7, life: 0.22, ramas: 4 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + rnd(-0.4, 0.4), r = rnd(1.8, 3.2); rayo(S, 'ambar', foot, V(P.x + Math.cos(a) * r, y + 0.2, P.z + Math.sin(a) * r), { ancho: 0.2, salto: 0.35, life: 0.2, ramas: 1 }); }
      fogonazo(S, V(P.x, y + 0.7, P.z), 4.5, 0.2, pal);
      grietas(S, P.x, P.z, c.p.facing + rnd(0, 6), 3.2, 3.3, 0.9, pal);
      chispas(S, 'ambar', foot, 30, { v: 9, grav: 8 });
      onda(S, 'ambar', P.x, y, P.z, 16, 6);
      c.sfx('zap');
    };
    luego(S, 0.12, cae); luego(S, 0.34, cae);
    c.sfx('wind');
  },
};
const VORTICE = `
uniform vec3 c_o, c_m, c_a, c_f, c_f2, c_b;
uniform sampler2D uRuido; uniform float uK; varying vec2 vUv;
void main(){
  vec2 p = vUv*2.0 - 1.0; float r = length(p), a = atan(p.y, p.x)/6.28318;
  float giro = a*2.0 + r*1.6 - uK*3.2;
  float n = texture2D(uRuido, vec2(giro, r*1.3 - uK*1.7)).g;
  float m = texture2D(uRuido, vec2(giro*1.5 + 0.3, r*2.4 + uK)).a;
  float vida = smoothstep(0.0, 0.18, uK)*(1.0 - smoothstep(0.82, 1.0, uK));
  float nucleo = smoothstep(0.30, 0.22, r);
  float aro = exp(-pow((r - 0.31)*19.0, 2.0));
  float disco = pow(n, 3.0)*smoothstep(0.95, 0.35, r)*smoothstep(0.24, 0.36, r)*(0.4 + m);
  vec3 c = c_b*aro*1.3 + mix(c_f, c_a, smoothstep(0.35, 0.75, r))*disco*2.4 + c_f2*disco*0.8;
  c = mix(c, vec3(0.004, 0.002, 0.02), nucleo);
  gl_FragColor = vec4(c*vida, clamp(nucleo + aro + disco*0.9, 0.0, 1.0)*vida);
}`;

function vestirRemates() {
  for (const hero of Object.keys(E)) {
    const def = REMATES[hero];
    if (!def) continue;
    let ultima = -1;
    def.charge = (c, k) => { if (k < ultima) ultima = -1; if (k - ultima > 0.04) { ultima = k; carga(c, hero, k); } };
    def.burst = (c, P) => REM[hero](c, P);
    if (hero === 'kyra') def.onHit = (c, t) => { // cristales que envuelven al golpeado y se rompen
      const S = sobre(c), alto = t.heavy && t.S ? t.S.height * 0.7 : 1.4, r = (t.radius || 0.6) * 1.1;
      solidos(S, 'kyra', 6, 1, (q) => { q.a = (q.i / 6) * TAU; q.l = alto * rnd(0.7, 1.05); },
        (q, tt) => { q.pos.set(t.pos.x + Math.cos(q.a) * r, t.pos.y + (t.liftY || 0), t.pos.z + Math.sin(q.a) * r); q.dir.set(-Math.cos(q.a) * 0.45, 1, -Math.sin(q.a) * 0.45).normalize(); q.largo = q.l * out3(tt / 0.12); q.dis = sat((tt - 0.65) / 0.35); q.calor = 0.6; });
      luego(S, 0.66, () => fragmentos(S, 'kyra', V(t.pos.x, t.pos.y + alto * 0.5, t.pos.z), V(0, 0, 0), 8, { v: 5, abre: 1, largo: 0.3 }));
    };
  }
}

/* ---------- ESTELAS ANTIGUAS del arma (abanico plano): apagadas mientras dura el ataque ---------- */
function sinEstelaDelArma(sk, V0, dur) {
  const inst = sk.W && sk.W.cur;
  if (!inst) return;
  const ts = [...inst.trails, ...(inst.auras || [])];
  for (const tr of ts) { if (tr.gain0 === undefined) tr.gain0 = tr.gain; tr.gain = 0; }
  const turno = (inst.turnoEstela = (inst.turnoEstela || 0) + 1);
  V0.add(new THREE.Group(), dur, (it) => { if (it.t >= dur - 0.001 && inst.turnoEstela === turno) for (const tr of ts) { tr.pts.length = 0; tr.gain = tr.gain0; } });
}
// estela del elemento que sigue la hoja durante el golpe
function estelaArma(sk, hero, dur) {
  const grip = V(0, 0, 0), tip = V(0, 0, 0);
  estela(base(sk), dur, (t, a, b) => {
    const pt = sk.W && sk.W.cur && sk.W.cur.parts[0];
    if (!pt || !pt.home) return false;
    pt.holder.getWorldPosition(grip); sk.W.partTip(0, tip);
    const d = tip.sub(grip);
    a.copy(grip).addScaledVector(d, 0.7); b.copy(grip).addScaledVector(d, 1.35);
    return true;
  }, { vida: 0.2, poder: 1.2, pal: E[hero].pal, centro: (c) => c.set(sk.p.pos.x, sk.p.pos.y + 1.15, sk.p.pos.z) });
}

/* ---------- montaje ---------- */
export function installElementos(clases) {
  vestirRemates();
  for (const Cls of clases) {
    const P = Cls.prototype, draw0 = P.draw, build0 = P.build;

    P.draw = function () {
      const out = draw0.call(this), sk = this, hero = this.g.hero.id;
      if (!E[hero]) return out;
      const V0 = real(this.vfx);
      this.vfx = filtro(this, hero, V0);
      const v2 = this.v2;
      if (v2 && !v2.filtrado) {
        const w = Object.create(v2);
        w.filtrado = true;
        w.crack = () => ({}); w.beam = () => ({});
        Object.defineProperty(this, 'v2', { value: w, configurable: true }); // en base.js es de solo lectura
      }
      if (this.W) {
        this.W.fxImpacto = (p, k) => { if (this.g.hero.id !== hero) return false; impacto(base(sk), hero, p.clone(), k); return true; };
        sinEstelaDelArma(this, V0, 2.2);
      }
      return out;
    };

    // las partículas redondas sueltas del código de combate se apagan mientras corre cada etapa
    P.build = function () {
      const sk = this, hero = this.g.hero.id, stages = build0.call(this);
      if (!E[hero]) return stages;
      const mudo = new Proxy(sk.g.fx, { get: (t, k) => { const v = t[k]; if (typeof v === 'function') return () => {}; return k === 'spark' ? { emit() {} } : v; } });
      const sinFx = (fn) => fn && function (...a) { const g = sk.g, fx = g.fx; g.fx = mudo; try { return fn.apply(this, a); } finally { g.fx = fx; } };
      let primera = true;
      return stages.map((st) => {
        const enter = st.enter, antes = primera;
        primera = false;
        return { ...st, enter: sinFx(function () { if (antes && sk.step < 2 && !sk.cannonShot) estelaArma(sk, hero, 0.55); if (enter) enter.call(this); }), tick: sinFx(st.tick), exit: sinFx(st.exit) };
      });
    };

    // medias lunas planas → tajo del elemento (las clases piden 2 o 3 por golpe: basta una)
    P.crescent = function (y, o = {}) {
      const hero = this.g.hero.id;
      if (!E[hero]) return null;
      const ahora = this.t || 0;
      if (this._tajoEn !== undefined && ahora - this._tajoEn < 0.05 && this._tajoStep === this.step) return null;
      this._tajoEn = ahora; this._tajoStep = this.step;
      tajo(this, hero, y, o);
      return null;
    };
  }
  const porNombre = (n) => clases.find((c) => c.prototype[n]);
  // lanzas y golpes que no usan media luna
  const lanza = porNombre('poke');
  if (lanza) {
    const poke0 = lanza.prototype.poke;
    lanza.prototype.poke = function (k) {
      poke0.call(this, k);
      const S = base(this), f = this.fwd, a = this.tipPos().clone(), dir = V(f.x, 0, f.z), b = a.clone().addScaledVector(dir, this.def.reach);
      for (let i = 0; i < 3; i++) chorro(S, 'halley', a, b, { onda: 0.55, fase: i * 2.1, ancho: 0.85, barrido: 0.12, resto: 0.28 });
      helice(S, 'halley', b.clone().setY(b.y - 0.4), { r0: 0.25, r1: 0.9, h0: 0, h1: 0.9, vueltas: 1.3, fase: k * 3, ancho: 0.4, barrido: 0.2, resto: 0.25 });
      for (let i = 1; i <= 4; i++) humos(S, 'halley', a.clone().lerp(b, i / 4).setY(suelo(this.p, b.x, b.z) + 0.2), 2, { radio: 0.25, v: 1.4, tam: 0.55, alfa: 0.45, life: 0.5 });
      fragmentos(S, 'halley', b, dir, 5, { v: 6, abre: 0.6, largo: 0.26 });
      humos(S, 'halley', b, 3, { v: 2.2, tam: 0.6, alfa: 0.5 });
      chispas(S, 'halley', b, 16, { v: 6, grav: 6 });
    };
  }
  for (const Cls of clases) {
    const slam0 = Cls.prototype.slam;
    if (!slam0) continue;
    Cls.prototype.slam = function (k) {
      slam0.call(this, k);
      const hero = this.g.hero.id;
      if (!E[hero]) return;
      const S = base(this), d = this.def, p = this.p, f = this.fwd, dist = hero === 'voya' ? 1.2 : d.range;
      const x = p.pos.x + f.x * dist, z = p.pos.z + f.z * dist, y = suelo(p, x, z), at = V(x, y + 0.3, z), R = (d.radius || d.ringR || 2.5) * (k || 1);
      grietas(S, x, z, p.facing, R * 1.2, 3.3, 1.3, E[hero].pal);
      fogonazo(S, V(x, y + 0.7, z), R * 1.3, 0.22, E[hero].pal);
      fragmentos(S, hero, at, V(0, 0, 0), 12, { v: 7, abre: 1, largo: 0.3, sube: 2, life: 0.9 });
      onda(S, hero, x, y, z, 20, R * 2.6);
      if (hero === 'kairo') { llamas(S, at, 22, { radio: R * 0.4, v: 2, tam: 0.95, sube: 4.5 }); humos(S, hero, at, 6, { radio: 1, tam: 1.2, alfa: 0.7, life: 1 }); }
      if (hero === 'voya') for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; chorro(S, hero, at, V(x + Math.cos(a) * R, y + 0.2, z + Math.sin(a) * R), { curva: V(0, 1.2, 0), ancho: 0.4, onda: 0.3, fase: i }); }
      chispas(S, hero, at, 30, { v: 9, grav: 9 });
    };
  }
  // bumerán y discos: la copia que vuela deja estela y materia; las cintas planas antiguas no se dibujan
  for (const Cls of clases) {
    for (const nombre of ['enterFly', 'throwDisc']) {
      const fn0 = Cls.prototype[nombre];
      if (!fn0) continue;
      Cls.prototype[nombre] = function (...a) {
        const scene = this.g.scene, add0 = scene.add, hero = this.g.hero.id, v = this.vfx;
        if (!E[hero]) return fn0.apply(this, a);
        scene.add = function (...o) { for (const m of o) if (m.userData && m.userData.arenaKeep && m.isMesh) m.material.visible = false; return add0.apply(this, o); };
        v.seguir = true;
        const fx = this.g.fx;
        this.g.fx = new Proxy(fx, { get: (t, k) => { const q = t[k]; if (typeof q === 'function') return () => {}; return k === 'spark' ? { emit() {} } : q; } });
        try { return fn0.apply(this, a); } finally { scene.add = add0; v.seguir = false; this.g.fx = fx; }
      };
    }
  }
}
