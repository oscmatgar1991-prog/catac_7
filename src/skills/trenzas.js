// VOYA · LÁTIGOS DE LA MELENA CELESTIAL (PODER, doble clic). Sus DOS trenzas delanteras se alargan como látigos de
// pelo blanco, atrapan, levantan, se tensan, azotan contra el suelo y lanzan. Nunca hay más de dos.
// El modelo no tiene huesos de trenza: cada látigo nace en el vértice del aro azul de la trenza original y lo sigue
// con los mismos pesos del esqueleto (cabeza/cuello/pecho). La malla de Voya no se deforma ni se modifica.
import * as THREE from 'three';
import { Skill, V, ease, clamp, lerp } from './base.js';
import { retener, rango } from './especiales.js';
import { glowSprite } from '../blobfx.js';
import { Audio3D as audio } from '../audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const LITE = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 900;
const UP = new THREE.Vector3(0, 1, 0);
const BLUE = 0x2aa8ff, ICE = 0xbfe8ff;

/* ---------- anclajes: el recorrido de cada trenza ORIGINAL (nacimiento → aro azul → punta), medido sobre la malla ----------
   Coordenadas en fracciones de la altura. `aro` es el centro del aro (un poco por dentro de la superficie). */
const AROS = [ // [0] su derecha · [1] su izquierda
  { raiz: [-0.040, 0.773, 0.120], aro: [-0.010, 0.692, 0.150], punta: [0.014, 0.618, 0.178] },
  { raiz: [0.156, 0.744, 0.056], aro: [0.173, 0.718, 0.072], punta: [0.246, 0.628, 0.042] },
];
const _anclas = new WeakMap();
function anclas(model) {
  if (_anclas.has(model)) return _anclas.get(model);
  let mesh = null;
  model.root.traverse((o) => { if (o.isSkinnedMesh && (!mesh || o.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = o; });
  let out = null;
  if (mesh) {
    const P = mesh.geometry.attributes.position, v = new THREE.Vector3(), box = new THREE.Box3(), all = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix); box.expandByPoint(v); v.toArray(all, i * 3); }
    const H = box.max.y - box.min.y, cx = (box.min.x + box.max.x) / 2, inv = mesh.bindMatrix.clone().invert();
    // cada punto guarda su sitio y el vértice más cercano: se mueve con los mismos huesos que la trenza original
    const punto = ([x, y, z]) => {
      const t = new THREE.Vector3(cx + x * H, box.min.y + y * H, z * H);
      let best = -1, bd = Infinity;
      for (let i = 0; i < P.count; i++) { const d = (all[i * 3] - t.x) ** 2 + (all[i * 3 + 1] - t.y) ** 2 + (all[i * 3 + 2] - t.z) ** 2; if (d < bd) { bd = d; best = i; } }
      return bd < (0.08 * H) ** 2 ? { i: best, p: t.applyMatrix4(inv) } : null;
    };
    const lados = AROS.map((a) => ({ raiz: punto(a.raiz), aro: punto(a.aro), punta: punto(a.punta) }));
    if (lados.every((l) => l.raiz && l.aro && l.punta)) out = { mesh, lados };
  }
  _anclas.set(model, out);
  return out;
}

/* ---------- pelo: textura de hebras y bandas de energía que recorren la trenza ---------- */
let _pelo = null, _banda = null;
function texturas() {
  if (_pelo) return;
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const a = lienzo(256, 128), g = a.getContext('2d');
  g.fillStyle = '#e9e6f4'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 380; i++) { g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.9)' : 'rgba(150,146,188,0.6)'; g.lineWidth = rnd(0.8, 2.4); const y = rnd(0, 128), x = rnd(-40, 256); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 24, y + rnd(-4, 4), x + 48, y + rnd(-4, 4), x + rnd(60, 100), y + rnd(-8, 8)); g.stroke(); }
  // surco oscuro entre mechones (en el borde de cada mechón, v = 0 y 1): marca dónde se separa un mechón del siguiente
  const surco = g.createLinearGradient(0, 0, 0, 128);
  surco.addColorStop(0, 'rgba(70,66,110,0.55)'); surco.addColorStop(0.14, 'rgba(70,66,110,0)'); surco.addColorStop(0.86, 'rgba(70,66,110,0)'); surco.addColorStop(1, 'rgba(70,66,110,0.55)');
  g.fillStyle = surco; g.fillRect(0, 0, 256, 128);
  const b = lienzo(128, 4), h = b.getContext('2d');
  h.fillStyle = '#000'; h.fillRect(0, 0, 128, 4);
  const gr = h.createLinearGradient(0, 0, 128, 0);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.42, '#000'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(0.58, '#000'); gr.addColorStop(1, '#000');
  h.fillStyle = gr; h.fillRect(0, 0, 128, 4);
  _pelo = new THREE.CanvasTexture(a); _banda = new THREE.CanvasTexture(b);
  for (const t of [_pelo, _banda]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  _pelo.colorSpace = THREE.SRGBColorSpace; _pelo.anisotropy = 4;
}

/* ---------- una TRENZA VIVA: tres mechones entrelazados + aro azul metálico + borla en la punta ---------- */
export class Trenza {
  constructor(scene, { grosor = 0.05, n = LITE ? 38 : 56, radial = LITE ? 6 : 8 } = {}) {
    texturas();
    this.scene = scene; this.n = n; this.radial = radial; this.grosor = grosor;
    this.pts = Array.from({ length: n }, () => new THREE.Vector3());
    this.goal = Array.from({ length: n }, () => new THREE.Vector3());
    this.primera = true; this.fase = rnd(0, TAU);
    this.fijo = 2; this.obstaculos = []; this.pulso = -1; this.desfase = 0;
    this.perfil = null; this.suelto = 0; this.largoVivo = 1; // perfil(metros desde el nacimiento) → grosor // parte enrollada, cuerpos que no atraviesa, onda de tensión
    const HEBRAS = 6; // tres mechones principales y tres mechas finas que se desprenden al transformarse
    this.hebrasN = HEBRAS; const verts = HEBRAS * n * (radial + 1);
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(verts * 3); this.nor = new Float32Array(verts * 3);
    const uv = new Float32Array(verts * 2), ix = [];
    for (let s = 0; s < HEBRAS; s++) for (let i = 0; i < n; i++) for (let j = 0; j <= radial; j++) {
      const k = s * n * (radial + 1) + i * (radial + 1) + j;
      uv[k * 2] = (i / (n - 1)) * 5 + s * 0.33; uv[k * 2 + 1] = j / radial;
      if (i < n - 1 && j < radial) { const a = k, b = k + radial + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    geo.setIndex(ix);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: _pelo, bumpMap: _pelo, bumpScale: 1.2, roughness: 0.72, metalness: 0.05, emissive: BLUE, emissiveMap: _banda, emissiveIntensity: 1.6 });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false; this.mesh.castShadow = false;
    // aro (el mismo lenguaje que sus aros: banda azul luminosa entre dos cercos de bronce) y borla
    this.punta = new THREE.Group();
    const azul = new THREE.MeshStandardMaterial({ color: 0x1f8fff, emissive: 0x1666ff, emissiveIntensity: 0.9, metalness: 0.7, roughness: 0.25 });
    const bronce = new THREE.MeshStandardMaterial({ color: 0x8a5a38, metalness: 0.8, roughness: 0.35 });
    const blanco = new THREE.MeshStandardMaterial({ color: 0xf1eefa, roughness: 0.85 });
    const R = grosor * 1.55;
    const banda = new THREE.Mesh(new THREE.CylinderGeometry(R, R, R * 1.3, 12), azul);
    const c1 = new THREE.Mesh(new THREE.TorusGeometry(R, R * 0.2, 6, 14), bronce), c2 = c1.clone();
    c1.rotation.x = c2.rotation.x = Math.PI / 2; c1.position.y = -R * 0.65; c2.position.y = R * 0.65;
    this.punta.add(banda, c1, c2);
    const cono = new THREE.ConeGeometry(R * 0.55, R * 4.2, 5); cono.translate(0, R * 2.1, 0);
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(cono, blanco); m.position.y = R * 0.6; m.rotation.set(Math.cos(i * TAU / 6) * 0.28, 0, Math.sin(i * TAU / 6) * 0.28); this.punta.add(m); }
    this.azul = azul; this.fuego = 0; this.tirante = 0;
    this.anillos = [0.3, 0.55, 0.78].map((u) => {
      const a = new THREE.Group();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.92, R * 0.92, R * 0.8, 12, 1, true), azul);
      const t1 = new THREE.Mesh(new THREE.TorusGeometry(R * 0.93, R * 0.16, 6, 14), bronce), t2 = t1.clone();
      t1.rotation.x = t2.rotation.x = Math.PI / 2; t1.position.y = -R * 0.4; t2.position.y = R * 0.4;
      const halo = glowSprite(BLUE); halo.visible = true; halo.scale.setScalar(0.001);
      a.add(m, t1, t2, halo); a.userData = { u, halo };
      scene.add(a);
      return a;
    });
    this.brillo = glowSprite(BLUE); this.brillo.visible = true; this.brillo.scale.setScalar(grosor * 6); this.punta.add(this.brillo);
    this.propios = [azul, bronce, blanco];
    scene.add(this.mesh, this.punta);
  }
  hebrasVisibles(n) { this.hebrasN = n; this.mesh.geometry.setDrawRange(0, n * (this.n - 1) * this.radial * 6); }
  visible(v) { this.mesh.visible = v; this.punta.visible = v; for (const a of this.anillos) a.visible = v; }
  // goal[] (rellenado por la habilidad) → pts[] con retraso creciente hacia la punta (inercia del pelo)
  seguir(dt, tenso = 0) {
    const n = this.n;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      if (this.primera || i === 0) this.pts[i].copy(this.goal[i]);
      else this.pts[i].lerp(this.goal[i], 1 - Math.exp(-lerp(55, 22 + 30 * tenso, u) * dt));
      // lo enrollado va pegado a su presa (sin retraso, para no cortar a través del cuerpo)
      const w = Math.min(1, Math.max(0, (u - this.fijo + 0.1) / 0.1));
      if (w > 0) this.pts[i].lerp(this.goal[i], w);
      if (i > 1) for (const o of this.obstaculos) {
        const q = this.pts[i], dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz);
        if (d < o.r && d > 1e-4 && q.y > o.y0 && q.y < o.y1) { q.x = o.x + dx / d * o.r; q.z = o.z + dz / d * o.r; }
      }
    }
    this.primera = false;
  }
  dibujar(t, energia = 1) {
    const { n, radial, pts, pos, nor } = this;
    const T = _v1, S = _v2, U = _v3, C = _v4;
    let arco = 0, fase = 0;
    S.set(1, 0, 0);
    for (let i = 0; i < n; i++) {
      T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]);
      if (T.lengthSq() < 1e-10) T.set(0, 0, 1);
      T.normalize();
      S.addScaledVector(T, -S.dot(T)); // marco transportado: la trenza no se retuerce sola
      if (S.lengthSq() < 1e-6) S.crossVectors(T, UP).lengthSq() < 1e-6 ? S.set(1, 0, 0) : 0;
      S.normalize(); U.crossVectors(T, S);
      const ds = i ? pts[i].distanceTo(pts[i - 1]) : 0;
      arco += ds;
      const u = i / (n - 1), onda = this.pulso < 0 ? 0 : Math.exp(-(((u - this.pulso) / 0.05) ** 2));
      const base = this.perfil ? this.perfil(arco) : this.grosor * (1.12 - 0.42 * u), lleno = Math.min(1, base / this.grosor);
      const g = base * (1 - 0.1 * this.tirante) * (u > this.fijo ? 0.82 : 1) * (1 + 0.4 * onda * lleno); // la onda de tensión la hincha al pasar
      fase += this.perfil ? ds / (Math.max(0.028, base) * 1.55) : 0; // el paso del trenzado crece con el grosor, sin saltos
      const desata = this.suelto * Math.min(1, arco * 2.5);
      for (let s = 0; s < this.hebrasN; s++) {
        const fina = s >= 3, ph = (this.perfil ? fase : (arco + this.desfase) / (this.grosor * 1.55)) + (s * TAU) / 3 + this.fase + (fina ? 1.1 : 0);
        const abre = this.perfil ? 1 : Math.min(1, i / 2);
        const sep = g * (fina ? 1.25 + 1.9 * desata : 0.92 + 1.3 * desata), grueso = g * (fina ? 0.17 * lleno : 0.6); // al desenrollarse, los mechones se abren
        C.copy(pts[i]).addScaledVector(S, Math.sin(ph) * sep * abre).addScaledVector(U, (fina ? Math.cos(ph) * sep : Math.sin(ph * 2) * g * (0.42 + 0.9 * desata)) * abre);
        for (let j = 0; j <= radial; j++) {
          const a = (j / radial) * TAU, k = (s * n * (radial + 1) + i * (radial + 1) + j) * 3;
          const nx = S.x * Math.cos(a) + U.x * Math.sin(a), ny = S.y * Math.cos(a) + U.y * Math.sin(a), nz = S.z * Math.cos(a) + U.z * Math.sin(a);
          pos[k] = C.x + nx * grueso; pos[k + 1] = C.y + ny * grueso; pos[k + 2] = C.z + nz * grueso;
          nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
        }
      }
    }
    const at = this.mesh.geometry.attributes;
    at.position.needsUpdate = true; at.normal.needsUpdate = true;
    const F = this.fuego;
    _banda.offset.x = -t * 0.9; // los pulsos azules corren de los aros a la punta
    this.mat.emissiveIntensity = 0.35 + 0.9 * energia + 0.9 * F; // la luz la recorre sin teñir el blanco
    this.azul.emissiveIntensity = 0.9 + 3.4 * F;
    for (const a of this.anillos) {
      const x = a.userData.u * (n - 1), j = Math.min(n - 2, Math.floor(x));
      a.position.copy(pts[j]).lerp(pts[j + 1], x - j);
      T.subVectors(pts[j + 1], pts[j]).normalize();
      a.quaternion.setFromUnitVectors(UP, T);
      if (this.perfil) { const d = a.userData.u * this.largoVivo, k = Math.min(1, this.perfil(d) / this.grosor); a.scale.setScalar(Math.max(0.001, k * 0.85)); a.visible = this.mesh.visible && d > 1.2; }
      a.userData.halo.scale.setScalar(Math.max(0.001, this.grosor * (2 + 7 * F) * (1 + 0.1 * Math.sin(t * 9 + j))));
      a.userData.halo.material.opacity = 0.2 + 0.45 * F;
    }
    this.punta.position.copy(pts[n - 1]);
    T.subVectors(pts[n - 1], pts[n - 3]).normalize();
    this.punta.quaternion.setFromUnitVectors(UP, T);
    if (this.perfil) { const k = Math.min(clamp((this.largoVivo - this.raiz - 0.45) / 0.9, 0, 1), this.perfil(this.largoVivo) / this.grosor); this.punta.scale.setScalar(Math.max(0.001, k)); this.punta.visible = this.mesh.visible && k > 0.05; }
    this.brillo.scale.setScalar(this.grosor * (6 + 3 * F));
    this.brillo.material.opacity = Math.min(1, 0.35 + 0.35 * energia + 0.3 * F + 0.15 * Math.sin(t * 14));
  }
  dispose() {
    this.scene.remove(this.mesh, this.punta);
    for (const a of this.anillos) { this.scene.remove(a); a.traverse((o) => { if (o.isMesh) o.geometry.dispose(); if (o.isSprite) o.material.dispose(); }); }
    this.mesh.geometry.dispose(); this.mat.dispose();
    this.punta.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    for (const m of this.propios) m.dispose();
    this.brillo.material.dispose();
  }
}
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();

/* ---------- recorridos: la trenza no se escala, AVANZA por un camino (crece desde el aro y el trenzado viaja con la punta) ---------- */
function bezier(a, b, c, d, n) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n, v = 1 - u;
    return new THREE.Vector3().addScaledVector(a, v * v * v).addScaledVector(b, 3 * v * v * u).addScaledVector(c, 3 * v * u * u).addScaledVector(d, u * u * u);
  });
}
function largo(ruta) { let l = 0; for (let i = 1; i < ruta.length; i++) l += ruta[i].distanceTo(ruta[i - 1]); return l; }
// reparte los puntos de la trenza a distancias iguales sobre los primeros `L` metros del camino
function recorrer(tr, ruta, L) {
  let j = 1, acum = 0, tramo = ruta[1].distanceTo(ruta[0]);
  for (let i = 0; i < tr.n; i++) {
    const d = (i / (tr.n - 1)) * L;
    while (j < ruta.length - 1 && acum + tramo < d) { acum += tramo; j++; tramo = ruta[j].distanceTo(ruta[j - 1]); }
    tr.goal[i].lerpVectors(ruta[j - 1], ruta[j], tramo > 1e-6 ? Math.min(1, (d - acum) / tramo) : 0);
  }
  tr.desfase = -L;
}

/* ---------- grietas luminosas del impacto ---------- */
let _grieta = null;
function texGrieta() {
  if (_grieta) return _grieta;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.translate(256, 256); g.lineCap = 'round'; g.shadowColor = '#2aa8ff'; g.shadowBlur = 14;
  for (let i = 0; i < 13; i++) {
    let a = i * TAU / 13 + rnd(-0.2, 0.2), x = 0, y = 0;
    for (let k = 0; k < 7; k++) {
      const L = rnd(22, 40), nx = x + Math.cos(a) * L, ny = y + Math.sin(a) * L;
      if (Math.hypot(nx, ny) > 245) break;
      g.strokeStyle = k < 2 ? '#fff6d8' : i % 2 ? '#ffbe48' : '#4ab4ff'; g.shadowColor = i % 2 ? '#ff9c1a' : '#2aa8ff'; g.lineWidth = Math.max(1.5, 8 - k);
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      if (Math.random() < 0.4) { g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + Math.cos(a + 0.9) * 26, ny + Math.sin(a + 0.9) * 26); g.stroke(); }
      x = nx; y = ny; a += rnd(-0.55, 0.55);
    }
  }
  _grieta = new THREE.CanvasTexture(c);
  return _grieta;
}
function grietas(r) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ map: texGrieta(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 5;
  return m;
}

/* ====================================================================== */
/* ---------- runas doradas del halo (una textura por glifo, se comparten) ---------- */
const GLIFOS = ['ᚠ', 'ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᛉ', 'ᛊ', 'ᛞ'];
let _runas = null;
function texRunas() {
  if (_runas) return _runas;
  _runas = GLIFOS.map((ch) => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.font = 'bold 46px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ffd890'; g.shadowBlur = 10; g.fillStyle = '#fff2c8'; g.fillText(ch, 32, 34);
    return new THREE.CanvasTexture(c);
  });
  return _runas;
}
const ORO = 0xffe2a0;

export class TrenzasSkill extends Skill {
  // MELENA CELESTIAL: además de las dos trenzas, la melena se abre en hebras sueltas (unas sólidas, otras etéreas) que se
  // extienden hacia los enemigos, con un gran halo dorado con runas detrás de Voya. Todo se limpia al terminar.
  update(dt) { const r = super.update(dt); this.melena(dt); return r; }
  melenaCrear() {
    const H = this.p.H, sc = this.g.scene, N = LITE ? 4 : 6;
    this.hebras = Array.from({ length: N }, (_, i) => {
      const tr = new Trenza(sc, { grosor: H * 0.028, n: LITE ? 24 : 34, radial: LITE ? 5 : 6 });
      tr.anillos.forEach((a) => { a.visible = false; });
      tr.punta.traverse((o) => { if (o.isMesh) o.visible = false; }); tr.hebrasVisibles(3); tr.raiz = 0;
      tr.mat.transparent = true; tr.mat.depthWrite = false;
      tr.etereo = i % 2 === 1;
      tr.mat.opacity = tr.etereo ? 0.5 : 0.92;
      if (tr.etereo) tr.mat.blending = THREE.AdditiveBlending;
      tr.mat.emissive.setHex(0xc98a20); tr.mat.color.setHex(tr.etereo ? 0xffc860 : 0xffe2a8);
      tr.visible(false);
      this.track({ kill: () => tr.dispose() });
      return tr;
    });
    // halo: disco de luz, dos cercos concéntricos y runas que giran
    const halo = glowSprite(ORO); halo.visible = true; halo.scale.setScalar(0.001); sc.add(halo);
    const cerco = (r0, color) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r0 + 0.03, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); m.frustumCulled = false; sc.add(m); return m; };
    const cercos = [cerco(0.88, ORO), cerco(1.0, 0xffffff)];
    const runas = texRunas().map((tx) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); s.scale.setScalar(0.001); sc.add(s); return s; });
    this.aureola = { halo, cercos, runas, k: 0 };
    this.track({ kill: () => { sc.remove(halo, ...cercos, ...runas); halo.material.dispose(); cercos.forEach((c) => { c.geometry.dispose(); c.material.dispose(); }); runas.forEach((r) => r.material.dispose()); } });
  }
  melena(dt) {
    const s = this.stageName;
    if (s === 'fin' || s === 'recuperacion') { if (this.hebras) { this.hebras.forEach((tr) => tr.visible(false)); this.aureola.k = 0; this.melenaAureola(0); } return; }
    if (!this.hebras) { if (s !== 'carga') return; this.melenaCrear(); }
    const k = this.stageK, p = this.p, H = p.H, { f, l } = this.ejes();
    // alcance de las hebras: crecen en carga/agarre, se mantienen y recogen al final
    let reach = 0;
    if (s === 'carga') reach = 0.25 * ease(k);
    else if (s === 'agarre') reach = lerp(0.25, 1, ease(k));
    else if (s === 'retraer') reach = 1 - ease(clamp(k / 0.92, 0, 1));
    else reach = 1;
    const vis = reach > 0.02;
    this.aureola.k += ((vis ? 1 : 0) - this.aureola.k) * (1 - Math.exp(-6 * dt));
    this.melenaAureola(this.aureola.k);
    // objetivos: los enemigos cercanos (o las presas), repartidos entre las hebras
    const objetivos = (this.presas && this.presas.length ? this.presas.map((q) => q.t) : this.cercanos(this.def.range)).filter((t) => !t.dead).slice(0, 4);
    const raiz = this.ancla(0).add(this.ancla(1)).multiplyScalar(0.5); raiz.y += H * 0.2;
    this.hebras.forEach((tr, i) => {
      tr.visible(vis); tr.anillos.forEach((an) => { an.visible = false; }); // hebras sueltas: sin aros
      if (!vis) return;
      const t = objetivos.length ? objetivos[i % objetivos.length] : null;
      let fin;
      if (t) { const c = this.centroDe(t); fin = c.lerp(raiz, 0.0); fin.x += Math.cos(this.t * 3 + i * 2) * 0.35; fin.z += Math.sin(this.t * 3 + i * 2) * 0.35; }
      else { const an = (i / this.hebras.length - 0.5) * 2.6; fin = raiz.clone().addScaledVector(f, Math.cos(an) * H * 2.6).addScaledVector(l, Math.sin(an) * H * 2.6); fin.y = p.pos.y + H * (0.9 + 0.5 * Math.sin(this.t * 2 + i)); }
      if (!tr.meta) tr.meta = fin.clone(); else tr.meta.lerp(fin, 1 - Math.exp(-5 * dt)); // cambia de blanco sin saltos
      const tip = tr.meta, abre = clamp(reach * 1.35 - i * 0.07, 0, 1);
      const lado = (i % 2 ? 1 : -1) * (0.4 + 0.15 * i);
      const c1 = raiz.clone().addScaledVector(l, lado * H * 0.5).addScaledVector(f, -H * 0.2); c1.y += H * 0.9;
      const c2 = tip.clone().lerp(raiz, 0.4); c2.y += H * 0.5;
      const dir = tip.clone().sub(raiz).normalize(), side = new THREE.Vector3().crossVectors(dir, UP).normalize();
      const ruta = bezier(raiz, c1, c2, tip, 32), total = largo(ruta);
      recorrer(tr, ruta, lerp(H * 0.25, total, abre));
      for (let j = 1; j < tr.n; j++) {
        const u = j / (tr.n - 1), q = tr.goal[j], env = Math.sin(u * Math.PI);
        q.addScaledVector(side, Math.sin(u * 7 - this.t * 4.5 + i * 1.7) * H * 0.09 * env);
        q.y += Math.cos(u * 6 - this.t * 3.5 + i) * H * 0.07 * env;
      }
      this.evitar(tr);
      tr.seguir(dt * 1.4, 0.3); tr.dibujar(this.t, 0.15 + 0.15 * Math.sin(this.t * 3 + i));
      if (Math.random() < 0.5) { const q = tr.pts[Math.floor(rnd(2, tr.n))]; this.g.fx.sparkle(q.x + rnd(-0.1, 0.1), q.y + rnd(-0.1, 0.1), q.z + rnd(-0.1, 0.1), Math.random() < 0.5 ? ORO : 0xffffff, 0.8); }
    });
  }
  melenaAureola(k) {
    const a = this.aureola; if (!a) return;
    const p = this.p, H = p.H, f = this.fwd, on = k > 0.01;
    const c = V(p.pos.x - f.x * H * 0.3, p.pos.y + H * 1.0, p.pos.z - f.z * H * 0.3);
    a.halo.visible = on; a.cercos.forEach((m) => { m.visible = on; }); a.runas.forEach((r) => { r.visible = on; });
    if (!on) return;
    a.halo.position.copy(c); a.halo.scale.setScalar(H * 2.8 * k); a.halo.material.opacity = 0.5 * k;
    a.cercos.forEach((m, i) => { m.position.copy(c); m.rotation.set(0, p.facing, this.t * (i ? -0.4 : 0.3)); m.scale.setScalar(H * (0.8 + 0.18 * i) * k); m.material.opacity = (0.8 - 0.25 * i) * k; });
    const R = H * 0.8 * k, r = V(Math.cos(p.facing), 0, -Math.sin(p.facing));
    a.runas.forEach((s, i) => {
      const an = this.t * 0.7 + (i / a.runas.length) * TAU;
      s.position.set(c.x + r.x * Math.cos(an) * R, c.y + Math.sin(an) * R, c.z + r.z * Math.cos(an) * R);
      s.scale.setScalar(H * 0.16 * k); s.material.opacity = (0.65 + 0.35 * Math.sin(this.t * 4 + i)) * k;
    });
  }
  begin() {
    this.an = this.p.model && this.p.model.root ? anclas(this.p.model) : null;
    if (!this.an) return false;
    this.start();
    return true;
  }
  build() {
    const d = this.def;
    return [
      { name: 'carga', dur: d.chargeT, enter: this.enterCharge, tick: this.tickCharge },
      { name: 'agarre', dur: d.grabT, enter: this.enterGrab, tick: this.tickGrab },
      { name: 'elevar', dur: d.liftT, enter: this.enterLift, tick: this.tickLift },
      { name: 'tension', dur: d.tenseT, enter: this.enterTense, tick: this.tickTense },
      { name: 'azote', dur: d.slamT, enter: this.enterSlam, tick: this.tickSlam, exit: this.azotar },
      { name: 'tension2', dur: d.tense2T, enter: this.enterTense, tick: this.tickTense },
      { name: 'lanzar', dur: d.throwT, enter: this.enterThrow, tick: this.tickThrow, exit: this.aterrizar },
      { name: 'retraer', dur: d.backT, enter: () => this.sfx('shimmer'), tick: this.tickBack },
      { name: 'recuperacion', dur: d.recover, enter: this.enterRest, tick: (dt, k) => { this.pose.rx = 0.12 * (1 - ease(k)); this.pose.sy = lerp(0.96, 1, ease(k)); } },
    ];
  }

  /* ---------- utilidades ---------- */
  nudo(lado, cual, out = new THREE.Vector3()) {
    const { mesh, lados } = this.an, q = lados[lado][cual];
    out.copy(q.p);
    mesh.applyBoneTransform(q.i, out);
    return out.applyMatrix4(mesh.matrixWorld);
  }
  ancla(lado, out) { return this.nudo(lado, 'aro', out); }
  // dirección en la que la trenza sale por debajo de su aro
  salida(lado) { return this.nudo(lado, 'punta').sub(this.ancla(lado)).normalize(); }
  // antepone al camino el tramo de la trenza original: nacimiento → aro (así es UNA sola pieza)
  desdeRaiz(lado, ruta) {
    const a = this.nudo(lado, 'raiz'), b = this.ancla(lado), tramo = [];
    for (let k = 0; k < 6; k++) tramo.push(a.clone().lerp(b, k / 6));
    return tramo.concat(ruta);
  }
  // grosor a lo largo del látigo: el de la trenza original hasta pasar el aro, y desde ahí va engordando
  grosorEn(d, i) {
    const H = this.p.H, original = H * 0.0165, grueso = H * 0.064, raiz = this.largoRaiz[i];
    const t = this.transforma;
    const sube = ease(clamp((d - raiz - 0.06) / (H * 0.62), 0, 1));
    const antes = original * (1 + 0.25 * t);                                    // sobre la cabeza apenas se hincha: no la atraviesa
    return lerp(antes, lerp(original * 1.15, grueso * (1.08 - 0.3 * clamp((d - 2) / 9, 0, 1)), sube * t), clamp((d - raiz * 0.6) / (raiz * 0.4 + 0.05), 0, 1));
  }
  suelo(x, z, y) { return this.p.floorY(x, z, y + 1.5); }
  ejes() { const f = this.fwd; return { f: V(f.x, 0, f.z), l: V(f.z, 0, -f.x) }; } // l = su izquierda
  libre(x, z, y, alto) { const w = this.g.world; return !w.solidsNear || !w.solidsNear(x - 0.3, x + 0.3, z - 0.3, z + 0.3, []).some((s) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.y1 > y + 0.6 && s.y0 < y + alto); }
  // mueve a un enemigo solo si el destino es transitable (los jefes no se arrastran)
  mover(t, x, z) {
    if (t.heavy || t.dead) return;
    const y = this.suelo(x, z, t.pos.y);
    if (Math.abs(y - t.pos.y) < 1.5 && this.libre(x, z, y, this.altura(t))) { t.pos.x = x; t.pos.z = z; }
  }
  // recorrido libre: sale del aro hacia delante y hacia fuera (nunca a través de la armadura) y llega a `fin`
  rutaLibre(lado, fin, arco = 0.3) {
    const H = this.p.H, { f, l } = this.ejes(), s = lado ? 1 : -1, a = this.ancla(lado), L = a.distanceTo(fin);
    const c1 = a.clone().addScaledVector(this.salida(lado), Math.min(H * 0.42, L * 0.45)).addScaledVector(f, L * 0.1).addScaledVector(l, s * L * 0.2); // sale del aro siguiendo la trenza
    const c2 = fin.clone().lerp(a, 0.35).addScaledVector(l, s * L * 0.14); c2.y += L * arco;
    return this.desdeRaiz(lado, bezier(a, c1, c2, fin, 48));
  }
  // recorrido de atrapar: arco abierto por su lado hasta el costado del enemigo y varias vueltas en hélice a su torso
  rutaPresa(q, i, apriete, arco = 0.2) {
    const t = q.t, H = this.p.H, { f, l } = this.ejes(), s = i ? 1 : -1, a = this.ancla(i), c = q.fijo || { x: t.pos.x, y: t.pos.y + (t.liftY || 0), z: t.pos.z };
    const h = this.altura(t), r = ((t.radius || 0.5) * (t.heavy ? 0.9 : 0.95) + 0.14) * apriete, dos = q.trenzas.length > 1;
    const ang0 = Math.atan2(a.z - c.z, a.x - c.x) + s * Math.PI / 2; // entra por su costado, tangente al cuerpo
    const y0 = c.y + h * (dos ? (i ? 0.5 : 0.16) : 0.2), sube = h * (dos ? 0.34 : 0.52), vueltas = dos ? 1.9 : 2.3;
    const punto = (u) => { const an = ang0 + s * u * TAU * vueltas; return V(c.x + Math.cos(an) * r, y0 + u * sube, c.z + Math.sin(an) * r); };
    const entra = punto(0), L = a.distanceTo(entra), tg = V(-Math.sin(ang0) * s, 0, Math.cos(ang0) * s);
    const c1 = a.clone().addScaledVector(this.salida(i), H * 0.45).addScaledVector(f, H * 0.15).addScaledVector(l, s * L * 0.24); c1.y += L * arco * 0.8;
    const c2 = entra.clone().addScaledVector(tg, -L * 0.3); c2.y += L * arco * 0.6;
    const ruta = this.desdeRaiz(i, bezier(a, c1, c2, entra, 48)), entrada = largo(ruta);
    for (let k = 1; k <= 72; k++) ruta.push(punto(k / 72));
    return { ruta, entrada, total: largo(ruta), cil: { x: c.x, z: c.z, r: r * 0.86, y0: c.y, y1: c.y + h } };
  }
  // ondulación en tres dimensiones que viaja por la parte libre (nunca en lo ya enrollado)
  ondular(tr, amp, fase, libre, L) {
    if (amp <= 0.001) return;
    const a = tr.goal[0], dir = tr.goal[tr.n - 1].clone().sub(a).normalize(), side = new THREE.Vector3().crossVectors(dir, UP).normalize();
    for (let i = 1; i < tr.n; i++) {
      const d = (i / (tr.n - 1)) * L, ini = tr.raiz + 0.15, env = Math.sin(clamp((d - ini) / Math.max(0.1, libre - ini), 0, 1) * Math.PI);
      if (d >= libre) break;
      tr.goal[i].addScaledVector(side, Math.sin(d * 1.9 - fase) * amp * env);
      tr.goal[i].y += Math.cos(d * 1.9 - fase) * amp * 0.7 * env;
    }
  }
  // no atraviesan el torso de Voya, ni el suelo, ni los obstáculos del escenario
  evitar(tr) {
    const p = this.p, H = p.H, R = H * 0.3, w = this.g.world, ref = p.pos.y + 1.5;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const q of tr.goal) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
    const solidos = w.solidsNear ? w.solidsNear(x0, x1, z0, z1, []) : [];
    let gy = this.suelo(p.pos.x, p.pos.z, p.pos.y), d0 = 0;
    for (let i = 1; i < tr.n; i++) {
      const q = tr.goal[i];
      d0 += q.distanceTo(tr.goal[i - 1]);
      if (d0 < tr.raiz + 0.3) continue; // el tramo de la trenza original se respeta tal cual
      if (i % 5 === 0) gy = this.suelo(q.x, q.z, Math.max(q.y, ref - 1.5));
      const dx = q.x - p.pos.x, dz = q.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < R && q.y < p.pos.y + H * 0.82 && q.y > p.pos.y - 0.2) { const f = this.fwd, k = d < 1e-3 ? 0 : R / d; q.x = k ? p.pos.x + dx * k : p.pos.x + f.x * R; q.z = k ? p.pos.z + dz * k : p.pos.z + f.z * R; }
      if (q.y < gy + 0.14 && q.y > gy - 2.5) q.y = gy + 0.14;
      for (const b of solidos) if (q.x > b.x0 && q.x < b.x1 && q.z > b.z0 && q.z < b.z1 && q.y > b.y0 && q.y < b.y1 + 0.12 && b.y1 - p.pos.y < 2.5) q.y = b.y1 + 0.12;
    }
  }
  chispas(at, n = 2, r = 0.15) { for (let i = 0; i < n; i++) this.g.fx.sparkle(at.x + rnd(-r, r), at.y + rnd(-r, r), at.z + rnd(-r, r), Math.random() < 0.5 ? BLUE : ICE, 0.7); }
  camara(extra) {
    const ch = this.g.chase;
    if (extra) { if (this.distAntes === undefined) this.distAntes = ch.distTarget; ch.distTarget = this.p.cam.dist + extra; } else if (this.distAntes !== undefined) { ch.distTarget = this.distAntes; this.distAntes = undefined; }
  }
  // todo el cuerpo lanza las trenzas: torso, cabeza, hombros y brazos (se suma a la animación del modelo)
  cuerpo() {
    this.setBones((B, dt, t, fx) => {
      const s = this.stageName, k = ease(this.stageK);
      let cabeza = 0, giro = 0, pecho = 0, brazo = 0;
      const antes = Math.sin(clamp(this.stageK / 0.45, 0, 1) * Math.PI); // se recoge un instante antes de abrirse
      let alza = 0;
      if (s === 'carga') { cabeza = -0.28 * k + 0.22 * antes; pecho = -0.12 * k + 0.2 * antes; brazo = 0.45 * k; alza = -0.3 * k; }
      else if (s === 'agarre') { cabeza = lerp(-0.28, 0.12, k); pecho = lerp(-0.1, 0.18, k); brazo = 0.55; }
      else if (s === 'elevar') { cabeza = lerp(0.12, -0.3, k); pecho = lerp(0.18, -0.16, k); brazo = 0.6 + 0.25 * k; }
      else if (s === 'tension') { cabeza = -0.34; pecho = -0.16 - 0.12 * k; giro = -0.5 * k; brazo = 0.85; }
      else if (s === 'azote') { cabeza = lerp(-0.34, 0.5, k); pecho = lerp(-0.28, 0.36, k); giro = lerp(-0.5, 0.3, k); brazo = lerp(0.85, 0.15, k); }
      else if (s === 'tension2') { cabeza = lerp(0.5, -0.1, k); pecho = lerp(0.36, -0.1, k); giro = lerp(0.3, -0.55, k); brazo = 0.7; }
      else if (s === 'lanzar') { cabeza = -0.1; pecho = -0.1 + 0.25 * k; giro = lerp(-0.55, 0.75, ease(clamp(this.stageK / 0.6, 0, 1))); brazo = 0.75; }
      else if (s === 'retraer') { cabeza = -0.1 * (1 - k); pecho = 0.15 * (1 - k); giro = 0.75 * (1 - k); brazo = 0.75 * (1 - k); }
      else if (s === 'recuperacion') alza = 0;
      if (s === 'agarre') alza = lerp(-0.3, -1.0, k);
      else if (s === 'elevar') alza = lerp(-1.0, -1.5, k);
      else if (s === 'tension') alza = lerp(-1.5, -2.1, k);
      else if (s === 'azote') alza = lerp(-2.1, -0.35, k * k);
      else if (s === 'tension2') alza = lerp(-0.35, -0.9, k);
      else if (s === 'lanzar') alza = -0.9;
      else if (s === 'retraer') alza = -0.9 * (1 - k);
      fx.rot(B.upper_arm_L, 1, 0, 0, alza * 0.3); fx.rot(B.upper_arm_R, 1, 0, 0, alza * 0.3);
      fx.rot(B.forearm_L, 1, 0, 0, alza * 0.1); fx.rot(B.forearm_R, 1, 0, 0, alza * 0.1);
      fx.rot(B.chest, 1, 0, 0, pecho); fx.rot(B.chest, 0, 1, 0, giro * 0.6);
      fx.rot(B.head, 1, 0, 0, cabeza); fx.rot(B.head, 0, 1, 0, giro * 0.3);
      fx.rot(B.upper_arm_L, 0, 0, 1, brazo * 0.8); fx.rot(B.upper_arm_R, 0, 0, 1, -brazo * 0.8);
    });
  }
  aroBase(escala) { this.aros.forEach((s, i) => { s.position.copy(this.ancla(i)); if (escala !== undefined) s.scale.setScalar(Math.max(0.001, escala)); }); }
  cercanos(r) {
    const p = this.p;
    return this.combat.inCircle(p.pos.x, p.pos.z, r)
      .filter((t) => !t.prop && !t.dead && !t.held)
      .sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z));
  }
  altura(t) { return t.heavy ? t.S.height : t.barH || 1.6; }
  centroDe(t) { return V(t.pos.x, t.pos.y + (t.liftY || 0) + this.altura(t) * 0.5, t.pos.z); }

  /* ---------- 1. carga: los aros se encienden y las dos trenzas se separan del cuerpo ---------- */
  enterCharge() {
    this.cuerpo();
    this.presas = []; this.desde = null; this.forma = null; this.mezcla = 0; this.largoRaiz = [0.2, 0.2]; this.transforma = 0; this.pulsos = -1;
    this.trenzas = [0, 1].map((i) => { const tr = new Trenza(this.g.scene, { grosor: this.p.H * 0.066, n: LITE ? 60 : 104, radial: LITE ? 5 : 8 }); tr.raiz = 0.2; tr.perfil = (d) => this.grosorEn(d, i); this.track({ kill: () => tr.dispose() }); tr.visible(false); return tr; });
    this.aros = [0, 1].map(() => { const s = glowSprite(BLUE); s.visible = true; s.scale.setScalar(0.001); this.g.scene.add(s); this.track({ kill: () => { this.g.scene.remove(s); s.material.dispose(); } }); return s; });
    this.amb = this.v2.ambience({ color: '#2a4a8a', alpha: 0.2, blend: 'multiply', exposure: 0.82, dur: 3.6, fin: 0.3, fout: 0.8 });
    this.sfx('shimmer'); audio.whoosh();
  }
  reposo(i, k) {
    const p = this.p, H = p.H, { f, l } = this.ejes(), s = i ? 1 : -1, a = this.ancla(i);
    const tip = a.clone().addScaledVector(f, H * 0.55).addScaledVector(l, s * H * 1.1); tip.y = p.pos.y + H * (1.05 + 0.08 * Math.sin(this.t * 2.6 + i));
    return a.lerp(tip, ease(k));
  }
  // coloca la trenza sobre su camino (longitud L) y le da el grosor que corresponde a cada punto
  tender(tr, i, ruta, L) {
    this.largoRaiz[i] = this.nudo(i, 'raiz').distanceTo(this.ancla(i));
    tr.raiz = this.largoRaiz[i]; tr.largoVivo = L;
    recorrer(tr, ruta, L);
  }
  // largo de la trenza original: nacimiento → aro → punta
  corto(i) { return this.largoRaiz[i] + this.ancla(i).distanceTo(this.nudo(i, 'punta')); }
  // camino exacto de la trenza original
  original(i) { return this.desdeRaiz(i, [this.ancla(i), this.nudo(i, 'punta')]); }
  tickCharge(dt, k) {
    const p = this.p, H = p.H;
    this.pose.sy = 1 - 0.07 * Math.sin(clamp(k / 0.45, 0, 1) * Math.PI) - 0.02 * ease(k);
    this.aroBase(H * (0.06 + 0.1 * ease(k) + 0.04 * Math.sin(k * Math.PI * 5) ** 2)); // pulsos azules y dorados en los aros
    const pulsos = Math.floor(k * 3.2);
    if (pulsos !== this.pulsos && k < 0.95) {
      this.pulsos = pulsos;
      for (let i = 0; i < 2; i++) { const a = this.ancla(i); this.vfx.ring(a.x, a.y, a.z, { r0: 0.05, r1: 0.34, dur: 0.22, color: pulsos % 2 ? ORO : BLUE, opacity: 0.9 }); }
    }
    const sale = ease(clamp((k - 0.3) / 0.7, 0, 1));
    this.transforma = ease(clamp((k - 0.2) / 0.75, 0, 1));
    this.trenzas.forEach((tr, i) => {
      tr.visible(k > 0.12);
      this.largoRaiz[i] = this.nudo(i, 'raiz').distanceTo(this.ancla(i));
      const ruta = this.rutaLibre(i, this.reposo(i, 1), 0.5), corta = this.corto(i), total = largo(ruta);
      // primero la trenza original se eleva; después se alarga
      const eleva = ease(clamp((k - 0.15) / 0.4, 0, 1));
      this.tender(tr, i, ruta, lerp(corta, total, sale));
      const quieta = this.original(i), lq = largo(quieta);
      if (eleva < 1) { const viva = tr.goal.map((v) => v.clone()); recorrer(tr, quieta, Math.min(lq, corta)); tr.goal.forEach((v, j) => v.lerp(viva[j], eleva)); tr.desfase = -tr.largoVivo; }
      tr.suelto = Math.sin(clamp((k - 0.2) / 0.75, 0, 1) * Math.PI); // los mechones se separan y vuelven a trenzarse, ya gruesos
      this.ondular(tr, H * 0.1 * sale, this.t * 5 + i * 2.4, tr.largoVivo, tr.largoVivo); this.evitar(tr);
      tr.seguir(dt, 1); tr.dibujar(this.t, k);
      if (Math.random() < 0.7) { const q = tr.pts[Math.floor(rnd(1, tr.n))]; this.g.fx.sparkle(q.x, q.y, q.z, Math.random() < 0.5 ? ORO : BLUE, 0.5); }
    });
  }

  /* ---------- 2. agarre: cada trenza a un enemigo; con uno solo, las dos lo sujetan ---------- */
  enterGrab() {
    const vivos = this.cercanos(this.def.range).slice(0, 2);
    if (vivos[0]) this.face(vivos[0].pos.x, vivos[0].pos.z);
    this.camara(0.8);
    const { l } = this.ejes(), p = this.p;
    const lado = (t) => (t.pos.x - p.pos.x) * l.x + (t.pos.z - p.pos.z) * l.z;
    vivos.sort((a, b) => lado(a) - lado(b)); // cada uno con la trenza de su lado: no se cruzan
    this.presas = vivos.map((t, i) => ({ t, kind: rango(t), trenzas: vivos.length === 1 ? [0, 1] : [i], s: vivos.length === 1 ? (lado(t) < 0 ? -1 : 1) : i ? 1 : -1, alt: 0, spin: 0 }));
    audio.whoosh(); this.sfx('flap');
  }
  // dibuja las dos trenzas: recorren su camino hasta la presa y se enrollan; sin presa, van hacia `libre(i)`
  latiguear(dt, libre, { envuelve = 1, avance = 1, apriete = 1, energia = 1, onda = 0, rapido = 1, arco = 0.2 } = {}) {
    const H = this.p.H, corta = H * 1.3;
    this.transforma = 1;
    for (let i = 0; i < 2; i++) {
      const tr = this.trenzas[i], q = this.presas.find((x) => x.trenzas.includes(i));
      let ruta, L, libreL;
      tr.obstaculos.length = 0;
      if (q) {
        const suelta = q.abre || 0, c = this.rutaPresa(q, i, apriete * (1 + 0.6 * suelta) * (1 + 0.5 * (1 - envuelve)), arco);
        ruta = c.ruta; libreL = c.entrada;
        L = lerp(Math.min(corta, c.entrada), c.entrada, avance) + (c.total - c.entrada) * envuelve * (1 - suelta);
        if (envuelve > 0.05 && !q.fijo) tr.obstaculos.push(c.cil);
        tr.fijo = envuelve > 0.02 && L > c.entrada ? c.entrada / L : 2;
      } else {
        ruta = this.rutaLibre(i, libre(i), 0.22); const total = largo(ruta);
        L = lerp(Math.min(corta, total), total, avance); libreL = L; tr.fijo = 2;
      }
      this.tender(tr, i, ruta, L); tr.suelto = 0;
      this.ondular(tr, H * onda, this.t * 7 + i * Math.PI, Math.min(L, libreL), L);
      this.evitar(tr);
      if (this.forma && this.mezcla > 0) tr.goal.forEach((v, j) => v.lerp(this.forma[i][j], this.mezcla)); // sale de donde estaba, sin saltos
      tr.seguir(dt * rapido, q ? 1 : 0.4); tr.dibujar(this.t, energia);
      if (Math.random() < 0.4) this.chispas(tr.pts[tr.n - 1], 1);
    }
  }
  // en el instante en que rodea el torso: destello dorado y azul, pulso y sacudida del enemigo
  contacto(q) {
    q.tocado = true;
    const c = this.centroDe(q.t), vfx = this.vfx;
    vfx.orb(c.clone(), { r: 0.45, color: 0xfff0c0, life: 0.18, opacity: 0.75, grow: 2.4 });
    vfx.ring(c.x, c.y, c.z, { r0: 1.7, r1: 0.6, dur: 0.22, color: ORO, opacity: 0.9 });
    vfx.ring(c.x, c.y, c.z, { r0: 0.4, r1: 1.9, dur: 0.3, color: BLUE, opacity: 0.8 });
    vfx.sparks(c.x, c.y, c.z, ORO, 10, 2.4); vfx.sparks(c.x, c.y, c.z, ICE, 8, 2);
    q.t.punch = 1; this.sfx('stick');
  }
  tickGrab(dt, k) {
    this.aroBase();
    if (!this.forma) this.forma = this.trenzas.map((tr) => tr.pts.map((v) => v.clone()));
    this.mezcla = 1 - ease(clamp(k / 0.3, 0, 1));
    // acelera hacia el enemigo y, al llegar, da las vueltas
    const avance = Math.pow(clamp(k / 0.62, 0, 1), 1.7), envuelve = ease(clamp((k - 0.6) / 0.37, 0, 1)), { f } = this.ejes(), H = this.p.H;
    this.latiguear(dt, (i) => this.reposo(i, 1).addScaledVector(f, H * 2.2), { avance, envuelve, onda: 0.2 * (1 - 0.5 * avance), rapido: 1.6 });
    for (const q of this.presas) if (!q.tocado && !q.t.dead && envuelve > 0.45) this.contacto(q);
  }

  /* ---------- 3. elevar: forcejean colgados ---------- */
  enterLift() {
    const d = this.def, total = d.liftT + d.tenseT + d.slamT + d.tense2T + d.throwT + 0.3;
    for (const q of this.presas) {
      if (q.t.dead) continue;
      const t = q.t, fase = rnd(0, TAU);
      q.presa = retener(this.combat, t, total, {
        lift: 0,
        onUpdate: () => { t.liftY = q.alt; t.liftSpin = q.spin + Math.sin(this.t * (q.kind === 'soldado' ? 11 : 7) + fase) * (t.heavy ? 0.08 : 0.45); t.liftTilt = t.heavy ? 0 : Math.sin(this.t * 13 + fase) * 0.16 + (q.tumbo || 0); },
        onRelease: () => { t.liftTilt = 0; },
      });
      t.punch = 1;
      this.vfx.sparks(t.pos.x, t.pos.y + this.altura(t) * 0.5, t.pos.z, ICE, 10, 2);
    }
    this.camara(1.4); this.shake(0.12); this.sfx('stick');
  }
  tickLift(dt, k) {
    const d = this.def;
    this.aroBase();
    for (const q of this.presas) q.alt = d.lift[q.kind] * ease(k);
    this.mezcla = 0;
    this.trenzas.forEach((tr) => { tr.tirante = ease(k); tr.pulso = (this.stageK * 1.6) % 1; }); // la tensión viaja del aro a la presa
    this.latiguear(dt, (i) => this.reposo(i, 1).setY(this.p.pos.y + this.p.H * (0.55 + 0.7 * ease(k))), { apriete: 1 - 0.06 * Math.sin(k * Math.PI), onda: 0.07 * (1 - k), arco: 0.2 - 0.08 * ease(k) });
  }

  /* ---------- TENSIÓN: un instante de quietud, los aros arden y el pelo se estira antes del golpe ---------- */
  enterTense() {
    for (let i = 0; i < 2; i++) {
      const a = this.ancla(i);
      this.vfx.ring(a.x, a.y, a.z, { r0: 0.9, r1: 0.1, dur: 0.22, color: BLUE, opacity: 0.9 });
    }
    this.g.slowT = Math.max(this.g.slowT || 0, 0.07);
    this.sfx('chime');
  }
  tickTense(dt, k) {
    const e = ease(clamp(k / 0.5, 0, 1));
    this.trenzas.forEach((tr) => { tr.fuego = e; tr.tirante = e; tr.pulso = (this.stageK * 2) % 1; });
    this.aroBase(this.p.H * (0.25 + 0.3 * e + 0.03 * Math.sin(this.t * 9)));
    const primera = this.stageName === 'tension';
    this.latiguear(dt, (i) => {
      const { f, l } = this.ejes(), H = this.p.H, s = i ? 1 : -1;
      return this.ancla(i).addScaledVector(f, -H * 0.2).addScaledVector(l, s * H * 1.5).setY(this.p.pos.y + H * (primera ? 1.6 : 0.9));
    }, { apriete: 1 - 0.12 * e, rapido: 2, energia: 1.2, arco: 0.12 * (1 - e) + 0.03 });
    // descargas eléctricas saltando entre los aros
    if (Math.random() < 0.3) {
      const tr = this.trenzas[Math.random() < 0.5 ? 0 : 1], a = tr.anillos[Math.floor(Math.random() * 3)].position;
      this.vfx.bolt(a.clone(), a.clone().add(V(rnd(-0.6, 0.6), rnd(-0.4, 0.6), rnd(-0.6, 0.6))), { color: BLUE, life: 0.08, jag: 0.18 });
      if (e > 0.6) for (const q of this.presas) if (!q.t.dead) this.chispas(this.centroDe(q.t), 1, 0.6);
    }
    this.pose.sy = 1 - 0.08 * e;
  }

  /* ---------- 4. azote: los levanta por encima y los estrella (contra otro enemigo si lo hay) ---------- */
  enterSlam() {
    const p = this.p, { f, l } = this.ejes(), usados = new Set(this.presas.map((q) => q.t));
    const otros = this.cercanos(6.5).filter((t) => !usados.has(t) && !t.heavy);
    for (const q of this.presas) {
      q.de = { x: q.t.pos.x, z: q.t.pos.z }; q.alt0 = q.alt;
      const blanco = otros.shift();
      if (blanco) { q.a = { x: blanco.pos.x, z: blanco.pos.z }; usados.add(blanco); }
      else { const x = p.pos.x + f.x * 3 + l.x * q.s * 1.7, z = p.pos.z + f.z * 3 + l.z * q.s * 1.7; q.a = { x, z }; }
    }
    audio.whoosh(); this.sfx('snap');
  }
  // punta libre (sin enemigo): sube y restalla contra el suelo
  puntoSuelo(i) {
    const p = this.p, { f, l } = this.ejes(), s = i ? 1 : -1;
    const x = p.pos.x + f.x * 3.2 + l.x * s * 1.5, z = p.pos.z + f.z * 3.2 + l.z * s * 1.5;
    return V(x, this.suelo(x, z, p.pos.y) + 0.1, z);
  }
  tickSlam(dt, k) {
    const e = k * k, H = this.p.H;
    this.trenzas.forEach((tr) => { tr.fuego = 1 - 0.6 * k; tr.tirante = 1; tr.pulso = k; });
    this.aroBase(H * (0.7 - 0.4 * k));
    for (const q of this.presas) {
      if (q.t.dead) continue;
      this.mover(q.t, lerp(q.de.x, q.a.x, e), lerp(q.de.z, q.a.z, e));
      q.alt = q.t.heavy ? q.alt0 : q.alt0 * (1 - e) + Math.sin(Math.min(1, k * 1.35) * Math.PI) * 1.9;
      q.tumbo = q.t.heavy ? 0 : q.s * 1.4 * ease(k);
      if (Math.random() < 0.8) this.chispas(this.centroDe(q.t), 2, 0.3); // estela de velocidad
    }
    this.latiguear(dt, (i) => {
      const arriba = this.ancla(i).setY(this.p.pos.y + H * 2);
      return arriba.lerp(this.puntoSuelo(i), e);
    }, { rapido: 3, apriete: 0.9, arco: lerp(0.45, -0.02, e) }); // el arco sube y restalla hacia abajo
  }
  // golpe contra el suelo: onda, polvo y fragmentos
  estallido(at, fuerte) {
    const vfx = this.vfx;
    vfx.orb(V(at.x, at.y + 0.5, at.z), { r: fuerte ? 0.9 : 0.6, color: 0xeafaff, life: 0.18, opacity: 0.55, grow: 2.2 });
    [[0xffffff, 1.6, 0.25], [BLUE, 2.6, 0.45]].forEach(([col, r1, dur]) => vfx.ring(at.x, null, at.z, { r0: 0.2, r1: r1 * (fuerte ? 1.2 : 1), dur, color: col, opacity: 0.9 }));
    vfx.ring(at.x, null, at.z, { r0: 0.4, r1: fuerte ? 3.6 : 2.4, dur: 0.55, color: ORO, opacity: 0.7 });
    vfx.dust(at.x, at.y + 0.15, at.z, fuerte ? 22 : 14, 2.6);
    for (let i = 0; i < (fuerte ? 14 : 8); i++) this.g.fx.rock(at.x, at.y + 0.2, at.z);
    vfx.sparks(at.x, at.y + 0.3, at.z, ORO, 12, 3);
    vfx.sparks(at.x, at.y + 0.3, at.z, ICE, 14, 3.5);
    const gr = grietas(fuerte ? 2.4 : 1.7);
    gr.position.set(at.x, at.y + 0.06, at.z); gr.userData.temp = true;
    vfx.add(gr, 1.8, (it) => { gr.material.opacity = clamp((1.8 - it.t) / 0.9, 0, 1); gr.scale.setScalar(0.3 + 0.7 * ease(clamp(it.t / 0.15, 0, 1))); });
    this.shake(fuerte ? 0.32 : 0.2); this.sfx('boom'); audio.noiseBurst(0.35, 260, 0.8, 'lowpass');
    this.g.slowT = Math.max(this.g.slowT || 0, 0.06);
  }
  // daño de un golpe: la presa y quien esté junto al impacto, UNA vez cada uno
  impactar(tabla) {
    const d = this.def, tocados = new Set();
    const puntos = this.presas.length ? this.presas.map((q) => q.t.pos) : [0, 1].map((i) => this.puntoSuelo(i));
    for (const q of this.presas) if (!q.t.dead) tocados.add(q.t);
    for (const at of puntos) for (const t of this.combat.inCircle(at.x, at.z, d.blastR)) tocados.add(t);
    for (const t of tocados) {
      if (t.dead) continue;
      if (t.prop) { this.hit(t, tabla.soldado); continue; }
      const kind = rango(t);
      this.hit(t, tabla[kind]);
      if (t.dead) continue;
      t.punch = 1;
      if (this.presas.some((q) => q.t === t)) continue;
      const c = puntos[0], { dx, dz } = this.awayFrom(t, c.x, c.z);
      this.combat.push(t, dx || 1, dz, kind === 'soldado' ? 8 : kind === 'capitan' ? 4 : 2);
      this.combat.root(t, 0.8);
    }
  }
  azotar() {
    for (const q of this.presas) q.alt = q.t.heavy ? q.alt : 0;
    const puntos = this.presas.length ? this.presas.filter((q) => !q.t.dead).map((q) => q.t.pos) : [0, 1].map((i) => this.puntoSuelo(i));
    puntos.forEach((at) => this.estallido(at, true));
    this.impactar(this.def.damage);
  }

  /* ---------- 5. lanzamiento: giro del cuerpo, balanceo y suelta ---------- */
  enterThrow() {
    const p = this.p, { f, l } = this.ejes();
    for (const q of this.presas) {
      q.de = { x: q.t.pos.x, z: q.t.pos.z };
      q.a = { x: q.de.x + f.x * 2.2 + l.x * q.s * 2.6, z: q.de.z + f.z * 2.2 + l.z * q.s * 2.6 };
    }
    audio.whoosh(); this.sfx('flap');
  }
  tickThrow(dt, k) {
    const e = ease(k), H = this.p.H;
    this.trenzas.forEach((tr) => { tr.fuego = 0.5 * (1 - k); tr.tirante = 1 - clamp((k - 0.5) * 2, 0, 1); tr.pulso = -1; });
    this.aroBase(H * 0.3);
    for (const q of this.presas) {
      if (q.t.dead) continue;
      this.mover(q.t, lerp(q.de.x, q.a.x, e), lerp(q.de.z, q.a.z, e));
      q.alt = q.t.heavy ? this.def.lift.jefe * (1 - k) : Math.sin(k * Math.PI) * 1.8;
      q.tumbo = q.t.heavy ? 0 : q.s * (1.4 + 4.9 * e); // da una vuelta en el aire
      q.suelto = k > 0.55; // la trenza lo suelta y sigue volando solo
      if (q.suelto) { if (!q.fijo) q.fijo = { x: q.t.pos.x, y: q.t.pos.y + (q.t.liftY || 0), z: q.t.pos.z }; q.abre = ease(clamp((k - 0.55) / 0.45, 0, 1)); } // se desenrolla
      if (q.suelto && Math.random() < 0.7) this.chispas(this.centroDe(q.t), 2, 0.3);
    }
    // barrido lateral de las dos trenzas
    this.latiguear(dt, (i) => {
      const { f, l } = this.ejes(), s = i ? 1 : -1, an = lerp(-1.1, 1.3, e) * s;
      return this.ancla(i).addScaledVector(f, Math.cos(an) * H * 2.4).addScaledVector(l, s * (0.4 + Math.sin(Math.abs(an))) * H).setY(this.p.pos.y + H * (1.1 - 0.5 * k));
    }, { rapido: 2, apriete: 0.94, onda: 0.1 * k });
  }
  aterrizar() {
    for (const q of this.presas) if (!q.t.dead) { q.alt = 0; this.estallido(q.t.pos, false); }
    if (this.presas.length) this.impactar(this.def.throwDamage);
    // derribados: quedan tendidos un momento antes de levantarse
    for (const q of this.presas) {
      if (q.presa) { q.presa.life = 0; q.presa.end(); q.presa = null; }
      const t = q.t;
      if (t.dead || t.heavy) continue;
      this.combat.root(t, 1.4); this.combat.slow(t, 0.5, 2.5);
      let edad = 0;
      retener(this.combat, t, 1.3, { lift: 0, onUpdate: () => { edad += 1 / 60; t.liftY = 0; t.liftTilt = q.s * 1.45 * clamp((1.3 - edad) / 0.35, 0, 1); }, onRelease: () => { t.liftTilt = 0; } });
    }
    this.presas = [];
  }

  /* ---------- 6. regreso: las dos trenzas recuperan su longitud ---------- */
  tickBack(dt, k) {
    const p = this.p, H = p.H;
    if (!this.desde) { this.desde = this.trenzas.map((tr) => tr.pts.map((v) => v.clone())); this.camara(0); }
    const e = ease(clamp(k / 0.8, 0, 1)), vuelve = ease(clamp((k - 0.5) / 0.5, 0, 1));
    this.transforma = 1 - ease(clamp((k - 0.3) / 0.7, 0, 1)); // va perdiendo volumen
    this.trenzas.forEach((tr, i) => {
      tr.fuego = 0; tr.tirante = 0; tr.pulso = -1; tr.fijo = 2; tr.obstaculos.length = 0;
      this.largoRaiz[i] = this.nudo(i, 'raiz').distanceTo(this.ancla(i));
      const a = this.ancla(i), ruta = this.desde[i].map((v) => v.clone()), delta = this.nudo(i, 'raiz').sub(ruta[0]);
      ruta.forEach((v) => v.add(delta));
      const corta = this.corto(i), L = lerp(Math.max(corta, largo(ruta)), corta, e);
      this.tender(tr, i, ruta, L);
      this.ondular(tr, H * 0.18 * Math.sin(e * Math.PI), -this.t * 9 + i * 2, L, L); // ondas de la punta a la raíz
      this.evitar(tr);
      // los mechones se vuelven a entrelazar y la forma termina EXACTAMENTE sobre la trenza original
      tr.suelto = 0.6 * Math.sin(clamp((k - 0.35) / 0.65, 0, 1) * Math.PI);
      if (vuelve > 0) { const viva = tr.goal.map((v) => v.clone()); recorrer(tr, this.original(i), corta); tr.goal.forEach((v, j) => v.lerp(viva[j], 1 - vuelve)); tr.desfase = -corta; }
      tr.seguir(dt * 1.5, 0.6 + 0.4 * vuelve); if (vuelve >= 1) tr.pts.forEach((v, j) => v.copy(tr.goal[j]));
      tr.dibujar(this.t, 0.6 * (1 - e));
      if (Math.random() < 0.5) this.chispas(tr.pts[tr.n - 1], 1, 0.06);
    });
    this.aroBase(H * 0.16 * (1 - e));
    this.pose.sy = lerp(0.95, 0.97, ease(k)); this.pose.rx = 0.12;
  }
  enterRest() {
    for (const tr of this.trenzas) tr.visible(false);
    for (const s of this.aros) s.visible = false;
    this.clearBones();
  }
  soltar() { for (const q of this.presas || []) if (q.presa) { q.presa.life = 0; q.presa.end(); q.presa = null; } }
  cleanup() {
    this.soltar();
    this.hebras = null; this.aureola = null;
    this.camara(0);
    this.pose.dy = 0; this.pose.sy = 1; this.pose.rx = 0;
    if (this.amb && this.amb.kill) this.amb.kill();
  }
}
