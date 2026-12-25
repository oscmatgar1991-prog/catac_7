/* DONA · TAPETUM LUCIDUM — presentación (la mecánica sigue en powers2.js).
   · Ojos: la luz nace de SUS ojos pintados (un añadido al material de la malla mientras dura el poder, sin tocar el
     modelo ni la textura): ojo derecho verde esmeralda, ojo izquierdo azul zafiro, con destellos de lente y estelas.
   · Onda de visión, marcadores CATAC 7 con silueta a través de las paredes y mirada de vigilancia. */
import * as THREE from 'three';
import { addExtra } from './animesp.js';
import { twoBoneIK } from '../gear/cantimplora.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp } = THREE.MathUtils;
const suave = (u) => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };

// centro de cada iris, medido sobre su malla en reposo (espacio de los vértices)
const OJOS = [
  { c: V(-0.339, 0.5285, 0.2815), color: 0x3dff8a, borde: 0x0a7a3a }, // su ojo derecho: verde
  { c: V(-0.134, 0.5295, 0.2785), color: 0x4ab8ff, borde: 0x0a3a9a }, // su ojo izquierdo: azul
];
const NUCLEO = [V(-0.3381, 0.533, 0.2815), V(-0.1428, 0.5366, 0.2798)]; // pupilas

const GLSL = /* glsl */`
uniform float uT, uFlash;
uniform vec2 uGlow, uGrow;            // x = ojo verde · y = ojo azul (cada uno se enciende por su cuenta)
uniform vec2 uLook;
uniform vec3 uOjoA, uOjoB, uPupA, uPupB;
varying vec3 vBind;
// SU iris pintado se enciende desde dentro (no se repinta ni se cierra el ojo): color propio, pupila limpia,
// filo de luz en el borde y un aro de enfoque fino que gira
void tapetum(in vec3 base, in vec3 C, in vec3 P, in float azul, in float glow, in float grow, inout vec3 luz, inout float opaco) {
  vec2 d = (vBind.xy - C.xy) / vec2(0.047, 0.037);
  float cerca = step(abs(vBind.z - C.z), 0.06), rr = length(d);
  float pintura = azul > 0.5 ? smoothstep(1.12, 1.6, base.b / max(base.r, 0.015)) : smoothstep(0.92, 1.2, base.g / max(base.r, 0.015)) * step(base.b * 1.05, base.g);
  vec2 q = (vBind.xy - P.xy) / vec2(0.044, 0.035);
  float r = length(q);
  float iris = cerca * (1.0 - smoothstep(0.86, 1.08, rr)) * max(pintura, 1.0 - smoothstep(0.46, 0.60, r));
  float lum = dot(base, vec3(0.3, 0.6, 0.1));
  float pupila = 1.0 - smoothstep(0.30, 0.44, length((q - uLook * 0.04) * vec2(1.18, 0.94)));
  float crece = 1.0 - smoothstep(grow * 1.55 - 0.3, grow * 1.55 + 0.02, r);
  vec3 hondo = azul > 0.5 ? vec3(0.0, 0.05, 0.55) : vec3(0.0, 0.30, 0.06);
  vec3 vivo  = azul > 0.5 ? vec3(0.01, 0.28, 1.0) : vec3(0.008, 0.72, 0.13);
  vec3 claro = azul > 0.5 ? vec3(0.22, 0.78, 1.25) : vec3(0.42, 1.12, 0.16);
  vec3 col = mix(hondo, vivo, smoothstep(0.01, 0.20, lum));                  // conserva las vetas de su pintura
  col = mix(col, claro, smoothstep(0.22, 0.60, lum) * 0.8);
  col += vivo * exp(-pow((r - 0.50) / 0.16, 2.0)) * 0.3;                    // el corazón de luz alrededor de la pupila
  col += claro * exp(-pow((rr - 0.90) / 0.07, 2.0)) * 0.35;                  // filo nítido en el borde del iris
  float ang = atan(q.y, q.x) + uT * (azul > 0.5 ? -1.1 : 1.1);
  float aro = exp(-pow((r - 0.72) / 0.035, 2.0)) * smoothstep(0.25, 0.55, sin(ang * 3.0));
  col += claro * aro * 0.55;                                                  // aro de enfoque en tres arcos
  col *= 1.0 - pupila * 0.94;
  vec2 fijo = vec2(-0.30, 0.30);
  col += vec3(1.1) * exp(-dot(q - fijo, q - fijo) * 120.0);                  // brillo de ojo vivo
  col += claro * exp(-pow((r - grow * 1.3) / 0.09, 2.0)) * (1.0 - smoothstep(0.85, 1.0, grow)); // anillo de encendido
  float pulso = 0.93 + 0.07 * sin(uT * 3.2 + azul * 1.2);
  luz += col * iris * crece * glow * 0.92 * (pulso + uFlash * 0.45);
  opaco = max(opaco, iris * crece * min(1.0, glow));
  // apenas un reflejo de su color en el contorno del ojo
  float cara = exp(-pow((rr - 1.15) / 0.22, 2.0)) * cerca * (1.0 - iris);
  luz += vivo * (base * 0.8 + 0.02) * cara * glow * 0.45;
}
`;

// destellos de lente (textura blanca que cada ojo tiñe de su color)
const TEX = {};
function textura(tipo) {
  if (TEX[tipo]) return TEX[tipo];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const mancha = (sx, sy, a) => {
    x.save(); x.translate(64, 64); x.scale(sx, sy);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 64);
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.22, `rgba(255,255,255,${a * 0.42})`); g.addColorStop(0.55, `rgba(255,255,255,${a * 0.09})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(-64, -64, 128, 128); x.restore();
  };
  x.globalCompositeOperation = 'lighter';
  if (tipo === 'halo') mancha(1, 1, 1);
  else if (tipo === 'raya') { mancha(1, 0.06, 1); mancha(0.55, 0.12, 0.6); }
  else { mancha(1, 0.05, 1); mancha(0.05, 1, 1); mancha(0.28, 0.28, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (TEX[tipo] = t);
}
const sprite = (tipo, color) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textura(tipo), color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  s.renderOrder = 20; s.frustumCulled = false;
  return s;
};

// ESTELA DE LA MIRADA: una cinta de luz que sale de cada ojo cuando la cabeza se mueve
const LARGO = 16;
class Estela {
  constructor(color) {
    this.color = new THREE.Color(color); this.puntos = [];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LARGO * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(LARGO * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < LARGO - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 19;
  }
  poner(p, cam, ancho, luz) {
    this.puntos.unshift(p.clone()); if (this.puntos.length > LARGO) this.puntos.pop();
    const pos = this.mesh.geometry.attributes.position, col = this.mesh.geometry.attributes.color, n = this.puntos.length;
    const largo = this.puntos[0].distanceTo(this.puntos[n - 1]);
    const fuerza = luz * clamp((largo - ancho) / (ancho * 4), 0, 1); // quieta no hay estela
    const lado = V(), dir = V(), ojo = V();
    for (let i = 0; i < LARGO; i++) {
      const q = this.puntos[Math.min(i, n - 1)], k = i / (LARGO - 1);
      dir.copy(this.puntos[Math.max(0, Math.min(i, n - 1) - 1)]).sub(this.puntos[Math.min(i + 1, n - 1)]);
      lado.crossVectors(dir, ojo.copy(cam).sub(q)).normalize().multiplyScalar(ancho * (1 - k));
      const f = fuerza * (1 - k) * (1 - k);
      for (const [j, s] of [[0, 1], [1, -1]]) {
        pos.setXYZ(i * 2 + j, q.x + lado.x * s, q.y + lado.y * s, q.z + lado.z * s);
        col.setXYZ(i * 2 + j, this.color.r * f, this.color.g * f, this.color.b * f);
      }
    }
    pos.needsUpdate = col.needsUpdate = true;
  }
  fin() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

export class Ojos {
  constructor(sk) {
    this.sk = sk;
    const m = this.m = sk.p.model;
    this.malla = null;
    if (m && m.root) m.root.traverse((o) => { if (o.isSkinnedMesh && !this.malla && o.material && o.material.map) this.malla = o; });
    this.u = { uGlow: { value: new THREE.Vector2() }, uGrow: { value: new THREE.Vector2() }, uFlash: { value: 0 }, uT: { value: 0 }, uLook: { value: new THREE.Vector2() }, uOjoA: { value: OJOS[0].c }, uOjoB: { value: OJOS[1].c }, uPupA: { value: NUCLEO[0] }, uPupB: { value: NUCLEO[1] } };
    if (!this.malla || !m.bones || !m.bones.head) { this.malla = null; return; }
    const orig = this.orig = this.malla.material, mat = this.mat = orig.clone(), previo = orig.onBeforeCompile;
    mat.onBeforeCompile = (s, r) => {
      if (previo) previo.call(mat, s, r);
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\n' + GLSL)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 tLuz = vec3(0.0); float tIris = 0.0;
          tapetum(diffuseColor.rgb, uOjoA, uPupA, 0.0, uGlow.x, uGrow.x, tLuz, tIris);
          tapetum(diffuseColor.rgb, uOjoB, uPupB, 1.0, uGlow.y, uGrow.y, tLuz, tIris);
          diffuseColor.rgb *= 1.0 - 0.85 * tIris;                       // la pintura del iris se apaga bajo su propia luz`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += tLuz;');
    };
    mat.customProgramCacheKey = () => 'dona-tapetum-2';
    this.malla.material = mat;
    this.fx = OJOS.map((o) => ({ halo: sprite('halo', o.color), raya: sprite('raya', o.color), astro: sprite('estrella', o.color), estela: new Estela(o.color), luz: 0 }));
    for (const f of this.fx) sk.g.scene.add(f.halo, f.raya, f.astro, f.estela.mesh);
  }
  set(nombre, v) { const u = this.u[nombre]; if (u.value && u.value.isVector2 && typeof v === 'number') u.value.set(v, v); else u.value = v; }
  // dónde está cada ojo ahora mismo (sigue a la cabeza)
  mundo(i, sale = 0) {
    const sk = this.malla, idx = sk.skeleton.bones.findIndex((b) => b.name === 'head'), p = OJOS[i].c.clone();
    p.z += sale;
    return p.applyMatrix4(sk.bindMatrix).applyMatrix4(sk.skeleton.boneInverses[idx]).applyMatrix4(sk.skeleton.bones[idx].matrixWorld);
  }
  // destellos, estelas al girar la cabeza y, al llegar al máximo, la convergencia de las dos energías
  update(dt, t, conv) {
    this.u.uT.value = t;
    if (!this.malla) return;
    const fx = this.sk.g.fx, cam = this.sk.g.chase && this.sk.g.chase.camera.position;
    if (cam) {
      const separa = this.mundo(0).distanceTo(this.mundo(1));
      for (let i = 0; i < 2; i++) {
        const f = this.fx[i], luz = i ? this.u.uGlow.value.y : this.u.uGlow.value.x;
        const p = this.mundo(i, 0.02), frente = this.mundo(i, 0.3).sub(p).normalize();
        const hacia = cam.clone().sub(p), lejos = hacia.length();
        const deCara = suave((frente.dot(hacia.normalize()) - 0.15) / 0.45);   // de espaldas no hay destello
        const cerca = p.clone().addScaledVector(hacia, separa * 0.9);           // por delante del pelaje
        const k = clamp(lejos / 3.5, 1, 1.9);                                    // de lejos se sigue leyendo
        // estrella: al encenderse y al fijar la mirada en un objetivo
        f.golpe = f.luz < 0.05 && luz > 0.05 ? 1 : Math.max(0, (f.golpe || 0) - dt * 2.2);
        f.luz = luz;
        const estrella = Math.max(f.golpe, this.u.uFlash.value * 0.8);
        const late = 0.9 + 0.1 * Math.sin(t * 7 + i * 1.3);
        for (const s of [f.halo, f.raya, f.astro]) s.position.copy(cerca);
        f.halo.scale.setScalar(separa * 1.0 * k); f.halo.material.opacity = (0.1 + 0.16 * (k - 1)) * luz * deCara * late;
        f.raya.scale.set(separa * 3.6 * k * (1 + estrella * 0.5), separa * 1.1 * k, 1); f.raya.material.opacity = 0.5 * luz * deCara * late;
        f.astro.scale.setScalar(separa * (1.2 + 2.2 * estrella) * k); f.astro.material.opacity = estrella * luz * deCara;
        f.estela.poner(p, cam, separa * 0.13, Math.min(1, luz));
      }
    }
    if (conv > 0 && conv < 1 && Math.random() < 0.9) {
      const medio = this.mundo(0, 0.04).lerp(this.mundo(1, 0.04), 0.5);
      for (let i = 0; i < 2; i++) {
        const ang = conv * 9 + i * Math.PI, r = 0.42 * (1 - conv) + 0.05, o = OJOS[i];
        const lado = V(Math.cos(this.sk.p.facing), 0, -Math.sin(this.sk.p.facing));
        const q = medio.clone().addScaledVector(lado, Math.cos(ang) * r); q.y += Math.sin(ang) * r * 0.6;
        fx.spark.emit(q.x, q.y, q.z, (medio.x - q.x) * 2.4, (medio.y - q.y) * 2.4, (medio.z - q.z) * 2.4, 0.3, 0.06, 0.008, o.color, o.borde, 0.85, 0, 0, 1);
      }
    }
  }
  fin() {
    if (!this.malla) return;
    if (this.malla.material === this.mat) this.malla.material = this.orig;
    this.mat.dispose();
    for (const f of this.fx) { for (const s of [f.halo, f.raya, f.astro]) { s.removeFromParent(); s.material.dispose(); } f.estela.fin(); }
    this.malla = null;
  }
}

/* ---------------- mirada de cazadora: los ojos buscan, la cabeza sigue y el torso acompaña ---------------- */
export class Vigia {
  constructor(sk) {
    this.sk = sk; const p = this.p = sk.p, m = this.m = p.model;
    this.ok = !!(m && m.bones && m.bones.head && m.bones.neck);
    this.saved = new Map(); this.pos = new Map();
    this.w = 0; this.ojo = V(); this.cab = V(); this.tronco = 0; this.anda = 0; this.t = 0; this.meta = null;
    this.mirada = new THREE.Vector2();
    if (!this.ok) return;
    this.atras = () => this.restaurar();
    (m.preAnim || (m.preAnim = new Set())).add(this.atras);
    this.quitar = addExtra(m, () => this.pose());
  }
  // meta: punto del mundo que está mirando · w: cuánto manda esta capa
  update(dt, meta, w) {
    this.t += dt; this.w = w;
    const p = this.p;
    let yaw, pitch = 0;
    if (meta) {
      yaw = Math.atan2(meta.x - p.pos.x, meta.z - p.pos.z) - p.facing;
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      pitch = Math.atan2(meta.y - (p.pos.y + p.H * 0.75), Math.hypot(meta.x - p.pos.x, meta.z - p.pos.z));
    } else yaw = Math.sin(this.t * 0.8) * 0.45;
    yaw = clamp(yaw, -0.7, 0.7); pitch = clamp(pitch, -0.3, 0.3);
    const k = (n) => 1 - Math.exp(-n * dt);
    this.ojo.x += (yaw - this.ojo.x) * k(4.5);                                   // primero los ojos, sin saltos
    this.ojo.y += (pitch - this.ojo.y) * k(4.5);
    this.cab.x += (this.ojo.x - this.cab.x) * k(2.4);                            // después la cabeza
    this.cab.y += (this.ojo.y - this.cab.y) * k(2.4);
    this.tronco += (this.cab.x - this.tronco) * k(1.4);                            // al final el torso
    this.mirada.set(clamp((this.ojo.x - this.cab.x) * 1.8, -0.7, 0.7), clamp((this.ojo.y - this.cab.y) * 2, -0.7, 0.7));
    this.anda += ((p.grounded && Math.hypot(p.vx, p.vz) > 0.6 ? 1 : 0) - this.anda) * k(9);
  }
  guardar(b) { if (!this.saved.has(b)) this.saved.set(b, b.quaternion.clone()); }
  restaurar() {
    for (const [b, q] of this.saved) b.quaternion.copy(q); this.saved.clear();
    for (const [b, v] of this.pos) b.position.copy(v); this.pos.clear();
  }
  girar(b, x, y, z, ang) { // eje en el espacio del personaje
    if (!b || !ang) return;
    this.guardar(b);
    const q = new THREE.Quaternion().setFromAxisAngle(V(x, y, z).applyAxisAngle(V(0, 1, 0), this.p.facing), ang);
    const padre = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.premultiply(padre).premultiply(q).premultiply(padre.invert());
    b.updateMatrixWorld(true);
  }
  pose() {
    const w = this.w, B = this.m.bones, p = this.p;
    if (w <= 0.001) return;
    this.m.root.updateMatrixWorld(true);
    // caminando: postura baja de acecho (la cadera baja y los pies siguen donde los puso la zancada)
    const a = this.anda * w;
    if (a > 0.01 && B.root && B.thigh_L && B.shin_L && B.foot_L) {
      const pies = ['L', 'R'].map((l) => ({ l, at: B[`foot_${l}`].getWorldPosition(V()), q: B[`foot_${l}`].getWorldQuaternion(new THREE.Quaternion()) }));
      const root = B.root; this.pos.set(root, root.position.clone());
      const en = root.getWorldPosition(V()); en.y -= p.H * 0.055 * a;
      root.position.copy(root.parent.worldToLocal(en)); root.updateMatrixWorld(true);
      for (const { l, at, q } of pies) {
        const alta = B[`thigh_${l}`], media = B[`shin_${l}`], punta = B[`foot_${l}`];
        this.guardar(alta); this.guardar(media); this.guardar(punta);
        twoBoneIK(alta, media, punta, at, 1, V(0, 0, 1).applyAxisAngle(V(0, 1, 0), p.facing));
        punta.quaternion.copy(punta.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
        punta.updateMatrixWorld(true);
      }
      this.girar(B.spine, 1, 0, 0, 0.22 * a); this.girar(B.neck, 1, 0, 0, -0.14 * a);
    }
    this.girar(B.spine, 0, 1, 0, this.tronco * 0.12 * w); this.girar(B.chest, 0, 1, 0, this.tronco * 0.16 * w);
    this.girar(B.neck, 0, 1, 0, this.cab.x * 0.3 * w); this.girar(B.head, 0, 1, 0, this.cab.x * 0.42 * w);
    this.girar(B.head, 1, 0, 0, -this.cab.y * 0.6 * w);
    // orejas: cada una escucha por su lado
    this.girar(B.ear_L_1, 1, 0, 0, (0.14 + 0.05 * Math.max(0, Math.sin(this.t * 1.7))) * w);
    this.girar(B.ear_R_1, 1, 0, 0, (0.14 + 0.05 * Math.max(0, Math.sin(this.t * 1.3 + 2))) * w);
    this.girar(B.ear_L_1, 0, 1, 0, clamp(this.ojo.x, -0.6, 0.6) * 0.45 * w);
    this.girar(B.ear_R_1, 0, 1, 0, clamp(this.cab.x, -0.6, 0.6) * 0.3 * w);
    for (let i = 2; i <= 6; i++) this.girar(B[`tail_${i}`], 0, 1, 0, Math.sin(this.t * 2.2 - i * 0.6) * 0.035 * w - this.cab.x * 0.02 * w);
  }
  fin() {
    if (!this.quitar) return;
    this.restaurar(); this.quitar(); this.quitar = null;
    this.m.preAnim.delete(this.atras);
  }
}

/* ---------------- marcadores CATAC 7 ---------------- */
export const TIPOS = {
  enemigo: { color: '#ff4a4a', prioridad: 1 }, debil: { color: '#ffd24a', prioridad: 0 }, trampa: { color: '#ff9a2a', prioridad: 3 },
  fuego: { color: '#ff7a1a', prioridad: 3 }, rescate: { color: '#5dff9a', prioridad: 2 },
};
const texturas = {};
function marcoTex(tipo) {
  if (texturas[tipo]) return texturas[tipo];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), col = TIPOS[tipo].color;
  g.translate(64, 64); g.strokeStyle = col; g.fillStyle = col; g.lineJoin = 'miter'; g.shadowColor = col; g.shadowBlur = 8;
  const hex = (r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
  hex(44); g.fillStyle = 'rgba(6,14,22,0.66)'; g.fill(); g.lineWidth = 4; g.stroke();
  for (let i = 0; i < 4; i++) { g.save(); g.rotate((i * Math.PI) / 2); g.lineWidth = 5; g.beginPath(); g.moveTo(-58, -36); g.lineTo(-58, -58); g.lineTo(-36, -58); g.stroke(); g.restore(); }
  g.fillStyle = col; g.lineWidth = 7;
  if (tipo === 'enemigo') { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 26, -14); g.lineTo(s * 5, -2); g.lineTo(s * 22, 4); g.closePath(); g.fill(); } g.beginPath(); g.moveTo(-18, 22); g.lineTo(-9, 14); g.lineTo(0, 22); g.lineTo(9, 14); g.lineTo(18, 22); g.lineWidth = 5; g.stroke(); }
  else if (tipo === 'debil') { g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 18, 0, Math.PI * 2); g.stroke(); for (let i = 0; i < 4; i++) { g.save(); g.rotate((i * Math.PI) / 2); g.beginPath(); g.moveTo(0, -30); g.lineTo(0, -11); g.stroke(); g.restore(); } g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fill(); }
  else if (tipo === 'trampa') { g.lineWidth = 6; g.beginPath(); g.moveTo(0, -26); g.lineTo(27, 20); g.lineTo(-27, 20); g.closePath(); g.stroke(); g.fillRect(-3.5, -9, 7, 16); g.fillRect(-3.5, 11, 7, 6); }
  else if (tipo === 'fuego') { g.beginPath(); g.moveTo(2, -29); g.bezierCurveTo(6, -10, 24, -8, 22, 9); g.bezierCurveTo(21, 23, 10, 28, 0, 28); g.bezierCurveTo(-13, 28, -23, 20, -21, 6); g.bezierCurveTo(-20, -3, -13, -7, -10, -15); g.bezierCurveTo(-7, -6, -3, -4, 0, -5); g.bezierCurveTo(5, -12, 0, -20, 2, -29); g.fill(); }
  else { g.fillRect(-7, -25, 14, 50); g.fillRect(-25, -7, 50, 14); }
  const t = texturas[tipo] = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function marcador(tipo) {
  const m = new THREE.SpriteMaterial({ map: marcoTex(tipo), depthTest: false, depthWrite: false, transparent: true, opacity: 0, fog: false, toneMapped: false });
  const s = new THREE.Sprite(m); s.userData.own = true; s.renderOrder = 22;
  return s;
}
export function etiqueta() { // distancia del objetivo (se redibuja solo cuando cambia)
  const c = document.createElement('canvas'); c.width = 128; c.height = 48;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, opacity: 0, fog: false, toneMapped: false });
  const s = new THREE.Sprite(m); s.userData.own = true; s.renderOrder = 23;
  let puesto = '';
  s.poner = (txt, color) => {
    if (txt === puesto) return; puesto = txt;
    const g = c.getContext('2d'); g.clearRect(0, 0, 128, 48);
    g.fillStyle = 'rgba(6,14,22,0.72)'; g.beginPath(); g.moveTo(14, 6); g.lineTo(114, 6); g.lineTo(124, 24); g.lineTo(114, 42); g.lineTo(14, 42); g.lineTo(4, 24); g.closePath(); g.fill();
    g.strokeStyle = color; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 26px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 25);
    tex.needsUpdate = true;
  };
  s.soltar = () => { tex.dispose(); m.dispose(); };
  return s;
}

/* silueta que se ve a través de paredes: copia ligera de las mallas del objetivo (comparte geometría y esqueleto) */
const SIL_V = `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN, vV;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vN = normalize(normalMatrix * objectNormal);
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv;
}`;
const SIL_F = `uniform vec3 uC; uniform float uOp, uRev, uBarre; varying vec3 vN, vV;
void main(){
  float grano = fract(sin(dot(floor(gl_FragCoord.xy / 3.0), vec2(12.9898, 78.233))) * 43758.5453);
  if (grano > uRev * 1.05) discard;                                             // aparece y se va grano a grano
  float filo = 1.0 - smoothstep(0.0, 0.22, uRev * 1.05 - grano);
  float a = uOp * (0.07 + 0.93 * pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.7));
  a *= 0.8 + 0.2 * sin(gl_FragCoord.y * 0.22 - uBarre * 7.0);                   // barrido lento
  gl_FragColor = vec4(uC + vec3(0.6) * filo * (1.0 - step(0.98, uRev)), a);
}`;
function nuevaSilueta() { // sombreador propio y ligero: compila mucho antes que un material estándar
  const mat = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color() }, uOp: { value: 0 }, uRev: { value: 0 }, uBarre: { value: 0 } }, vertexShader: SIL_V, fragmentShader: SIL_F, transparent: true, depthTest: false, depthWrite: false });
  mat.userData.own = true;
  return mat;
}
const siluetasLibres = []; // materiales ya compilados: se reutilizan para que activar no dé tirones
export class Silueta {
  constructor(raiz, color) {
    this.copias = [];
    const mat = this.mat = siluetasLibres.pop() || nuevaSilueta();
    mat.uniforms.uC.value.set(color); this.u = mat.uniforms;
    const mallas = [];
    raiz.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && o.geometry && o.geometry.attributes.normal && !(o.material && o.material.transparent)) mallas.push(o); });
    for (const o of mallas.slice(0, 10)) {
      let c;
      if (o.isSkinnedMesh) { c = new THREE.SkinnedMesh(o.geometry, mat); c.bind(o.skeleton, o.bindMatrix); }
      else c = new THREE.Mesh(o.geometry, mat);
      c.frustumCulled = false; c.renderOrder = 18; c.castShadow = c.receiveShadow = false;
      o.add(c); this.copias.push(c);
    }
  }
  set(op, rev = 1, t = 0) { this.u.uOp.value = op; this.u.uRev.value = rev; this.u.uBarre.value = t; }
  fin() { for (const c of this.copias) c.removeFromParent(); this.copias.length = 0; if (this.mat) { this.u.uOp.value = 0; siluetasLibres.push(this.mat); this.mat = null; } }
}

/* ---------------- onda de percepción: dos frentes de energía (verde y azul) que nacen de sus ojos ---------------- */
const ONDA_V = 'varying vec3 vN, vV, vL; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; vL = position; gl_Position = projectionMatrix * mv; }';
const ONDA_F = `uniform float uOp, uT, uSg; uniform vec3 uC; varying vec3 vN, vV, vL;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float r(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.0), f.x), f.y); }
  void main(){
    vec3 d = normalize(vL); float a = atan(d.z, d.x), e = asin(clamp(d.y, -1.0, 1.0));
    float borde = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0);
    float n = r(vec2(a * 6.0 + uT * uSg, e * 9.0 - uT * 1.3));
    float hilos = pow(1.0 - abs(sin(a * 11.0 + n * 5.0)), 14.0) * smoothstep(0.45, 0.85, r(vec2(a * 3.0, e * 5.0 + uT * 1.6 * uSg)));
    float banda = pow(max(0.0, cos(e * 17.0 + n * 2.0 - uT * 5.0 * uSg)), 24.0) * 0.5;
    float ecu = exp(-e * e * 90.0);
    float al = borde * 0.6 + (hilos * 0.8 + banda * 0.45 + ecu * 0.55) * (0.25 + borde);
    gl_FragColor = vec4(uC * (0.85 + hilos * 0.6), uOp * al);
  }`;
let ondaRec = null; // geometría y materiales de la onda, creados una sola vez
function ondaPartes() {
  return ondaRec || (ondaRec = {
    geo: new THREE.SphereGeometry(1, 64, 32),
    capas: [[0x14ff8a, 1, 1], [0x2a8cff, -1, 0.86]].map(([color, sg, k]) => ({ k, mat: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uOp: { value: 0 }, uT: { value: 0 }, uSg: { value: sg }, uC: { value: new THREE.Color(color) } }, vertexShader: ONDA_V, fragmentShader: ONDA_F }) })), // cada color con su propio frente
  });
}
export class Onda {
  constructor(sk) {
    this.sk = sk;
    const { geo, capas } = ondaPartes();
    this.g = new THREE.Group(); this.capas = [];
    for (const { mat, k } of capas) {
      const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 15; m.userData.k = k;
      this.g.add(m); this.capas.push(m);
    }
    this.g.visible = false;
    sk.g.scene.add(this.g);
  }
  set(x, y, z, r, op, t) {
    this.g.visible = op > 0.005 && r > 0.25;
    if (!this.g.visible) return;
    this.g.position.set(x, y, z);
    for (const m of this.capas) { const k = m.userData.k; m.scale.set(r * k, r * k * 0.55, r * k); m.material.uniforms.uOp.value = op; m.material.uniforms.uT.value = t; }
  }
  fin() { this.g.removeFromParent(); }
}

/* el color del mundo se apaga según avanza la onda; Dona conserva el suyo (recorte sobre los velos del tiempo detenido) */
export function recortarVelo(g, radio01) {
  const capas = g.tsLayers || [], cv = g.renderer && g.renderer.domElement, p = g.player;
  if (!cv || !capas.length) return;
  const v = V(p.pos.x, p.pos.y + p.H * 0.55, p.pos.z).project(g.camera || g.chase.camera);
  const alto = V(p.pos.x, p.pos.y + p.H * 1.15, p.pos.z).project(g.camera || g.chase.camera);
  const W = cv.clientWidth, H = cv.clientHeight, x = (v.x * 0.5 + 0.5) * W, y = (0.5 - v.y * 0.5) * H;
  const yo = clamp(Math.abs(alto.y - v.y) * 0.5 * H, 24, H * 0.45), lejos = Math.hypot(W, H) * radio01;
  const m = `radial-gradient(circle at ${x.toFixed(0)}px ${y.toFixed(0)}px, transparent ${(yo * 0.7).toFixed(0)}px, #000 ${(yo * 1.25).toFixed(0)}px, #000 ${Math.max(lejos, yo * 1.3).toFixed(0)}px, ${radio01 >= 1 ? '#000' : 'transparent'} ${Math.max(lejos + 90, yo * 1.35 + 90).toFixed(0)}px)`;
  for (const L of capas) { L.el.style.maskImage = m; L.el.style.webkitMaskImage = m; }
}
