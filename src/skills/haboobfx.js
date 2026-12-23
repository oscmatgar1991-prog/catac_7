import * as THREE from 'three';
import { Nube, guijarro } from './nube.js';

/* ======================================================================
   DETALLE DEL HABOOB (va dentro de SandStorm, fx3.js)
   NORMAL (arena dorada): corrientes de arena en espiral, remolino marcado en el suelo que succiona granos hacia el
   centro, cascotes que giran y bocanadas de polvo de varios tamaños.
   FUSIONADO (fusion 0→1): además, corrientes de energía azul trenzadas en sentido contrario, chispas azules,
   columna de energía en el corazón y ondas azules en el suelo.
   Pocas piezas y compartidas: ≈ 14 mallas y 800 partículas por tormenta.
   ====================================================================== */
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

let DOT = null;
function dot() {
  if (DOT) return DOT;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  DOT = new THREE.CanvasTexture(c);
  return DOT;
}

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// cinta de arena / energía: vetas que corren a lo largo, con borde oscuro para que se lea sobre fondos claros
function streamMat(dark, light, speed) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uOp: { value: 0 }, uD: { value: new THREE.Color(dark) }, uL: { value: new THREE.Color(light) }, uS: { value: speed }, uPh: { value: rnd(0, 9) } },
    vertexShader: VS,
    fragmentShader: `uniform float uT; uniform float uOp; uniform vec3 uD; uniform vec3 uL; uniform float uS; uniform float uPh; varying vec2 vUv;
      void main(){
        float x = vUv.x * 11.0 - uT * uS + uPh;
        float veta = 0.55 + 0.45 * sin(x * 2.0 + sin(x * 0.7 + vUv.y * 5.0) * 2.0);
        float hilo = smoothstep(0.55, 1.0, sin(vUv.y * 17.0 + x * 1.3));
        float borde = 1.0 - abs(vUv.y - 0.5) * 2.0;
        float puntas = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.7, 1.0, vUv.x));
        vec3 c = mix(uD, uL, clamp(veta * borde + hilo * 0.5, 0.0, 1.0));
        gl_FragColor = vec4(c, clamp((0.35 + 0.65 * veta + hilo * 0.3) * smoothstep(0.0, 0.5, borde) * puntas * uOp, 0.0, 1.0));
      }`,
  });
}
// hélice cónica (estrecha abajo, ancha arriba)
function ribbonGeo(r0, r1, h, turns, thick, phase) {
  const N = 72, pos = new Float32Array((N + 1) * 6), uv = new Float32Array((N + 1) * 4), idx = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = phase + u * turns * TAU, r = r0 + (r1 - r0) * Math.pow(u, 0.8), y = u * h, t = thick * (0.35 + Math.sin(u * Math.PI));
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    pos.set([x, y - t, z, x * 1.04, y + t, z * 1.04], i * 6);
    uv.set([u, 0, u, 1], i * 4);
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

export class StormDetail {
  constructor(W, H) {
    this.W = W; this.H = H; this.t = 0;
    this.group = new THREE.Group();
    this.geos = []; this.mats = [];
    const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false; this.geos.push(geo); this.mats.push(mat); this.group.add(m); return m; };
    // corrientes de arena (doradas) y de energía (azules, trenzadas al revés)
    this.sand = []; this.energy = [];
    for (let i = 0; i < 6; i++) this.sand.push(add(ribbonGeo(W * (0.05 + 0.02 * (i % 3)), W * (0.36 + 0.07 * (i % 3)), H * (0.75 + 0.1 * (i % 3)), 1.35, 0.09 + 0.05 * (i % 2), (i / 6) * TAU), streamMat(0x7a4a18, 0xffd680, 5 + i * 0.4), 7));
    for (let i = 0; i < 5; i++) this.energy.push(add(ribbonGeo(W * 0.07, W * (0.42 + 0.07 * (i % 2)), H * (0.95 + 0.12 * (i % 2)), -1.15, 0.17, (i / 5) * TAU), streamMat(0x0a3ac8, 0x9ae4ff, 7 + i * 0.5), 8));
    // remolino marcado en el suelo (brazos en espiral que se cierran hacia el centro)
    this.floorMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uOp: { value: 0 }, uF: { value: 0 } }, vertexShader: VS,
      fragmentShader: `uniform float uT; uniform float uOp; uniform float uF; varying vec2 vUv;
        void main(){
          vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
          float brazo = smoothstep(0.2, 0.95, sin(a * 4.0 + r * 13.0 + uT * 7.0));
          float m = smoothstep(1.0, 0.7, r) * smoothstep(0.05, 0.3, r);
          vec3 c = mix(vec3(0.42, 0.25, 0.08), vec3(0.95, 0.72, 0.36), brazo);
          c = mix(c, mix(vec3(0.05, 0.2, 0.7), vec3(0.5, 0.85, 1.0), brazo), uF * smoothstep(0.75, 0.2, r));
          float onda = uF * smoothstep(0.09, 0.0, abs(r - fract(uT * 1.1))) * (1.0 - fract(uT * 1.1));
          c = mix(c, vec3(0.45, 0.8, 1.0), onda);
          gl_FragColor = vec4(c, clamp((0.2 + brazo * 0.55) * m * uOp + onda * uOp, 0.0, 1.0));
        }`,
    });
    this.floor = add(new THREE.PlaneGeometry(W * 2.3, W * 2.3).rotateX(-Math.PI / 2), this.floorMat, 3);
    this.floor.position.y = 0.09;
    // columna de energía del corazón (solo fusionado)
    this.coreMat = new THREE.MeshBasicMaterial({ color: 0x1f7cff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.core = add(new THREE.CylinderGeometry(W * 0.09, W * 0.04, H * 1.25, 20, 1, true).translate(0, H * 0.62, 0), this.coreMat, 9);
    // partículas: granos succionados, bocanadas de polvo y chispas azules
    const cloud = (N, size, color, additive) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      const mat = new THREE.PointsMaterial({ map: dot(), color, size, transparent: true, opacity: 0, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
      const p = new THREE.Points(geo, mat); p.renderOrder = 6; p.frustumCulled = false;
      const s = Array.from({ length: N }, () => ({ a: rnd(0, TAU), u: Math.random(), h: Math.random(), v: rnd(0.6, 1.5) }));
      this.geos.push(geo); this.mats.push(mat); this.group.add(p);
      return { p, mat, s };
    };
    this.suck = cloud(340, 0.2, 0x9a6a2c, false);
    // bocanadas de arena: jirones que giran y se apilan (volumen de verdad, sin discos lisos)
    this.puffs = new Nube(150, { c0: 0x8a5e30, c1: 0xd6a862, c2: 0xf0d49a, op: 0, maxPx: 360 });
    this.puffS = Array.from({ length: 150 }, () => ({ a: rnd(0, TAU), u: Math.random(), h: Math.random(), v: rnd(0.6, 1.5) }));
    this.puffs.points.renderOrder = 6; this.geos.push(this.puffs.geo); this.mats.push(this.puffs.mat); this.group.add(this.puffs.points);
    this.sparks = cloud(220, 0.24, 0x7ad4ff, true);
    // grava menuda arrancada del suelo (piedrecillas irregulares, nunca bloques)
    const rg = guijarro(2), rm = new THREE.MeshStandardMaterial({ color: 0x8a6238, roughness: 0.95 });
    this.rocks = new THREE.InstancedMesh(rg, rm, 70); this.rocks.frustumCulled = false;
    this.rockS = Array.from({ length: 70 }, () => ({ a: rnd(0, TAU), r: rnd(0.14, 0.55), h: Math.random() ** 1.7, s: rnd(0.025, 0.075), v: rnd(0.6, 1.4) }));
    this.geos.push(rg); this.mats.push(rm); this.group.add(this.rocks);
    this._o = new THREE.Object3D();
  }
  // tormenta del CLON: su polvo, sus vetas, sus granos, su remolino de suelo y su grava, en azul
  azular() {
    const P = this.puffs.mat.uniforms; P.c0.value.setHex(0x12358f); P.c1.value.setHex(0x3a86f0); P.c2.value.setHex(0xa8d8ff);
    for (const m of this.sand) { m.material.uniforms.uD.value.setHex(0x0e2c80); m.material.uniforms.uL.value.setHex(0x8accff); }
    this.suck.mat.color.setHex(0x2a5cc8);
    this.rocks.material.color.setHex(0x33548c);
    this.floorMat.fragmentShader = this.floorMat.fragmentShader.replace('vec3(0.42, 0.25, 0.08), vec3(0.95, 0.72, 0.36)', 'vec3(0.04, 0.12, 0.45), vec3(0.3, 0.62, 0.98)');
    this.floorMat.needsUpdate = true;
  }
  // g: formación 0→1 · f: disipación 1→0 · fusion: 0 normal, 1 azul y dorado
  update(dt, g, f, fusion) {
    this.t += dt;
    const t = this.t, W = this.W, H = this.H, spread = 1 - f, o = this._o;
    this.group.scale.set(1 + 0.2 * fusion, 1 + 0.35 * fusion, 1 + 0.2 * fusion); // fusionado: más alto y ancho (solo a la vista)
    const stream = (list, k, spin) => list.forEach((m, i) => {
      const u = m.material.uniforms, up = Math.max(0, Math.min(1, g * 1.8 - i * 0.14)); // van brotando una tras otra
      u.uT.value = t; u.uOp.value = up * f * k;
      m.visible = u.uOp.value > 0.01;
      m.rotation.y -= dt * spin * (1 + i * 0.09);
      const wide = (0.55 + 0.45 * up) * (1 + spread * 0.9) * (1 + 0.06 * Math.sin(t * 5 + i * 2));
      m.scale.set(wide, (0.25 + 0.75 * up) * (1 + spread * 0.35), wide);
      m.position.y = spread * 1.4;
    });
    stream(this.sand, 0.42, 4.2); // vetas de viento dentro de la arena, no cintas sólidas
    stream(this.energy, fusion * (this.conAzul ? 0.55 : 1), -5.6); // con el VFX azul del clon, las bandas lisas pasan a segundo plano
    this.floorMat.uniforms.uT.value = t; this.floorMat.uniforms.uOp.value = g * f; this.floorMat.uniforms.uF.value = fusion;
    this.coreMat.opacity = 0.38 * fusion * g * f * (0.85 + 0.15 * Math.sin(t * 19));
    this.core.visible = !this.conAzul && this.coreMat.opacity > 0.01; // en el ataque combinado, sin columna recta this.core.rotation.y += dt * 7; this.core.scale.set(1 + spread, g, 1 + spread);
    const pts = (C, step) => { const P = C.p.geometry.attributes.position; C.s.forEach((s, i) => step(s, i, P)); P.needsUpdate = true; };
    pts(this.suck, (s, i, P) => { // nacen lejos, caen en espiral hacia el centro y suben
      s.u += dt * 0.55 * s.v; if (s.u > 1) { s.u -= 1; s.a = rnd(0, TAU); }
      s.a += dt * (1.2 + s.u * 6);
      const R = W * (1.15 - 1.05 * s.u), y = 0.08 + Math.pow(s.u, 4) * H * 0.55;
      P.setXYZ(i, Math.cos(s.a) * R, y, Math.sin(s.a) * R);
    });
    this.suck.mat.opacity = 0.95 * g * f;
    this.puffS.forEach((s, i) => {
      s.h += dt * 0.26 * s.v; if (s.h > 1) { s.h -= 1; s.a = rnd(0, TAU); }
      s.a += dt * (2.6 - 1.2 * s.u) * s.v;
      // embudo orgánico: estrecho y revuelto abajo, abierto arriba, con lóbulos que respiran
      const R = W * (0.1 + 0.3 * s.h + 0.24 * s.u) * (1 + 0.18 * Math.sin(s.a * 3 + t * 2 + s.h * 6)) * (1 + spread);
      this.puffs.put(i, Math.cos(s.a) * R, s.h * H * g + 0.3 + spread * 1.6, Math.sin(s.a) * R * 0.85, (1.1 + 1.8 * s.h) * (0.7 + 0.6 * s.u) * (0.4 + 0.6 * g), 0.08 + 0.84 * s.h, s.a * 0.6 + s.u * 6);
    });
    this.puffs.flush();
    this.puffs.opacity = 0.82 * g * f;
    pts(this.sparks, (s, i, P) => {
      s.h += dt * 0.7 * s.v; if (s.h > 1) s.h -= 1;
      s.a -= dt * 4.5 * s.v;
      const R = W * (0.1 + 0.5 * s.h * (0.5 + s.u)) * (1 + spread * 0.6);
      P.setXYZ(i, Math.cos(s.a) * R, s.h * H * 1.15 + spread, Math.sin(s.a) * R);
    });
    this.sparks.mat.opacity = fusion * g * f; this.sparks.p.visible = fusion > 0.01;
    this.rockS.forEach((s, i) => {
      s.a += dt * (3.4 - s.r * 2.5) * s.v; s.h += dt * 0.12 * s.v; if (s.h > 1) s.h -= 1;
      const R = W * s.r * (0.6 + 0.4 * s.h) * (1 + spread * 1.4), k = s.s * g * f;
      o.position.set(Math.cos(s.a) * R, 0.2 + s.h * H * 0.8 * g - spread * spread * 1.5, Math.sin(s.a) * R);
      o.rotation.set(t * s.v * 3, s.a, t * 2);
      o.scale.setScalar(Math.max(0.001, k));
      o.updateMatrix();
      this.rocks.setMatrixAt(i, o.matrix);
    });
    this.rocks.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.rocks.dispose(); for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); }
}
