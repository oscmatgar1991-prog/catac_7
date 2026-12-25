/* DONA · TAPETUM LUCIDUM — presentación (la mecánica sigue en powers2.js).
   · Ojos: la luz nace de SUS ojos pintados (un añadido al material de la malla mientras dura el poder, sin tocar el
     modelo ni la textura): ojo derecho verde esmeralda con núcleo dorado, ojo izquierdo azul zafiro. No se mezclan.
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
uniform float uGlow, uGrow, uLid, uT;
uniform vec2 uLook;
uniform vec3 uOjoA, uOjoB, uPupA, uPupB;
varying vec3 vBind;
// máscara del iris (solo la pintura verde o azul del ojo, nunca el pelaje) y de la zona del párpado
void tapetum(in vec3 base, in vec3 C, in vec3 P, in float azul, inout vec3 luz, inout float tapa, inout float linea) {
  vec2 d = (vBind.xy - C.xy) / vec2(0.047, 0.037);
  float cerca = step(abs(vBind.z - C.z), 0.06), rr = length(d);
  float pintura = azul > 0.5 ? smoothstep(1.15, 1.7, base.b / max(base.r, 0.015)) : smoothstep(0.95, 1.25, base.g / max(base.r, 0.015)) * step(base.b * 1.05, base.g);
  float iris = cerca * (1.0 - smoothstep(0.82, 1.08, rr)) * pintura;
  vec2 q = (vBind.xy - P.xy - uLook * 0.007) / vec2(0.044, 0.035);
  float r = length(q), a = atan(q.y, q.x), lum = dot(base, vec3(0.3, 0.6, 0.1));
  float crece = 1.0 - smoothstep(uGrow * 1.5 - 0.3, uGrow * 1.5 + 0.02, r);                 // se enciende del centro hacia fuera
  float hilos = pow(0.5 + 0.5 * sin(a * 19.0 + sin(r * 9.0 - uT * 2.6) * 2.6 + uT * (azul > 0.5 ? -1.1 : 1.1)), 7.0) * smoothstep(0.28, 0.55, r);
  float fluye = 0.5 + 0.5 * sin(r * 13.0 - uT * 4.5 + sin(a * 3.0 + uT * 1.7));
  float aro = exp(-pow((r - 0.43) / 0.14, 2.0));
  vec3 cuerpo = azul > 0.5 ? vec3(0.010, 0.085, 0.75) : vec3(0.004, 0.50, 0.13);
  vec3 nucleo = azul > 0.5 ? vec3(0.03, 0.42, 1.0) : vec3(1.0, 0.62, 0.06);
  vec3 filo = azul > 0.5 ? vec3(0.25, 0.70, 1.0) : vec3(0.22, 1.0, 0.22);
  vec3 brillo = azul > 0.5 ? vec3(0.80, 0.90, 1.0) : vec3(1.0, 0.85, 0.40);
  vec3 col = cuerpo * (0.25 + 0.75 * fluye) * smoothstep(0.01, 0.22, lum) + nucleo * aro * (0.75 + 0.25 * sin(uT * 3.1)) + filo * hilos * 0.55;
  for (int i = 0; i < 2; i++) { // reflejos que giran dentro del ojo
    float t = uT * (i == 0 ? 1.7 : -1.15) + float(i) * 2.4;
    vec2 p = vec2(cos(t), sin(t)) * (i == 0 ? 0.62 : 0.5) + uLook * 0.15;
    col += brillo * exp(-dot(q - p, q - p) * 75.0) * 0.6;
  }
  luz += col * iris * crece * uGlow * 1.25;
  // reflejo de su color sobre la cara
  float cara = exp(-dot(vBind - C, vBind - C) / (0.062 * 0.062)) * (1.0 - iris);
  luz += (azul > 0.5 ? vec3(0.02, 0.16, 0.75) : vec3(0.02, 0.55, 0.16)) * (base * 0.75 + 0.10) * cara * uGlow * 0.55;
  // parpadeo: el párpado baja sobre el ojo pintado
  if (uLid > 0.001) {
    float ojo = cerca * (1.0 - smoothstep(0.98, 1.16, length((vBind.xy - C.xy) / vec2(0.052, 0.042))));
    float borde = 1.1 - uLid * 2.0;
    tapa = max(tapa, ojo * smoothstep(borde - 0.08, borde + 0.08, d.y));
    linea = max(linea, ojo * (1.0 - smoothstep(0.05, 0.17, abs(d.y - borde + 0.02 - d.x * d.x * 0.12))));
  }
}
`;

export class Ojos {
  constructor(sk) {
    this.sk = sk;
    const m = this.m = sk.p.model;
    this.malla = null;
    if (m && m.root) m.root.traverse((o) => { if (o.isSkinnedMesh && !this.malla && o.material && o.material.map) this.malla = o; });
    this.u = { uGlow: { value: 0 }, uGrow: { value: 0 }, uLid: { value: 0 }, uT: { value: 0 }, uLook: { value: new THREE.Vector2() }, uOjoA: { value: OJOS[0].c }, uOjoB: { value: OJOS[1].c }, uPupA: { value: NUCLEO[0] }, uPupB: { value: NUCLEO[1] } };
    this.antes = [null, null];
    if (!this.malla || !m.bones || !m.bones.head) { this.malla = null; return; }
    const orig = this.orig = this.malla.material, mat = this.mat = orig.clone(), previo = orig.onBeforeCompile;
    mat.onBeforeCompile = (s, r) => {
      if (previo) previo.call(mat, s, r);
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\n' + GLSL)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 tLuz = vec3(0.0); float tTapa = 0.0, tLinea = 0.0;
          tapetum(diffuseColor.rgb, uOjoA, uPupA, 0.0, tLuz, tTapa, tLinea);
          tapetum(diffuseColor.rgb, uOjoB, uPupB, 1.0, tLuz, tTapa, tLinea);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.085, 0.012), tTapa);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.006, 0.003), tLinea);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = totalEmissiveRadiance * (1.0 - tTapa) + tLuz;');
    };
    mat.customProgramCacheKey = () => 'dona-tapetum';
    this.malla.material = mat;
  }
  set(nombre, v) { this.u[nombre].value = v; }
  // dónde está cada ojo ahora mismo (sigue a la cabeza)
  mundo(i, sale = 0) {
    const sk = this.malla, idx = sk.skeleton.bones.findIndex((b) => b.name === 'head'), p = OJOS[i].c.clone();
    p.z += sale;
    return p.applyMatrix4(sk.bindMatrix).applyMatrix4(sk.skeleton.boneInverses[idx]).applyMatrix4(sk.skeleton.bones[idx].matrixWorld);
  }
  // estelas finas al girar la cabeza y, al llegar al máximo, la convergencia de las dos energías
  update(dt, t, conv) {
    this.u.uT.value = t;
    if (!this.malla) return;
    const fx = this.sk.g.fx, g = this.u.uGlow.value;
    for (let i = 0; i < 2; i++) {
      const p = this.mundo(i, 0.02), a = this.antes[i], o = OJOS[i];
      if (a && g > 0.3) {
        const d = p.distanceTo(a);
        if (d > 0.008 && d < 1) for (let k = 0; k < 3; k++) { const q = a.clone().lerp(p, k / 3); fx.spark.emit(q.x, q.y, q.z, 0, 0, 0, 0.22, 0.045 * g, 0.004, o.color, o.borde, 0.6, 0, 0, 1); }
      }
      this.antes[i] = p;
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
    } else yaw = Math.sin(this.t * 1.6) * 0.8;
    yaw = clamp(yaw, -0.95, 0.95); pitch = clamp(pitch, -0.3, 0.3);
    const sigue = (v, r) => v + (r - v) * 1;
    const k = (n) => 1 - Math.exp(-n * dt);
    this.ojo.x = sigue(this.ojo.x, this.ojo.x + (yaw - this.ojo.x) * k(16));    // primero los ojos
    this.ojo.y = this.ojo.y + (pitch - this.ojo.y) * k(16);
    this.cab.x += (this.ojo.x - this.cab.x) * k(4.5);                            // después la cabeza
    this.cab.y += (this.ojo.y - this.cab.y) * k(4.5);
    this.tronco += (this.cab.x - this.tronco) * k(2);                            // al final el torso
    this.mirada.set(clamp((this.ojo.x - this.cab.x) * 2.2 + Math.sin(this.t * 7.3) * 0.12, -1, 1), clamp((this.ojo.y - this.cab.y) * 2.5 + Math.sin(this.t * 5.1) * 0.08, -1, 1));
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
    this.girar(B.ear_L_1, 1, 0, 0, (0.14 + 0.16 * Math.max(0, Math.sin(this.t * 3.1))) * w);
    this.girar(B.ear_R_1, 1, 0, 0, (0.14 + 0.16 * Math.max(0, Math.sin(this.t * 2.3 + 2))) * w);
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
export class Silueta {
  constructor(raiz, color) {
    this.copias = [];
    const mat = this.mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(color), emissiveIntensity: 1, roughness: 1, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    mat.userData.own = true;
    mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= 0.07 + 0.93 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 1.7);'); };
    mat.customProgramCacheKey = () => 'catac7-silueta';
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
  set(op) { this.mat.opacity = op; }
  fin() { for (const c of this.copias) c.removeFromParent(); this.copias.length = 0; this.mat.dispose(); }
}

/* ---------------- onda de visión ---------------- */
export class Onda {
  constructor(sk) {
    const geo = this.geo = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true);
    const mat = this.mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uOp: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uOp, uT; varying vec2 vUv;
        void main(){ float pie = pow(1.0 - vUv.y, 2.2); float ray = 0.75 + 0.25 * sin(vUv.x * 420.0 + sin(vUv.y * 9.0 + uT * 6.0) * 3.0);
          vec3 c = mix(vec3(0.05,0.85,0.45), vec3(1.0,0.80,0.25), pow(1.0 - vUv.y, 6.0));
          gl_FragColor = vec4(c, uOp * (pie * ray + smoothstep(0.06, 0.0, vUv.y) * 0.9)); }`,
    });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; this.mesh.visible = false;
    this.sk = sk; sk.g.scene.add(this.mesh);
  }
  set(x, y, z, r, op, t) {
    this.mesh.visible = op > 0.005 && r > 0.3;
    if (!this.mesh.visible) return;
    this.mesh.position.set(x, y + 1.3, z); this.mesh.scale.set(r, 2.6, r);
    this.mat.uniforms.uOp.value = op; this.mat.uniforms.uT.value = t;
  }
  fin() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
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
