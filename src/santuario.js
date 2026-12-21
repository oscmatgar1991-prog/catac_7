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
  G.add(new THREE.Mesh(mergeGeometries(cristales), gema));
  G.add(new THREE.Mesh(mergeGeometries(picos), new THREE.MeshStandardMaterial({ color: 0x2a2d38, roughness: 0.8, flatShading: true })));
  for (const [x, z] of [[x0 + 1, z0 + 1], [x0 + 1, z1 - 1]]) { const l = brillo(0x3fe0d0, 2.6); l.position.set(x, floor + 0.9, z); l.material.opacity = 0.4; G.add(l); }

  // ALTAR ANTIGUO: dos columnas con runas a los lados del huevo y un mural dorado tallado detrás
  {
    const cara = (w, h, pintar, x, y, z) => {
      const l = document.createElement('canvas'); l.width = w; l.height = h; pintar(l.getContext('2d'));
      const t = new THREE.CanvasTexture(l); t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w / 110, h / 110), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
      m.position.set(x, y, z); m.rotation.y = Math.PI / 2; G.add(m); return m;
    };
    cara(440, 400, (q) => {
      q.strokeStyle = 'rgba(240,196,96,.95)'; q.lineCap = 'round'; q.translate(220, 215);
      for (const [r, w] of [[150, 7], [172, 3], [96, 4]]) { q.lineWidth = w; q.beginPath(); q.arc(0, 0, r, 0, 6.283); q.stroke(); }
      for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.283; q.lineWidth = k % 2 ? 3 : 6; q.beginPath(); q.moveTo(Math.cos(a) * 104, Math.sin(a) * 104); q.lineTo(Math.cos(a) * (k % 2 ? 132 : 148), Math.sin(a) * (k % 2 ? 132 : 148)); q.stroke(); }
      q.lineWidth = 6; q.beginPath(); q.moveTo(0, -76); q.bezierCurveTo(70, -60, 70, 74, 0, 74); q.bezierCurveTo(-70, 74, -70, -60, 0, -76); q.stroke();
    }, x0 + 0.62, floor + 2.9, huevo.z);
    for (const lado of [-1, 1]) {
      const cx = huevo.x - 0.5, cz = huevo.z + lado * 2.55;
      for (const [r, h, y] of [[0.5, 0.3, 0.15], [0.34, 2.5, 1.55], [0.46, 0.28, 2.94]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, h, 8), piedra); m.position.set(cx, floor + y, cz); m.castShadow = true; G.add(m); }
      const orbe = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), gema); orbe.position.set(cx, floor + 3.4, cz); G.add(orbe);
      const halo = brillo(0x58f0dc, 1.2); halo.position.copy(orbe.position); halo.material.opacity = 0.55; G.add(halo);
      cara(56, 230, (q) => {
        q.strokeStyle = 'rgba(110,240,220,.95)'; q.lineWidth = 4;
        for (let k = 0; k < 5; k++) { const y = 24 + k * 44; q.beginPath(); q.moveTo(14, y); q.lineTo(42, y + (k % 2 ? 6 : 20)); q.lineTo(14 + (k % 3) * 8, y + 28); q.stroke(); }
      }, cx + 0.37, floor + 1.55, cz);
      K.solid(cx - 0.4, cx + 0.4, floor - 1, floor + 3.1, cz - 0.4, cz + 0.4, 'tree');
    }
  }
  // AGUA QUIETA a lo largo de las paredes, con nenúfares luminosos
  {
    const agua = new THREE.MeshStandardMaterial({ color: 0x0f6f78, emissive: 0x06343a, roughness: 0.06, metalness: 0.6, transparent: true, opacity: 0.82 });
    for (const z of [z0 + 0.65, z1 - 0.65]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(L - 3, 1.3), agua); m.rotation.x = -Math.PI / 2; m.position.set(xm - 0.4, floor + 0.045, z); G.add(m);
      for (let i = 0; i < 7; i++) {
        const x = x0 + 2 + az() * (L - 4.5), hoja = new THREE.Mesh(new THREE.CircleGeometry(0.14 + az() * 0.14, 9), new THREE.MeshStandardMaterial({ color: 0x2f8f5a, emissive: 0x0d3a22, roughness: 0.6 }));
        hoja.rotation.x = -Math.PI / 2; hoja.position.set(x, floor + 0.06, z + (az() - 0.5) * 0.8); G.add(hoja);
        if (i % 3 === 0) { const f = brillo(0xff9ae0, 0.45); f.position.set(x, floor + 0.14, hoja.position.z); G.add(f); }
      }
    }
  }
  // SETAS luminosas en racimos y raíces que cuelgan de la bóveda, pegadas a las paredes
  {
    const tallo = new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.8 });
    const sombreros = [[0x6ae8ff, 0x1c7f96], [0xc79aff, 0x55309a], [0xffc46a, 0x8a5410]].map(([c, e]) => new THREE.MeshStandardMaterial({ color: c, emissive: e, roughness: 0.5 }));
    const domo = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), pie = new THREE.CylinderGeometry(0.6, 1, 1, 6);
    [[x0 + 0.9, z0 + 1.6], [x0 + 3.4, z1 - 1.5], [x0 + 6, z0 + 1.45], [x0 + 9.2, z1 - 1.5], [x0 + 10.6, z0 + 1.6], [x0 + 0.9, z1 - 1.7]].forEach(([x, z], n) => {
      for (let i = 0; i < 4; i++) {
        const h = 0.16 + az() * 0.42, r = 0.1 + az() * 0.16, px = x + (az() - 0.5) * 0.8, pz = z + (az() - 0.5) * 0.5;
        const t = new THREE.Mesh(pie, tallo); t.scale.set(r * 0.35, h, r * 0.35); t.position.set(px, floor + h / 2, pz); G.add(t);
        const s = new THREE.Mesh(domo, sombreros[n % 3]); s.scale.set(r, r * 0.7, r); s.position.set(px, floor + h, pz); G.add(s);
      }
    });
    const raiz = new THREE.MeshStandardMaterial({ color: 0x3f3226, roughness: 1 });
    for (let i = 0; i < 26; i++) {
      const lado = i % 2 ? z0 + 0.25 + az() * 0.6 : z1 - 0.25 - az() * 0.6, x = x0 + 0.6 + az() * (L - 2), h = 0.7 + az() * 1.7;
      const c = new THREE.CatmullRomCurve3([0, 1, 2, 3].map((k) => new THREE.Vector3(x + Math.sin(k * 2 + i) * 0.14, ceil - (k / 3) * h, lado + Math.cos(k * 2.6 + i) * 0.14)));
      G.add(new THREE.Mesh(new THREE.TubeGeometry(c, 8, 0.028, 5), raiz));
    }
  }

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
