// MINA de Rockslide (el huevo del mundo): bocamina en la pared sureste y galerías bajo la montaña. Se explora con el
// DRON del juego (dron.js) como acompañante. Paredes, suelo y obstáculos salen de un mismo plano (ZONAS y OBJETOS), así
// las colisiones coinciden con lo que se ve. Las luces del mundo no saben de paredes: la mina usa su propio sombreado.
import * as THREE from 'three';
import { terrainH } from './terrain.js';
import { ui } from './ui.js';
import { Audio3D as audio } from './audio.js';
import { damp, dampAngle, clamp, smoothstep } from './utils.js';
import { Interior, brillo } from './interiores.js';
import { BOCA, construirEntrada, colisionesEntrada } from './mina_entrada.js';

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
const PUERTA_W = 44.7; // puerta de piedra antes de la cámara del huevo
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
  // la boca (BOCA) mira al oeste, hacia el valle
  constructor(scene) {
    super();
    const fx = -1, fz = 0;
    this.ex = BOCA.x; this.ez = BOCA.z; this.fx = fx; this.fz = fz;
    this.ey = BOCA.y;
    this.base = this.ey - 40;
    this.d = { x: -fx, z: -fz };
    this.l = { x: -fz, z: fx };
    this.dronPos = new THREE.Vector3();
    this.luces = null;
    this.construir(scene);
    this.fuera = construirEntrada(scene);
  }
  punto(u, w, h = 0) { return new THREE.Vector3(this.ex + this.l.x * u + this.d.x * w, this.base + h, this.ez + this.l.z * u + this.d.z * w); }
  enMina(u, w, h = 0) { return this.punto(u, w, suelo(w) + h); }
  local(x, z) { const dx = x - this.ex, dz = z - this.ez; return { u: dx * this.l.x + dz * this.l.z, w: dx * this.d.x + dz * this.d.z }; }
  medalla() {
    const p = this.enMina(ALTAR[0], ALTAR[1], 1.45), q = this.puerta().pos;
    const gx = q.x - 7.7, gz = q.z; // los guardianes vigilan FUERA, al pie de los escalones: nunca tras la reja
    return { x: p.x, y: p.y, z: p.z, kind: 'medal', secret: 'mina', solid: true, interior: true, guardAt: { x: gx, y: terrainH(gx, gz) + 1.5, z: gz } };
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
    this.construirPuerta(mat);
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

  /* ------------------------------- bocamina (mina_entrada.js) ------------------------------- */
  colisiones(K) {
    this.colReja = colisionesEntrada(K); this.rejaY = [this.colReja.y0, this.colReja.y1];
    // PASO LIBRE de la bocamina: la entrada ya tiene sus colisiones exactas. Sin esta reserva, la red automática
    // (solidos_forma.js) convertía los escalones, la plataforma y el arco en muros atravesados en el paso
    for (let p = -7; p <= 6.2; p += 1.2) (K.libre || (K.libre = [])).push({ x: this.ex + p, z: this.ez, r: 2.1 });
  }

  /* ------------------------------- puerta de la cámara: solo la abre la luz del dron ------------------------------- */
  construirPuerta(mat) {
    const geo = new THREE.BoxGeometry(4.1, 3.5, 0.5, 4, 4, 1).toNonIndexed(), v = geo.attributes.position;
    const col = [], c = new THREE.Color();
    for (let i = 0; i < v.count; i++) { c.set(0x8c8698).multiplyScalar(1 + ruido(v.getX(i) * 3, v.getY(i) * 3, 1) * 0.5); col.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const hoja = this.hoja = new THREE.Mesh(geo, mat);
    hoja.position.copy(this.enMina(8, PUERTA_W, 1.7)); hoja.rotation.y = Math.atan2(this.d.x, this.d.z);
    this.hojaY = hoja.position.y; this.grupo.add(hoja);
    const runa = this.runa = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0x3a3050, fog: false }));
    runa.position.set(0, 0, -0.29); hoja.add(runa);
    this.cristalPos = this.enMina(8, PUERTA_W - 0.5, 3.0);
    const gema = this.gema = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), new THREE.MeshBasicMaterial({ color: 0x5a4a80, fog: false }));
    gema.position.copy(this.cristalPos); gema.scale.y = 1.6; this.grupo.add(gema);
    this.gemaLuz = brillo(0xbfa6ff, 1.4); this.gemaLuz.position.copy(this.cristalPos); this.grupo.add(this.gemaLuz);
    const haz = this.haz = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.05, 1, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    haz.visible = false; this.grupo.add(haz);
    this.cerrarPuerta();
  }
  cerrarPuerta() {
    this.abierta = false; this.enfoque = 0; this.subida = 0;
    this.hoja.position.y = this.hojaY; this.hoja.visible = true; this.haz.visible = false;
    this.gema.visible = this.gemaLuz.visible = true;
    this.runa.material.color.set(0x3a3050); this.gema.material.color.set(0x5a4a80); this.gemaLuz.material.opacity = 0.25;
  }
  ante(P) { const { u, w } = this.local(P.pos.x, P.pos.z); return u > 6 && u < 10 && w > 40.5 && w < PUERTA_W; }

  /* ------------------------------- jugar ------------------------------- */
  inicio() { return { pos: this.enMina(0, 1.2), facing: Math.atan2(this.d.x, this.d.z) }; }
  puerta() { return { pos: new THREE.Vector3(this.ex - 1.3, this.ey + 0.03, this.ez), facing: Math.atan2(this.fx, this.fz) }; }
  dentroDe(x, z, y, P) {
    const { u, w } = this.local(x, z), m = P.R + 0.12;
    return altoEn(u - m, w - m) > 0 && altoEn(u + m, w - m) > 0 && altoEn(u - m, w + m) > 0 && altoEn(u + m, w + m) > 0 && w >= 0.4;
  }
  ajustar(x, z) { return { x, z }; }
  solidos(x, z, P) {
    const { u, w } = this.local(x, z), y = this.base + suelo(w), out = [{ top: y, bot: y - 2 }];
    for (const [, pu, pw, a, b, alto] of OBJETOS) if (Math.abs(u - pu) < a + P.R && Math.abs(w - pw) < b + P.R) { const s = this.base + suelo(pw); out.push({ top: s + alto, bot: s - 1 }); }
    if (!this.abierta && Math.abs(u - 8) < 2 + P.R && Math.abs(w - PUERTA_W) < 0.25 + P.R) { const s = this.base + suelo(PUERTA_W); out.push({ top: s + 3.5, bot: s - 1 }); }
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
      if (!h || rel > h - 0.3 || rel < 0.3 || (!this.abierta && u > 5.8 && u < 10.2 && w > PUERTA_W - 0.45 && w < PUERTA_W + 0.45)) break;
      out.set(x, y, z);
    }
    return out;
  }
  entrar(game) {
    if (game.dron.active) game.dron.dock();
    this.luces = { hemi: game.world.hemi.intensity, sun: game.world.sun.intensity };
    super.entrar(game);
    this.dronPos.copy(game.player.pos); this.dronPos.y += 2.2;
    this.camPos = null; this.altoHeroe = 0; this.dronRel = null; this.dronYaw = null;
    game.dron.acompanar(this.dronPos);
    audio.cueva(true); audio.duck(true);
    this.gotaT = 1;
  }
  ocultar(game) {
    super.ocultar(game);
    if (!this.luces) return;
    game.world.hemi.intensity = this.luces.hemi; game.world.sun.intensity = this.luces.sun; this.luces = null;
    game.dron.guardar();
    audio.cueva(false); audio.duck(false);
  }
  // cámara al hombro que respeta las paredes, dron acompañante y oscuridad según se avanza
  camara(game, dt) {
    if (!this.dentro) return;
    const P = game.player, ch = game.chase, paso = dt || 0.016;
    ui.setOverlay('dust', 0);
    audio.stopBeds(); // ni viento ni rocas aquí dentro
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
    // DRON: siempre en la vertical del héroe, por encima de las orejas y de lo que lleve a la espalda (así nunca le tapa la
    // cara ni el cuerpo desde ningún lado). La altura se guarda respecto al héroe: al saltar sube con él sin quedarse atrás.
    const fx = Math.sin(P.facing), fz = Math.cos(P.facing);
    if (!this.altoHeroe) { // se mide una vez: punto más alto del modelo tal como va equipado
      P.model.root.updateWorldMatrix(true, true);
      const top = new THREE.Box3().setFromObject(P.model.root).max.y - P.pos.y;
      this.altoHeroe = clamp(Number.isFinite(top) ? top : P.H, P.H, P.H * 1.55);
    }
    const enfocaYa = this.enfoque > 0 && this.enfoque < 2.4;
    if (enfocaYa) { // vuela hacia el cristal
      const m = this.enMina(8, PUERTA_W - 1.7, 2.6);
      this.dronPos.set(damp(this.dronPos.x, m.x, 7, paso), damp(this.dronPos.y, m.y, 7, paso), damp(this.dronPos.z, m.z, 7, paso));
      this.dronRel = this.dronPos.clone().sub(P.pos);
    } else {
      const alto = this.altoHeroe + 0.42 + Math.sin(this.t * 2.4) * 0.035;
      const r = this.dronRel || (this.dronRel = new THREE.Vector3(0, alto, 0));
      r.set(damp(r.x, 0, 8, paso), damp(r.y, alto, 8, paso), damp(r.z, 0, 8, paso));
      this.dronPos.copy(P.pos).add(r);
      const l = this.local(this.dronPos.x, this.dronPos.z), h = altoEn(l.u, l.w); // nunca se mete en el techo
      if (h) this.dronPos.y = Math.min(this.dronPos.y, this.base + suelo(l.w) + h - 0.22);
    }
    if (this.dronYaw == null) this.dronYaw = P.facing;
    this.dronYaw += Math.atan2(Math.sin(P.facing - this.dronYaw), Math.cos(P.facing - this.dronYaw)) * Math.min(1, paso * 7); // gira sin tirones
    game.dron.seguir(this.dronPos, this.dronYaw, this.t);
    game.dron.obj.scale.setScalar(1.15 * clamp((this.camPos.distanceTo(this.dronPos) - 0.6) / 3.8, 0.55, 1)); // si la cámara queda cerca, no le tapa la vista
    if (game.guia && game.guia.x) game.guia.x.root.visible = false; // la guía no atraviesa la roca: aquí guía el dron
    this.uni.uDron.value.copy(this.dronPos);
    this.uni.uDir.value.set(fx, -0.35, fz).normalize();
    const enfocando = this.enfoque > 0 && this.enfoque < 2.4 && this.dronPos.distanceTo(this.enMina(8, PUERTA_W - 1.7, 2.6)) < 0.8;
    this.haz.visible = enfocando;
    if (enfocando) {
      const v = this.cristalPos.clone().sub(this.dronPos), l = v.length();
      this.haz.position.copy(this.dronPos).addScaledVector(v, 0.5);
      this.haz.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); this.haz.scale.set(1, l, 1);
      this.uni.uDir.value.copy(v);
    }
  }
  animar(dt, game) {
    const P = game.player, abierta = !!game.guard && game.guard.cleared;
    this.fuera.animar(this.t, abierta, dt);
    if (this.colReja) { const [a, z] = this.rejaY; this.colReja.y0 = abierta ? a - 60 : a; this.colReja.y1 = abierta ? a - 59 : z; }
    if (!this.dentro) { // se entra andando por el túnel
      if (abierta && !game.boss && game.state === 'playing' && this.puede(P) && P.pos.x > this.ex + 3.6 && P.pos.x < this.ex + 6.2 && Math.abs(P.pos.z - this.ez) < 1.8 && P.pos.y < this.ey + 2) this.meter(game);
      return;
    }
    if (this.local(P.pos.x, P.pos.z).w < 0.75) { this.salir(game); return; } // y se sale andando hacia la luz
    this.gotaT -= dt;
    if (this.gotaT <= 0) { this.gotaT = 0.8 + Math.random() * 2.8; audio.gota(); }
    if (this.enfoque > 0 && !this.abierta) { // el cristal se carga con la luz del dron y la puerta sube
      this.enfoque += dt;
      const k = clamp((this.enfoque - 0.8) / 1.6, 0, 1);
      this.gema.material.color.setRGB(0.1 + 0.9 * k, 0.07 + 0.85 * k, 0.22 + 0.78 * k);
      this.gemaLuz.material.opacity = 0.25 + 0.75 * k; this.runa.material.color.copy(this.gema.material.color);
      if (this.enfoque > 2.4) {
        if (!this.subida) { audio.success(); audio.noiseBurst(1.6, 120, 0.5, 'lowpass'); ui.banner('good', '💎 ¡El cristal responde a la luz!', 'La puerta de la cámara se abre'); }
        this.subida += dt;
        this.hoja.position.y = this.hojaY + Math.min(1, this.subida / 1.6) * 3.6;
        if (this.subida > 1.6) { this.abierta = true; this.hoja.visible = this.gema.visible = this.gemaLuz.visible = false; }
      }
    }
    this.uni.uT.value = this.t;
    this.aro.material.opacity = 0.55 + 0.2 * Math.sin(this.t * 2.2);
    this.destellos.forEach((s, i) => {
      const a = this.t * 0.5 + i * 2.4, r = 0.7 + (i % 5) * 0.28, h = 0.6 + ((this.t * 0.25 + i * 0.37) % 2.6);
      s.position.copy(this.enMina(ALTAR[0] + Math.cos(a) * r, ALTAR[1] + Math.sin(a) * r, h));
    });
  }
  cercaPuerta(P) { return P.pos.x > this.ex - 2.5 && P.pos.x < this.ex + 1 && Math.abs(P.pos.z - this.ez) < 2.2 && Math.abs(P.pos.y - this.ey) < 2; }
  salidaCerca(P) { return this.local(P.pos.x, P.pos.z).w < 2.8; }
  meter(game) {
    this.entrar(game);
    ui.banner('find', '⛏️ La mina de Petrávora', 'Tu dron te ilumina · explora las galerías y busca el huevo');
  }
  reset(game) { super.reset(game); this.cerrarPuerta(); audio.cueva(false); }
  interact(game) {
    const P = game.player;
    if (this.dentro) {
      if (this.salidaCerca(P)) this.salir(game);
      else if (!this.abierta && !this.enfoque && this.ante(P)) { this.enfoque = 0.001; audio.tip(); }
      return true;
    }
    if (!this.cercaPuerta(P)) return false;
    if (!this.libre(game)) { game.noriaAviso('🛡️ Vence a los guardianes para que se levante la reja'); return true; }
    if (!this.puede(P)) return false;
    this.meter(game); // al pulsar el botón se entra (además de poder entrar andando por el túnel)
    return true;
  }
  prompt(game, KEY) {
    const P = game.player;
    if (this.dentro) {
      if (this.salidaCerca(P)) return `${KEY('E', '🚪')} Salir de la mina`;
      if (!this.abierta && !this.enfoque && this.ante(P)) return `${KEY('E', '🔦')} Iluminar el cristal con el dron`;
      return null;
    }
    if (!this.cercaPuerta(P)) return null;
    return this.libre(game) ? `${KEY('E', '⛏️')} Entra en la mina` : '🔒 Reja cerrada · vence a los guardianes';
  }
}
