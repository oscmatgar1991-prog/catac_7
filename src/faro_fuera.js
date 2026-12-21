// EXTERIOR del FARO de Hurricane: torre a franjas con zócalo de sillería, cornisas, ventanas, galería sobre ménsulas,
// linterna acristalada con haz giratorio y pórtico de entrada. Todo lo quieto se une por material (pocas llamadas de dibujo).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
export const RADIO_TRAMO = (i) => THREE.MathUtils.lerp(3.0, 2.1, i / 6);

// pintura o piedra envejecida: chorretones, desconchones y juntas dibujados
function textura(base, sillares) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.07})` : `rgba(255,255,255,${r() * 0.07})`; g.fillRect(r() * 256, r() * 256, 2 + r() * 7, 2 + r() * 7); }
  for (let i = 0; i < 46; i++) { const x = r() * 256, y = r() * 200, h = 24 + r() * 90, gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(60,48,36,.28)'); gr.addColorStop(1, 'rgba(60,48,36,0)'); g.fillStyle = gr; g.fillRect(x, y, 1 + r() * 4, h); }
  if (sillares) {
    g.strokeStyle = 'rgba(20,18,16,.55)'; g.lineWidth = 3;
    for (let f = 0; f < 6; f++) { g.beginPath(); g.moveTo(0, f * 43); g.lineTo(256, f * 43); g.stroke(); for (let k = 0; k < 5; k++) { const x = k * 56 + (f % 2) * 28; g.beginPath(); g.moveTo(x, f * 43); g.lineTo(x, f * 43 + 43); g.stroke(); } }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function construirFaro(F, { cx, cz, y, torre }) {
  const mat = (base, { rep = [3, 1], sillares = false, ...o } = {}) => { const map = textura(base, sillares); map.repeat.set(...rep); return new THREE.MeshStandardMaterial({ map, roughness: 0.85, ...o }); };
  const blanco = mat('#e9e4d6', { rep: [4, 1] }), rojo = mat('#b23428', { rep: [4, 1] }), piedra = mat('#8b857a', { rep: [6, 1], sillares: true });
  const oscuro = mat('#2b2c31', { rep: [2, 1], metalness: 0.5, roughness: 0.55 }), teja = mat('#8a3a2a', { rep: [6, 2] }), madera = mat('#6b4424', { rep: [1, 2] });
  const luzM = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  const sueltas = [];
  const pon = (geo, m, x, py, z, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, py, z); o.rotation.set(0, ry, rz, 'YXZ'); sueltas.push(o); return o; };
  const cil = (r0, r1, h, m, x, py, z, lados = 24) => pon(new THREE.CylinderGeometry(r1, r0, h, lados), m, x, py + h / 2, z);
  const caja = (w, h, d, m, x, py, z, ry = 0, rz = 0) => pon(new THREE.BoxGeometry(w, h, d), m, x, py, z, ry, rz);
  // punto de la torre: a = 0 mira al oeste (la puerta)
  const en = (a, r) => [cx - Math.cos(a) * r, cz + Math.sin(a) * r];

  // FRANJAS y cornisas
  const h = torre / 6;
  for (let i = 0; i < 6; i++) {
    const r = RADIO_TRAMO(i), arriba = i < 5 ? RADIO_TRAMO(i + 1) + 0.05 : r - 0.08;
    cil(r, arriba, h, i % 2 ? rojo : blanco, cx, y + i * h, cz);
    cil(r + 0.04, r + 0.2, 0.14, piedra, cx, y + (i + 1) * h - 0.2, cz);
    cil(r + 0.2, r + 0.08, 0.14, piedra, cx, y + (i + 1) * h - 0.06, cz);
  }
  // ZÓCALO de sillería, abierto por delante de la puerta
  const hueco = 0.36;
  pon(new THREE.CylinderGeometry(3.14, 3.22, 1.1, 32, 1, true, Math.PI * 1.5 + hueco, TAU - hueco * 2), piedra, cx, y + 0.55, cz);
  const anillo = new THREE.RingGeometry(2.9, 3.14, 32, 1, Math.PI + hueco, TAU - hueco * 2); anillo.rotateX(-Math.PI / 2); pon(anillo, piedra, cx, y + 1.1, cz);
  // VENTANAS con marco, alféizar y guardapolvo
  for (let k = 1; k <= 5; k++) {
    const hy = k * 4.2 + 0.3, a = k % 2 ? 0.5 : -0.5, r = RADIO_TRAMO(Math.min(5, Math.floor(hy / h))) - 0.03;
    for (const giro of [a, a + Math.PI]) {
      const pieza = (w, al, d, m, dy, dr) => { const [x, z] = en(giro, r + dr); caja(d, al, w, m, x, y + hy + dy, z, giro); };
      pieza(0.46, 0.8, 0.1, luzM, 0, 0); pieza(0.06, 0.8, 0.14, oscuro, 0, 0.02);
      for (const l of [-0.29, 0.29]) { const [x, z] = en(giro + l / r, r + 0.03); caja(0.16, 0.92, 0.12, piedra, x, y + hy, z, giro); }
      pieza(0.82, 0.12, 0.3, piedra, -0.5, 0.06); pieza(0.78, 0.16, 0.24, piedra, 0.5, 0.04);
    }
  }
  // GALERÍA sobre ménsulas, con barandilla
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, [x, z] = en(a, 2.45); caja(1.0, 0.22, 0.22, piedra, x, y + torre - 0.45, z, a, -0.55); }
  cil(2.9, 3.05, 0.22, piedra, cx, y + torre - 0.22, cz, 32);
  cil(3.05, 3.0, 0.4, oscuro, cx, y + torre, cz, 32);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, [x, z] = en(a, 2.9); cil(0.04, 0.04, 0.95, oscuro, x, y + torre + 0.4, z, 6); }
  for (const al of [0.9, 1.35]) { const t = new THREE.TorusGeometry(2.9, 0.045, 6, 48); t.rotateX(Math.PI / 2); pon(t, oscuro, cx, y + torre + al, cz); }
  // LINTERNA: montantes, cornisa, cúpula y pararrayos
  cil(1.85, 1.8, 0.45, piedra, cx, y + torre + 0.4, cz);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, [x, z] = en(a, 1.72); caja(0.1, 2.3, 0.1, oscuro, x, y + torre + 2.0, z, a); }
  cil(1.9, 2.1, 0.3, oscuro, cx, y + torre + 3.1, cz);
  const cupula = new THREE.SphereGeometry(1.95, 24, 8, 0, TAU, 0, Math.PI / 2); cupula.scale(1, 0.85, 1); pon(cupula, teja, cx, y + torre + 3.4, cz);
  cil(0.3, 0.18, 0.5, oscuro, cx, y + torre + 4.95, cz, 10); cil(0.04, 0.02, 1.4, oscuro, cx, y + torre + 5.4, cz, 6);
  const cristal = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 2.3, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.22, roughness: 0.1, metalness: 0.3, depthWrite: false }));
  cristal.position.set(cx, y + torre + 2.0, cz); F.add(cristal);
  // CASA DEL FARERO
  const casaZ = cz + 5.5;
  const casa = (rx, rz, al, m, py, r2 = 1) => { const o = pon(new THREE.CylinderGeometry(r2, 1, al, 12), m, cx, py + al / 2, casaZ); o.scale.set(rx, 1, rz); };
  casa(4.08, 3.28, 0.9, piedra, y - 0.5);
  casa(4, 3.2, 3.6, blanco, y - 0.5);
  casa(4.15, 3.35, 0.2, piedra, y + 3.0);
  casa(4.7, 3.8, 1.6, teja, y + 3.18, 0.05);
  caja(0.7, 1.5, 0.7, piedra, cx + 1.8, y + 4.4, casaZ + 0.6); caja(0.9, 0.2, 0.9, oscuro, cx + 1.8, y + 5.2, casaZ + 0.6);
  for (const s of [-1, 1]) { caja(0.12, 0.8, 0.6, luzM, cx + s * 3.98, y + 1.6, casaZ); caja(0.16, 0.1, 0.8, piedra, cx + s * 4.0, y + 1.13, casaZ); caja(0.16, 0.86, 0.08, madera, cx + s * 4.01, y + 1.6, casaZ); }
  // PÓRTICO: dos gradas, columnas, dintel, frontón y arco sobre la puerta
  caja(2.0, 0.3, 3.7, piedra, cx - 3.7, y - 0.03, cz); caja(0.55, 0.22, 3.2, piedra, cx - 4.92, y - 0.05, cz);
  for (const s of [-1.35, 1.35]) {
    caja(0.6, 0.3, 0.6, piedra, cx - 4.3, y + 0.39, cz + s);
    cil(0.22, 0.18, 2.55, blanco, cx - 4.3, y + 0.54, cz + s, 16);
    caja(0.55, 0.22, 0.55, piedra, cx - 4.3, y + 3.2, cz + s);
    caja(0.34, 3.0, 0.4, piedra, cx - 3.02, y + 1.6, cz + s * 0.82); // pilastra pegada a la torre
  }
  caja(2.0, 0.3, 3.35, piedra, cx - 3.6, y + 3.46, cz);
  const fronton = new THREE.Shape(); fronton.moveTo(-1.75, 0); fronton.lineTo(1.75, 0); fronton.lineTo(0, 0.95); fronton.closePath();
  const fg = new THREE.ExtrudeGeometry(fronton, { depth: 2.0, bevelEnabled: false }); fg.rotateY(Math.PI / 2); pon(fg, piedra, cx - 4.6, y + 3.61, cz);
  const largo = Math.hypot(1.85, 1.0);
  for (const s of [-1, 1]) { const o = caja(2.2, 0.16, largo, teja, cx - 3.65, y + 4.17, cz + s * 0.9); o.rotation.x = s * Math.atan2(1.0, 1.85); }
  const arco = new THREE.TorusGeometry(0.86, 0.14, 8, 20, Math.PI); arco.rotateY(Math.PI / 2); pon(arco, piedra, cx - 3.08, y + 2.55, cz);
  // faroles del pórtico
  for (const s of [-1.35, 1.35]) { caja(0.2, 0.34, 0.2, luzM, cx - 4.62, y + 2.3, cz + s); caja(0.3, 0.08, 0.3, oscuro, cx - 4.62, y + 2.52, cz + s); caja(0.34, 0.05, 0.05, oscuro, cx - 4.46, y + 2.56, cz + s); }

  // unir por material
  const porMat = new Map();
  for (const o of sueltas) {
    o.updateMatrix();
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix);
    if (!porMat.has(o.material)) porMat.set(o.material, []);
    porMat.get(o.material).push(geo); o.geometry.dispose();
  }
  for (const [m, geos] of porMat) { const o = new THREE.Mesh(mergeGeometries(geos), m); o.castShadow = o.receiveShadow = m !== luzM; F.add(o); geos.forEach((q) => q.dispose()); }
}

// haz que se desvanece hacia la punta (aditivo: el color se apaga hasta negro)
export function haz(largo, radio) {
  const geo = new THREE.ConeGeometry(radio, largo, 20, 8, true); geo.translate(0, -largo / 2, 0); geo.rotateZ(Math.PI / 2);
  const p = geo.attributes.position, cols = [];
  for (let i = 0; i < p.count; i++) { const k = Math.pow(Math.max(0, 1 - Math.abs(p.getX(i)) / largo), 1.6); cols.push(k, k * 0.93, k * 0.7); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
}
