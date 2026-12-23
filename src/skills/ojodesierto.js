/*
   OJO DEL DESIERTO — sello de arena dorada invocado bajo el Feneco.
   El sello copia la altura del terreno (núcleo, anillos que giran cada uno a su ritmo y borde con el radio real), con una
   segunda capa de runas flotando encima, núcleo de energía, arena volumétrica en espiral y una columna de arena que sube.
   estallar(): onda expansiva con relieve que recorre el terreno, frente de arena y piedrecillas.
*/
import * as THREE from 'three';
import { Nube, guijarro } from './nube.js';
import { glowSprite } from '../blobfx.js';

const SEG = 22;
const MOTES = 70;
const JIRONES = 150;
const ARENA = { c0: 0xffe6a8, c1: 0xdc9c3e, c2: 0x8a5a22 };

const VS = 'varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FS = `uniform float uT; uniform float uHot; uniform float uA; varying vec2 vP;
  float ring(float r, float c, float w){ return smoothstep(w, 0.0, abs(r - c)); }
  float teeth(float a, float n, float spin, float fill){ return step(1.0 - fill, fract((a / 6.2831853 + spin) * n)); }
  void main(){
    float r = length(vP); if (r > 1.0) discard;
    float a = atan(vP.y, vP.x), t = uT * (1.0 + uHot * 2.2);
    float v = ring(r, 0.975, 0.025);                                    // borde: radio del impacto
    v += ring(r, 0.90, 0.018) * teeth(a, 36.0, t * 0.05, 0.55);
    v += ring(r, 0.70, 0.030) * teeth(a, 14.0, -t * 0.09, 0.70);
    v += ring(r, 0.66, 0.008);
    v += ring(r, 0.47, 0.022) * teeth(a, 9.0, t * 0.16, 0.45);
    // ojo central: dos arcos que forman el párpado y la pupila
    float lid = 0.17 * (1.0 - pow(min(1.0, abs(vP.x) / 0.36), 2.0));
    v += smoothstep(0.022, 0.0, abs(abs(vP.y) - lid)) * step(abs(vP.x), 0.36);
    v += smoothstep(0.085, 0.05, r);
    v += 0.5 * smoothstep(0.34, 0.0, r);                                // resplandor del núcleo
    // radios que giran y arena que corre por dentro
    v += 0.22 * ring(r, 0.80, 0.09) * pow(abs(sin(a * 8.0 + t * 1.3)), 12.0);
    float grano = fract(sin(dot(floor(vec2(a * 40.0 + t * 6.0, r * 46.0 - t * 3.0)), vec2(12.9898, 78.233))) * 43758.5453);
    v += 0.28 * step(0.90, grano) * smoothstep(0.2, 0.9, r);
    float base = 0.22 + uHot * 0.18;
    float linea = clamp(v, 0.0, 1.0);
    vec3 oro = mix(vec3(0.92, 0.52, 0.02), vec3(1.0, 0.80, 0.10), clamp(uHot + 0.2 * sin(t * 4.0), 0.0, 1.0));
    vec3 col = mix(vec3(0.42, 0.20, 0.02), oro, linea);          // fondo ámbar oscuro y trazos dorados: se lee sobre arena clara
    float pulse = 1.0 + uHot * 0.35 * sin(uT * 26.0);
    gl_FragColor = vec4(col + uHot * 0.35 * linea, clamp((linea * 0.95 + base) * pulse, 0.0, 1.0) * uA);
  }`;

export class OjoDesierto {
  // floorAt(x, z): altura del suelo bajo el sello
  constructor(scene, R, floorAt) {
    this.scene = scene; this.R = R; this.floorAt = floorAt;
    this.group = new THREE.Group();
    this.hot = 0; this.t = 0; this.fade = 0;
    this.at = new THREE.Vector3();
    this.geo = new THREE.PlaneGeometry(R * 2, R * 2, SEG, SEG);
    this.geo.rotateX(-Math.PI / 2);
    this.uni = { uT: { value: 0 }, uHot: { value: 0 }, uA: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
    this.seal = new THREE.Mesh(this.geo, this.mat);
    this.seal.renderOrder = 5; this.seal.frustumCulled = false;
    // segunda capa: el mismo dibujo, más pequeño, suspendido y girando al revés (profundidad)
    this.uni2 = { uT: { value: 0 }, uHot: { value: 1 }, uA: { value: 0 } };
    this.mat2 = new THREE.ShaderMaterial({ uniforms: this.uni2, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.runas = new THREE.Mesh(this.geo, this.mat2);
    this.runas.renderOrder = 6; this.runas.frustumCulled = false;
    // núcleo de energía
    this.halo = glowSprite(0xffa318); this.nucleo = glowSprite(0xfff2c8);
    this.halo.visible = this.nucleo.visible = true;
    // arena volumétrica: brazos en espiral sobre el sello y columna ascendente en el centro
    this.nube = new Nube(JIRONES, { ...ARENA, op: 0.6 });
    this.jirones = Array.from({ length: JIRONES }, (_, i) => ({ brazo: i % 5, f: Math.random(), s: 0.7 + Math.random() * 0.6, rot: Math.random() * 6.3, col: i < 36 }));
    // arena que orbita y sube
    this.moteGeo = new THREE.BufferGeometry();
    this.motePos = new Float32Array(MOTES * 3);
    this.moteGeo.setAttribute('position', new THREE.BufferAttribute(this.motePos, 3));
    this.moteMat = new THREE.PointsMaterial({ color: 0xffb21a, size: 0.22, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.motes = new THREE.Points(this.moteGeo, this.moteMat);
    this.motes.frustumCulled = false;
    this.seeds = Array.from({ length: MOTES }, (_, i) => ({ a: (i / MOTES) * Math.PI * 2 * 7, r: 0.2 + Math.random() * 0.82, h: Math.random(), s: 0.6 + Math.random() }));
    this.group.add(this.seal, this.runas, this.halo, this.nucleo, this.nube.points, this.motes);
    scene.add(this.group);
    this.fitted = null;
  }

  // copia la altura del terreno en la rejilla (solo cuando el sello se ha movido)
  fit(x, z) {
    if (this.fitted && Math.hypot(x - this.fitted.x, z - this.fitted.z) < 0.15) return;
    this.fitted = { x, z };
    const cy = this.floorAt(x, z), p = this.geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const h = this.floorAt(x + p.getX(i), z + p.getZ(i));
      p.setY(i, (Math.abs(h - cy) > 2.5 ? cy : h) - cy + 0.14); // ni trepa por muros ni cae por barrancos
    }
    p.needsUpdate = true;
  }

  update(dt, x, z, hot) {
    this.t += dt;
    this.fade = Math.min(1, this.fade + dt * 2.2);
    this.hot += (hot - this.hot) * Math.min(1, dt * 14);
    this.fit(x, z);
    const y = this.floorAt(x, z), t = this.t, H = this.hot;
    this.at.set(x, y, z);
    this.group.position.copy(this.at);
    const abre = 1 - (1 - this.fade) ** 3; // el sello nace del centro y se abre
    this.seal.position.set(this.fitted.x - x, 0, this.fitted.z - z);
    this.seal.scale.set(abre, 1, abre);
    this.uni.uT.value = t; this.uni.uHot.value = H; this.uni.uA.value = this.fade;
    this.runas.position.set(this.fitted.x - x, 0.55 + 0.12 * Math.sin(t * 2.1) + H * 0.35, this.fitted.z - z);
    this.runas.scale.set(abre * 0.56, 1, abre * 0.56);
    this.runas.rotation.y = -t * (0.5 + H);
    this.uni2.uT.value = t * 1.4; this.uni2.uHot.value = H; this.uni2.uA.value = this.fade * (0.22 + H * 0.3);
    const late = 1 + 0.12 * Math.sin(t * 9);
    this.halo.position.y = this.nucleo.position.y = 0.8 + H * 0.4;
    this.halo.scale.setScalar((2.6 + H * 2.4) * late * abre); this.nucleo.scale.setScalar((0.8 + H * 0.9) * late * abre);
    this.halo.material.opacity = (0.45 + H * 0.4) * this.fade; this.nucleo.material.opacity = 0.9 * this.fade;
    this.jirones.forEach((j, i) => {
      const u = (j.f + t * (j.col ? 0.55 : 0.22) * j.s) % 1;
      if (j.col) { // columna: sube girando y se abre arriba
        const a = u * 9 + j.brazo * 1.26 + t * 2.4, r = 0.25 + u * u * 1.1;
        this.nube.put(i, Math.cos(a) * r, 0.2 + u * (2.6 + H * 1.8), Math.sin(a) * r, (0.55 + u * 0.8) * abre, 0.08 + u * 0.88, j.rot + t);
      } else { // brazos en espiral que se cierran hacia el centro, pegados al terreno
        const r = this.R * (1 - u) * 0.96 * abre + 0.3, a = j.brazo / 5 * Math.PI * 2 + u * 3.4 + t * (0.9 + H * 2);
        const px = Math.cos(a) * r, pz = Math.sin(a) * r, h = this.floorAt(x + px, z + pz) - y;
        this.nube.put(i, px, (Math.abs(h) > 2.5 ? 0 : h) + 0.25 + u * 0.5 + H * 0.3 * Math.sin(a * 3), pz, (0.7 + 0.9 * Math.sin(u * Math.PI)) * j.s, 0.1 + u * 0.8, j.rot + t * 1.3);
      }
    });
    this.nube.flush();
    this.moteMat.opacity = 0.9 * this.fade;
    this.moteMat.size = 0.2 + this.hot * 0.14;
    const spin = this.t * (1.1 + this.hot * 3);
    this.seeds.forEach((s, i) => {
      const a = s.a + spin * s.s, up = (s.h + this.t * 0.35 * s.s) % 1, r = this.R * s.r * (1 - this.hot * 0.45 * up);
      this.motePos[i * 3] = Math.cos(a) * r;
      this.motePos[i * 3 + 1] = 0.2 + up * (1.4 + this.hot * 2);
      this.motePos[i * 3 + 2] = Math.sin(a) * r;
    });
    this.moteGeo.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.group);
    for (const d of [this.geo, this.mat, this.mat2, this.moteGeo, this.moteMat, this.halo.material, this.nucleo.material, this.nube]) d.dispose();
  }
}

/* ESTALLIDO: onda con relieve que corre por el terreno desde el núcleo (cresta que se levanta y deja la arena
   chamuscada en el centro), frente de arena volumétrica y piedrecillas. Vive por su cuenta en `vfx`. */
export function estallar(vfx, c, R, floorAt) {
  const DUR = 1.5, N = 96, ancho = R * 2.3;
  const geo = new THREE.PlaneGeometry(ancho, ancho, N, N); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, alto = (x, z) => { const h = floorAt(c.x + x, c.z + z) - c.y; return Math.abs(h) > 2.5 ? 0 : h; };
  for (let i = 0; i < p.count; i++) p.setY(i, alto(p.getX(i), p.getZ(i)) + 0.12);
  const uni = { uU: { value: 0 }, uA: { value: 1 }, uR: { value: R }, uT: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float uU; uniform float uR; uniform float uT; varying vec2 vP; varying float vCresta;
      void main(){ vec3 q = position; vP = q.xz / uR; float r = length(vP), a = atan(vP.y, vP.x);
        float d = (r - uU + 0.025 * sin(a * 7.0 + uT * 8.0)) / 0.11;
        vCresta = exp(-d * d);
        q.y += vCresta * (1.0 - uU * 0.6) * (0.55 + 0.14 * sin(a * 9.0 - uT * 9.0) + 0.08 * sin(a * 17.0 + uT * 5.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); }`,
    fragmentShader: `uniform float uU; uniform float uA; uniform float uT; varying vec2 vP; varying float vCresta;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ float r = length(vP); if (r > 1.08) discard;
        float g = h(floor(vP * 90.0));
        float cola = smoothstep(uU - 0.45, uU, r) * step(r, uU);
        float mancha = smoothstep(0.42, 0.1, r + (g - 0.5) * 0.14);
        vec3 col = mix(vec3(0.62, 0.38, 0.12), vec3(1.0, 0.86, 0.5), clamp(vCresta + g * 0.3, 0.0, 1.0));
        col = mix(col, vec3(0.26, 0.15, 0.05), mancha * (1.0 - vCresta));
        float al = max(vCresta * (0.75 + g * 0.35), max(cola * 0.4 * (0.5 + g), mancha * 0.55));
        gl_FragColor = vec4(col, al * uA); }`,
  });
  const onda = new THREE.Mesh(geo, mat); onda.position.copy(c); onda.frustumCulled = false; onda.renderOrder = 6;
  const nube = new Nube(380, { ...ARENA, op: 0.8 });
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 230; i++) { // frente de arena: sale en anillo y frena
    const a = (i / 230) * Math.PI * 2 + rnd(-0.05, 0.05), v = R * rnd(1.9, 2.9);
    nube.emit(c.x + Math.cos(a) * 0.6, c.y + rnd(0.1, 0.5), c.z + Math.sin(a) * 0.6, Math.cos(a) * v, rnd(0.6, 3.2), Math.sin(a) * v, rnd(0.7, 1.3), 0.6, rnd(1.6, 2.8));
  }
  for (let i = 0; i < 100; i++) { // surtidor central
    const a = rnd(0, Math.PI * 2), v = rnd(0.4, 3.2);
    nube.emit(c.x, c.y + 0.3, c.z, Math.cos(a) * v, rnd(3, 11), Math.sin(a) * v, rnd(0.8, 1.4), 0.8, rnd(1.6, 2.6));
  }
  const NP = 40, piedras = new THREE.InstancedMesh(guijarro(3), new THREE.MeshStandardMaterial({ color: 0x9a7448, roughness: 0.95 }), NP), o = new THREE.Object3D();
  const P = Array.from({ length: NP }, () => ({ a: rnd(0, Math.PI * 2), v: rnd(3, R * 1.3), up: rnd(3, 8), s: rnd(0.07, 0.2), w: rnd(4, 12) }));
  piedras.frustumCulled = false;
  const g = new THREE.Group(); g.add(onda, nube.points, piedras);
  let libre = false;
  g.userData.alMorir = () => { if (libre) return; libre = true; geo.dispose(); mat.dispose(); nube.dispose(); piedras.geometry.dispose(); piedras.material.dispose(); };
  g.userData.temp = true;
  vfx.add(g, DUR, (it, dt) => {
    const t = it.t, k = Math.min(1, t / 0.6);
    uni.uT.value = t; uni.uU.value = 1 - (1 - k) * (1 - k); uni.uA.value = 1 - Math.max(0, (t - 0.75) / (DUR - 0.75));
    nube.update(dt || 1 / 60, { grav: 4, drag: 2.4 });
    P.forEach((q, i) => {
      const air = Math.min(t, q.up / 9), y = Math.max(0.05, q.up * t - 9 * t * t), r = 0.6 + q.v * air;
      o.position.set(c.x + Math.cos(q.a) * r, c.y + y, c.z + Math.sin(q.a) * r);
      o.rotation.set(air * q.w, air * q.w * 0.7, 0); o.scale.setScalar(q.s * (1 - Math.max(0, Math.min(1, (t - 1) / 0.45))) + 1e-4); o.updateMatrix();
      piedras.setMatrixAt(i, o.matrix);
    });
    piedras.instanceMatrix.needsUpdate = true;
  });
}

/* POLVO DE ARENA: remolino bajo que levantan las orejas al despegar y al posarse (arena clara, no humo) */
export function polvo(vfx, c, n = 40, fuerza = 1) {
  const nube = new Nube(n, { ...ARENA, op: 0.65 }), g = new THREE.Group();
  g.add(nube.points);
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd(-0.2, 0.2), v = rnd(1.5, 4.5) * fuerza;
    nube.emit(c.x + Math.cos(a) * 0.4, c.y + rnd(0.05, 0.3), c.z + Math.sin(a) * 0.4, Math.cos(a) * v, rnd(0.2, 1.8), Math.sin(a) * v, rnd(0.6, 1.1), 0.35, rnd(0.9, 1.6) * fuerza);
  }
  let libre = false;
  g.userData.alMorir = () => { if (!libre) { libre = true; nube.dispose(); } };
  g.userData.temp = true;
  vfx.add(g, 1.15, (it, dt) => nube.update(dt || 1 / 60, { grav: 1.5, drag: 2.6 }));
}
