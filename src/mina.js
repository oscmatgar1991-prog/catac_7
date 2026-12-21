// MINA de Rockslide (el huevo del mundo): bocamina en la pared sureste y galerías bajo la montaña. Se explora con el
// DRON del juego (dron.js) como acompañante. Paredes, suelo y obstáculos salen de un mismo plano (ZONAS y OBJETOS), así
// las colisiones coinciden con lo que se ve. Las luces del mundo no saben de paredes: la mina usa su propio sombreado.
import * as THREE from 'three';
import { terrainH } from './terrain.js';
import { ui } from './ui.js';
import { Audio3D as audio } from './audio.js';
import { damp, dampAngle, clamp, smoothstep } from './utils.js';
import { Interior, brillo } from './interiores.js';

// zonas transitables en metros: [u0, u1, w0, w1, alto del techo]  (u = lateral, w = hacia el fondo)
const ZONAS = [
  [-2, 2, 0, 12, 3.6],                                                           // bocamina
  [-6, 6, 12, 20, 4.8],                                                          // sala de las vagonetas
  [-16, -6, 14, 18, 3.4], [-16, -12, 18, 30, 3.4], [-19, -10, 30, 37, 4.4],      // galería oeste y veta de cristales
  [-12, -2, 24, 27, 3.2],                                                        // atajo que vuelve a la galería principal
  [6, 15, 14, 17, 3.4], [12, 15, 6, 14, 3.4],                                    // galería este, sin salida
  [-2, 2, 20, 33, 3.4], [-2, 10, 30, 34, 3.4], [6, 10, 34, 45, 3.4],             // galería principal
  [1, 15, 45, 58, 6.4],                                                          // cámara del huevo
];
const ALTAR = [8, 53];
// obstáculos sólidos: [tipo, u, w, medio ancho, medio fondo, alto]
const OBJETOS = [
  ['carro', -4.2, 15, 0.7, 1.0, 1.15], ['carro', 13.5, 8, 0.7, 1.0, 1.15], ['roca', 4.8, 18.6, 1.0, 1.0, 1.1],
  ['roca', -15.1, 29, 0.8, 0.8, 0.9], ['mineral', 5, 13.2, 0.8, 0.7, 0.6], ['mineral', -17.8, 35.6, 1.0, 1.1, 0.8],
  ['derrumbe', 0, 22.5, 2.0, 0.45, 0.7],                                          // hay que saltarlo
  ['roca', 9.2, 39, 0.7, 0.7, 1.0], ['roca', 13, 7, 1.0, 0.9, 1.6],
  ['pilar', 4, 48.5, 0.6, 0.6, 6.4], ['pilar', 12, 48.5, 0.6, 0.6, 6.4], ['pilar', 3.2, 55.5, 0.6, 0.6, 6.4], ['pilar', 12.8, 55.5, 0.6, 0.6, 6.4],
  ['altar', ALTAR[0], ALTAR[1], 0.65, 0.65, 0.9],
];
// vigas de entibado: [u, w, medio ancho del paso, eje ('w' = el paso va hacia el fondo)]
const MARCOS = [[0, 2.5, 2, 'w'], [0, 7, 2, 'w'], [0, 11.6, 2, 'w'], [0, 27, 2, 'w'], [8, 37, 2, 'w'], [8, 42, 2, 'w'], [-14, 22, 2, 'w'], [-14, 27, 2, 'w'],
  [-9, 16, 2, 'u'], [-13, 16, 2, 'u'], [9, 15.5, 1.5, 'u'], [4, 32, 2, 'u']];
// vetas de cristales: [u, w, alto, color]
const CRISTALES = [[-18.4, 33, 1.2, 0x4fd8ff], [-12, 36.4, 0.8, 0x9a6bff], [14.5, 10, 1.0, 0x58ffa8], [5.6, 19.4, 2.2, 0x4fd8ff], [2, 57.4, 1.4, 0xffc94a], [14.2, 56.5, 1.1, 0x9a6bff]];
const BAJADA = 4.5; // el suelo desciende desde la boca hasta el fondo
const suelo = (w) => -BAJADA * smoothstep(8, 45, w);
const altoEn = (u, w) => { let h = 0; for (const z of ZONAS) if (u >= z[0] && u < z[1] && w >= z[2] && w < z[3]) h = Math.max(h, z[4]); return h; }; // 0 = roca

const VERT = `
attribute vec3 color; varying vec3 vC; varying vec3 vP;
void main() { vC = color; vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const FRAG = `
uniform vec3 uDron, uDir, uBoca, uFondo, uEgg;
uniform vec3 uGemas[6]; uniform vec3 uTinte[6]; uniform float uT;
varying vec3 vC; varying vec3 vP;
void main() {
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
  float w = dot(vP - uBoca, uFondo);
  vec3 luz = vec3(0.012, 0.014, 0.022) + vec3(1.0, 0.95, 0.85) * (1.1 * (1.0 - smoothstep(0.0, 14.0, w)));
  vec3 d = uDron - vP; float l = length(d); vec3 L = d / max(l, 0.001);
  float haz = mix(0.3, 1.0, smoothstep(0.45, 0.95, dot(-L, uDir)));
  float alc = 1.0 - smoothstep(1.0, 11.0, l);
  luz += vec3(1.0, 0.93, 0.76) * (1.5 * alc * sqrt(alc) * haz * (0.25 + 0.75 * abs(dot(n, L))) * smoothstep(1.0, 9.0, w));
  for (int i = 0; i < 6; i++) { float g = 1.0 - smoothstep(0.0, 4.5, distance(uGemas[i], vP)); luz += uTinte[i] * g * g * 0.9; }
  float e = 1.0 - smoothstep(0.0, 9.0, distance(uEgg, vP));
  luz += vec3(0.45, 0.6, 1.0) * e * e * (0.9 + 0.15 * sin(uT * 2.0));
  gl_FragColor = vec4(vC * luz, 1.0);
  #include <colorspace_fragment>
}`;

const ruido = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s) - 0.5; };

export class Mina extends Interior {
  // (x, z) = boca de la mina en el mundo; (fx, fz) = hacia donde mira la boca (fuera)
  constructor(scene, { x, z, fx, fz }) {
    super();
    this.ex = x; this.ez = z; this.fx = fx; this.fz = fz;
    this.ey = terrainH(x, z);
    this.base = this.ey - 40;
    this.d = { x: -fx, z: -fz };
    this.l = { x: -fz, z: fx };
    this.dronPos = new THREE.Vector3();
    this.luces = null;
    this.construir(scene);
    this.construirFuera(scene);
  }
  punto(u, w, h = 0) { return new THREE.Vector3(this.ex + this.l.x * u + this.d.x * w, this.base + h, this.ez + this.l.z * u + this.d.z * w); }
  enMina(u, w, h = 0) { return this.punto(u, w, suelo(w) + h); }
  local(x, z) { const dx = x - this.ex, dz = z - this.ez; return { u: dx * this.l.x + dz * this.l.z, w: dx * this.d.x + dz * this.d.z }; }
  medalla() {
    const p = this.enMina(ALTAR[0], ALTAR[1], 1.45), q = this.puerta().pos;
    return { x: p.x, y: p.y, z: p.z, kind: 'medal', secret: 'mina', solid: true, interior: true, guardAt: { x: q.x, y: q.y + 1.5, z: q.z } };
  }

  /* ------------------------------- interior ------------------------------- */
  construir(scene) {
    const g = this.grupo = new THREE.Group(); g.visible = false; scene.add(g);
    const uni = this.uni = {
      uDron: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, -1, 0) }, uBoca: { value: this.punto(0, 0) },
      uFondo: { value: new THREE.Vector3(this.d.x, 0, this.d.z) }, uEgg: { value: this.enMina(ALTAR[0], ALTAR[1], 1.6) },
      uGemas: { value: CRISTALES.map(([u, w, h]) => this.enMina(u, w, h)) }, uTinte: { value: CRISTALES.map((c) => new THREE.Color(c[3])) }, uT: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const pos = [], col = [];
    const color = new THREE.Color();
    // un vértice en coordenadas de mina; la roca se ondula igual en las caras que lo comparten (sin rendijas)
    const vert = (u, w, h, c, rugoso) => {
      let du = 0, dw = 0, dh = 0;
      if (rugoso && h > 0.05) { du = ruido(u, h, w) * 0.3; dw = ruido(w, u, h) * 0.3; dh = ruido(h, w, u) * 0.25; }
      const p = this.enMina(u + du, w + dw, h + dh);
      pos.push(p.x, p.y, p.z);
      color.set(c).multiplyScalar(1 + ruido(u * 1.7, h * 2.3, w * 1.3) * (rugoso ? 0.45 : 0.25));
      col.push(color.r, color.g, color.b);
    };
    const cara = (a, b, c, d, tono, rugoso = true) => { for (const q of [a, b, c, a, c, d]) vert(q[0], q[1], q[2], tono, rugoso); };
    const ROCA = 0x8d7c6c, ROCA2 = 0x736356, TIERRA = 0x6b5440, TECHO = 0x5d5049;
    const paso = (u0, w0, u1, w1, h0, h1) => { // pared entre dos puntos del suelo, de la altura h0 a la h1
      const n = Math.max(1, Math.round((h1 - h0) / 0.9));
      for (let i = 0; i < n; i++) {
        const a = h0 + ((h1 - h0) * i) / n, b = h0 + ((h1 - h0) * (i + 1)) / n;
        cara([u0, w0, a], [u1, w1, a], [u1, w1, b], [u0, w0, b], i % 2 ? ROCA : ROCA2);
      }
    };
    for (let u = -20; u < 16; u++) for (let w = 0; w < 58; w++) {
      const h = altoEn(u, w); if (!h) continue;
      cara([u, w, 0], [u + 1, w, 0], [u + 1, w + 1, 0], [u, w + 1, 0], TIERRA, false);
      cara([u, w, h], [u, w + 1, h], [u + 1, w + 1, h], [u + 1, w, h], TECHO);
      for (const [nu, nw, a0, b0, a1, b1] of [[u - 1, w, u, w, u, w + 1], [u + 1, w, u + 1, w + 1, u + 1, w], [u, w - 1, u + 1, w, u, w], [u, w + 1, u, w + 1, u + 1, w + 1]]) {
        if (nw < 0) continue; // la boca queda abierta a la luz del día
        const nh = altoEn(nu, nw);
        if (nh < h) paso(a0, b0, a1, b1, nh, h);
      }
    }
    // cajas y bultos (vigas, raíles, vagonetas, rocas): misma luz que la roca
    const caja = (u, w, h, a, b, alto, tono) => { // centro (u, w), base h, medio ancho a, medio fondo b
      const p = [[u - a, w - b], [u + a, w - b], [u + a, w + b], [u - a, w + b]];
      for (let i = 0; i < 4; i++) { const [q, r] = [p[i], p[(i + 1) % 4]]; cara([q[0], q[1], h], [r[0], r[1], h], [r[0], r[1], h + alto], [q[0], q[1], h + alto], tono, false); }
      cara([...p[0], h + alto], [...p[1], h + alto], [...p[2], h + alto], [...p[3], h + alto], tono, false);
    };
    const bulto = (u, w, a, b, alto, tono) => { // roca facetada que llena su caja de colisión
      const geo = new THREE.DodecahedronGeometry(1, 0).toNonIndexed(), v = geo.attributes.position;
      for (let i = 0; i < v.count; i++) vert(u + (v.getX(i) / 0.95) * a, w + (v.getZ(i) / 0.95) * b, Math.max(0, alto * 0.42 + (v.getY(i) / 0.95) * alto * 0.62), tono, false);
      geo.dispose();
    };
    const MADERA = 0x8a5a2e, HIERRO = 0x565a63;
    for (const [u, w, a, eje] of MARCOS) {
      const e = 0.16, alto = 3.0;
      if (eje === 'w') { for (const s of [-1, 1]) caja(u + s * (a - e), w, 0, e, e, alto, MADERA); caja(u, w, alto - 0.05, a, 0.2, 0.3, MADERA); }
      else { for (const s of [-1, 1]) caja(u, w + s * (a - e), 0, e, e, alto, MADERA); caja(u, w, alto - 0.05, 0.2, a, 0.3, MADERA); }
    }
    const via = (u0, w0, u1, w1) => { // dos raíles y sus traviesas
      const largo = Math.hypot(u1 - u0, w1 - w0), enW = Math.abs(w1 - w0) > Math.abs(u1 - u0), n = Math.ceil(largo / 0.7);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, u = u0 + (u1 - u0) * t, w = w0 + (w1 - w0) * t;
        caja(u, w, 0.01, enW ? 0.65 : 0.12, enW ? 0.12 : 0.65, 0.04, 0x5a3c22);
        for (const s of [-0.42, 0.42]) caja(u + (enW ? s : 0), w + (enW ? 0 : s), 0.04, enW ? 0.035 : largo / n / 2, enW ? largo / n / 2 : 0.035, 0.06, HIERRO);
      }
    };
    via(0, 0, 0, 16); via(0, 16, -14, 16); via(-14, 16, -14, 33); via(0, 16, 0, 32); via(0, 32, 8, 32); via(8, 32, 8, 46);
    for (const [tipo, u, w, a, b, alto] of OBJETOS) {
      if (tipo === 'carro') {
        caja(u, w, 0.35, a, b, alto - 0.35, 0x6d4a35);
        for (const s of [-1, 1]) for (const t of [-0.6, 0.6]) caja(u + s * (a - 0.1), w + t * b, 0.02, 0.1, 0.22, 0.4, HIERRO);
        bulto(u, w, a * 0.8, b * 0.8, alto + 0.2, 0x4a4038);
      } else if (tipo === 'derrumbe') { for (let k = -1.5; k <= 1.5; k++) bulto(u + k, w, 0.55, b, alto, ROCA2); caja(u, w, 0.3, a, 0.12, 0.16, MADERA); }
      else if (tipo === 'pilar') { caja(u, w, 0, a * 0.8, b * 0.8, alto, ROCA); for (const h of [0, alto - 0.5]) caja(u, w, h, a, b, 0.5, ROCA2); }
      else if (tipo === 'altar') { caja(u, w, 0, a, b, 0.3, ROCA2); caja(u, w, 0.3, a * 0.65, b * 0.65, alto - 0.45, 0x9a94a8); caja(u, w, alto - 0.15, a * 0.85, b * 0.85, 0.15, 0xc8a24a); }
      else { bulto(u, w, a, b, alto, tipo === 'mineral' ? 0x4a4650 : ROCA); if (tipo === 'mineral') for (let k = 0; k < 5; k++) bulto(u + ruido(u, k, w) * a, w + ruido(w, k, u) * b, 0.16, 0.16, alto + 0.12, 0xd9a93c); }
    }
    // cascotes pegados a las paredes (decorado bajo, sin estorbar)
    for (let u = -19; u < 15; u++) for (let w = 3; w < 57; w++) {
      if (!altoEn(u, w) || ruido(u, 3, w) < 0.3) continue;
      const lado = !altoEn(u - 1, w) ? [0.2, 0.5] : !altoEn(u + 1, w) ? [0.8, 0.5] : null;
      if (lado) bulto(u + lado[0], w + lado[1], 0.22, 0.28, 0.2, ROCA2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.add(new THREE.Mesh(geo, mat));
    // cristales, faroles de la boca y brillo de la cámara del huevo
    const gemaGeo = new THREE.OctahedronGeometry(1, 0);
    CRISTALES.forEach(([u, w, h, c], i) => {
      const m = new THREE.MeshBasicMaterial({ color: c, fog: false });
      for (let k = 0; k < 6; k++) {
        const e = new THREE.Mesh(gemaGeo, m), p = this.enMina(u + ruido(i, k, 1) * 0.9, w + ruido(k, i, 2) * 0.9, h + ruido(i, 2, k) * 0.7);
        e.position.copy(p); e.scale.set(0.07, 0.2 + Math.abs(ruido(k, 5, i)) * 0.35, 0.07); e.rotation.set(ruido(k, i, 3) * 1.6, k, ruido(i, k, 4) * 1.6); g.add(e);
      }
      const halo = brillo(c, 1.8); halo.position.copy(this.enMina(u, w, h)); halo.material.opacity = 0.45; g.add(halo);
    });
    const aro = this.aro = brillo(0x7fa4ff, 3); aro.position.copy(this.enMina(ALTAR[0], ALTAR[1], 1.5)); g.add(aro);
    this.destellos = [];
    for (let i = 0; i < 14; i++) { const s = brillo(i % 3 ? 0x9ec0ff : 0xffe6a0, 0.16); g.add(s); this.destellos.push(s); }
    const boca = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.6), new THREE.MeshBasicMaterial({ color: 0xdfe6ee, fog: false, side: THREE.DoubleSide }));
    boca.position.copy(this.punto(0, -0.05, 1.8)); boca.rotation.y = Math.atan2(this.d.x, this.d.z); g.add(boca);
  }

  /* ------------------------------- bocamina ------------------------------- */
  construirFuera(scene) {
    const F = new THREE.Group(); F.position.set(this.ex, this.ey, this.ez); F.rotation.y = Math.atan2(this.fx, this.fz); scene.add(F);
    // en coordenadas del grupo: +z = hacia el valle, x = ancho
    const mats = {};
    const mat = (c) => mats[c] || (mats[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true }));
    const pieza = (geo, c, x, y, z) => { const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; F.add(m); return m; };
    const caja = (w, h, d, c, x, y, z) => pieza(new THREE.BoxGeometry(w, h, d), c, x, y, z);
    const hueco = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0), new THREE.MeshBasicMaterial({ color: 0x07050a })); hueco.position.set(0, 1.5, 0); F.add(hueco);
    for (const s of [-1, 1]) caja(0.4, 3.2, 0.5, 0x7a4a26, s * 1.6, 1.4, 0.3);
    caja(4.0, 0.45, 0.6, 0x7a4a26, 0, 3.15, 0.3);
    caja(1.7, 0.6, 0.12, 0x9c7a48, 0, 3.7, 0.45);
    for (const s of [-1, 1]) caja(0.18, 1.3, 0.3, 0x5a3a20, s * 1.2, 2.6, 0.35).rotation.z = s * 0.75;
    // arco de peñascos que funde la entrada con la ladera
    const roca = new THREE.DodecahedronGeometry(1, 0);
    let n = 0;
    for (const [x, y, z, r] of [[-3.0, 0.6, -0.5, 1.5], [-2.9, 2.4, -0.9, 1.3], [-2.2, 3.9, -1.2, 1.4], [-0.5, 4.5, -1.3, 1.5], [1.2, 4.4, -1.2, 1.4], [2.5, 3.6, -1.0, 1.3], [3.0, 2.0, -0.8, 1.4], [3.1, 0.4, -0.4, 1.5],
      [-4.4, 0.3, -0.6, 1.2], [4.4, 0.4, -0.7, 1.3], [0, 4.0, -2.6, 2.4], [-2.2, 2.0, -2.6, 2.2], [2.3, 2.0, -2.6, 2.2], [-2.5, 0.1, 1.1, 0.5], [2.7, 0.1, 1.4, 0.4]]) {
      const m = pieza(roca, n % 2 ? 0x6b6c76 : 0x5c5d66, x, y, z); m.scale.set(r, r * 0.85, r * 0.9); m.rotation.set(n, n * 2.3, n * 0.7); n++;
    }
    // raíles que salen de la boca y faroles
    for (let z = 0.3; z < 4.6; z += 0.6) { const y = terrainH(this.ex + this.fx * z, this.ez + this.fz * z) - this.ey; caja(1.3, 0.07, 0.22, 0x5a3c22, 0, y + 0.05, z); for (const s of [-0.42, 0.42]) caja(0.07, 0.07, 0.62, 0x565a63, s, y + 0.11, z); }
    for (const s of [-1, 1]) { const f = brillo(0xffb24a, 1.3); f.position.set(s * 1.55, 2.5, 0.75); F.add(f); }
  }
  // cajas sólidas de la bocamina en el mundo (postes, peñascos y el fondo del hueco)
  colisiones(K) {
    const lado = { x: this.fz, z: -this.fx };
    const solido = (x, z, a, b, alto) => { // x = ancho, z = hacia el valle, como en el grupo
      const cx = this.ex + lado.x * x + this.fx * z, cz = this.ez + lado.z * x + this.fz * z, r = Math.hypot(a, b);
      const s = K.solid(cx - r, cx + r, this.ey - 2, this.ey + alto, cz - r, cz + r, 'static');
      s.rect = { cx, cz, fx: this.fx, fz: this.fz, a, b }; s.noMantle = true;
    };
    for (const s of [-1, 1]) { solido(s * 3.1, -0.4, 1.35, 1.2, 4.6); solido(s * 1.6, 0.3, 0.2, 0.25, 3.3); }
    solido(0, -1.3, 1.8, 1.2, 5.0);
  }

  /* ------------------------------- jugar ------------------------------- */
  inicio() { return { pos: this.enMina(0, 1.2), facing: Math.atan2(this.d.x, this.d.z) }; }
  puerta() { const x = this.ex + this.fx * 2.2, z = this.ez + this.fz * 2.2; return { pos: new THREE.Vector3(x, terrainH(x, z), z), facing: Math.atan2(this.fx, this.fz) }; }
  dentroDe(x, z, y, P) {
    const { u, w } = this.local(x, z), m = P.R + 0.12;
    return altoEn(u - m, w - m) > 0 && altoEn(u + m, w - m) > 0 && altoEn(u - m, w + m) > 0 && altoEn(u + m, w + m) > 0 && w >= 0.4;
  }
  ajustar(x, z) { return { x, z }; }
  solidos(x, z, P) {
    const { u, w } = this.local(x, z), y = this.base + suelo(w), out = [{ top: y, bot: y - 2 }];
    for (const [, pu, pw, a, b, alto] of OBJETOS) if (Math.abs(u - pu) < a + P.R && Math.abs(w - pw) < b + P.R) { const s = this.base + suelo(pw); out.push({ top: s + alto, bot: s - 1 }); }
    return out;
  }
  yawCamara() { return Math.atan2(this.fx, this.fz); }
  // punto más lejano de la recta a→b que sigue dentro de la galería (ni pared, ni techo, ni suelo)
  hasta(a, b, margen, out) {
    out.copy(a);
    for (let i = 1; i <= 24; i++) {
      const t = i / 24, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
      const { u, w } = this.local(x, z), m = margen;
      const h = w < 0.15 ? 0 : Math.min(altoEn(u - m, w - m), altoEn(u + m, w - m), altoEn(u - m, w + m), altoEn(u + m, w + m));
      const rel = y - this.base - suelo(w);
      if (!h || rel > h - 0.3 || rel < 0.3) break;
      out.set(x, y, z);
    }
    return out;
  }
  entrar(game) {
    if (game.dron.active) game.dron.dock();
    this.luces = { hemi: game.world.hemi.intensity, sun: game.world.sun.intensity };
    super.entrar(game);
    this.dronPos.copy(game.player.pos); this.dronPos.y += 2.2;
    this.camPos = null;
    game.dron.acompanar(this.dronPos);
  }
  ocultar(game) {
    super.ocultar(game);
    if (!this.luces) return;
    game.world.hemi.intensity = this.luces.hemi; game.world.sun.intensity = this.luces.sun; this.luces = null;
    game.dron.guardar();
  }
  // cámara al hombro que respeta las paredes, dron acompañante y oscuridad según se avanza
  camara(game, dt) {
    if (!this.dentro) return;
    const P = game.player, ch = game.chase, paso = dt || 0.016;
    ui.setOverlay('dust', 0);
    const { w } = this.local(P.pos.x, P.pos.z), k = smoothstep(1, 12, w);
    game.world.hemi.intensity = this.luces.hemi * (1 - 0.86 * k);
    game.world.sun.intensity = this.luces.sun * (1 - k);
    const moviendo = this.ant && Math.hypot(P.pos.x - this.ant.x, P.pos.z - this.ant.z) > paso * 0.8;
    (this.ant || (this.ant = new THREE.Vector3())).copy(P.pos);
    if (moviendo && (ch.manualT || 9) > 1.0) { // se coloca detrás al girar, sin darse la vuelta si el héroe camina hacia la cámara
      const atras = P.facing + Math.PI, dif = Math.atan2(Math.sin(atras - ch.yaw), Math.cos(atras - ch.yaw));
      if (Math.abs(dif) < 2.3) ch.yaw += dif * Math.min(1, paso * 2.2);
    }
    const ojo = new THREE.Vector3(P.pos.x, P.pos.y + Math.min(1.6, P.H * 0.85), P.pos.z);
    const pitch = clamp(ch.pitch, 0.05, 0.75), cp = Math.cos(pitch);
    const quiero = new THREE.Vector3(Math.sin(ch.yaw) * cp, Math.sin(pitch), Math.cos(ch.yaw) * cp).multiplyScalar(4.6).add(ojo);
    const libre = this.hasta(ojo, quiero, 0.35, new THREE.Vector3());
    if (libre.distanceTo(ojo) < 1.6) libre.y = Math.min(ojo.y + 1.1, libre.y + 1.1); // pegado a una pared: mira desde arriba
    if (!this.camPos) this.camPos = libre.clone();
    else this.camPos.set(damp(this.camPos.x, libre.x, 12, paso), damp(this.camPos.y, libre.y, 12, paso), damp(this.camPos.z, libre.z, 12, paso));
    game.camera.position.copy(this.camPos);
    game.camera.lookAt(ojo.x, ojo.y - 0.1, ojo.z);
    // DRON: por delante y por encima del hombro; nunca atraviesa la roca
    const fx = Math.sin(P.facing), fz = Math.cos(P.facing);
    const cab = new THREE.Vector3(P.pos.x, P.pos.y + P.H * 0.9, P.pos.z);
    const meta = new THREE.Vector3(P.pos.x + fx * 1.1 + fz * 0.7, P.pos.y + P.H + 0.55 + Math.sin(this.t * 2.4) * 0.07, P.pos.z + fz * 1.1 - fx * 0.7);
    this.hasta(cab, meta, 0.3, meta);
    this.dronPos.set(damp(this.dronPos.x, meta.x, 7, paso), damp(this.dronPos.y, meta.y, 7, paso), damp(this.dronPos.z, meta.z, 7, paso));
    this.hasta(cab, this.dronPos, 0.3, meta); this.dronPos.copy(meta); // si al girar una esquina queda detrás de la roca, vuelve al héroe
    game.dron.seguir(this.dronPos, P.facing, this.t);
    if (game.guia && game.guia.x) game.guia.x.root.visible = false; // la guía no atraviesa la roca: aquí guía el dron
    this.uni.uDron.value.copy(this.dronPos);
    this.uni.uDir.value.set(fx, -0.35, fz).normalize();
  }
  animar(dt) {
    if (!this.dentro) return;
    this.uni.uT.value = this.t;
    this.aro.material.opacity = 0.55 + 0.2 * Math.sin(this.t * 2.2);
    this.destellos.forEach((s, i) => {
      const a = this.t * 0.5 + i * 2.4, r = 0.7 + (i % 5) * 0.28, h = 0.6 + ((this.t * 0.25 + i * 0.37) % 2.6);
      s.position.copy(this.enMina(ALTAR[0] + Math.cos(a) * r, ALTAR[1] + Math.sin(a) * r, h));
    });
  }
  cercaPuerta(P) { const s = this.puerta().pos; return Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 2.4 && Math.abs(P.pos.y - s.y) < 2; }
  salidaCerca(P) { return this.local(P.pos.x, P.pos.z).w < 2.8; }
  interact(game) {
    const P = game.player;
    if (this.dentro) { if (this.salidaCerca(P)) this.salir(game); return true; }
    if (!this.cercaPuerta(P) || !this.puede(P)) return false;
    if (!this.libre(game)) { game.noriaAviso('🛡️ Vence antes a los guardianes para entrar en la mina'); return true; }
    this.entrar(game);
    audio.tip();
    ui.banner('find', '⛏️ La mina de Pedregal', 'Tu dron te ilumina · explora las galerías y busca el huevo');
    return true;
  }
  prompt(game, KEY) {
    const P = game.player;
    if (this.dentro) return this.salidaCerca(P) ? `${KEY('E', '🚪')} Salir de la mina` : null;
    if (!this.cercaPuerta(P)) return null;
    return this.libre(game) ? `${KEY('E', '⛏️')} Entrar en la mina con el dron` : '🔒 Mina · vence a los guardianes';
  }
}
