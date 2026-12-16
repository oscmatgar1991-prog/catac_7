// VOYA · PRISIÓN DEL REY CELESTIAL (PODER, doble clic). Sus dos trenzas delanteras se alargan como látigos de pelo
// blanco, golpean, se multiplican, atrapan a los enemigos, los elevan y los estrellan juntos contra el suelo.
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

/* ---------- anclajes: el aro de cada trenza delantera, buscado en la propia malla (fracciones de la altura) ---------- */
const AROS = [{ x: -0.018, y: 0.68 }, { x: 0.185, y: 0.705 }]; // [0] su derecha · [1] su izquierda
const _anclas = new WeakMap();
function anclas(model) {
  if (_anclas.has(model)) return _anclas.get(model);
  let mesh = null;
  model.root.traverse((o) => { if (o.isSkinnedMesh && (!mesh || o.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = o; });
  let out = null;
  if (mesh) {
    const P = mesh.geometry.attributes.position, v = new THREE.Vector3(), box = new THREE.Box3(), all = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix); box.expandByPoint(v); v.toArray(all, i * 3); }
    const H = box.max.y - box.min.y, cx = (box.min.x + box.max.x) / 2;
    const idx = AROS.map((a) => {
      const tx = cx + a.x * H, ty = box.min.y + a.y * H;
      let best = -1, bz = -Infinity;
      for (let i = 0; i < P.count; i++) if (Math.hypot(all[i * 3] - tx, all[i * 3 + 1] - ty) < 0.022 * H && all[i * 3 + 2] > bz) { bz = all[i * 3 + 2]; best = i; }
      return best;
    });
    if (idx.every((i) => i >= 0)) out = { mesh, idx };
  }
  _anclas.set(model, out);
  return out;
}

/* ---------- pelo: textura de hebras y bandas de energía que recorren la trenza ---------- */
let _pelo = null, _banda = null;
function texturas() {
  if (_pelo) return;
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const a = lienzo(128, 64), g = a.getContext('2d');
  g.fillStyle = '#e9e6f4'; g.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 150; i++) { g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.9)' : 'rgba(170,166,200,0.55)'; g.lineWidth = rnd(0.6, 1.8); const y = rnd(0, 64), x = rnd(-20, 128); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 12, y + rnd(-2, 2), x + 24, y + rnd(-2, 2), x + rnd(30, 50), y + rnd(-4, 4)); g.stroke(); }
  const b = lienzo(128, 4), h = b.getContext('2d');
  h.fillStyle = '#000'; h.fillRect(0, 0, 128, 4);
  const gr = h.createLinearGradient(0, 0, 128, 0);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.42, '#000'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(0.58, '#000'); gr.addColorStop(1, '#000');
  h.fillStyle = gr; h.fillRect(0, 0, 128, 4);
  _pelo = new THREE.CanvasTexture(a); _banda = new THREE.CanvasTexture(b);
  for (const t of [_pelo, _banda]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  _pelo.colorSpace = THREE.SRGBColorSpace;
}

/* ---------- una TRENZA VIVA: tres mechones entrelazados + aro azul metálico + borla en la punta ---------- */
export class Trenza {
  constructor(scene, { grosor = 0.05, n = LITE ? 26 : 38, radial = LITE ? 5 : 6 } = {}) {
    texturas();
    this.scene = scene; this.n = n; this.radial = radial; this.grosor = grosor;
    this.pts = Array.from({ length: n }, () => new THREE.Vector3());
    this.goal = Array.from({ length: n }, () => new THREE.Vector3());
    this.primera = true; this.fase = rnd(0, TAU);
    const verts = 3 * n * (radial + 1);
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(verts * 3); this.nor = new Float32Array(verts * 3);
    const uv = new Float32Array(verts * 2), ix = [];
    for (let s = 0; s < 3; s++) for (let i = 0; i < n; i++) for (let j = 0; j <= radial; j++) {
      const k = s * n * (radial + 1) + i * (radial + 1) + j;
      uv[k * 2] = (i / (n - 1)) * 5 + s * 0.33; uv[k * 2 + 1] = j / radial;
      if (i < n - 1 && j < radial) { const a = k, b = k + radial + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    geo.setIndex(ix);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: _pelo, roughness: 0.72, metalness: 0.05, emissive: BLUE, emissiveMap: _banda, emissiveIntensity: 1.6 });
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
    this.brillo = glowSprite(BLUE); this.brillo.visible = true; this.brillo.scale.setScalar(grosor * 6); this.punta.add(this.brillo);
    this.propios = [azul, bronce, blanco];
    scene.add(this.mesh, this.punta);
  }
  visible(v) { this.mesh.visible = v; this.punta.visible = v; }
  // goal[] (rellenado por la habilidad) → pts[] con retraso creciente hacia la punta (inercia del pelo)
  seguir(dt, tenso = 0) {
    const n = this.n;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      if (this.primera || i === 0) this.pts[i].copy(this.goal[i]);
      else this.pts[i].lerp(this.goal[i], 1 - Math.exp(-lerp(55, 22 + 30 * tenso, u) * dt));
    }
    this.primera = false;
  }
  dibujar(t, energia = 1) {
    const { n, radial, pts, pos, nor } = this;
    const T = _v1, S = _v2, U = _v3, C = _v4;
    let arco = 0;
    S.set(1, 0, 0);
    for (let i = 0; i < n; i++) {
      T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]);
      if (T.lengthSq() < 1e-10) T.set(0, 0, 1);
      T.normalize();
      S.addScaledVector(T, -S.dot(T)); // marco transportado: la trenza no se retuerce sola
      if (S.lengthSq() < 1e-6) S.crossVectors(T, UP).lengthSq() < 1e-6 ? S.set(1, 0, 0) : 0;
      S.normalize(); U.crossVectors(T, S);
      if (i) arco += pts[i].distanceTo(pts[i - 1]);
      const u = i / (n - 1), g = this.grosor * (1.12 - 0.42 * u);
      for (let s = 0; s < 3; s++) {
        const ph = arco / (this.grosor * 1.55) + (s * TAU) / 3 + this.fase;
        const abre = Math.min(1, i / 2);
        C.copy(pts[i]).addScaledVector(S, Math.sin(ph) * g * 0.8 * abre).addScaledVector(U, Math.sin(ph * 2) * g * 0.36 * abre);
        for (let j = 0; j <= radial; j++) {
          const a = (j / radial) * TAU, k = (s * n * (radial + 1) + i * (radial + 1) + j) * 3;
          const nx = S.x * Math.cos(a) + U.x * Math.sin(a), ny = S.y * Math.cos(a) + U.y * Math.sin(a), nz = S.z * Math.cos(a) + U.z * Math.sin(a);
          pos[k] = C.x + nx * g * 0.66; pos[k + 1] = C.y + ny * g * 0.66; pos[k + 2] = C.z + nz * g * 0.66;
          nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
        }
      }
    }
    const at = this.mesh.geometry.attributes;
    at.position.needsUpdate = true; at.normal.needsUpdate = true;
    this.mat.emissiveIntensity = 0.5 + 1.6 * energia;
    this.punta.position.copy(pts[n - 1]);
    T.subVectors(pts[n - 1], pts[n - 3]).normalize();
    this.punta.quaternion.setFromUnitVectors(UP, T);
    this.brillo.material.opacity = 0.35 + 0.35 * energia + 0.15 * Math.sin(t * 14);
  }
  dispose() {
    this.scene.remove(this.mesh, this.punta);
    this.mesh.geometry.dispose(); this.mat.dispose();
    this.punta.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    for (const m of this.propios) m.dispose();
    this.brillo.material.dispose();
  }
}
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();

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
      g.strokeStyle = k < 3 ? '#eafaff' : '#5ac0ff'; g.lineWidth = Math.max(1.5, 8 - k);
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
export class TrenzasSkill extends Skill {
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
      { name: 'latigos', dur: d.whipT, enter: this.enterWhips, tick: this.tickWhips },
      { name: 'multiplicar', dur: d.splitT, enter: this.enterSplit, tick: this.tickSplit },
      { name: 'capturar', dur: d.grabT, enter: () => { audio.whoosh(); this.sfx('flap'); }, tick: this.tickGrab },
      { name: 'elevar', dur: d.liftT, enter: this.enterLift, tick: this.tickLift },
      { name: 'tiron', dur: d.yankT, enter: () => { audio.whoosh(); this.sfx('snap'); }, tick: this.tickYank, exit: this.impacto },
      { name: 'impacto', dur: d.hitT, tick: this.tickHit },
      { name: 'retraer', dur: d.backT, enter: () => this.sfx('shimmer'), tick: this.tickBack },
      { name: 'recuperacion', dur: d.recover, enter: this.enterRest, tick: (dt, k) => { this.pose.rx = 0.12 * (1 - ease(k)); this.pose.sy = lerp(0.96, 1, ease(k)); } },
    ];
  }

  /* ---------- utilidades ---------- */
  ancla(lado, out = new THREE.Vector3()) {
    const { mesh, idx } = this.an;
    out.fromBufferAttribute(mesh.geometry.attributes.position, idx[lado]);
    mesh.applyBoneTransform(idx[lado], out);
    return out.applyMatrix4(mesh.matrixWorld);
  }
  suelo(x, z, y) { return this.p.floorY(x, z, y + 1.5); }
  // ejes del héroe
  ejes() { const f = this.fwd; return { f: V(f.x, 0, f.z), l: V(f.z, 0, -f.x) }; } // l = su izquierda
  libre(x, z, y, alto) { const w = this.g.world; return !w.solidsNear || !w.solidsNear(x - 0.3, x + 0.3, z - 0.3, z + 0.3, []).some((s) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && s.y1 > y + 0.6 && s.y0 < y + alto); }
  // sale del aro hacia delante y hacia fuera (nunca a través de la armadura) y llega a `fin`
  trazar(tr, lado, fin, { arco = 0.3, onda = 0, fase = 0, caida = 0, lateral = 0 } = {}) {
    const p = this.p, H = p.H, { f, l } = this.ejes(), s = lado ? 1 : -1;
    const a = this.ancla(lado);
    const L = a.distanceTo(fin);
    const c1 = a.clone().addScaledVector(f, H * 0.32 + L * 0.1).addScaledVector(l, s * (H * 0.22 + L * 0.12 + lateral));
    const c2 = fin.clone().lerp(a, 0.35).addScaledVector(l, s * lateral); c2.y += L * arco;
    const dir = fin.clone().sub(a).normalize(), side = new THREE.Vector3().crossVectors(dir, UP).normalize();
    for (let i = 0; i < tr.n; i++) {
      const u = i / (tr.n - 1), v = 1 - u, q = tr.goal[i];
      q.set(0, 0, 0).addScaledVector(a, v * v * v).addScaledVector(c1, 3 * v * v * u).addScaledVector(c2, 3 * v * u * u).addScaledVector(fin, u * u * u);
      const env = Math.sin(u * Math.PI);
      q.addScaledVector(side, Math.sin(u * 9 - fase) * onda * env);
      q.y += Math.cos(u * 7 - fase * 1.3) * onda * 0.6 * env - caida * env;
    }
    this.evitar(tr, a);
  }
  // los puntos no atraviesan el torso ni las piernas de Voya, ni se hunden en el suelo
  evitar(tr, a) {
    const p = this.p, H = p.H, R = H * 0.3, gy = this.suelo(p.pos.x, p.pos.z, p.pos.y);
    for (let i = 2; i < tr.n; i++) {
      const q = tr.goal[i];
      const dx = q.x - p.pos.x, dz = q.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < R && q.y < p.pos.y + H * 0.82 && q.y > p.pos.y - 0.2) { const f = this.fwd, k = d < 1e-3 ? 0 : R / d; q.x = k ? p.pos.x + dx * k : p.pos.x + f.x * R; q.z = k ? p.pos.z + dz * k : p.pos.z + f.z * R; }
      if (d < 2.5 && q.y < gy + 0.07) q.y = gy + 0.07;
    }
  }
  chispas(at, n = 2, r = 0.15) { for (let i = 0; i < n; i++) this.g.fx.sparkle(at.x + rnd(-r, r), at.y + rnd(-r, r), at.z + rnd(-r, r), Math.random() < 0.5 ? BLUE : ICE, 0.7); }
  camara(extra) {
    const ch = this.g.chase;
    if (extra) { if (this.distAntes === undefined) this.distAntes = ch.distTarget; ch.distTarget = this.p.cam.dist + extra; } else if (this.distAntes !== undefined) { ch.distTarget = this.distAntes; this.distAntes = undefined; }
  }
  // cabeza y torso: el movimiento que lanza las trenzas (se suma a la animación del modelo)
  cuerpo() {
    this.setBones((B, dt, t, fx) => {
      const s = this.stageName, k = ease(this.stageK);
      let cabeza = 0, giro = 0, pecho = 0, brazo = 0;
      if (s === 'carga') { cabeza = -0.28 * k; pecho = -0.1 * k; brazo = 0.35 * k; }
      else if (s === 'latigos') { const w = Math.sin(this.stageK * Math.PI * 3); cabeza = 0.08; giro = 0.42 * w; pecho = 0.16 * w; brazo = 0.45; }
      else if (s === 'multiplicar' || s === 'capturar') { cabeza = -0.2; brazo = 0.6; }
      else if (s === 'elevar') { cabeza = -0.2 - 0.18 * k; pecho = -0.16 * k; brazo = 0.6 + 0.25 * k; }
      else if (s === 'tiron') { cabeza = lerp(-0.38, 0.5, k); pecho = lerp(-0.16, 0.3, k); brazo = lerp(0.85, 0.2, k); }
      else if (s === 'impacto') { cabeza = 0.4; pecho = 0.24; brazo = 0.2; }
      else if (s === 'retraer') { cabeza = 0.4 * (1 - k); pecho = 0.24 * (1 - k); brazo = 0.2 * (1 - k); }
      fx.rot(B.chest, 1, 0, 0, pecho); fx.rot(B.chest, 0, 1, 0, giro * 0.5);
      fx.rot(B.head, 1, 0, 0, cabeza); fx.rot(B.head, 0, 1, 0, giro * 0.5);
      fx.rot(B.upper_arm_L, 0, 0, 1, brazo * 0.55); fx.rot(B.upper_arm_R, 0, 0, 1, -brazo * 0.55);
    });
  }

  /* ---------- 1. carga ---------- */
  enterCharge() {
    this.cuerpo();
    this.trenzas = [];
    this.aros = [0, 1].map(() => { const s = glowSprite(BLUE); s.visible = true; s.scale.setScalar(0.001); this.g.scene.add(s); this.track({ kill: () => { this.g.scene.remove(s); s.material.dispose(); } }); return s; });
    this.amb = this.v2.ambience({ color: '#2a4a8a', alpha: 0.2, blend: 'multiply', exposure: 0.82, dur: 3.6, fin: 0.3, fout: 0.8 });
    this.sfx('shimmer'); audio.whoosh();
  }
  tickCharge(dt, k) {
    const p = this.p;
    this.pose.sy = 1 - 0.05 * ease(k);
    for (let i = 0; i < 2; i++) {
      const a = this.ancla(i);
      this.aros[i].position.copy(a); this.aros[i].scale.setScalar(p.H * (0.08 + 0.2 * ease(k) + 0.03 * Math.sin(this.t * 30)));
      if (Math.random() < 0.6) this.chispas(a, 1, 0.1);
    }
    for (let i = 0; i < 2; i++) { const a = rnd(0, TAU), r = rnd(0.3, 0.7) * p.H; this.g.fx.sparkle(p.pos.x + Math.cos(a) * r, p.pos.y + p.H * rnd(0.65, 1.1), p.pos.z + Math.sin(a) * r, Math.random() < 0.5 ? ICE : BLUE, 0.6); }
  }

  /* ---------- 2. látigos: tres golpes alternos ---------- */
  nuevaTrenza(lado, grosor) {
    const tr = new Trenza(this.g.scene, { grosor });
    tr.lado = lado;
    this.trenzas.push(tr);
    this.track({ kill: () => tr.dispose() });
    return tr;
  }
  cercanos(r) {
    const p = this.p;
    return this.combat.inCircle(p.pos.x, p.pos.z, r)
      .filter((t) => !t.prop && !t.dead && !t.held)
      .sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z));
  }
  altura(t) { return t.heavy ? t.S.height : t.barH || 1.6; }
  enterWhips() {
    const p = this.p, H = p.H;
    this.camara(1.5);
    this.main = [0, 1].map((i) => this.nuevaTrenza(i, H * 0.048));
    const vivos = this.cercanos(this.def.range);
    const t0 = vivos[0];
    if (t0) this.face(t0.pos.x, t0.pos.z);
    this.golpes = [0, 1, 2].map((n) => ({ lado: n % 2, t: vivos.length ? vivos[n % vivos.length] : null, hecho: false }));
    this.sfx('flap');
  }
  tickWhips(dt, k) {
    const p = this.p, H = p.H, { f, l } = this.ejes();
    this.aros.forEach((s, i) => { s.position.copy(this.ancla(i)); });
    for (let i = 0; i < 2; i++) {
      // punta: parte del aro, se abre hacia atrás y descarga el golpe
      const propios = this.golpes.filter((g, n) => n % 2 === i);
      let tip = null, u = 0, g = null;
      for (const q of propios) {
        const n = this.golpes.indexOf(q), ini = n * 0.26, v = (k - ini) / 0.42;
        if (v >= 0 && v <= 1) { g = q; u = v; }
      }
      const a = this.ancla(i), s = i ? 1 : -1;
      const reposo = a.clone().addScaledVector(f, H * 0.6).addScaledVector(l, s * H * 0.75); reposo.y = p.pos.y + H * (0.55 + 0.1 * Math.sin(this.t * 6 + i));
      reposo.lerp(a, 1 - ease(clamp(k * 5, 0, 1))); // nace recogida y se estira
      tip = reposo;
      if (g) {
        const obj = g.t && !g.t.dead ? V(g.t.pos.x, g.t.pos.y + this.altura(g.t) * 0.55, g.t.pos.z) : a.clone().addScaledVector(f, 5).addScaledVector(l, s * 0.6).setY(p.pos.y + H * 0.4);
        const atras = a.clone().addScaledVector(f, -H * 0.3).addScaledVector(l, s * H * 1.5).setY(p.pos.y + H * 1.35);
        if (u < 0.3) tip = reposo.lerp(atras, ease(u / 0.3));
        else if (u < 0.55) tip = atras.lerp(obj, ease((u - 0.3) / 0.25));
        else tip = obj.lerp(reposo, ease((u - 0.55) / 0.45));
        if (u >= 0.55 && !g.hecho) { g.hecho = true; this.golpe(g.t && !g.t.dead ? g.t : null, obj); }
      }
      const tr = this.main[i];
      this.trazar(tr, i, tip, { arco: 0.22, onda: H * 0.14, fase: this.t * 14 + i * 2 });
      tr.seguir(dt, g ? 1 : 0); tr.dibujar(this.t, 1);
      if (Math.random() < 0.7) this.chispas(tr.pts[tr.n - 1], 1);
    }
  }
  // golpe de látigo: reacción y empuje (el daño de la activación se aplica UNA vez, en el impacto final)
  golpe(t, at) {
    this.vfx.orb(at.clone(), { r: 0.55, color: 0xeafaff, life: 0.22 });
    this.vfx.ring(at.x, at.y, at.z, { r0: 0.2, r1: 1.6, dur: 0.28, color: BLUE, opacity: 0.85 });
    this.vfx.sparks(at.x, at.y, at.z, ICE, 14, 3);
    this.shake(0.14); audio.noiseBurst(0.18, 1400, 0.45, 'bandpass'); this.sfx('snap');
    if (!t) return;
    t.punch = 1;
    const { dx, dz } = this.awayFrom(t, this.p.pos.x, this.p.pos.z);
    this.combat.push(t, dx, dz, 3);
    this.combat.root(t, 1.2);
  }

  /* ---------- 3. multiplicación: de cada trenza brotan extensiones hacia cada enemigo ---------- */
  enterSplit() {
    const p = this.p, H = p.H, { l } = this.ejes(), max = LITE ? 5 : 8;
    const vivos = this.cercanos(this.def.range).slice(0, max);
    // a cada enemigo, la trenza del lado en el que está (equilibrando)
    const lados = [0, 0];
    const orden = vivos.map((t) => ({ t, x: (t.pos.x - p.pos.x) * l.x + (t.pos.z - p.pos.z) * l.z })).sort((a, b) => a.x - b.x);
    this.presas = orden.map((o, i) => {
      const lado = i < Math.ceil(orden.length / 2) ? 0 : 1;
      const tr = lados[lado]++ === 0 ? this.main[lado] : this.nuevaTrenza(lado, H * 0.036);
      return { t: o.t, tr, lado, abre: (lados[lado] - 1) * 0.5, kind: rango(o.t) };
    });
    // sin enemigos (o pocos): mechones libres que ondean a su alrededor
    this.libres = [];
    for (let i = this.presas.length; i < 4; i++) {
      const lado = i % 2;
      const tr = lados[lado]++ === 0 ? this.main[lado] : this.nuevaTrenza(lado, H * 0.032);
      this.libres.push({ tr, lado, i });
    }
    for (const q of [...this.presas, ...this.libres]) if (q.tr !== this.main[q.lado]) { const m = this.main[q.lado]; q.tr.goal.forEach((v, i) => v.copy(m.pts[Math.round((i / (q.tr.n - 1)) * (m.n - 1))])); q.tr.seguir(1); }
    this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.4, r1: 3.2, dur: 0.4, color: BLUE });
    this.sfx('chime'); this.shake(0.12);
  }
  ondear(q, dt) {
    const p = this.p, H = p.H, { f, l } = this.ejes(), s = q.lado ? 1 : -1;
    const a = this.t * 2.4 + q.i * 1.7;
    const tip = V(p.pos.x, p.pos.y + H * (1.1 + 0.3 * Math.sin(a)), p.pos.z).addScaledVector(l, s * H * (1.2 + 0.25 * q.i)).addScaledVector(f, H * (0.4 + 0.4 * Math.cos(a * 0.8)));
    this.trazar(q.tr, q.lado, tip, { arco: 0.3, onda: H * 0.16, fase: this.t * 8 + q.i });
    q.tr.seguir(dt); q.tr.dibujar(this.t, 1);
  }
  tickSplit(dt, k) {
    const p = this.p, H = p.H, { f, l } = this.ejes();
    this.aros.forEach((s, i) => { s.position.copy(this.ancla(i)); });
    for (const q of this.presas) {
      const s = q.lado ? 1 : -1;
      const tip = V(p.pos.x, p.pos.y + H * (0.9 + q.abre), p.pos.z).addScaledVector(l, s * H * (0.9 + q.abre) * ease(k)).addScaledVector(f, H * 0.7);
      this.trazar(q.tr, q.lado, tip, { arco: 0.35, onda: H * 0.12, fase: this.t * 10 + q.abre * 7 });
      q.tr.seguir(dt); q.tr.dibujar(this.t, 1);
    }
    for (const q of this.libres) this.ondear(q, dt);
  }

  /* ---------- 4. captura ---------- */
  // recorrido: arco hasta el enemigo y espiral de pelo alrededor de su cuerpo (vueltas = envuelve 0…1)
  envolver(q, avance, envuelve, apriete = 1) {
    const t = q.t, tr = q.tr, h = this.altura(t), r = ((t.radius || 0.5) * (t.heavy ? 0.9 : 0.95) + 0.1) * apriete;
    const base = t.pos.y + (t.liftY || 0), a = this.ancla(q.lado);
    const ang0 = Math.atan2(a.z - t.pos.z, a.x - t.pos.x), y0 = base + h * (t.heavy ? 0.22 : 0.3);
    const entra = V(t.pos.x + Math.cos(ang0) * r, y0, t.pos.z + Math.sin(ang0) * r);
    const fin = a.clone().lerp(entra, avance);
    this.trazar(tr, q.lado, fin, { arco: 0.2, onda: this.p.H * 0.1 * (1 - envuelve), fase: this.t * 12 + q.abre * 5, lateral: q.abre });
    if (envuelve <= 0) return;
    // reparte los puntos: primero el recorrido, el resto enrollado en el cuerpo
    const nArco = Math.round(tr.n * 0.52), arco = tr.goal.map((v) => v.clone());
    for (let i = 0; i < tr.n; i++) {
      if (i < nArco) { const u = (i / (nArco - 1)) * (tr.n - 1), j = Math.floor(u); tr.goal[i].copy(arco[j]).lerp(arco[Math.min(tr.n - 1, j + 1)], u - j); }
      else { const u = (i - nArco + 1) / (tr.n - nArco), an = ang0 + u * TAU * 1.9 * envuelve; tr.goal[i].set(t.pos.x + Math.cos(an) * r, y0 + u * h * 0.4 * envuelve, t.pos.z + Math.sin(an) * r); }
    }
  }
  tickGrab(dt, k) {
    this.aros.forEach((s, i) => { s.position.copy(this.ancla(i)); });
    for (const q of this.presas) {
      if (q.t.dead) continue;
      const alcanza = ease(clamp(k / 0.6, 0, 1)), env = ease(clamp((k - 0.55) / 0.45, 0, 1));
      this.envolver(q, alcanza, env);
      q.tr.seguir(dt, 1); q.tr.dibujar(this.t, 1);
    }
    for (const q of this.libres) this.ondear(q, dt);
  }

  /* ---------- 5. elevación: cada enemigo reacciona a su manera ---------- */
  enterLift() {
    const d = this.def, total = d.liftT + d.yankT;
    this.alza = 0;
    for (const q of this.presas) {
      if (q.t.dead) continue;
      const fase = rnd(0, TAU), t = q.t;
      q.presa = retener(this.combat, t, total + 0.3, { lift: 0, onUpdate: () => { t.liftY = d.lift[q.kind] * this.alza * (1 + 0.08 * Math.sin(this.t * 7 + fase)); t.liftSpin = q.kind === 'soldado' ? Math.sin(this.t * 5 + fase) * 0.7 : Math.sin(this.t * 9 + fase) * 0.15; } });
      t.punch = 1;
      this.vfx.sparks(t.pos.x, t.pos.y + this.altura(t) * 0.5, t.pos.z, ICE, 10, 2);
    }
    this.camara(2.5);
    this.shake(0.12); this.sfx('stick');
  }
  tickLift(dt, k) {
    this.alza = ease(k);
    this.aros.forEach((s, i) => { s.position.copy(this.ancla(i)); });
    for (const q of this.presas) {
      if (q.t.dead) { q.tr.visible(false); continue; }
      this.envolver(q, 1, 1, 1 - 0.1 * Math.sin(k * Math.PI * 3));
      q.tr.seguir(dt, 1); q.tr.dibujar(this.t, 1);
      if (Math.random() < 0.25) this.chispas(V(q.t.pos.x, q.t.pos.y + q.t.liftY + this.altura(q.t) * 0.5, q.t.pos.z), 1, 0.5);
    }
    for (const q of this.libres) this.ondear(q, dt);
    this.pose.dy = 0.05 * ease(k);
  }

  /* ---------- 6. tirón: se reúnen delante de él y caen a la vez ---------- */
  puntoImpacto() {
    const p = this.p, f = this.fwd;
    for (let r = 4.2; r >= 1.6; r -= 0.65) {
      const x = p.pos.x + f.x * r, z = p.pos.z + f.z * r, y = this.suelo(x, z, p.pos.y);
      if (Math.abs(y - p.pos.y) < 2 && this.libre(x, z, y, 1.6)) return V(x, y, z);
    }
    return V(p.pos.x + f.x * 1.6, p.pos.y, p.pos.z + f.z * 1.6);
  }
  tickYank(dt, k) {
    if (!this.centro) {
      this.centro = this.puntoImpacto();
      this.presas.forEach((q, i) => {
        const a = i * TAU / Math.max(1, this.presas.length), r = this.presas.length > 1 ? 1.3 : 0;
        q.de = { x: q.t.pos.x, z: q.t.pos.z };
        q.a = { x: this.centro.x + Math.cos(a) * r, z: this.centro.z + Math.sin(a) * r };
        if (!this.libre(q.a.x, q.a.z, this.centro.y, 1.6)) q.a = { x: this.centro.x, z: this.centro.z };
      });
    }
    const junta = ease(clamp(k / 0.75, 0, 1)), cae = clamp((k - 0.45) / 0.55, 0, 1);
    this.alza = (1 + 0.25 * Math.sin(Math.min(1, k / 0.45) * Math.PI / 2)) * (1 - cae * cae);
    this.aros.forEach((s, i) => { s.position.copy(this.ancla(i)); });
    for (const q of this.presas) {
      if (q.t.dead) { q.tr.visible(false); continue; }
      // los jefes y los muy grandes no se desplazan
      if (!q.t.heavy) {
        const x = lerp(q.de.x, q.a.x, junta), z = lerp(q.de.z, q.a.z, junta), y = this.suelo(x, z, q.t.pos.y);
        if (Math.abs(y - q.t.pos.y) < 1.5 && this.libre(x, z, y, this.altura(q.t))) { q.t.pos.x = x; q.t.pos.z = z; }
      }
      this.envolver(q, 1, 1);
      q.tr.seguir(dt * 2.5, 1); q.tr.dibujar(this.t, 1);
    }
    for (const q of this.libres) this.ondear(q, dt);
    this.pose.sy = 1 - 0.1 * ease(k); this.pose.rx = 0.2 * ease(k);
  }

  /* ---------- 7. impacto ---------- */
  impacto() {
    const d = this.def, c = this.centro || this.puntoImpacto(), R = d.blastR, vfx = this.vfx;
    this.soltar();
    this.shake(0.6); this.sfx('boom'); audio.noiseBurst(0.7, 220, 0.9, 'lowpass');
    this.g.slowT = Math.max(this.g.slowT || 0, 0.09);
    vfx.orb(V(c.x, c.y + 0.6, c.z), { r: 1.1, color: 0xffffff, life: 0.3, opacity: 0.95, grow: 4 });
    [[0xffffff, 0.55, 0.3], [BLUE, 1, 0.5], [0x1a50ff, 0.8, 0.65]].forEach(([col, k, dur]) => vfx.ring(c.x, null, c.z, { r0: 0.3, r1: R * k, dur, color: col, opacity: 0.9 }));
    vfx.dust(c.x, c.y + 0.2, c.z, 26, 3);
    // onda con profundidad (cúpula) y grietas luminosas en el suelo
    const cupula = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 14, 0, TAU, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x66c8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    cupula.position.copy(c); cupula.userData.temp = true;
    vfx.add(cupula, 0.55, (it) => { const u = clamp(it.t / 0.55, 0, 1), r = 0.4 + R * 0.8 * (1 - (1 - u) ** 3); cupula.scale.set(r, r * 0.45, r); cupula.material.opacity = 0.42 * (1 - u); });
    const gr = grietas(R * 0.75);
    gr.position.set(c.x, c.y + 0.06, c.z); gr.userData.temp = true;
    vfx.add(gr, 2.4, (it) => { gr.material.opacity = clamp((2.4 - it.t) / 1.1, 0, 1); gr.scale.setScalar(0.3 + 0.7 * ease(clamp(it.t / 0.18, 0, 1))); });
    // cristales de energía que saltan
    const n = LITE ? 22 : 40, inst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x9fe0ff, emissive: 0x1a78ff, emissiveIntensity: 1.1, roughness: 0.2, metalness: 0.3 }), n);
    const P = Array.from({ length: n }, () => ({ a: rnd(0, TAU), v: rnd(2, 8), vy: rnd(3, 9), s: rnd(0.05, 0.16), w: rnd(4, 12) })), o = new THREE.Object3D();
    inst.frustumCulled = false; inst.userData.temp = true;
    vfx.add(inst, 1.2, (it) => {
      const t = it.t;
      P.forEach((q, i) => {
        o.position.set(c.x + Math.cos(q.a) * q.v * t * (1 - t * 0.3), Math.max(c.y + 0.05, c.y + 0.3 + q.vy * t - 11 * t * t), c.z + Math.sin(q.a) * q.v * t * (1 - t * 0.3));
        o.rotation.set(t * q.w, q.a, t * q.w * 0.7); o.scale.set(q.s, q.s * 2.2, q.s).multiplyScalar(Math.max(0.001, 1 - t / 1.2)); o.updateMatrix();
        inst.setMatrixAt(i, o.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
    });
    // DAÑO: una sola vez por enemigo y activación (capturados y los que pilla la onda)
    const tocados = new Set();
    for (const q of this.presas) if (!q.t.dead) tocados.add(q.t);
    for (const t of this.combat.inCircle(c.x, c.z, R)) tocados.add(t);
    for (const t of tocados) {
      if (t.dead) continue;
      if (t.prop) { this.hit(t, d.damage.soldado); continue; }
      const kind = rango(t);
      this.hit(t, d.damage[kind]);
      if (t.dead) continue;
      t.punch = 1;
      const { dx, dz } = this.awayFrom(t, c.x, c.z);
      this.combat.push(t, dx || 1, dz, kind === 'soldado' ? 9 : kind === 'capitan' ? 5 : 3);
      this.combat.root(t, kind === 'jefe' ? 0.8 : 1.4);
      this.combat.slow(t, 0.5, 2.5);
      vfx.sparks(t.pos.x, t.pos.y + 0.8, t.pos.z, ICE, 8, 2.5);
    }
  }
  tickHit(dt, k) {
    this.aros.forEach((s, i) => { s.position.copy(this.ancla(i)); });
    for (const q of this.presas) {
      if (q.t.dead) { q.tr.visible(false); continue; }
      this.envolver(q, 1, 1 - ease(k));
      q.tr.seguir(dt, 1); q.tr.dibujar(this.t, 1 - 0.4 * k);
    }
    for (const q of this.libres) this.ondear(q, dt);
    this.pose.sy = 0.9; this.pose.rx = 0.2;
  }

  /* ---------- 8. regreso: cada extensión vuelve a su aro ---------- */
  tickBack(dt, k) {
    const p = this.p;
    if (!this.desde) { this.desde = this.trenzas.map((tr) => tr.pts[tr.n - 1].clone()); this.camara(0); }
    const e = ease(clamp(k / 0.92, 0, 1));
    this.trenzas.forEach((tr, i) => {
      const a = this.ancla(tr.lado), tip = this.desde[i].clone().lerp(a, e);
      tip.y += Math.sin(e * Math.PI) * 0.7;
      this.trazar(tr, tr.lado, tip, { arco: 0.25 * (1 - e), onda: p.H * 0.1 * (1 - e), fase: this.t * 16 });
      if (e > 0.85) tr.goal.forEach((v) => v.lerp(a, (e - 0.85) / 0.15));
      tr.seguir(dt * 1.6, 1); tr.dibujar(this.t, 0.6 * (1 - e));
      // la energía regresa a los aros
      if (Math.random() < 0.6) { const q = tr.pts[Math.floor(Math.random() * tr.n)].clone(); this.chispas(q.lerp(a, rnd(0, 0.7)), 1, 0.08); }
    });
    this.aros.forEach((s, i) => { s.position.copy(this.ancla(i)); s.scale.setScalar(p.H * 0.28 * (1 - 0.6 * e)); });
    this.pose.sy = lerp(0.9, 0.96, ease(k)); this.pose.rx = lerp(0.2, 0.12, k);
  }
  enterRest() {
    for (const tr of this.trenzas) tr.visible(false);
    for (const s of this.aros) s.visible = false;
    this.clearBones();
  }
  soltar() { for (const q of this.presas || []) if (q.presa) { q.presa.life = 0; q.presa.end(); q.presa = null; } }
  cleanup() {
    this.soltar();
    this.camara(0);
    this.pose.dy = 0; this.pose.sy = 1; this.pose.rx = 0;
    if (this.amb && this.amb.kill) this.amb.kill();
  }
}
