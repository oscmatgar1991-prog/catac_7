// BOCAMINA de Rockslide: túnel corto excavado en la ladera (el terreno se rebaja en rockslide.js), arco de bloques de
// piedra, entibado de madera y hierro, plataforma con escalones, faroles, carteles, minerales y reja de entrada.
// Ejes: p = hacia dentro de la montaña (+x del mundo), s = lateral (+z), alturas sobre el suelo de la boca (BOCA.y).
import * as THREE from 'three';
import { terrainH } from './terrain.js';
import { brillo } from './interiores.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BOCA = { x: 34.9, z: 70, y: 4.2 };
export const excavar = (x, z, h) => (x >= BOCA.x && x <= 41.2 && Math.abs(z - BOCA.z) <= 2.05 ? Math.min(h, BOCA.y) : h);

const azar = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };

function textura(base, manchas, grietas, semilla) { // piedra o madera dibujadas: color y relieve
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  let n = semilla; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < manchas; i++) { const v = r() < 0.5 ? 0 : 255; x.fillStyle = `rgba(${v},${v},${v},${0.03 + r() * 0.09})`; x.beginPath(); x.ellipse(r() * 256, r() * 256, 2 + r() * 16, 2 + r() * 9, r() * 3, 0, 7); x.fill(); }
  for (let i = 0; i < grietas; i++) {
    let px = r() * 256, py = r() * 256; const a = r() * 6.3;
    x.strokeStyle = 'rgba(20,18,22,0.55)'; x.lineWidth = 0.8 + r() * 1.8; x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 6; k++) { px += Math.cos(a) * 9 + (r() - 0.5) * 16; py += Math.sin(a) * 9 + (r() - 0.5) * 16; x.lineTo(px, py); }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function cartel(texto, sub, fondo, tinta, ancho, alto) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round((512 * alto) / ancho);
  const x = c.getContext('2d');
  x.fillStyle = fondo; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = tinta; x.lineWidth = 8; x.strokeRect(12, 12, c.width - 24, c.height - 24);
  x.fillStyle = tinta; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `bold ${Math.round(c.height * 0.36)}px Georgia, serif`; x.fillText(texto, 256, c.height * 0.38, 470);
  x.font = `bold ${Math.round(c.height * 0.22)}px Georgia, serif`; x.fillText(sub, 256, c.height * 0.72, 470);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.18 }));
}

export function construirEntrada(scene) {
  const F = new THREE.Group(); F.position.set(BOCA.x, BOCA.y, BOCA.z); scene.add(F);
  const piedra = textura('#9a9aa0', 900, 26, 11), madera = textura('#8a6440', 500, 40, 23);
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...o });
  const rocas = [0x8d8e9a, 0x74757f, 0x8a847c, 0x666772].map((c) => std({ color: c, map: piedra, bumpMap: piedra, bumpScale: 2.5, flatShading: true }));
  const tabla = std({ color: 0x9a7048, map: madera, bumpMap: madera, bumpScale: 1.5 });
  const hierro = std({ color: 0x4a4440, roughness: 0.55, metalness: 0.6 });
  const pon = (geo, m, p, y, s) => { const o = new THREE.Mesh(geo, m); o.position.set(p, y, s); o.castShadow = o.receiveShadow = true; F.add(o); return o; };
  const caja = (dp, h, ds, m, p, y, s) => pon(new THREE.BoxGeometry(dp, h, ds), m, p, y, s);
  // bloque de roca irregular: caja subdividida y abollada (los vértices compartidos se mueven igual: sin rendijas)
  let n = 0;
  const bloque = (dp, h, ds, p, y, s, amp = 0.16) => {
    const geo = new THREE.BoxGeometry(dp, h, ds, 3, 3, 3), v = geo.attributes.position; n++;
    const a = amp * Math.min(dp, h, ds);
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i), yy = v.getY(i), z = v.getZ(i);
      v.setXYZ(i, x + (azar(x, yy, z + n) - 0.5) * a * 2, yy + (azar(yy, z, x + n) - 0.5) * a * 2, z + (azar(z, x, yy + n) - 0.5) * a * 2);
    }
    geo.computeVertexNormals();
    return pon(geo, rocas[n % rocas.length], p, y, s);
  };

  // JAMBAS y ARCO de grandes sillares
  for (const l of [-1, 1]) { let y = -0.6; [1.35, 1.05, 1.15, 0.9].forEach((h, i) => { bloque(1.9 + (i % 2) * 0.3, h, 1.55 - (i % 2) * 0.2, 0.25, y + h / 2, l * (2.65 + (i % 2) * 0.08), 0.1); y += h - 0.03; }); }
  for (let i = 0; i <= 8; i++) { // dovelas
    const a = (i / 8) * Math.PI, m = bloque(1.9 + (i % 2) * 0.35, 1.25, 1.12, 0.2, 3.0 + Math.sin(a) * 1.55, Math.cos(a) * 2.6, 0.09);
    m.rotation.x = Math.PI / 2 - a;
  }
  bloque(2.3, 1.5, 1.2, 0.05, 4.75, 0, 0.08); // clave
  // MONTAÑA alrededor: peñascos que funden el arco con la ladera
  for (const [p, y, s, t] of [[0.8, 0.5, -4.1, 2.3], [0.9, 2.4, -3.9, 2.1], [1.4, 4.3, -3.2, 2.4], [2.0, 5.7, -1.4, 2.5], [1.8, 5.9, 1.2, 2.6], [1.3, 4.4, 3.2, 2.3], [0.9, 2.3, 4.0, 2.2], [0.8, 0.4, 4.1, 2.3],
    [3.6, 5.6, -2.9, 2.8], [3.4, 6.1, 0.2, 3.0], [3.8, 5.4, 2.9, 2.7], [5.6, 5.8, -1.8, 3.0], [5.8, 6.0, 1.7, 3.1], [4.8, 3.6, -3.9, 2.6], [4.9, 3.5, 3.9, 2.6], [7.2, 5.4, 0, 3.4]]) {
    const m = bloque(t, t * 0.85, t, p, y, s, 0.2); m.rotation.set(azar(p, y, s) * 0.5, azar(y, s, p) * 2, azar(s, p, y) * 0.5);
  }
  // TÚNEL: paredes y techo de roca, fondo en penumbra
  for (let i = 0; i < 4; i++) {
    const p = 1.7 + i * 1.45;
    for (const l of [-1, 1]) bloque(1.55, 4.1, 0.9, p, 1.9, l * 2.3, 0.14);
    bloque(1.55, 0.9, 4.2, p, 4.15, 0, 0.14);
  }
  const fondoTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 84, 3, 64, 84, 62);
    g.addColorStop(0, '#7a4a1e'); g.addColorStop(0.35, '#2a170c'); g.addColorStop(1, '#040304');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: fondoTex, fog: false })); fondo.position.set(6.25, 1.9, 0); fondo.rotation.y = -Math.PI / 2; F.add(fondo);
  // ENTIBADO: marcos de madera oscura con herrajes, que se van perdiendo hacia dentro
  for (const p of [0.15, 2.2, 4.3]) {
    for (const l of [-1, 1]) {
      caja(0.34, 3.35, 0.3, tabla, p, 1.66, l * 1.75);
      for (const y of [0.3, 1.7, 3.0]) { caja(0.38, 0.12, 0.34, hierro, p, y, l * 1.75); caja(0.06, 0.06, 0.06, hierro, p - 0.21, y, l * 1.75); }
      const riostra = caja(0.2, 1.05, 0.18, tabla, p, 2.92, l * 1.3); riostra.rotation.x = -l * 0.8;
    }
    caja(0.44, 0.34, 3.95, tabla, p, 3.45, 0);
    for (const s of [-1.2, 0, 1.2]) caja(0.48, 0.38, 0.1, hierro, p, 3.45, s);
  }
  // cadenas
  const eslabon = new THREE.TorusGeometry(0.075, 0.022, 5, 8);
  for (const [s, largo] of [[-1.45, 9], [1.5, 6]]) for (let i = 0; i < largo; i++) { const e = pon(eslabon, hierro, -0.15, 3.25 - i * 0.12, s); e.rotation.y = i % 2 ? 0 : Math.PI / 2; }
  // PLATAFORMA y escalones de piedra (mismas medidas que sus colisiones), con raíles a ras
  bloque(8.2, 1.6, 4.8, 2.1, -0.83, 0, 0.012);
  for (let i = 1; i <= 3; i++) bloque(0.74, 1.6, 4.8 - i * 0.2, -2 - 0.7 * i + 0.35, -0.82 - 0.35 * i, 0, 0.02);
  for (let p = -1.7; p < 6; p += 0.55) caja(0.2, 0.05, 1.3, tabla, p, 0.0, 0);
  for (const s of [-0.42, 0.42]) caja(8.0, 0.07, 0.07, hierro, 2.1, 0.04, s);
  // FAROLES a los lados (dos fuera, dos dentro)
  const vidrio = std({ color: 0xffc060, emissive: 0xff9a2a, emissiveIntensity: 1.8 });
  const llamas = [];
  for (const [p, y, s, t] of [[-0.95, 2.45, -2.55, 1.7], [-0.95, 2.45, 2.55, 1.7], [2.2, 2.6, -1.5, 0.9], [4.3, 2.6, 1.5, 0.9]]) {
    caja(0.3, 0.06, 0.06, hierro, p + 0.14, y + 0.34, s);
    caja(0.24, 0.3, 0.24, vidrio, p, y, s);
    for (const e of [0.19, -0.19]) caja(0.32, 0.07, 0.32, hierro, p, y + e, s);
    for (const a of [-0.13, 0.13]) for (const b of [-0.13, 0.13]) caja(0.035, 0.36, 0.035, hierro, p + a, y, s + b);
    const g = brillo(0xffa640, t); g.position.set(p - 0.1, y, s); g.material.opacity = 0.75; F.add(g); llamas.push({ g, t });
  }
  const luz = new THREE.PointLight(0xffa24a, 22, 11, 1.6); luz.position.set(1.6, 2.5, 0); F.add(luz);
  // CARTELES
  const nombre = cartel('MINA DE PEDREGAL', '⛏  1887  ⛏', '#6a4628', '#f0d9a0', 2.9, 0.85); nombre.position.set(-1.12, 4.72, 0); nombre.rotation.y = -Math.PI / 2; F.add(nombre);
  for (const s of [-1.2, 1.2]) caja(0.06, 0.95, 0.12, hierro, -1.06, 4.72, s);
  caja(0.14, 2.6, 0.14, tabla, -1.6, 0.2, 3.3);
  const aviso = cartel('⚠ PELIGRO', 'DERRUMBES', '#d8a82a', '#2a1c08', 1.2, 0.8); aviso.position.set(-1.69, 1.3, 3.3); aviso.rotation.set(0, -Math.PI / 2, 0.06); F.add(aviso);
  // VAGONETA aparcada junto a la entrada
  const yv = terrainH(BOCA.x - 1.6, BOCA.z - 3.6) - BOCA.y;
  caja(1.5, 0.7, 1.0, tabla, -1.6, yv + 0.7, -3.6);
  for (const y of [0.4, 1.02]) caja(1.56, 0.09, 1.06, hierro, -1.6, yv + y, -3.6);
  const rueda = new THREE.CylinderGeometry(0.22, 0.22, 0.1, 12);
  for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) pon(rueda, hierro, -1.6 + a, yv + 0.22, -3.6 + b).rotation.x = Math.PI / 2;
  // MINERALES incrustados y cascotes
  const gema = new THREE.OctahedronGeometry(1, 0), piedrita = new THREE.DodecahedronGeometry(1, 0);
  const cristales = [[0x4fd8ff, -0.72, 1.3, -2.85], [0xffc94a, -0.75, 3.55, 2.35], [0x9a6bff, -0.7, 0.8, 3.0], [0x4fd8ff, -0.3, 2.6, 4.4], [0xffc94a, -0.45, 0.5, -4.5]];
  cristales.forEach(([c, p, y, s], i) => {
    const m = std({ color: c, emissive: c, emissiveIntensity: 0.55, roughness: 0.3, flatShading: true });
    for (let k = 0; k < 4; k++) { const e = pon(gema, m, p - azar(i, k, 1) * 0.15, y + (azar(k, i, 2) - 0.5) * 0.4, s + (azar(i, k, 3) - 0.5) * 0.45); e.scale.set(0.07, 0.17 + azar(k, i, 4) * 0.14, 0.07); e.rotation.set((azar(k, 5, i) - 0.5) * 1.4, k, -0.6 - azar(i, 6, k) * 0.6); }
  });
  for (let i = 0; i < 26; i++) {
    const l = i % 2 ? 1 : -1, p = -4 + azar(i, 1, 2) * 3.6, s = l * (2.6 + azar(i, 3, 4) * 1.9), r = 0.09 + azar(i, 5, 6) * 0.17;
    const m = pon(piedrita, rocas[i % 4], p, terrainH(BOCA.x + p, BOCA.z + s) - BOCA.y + r * 0.4, s); m.scale.set(r, r * 0.7, r); m.rotation.set(i, i * 2, 0);
  }
  // REJA de hierro (sube al vencer a los guardianes)
  const reja = new THREE.Group(); reja.position.set(0.9, 0, 0); F.add(reja);
  for (let s = -1.5; s <= 1.51; s += 0.375) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 3.2, 0.09), hierro); b.position.set(0, 1.6, s); reja.add(b); }
  for (const y of [0.5, 1.7, 2.9]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 3.3), hierro); b.position.set(0, y, 0); reja.add(b); }
  // POLVO suspendido en la boca
  const nPolvo = 60, pos = new Float32Array(nPolvo * 3);
  for (let i = 0; i < nPolvo; i++) pos.set([-2 + azar(i, 7, 1) * 4, 0.2 + azar(i, 8, 2) * 3, -2 + azar(i, 9, 3) * 4], i * 3);
  const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const polvo = new THREE.Points(gp, new THREE.PointsMaterial({ color: 0xffd9a0, size: 0.05, transparent: true, opacity: 0.55, depthWrite: false }));
  F.add(polvo);

  // todo lo quieto se une por material: pocas llamadas de dibujo
  const porMat = new Map();
  for (const o of [...F.children]) {
    if (!o.isMesh || !o.material.isMeshStandardMaterial || o.material.emissiveMap) continue;
    o.updateMatrix();
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix);
    if (!porMat.has(o.material)) porMat.set(o.material, []);
    porMat.get(o.material).push(geo); F.remove(o);
  }
  for (const [m, geos] of porMat) { const o = new THREE.Mesh(mergeGeometries(geos), m); o.castShadow = o.receiveShadow = true; F.add(o); geos.forEach((q) => q.dispose()); }

  return {
    grupo: F, reja,
    animar(t, abierta, dt) {
      reja.position.y += ((abierta ? 3.3 : 0) - reja.position.y) * Math.min(1, dt * 2.2);
      reja.visible = reja.position.y < 3.2;
      llamas.forEach((l, i) => l.g.scale.setScalar(l.t * (1 + 0.07 * Math.sin(t * 9 + i * 2) + 0.05 * Math.sin(t * 23 + i))));
      luz.intensity = 22 + Math.sin(t * 8) * 2;
      for (let i = 0; i < nPolvo; i++) { let y = pos[i * 3 + 1] + dt * 0.08; if (y > 3.3) y = 0.2; pos[i * 3 + 1] = y; pos[i * 3 + 2] += Math.sin(t + i) * dt * 0.05; }
      gp.attributes.position.needsUpdate = true;
    },
  };
}

// colisiones (cajas en el mundo, iguales a lo que se ve). Devuelve la de la reja para quitarla al abrirse
export function colisionesEntrada(K) {
  const { x, z, y } = BOCA;
  const caja = (p0, p1, s0, s1, y0, y1, step) => {
    const c = K.solid(x + p0, x + p1, y + y0, y + y1, z + s0, z + s1, 'static');
    if (step) c.step = step; else c.noMantle = true;
    return c;
  };
  for (const l of [-1, 1]) {
    const lado = (a, b) => (l < 0 ? [-b, -a] : [a, b]);
    caja(-0.85, 6.9, ...lado(1.9, 4.9), -3, 7);                                  // jambas, paredes del túnel y ladera
    for (const p of [0.15, 2.2, 4.3]) caja(p - 0.17, p + 0.17, ...lado(1.6, 1.9), 0, 3.3); // postes del entibado
  }
  caja(-0.85, 6.9, -1.9, 1.9, 3.65, 7);                                          // techo y clave
  caja(6.2, 6.9, -1.9, 1.9, -3, 3.65);                                           // fondo
  caja(-2, 6.2, -2.4, 2.4, -3, 0.02, 0.8);                                       // plataforma
  for (let i = 1; i <= 3; i++) caja(-2 - 0.7 * i, -2 - 0.7 * (i - 1), -2.4 + 0.1 * i, 2.4 - 0.1 * i, -3, -0.35 * i, 0.8); // escalones
  const yv = terrainH(x - 1.6, z - 3.6) - y;
  caja(-2.4, -0.85, -4.15, -3.05, yv - 1, yv + 1.1);                             // vagoneta
  caja(-1.72, -1.5, 3.2, 3.4, -2, 1.7);                                          // poste del aviso
  return caja(0.8, 1.0, -1.6, 1.6, 0, 3.3);                                      // reja
}
