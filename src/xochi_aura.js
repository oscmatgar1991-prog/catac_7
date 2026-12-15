import * as THREE from 'three';
import { IS_TOUCH } from './platform.js';

/* ======================================================================
   AURA MÁGICA DE XOCHI · efecto visual INDEPENDIENTE (no toca su modelo, esqueleto, animaciones ni comportamiento)
   Todo es aditivo, sin escritura de profundidad y con pocos objetos (2 sprites de luz + 1 halo + 1 nube de puntos + 1 disco de suelo):
   · luz rosa pastel que la envuelve y un resplandor violeta que se mezcla despacio con ella (el color de cada capa respira);
   · destellos blancos que aparecen y se apagan, y motas turquesa que flotan lentamente (un solo `Points` con shader);
   · un halo sutil detrás de ella y un charco de luz en el suelo cercano que se apaga si se eleva;
   · las luces se colocan DETRÁS del modelo (alejadas de la cámara) y las partículas se empujan fuera de la línea cámara–cara,
     así que nunca tapan su cara ni su cuerpo.
   Se coloca en coordenadas del mundo y sigue a Xochi con su posición y su escala; coste mínimo (≈ 40 puntos, 28 en móvil).
   ====================================================================== */
const ROSA = new THREE.Color(0xffb3de), VIOLETA = new THREE.Color(0xa874ff), BLANCO = new THREE.Color(0xffffff), TURQUESA = new THREE.Color(0x58f0e0);
const N = IS_TOUCH ? 28 : 44;

function gradiente(stops, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, a] of stops) g.addColorStop(o, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function anillo(size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let TEX = null;
const tex = () => TEX || (TEX = { suave: gradiente([[0, 0.9], [0.35, 0.45], [0.7, 0.12], [1, 0]]), halo: anillo(), suelo: gradiente([[0, 0.8], [0.5, 0.35], [1, 0]]) });

const VS = `attribute float size; attribute float fase; attribute vec3 col; uniform float uT; uniform float uPx; varying vec3 vC; varying float vA;
void main(){ vC=col; float tw=0.5+0.5*sin(uT*(1.6+fase*2.4)+fase*40.0); vA=mix(0.25,1.0,tw*tw);
  vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*uPx*(0.7+0.5*tw)/(-mv.z); gl_Position=projectionMatrix*mv; }`;
const FS = `varying vec3 vC; varying float vA; uniform float uK;
void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d)*2.0; if(r>1.0) discard; float a=pow(1.0-r,1.6); gl_FragColor=vec4(vC*(0.7+0.6*a), a*vA*uK); }`;

const VSB = `attribute float size; attribute float alpha; attribute vec3 col; uniform float uPx; varying vec3 vC; varying float vA;
void main(){ vC=col; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*uPx*(0.4+0.8*alpha)/(-mv.z); gl_Position=projectionMatrix*mv; }`;
const FSB = `varying vec3 vC; varying float vA;
void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d)*2.0; if(r>1.0) discard; float a=pow(1.0-r,1.4); gl_FragColor=vec4(vC*(0.8+0.8*a), a*vA); }`;
const NB = IS_TOUCH ? 40 : 70;
const PAL = [ROSA, ROSA, VIOLETA, BLANCO, BLANCO, TURQUESA];

export class XochiAura {
  constructor() {
    const T = tex();
    this.group = new THREE.Group(); this.group.visible = false; this.group.renderOrder = 6;
    const spr = (map, ord) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); s.renderOrder = ord; this.group.add(s); return s; };
    this.violeta = spr(T.suave, 4); this.rosa = spr(T.suave, 5); this.halo = spr(T.halo, 4);
    // charco de luz en el suelo
    this.suelo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: T.suelo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, color: ROSA, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.suelo.rotation.x = -Math.PI / 2; this.suelo.renderOrder = 3; this.group.add(this.suelo);
    // partículas: blancas (destellos) y turquesa (motas lentas), con algo de rosa/violeta
    const pos = new Float32Array(N * 3), size = new Float32Array(N), fase = new Float32Array(N), col = new Float32Array(N * 3);
    this.loc = []; this.vel = [];
    for (let i = 0; i < N; i++) {
      const kind = i % 4 === 0 ? 'turq' : i % 4 === 2 ? 'blanco' : i % 7 === 1 ? 'violeta' : 'blanco';
      const c = kind === 'turq' ? TURQUESA : kind === 'violeta' ? VIOLETA : BLANCO;
      col.set([c.r, c.g, c.b], i * 3);
      size[i] = kind === 'turq' ? 0.085 + Math.random() * 0.04 : 0.055 + Math.random() * 0.07;
      fase[i] = Math.random();
      const a = Math.random() * 6.283, b = Math.acos(2 * Math.random() - 1), r = 0.5 + Math.random() * 0.5;
      this.loc.push({ a, b, r, w: (0.08 + Math.random() * 0.18) * (Math.random() < 0.5 ? -1 : 1), h: Math.random() * 6.283, hv: 0.2 + Math.random() * 0.4 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('fase', new THREE.BufferAttribute(fase, 1)); geo.setAttribute('col', new THREE.BufferAttribute(col, 3));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uPx: { value: 600 }, uK: { value: 0 } } });
    this.pts = new THREE.Points(geo, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 7; this.group.add(this.pts);
    // explosión/estela de chispas mágicas (aparición, despedida, celebración): reserva fija de partículas con vida propia
    this.bp = new Float32Array(NB * 3); this.bs = new Float32Array(NB); this.ba = new Float32Array(NB); this.bc = new Float32Array(NB * 3);
    this.bv = new Float32Array(NB * 3); this.bl = new Float32Array(NB); this.bl0 = new Float32Array(NB); this.bg = new Float32Array(NB); this.bn = 0;
    const gb = new THREE.BufferGeometry();
    gb.setAttribute('position', new THREE.BufferAttribute(this.bp, 3)); gb.setAttribute('size', new THREE.BufferAttribute(this.bs, 1));
    gb.setAttribute('alpha', new THREE.BufferAttribute(this.ba, 1)); gb.setAttribute('col', new THREE.BufferAttribute(this.bc, 3));
    this.bmat = new THREE.ShaderMaterial({ vertexShader: VSB, fragmentShader: FSB, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: 600 } } });
    this.bpts = new THREE.Points(gb, this.bmat); this.bpts.frustumCulled = false; this.bpts.renderOrder = 8; this.bpts.visible = false;
    this.group.add(this.bpts);
    this.flash = 0;
    this.tmp = new THREE.Vector3(); this.cdir = new THREE.Vector3(); this.p = new THREE.Vector3(); this.cR = new THREE.Color();
  }
  // chorro de partículas: 'in' (explosión al aparecer), 'out' (remolino al despedirse), 'fiesta' (fuente de alegría)
  burst(c, tipo, E) {
    const n = tipo === 'fiesta' ? Math.floor(NB * 0.7) : NB;
    for (let k = 0; k < n; k++) {
      const i = this.bn++ % NB, col = PAL[Math.floor(Math.random() * PAL.length)], a = Math.random() * 6.283;
      let sp, up, life, g = 0;
      if (tipo === 'in') { sp = (1.0 + Math.random() * 1.8) * E; up = (Math.random() - 0.4) * 1.2 * E; life = 0.7 + Math.random() * 0.6; }
      else if (tipo === 'out') { sp = (0.4 + Math.random() * 0.9) * E; up = (0.5 + Math.random() * 1.2) * E; life = 0.45 + Math.random() * 0.45; g = -0.2; }
      else { sp = (0.4 + Math.random() * 1.1) * E; up = (1.6 + Math.random() * 1.6) * E; life = 1.0 + Math.random() * 0.8; g = 2.6 * E; }
      const r0 = (tipo === 'in' ? 0.05 : 0.25) * E * Math.random();
      this.bp.set([c.x + Math.cos(a) * r0, c.y + (Math.random() - 0.5) * 0.3 * E, c.z + Math.sin(a) * r0], i * 3);
      this.bv.set([Math.cos(a) * sp, up, Math.sin(a) * sp], i * 3);
      this.bc.set([col.r, col.g, col.b], i * 3); this.bs[i] = 0.07 + Math.random() * 0.09; this.bl[i] = this.bl0[i] = life; this.bg[i] = g;
    }
    this.flash = tipo === 'in' ? 1 : tipo === 'fiesta' ? 0.7 : 0.45;
  }
  // centro = posición de Xochi; E = su escala; k = 0..1 (aparece/desaparece); suelo = altura del terreno bajo ella
  update(dt, t, cam, centro, E, k, sueloY, oculto) {
    const g = this.group; this.stepBurst(dt);
    g.visible = (k > 0.01 && !oculto) || this.bn > 0 && this.bpts.visible; this.pts.visible = this.rosa.visible = this.violeta.visible = this.halo.visible = k > 0.01 && !oculto;
    if (!(k > 0.01 && !oculto)) { this.suelo.visible = false; return; }
    this.flash = Math.max(0, this.flash - dt * 1.3); const fl = 1 + this.flash * 1.4;
    const kk = Math.min(1, k);
    // dirección cámara → Xochi: las luces van detrás de ella, lejos de la cámara, para no velar la cara
    this.cdir.copy(centro).sub(cam.position); const dist = Math.max(0.5, this.cdir.length()); this.cdir.divideScalar(dist);
    const resp = 1 + 0.06 * Math.sin(t * 1.9) + 0.035 * Math.sin(t * 3.7 + 1);
    const mezcla = 0.5 + 0.5 * Math.sin(t * 0.55);
    this.rosa.position.copy(centro).addScaledVector(this.cdir, 0.22 * E); this.rosa.scale.setScalar(1.55 * E * resp * (1 + this.flash * 0.5));
    this.rosa.material.color.copy(ROSA).lerp(BLANCO, 0.18 + 0.12 * mezcla); this.rosa.material.opacity = Math.min(0.95, (0.42 + 0.08 * mezcla) * kk * fl);
    this.violeta.position.copy(centro).addScaledVector(this.cdir, 0.34 * E); this.violeta.scale.setScalar(2.35 * E * (2 - resp));
    this.violeta.material.color.copy(VIOLETA).lerp(ROSA, 0.25 + 0.4 * (1 - mezcla)); this.violeta.material.opacity = Math.min(0.9, (0.46 + 0.12 * (1 - mezcla)) * kk * fl);
    this.halo.position.copy(centro).addScaledVector(this.cdir, 0.3 * E); this.halo.position.y += 0.05 * E; this.halo.scale.setScalar(1.25 * E * (1 + 0.05 * Math.sin(t * 1.2)));
    this.halo.material.color.copy(BLANCO).lerp(ROSA, 0.45); this.halo.material.opacity = (0.28 + 0.1 * Math.sin(t * 1.2 + 1)) * kk;
    // luz en el suelo: se atenúa y se ensancha al subir
    const h = Math.max(0, centro.y - sueloY), f = Math.max(0, 1 - h / 5);
    this.suelo.visible = f > 0.02;
    if (this.suelo.visible) {
      this.suelo.position.set(centro.x, sueloY + 0.06, centro.z); this.suelo.scale.setScalar((1.8 + h * 0.45) * E);
      this.suelo.material.color.copy(ROSA).lerp(VIOLETA, 0.35 + 0.25 * Math.sin(t * 0.7)); this.suelo.material.opacity = 0.5 * f * kk * (0.85 + 0.15 * Math.sin(t * 2.1));
    }
    // partículas: órbita lenta e irregular sobre una cáscara alrededor del cuerpo, empujadas fuera de la línea de visión a su cara
    const P = this.pts.geometry.attributes.position, c = this.cdir;
    for (let i = 0; i < N; i++) {
      const L = this.loc[i]; L.a += L.w * dt; L.h += L.hv * dt;
      const r = L.r * E * (1 + 0.12 * Math.sin(L.h)), sb = Math.sin(L.b);
      this.p.set(Math.cos(L.a) * sb * r, Math.cos(L.b) * r * 0.9 + 0.05 * E * Math.sin(L.h * 1.7), Math.sin(L.a) * sb * r);
      const dc = this.p.dot(c) / (r || 1);                  // cdir apunta de la cámara a Xochi: dc < 0 = el punto está del lado de la cámara
      if (dc < -0.3) this.p.addScaledVector(c, (-0.3 - dc) * r * 1.8);   // lo que quedaría delante de su cara se desliza hacia atrás, de forma continua
      P.setXYZ(i, centro.x + this.p.x, centro.y + this.p.y, centro.z + this.p.z);
    }
    P.needsUpdate = true;
    this.mat.uniforms.uT.value = t; this.mat.uniforms.uK.value = kk; this.mat.uniforms.uPx.value = (IS_TOUCH ? 520 : 700) * (innerHeight / 700);
  }
  // apaga todo de golpe (se oculta o se desmonta): sin luces, sin partículas, sin trabajo por fotograma
  apagar() { this.bl.fill(0); this.ba.fill(0); this.bn = 0; this.bpts.visible = false; this.group.visible = false; }
  stepBurst(dt) {
    let vivo = false; const P = this.bp, V = this.bv;
    for (let i = 0; i < NB; i++) {
      if (this.bl[i] <= 0) { this.ba[i] = 0; continue; }
      this.bl[i] -= dt; vivo = true; const u = Math.max(0, this.bl[i] / this.bl0[i]);
      const damp = Math.max(0, 1 - 1.8 * dt); V[i * 3] *= damp; V[i * 3 + 2] *= damp; V[i * 3 + 1] = V[i * 3 + 1] * damp - this.bg[i] * dt;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      this.ba[i] = Math.min(1, u * 2.2) * Math.min(1, (1 - u) * 14 + 0.2);
    }
    this.bpts.visible = vivo; if (!vivo) this.bn = 0;
    const g = this.bpts.geometry.attributes; g.position.needsUpdate = g.alpha.needsUpdate = g.size.needsUpdate = g.col.needsUpdate = true;
    this.bmat.uniforms.uPx.value = (IS_TOUCH ? 520 : 700) * (innerHeight / 700);
  }
  dispose() { this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
}
