import * as THREE from 'three';

// PIEZAS VISUALES de los ataques de jefe (solo mallas, sin lógica): muros de piedra, tentáculos,
// nubes de tormenta, estatuas, serpientes y la textura espiral del remolino.

const TAU = Math.PI * 2;
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0.02, flatShading: true, ...o });

// piedra irregular: caja subdividida con los vértices movidos y vetas de tono
function roca(w, h, d, color) {
  const g = new THREE.BoxGeometry(w, h, d, Math.max(2, Math.round(w * 1.4)), 4, 2).toNonIndexed();
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const ruido = (x, y, z) => { const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return v - Math.floor(v) - 0.5; };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x + ruido(x, y, z) * 0.22, y + ruido(y, z, x) * (y > h * 0.45 ? 0.5 : 0.2), z + ruido(z, x, y) * 0.26);
  }
  for (let i = 0; i < p.count; i += 3) {
    c.set(color).multiplyScalar(0.78 + Math.random() * 0.4);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function makeWall(len, thick, h, color = 0x8a7a62) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(roca(len, h, thick, color), std(0xffffff, { vertexColors: true }));
  body.position.y = h / 2;
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  const piedra = std(0x6f6250);
  for (let i = 0; i < Math.max(3, Math.round(len / 1.6)); i++) { // piedras salientes en lo alto y al pie
    const alto = i % 3 ? h + 0.1 : 0.15;
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + Math.random() * 0.34, 0), piedra);
    r.position.set((Math.random() - 0.5) * len * 0.92, alto, (i % 3 ? (Math.random() - 0.5) * 0.6 : (Math.random() < 0.5 ? -0.55 : 0.55)) * thick);
    r.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    r.castShadow = true;
    g.add(r);
  }
  return { group: g, body };
}

export function makeTentacle(color = 0x3a1e6e) {
  const g = new THREE.Group();
  const mat = std(color, { roughness: 0.28, metalness: 0.15, flatShading: false, emissive: 0x1c0a48, emissiveIntensity: 0.8 });
  const ALTO = 18, LADO = 12;
  const geo = new THREE.CylinderGeometry(1, 1, 1, LADO, ALTO, true);
  const base = geo.attributes.position.array.slice();
  const shaft = new THREE.Mesh(geo, mat);
  shaft.castShadow = true;
  shaft.frustumCulled = false;
  g.add(shaft);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat);
  g.add(tip);
  const cupMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x70f0ff).multiplyScalar(1.6) }); // ventosas bioluminiscentes
  const cupGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const cups = Array.from({ length: 12 }, () => { const c = new THREE.Mesh(cupGeo, cupMat); g.add(c); return c; });
  const fase = Math.random() * TAU;
  // eje curvo y vivo: se arquea y la punta se enrosca; las ventosas van por la cara interior
  const eje = (t, h, ahora) => [Math.sin(t * 2.6 + ahora * 3.1 + fase) * 0.35 * t + t * t * 0.9, h * (t - 0.16 * Math.pow(t, 4)), Math.cos(t * 3.4 + ahora * 2.4 + fase) * 0.28 * t];
  const setHeight = (h) => {
    const ahora = performance.now() / 1000, p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2], t = y + 0.5;
      const [ex, ey, ez] = eje(t, h, ahora), r = 0.74 * Math.pow(1 - t, 0.8) + 0.12;
      p.setXYZ(i, ex + x * r, ey, ez + z * r);
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
    tip.position.set(...eje(1, h, ahora));
    cups.forEach((c, i) => { const t = (i + 0.6) / 13, [ex, ey, ez] = eje(t, h, ahora), r = 0.74 * Math.pow(1 - t, 0.8) + 0.12;
      c.position.set(ex + r * 0.92, ey, ez + (i % 2 ? 0.14 : -0.14)); c.scale.setScalar(1.2 - t * 0.8); c.visible = h > 0.2; });
  };
  setHeight(0.05);
  return { group: g, setHeight };
}

let nubeTex = null;
function texturaNube() {
  if (nubeTex) return nubeTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * TAU, d = Math.random() * 34, r = 14 + Math.random() * 20, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d * 0.62;
    const tono = 235 - Math.round((py - 30) * 1.4);
    const gr = x.createRadialGradient(px, py, 0, px, py, r);
    gr.addColorStop(0, `rgba(${tono},${tono},${tono + 14},0.34)`);
    gr.addColorStop(1, `rgba(${tono},${tono},${tono + 14},0)`);
    x.fillStyle = gr;
    x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
  }
  nubeTex = new THREE.CanvasTexture(c);
  nubeTex.colorSpace = THREE.SRGBColorSpace;
  return nubeTex;
}
export function makeCloud(r = 2.6) {
  const g = new THREE.Group();
  const mat = new THREE.SpriteMaterial({ map: texturaNube(), color: 0x6a7286, transparent: true, opacity: 0.9, depthWrite: false });
  // el ataque enciende la nube con emissive (relámpago): se traduce al color del sprite
  mat.emissive = { setRGB: (a, b, c) => mat.color.setRGB(0.145 + a, 0.17 + b, 0.24 + c) };
  for (let i = 0; i < 7; i++) {
    const s = new THREE.Sprite(mat);
    s.position.set((Math.random() - 0.5) * r * 1.6, (Math.random() - 0.4) * r * 0.5, (Math.random() - 0.5) * r * 1.6);
    s.scale.set(r * (1.5 + Math.random()), r * (1 + Math.random() * 0.6), 1);
    s.renderOrder = 8;
    g.add(s);
  }
  return { group: g, mat };
}

export function makeStatue(r = 0.9, h = 2.6) {
  const g = new THREE.Group();
  const mat = std(0x8c8f96, { roughness: 1 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, h * 0.7, 9), mat);
  body.position.y = h * 0.35;
  const head = new THREE.Mesh(new THREE.SphereGeometry(r * 0.55, 10, 8), mat);
  head.position.y = h * 0.82;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.2, r * 1.3, 0.35, 10), std(0x6a6c72));
  base.position.y = 0.17;
  for (const m of [body, head, base]) m.castShadow = m.receiveShadow = true;
  g.add(body, head, base);
  return { group: g };
}

// Serpiente del cabello de Medusa: cuerpo curvo (3 tramos) + cabeza con ojos brillantes
export function makeSnake(color = 0x3f8f3f) {
  const g = new THREE.Group();
  const mat = std(color, { roughness: 0.5, flatShading: false });
  const segs = [];
  let parent = g;
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Group();
    s.position.y = i === 0 ? 0 : 0.5;
    parent.add(s);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.16 - i * 0.02, 0.5, 3, 8), mat);
    m.position.y = 0.25;
    m.castShadow = true;
    s.add(m);
    segs.push(s);
    parent = s;
  }
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 8), mat);
  head.position.y = 0.55;
  head.rotation.x = 0.0;
  parent.add(head);
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9aff6a).multiplyScalar(2.5) });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), eyeMat); e.position.set(s * 0.1, 0.45, 0.1); parent.add(e); }
  return { group: g, segs, eyeMat };
}

// Textura espiral (brazos azules/blancos) para el remolino del Kraken
export function spiralTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const grad = x.createRadialGradient(128, 128, 4, 128, 128, 128);
  grad.addColorStop(0, 'rgba(10,30,70,0.95)');
  grad.addColorStop(1, 'rgba(30,110,190,0.0)');
  x.fillStyle = grad;
  x.fillRect(0, 0, 256, 256);
  x.lineCap = 'round';
  for (let arm = 0; arm < 5; arm++) {
    x.strokeStyle = arm % 2 ? 'rgba(210,240,255,0.75)' : 'rgba(110,190,255,0.7)';
    x.lineWidth = 7;
    x.beginPath();
    for (let t = 0; t <= 1; t += 0.02) {
      const a = arm * (TAU / 5) + t * 6.2;
      const r = 8 + t * 116;
      const px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r;
      if (t === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
