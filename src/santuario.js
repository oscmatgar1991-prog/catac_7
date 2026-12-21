// SANTUARIO tras la cascada: forro de roca oscura tallada, cristales turquesa y luz dorada sobre el huevo.
// Las colisiones de la cueva y la posición del huevo NO cambian: esto es el acabado. Las caras miran hacia dentro, así que
// desde fuera (cámara al otro lado de un muro) no estorban.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { brillo } from './interiores.js';

export function santuario(K, scene, { x0, x1, z0, z1, floor, ceil, huevo }) {
  const G = new THREE.Group(); G.name = 'santuario'; scene.add(G);
  let s = 41; const az = () => (s = (s * 16807) % 2147483647) / 2147483647; // azar propio: no mueve nada del resto del mapa
  const ruido = (a, b) => Math.sin(a * 1.9 + b * 0.7) * 0.5 + Math.sin(a * 0.8 - b * 2.3) * 0.3 + Math.sin(a * 4.1 + b * 3.7) * 0.2;
  const roca = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.12, flatShading: true });

  // PAREDES Y TECHO: planos con relieve (poco abajo, donde se camina; más arriba) y estratos oscuros
  const pared = (ancho, alto, nx, ny, pos, ry, rx, fondo) => {
    const g = new THREE.PlaneGeometry(ancho, alto, nx, ny), p = g.attributes.position, cols = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getY(i), alturaRel = (v + alto / 2) / alto;
      const k = Math.max(0, ruido(u * 1.3, v * 1.6) * 0.5 + 0.5);
      p.setZ(i, k * (rx ? 0.55 : 0.1 + 0.55 * Math.max(0, alturaRel - 0.3)) + 0.02);
      const borde = 1 - 0.5 * Math.pow(Math.abs(u) / (ancho / 2), 6);
      c.setHSL(0.6, 0.12, (0.085 + 0.11 * k + 0.035 * Math.sin(v * 5 + u * 0.7)) * borde * (fondo ? 1.15 : 1));
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, roca); m.position.set(...pos); m.rotation.set(rx, ry, 0, 'YXZ'); m.receiveShadow = true; G.add(m);
  };
  const L = x1 - x0, W = z1 - z0, H = ceil - floor, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, ym = floor + H / 2;
  pared(W, H, 34, 18, [x0 + 0.02, ym, zm], Math.PI / 2, 0, true);
  pared(L, H, 36, 18, [xm, ym, z0 + 0.02], 0, 0);
  pared(L, H, 36, 18, [xm, ym, z1 - 0.02], Math.PI, 0);
  pared(L, W, 30, 28, [xm, ceil - 0.02, zm], 0, Math.PI / 2);

  // SUELO: losas de piedra oscura con el círculo ceremonial dorado alrededor del huevo
  const c = document.createElement('canvas'); c.width = 832; c.height = 768;
  const g = c.getContext('2d'), px = c.width / L;
  g.fillStyle = '#2b2f3a'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 260; i++) { const v = 34 + az() * 26; g.fillStyle = `rgb(${v},${v + 4},${v + 12})`; g.beginPath(); const x = az() * c.width, y = az() * c.height, r = 18 + az() * 44; for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * (0.6 + az() * 0.5), y + Math.sin(a) * r * (0.6 + az() * 0.5)); } g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; g.stroke(); }
  const hx = (huevo.x - x0) * px, hz = (huevo.z - z0) * px;
  g.strokeStyle = 'rgba(232,186,92,.9)';
  for (const [r, w] of [[1.25, 7], [1.95, 3], [2.55, 5]]) { g.lineWidth = w; g.beginPath(); g.arc(hx, hz, r * px, 0, 6.283); g.stroke(); }
  for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283; g.lineWidth = 3; g.beginPath(); g.moveTo(hx + Math.cos(a) * 1.95 * px, hz + Math.sin(a) * 1.95 * px); g.lineTo(hx + Math.cos(a) * 2.55 * px, hz + Math.sin(a) * 2.55 * px); g.stroke(); }
  g.strokeStyle = 'rgba(70,214,200,.55)'; g.lineWidth = 4;
  for (const lado of [-1, 1]) { g.beginPath(); g.moveTo(c.width, hz + lado * 40); for (let x = c.width; x > hx + 2.55 * px; x -= 50) g.lineTo(x, hz + lado * (40 + Math.sin(x * 0.03) * 9)); g.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(L, W), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.35 }));
  suelo.rotation.x = -Math.PI / 2; suelo.position.set(xm, floor + 0.02, zm); suelo.receiveShadow = true; G.add(suelo);
  // estrado bajo del altar (dos gradas que se suben andando)
  const piedra = new THREE.MeshStandardMaterial({ color: 0x3a3d4a, roughness: 0.6, metalness: 0.2, flatShading: true });
  const oro = new THREE.MeshStandardMaterial({ color: 0xd9a84a, emissive: 0x6a4608, roughness: 0.35, metalness: 0.7 });
  const disco = (r, alto, y) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.06, alto, 28), piedra); m.position.set(huevo.x, floor + y, huevo.z); m.receiveShadow = true; G.add(m);
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 6, 40), oro); t.rotation.x = Math.PI / 2; t.position.set(huevo.x, floor + y + alto / 2, huevo.z); G.add(t);
    const sol = K.solid(huevo.x - r, huevo.x + r, floor, floor + y + alto / 2, huevo.z - r, huevo.z + r, 'static'); sol.round = r - 0.1; sol.step = 0.5;
  };
  disco(1.5, 0.1, 0.05); disco(1.1, 0.1, 0.15);

  // CRISTALES turquesa en racimos pegados a las paredes, y estalactitas arriba
  const gema = new THREE.MeshStandardMaterial({ color: 0x4fe6d6, emissive: 0x158f86, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.86, flatShading: true });
  const cristales = [], picos = [];
  const punta = (r, h) => mergeGeometries([new THREE.CylinderGeometry(r, r * 1.15, h * 0.72, 6).translate(0, h * 0.36, 0), new THREE.ConeGeometry(r, h * 0.28, 6).translate(0, h * 0.86, 0)].map((q) => q.toNonIndexed()));
  const racimo = (x, y, z, dx, dz, tam) => {
    for (let i = 0; i < 5; i++) {
      const q = punta((0.05 + az() * 0.07) * tam, (0.35 + az() * 0.8) * tam);
      q.rotateX(dz * (0.15 + az() * 0.45) + (az() - 0.5) * 0.4); q.rotateZ(-dx * (0.15 + az() * 0.45) + (az() - 0.5) * 0.4);
      q.translate(x + (az() - 0.5) * 0.4 * Math.abs(dz), y, z + (az() - 0.5) * 0.4 * Math.abs(dx)); cristales.push(q);
    }
  };
  for (const x of [x0 + 1.2, x0 + 4.6, x0 + 8.2]) { racimo(x, floor, z0 + 0.12, 0, 0.5, 0.7); racimo(x + 1.3, floor, z1 - 0.12, 0, -0.5, 0.7); racimo(x + 0.7, floor + 2.6, z0 + 0.3, 0, 1, 0.9); racimo(x - 0.2, floor + 2.9, z1 - 0.3, 0, -1, 0.9); }
  for (const z of [z0 + 1, z1 - 1]) racimo(x0 + 0.5, floor, z, 0.6, 0, 1.5);
  racimo(x0 + 0.35, floor + 2.3, zm - 3, 1, 0, 1.1); racimo(x0 + 0.35, floor + 2.3, zm + 3, 1, 0, 1.1);
  for (let i = 0; i < 34; i++) {
    const h = 0.25 + az() * 0.8, x = x0 + 0.5 + az() * (L - 1), z = z0 + 0.6 + az() * (W - 1.2);
    if (Math.hypot(x - huevo.x, z - huevo.z) < 2) continue;
    picos.push(new THREE.ConeGeometry(0.09 + az() * 0.16, h, 6).rotateX(Math.PI).translate(x, ceil - 0.15 - h / 2, z).toNonIndexed());
  }
  // BOCA: peñascos que rematan los cantos rectos de los muros y el dintel (detrás de la cascada)
  for (const [x, y, z, r] of [[0.9, 0.5, -1, 1.15], [0.8, 2.2, -0.9, 0.95], [0.7, 3.8, -1.1, 1.1], [0.8, 0.6, W + 1, 1.15], [0.7, 2.3, W + 0.9, 0.95], [0.8, 4, W + 1.1, 1.1], [0.7, 6.3, -0.3, 1.0], [0.6, 6.6, 2.6, 0.85], [0.6, 6.7, 5.2, 0.8], [0.7, 6.6, 8, 0.9], [0.6, 6.5, 10.4, 0.85], [0.7, 6.3, W + 0.3, 1.0]]) {
    const q = new THREE.IcosahedronGeometry(r, 1).toNonIndexed(), p = q.attributes.position, cols = [], col = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const k = 1 + 0.22 * ruido(p.getX(i) * 3, p.getY(i) * 3 + p.getZ(i)); p.setXYZ(i, p.getX(i) * k * 0.7, p.getY(i) * k, p.getZ(i) * k); col.setHSL(0.08, 0.14, 0.2 + 0.07 * ruido(i, r)); cols.push(col.r, col.g, col.b); }
    q.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); q.computeVertexNormals(); q.translate(x1 + x - 0.3, floor + y, z0 + z);
    const m = new THREE.Mesh(q, roca); m.castShadow = true; G.add(m);
  }
  G.add(new THREE.Mesh(mergeGeometries(cristales), gema));
  G.add(new THREE.Mesh(mergeGeometries(picos), new THREE.MeshStandardMaterial({ color: 0x2a2d38, roughness: 0.8, flatShading: true })));
  for (const [x, z] of [[x0 + 1, z0 + 1], [x0 + 1, z1 - 1]]) { const l = brillo(0x3fe0d0, 2.6); l.position.set(x, floor + 0.9, z); l.material.opacity = 0.4; G.add(l); }

  // LUZ DORADA sobre el huevo: foco cálido, haces suaves desde el techo y halo
  const luz = new THREE.PointLight(0xffc25a, 9, 10, 1.5); luz.position.set(huevo.x + 0.9, huevo.y + 1.3, huevo.z); G.add(luz);
  const halo = brillo(0xffd27a, 3.4); halo.position.set(huevo.x, huevo.y + 0.1, huevo.z); halo.material.opacity = 0.45; G.add(halo);
  const alto = ceil - floor - 0.3;
  for (const [r0, r1, op] of [[0.25, 0.95, 0.16], [0.5, 1.5, 0.08]]) {
    const q = new THREE.CylinderGeometry(r0, r1, alto, 20, 6, true), p = q.attributes.position, cols = [];
    for (let i = 0; i < p.count; i++) { const k = 0.15 + 0.85 * ((p.getY(i) + alto / 2) / alto); cols.push(k, k * 0.78, k * 0.38); }
    q.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const m = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.position.set(huevo.x, floor + alto / 2 + 0.2, huevo.z); G.add(m);
  }
  // motas de luz que flotan despacio (doradas junto al huevo, turquesa en el resto)
  const motas = (n, color, cx, cz, rx, rz, tam) => {
    const q = new THREE.BufferGeometry(), a = [];
    for (let i = 0; i < n; i++) a.push(cx + (az() - 0.5) * rx, floor + 0.4 + az() * (H - 1), cz + (az() - 0.5) * rz);
    q.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    const pts = new THREE.Points(q, new THREE.PointsMaterial({ color, size: tam, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.onBeforeRender = () => { pts.position.y = Math.sin(performance.now() / 2600 + cx) * 0.18; };
    G.add(pts);
  };
  motas(40, 0xffd27a, huevo.x, huevo.z, 3, 3, 0.07);
  motas(60, 0x7ff0e4, xm, zm, L - 1, W - 1, 0.05);
}
