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
import { construirArte } from './mina_arte.js';
import { VueloDron } from './mina_dron.js';
import { propModel } from './props.js';

// zonas transitables en metros: [u0, u1, w0, w1, alto del techo]  (u = lateral, w = hacia el fondo)
const ZONAS = [
  [-2, 2, 0, 12, 4.0],                                                           // bocamina
  [-6, 6, 12, 20, 5.2],                                                          // sala de las vagonetas
  [-16, -6, 14, 18, 3.8], [-16, -12, 18, 30, 3.8], [-19, -10, 30, 37, 4.8],      // galería oeste y veta de cristales
  [-12, -2, 24, 27, 3.6],                                                        // atajo que vuelve a la galería principal
  [6, 15, 14, 17, 3.8], [12, 15, 6, 14, 3.8],                                    // galería este, sin salida
  [-2, 2, 20, 33, 4.2], [-2, 10, 30, 34, 4.2], [6, 10, 34, 45, 4.2],             // galería principal
  [-4, -2, 5, 9, 3.2], [2, 4, 25, 29, 3.4], [-4, -2, 29, 33, 3.6],               // ensanches y galerías cegadas:
  [10, 13, 36, 41, 3.9], [4, 6, 38, 42, 3.4], [-22, -19, 31, 35, 3.3], [15, 18, 8, 11, 3.0], // rompen el pasillo
  [-1, 17, 45, 62, 8.2],                                                         // gran cámara del huevo (siempre la última)
];
const ALTAR = [8, 53];
// obstáculos sólidos: [tipo, u, w, medio ancho, medio fondo, alto]
const OBJETOS = [
  ['carro', -4.2, 15, 0.7, 1.0, 1.15], ['carro', 13.5, 8, 0.7, 1.0, 1.15], ['roca', 4.8, 18.6, 1.0, 1.0, 1.1],
  ['roca', -15.1, 29, 0.8, 0.8, 0.9], ['mineral', 5, 13.2, 0.8, 0.7, 0.6], ['mineral', -17.8, 35.6, 1.0, 1.1, 0.8],
  ['derrumbe', -0.95, 22.5, 1.05, 0.45, 0.7],                                     // parcial: se pasa andando por la derecha
  ['roca', 11.6, 39.4, 0.8, 0.8, 1.2], ['roca', 13, 7, 1.0, 0.9, 1.6], ['mineral', -21, 33, 0.7, 0.8, 0.7], ['mineral', 16.8, 9.5, 0.6, 0.7, 0.6],
  ['roca', 0.3, 60.2, 1.1, 1.0, 1.5], ['mineral', 15.6, 59.8, 0.9, 1.0, 0.8], ['roca', 16, 47, 0.8, 0.9, 1.0],
  ['pilar', 3.4, 48.8, 0.6, 0.6, 8.2], ['pilar', 12.6, 48.8, 0.6, 0.6, 8.2], ['pilar', 2.4, 56.8, 0.7, 0.7, 8.2], ['pilar', 13.6, 56.8, 0.7, 0.7, 8.2],
  ['altar', ALTAR[0], ALTAR[1], 0.65, 0.65, 0.9],
];
// vigas de entibado: [u, w, medio ancho del paso, eje ('w' = el paso va hacia el fondo)]
const MARCOS = [[0, 2.5, 2, 'w'], [0, 7, 2, 'w'], [0, 11.6, 2, 'w'], [0, 24.6, 2, 'w'], [0, 27.5, 2, 'w'], [8, 36, 2, 'w'], [8, 40, 2, 'w'], [8, 44.2, 2, 'w'], [-14, 22, 2, 'w'], [-14, 27, 2, 'w'],
  [-9, 16, 2, 'u'], [-13, 16, 2, 'u'], [9, 15.5, 1.5, 'u'], [4, 32, 2, 'u'], [-7, 25.5, 1.5, 'u'], [13.5, 11, 1.5, 'w']];
// vetas de cristales: [u, w, alto, color]
const CRISTALES = [[-18.4, 33, 1.2, 0x4fd8ff], [-12, 36.4, 0.8, 0x9a6bff], [-21.6, 34, 1.8, 0x4fd8ff], [14.5, 10, 1.0, 0x58ffa8], [17.5, 10.4, 1.4, 0x58ffa8],
  [5.6, 19.4, 2.2, 0x4fd8ff], [-5.7, 12.6, 1.6, 0x9a6bff], [-3.8, 7, 0.6, 0x4fd8ff], [3.8, 27, 1.5, 0x9a6bff], [-3.8, 31, 0.8, 0x58ffa8], [12.8, 38, 2.0, 0x4fd8ff],
  [-0.7, 46, 1.2, 0x9a6bff], [-0.7, 54, 3.4, 0x4fd8ff], [16.7, 52, 1.0, 0x9a6bff], [16.7, 60, 3.0, 0x4fd8ff], [2, 61.6, 1.6, 0xffc94a], [8, 61.7, 4.4, 0x9a6bff], [13, 61.6, 1.2, 0xffc94a]];
// lámparas industriales: [u, w, altura] (colgadas junto a los postes y las paredes, fuera del paso)
const LAMPARAS = [[1.45, 2.5, 3.0], [-1.45, 11.6, 3.0], [5.4, 15, 3.4], [-5.4, 19, 3.4], [-1.45, 24.6, 3.0], [1.45, 27.5, 3.0], [-9, 17.4, 2.9], [-13.3, 27, 2.9],
  [-16, 36, 3.2], [13.9, 14.6, 2.9], [4, 33.4, 3.0], [9.45, 36, 3.0], [6.55, 44.2, 3.0], [0.2, 50.5, 3.2], [15.8, 50.5, 3.2], [0.2, 58, 3.2], [15.8, 58, 3.2]];
// recorrido principal hasta el huevo (lo siguen el escaneo y las marcas del dron)
const RUTA = [[0, 0.5], [0, 18], [1.0, 21], [1.0, 24], [0, 26], [0, 32], [8, 32], [8, 44.7], [8, 50.6], [8, 53]];
const PUERTA_W = 44.7; // puerta de piedra antes de la cámara del huevo
const BAJADA = 4.5; // el suelo desciende desde la boca hasta el fondo
const suelo = (w) => -BAJADA * smoothstep(8, 45, w);
const altoEn = (u, w) => { let h = 0; for (const z of ZONAS) if (u >= z[0] && u < z[1] && w >= z[2] && w < z[3]) h = Math.max(h, z[4]); return h; }; // 0 = roca
const PLAN = { ZONAS, OBJETOS, MARCOS, CRISTALES, LAMPARAS, RUTA, ALTAR, PUERTA_W, altoEn, suelo };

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

  /* ------------------------------- interior (arte: mina_arte.js · vuelo del dron: mina_dron.js) ------------------------------- */
  construir(scene) {
    const g = this.grupo = new THREE.Group(); g.visible = false; scene.add(g);
    this.arte = construirArte(this, PLAN);
    this.uni = this.arte.uni;
    this.construirPuerta();
    this.vuelo = new VueloDron(this, PLAN);
    this.huevoPos = this.enMina(ALTAR[0], ALTAR[1], 1.45);
    // santuario: resplandor, columna de luz y destellos alrededor del huevo
    const aro = this.aro = brillo(0x9a7fff, 3); aro.position.copy(this.enMina(ALTAR[0], ALTAR[1], 1.5)); g.add(aro);
    const col = this.columna = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.7, 6.6, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    col.position.copy(this.enMina(ALTAR[0], ALTAR[1], 4.9)); g.add(col);
    this.destellos = [];
    for (let i = 0; i < 26; i++) { const s = brillo(i % 3 ? 0xb49cff : 0xffe6a0, 0.16); g.add(s); this.destellos.push(s); }
    const boca = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0xdfe6ee, fog: false, side: THREE.DoubleSide }));
    boca.position.copy(this.punto(0, -0.05, 2)); boca.rotation.y = Math.atan2(this.d.x, this.d.z); g.add(boca);
  }
  // el pedestal del huevo es el FANTASY_RING (se pone al entrar: para entonces los modelos ya están cargados)
  ponerAnillo() {
    if (this.anillo) return;
    const m = propModel('fantasy_ring');
    if (!m) return;
    m.traverse((o) => { if (o.isMesh) { const a = o.material = o.material.clone(); a.emissive = new THREE.Color(0xffffff); a.emissiveMap = a.map || null; a.emissiveIntensity = 0.55; o.castShadow = false; } });
    m.scale.setScalar(0.78); // 1,5 m de ancho y 0,78 de alto: el huevo flota justo encima de la boca del anillo
    m.position.copy(this.enMina(ALTAR[0], ALTAR[1], 0.03)); m.name = 'anillo_huevo';
    this.anillo = m; this.grupo.add(m);
  }

  /* ------------------------------- bocamina (mina_entrada.js) ------------------------------- */
  colisiones(K) {
    this.colReja = colisionesEntrada(K); this.rejaY = [this.colReja.y0, this.colReja.y1];
    // PASO LIBRE de la bocamina: la entrada ya tiene sus colisiones exactas. Sin esta reserva, la red automática
    // (solidos_forma.js) convertía los escalones, la plataforma y el arco en muros atravesados en el paso
    for (let p = -7; p <= 6.2; p += 1.2) (K.libre || (K.libre = [])).push({ x: this.ex + p, z: this.ez, r: 2.1 });
  }

  /* ------------------------------- puerta de la cámara: solo la abre la luz del dron ------------------------------- */
  construirPuerta() {
    const geo = new THREE.BoxGeometry(4.3, 4.4, 0.5, 6, 7, 1).toNonIndexed(), v = geo.attributes.position;
    const col = [], c = new THREE.Color();
    for (let i = 0; i < v.count; i++) { c.set(0x8c8698).multiplyScalar(1 + ruido(v.getX(i) * 3, v.getY(i) * 3, 1) * 0.5); col.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('horneada', new THREE.BufferAttribute(new Float32Array(v.count * 4).map((_, i) => (i % 4 === 3 ? 0 : [0.12, 0.1, 0.22][i % 4])), 4));
    geo.setAttribute('tipo', new THREE.BufferAttribute(new Float32Array(v.count), 1));
    const hoja = this.hoja = new THREE.Mesh(geo, this.arte.mat);
    hoja.position.copy(this.enMina(8, PUERTA_W, 2.15)); hoja.rotation.y = Math.atan2(this.d.x, this.d.z);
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
    if (!this.abierta && Math.abs(u - 8) < 2 + P.R && Math.abs(w - PUERTA_W) < 0.25 + P.R) { const s = this.base + suelo(PUERTA_W); out.push({ top: s + 4.4, bot: s - 1 }); }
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
    this.ponerAnillo();
    this.camPos = null; this.altoHeroe = 0; this.rev = 0; this.visto = false; this.localizado = false;
    this.vuelo.empezar(game.player); this.dronPos.copy(this.vuelo.pos);
    game.dron.acompanar(this.dronPos);
    audio.cueva(true); audio.duck(true);
    this.gotaT = 1;
  }
  ocultar(game) {
    super.ocultar(game);
    if (!this.luces) return;
    game.world.hemi.intensity = this.luces.hemi; game.world.sun.intensity = this.luces.sun; this.luces = null;
    game.dron.guardar();
    if (this.chip) this.chip.style.display = 'none';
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
    const aire = libre.distanceTo(ojo), junto = clamp((2.4 - aire) / 1.8, 0, 1);
    libre.y += junto * Math.max(0, ojo.y + 1.15 - libre.y); // pegado a una pared: sube un poco, sin ponerse en la coronilla
    if (!this.camPos) this.camPos = libre.clone();
    else this.camPos.set(damp(this.camPos.x, libre.x, 12, paso), damp(this.camPos.y, libre.y, 12, paso), damp(this.camPos.z, libre.z, 12, paso));
    game.camera.position.copy(this.camPos);
    this.mirada = damp(this.mirada ?? 0.45, 0.45 - 0.5 * junto, 6, paso);
    game.camera.lookAt(ojo.x, ojo.y + this.mirada, ojo.z);
    // DRON (mina_dron.js): vuela por encima del héroe, explora, esquiva y señala el camino
    const fx = Math.sin(P.facing), fz = Math.cos(P.facing);
    if (!this.altoHeroe) { // se mide una vez: punto más alto del modelo tal como va equipado
      P.model.root.updateWorldMatrix(true, true);
      const top = new THREE.Box3().setFromObject(P.model.root).max.y - P.pos.y;
      this.altoHeroe = clamp(Number.isFinite(top) ? top : P.H, P.H, P.H * 1.55);
    }
    const enfocaYa = this.enfoque > 0 && this.enfoque < 2.4;
    const huevo = this.huevoLibre(game);
    const V = this.vuelo;
    V.volar({ dt: Math.min(paso, 0.05), t: this.t, P, altoHeroe: this.altoHeroe, camara: this.camPos, cerrada: !this.abierta,
      foco: enfocaYa ? this.enMina(8, PUERTA_W - 1.7, 3.0) : null, huevo });
    this.dronPos.copy(V.pos);
    game.dron.seguir(this.dronPos, V.yaw, this.t, V.pitch, V.roll);
    game.dron.obj.scale.setScalar(1.3 * clamp((this.camPos.distanceTo(this.dronPos) - 0.6) / 3.8, 0.55, 1)); // si la cámara queda cerca, no le tapa la vista
    if (game.guia && game.guia.x) game.guia.x.root.visible = false; // la guía no atraviesa la roca: aquí guía el dron
    this.uni.uDron.value.copy(this.dronPos);
    this.uni.uDir.value.set(Math.sin(V.yaw), -0.35, Math.cos(V.yaw)).normalize();
    const enfocando = enfocaYa && this.dronPos.distanceTo(this.enMina(8, PUERTA_W - 1.7, 3.0)) < 0.8;
    this.haz.visible = enfocando;
    if (enfocando) {
      const v = this.cristalPos.clone().sub(this.dronPos), l = v.length();
      this.haz.position.copy(this.dronPos).addScaledVector(v, 0.5);
      this.haz.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); this.haz.scale.set(1, l, 1);
      this.uni.uDir.value.copy(v);
    }
    const ve = V.senalar({ dt: paso, t: this.t, P, uni: this.uni, huevo, cerrada: !this.abierta, pip: () => audio.tip() });
    if (ve && !this.localizado) { this.localizado = true; ui.banner('find', '📡 ¡Huevo localizado!', 'Tu dron lo señala con su luz: acércate a recogerlo'); }
    this.marcador(game, huevo);
    this.arte.animar(this.t, paso, P.pos, game.fx);
  }
  huevoLibre(game) {
    const it = game.levelRt && game.levelRt.items.find((i) => i.kind === 'medal' && i.secret === 'mina');
    return it && it.taken ? null : this.huevoPos;
  }
  // distancia al huevo, mientras no se haya recogido
  marcador(game, huevo) {
    if (!this.chip) {
      this.chip = document.createElement('div');
      this.chip.style.cssText = 'align-self:center;width:max-content;margin:4px auto 0;padding:5px 14px;border-radius:999px;background:rgba(6,14,26,.72);border:1px solid rgba(90,220,255,.55);color:#d8f6ff;font:600 12px/1 var(--f-label,system-ui);letter-spacing:.08em;pointer-events:none;white-space:nowrap';
      (document.getElementById('hud-center') || document.body).appendChild(this.chip);
    }
    const ver = !!huevo && game.state === 'playing';
    this.chip.style.display = ver ? 'block' : 'none';
    if (ver) { const txt = '📡 SEÑAL DEL HUEVO · ' + Math.round(game.player.pos.distanceTo(huevo)) + ' m'; if (this.chip.textContent !== txt) this.chip.textContent = txt; }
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
        this.hoja.position.y = this.hojaY + Math.min(1, this.subida / 1.6) * 4.5;
        if (this.subida > 1.6) { this.abierta = true; this.hoja.visible = this.gema.visible = this.gemaLuz.visible = false; }
      }
    }
    this.uni.uT.value = this.t;
    if (!this.visto && this.abierta && this.local(P.pos.x, P.pos.z).w > 46) { // presentación de la cámara del huevo
      this.visto = true; audio.success();
      const p = this.huevoPos;
      for (let i = 0; i < 40; i++) game.fx.sparkle(p.x, p.y, p.z, i % 2 ? 0xc9b4ff : 0xffe6a0, 4);
      ui.banner('good', '✨ La cámara del Huevo', 'El corazón de la mina de Petrávora');
    }
    this.rev = damp(this.rev || 0, this.visto ? 1 : 0, 1.3, dt); this.uni.uRev.value = this.rev;
    this.columna.material.opacity = (0.03 + 0.07 * this.rev) * (this.huevoLibre(game) ? 1 : 0.35);
    this.aro.material.opacity = 0.3 + 0.35 * this.rev + 0.15 * Math.sin(this.t * 2.2);
    this.destellos.forEach((s, i) => {
      const a = this.t * 0.5 + i * 2.4, r = 0.8 + (i % 5) * 0.34, h = 0.3 + ((this.t * 0.3 + i * 0.37) % (1.6 + this.rev * 2.8));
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
