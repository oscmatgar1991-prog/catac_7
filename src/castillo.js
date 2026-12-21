// CASTILLO EXPLORABLE del mundo de Nieve. Se aprovecha el MISMO modelo del castillo (solo se recorta el hueco de su
// puerta) y el interior se levanta dentro de su huella, en el mundo real: héroe, soldados, poderes, huevo y guardado
// funcionan como en el resto del mapa. Las colisiones son las mismas cajas que se ven.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { brillo } from './interiores.js';
import { Guardian } from './guardia.js';
import { modeloEnemigo } from './enemigos.js';
import { Audio3D as audio } from './audio.js';
import { ui } from './ui.js';
import { clamp, damp } from './utils.js';

const CX = 6, Y = 22;                 // eje de la puerta y suelo de la meseta
const SUELO = Y + 0.12, TECHO = Y + 10, SOTANO = Y - 4.5;
const PUERTA_Z = -117.3, IZ = -118;   // hojas de la puerta y cara interior de la fachada
const SALAS = { // x0, x1, z0, z1 (interior libre de cada estancia)
  salon: [-1.5, 13.5, -129.6, IZ], arsenal: [-7.5, -2.1, -129.6, IZ], galeria: [14.1, 19.5, -129.6, IZ],
  guardian: [-7.5, 19.5, -143, -130.4], camara: [4.6, 19.2, -129.2, -118.6],
};
export const HUEVO = { x: CX, z: -139.5, y: SUELO + 2.2 };
export const enCastillo = (x, z) => x > -10 && x < 22 && z < -116 && z > -145;

// el terreno baja bajo la galería este para la cámara secreta (queda tapado por el suelo y por el propio castillo)
export function fosoCastillo(x, z, h) { return x > 3.6 && x < 20.2 && z > -130.2 && z < -117.6 ? SOTANO : h; }

/* ------------------------------------ texturas dibujadas ------------------------------------ */
function lienzo(w, h, pintar, rep = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; pintar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
let semilla = 11; const az = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
// junta en una sola malla las piezas quietas que comparten material (menos llamadas de dibujo en el móvil)
function fundir(grupo, quietas) {
  const porMat = new Map();
  grupo.updateMatrixWorld(true);
  const inv = grupo.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
  grupo.traverse((o) => { if (o.isMesh && quietas(o)) { if (!porMat.has(o.material)) porMat.set(o.material, []); porMat.get(o.material).push(o); } });
  for (const [mat, lista] of porMat) {
    if (lista.length < 2) continue;
    const geos = lista.map((o) => (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld)));
    for (const o of lista) o.removeFromParent();
    grupo.add(new THREE.Mesh(mergeGeometries(geos, false), mat));
  }
}
const sillares = () => lienzo(256, 256, (x) => {
  x.fillStyle = '#6e737d'; x.fillRect(0, 0, 256, 256);
  for (let f = 0; f < 6; f++) for (let k = -1; k < 4; k++) {
    const v = 165 + az() * 65;
    x.fillStyle = `rgb(${v},${v + 4},${v + 12})`; x.fillRect(k * 70 + (f % 2) * 35 + 2, f * 43 + 2, 66, 39);
    x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(k * 70 + (f % 2) * 35 + 2, f * 43 + 2, 66, 3);
  }
}, true);
const madera = () => lienzo(256, 256, (x) => {
  for (let k = 0; k < 6; k++) {
    const v = 46 + az() * 22; x.fillStyle = `rgb(${v + 18},${v - 2},${v - 22})`; x.fillRect(k * 43, 0, 41, 256);
    x.strokeStyle = 'rgba(0,0,0,.35)';
    for (let i = 0; i < 14; i++) { const px = k * 43 + 4 + az() * 34; x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + 6, 80, px - 6, 170, px + 2, 256); x.stroke(); }
  }
}, true);
const vidriera = () => lienzo(128, 256, (x) => {
  const col = ['#3f7fe0', '#7fd4ff', '#f2c14e', '#2b4fa8', '#bfeaff'];
  x.fillStyle = '#20262f'; x.beginPath(); x.moveTo(4, 256); x.lineTo(4, 70); x.quadraticCurveTo(8, 8, 64, 2); x.quadraticCurveTo(120, 8, 124, 70); x.lineTo(124, 256); x.fill(); x.clip();
  for (let f = 0; f < 9; f++) for (let k = 0; k < 4; k++) { x.fillStyle = col[Math.floor(az() * col.length)]; x.fillRect(8 + k * 29, 8 + f * 28, 25, 24); }
});
const estandarte = () => lienzo(128, 320, (x) => {
  x.fillStyle = '#1d3f8f'; x.beginPath(); x.moveTo(0, 0); x.lineTo(128, 0); x.lineTo(128, 320); x.lineTo(64, 272); x.lineTo(0, 320); x.fill();
  x.fillStyle = '#e8b532'; x.fillRect(12, 0, 10, 285); x.fillRect(106, 0, 10, 285);
  x.translate(64, 120); x.beginPath(); for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283, r = k % 2 ? 16 : 40; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill();
});

export class Castillo {
  constructor(scene, K) {
    this.K = K; this.t = 0; this.abre = 0; this.pide = false; this.dentro = false; this.trampa = 0; this.palanca = false;
    this.fuera = new THREE.Group(); this.fuera.name = 'castillo_puertas'; scene.add(this.fuera);
    this.g = new THREE.Group(); this.g.name = 'castillo_interior'; this.g.visible = false; scene.add(this.g);
    this.luces = []; this.llamas = []; this.ondas = []; this.ruedas = []; this.lotes = new Map();
    this.mats = {
      piedra: new THREE.MeshBasicMaterial({ map: sillares(), vertexColors: true }),
      liso: new THREE.MeshBasicMaterial({ vertexColors: true }),
      madera: new THREE.MeshBasicMaterial({ map: madera(), vertexColors: true }),
    };
    // antorchas primero: su luz se hornea en las paredes
    this.puntosAntorcha = [
      [-1.2, -119.5], [13.2, -119.5], [-1.2, -128.5], [13.2, -128.5], [-7.2, -124], [19.2, -121],
      [-7.2, -133], [19.2, -133], [-7.2, -141], [19.2, -141], [1.5, -142.6], [10.5, -142.6],
    ].map(([x, z]) => ({ x, y: SUELO + 3, z }));
    this.puntosAntorcha.push({ x: 5, y: SOTANO + 2.4, z: -119 }, { x: 14, y: SOTANO + 2.4, z: -128.8 });
    this.construirSalas();
    this.construirDecorado();
    this.construirPuerta();
    // lo que no se mueve, en pocas mallas
    for (const o of this.hojas) fundir(o.piv, () => true);
    fundir(this.rastrillo, () => true);
    const vivas = new Set([this.tapaG, ...this.ondas]);
    for (const w of [...this.ruedas, this.mango]) w.traverse((o) => vivas.add(o));
    fundir(this.g, (o) => !vivas.has(o));
    this.unir();
  }

  /* ---------- piezas: lo que se ve es lo que choca ---------- */
  solido(x0, x1, y0, y1, z0, z1, tag = 'building') { const s = this.K.solid(x0, x1, y0, y1, z0, z1, tag); s.noMantle = true; return s; }
  // luz horneada: ambiente azulado + antorchas cálidas + claridad dorada sobre el huevo
  luz(x, y, z, nx, ny, nz) {
    const cara = ny > 0.5 ? 1 : ny < -0.5 ? 0.62 : Math.abs(nx) > 0.5 ? 0.82 : 0.92;
    let r = 0.36 * cara, g = 0.44 * cara, b = 0.6 * cara;
    if (y < Y - 0.3) { r *= 0.6; g *= 0.85; b *= 1.05; }
    const mPalo = new THREE.MeshBasicMaterial({ color: 0x3a2a1c });
    for (const a of this.puntosAntorcha) {
      if ((a.y < Y) !== (y < Y - 0.3)) continue;
      const d = Math.hypot(x - a.x, y - a.y, z - a.z), k = Math.max(0, 1 - d / 7.5) ** 2;
      r += k * 0.95; g += k * 0.56; b += k * 0.2;
    }
    const h = Math.max(0, 1 - Math.hypot(x - HUEVO.x, y - HUEVO.y, z - HUEVO.z) / 7) ** 2;
    return [r + h * 0.7, g + h * 0.62, b + h * 0.5];
  }
  geo(mat, geo, color, escala = 3.2) {
    geo = geo.index ? geo.toNonIndexed() : geo;
    geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal, col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2), c = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      const l = this.luz(x, y, z, nx, ny, nz);
      col.set([c.r * l[0], c.g * l[1], c.b * l[2]], i * 3);
      const ax = Math.abs(nx), ay = Math.abs(ny), az_ = Math.abs(nz);
      uv.set(ay > ax && ay > az_ ? [x / escala, z / escala] : ax > az_ ? [z / escala, y / escala] : [x / escala, y / escala], i * 2);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (!this.lotes.has(mat)) this.lotes.set(mat, []);
    this.lotes.get(mat).push(geo);
  }
  bloque(x0, x1, y0, y1, z0, z1, color, mat = 'piedra') {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, paso = (v) => Math.max(1, Math.min(24, Math.ceil(v / 1.2)));
    const g = new THREE.BoxGeometry(w, h, d, paso(w), paso(h), paso(d));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.geo(mat, g, color);
  }
  muro(x0, x1, y0, y1, z0, z1, color = 0xc4cada) { this.bloque(x0, x1, y0, y1, z0, z1, color); return this.solido(x0, x1, y0, y1, z0, z1); }
  cilindro(x, y0, z, r, h, color, lados = 12, mat = 'piedra', solido = false) {
    const g = new THREE.CylinderGeometry(r * 0.94, r, h, lados, Math.max(1, Math.ceil(h / 1.2))); g.translate(x, y0 + h / 2, z); this.geo(mat, g, color, 2);
    if (solido) this.solido(x - r * 0.85, x + r * 0.85, y0, y0 + h, z - r * 0.85, z + r * 0.85, 'tree');
  }
  unir() {
    for (const [mat, lista] of this.lotes) this.g.add(new THREE.Mesh(mergeGeometries(lista, false), this.mats[mat]));
    this.lotes.clear();
  }

  construirSalas() {
    // suelos: losas macizas (la galería deja el hueco de la escalera secreta)
    const losa = (x0, x1, z0, z1, color = 0x9aa3b8) => { this.bloque(x0, x1, Y - 0.5, SUELO, z0, z1, color); this.solido(x0, x1, Y - 0.5, SUELO, z0, z1, 'static'); };
    losa(-9.8, 16.6, -144.7, IZ); losa(16.6, 19.5, -123.5, IZ); losa(16.6, 19.5, -144.7, -129.6); losa(19.5, 21.8, -144.7, IZ);
    this.bloque(2.9, 9.1, Y - 0.3, SUELO - 0.01, IZ, -115.2, 0x9aa3b8); // umbral
    // paredes exteriores y techo
    this.muro(-9.8, -7.5, Y - 0.2, TECHO + 9, -144.7, IZ); this.muro(19.5, 21.8, Y - 0.2, TECHO + 9, -144.7, IZ);
    this.muro(-7.5, 19.5, Y - 0.2, TECHO + 9, -144.7, -143);
    this.bloque(-7.5, 19.5, TECHO, TECHO + 0.4, -143, IZ, 0x5a6070); this.solido(-9.8, 21.8, TECHO, TECHO + 9, -144.7, IZ);
    // cara interior de la fachada, con el vano de la puerta
    this.bloque(-7.5, CX - 3.1, Y, TECHO, IZ, IZ + 0.3, 0xc4cada); this.bloque(CX + 3.1, 19.5, Y, TECHO, IZ, IZ + 0.3, 0xc4cada);
    this.bloque(CX - 3.1, CX + 3.1, Y + 8.6, TECHO, IZ, IZ + 0.3, 0xc4cada);
    // tabiques con puertas anchas (4 m) a arsenal y galería
    for (const [x0, x1] of [[-2.1, -1.5], [13.5, 14.1]]) {
      this.muro(x0, x1, Y, TECHO, -129.6, -123); this.muro(x0, x1, Y, TECHO, -119, IZ); this.muro(x0, x1, Y + 5, TECHO, -123, -119);
    }
    // muro de la sala del guardián, con un arco de 9 m
    this.muro(-7.5, CX - 4.5, Y, TECHO, -130.4, -129.6); this.muro(CX + 4.5, 19.5, Y, TECHO, -130.4, -129.6);
    this.muro(CX - 4.5, CX + 4.5, Y + 6.4, TECHO, -130.4, -129.6);
    for (const s of [-1, 1]) { this.cilindro(CX + s * 4.7, Y, -129.4, 0.55, 6.4, 0xd8deec, 10, 'piedra'); this.bloque(CX + s * 4.7 - 0.8, CX + s * 4.7 + 0.8, Y + 6.4, Y + 6.9, -130.5, -129.2, 0xe8b84a, 'liso'); }
    // columnas del gran salón y de la sala del guardián
    for (const [x, z] of [[2.5, -125.4], [9.5, -125.4], [-3.5, -133.5], [15.5, -133.5], [-3.5, -140], [15.5, -140]]) {
      this.cilindro(x, Y, z, 0.75, 10, 0xd0d6e6, 12, 'piedra', true);
      this.cilindro(x, Y, z, 1.0, 0.5, 0x8f97ab, 12); this.cilindro(x, Y + 4.6, z, 0.85, 0.25, 0xe8b84a, 12, 'liso');
    }
    // BALCONES del salón: escalera pegada a cada tabique y plataforma al fondo
    for (const [x0, x1, bx0, bx1] of [[-1.5, 0.3, -1.5, 1.3], [11.7, 13.5, 10.7, 13.5]]) {
      for (let i = 0; i < 8; i++) {
        const z1 = -123.4 - i * 0.5, top = SUELO + (i + 1) * 0.45;
        this.bloque(x0, x1, SUELO, top, z1 - 0.5, z1, 0xaab2c6); this.solido(x0, x1, Y - 0.5, top, z1 - 0.5, z1, 'stairs');
      }
      const top = SUELO + 3.6;
      this.bloque(bx0, bx1, top - 0.35, top, -129.6, -127.4, 0xaab2c6); this.solido(bx0, bx1, top - 0.35, top, -129.6, -127.4, 'static');
      const borde = bx0 < CX ? bx1 : bx0;
      this.bloque(borde - 0.1, borde + 0.1, top, top + 0.9, -129.6, -127.4, 0xe8b84a, 'liso'); this.solido(borde - 0.1, borde + 0.1, top, top + 0.9, -129.6, -127.4, 'rail');
    }
    // CÁMARA SECRETA: paredes, suelo y escalera
    this.muro(3, 4.6, SOTANO - 1, Y - 0.5, -130.6, -117.4, 0x8fa6c8); this.muro(19.2, 20.8, SOTANO - 1, Y - 0.5, -130.6, -117.4, 0x8fa6c8);
    this.muro(4.6, 19.2, SOTANO - 1, Y - 0.5, -118.6, -117.4, 0x8fa6c8); this.muro(4.6, 19.2, SOTANO - 1, Y - 0.5, -130.6, -129.2, 0x8fa6c8);
    this.bloque(4.6, 19.2, SOTANO - 0.6, SOTANO, -129.2, -118.6, 0x7d8fb0); this.solido(4.6, 19.2, SOTANO - 0.6, SOTANO, -129.2, -118.6, 'static');
    for (let i = 0; i < 10; i++) { // baja desde la galería hacia el fondo
      const z1 = -123.5 - i * 0.57, top = SUELO - (i + 1) * 0.46;
      if (top <= SOTANO + 0.05) break;
      this.bloque(16.6, 19.2, SOTANO, top, z1 - 0.57, z1, 0x8fa0bc); this.solido(16.6, 19.2, SOTANO, top, z1 - 0.57, z1, 'stairs');
    }
    // desafío: tres plataformas de hielo cada vez más altas, separadas por saltos
    [[13.4, 0.6], [10.4, 1.15], [7.4, 1.7]].forEach(([x, h]) => {
      this.bloque(x - 0.9, x + 0.9, SOTANO + h - 0.35, SOTANO + h, -125.2, -122.8, 0x9fe4ff, 'liso');
      this.solido(x - 0.9, x + 0.9, SOTANO + h - 0.35, SOTANO + h, -125.2, -122.8, 'static');
    });
    // santuario del huevo: dos gradas redondas y pedestal
    for (const [r, h] of [[3.6, 0.38], [2.6, 0.72]]) {
      this.cilindro(HUEVO.x, SUELO - 0.02, HUEVO.z, r, h, 0xc9d0e2, 28);
      const s = this.K.solid(HUEVO.x - r, HUEVO.x + r, Y - 0.5, SUELO + h - 0.02, HUEVO.z - r, HUEVO.z + r, 'static'); s.round = true; s.step = 0.45;
      this.cilindro(HUEVO.x, SUELO + h - 0.07, HUEVO.z, r + 0.04, 0.06, 0xffd36a, 28, 'liso');
    }
    this.cilindro(HUEVO.x, SUELO + 0.7, HUEVO.z, 0.55, 0.75, 0xeef2fa, 8);
    this.cilindro(HUEVO.x, SUELO + 1.4, HUEVO.z, 0.75, 0.14, 0xffd36a, 8, 'liso');
    this.solido(HUEVO.x - 0.5, HUEVO.x + 0.5, Y, SUELO + 1.5, HUEVO.z - 0.5, HUEVO.z + 0.5, 'tree');
  }

  construirDecorado() {
    const g = this.g;
    // alfombra azul con ribete dorado desde la puerta hasta el santuario
    this.bloque(CX - 1.7, CX + 1.7, SUELO, SUELO + 0.015, -135.7, IZ, 0xe0a83a, 'liso');
    this.bloque(CX - 1.45, CX + 1.45, SUELO, SUELO + 0.025, -135.7, IZ, 0x23479c, 'liso');
    // vidrieras y estandartes
    const vid = new THREE.MeshBasicMaterial({ map: vidriera(), transparent: true, alphaTest: 0.5 });
    const ban = new THREE.MeshBasicMaterial({ map: estandarte(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, color: 0xcfd6e8 });
    const plano = (w, h, mat, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 6, 10), mat); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; };
    for (const x of [1.5, CX, 10.5]) plano(2, 4.6, vid, x, Y + 5.4, -142.96, 0);
    for (const z of [-135, -139]) { plano(1.6, 3.6, vid, -7.46, Y + 5, z, Math.PI / 2); plano(1.6, 3.6, vid, 19.46, Y + 5, z, -Math.PI / 2); }
    for (const [x, z, ry] of [[-1.44, -125, Math.PI / 2], [13.44, -125, -Math.PI / 2], [-1.5 + 0.1, -128.6, Math.PI / 2], [13.4, -128.6, -Math.PI / 2],
      [-1.5, -130.45, Math.PI], [13.5, -130.45, Math.PI], [3.2, -142.9, 0], [8.8, -142.9, 0]]) this.ondas.push(plano(1.5, 3.8, ban, x, Y + 6.6, z, ry));
    // antorchas con llama animada
    const mPalo = new THREE.MeshBasicMaterial({ color: 0x3a2a1c });
    for (const a of this.puntosAntorcha) {
      const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.7, 6), mPalo); palo.position.set(a.x, a.y - 0.45, a.z); g.add(palo);
      const f = brillo(0xff9a32, 1.2); f.position.set(a.x, a.y, a.z); g.add(f); this.llamas.push(f);
      const nucleo = brillo(0xfff0b0, 0.45); nucleo.position.set(a.x, a.y, a.z); g.add(nucleo);
    }
    // cristales de hielo integrados en rincones y junto al santuario
    const hielo = new THREE.MeshBasicMaterial({ color: 0x8fdcff }), oct = new THREE.OctahedronGeometry(1, 0);
    for (const [x, z, y, n] of [[-7, -142.4, SUELO, 7], [19, -142.4, SUELO, 7], [-7, -131, SUELO, 4], [19, -131, SUELO, 4], [1.6, -141.8, SUELO, 5], [10.4, -141.8, SUELO, 5], [5.2, -128.4, SOTANO, 6], [18.4, -119.2, SOTANO, 6], [5.4, -119.4, SOTANO, 8]]) {
      for (let i = 0; i < n; i++) {
        const h = 0.3 + az() * 1.0, m = new THREE.Mesh(oct, hielo); m.scale.set(h * 0.2, h, h * 0.2);
        m.position.set(x + (az() - 0.5) * 1.1, y + h * 0.55, z + (az() - 0.5) * 0.9); m.rotation.set((az() - 0.5) * 0.7, az() * 3, (az() - 0.5) * 0.7); g.add(m);
      }
      const l = brillo(0x58c8ff, 2.2); l.position.set(x, y + 0.6, z); l.material.opacity = 0.35; g.add(l);
    }
    // halo del santuario
    const halo = brillo(0xbfe4ff, 5); halo.position.set(HUEVO.x, HUEVO.y, HUEVO.z); halo.material.opacity = 0.4; g.add(halo);
    const columna = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.3, 8, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    columna.position.set(HUEVO.x, SUELO + 4.6, HUEVO.z); g.add(columna);
    // ARSENAL: armeros, escudos, armaduras y cofres
    const acero = 0xc9d2e4, oro = 0xe8b84a;
    for (const z of [-120.5, -123.5]) { // armaduras sobre peana
      this.cilindro(-6.8, SUELO, z, 0.45, 0.2, 0x6a7286, 10);
      this.cilindro(-6.8, SUELO + 0.2, z, 0.2, 0.9, acero, 8, 'liso'); this.cilindro(-6.8, SUELO + 1.1, z, 0.36, 0.8, acero, 8, 'liso');
      const casco = new THREE.SphereGeometry(0.27, 10, 8); casco.translate(-6.8, SUELO + 2.18, z); this.geo('liso', casco, acero);
      this.solido(-7.3, -6.3, Y, SUELO + 2.4, z - 0.45, z + 0.45, 'tree');
    }
    this.bloque(-7.45, -7.25, SUELO + 1.9, SUELO + 2.1, -128.6, -125.4, 0x6a4a2c, 'madera');
    for (let k = 0; k < 5; k++) { const z = -128.2 + k * 0.62; this.bloque(-7.28, -7.2, SUELO + 0.5, SUELO + 2.6, z - 0.05, z + 0.05, acero, 'liso'); this.bloque(-7.3, -7.18, SUELO + 2.2, SUELO + 2.3, z - 0.2, z + 0.2, oro, 'liso'); }
    for (const x of [-6, -3.8]) {
      const e = new THREE.CylinderGeometry(0.6, 0.6, 0.12, 18); e.rotateX(Math.PI / 2); e.translate(x, SUELO + 2.6, -129.52); this.geo('liso', e, 0x2a52ad);
      const u = new THREE.CylinderGeometry(0.2, 0.2, 0.18, 12); u.rotateX(Math.PI / 2); u.translate(x, SUELO + 2.6, -129.48); this.geo('liso', u, oro);
    }
    const cofre = (x, z, y = SUELO) => {
      this.bloque(x - 0.6, x + 0.6, y, y + 0.55, z - 0.4, z + 0.4, 0xc89466, 'madera');
      this.bloque(x - 0.62, x + 0.62, y + 0.55, y + 0.75, z - 0.42, z + 0.42, 0xa8764a, 'madera');
      this.bloque(x - 0.08, x + 0.08, y + 0.35, y + 0.7, z - 0.46, z + 0.46, oro, 'liso');
      this.solido(x - 0.6, x + 0.6, y - 0.1, y + 0.75, z - 0.42, z + 0.42, 'static');
    };
    cofre(-5.6, -128.7); cofre(-3.4, -128.7); cofre(18.6, -128.6);
    cofre(7.4, -124, SOTANO + 1.7);
    // galería: estantería y mesa (decorado secreto junto a la palanca)
    this.muro(14.1, 14.6, SUELO, SUELO + 3, -128.8, -126.6, 0x9a7a5a);
    for (let k = 0; k < 4; k++) this.bloque(14.6, 14.75, SUELO + 0.5 + k * 0.65, SUELO + 1 + k * 0.65, -128.6, -126.8, [0x7a2f36, 0x2f5a8a, 0x3f7a4a, 0x8a6a2a][k], 'liso');
    const pal = new THREE.Group(); pal.position.set(19.3, SUELO + 1.3, -122.4); g.add(pal);
    const mango = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 8), new THREE.MeshBasicMaterial({ color: 0xe8b84a })); mango.position.y = 0.35; pal.add(mango);
    const pomo = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0x6fd8ff })); pomo.position.y = 0.78; pal.add(pomo);
    pal.rotation.z = 0.5; this.mango = pal;
    // trampilla de la escalera secreta
    this.tapaG = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.14, 6.1), new THREE.MeshBasicMaterial({ color: 0x57607a })); this.tapaG.position.set(18.05, SUELO - 0.05, -126.55); g.add(this.tapaG);
    this.tapaS = this.K.solid(16.6, 19.5, Y - 0.3, SUELO, -129.6, -123.5, 'static');
    // engranajes del mecanismo en la cámara
    for (const [x, y, r] of [[9, SOTANO + 2.6, 1.1], [10.9, SOTANO + 1.7, 0.7]]) {
      const w = new THREE.Group(); w.position.set(x, y, -129.05); g.add(w);
      const m = new THREE.MeshBasicMaterial({ color: 0x9a7a3a });
      w.add(new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.13, 6, 24), m));
      for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(r * 2.3, r * 0.14, 0.1), m); b.rotation.z = (k / 6) * Math.PI; w.add(b); }
      this.ruedas.push(w);
    }
    // motas de polvo de escarcha
    const n = 160, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.set([-7 + az() * 26, Y + 0.5 + az() * 8, -142 + az() * 23], i * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.motas = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xcfe8ff, size: 0.07, transparent: true, opacity: 0.5, depthWrite: false }));
    g.add(this.motas);
  }

  construirPuerta() {
    const f = this.fuera, mm = madera(); mm.repeat.set(0.45, 0.3);
    const mat = new THREE.MeshBasicMaterial({ map: mm, color: 0x8a7a70 }), hierro = new THREE.MeshBasicMaterial({ color: 0x3a3f4a }), remache = new THREE.MeshBasicMaterial({ color: 0x8c93a3 });
    const W = 3.05, H0 = 5.8, HA = 2.6; // alto recto y flecha del arco
    this.hojas = [-1, 1].map((s) => {
      const piv = new THREE.Group(); piv.position.set(CX + s * W, Y + 0.05, PUERTA_Z); f.add(piv);
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(W, 0); sh.lineTo(W, H0 + HA); sh.quadraticCurveTo(W * 0.35, H0 + HA * 0.8, 0, H0); sh.lineTo(0, 0);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }); geo.translate(0, 0, -0.15);
      const hoja = new THREE.Group(); hoja.scale.x = -s; piv.add(hoja); // la bisagra queda en x = 0 de cada hoja
      const m = new THREE.Mesh(geo, mat); hoja.add(m); mat.side = THREE.DoubleSide;
      for (const y of [0.8, 2.9, 5]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(W - 0.15, 0.28, 0.38), hierro); b.position.set(W / 2, y, 0); hoja.add(b);
        for (let k = 0; k < 6; k++) for (const z of [-0.21, 0.21]) { const r = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), remache); r.position.set(0.3 + k * 0.5, y, z); hoja.add(r); }
        const bis = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.55, 8), hierro); bis.position.set(0.02, y, 0.12); hoja.add(bis);
      }
      for (const z of [-0.24, 0.24]) { const a = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.055, 6, 18), remache); a.position.set(W - 0.45, 2.1, z); hoja.add(a); }
      return { piv, s };
    });
    // rastrillo
    const r = this.rastrillo = new THREE.Group(); r.position.set(CX, Y, -116.6); f.add(r);
    for (let x = -2.8; x <= 2.81; x += 0.7) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6.4, 6), hierro); b.position.set(x, 3.4, 0); r.add(b);
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 6), remache); p.position.set(x, 0.14, 0); p.rotation.x = Math.PI; r.add(p);
    }
    for (const y of [1, 2.6, 4.2, 5.8]) { const b = new THREE.Mesh(new THREE.BoxGeometry(6, 0.14, 0.12), hierro); b.position.set(0, y, 0); r.add(b); }
    // faroles a los lados
    for (const s of [-1, 1]) {
      const caja = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.34), hierro); caja.position.set(CX + s * 3.9, Y + 3.3, -114.9); f.add(caja);
      const l = brillo(0xffb04a, 1.5); l.position.set(CX + s * 3.9, Y + 3.3, -114.65); f.add(l); this.llamas.push(l);
    }
    // jambas y dintel de la fachada (colisión); el modelo pone la imagen
    for (const [a, b, z] of [[3.1, 6, -115.4], [6, 12, -112.6], [12, 15.8, -116]]) for (const s of [-1, 1]) {
      const x0 = CX + Math.min(s * a, s * b), x1 = CX + Math.max(s * a, s * b); this.solido(x0, x1, Y - 2, Y + 19, IZ, z);
    }
    this.solido(CX - 3.1, CX + 3.1, Y + 8.6, Y + 19, IZ, -115.4);
    this.cierre = this.solido(CX - 3.1, CX + 3.1, Y - 1, Y + 8.6, -117.6, -117);
    this.hojasS = [-1, 1].map((s) => this.solido(CX + Math.min(s * 2.7, s * 3.1), CX + Math.max(s * 2.7, s * 3.1), -999, -998, -120.4, IZ));
  }

  /* ---------- ciclo del juego (mismo gancho que el faro y la Esfinge: E) ---------- */
  ante(P) { return Math.abs(P.pos.x - CX) < 4.5 && P.pos.z < -110 && P.pos.z > -117.2 && Math.abs(P.pos.y - Y) < 2.5; }
  junto(P) { return Math.hypot(P.pos.x - 19.3, P.pos.z + 122.4) < 2.4 && Math.abs(P.pos.y - SUELO) < 1.5; }
  prompt(game, KEY) {
    const P = game.player;
    if (!this.pide && this.ante(P)) return `${KEY('E', '🏰')} Abrir las puertas del castillo`;
    if (!this.palanca && this.junto(P)) return `${KEY('E', '⚙️')} Accionar la palanca`;
    return null;
  }
  interact(game) {
    const P = game.player;
    if (P.fly || P.driving) return false;
    if (!this.pide && this.ante(P)) {
      this.pide = true; audio.porton();
      ui.banner('find', '🏰 El castillo de hielo', 'Las puertas se abren: el huevo espera en el santuario del fondo');
      this.soldados(game);
      return true;
    }
    if (!this.palanca && this.junto(P)) {
      this.palanca = true; audio.porton();
      ui.banner('good', '⚙️ ¡Pasadizo secreto!', 'Se ha abierto una escalera en la galería');
      return true;
    }
    return false;
  }
  // dos jetis de ronda en el salón (no custodian el huevo)
  soldados(game) {
    if (this.tropa) return;
    const glb = modeloEnemigo('ice', false);
    this.tropa = [[3.8, -127.8], [8.2, -127.8]].map(([x, z]) => {
      const o = new Guardian(game.combat, new THREE.Vector3(x, SUELO, z), new THREE.Vector3(x, SUELO, z), false, glb);
      game.combat.orcs.push(o);
      return o;
    });
  }
  update(dt, game) {
    this.t += dt;
    if (this.pide) this.abre = Math.min(1, this.abre + dt / 3.4);
    const r = clamp(this.abre / 0.45, 0, 1), h = clamp((this.abre - 0.4) / 0.6, 0, 1), suave = h * h * (3 - 2 * h);
    this.rastrillo.position.y = Y + r * 6.6;
    for (const o of this.hojas) o.piv.rotation.y = -o.s * suave * 1.5; // hacia dentro
    const abierta = this.abre > 0.85;
    this.cierre.y0 = abierta ? -999 : Y - 1; this.cierre.y1 = abierta ? -998 : Y + 8.6;
    for (const s of this.hojasS) { s.y0 = abierta ? Y : -999; s.y1 = abierta ? Y + 6 : -998; }
    if (this.palanca) this.trampa = Math.min(1, this.trampa + dt / 1.8);
    this.mango.rotation.z = damp(this.mango.rotation.z, this.palanca ? -0.5 : 0.5, 6, dt);
    this.tapaG.position.z = -126.55 - this.trampa * 6; this.tapaG.visible = this.trampa < 0.98;
    const paso = this.trampa > 0.7;
    this.tapaS.y0 = paso ? -999 : Y - 0.3; this.tapaS.y1 = paso ? -998 : SUELO;
    if (!this.g.visible) return;
    for (let i = 0; i < this.llamas.length; i++) this.llamas[i].scale.setScalar(1.2 + 0.09 * Math.sin(this.t * 7 + i * 2) + 0.06 * Math.sin(this.t * 13 + i));
    this.ondas.forEach((m, i) => {
      const p = m.geometry.attributes.position;
      for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(this.t * 1.6 + i + p.getY(k) * 1.4) * 0.05 * (1.9 - p.getY(k)));
      p.needsUpdate = true;
    });
    this.ruedas.forEach((w, i) => { w.rotation.z += dt * (this.palanca ? (i ? -0.9 : 0.55) : 0); });
    this.motas.position.y = Math.sin(this.t * 0.3) * 0.25;
  }
  camara(game) {
    const c = game.camera.position, dentro = c.z < -117.4 && Math.abs(c.x - CX) < 15.8 && c.y < TECHO + 1;
    const cerca = this.abre > 0 && c.z < -55 && Math.abs(c.x - CX) < 40;
    this.g.visible = dentro || cerca;
    if (this.cascara) this.cascara.visible = !dentro;
    if (dentro !== this.dentro) {
      this.dentro = dentro; audio.cueva(dentro);
      if (game.world.rain) game.world.rain.lines.visible = !dentro;
    }
  }
  reset(game) {
    this.abre = 0; this.pide = false; this.palanca = false; this.trampa = 0; this.tropa = null;
    if (this.dentro) { audio.cueva(false); if (game.world.rain) game.world.rain.lines.visible = true; }
    this.dentro = false; this.g.visible = false; if (this.cascara) this.cascara.visible = true;
    this.update(0, game);
  }

  // la cámara se queda en la estancia donde está el héroe (no atraviesa paredes ni techo)
  camCaja(t, d) {
    if (!enCastillo(t.x, t.z) || t.z > -118.8) return false;
    const abajo = t.y < Y + 0.6 && t.x > 3 && t.x < 20 && this.trampa > 0.5;
    let b = null, mejor = 1e9;
    for (const [nombre, r] of Object.entries(SALAS)) {
      if ((nombre === 'camara') !== abajo) continue;
      const fuera = Math.max(r[0] - t.x, t.x - r[1], 0) + Math.max(r[2] - t.z, t.z - r[3], 0);
      if (fuera < mejor) { mejor = fuera; b = r; }
    }
    let x0 = b[0] + 0.45, x1 = b[1] - 0.45, z1 = b[3] - 0.45, alto = abajo ? Y - 0.8 : TECHO - 0.7;
    // frente a la puerta, la cámara puede quedarse en el vano (mira hacia dentro) en vez de aplastarse contra la fachada
    if (!abajo && d.z > z1 && Math.abs(t.x - CX) < 2.7) { x0 = CX - 2.4; x1 = CX + 2.4; z1 = -111; alto = Y + 5.6; }
    d.x = clamp(d.x, Math.min(x0, t.x), Math.max(x1, t.x));
    d.z = clamp(d.z, Math.min(b[2] + 0.45, t.z), Math.max(z1, t.z));
    const cerca = Math.max(0, 3.2 - Math.hypot(d.x - t.x, d.z - t.z)); // arrinconada: mira un poco desde arriba
    d.y = clamp(Math.max(d.y, t.y + 0.5 + cerca * 0.7), abajo ? SOTANO + 0.8 : SUELO + 0.8, alto);
    return true;
  }

  // recorta del modelo el hueco de la puerta (solo esos fragmentos); el resto del castillo queda igual
  recortar(cascara) {
    this.cascara = cascara;
    cascara.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material = o.material.clone();
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = 'varying vec3 vHueco;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          vec4 hw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            hw = instanceMatrix * hw;
          #endif
          vHueco = (modelMatrix * hw).xyz;`);
        sh.fragmentShader = 'varying vec3 vHueco;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float hx = vHueco.x - ${CX.toFixed(1)};
          if (abs(hx) < 3.08 && vHueco.z < -115.7 && vHueco.z > -119.5 && vHueco.y > ${(Y + 0.05).toFixed(2)} && vHueco.y < ${(Y + 6.2).toFixed(1)} + sqrt(max(0.0, 9.5 - hx * hx)) * 0.82) discard;`);
      };
      m.customProgramCacheKey = () => 'castillo-hueco';
    });
  }
}
