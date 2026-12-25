/* SEÑAL OFICIAL DE REFUGIO CATAC 7 — una sola para los nueve mundos.
   Panel con marco metálico biselado, letras con volumen, placa con el logotipo original (public/img/intro/logo.webp,
   sin redibujarlo: solo se recorta su margen transparente), luz LED, balizas y dos postes con zapata en el suelo.
   El origen del grupo es el centro del panel, a ALTO metros del suelo. `ambientar(mundo)` añade el detalle de cada clima. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeCanvas, texFromCanvas } from './utils.js';

export const ALTO = 3.4;          // altura del centro del panel
export const POSTE_X = 1.92;      // postes, a cada lado
const LOGO = '/img/intro/logo.webp', CAJA = { x0: 65, x1: 1724, y0: 124, y1: 800, w: 1774, h: 887 };

let logoTex = null;
function logo() {
  if (!logoTex) {
    logoTex = new THREE.TextureLoader().load(LOGO);
    logoTex.colorSpace = THREE.SRGBColorSpace; logoTex.anisotropy = 4;
    logoTex.repeat.set((CAJA.x1 - CAJA.x0) / CAJA.w, (CAJA.y1 - CAJA.y0) / CAJA.h);
    logoTex.offset.set(CAJA.x0 / CAJA.w, 1 - CAJA.y1 / CAJA.h);
  }
  return logoTex;
}

// junta en una sola malla las piezas que comparten material (menos llamadas de dibujo en el móvil)
function fundir(grupo) {
  const por = new Map();
  for (const m of grupo.children) if (m.isMesh) (por.get(m.material) || por.set(m.material, []).get(m.material)).push(m);
  for (const [mat, lista] of por) {
    if (lista.length < 2) continue;
    const geos = lista.map((m) => { m.updateMatrix(); const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); return g.applyMatrix4(m.matrix); });
    const una = new THREE.Mesh(mergeGeometries(geos), mat); una.castShadow = una.receiveShadow = true;
    for (const m of lista) { grupo.remove(m); m.geometry.dispose(); }
    for (const g of geos) g.dispose();
    grupo.add(una);
  }
}

/* ---- formas ---- */
function chaflan(w, h, c) { // rectángulo con las esquinas cortadas, centrado
  const x = w / 2, y = h / 2;
  return new THREE.Shape([[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]].map(([a, b]) => new THREE.Vector2(a, b)));
}
const losa = (w, h, c, fondo, bisel = 0.025) => {
  const g = new THREE.ExtrudeGeometry(chaflan(w - bisel * 2, h - bisel * 2, c), { depth: fondo - bisel * 2, bevelEnabled: true, bevelThickness: bisel, bevelSize: bisel, bevelSegments: 2 });
  g.translate(0, 0, -(fondo - bisel * 2) / 2);
  return g;
};
// tipografía propia (altura 1): [ancho, contorno, hueco]
const LETRAS = {
  R: [0.74, '0 0,0 1,.56 1,.74 .83,.74 .55,.6 .42,.76 0,.51 0,.37 .39,.23 .39,.23 0', '.23 .59,.51 .59,.51 .8,.23 .8'],
  E: [0.66, '0 0,0 1,.66 1,.66 .79,.23 .79,.23 .61,.57 .61,.57 .4,.23 .4,.23 .21,.66 .21,.66 0'],
  F: [0.66, '0 0,0 1,.66 1,.66 .79,.23 .79,.23 .6,.57 .6,.57 .39,.23 .39,.23 0'],
  U: [0.76, '.15 0,0 .15,0 1,.23 1,.23 .27,.29 .21,.47 .21,.53 .27,.53 1,.76 1,.76 .15,.61 0'],
  G: [0.74, '.16 0,0 .16,0 .84,.16 1,.6 1,.74 .86,.74 .72,.51 .72,.51 .79,.23 .79,.23 .21,.51 .21,.51 .39,.38 .39,.38 .58,.74 .58,.74 .14,.6 0'],
  I: [0.24, '0 0,0 1,.24 1,.24 0'],
  O: [0.76, '.16 0,0 .16,0 .84,.16 1,.6 1,.76 .84,.76 .16,.6 0', '.23 .26,.28 .21,.48 .21,.53 .26,.53 .74,.48 .79,.28 .79,.23 .74'],
};
const puntos = (s) => s.split(',').map((p) => new THREE.Vector2(...p.split(' ').map(Number)));
function rotulo(texto, alto, sep = 0.15) {
  const ancho = [...texto].reduce((a, c) => a + LETRAS[c][0], 0) + sep * (texto.length - 1);
  const formas = []; let x = -ancho / 2;
  for (const c of texto) {
    const [w, fuera, hueco] = LETRAS[c];
    const mover = (v) => new THREE.Vector2((v.x + x) * alto, (v.y - 0.5) * alto);
    const f = new THREE.Shape(puntos(fuera).map(mover));
    if (hueco) f.holes.push(new THREE.Path(puntos(hueco).map(mover)));
    formas.push(f); x += w + sep;
  }
  return new THREE.ExtrudeGeometry(formas, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.014, bevelSegments: 2 });
}

function caraPanel() { // fondo del panel: azul de rescate, trama técnica, franja de emergencia y rótulo menor
  const c = makeCanvas(1024, 320), g = c.getContext('2d');
  const d = g.createLinearGradient(0, 0, 0, 320); d.addColorStop(0, '#17366a'); d.addColorStop(1, '#081630'); g.fillStyle = d; g.fillRect(0, 0, 1024, 320);
  g.strokeStyle = 'rgba(120,190,255,0.10)'; g.lineWidth = 2;
  for (let x = -320; x < 1024; x += 34) { g.beginPath(); g.moveTo(x, 320); g.lineTo(x + 320, 0); g.stroke(); }
  g.save(); g.beginPath(); g.rect(0, 282, 1024, 38); g.clip(); g.fillStyle = '#ff9a1f'; g.fillRect(0, 282, 1024, 38); g.fillStyle = '#10141c';
  for (let x = -40; x < 1060; x += 58) { g.beginPath(); g.moveTo(x, 320); g.lineTo(x + 26, 320); g.lineTo(x + 64, 282); g.lineTo(x + 38, 282); g.fill(); }
  g.restore();
  g.fillStyle = '#8fd4ff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P U N T O   D E   R E S C A T E', 512, 248);
  g.strokeStyle = '#3aa8ff'; g.lineWidth = 6; g.strokeRect(14, 14, 996, 256);
  return texFromCanvas(c);
}

export function crearCartel() {
  const raiz = new THREE.Group(); raiz.name = 'cartel-catac7';
  const metal = new THREE.MeshStandardMaterial({ color: 0x8e9aaa, metalness: 0.55, roughness: 0.34, emissive: 0x10141a });
  const oscuro = new THREE.MeshStandardMaterial({ color: 0x252d3a, metalness: 0.5, roughness: 0.45 });
  const hormigon = new THREE.MeshStandardMaterial({ color: 0x8d8f94, roughness: 0.95 });
  const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4fd2ff).multiplyScalar(1.35), toneMapped: false });
  const ambar = new THREE.MeshBasicMaterial({ color: 0xffa424, toneMapped: false });
  const pon = (geo, mat, x = 0, y = 0, z = 0, padre = raiz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; padre.add(m); return m; };
  const caja = (w, h, d) => new THREE.BoxGeometry(w, h, d), cil = (r, h, n = 10, r2 = r) => new THREE.CylinderGeometry(r, r2, h, n);

  // panel: marco macizo, fondo hundido y cara delantera
  pon(losa(4.4, 1.56, 0.22, 0.24), metal);
  pon(losa(4.2, 1.38, 0.17, 0.06, 0.01), oscuro, 0, 0, 0.1);
  const cara = new THREE.Mesh(new THREE.PlaneGeometry(4.08, 1.26), new THREE.MeshBasicMaterial({ map: caraPanel(), toneMapped: false, color: 0xd8d8d8 }));
  cara.position.z = 0.135; raiz.add(cara);
  pon(rotulo('REFUGIO', 0.62), new THREE.MeshStandardMaterial({ color: 0xf6f8fb, roughness: 0.35, metalness: 0.15, emissive: 0x8a929c }), 0, 0.14, 0.14);
  for (const s of [-1, 1]) pon(caja(3.7, 0.035, 0.03), led, 0, s * 0.722, 0.125);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) pon(cil(0.038, 0.04, 8), oscuro, sx * 2.02, sy * 0.6, 0.13).rotation.x = Math.PI / 2;
  // parte trasera: nervios de refuerzo
  for (const x of [-1.2, 0, 1.2]) pon(caja(0.12, 1.2, 0.07), oscuro, x, 0, -0.14);

  // placa superior con el logotipo original
  pon(losa(2.14, 0.94, 0.3, 0.2), metal, 0, 1.17, -0.01);
  pon(losa(1.96, 0.78, 0.24, 0.05, 0.008), oscuro, 0, 1.17, 0.085);
  const w = 1.76, h = w * (CAJA.y1 - CAJA.y0) / (CAJA.x1 - CAJA.x0);
  const marca = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: logo(), transparent: true, alphaTest: 0.04, toneMapped: false }));
  marca.position.set(0, 1.17, 0.125); raiz.add(marca);

  // balizas de emergencia (parpadeo suave, sin partículas)
  for (const s of [-1, 1]) {
    pon(cil(0.1, 0.06, 12), oscuro, s * 1.92, 0.81, 0);
    const b = pon(new THREE.SphereGeometry(0.08, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), ambar.clone(), s * 1.92, 0.84, 0);
    b.castShadow = false;
    b.onBeforeRender = () => { b.material.color.setHex(0xffa424).multiplyScalar(0.75 + 0.75 * Math.max(0, Math.sin(performance.now() / 420 + (s > 0 ? Math.PI : 0)))); };
  }

  // postes abrazados al panel, travesaño y zapatas apoyadas en el suelo
  const suelo = -ALTO, largo = ALTO + 0.45;
  for (const s of [-1, 1]) {
    const x = s * POSTE_X;
    pon(caja(0.17, largo, 0.14), metal, x, suelo + largo / 2, -0.19);
    for (const y of [-0.5, 0.36]) pon(caja(0.3, 0.11, 0.1), oscuro, x, y, -0.13);
    pon(cil(0.27, 0.16, 8, 0.34), hormigon, x, suelo + 0.08, -0.19);
    pon(caja(0.34, 0.05, 0.34), oscuro, x, suelo + 0.18, -0.19);
    for (const a of [-1, 1]) for (const b of [-1, 1]) pon(cil(0.028, 0.05, 6), metal, x + a * 0.12, suelo + 0.22, -0.19 + b * 0.12);
    pon(caja(0.07, 0.42, 0.05), oscuro, x - s * 0.13, -0.93, -0.19).rotation.z = s * 0.62; // cartela bajo el panel
  }
  pon(cil(0.045, POSTE_X * 2, 8), oscuro, 0, -1.75, -0.19).rotation.z = Math.PI / 2;

  // adaptación de cada mundo: mismo cartel, mismo diseño; solo acabado y protecciones
  const extra = new THREE.Group(); raiz.add(extra);
  const TONO = { campfire: 0x97806c, ice: 0xb4c6da, sandstorm: 0xb5a07c, hurricane: 0x728899, rockslide: 0x7b7d84, quake: 0x8e9aaa, fire: 0x6e5a54, flood: 0x6c9aa8, extreme: 0x5e5874 };
  const matDe = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
  function ambientar(mundo) {
    for (const o of [...extra.children]) { extra.remove(o); o.geometry.dispose(); if (o.material !== oscuro && o.material !== hormigon) o.material.dispose(); }
    metal.color.setHex(TONO[mundo] ?? 0x8e9aaa);
    metal.roughness = mundo === 'flood' || mundo === 'hurricane' ? 0.18 : mundo === 'sandstorm' || mundo === 'campfire' ? 0.55 : 0.34;
    const e = (geo, mat, x, y, z) => pon(geo, mat, x, y, z, extra);
    const montones = (mat, rx, ry) => { for (const s of [-1, 1]) e(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat, s * POSTE_X, suelo, -0.19).scale.set(rx, ry, rx); };
    if (mundo === 'ice') { // nieve posada en los cantos y al pie
      const nieve = matDe(0xf6faff, { emissive: 0x2a3440 });
      for (let i = 0; i < 17; i++) { const x = -2 + i * 0.25, enPlaca = Math.abs(x) < 1.1; if (!enPlaca) e(new THREE.SphereGeometry(1, 8, 6), nieve, x, 0.775, 0).scale.set(0.18, 0.06 + (i % 3) * 0.018, 0.15); }
      for (let i = 0; i < 7; i++) e(new THREE.SphereGeometry(1, 8, 6), nieve, -0.72 + i * 0.24, 1.635, -0.01).scale.set(0.16, 0.055 + (i % 2) * 0.02, 0.12);
      montones(nieve, 0.52, 0.22);
    } else if (mundo === 'sandstorm') montones(matDe(0xd9b673), 0.6, 0.2);                       // arena acumulada
    else if (mundo === 'hurricane') for (const s of [-1, 1]) { // tornapuntas contra el viento, con su zapata
      e(cil(0.035, 3.35, 6), oscuro, s * (POSTE_X - 0.82), -1.95, -0.23).rotation.z = -s * 0.52;
      e(cil(0.13, 0.12, 8, 0.17), hormigon, s * 0.27, suelo + 0.06, -0.23);
    }
    else if (mundo === 'rockslide' || mundo === 'extreme') { // cantoneras atornilladas
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) e(losa(0.46, 0.3, 0.09, 0.3, 0.015), oscuro, sx * 2.02, sy * 0.66, -0.02);
    } else if (mundo === 'quake') { const goma = matDe(0x1b1d22), aviso = matDe(0xff9a1f); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) e(cil(0.19, 0.055, 14), k % 2 ? aviso : goma, s * POSTE_X, suelo + 0.3 + k * 0.07, -0.19); } // aisladores sísmicos
    else if (mundo === 'fire' || mundo === 'campfire') { // pantalla térmica bajo el panel
      e(caja(3.9, 0.07, 0.34), matDe(mundo === 'fire' ? 0x3a2c28 : 0x5a4638, { metalness: 0.6, roughness: 0.4 }), 0, -0.84, -0.02);
    } else if (mundo === 'flood') { const boya = matDe(0xff7a1a, { roughness: 0.45 }); for (const s of [-1, 1]) e(cil(0.19, 0.5, 14), boya, s * POSTE_X, suelo + 0.5, -0.19); } // defensas contra golpes de agua
    fundir(extra);
  }
  fundir(raiz);
  return { grupo: raiz, ambientar };
}
