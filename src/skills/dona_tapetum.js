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
uniform float uLid, uT, uFlash;
uniform vec2 uGlow, uGrow;            // x = ojo verde · y = ojo azul (cada uno se enciende por su cuenta)
uniform vec2 uLook;
uniform vec3 uOjoA, uOjoB, uPupA, uPupB, uVista;
varying vec3 vBind;
float tHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tRuido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x), mix(tHash(i + vec2(0.0, 1.0)), tHash(i + 1.0), f.x), f.y); }
// iris por capas (con profundidad según desde dónde se mira), halo fino en su contorno, luz sobre la cara y párpado
void tapetum(in vec3 base, in vec3 C, in vec3 P, in float azul, in float glow, in float grow, inout vec3 luz, inout float tapa, inout float linea, inout float tinte, inout float opaco) {
  vec2 d = (vBind.xy - C.xy) / vec2(0.047, 0.037);
  float cerca = step(abs(vBind.z - C.z), 0.06), rr = length(d);
  float pintura = azul > 0.5 ? smoothstep(1.12, 1.6, base.b / max(base.r, 0.015)) : smoothstep(0.92, 1.2, base.g / max(base.r, 0.015)) * step(base.b * 1.05, base.g);
  float centro = 1.0 - smoothstep(0.46, 0.60, length((vBind.xy - P.xy) / vec2(0.044, 0.035)));   // la pupila, limpia
  float iris = cerca * (1.0 - smoothstep(0.86, 1.10, rr)) * max(pintura, centro);
  vec2 q = (vBind.xy - P.xy) / vec2(0.044, 0.035);
  vec2 hondo = q + uVista.xy * 0.34 - uLook * 0.20;                       // capa del fondo: se desplaza al mirar (profundidad)
  vec2 medio = q + uVista.xy * 0.16 - uLook * 0.11;
  float r = length(q), rh = length(hondo), rm = length(medio), ah = atan(hondo.y, hondo.x), am = atan(medio.y, medio.x);
  float lum = dot(base, vec3(0.3, 0.6, 0.1));
  float crece = 1.0 - smoothstep(grow * 1.55 - 0.3, grow * 1.55 + 0.02, r);
  float frente = exp(-pow((r - grow * 1.3) / 0.09, 2.0)) * (1.0 - smoothstep(0.85, 1.0, grow));   // anillo de encendido
  float sg = azul > 0.5 ? -1.0 : 1.0;
  float nube = tRuido(hondo * 3.0 + vec2(uT * 0.11, -uT * 0.08 * sg)) * 0.7 + tRuido(hondo * 7.0 - uT * 0.07) * 0.3;
  // fibras finas y quietas: es un iris, no una descarga
  float fibras = pow(1.0 - abs(sin(am * 19.0 + tRuido(vec2(am * 4.0, rm * 5.0)) * 2.5)), 5.0) * smoothstep(0.42, 0.6, rm) * (1.0 - smoothstep(0.82, 1.0, rm));
  // anillos concéntricos muy delicados que avanzan despacio hacia la pupila
  float anillos = pow(0.5 + 0.5 * cos(rh * 30.0 + uT * 1.5) * 0.5 + 0.5 * cos(rh * 13.0 + uT * 0.6), 5.0) * smoothstep(0.40, 0.52, rh) * (1.0 - smoothstep(0.84, 0.98, rh));
  float aro = exp(-pow((rm - 0.48) / 0.11, 2.0));
  float limbo = 1.0 - 0.74 * smoothstep(0.66, 1.0, r);                    // borde oscuro del iris: le da volumen
  float pupila = 1.0 - smoothstep(0.34, 0.42, length((q - uLook * 0.04) * vec2(1.14, 0.94)));   // natural y algo felina
  vec3 fondo = azul > 0.5 ? vec3(0.002, 0.014, 0.16) : vec3(0.001, 0.09, 0.028);
  vec3 cuerpo = azul > 0.5 ? vec3(0.008, 0.11, 0.80) : vec3(0.003, 0.52, 0.13);
  vec3 nucleo = azul > 0.5 ? vec3(0.03, 0.42, 0.85) : vec3(0.72, 0.48, 0.035);
  vec3 filo = azul > 0.5 ? vec3(0.28, 0.70, 0.95) : vec3(0.36, 0.86, 0.14);
  vec3 brillo = azul > 0.5 ? vec3(0.78, 0.86, 1.0) : vec3(1.0, 0.86, 0.42);
  vec3 col = mix(fondo, cuerpo, smoothstep(0.2, 0.9, nube)) * (0.5 + 0.5 * smoothstep(0.01, 0.22, lum));
  col += nucleo * aro * 0.8 + filo * fibras * 0.16 + mix(filo, brillo, 0.35) * anillos * 0.2;
  col *= limbo * (1.0 - pupila * 0.97);
  col *= 1.0 - 0.42 * smoothstep(0.0, 0.75, q.y);                         // sombra del párpado: mirada honda y serena
  col += brillo * frente * 0.7;
  float giro = uT * 0.55 * sg;                                            // un reflejo que recorre despacio el iris
  vec2 pr = vec2(cos(giro), sin(giro)) * 0.62 + uLook * 0.1;
  col += brillo * exp(-dot(q - pr, q - pr) * 70.0) * 0.32;
  vec2 fijo = vec2(-0.30, 0.30) - uVista.xy * 0.2;                        // brillo de ojo vivo
  col += brillo * exp(-dot(q - fijo, q - fijo) * 130.0) * 1.05;
  float pulso = 0.94 + 0.06 * sin(uT * (azul > 0.5 ? 1.7 : 1.3) + azul * 1.7);
  luz += col * iris * crece * glow * (1.08 * pulso + uFlash * 0.3);
  opaco = max(opaco, iris * crece * min(1.0, glow));
  // halo fino que abraza el ojo
  float anillo = exp(-pow((rr - 1.12) / 0.045, 2.0)) * cerca * (1.0 - iris);
  float chispa = 0.8 + 0.3 * tRuido(vec2(atan(d.y, d.x) * 2.0 + uT * 0.35 * sg, uT * 0.2));
  vec3 aura = azul > 0.5 ? vec3(0.02, 0.22, 1.0) : vec3(0.01, 0.85, 0.22);
  luz += aura * anillo * chispa * glow * 0.14;
  // reflejo de su color sobre el rostro
  float cara = exp(-dot(vBind - C, vBind - C) / (0.070 * 0.070)) * (1.0 - iris);
  luz += aura * (base * 0.9 + 0.09) * cara * glow * 0.75;
  tinte = max(tinte, cara * min(1.0, glow));
  // parpadeo: párpado de pelaje con su línea de pestañas
  if (uLid > 0.001) {
    float ojo = cerca * (1.0 - smoothstep(0.98, 1.14, length((vBind.xy - C.xy) / vec2(0.053, 0.043))));
    float borde = 1.12 - uLid * 2.05, curva = d.y - d.x * d.x * 0.16;
    tapa = max(tapa, ojo * smoothstep(borde - 0.06, borde + 0.06, curva));
    linea = max(linea, ojo * (1.0 - smoothstep(0.07, 0.22, abs(curva - borde))));
  }
}
`;

export class Ojos {
  constructor(sk) {
    this.sk = sk;
    const m = this.m = sk.p.model;
    this.malla = null;
    if (m && m.root) m.root.traverse((o) => { if (o.isSkinnedMesh && !this.malla && o.material && o.material.map) this.malla = o; });
    this.u = { uGlow: { value: new THREE.Vector2() }, uGrow: { value: new THREE.Vector2() }, uLid: { value: 0 }, uFlash: { value: 0 }, uT: { value: 0 }, uLook: { value: new THREE.Vector2() }, uVista: { value: new THREE.Vector3(0, 0, 1) }, uOjoA: { value: OJOS[0].c }, uOjoB: { value: OJOS[1].c }, uPupA: { value: NUCLEO[0] }, uPupB: { value: NUCLEO[1] } };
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
          vec3 tLuz = vec3(0.0); float tTapa = 0.0, tLinea = 0.0, tTinte = 0.0, tIris = 0.0;
          vec3 tBase = diffuseColor.rgb;
          tapetum(tBase, uOjoA, uPupA, 0.0, uGlow.x, uGrow.x, tLuz, tTapa, tLinea, tTinte, tIris);
          tapetum(tBase, uOjoB, uPupB, 1.0, uGlow.y, uGrow.y, tLuz, tTapa, tLinea, tTinte, tIris);
          tLuz *= (1.0 - tTapa) * (1.0 - 0.8 * tLinea);                 // el párpado tapa también la luz del iris
          diffuseColor.rgb *= 1.0 - 0.82 * tIris;                       // la pintura del iris se apaga bajo su propia luz
          float tPelo = 0.75 + 0.5 * tRuido(vBind.xy * vec2(900.0, 320.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.30, 0.060, 0.008), vec3(0.06, 0.012, 0.004), tRuido(vBind.xy * vec2(260.0, 210.0)) * 0.7) * tPelo, tTapa);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.004, 0.002), tLinea);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = totalEmissiveRadiance * (1.0 - tTapa) + tLuz;');
    };
    mat.customProgramCacheKey = () => 'dona-tapetum';
    this.malla.material = mat;
  }
  set(nombre, v) { const u = this.u[nombre]; if (u.value && u.value.isVector2 && typeof v === 'number') u.value.set(v, v); else u.value = v; }
  // desde dónde se mira (en el espacio de la cabeza): da la profundidad del iris
  vista() {
    const sk = this.malla, idx = sk.skeleton.bones.findIndex((b) => b.name === 'head'), cam = this.sk.g.chase && this.sk.g.chase.camera;
    if (idx < 0 || !cam) return;
    const M = new THREE.Matrix4().multiplyMatrices(sk.skeleton.bones[idx].matrixWorld, sk.skeleton.boneInverses[idx]).multiply(sk.bindMatrix).invert();
    const c = cam.position.clone().applyMatrix4(M).sub(OJOS[0].c.clone().lerp(OJOS[1].c, 0.5)).normalize();
    this.u.uVista.value.set(clamp(c.x, -0.7, 0.7), clamp(c.y, -0.7, 0.7), c.z);
  }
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
    const fx = this.sk.g.fx, g = Math.max(this.u.uGlow.value.x, this.u.uGlow.value.y);
    this.vista();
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
