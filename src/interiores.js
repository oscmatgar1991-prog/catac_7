// INTERIORES del HUEVO: el FARO de Hurricane (escalera de caracol hasta la sala alta) y la CÁMARA SECRETA de la Esfinge
// (tres sellos, losa entre las patas, pasadizo y altar). Dentro, el héroe se mueve con las colisiones propias de cada
// interior (paredes, peldaños y obstáculos exactos, iguales a lo que se ve): no puede volar, trepar ni atravesar nada, y
// no le alcanzan los peligros de fuera. Los materiales no usan luces del mundo (ni niebla): se ven igual en PC y móvil.
import * as THREE from 'three';
import { terrainH } from './terrain.js';
import { ui } from './ui.js';
import { Audio3D as audio } from './audio.js';
import { damp, dampAngle, clamp } from './utils.js';
import { construirFaro, haz } from './faro_fuera.js';

const G = 24, SUBE = 0.5, TAU = Math.PI * 2;

// textura de sillares dibujada (una sola para los dos interiores)
let ladrillo = null;
function texLadrillo(rx, ry) {
  if (!ladrillo) { // una sola imagen en memoria: cada pared clona la textura y solo cambia la repetición
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#8d8578'; x.fillRect(0, 0, 256, 256);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let f = 0; f < 8; f++) for (let k = -1; k < 4; k++) {
      const v = 200 + Math.floor(r() * 55);
      x.fillStyle = `rgb(${v},${v - 6},${v - 16})`;
      x.fillRect(k * 64 + (f % 2) * 32 + 2, f * 32 + 2, 60, 28);
    }
    ladrillo = new THREE.CanvasTexture(c);
    ladrillo.colorSpace = THREE.SRGBColorSpace; ladrillo.wrapS = ladrillo.wrapT = THREE.RepeatWrapping;
  }
  const t = ladrillo.clone();
  t.repeat.set(rx, ry);
  return t;
}
const plano = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, fog: false, ...extra });
// caja con caras sombreadas (arriba clara, lados medios, abajo oscura): relieve sin luces
const caja = (w, h, d, color) => {
  const c = new THREE.Color(color), tono = [0.72, 0.72, 1, 0.45, 0.86, 0.86];
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tono.map((t) => plano(c.clone().multiplyScalar(t))));
};
let brilloTex = null;
export function brillo(color, s) {
  if (!brilloTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    brilloTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: brilloTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  m.scale.setScalar(s);
  return m;
}
let velo = null;
function fundido() {
  if (!velo) {
    velo = document.createElement('div');
    velo.style.cssText = 'position:fixed;inset:0;background:#000;pointer-events:none;opacity:0;z-index:40';
    document.body.appendChild(velo);
  }
  velo.style.transition = 'none'; velo.style.opacity = '1';
  requestAnimationFrame(() => requestAnimationFrame(() => { velo.style.transition = 'opacity .7s ease'; velo.style.opacity = '0'; }));
}

/* ------------------------------------ base ------------------------------------ */
export class Interior {
  constructor() { this.dentro = false; this.t = 0; }
  libre(game) { return !game.guard || game.guard.cleared; }
  puede(P) { return !P.locked && !P.scripted && !P.driving && !P.fly && P.rescueT <= 0; }
  reset(game) {
    this.dentro = false;
    const P = game.player;
    if (P.interior) { P.interior = null; P.locked = false; }
    if (game.chase) game.chase.libre = false;
    this.ocultar(game);
  }
  entrar(game) {
    const P = game.player, e = this.inicio();
    this.dentro = true; P.interior = this; P.locked = true; P.support = null; P.fly = null; P.glideT = 0; P.dashT = 0;
    this.v = { x: 0, z: 0, y: 0 }; this.enSuelo = true;
    P.pos.copy(e.pos); P.facing = e.facing; P.vx = P.vy = P.vz = 0; P.grounded = true;
    game.chase.libre = true;
    this.lluvia = game.world.rain && game.world.rain.lines.visible;
    if (game.world.rain) game.world.rain.lines.visible = false;
    this.mostrar(game);
    this.camYaw = null;
    game.chase.yaw = this.yawCamara(P);
    fundido(); audio.found();
  }
  salir(game, silencio) {
    const P = game.player, s = this.puerta();
    this.dentro = false; P.interior = null; P.locked = false; P.support = null;
    P.pos.copy(s.pos); P.facing = s.facing; P.vx = P.vy = P.vz = 0; P.grounded = true;
    if (P.model) P.model.root.position.copy(P.pos);
    game.chase.libre = false; game.chase.yaw = s.facing + Math.PI;
    this.ocultar(game);
    if (!silencio) fundido();
  }
  mostrar() { this.grupo.visible = true; }
  ocultar(game) {
    this.grupo.visible = false;
    if (this.lluvia && game.world.rain) game.world.rain.lines.visible = true;
    this.lluvia = false;
  }

  // movimiento dentro (lo llama player.update): mismos controles, con gravedad y salto
  mover(P, dt, inp, camYaw) {
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw);
    let mx = inp.x, mz = inp.y;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const dx = -sy * mz + cy * mx, dz = -cy * mz - sy * mx;
    const tope = inp.sprint ? 5.2 : 3.8, v = this.v, pos = P.pos;
    v.x = damp(v.x, dx * tope, 14, dt); v.z = damp(v.z, dz * tope, 14, dt);
    if (Math.hypot(dx, dz) > 0.05) P.facing = dampAngle(P.facing, Math.atan2(dx, dz), 14, dt);
    if (inp.jumpPressed && this.enSuelo) { v.y = P.stats.jump; this.enSuelo = false; P.events.push({ type: 'jump', water: false }); }
    const x0 = pos.x, z0 = pos.z;
    const cabe = (x, z) => this.dentroDe(x, z, pos.y, P) && !this.solidos(x, z, P).some((s) => s.top > pos.y + (this.enSuelo ? SUBE : 0.05) && s.bot < pos.y + P.H);
    const q = this.ajustar(pos.x + v.x * dt, pos.z + v.z * dt, pos.y, P);
    if (cabe(q.x, q.z)) { pos.x = q.x; pos.z = q.z; }
    else { // se desliza por el eje que quede libre
      const a = this.ajustar(pos.x + v.x * dt, pos.z, pos.y, P), b = this.ajustar(pos.x, pos.z + v.z * dt, pos.y, P);
      if (cabe(a.x, a.z)) { pos.x = a.x; pos.z = a.z; } else if (cabe(b.x, b.z)) { pos.x = b.x; pos.z = b.z; }
    }
    const antes = pos.y;
    v.y -= G * dt; pos.y += v.y * dt;
    let suelo = -Infinity, techo = Infinity;
    for (const s of this.solidos(pos.x, pos.z, P)) {
      if (s.top <= antes + SUBE && s.top > suelo) suelo = s.top;
      else if (s.bot >= antes + P.H * 0.7 && s.bot < techo) techo = s.bot;
    }
    if (pos.y + P.H > techo) { pos.y = techo - P.H; v.y = Math.min(v.y, 0); }
    // pegado al suelo al bajar escalones
    if (pos.y <= suelo || (this.enSuelo && v.y <= 0 && suelo > antes - SUBE)) { pos.y = suelo; v.y = 0; this.enSuelo = true; }
    else this.enSuelo = false;
    P.grounded = this.enSuelo; P.vx = P.vz = 0; P.vy = v.y;
    const hs = dt > 0 ? Math.hypot(pos.x - x0, pos.z - z0) / dt : 0;
    if (P.model) {
      P.model.root.position.copy(pos); P.model.root.rotation.y = P.facing;
      P.model.update(dt, { speed: hs / P.stats.speed, grounded: this.enSuelo, vy: v.y, power: 0, carrying: 0 });
      P.applyPose();
    }
  }
  update(dt, game) {
    this.t += dt;
    if (this.dentro && (game.boss || game.state !== 'playing')) this.salir(game, game.state !== 'playing');
    this.animar(dt, game);
  }
  camara(game, dt) {
    if (!this.dentro) return;
    const P = game.player;
    ui.setOverlay('dust', 0);
    const yaw = this.yawCamara(P);
    this.camYaw = this.camYaw === null ? yaw : dampAngle(this.camYaw, yaw, 5, dt || 0.016);
    game.chase.yaw = this.camYaw;
    this.colocarCamara(game.camera, P, this.camYaw, dt);
  }
}

/* ------------------------------------ FARO ------------------------------------ */
const ALTO_SALA = 26, PASOS = 20, VUELTAS = 6, DA = TAU / PASOS, DY = ALTO_SALA / (PASOS * VUELTAS), ROTOS = new Set([52, 53]), BALCON = 0.4 * TAU;
const PUERTA_A = Math.PI; // la puerta mira al oeste (la casa del farero queda al sur)

export class Faro extends Interior {
  constructor(scene, { x, z, y, torre }) {
    super();
    Object.assign(this, { cx: x, cz: z, y0: y, torre });
    this.rc = 0.3;
    this.huevo = this.punto(0.2 * TAU, 1.3, ALTO_SALA);
    this.construirFuera(scene);
    this.construir(scene);
  }
  medalla() {
    const p = this.puerta().pos;
    // los guardianes se reparten por la arena, delante y al sur de la entrada
    return { x: this.huevo.x, y: this.huevo.y + 0.95, z: this.huevo.z, kind: 'medal', secret: 'faro', solid: true, interior: true, guardAt: { x: p.x - 3, y: p.y + 1.5, z: p.z + 13 } };
  }
  punto(f, r, h) { const a = PUERTA_A + f; return new THREE.Vector3(this.cx + Math.cos(a) * r, this.y0 + h, this.cz + Math.sin(a) * r); }
  fase(x, z) { return (((Math.atan2(z - this.cz, x - this.cx) - PUERTA_A) % TAU) + TAU) % TAU; }
  radio(h) { return THREE.MathUtils.lerp(3.0, 2.1, clamp(Math.floor(h / (26 / 6)), 0, 5) / 6) - 0.1; }

  // EXTERIOR (faro_fuera.js): malla propia para poder apartarla al entrar
  construirFuera(scene) {
    const F = this.fuera = new THREE.Group(), y = this.y0, { cx, cz, torre } = this;
    construirFaro(F, { cx, cz, y, torre });
    scene.add(F);
    // linterna: lámpara y dos haces giratorios (coast.js hace girar el rotor)
    const baliza = this.baliza = new THREE.Group(); baliza.name = 'faro'; baliza.position.set(cx, y + torre + 2.0, cz);
    baliza.add(new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff2c0, fog: false })));
    const halo = brillo(0xffd77a, 6); halo.material.opacity = 0.8; baliza.add(halo);
    const rotor = this.rotor = new THREE.Group();
    for (const s of [0, Math.PI]) { const b = haz(70, 4.5); b.rotation.y = s; rotor.add(b); }
    baliza.add(rotor); scene.add(baliza);
    // puerta (queda fuera del grupo: se ve cerrada o abierta)
    const P = new THREE.Group(); P.position.set(cx - 2.95, y + 0.12, cz); scene.add(P); this.porton = P;
    for (const [w, h, d, px, py, pz] of [[0.3, 2.45, 0.2, -0.06, 1.22, -0.82], [0.3, 2.45, 0.2, -0.06, 1.22, 0.82], [0.3, 0.22, 1.84, -0.06, 2.52, 0]]) { const m = caja(w, h, d, 0x6a6660); m.position.set(px, py, pz); P.add(m); }
    const hueco = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.4), plano(0x17100a)); hueco.rotation.y = -Math.PI / 2; hueco.position.set(-0.08, 1.2, 0); P.add(hueco);
    const hoja = new THREE.Group(); hoja.position.set(-0.18, 0, -0.72); P.add(hoja); this.hoja = hoja;
    const tabla = caja(0.14, 2.4, 1.44, 0x7a4a24); tabla.position.set(0, 1.2, 0.72); hoja.add(tabla);
    for (const h of [0.45, 1.85]) { const b = caja(0.18, 0.16, 1.36, 0x33302c); b.position.set(0, h, 0.72); hoja.add(b); }
    for (const s of [-1.35, 1.35]) { const l = brillo(0xffb24a, 1.9); l.position.set(-1.72, 2.18, s); P.add(l); }
    const luz = brillo(0xffb24a, 2.4); luz.position.set(-0.6, 2.9, 0); luz.material.opacity = 0.7; P.add(luz);
  }
  // colisiones: círculo para la torre (sin esquinas invisibles), cajas para la casa y el pórtico
  colisiones(K) {
    const { cx, cz, y0: y, torre } = this;
    const t = K.solid(cx - 3.08, cx + 3.08, y - 1, y + torre + 5, cz - 3.08, cz + 3.08, 'building'); t.round = 3.08; t.noMantle = true;
    const rect = (x, z, a, b, y0, y1) => { const s = K.solid(x - a, x + a, y0, y1, z - b, z + b, 'building'); s.rect = { cx: x, cz: z, fx: 0, fz: 1, a, b }; return s; };
    for (const [a, b] of [[4.0, 1.3], [3.3, 2.4], [1.9, 3.1]]) rect(cx, cz + 5.5, a, b, y - 1, y + 3.1).noMantle = true;
    rect(cx - 3.7, cz, 1.0, 1.85, y - 1, y + 0.12);
    rect(cx - 4.92, cz, 0.275, 1.6, y - 1, y + 0.06);
    for (const s of [-1.35, 1.35]) rect(cx - 4.3, cz + s, 0.3, 0.3, y - 1, y + 3.3).noMantle = true;
  }

  // INTERIOR: pared (solo se ve la mitad del fondo: corte de casa de muñecas), columna, 100 peldaños, sala alta
  construir(scene) {
    const g = this.grupo = new THREE.Group(), { cx, cz, y0 } = this;
    g.visible = false; scene.add(g);
    for (let i = 0; i < 6; i++) {
      const h = 26 / 6, r = THREE.MathUtils.lerp(3.0, 2.1, i / 6) - 0.04;
      const pared = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20, 1, true), plano(i % 2 ? 0xd9877a : 0xc9c2b2, { map: texLadrillo(7, 2.4), side: THREE.BackSide }));
      pared.position.set(cx, y0 + i * h + h / 2, cz); g.add(pared);
    }
    const col = new THREE.Mesh(new THREE.CylinderGeometry(this.rc, this.rc, ALTO_SALA, 10), plano(0x8c7a64, { map: texLadrillo(2, 14) }));
    col.position.set(cx, y0 + ALTO_SALA / 2, cz); g.add(col);
    const suelo = new THREE.Mesh(new THREE.CircleGeometry(2.95, 24), plano(0x7d6a55, { map: texLadrillo(3, 3) }));
    suelo.rotation.x = -Math.PI / 2; suelo.position.set(cx, y0 + 0.03, cz); g.add(suelo);
    const sector = (f0, f1, r0, r1, top, grosor, color) => {
      // prisma en forma de porción de corona: caras sombreadas
      const c = new THREE.Color(color), m = [c, c.clone().multiplyScalar(0.62), c.clone().multiplyScalar(0.45)];
      const pos = [], cols = [], n = Math.max(1, Math.ceil((f1 - f0) / 0.2));
      const v = (f, r, h) => { const p = this.punto(f, r, h); return [p.x, p.y, p.z]; };
      const cara = (a, b, c2, d, t) => { for (const q of [a, b, c2, a, c2, d]) { pos.push(...q); cols.push(m[t].r, m[t].g, m[t].b); } };
      for (let k = 0; k < n; k++) {
        const a = f0 + ((f1 - f0) * k) / n, b = f0 + ((f1 - f0) * (k + 1)) / n;
        cara(v(a, r0, top), v(a, r1, top), v(b, r1, top), v(b, r0, top), 0);
        cara(v(a, r0, top - grosor), v(b, r0, top - grosor), v(b, r1, top - grosor), v(a, r1, top - grosor), 2);
        cara(v(a, r0, top - grosor), v(a, r0, top), v(b, r0, top), v(b, r0, top - grosor), 1);
      }
      cara(v(f0, r0, top - grosor), v(f0, r1, top - grosor), v(f0, r1, top), v(f0, r0, top), 1);
      cara(v(f1, r0, top - grosor), v(f1, r0, top), v(f1, r1, top), v(f1, r1, top - grosor), 1);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const mesh = new THREE.Mesh(geo, plano(0xffffff, { vertexColors: true, side: THREE.DoubleSide }));
      g.add(mesh);
      return mesh;
    };
    for (let k = 0; k < PASOS * VUELTAS; k++) {
      if (ROTOS.has(k)) continue;
      const j = k % PASOS, top = (k + 1) * DY, roto = ROTOS.has(k + 1) || ROTOS.has(k - 1);
      sector(j * DA, (j + 1) * DA, this.rc, this.radio(top) - 0.02, top, 0.25, roto ? 0xc58a4a : k % 2 ? 0xc8a578 : 0xb8956a);
    }
    sector(0, BALCON, this.rc, this.radio(ALTO_SALA) - 0.02, ALTO_SALA, 0.25, 0xb08455);
    // baranda del balcón, peana del huevo, faroles y ventanas
    const rail = sector(BALCON, BALCON + 0.05, this.rc, this.radio(ALTO_SALA) - 0.02, ALTO_SALA + 1.0, 0.12, 0x5a4028);
    rail.name = 'baranda';
    for (let i = 0; i < 4; i++) { const p = this.punto(BALCON + 0.025, this.rc + 0.35 + i * 0.4, ALTO_SALA); const b = caja(0.09, 1.0, 0.09, 0x5a4028); b.position.set(p.x, p.y + 0.5, p.z); g.add(b); }
    const peana = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.45, 10), plano(0x9aa4b8));
    peana.position.set(this.huevo.x, this.huevo.y + 0.225, this.huevo.z); g.add(peana);
    const aro = brillo(0x5f86ff, 2.2); aro.position.set(this.huevo.x, this.huevo.y + 0.7, this.huevo.z); g.add(aro);
    // pasamanos de latón junto a la pared
    const curva = [];
    for (let k = 0; k <= PASOS * VUELTAS; k += 2) curva.push(this.punto((k % PASOS) * DA + DA / 2, this.radio(k * DY) - 0.14, k * DY + 1.0));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curva), 360, 0.035, 5), plano(0xb08a3c)));
    // SALA DE LA LINTERNA: cristalera abierta a la tormenta, montantes, cúpula y lámpara giratoria
    const vidrio = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 3.2, 20, 1, true), plano(0xbfe0f5, { transparent: true, opacity: 0.16, side: THREE.BackSide, depthWrite: false }));
    vidrio.position.set(cx, y0 + ALTO_SALA + 1.6, cz); g.add(vidrio);
    for (let i = 0; i < 10; i++) { const p = this.punto((i / 10) * TAU, 2.27, ALTO_SALA + 1.6), m = caja(0.09, 3.2, 0.09, 0x2b2c31); m.position.copy(p); g.add(m); }
    const techo = new THREE.Mesh(new THREE.SphereGeometry(2.4, 20, 6, 0, TAU, 0, Math.PI / 2), plano(0x6a2e24, { side: THREE.BackSide }));
    techo.scale.y = 0.6; techo.position.set(cx, y0 + ALTO_SALA + 3.2, cz); g.add(techo);
    const eje = caja(0.14, 1.4, 0.14, 0x2b2c31); eje.position.set(cx, y0 + ALTO_SALA + 3.9, cz); g.add(eje);
    const lampara = this.lampara = new THREE.Group(); lampara.position.set(cx, y0 + ALTO_SALA + 3.0, cz); g.add(lampara);
    lampara.add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), plano(0xfff2c0)), brillo(0xffd77a, 3));
    for (const s of [0, Math.PI]) { const b = haz(16, 1.5); b.rotation.y = s; lampara.add(b); }
    for (let k = 0; k < 10; k++) {
      const h = 1.8 + k * 2.55, f = (k * 2.3) % TAU, r = this.radio(h) - 0.12, p = this.punto(f, r, h);
      const farol = brillo(0xffa63a, 1.1); farol.position.copy(p); g.add(farol);
      const q = this.punto(f + Math.PI, this.radio(h + 1) - 0.08, h + 1);
      const v = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.95), plano(0x9fc4d8));
      v.position.copy(q); v.lookAt(cx, q.y, cz); g.add(v);
    }
  }

  inicio() { return { pos: this.punto(0.12, 1.7, 0), facing: Math.PI / 2 }; }
  puerta() { return { pos: new THREE.Vector3(this.cx - 3.9, Math.max(this.y0 + 0.12, terrainH(this.cx - 3.9, this.cz)), this.cz), facing: -Math.PI / 2 }; }
  mostrar(game) { super.mostrar(game); this.fuera.visible = this.porton.visible = this.baliza.visible = false; }
  ocultar(game) { super.ocultar(game); this.fuera.visible = this.porton.visible = this.baliza.visible = true; }

  dentroDe() { return true; }
  ajustar(x, z, y, P) {
    const dx = x - this.cx, dz = z - this.cz, d = Math.hypot(dx, dz) || 1e-3;
    const lim = clamp(d, this.rc + P.R, this.radio(y - this.y0) * 0.97 - P.R);
    return { x: this.cx + (dx / d) * lim, z: this.cz + (dz / d) * lim };
  }
  // lo que hay en esta vertical: suelo, el peldaño de cada vuelta, el balcón y la peana
  solidos(x, z, P) {
    const f = this.fase(x, z), y = this.y0, out = [{ top: y, bot: y - 1 }];
    const j = Math.min(PASOS - 1, Math.floor(f / DA));
    for (let n = 0; n < VUELTAS; n++) {
      const k = n * PASOS + j;
      if (ROTOS.has(k)) continue;
      const top = y + (k + 1) * DY;
      out.push({ top, bot: top - 0.25 });
    }
    if (f < BALCON) out.push({ top: y + ALTO_SALA, bot: y + ALTO_SALA - 0.25 });
    else if (f < BALCON + 0.12) out.push({ top: y + ALTO_SALA + 1.0, bot: y + ALTO_SALA - 0.1 });
    if (Math.hypot(x - this.huevo.x, z - this.huevo.z) < 0.24 + P.R) out.push({ top: this.huevo.y + 1.2, bot: this.huevo.y });
    return out;
  }
  yawCamara(P) { return Math.atan2(P.pos.x - this.cx, P.pos.z - this.cz); }
  colocarCamara(cam, P, yaw) {
    const h = P.pos.y;
    cam.position.set(this.cx + Math.sin(yaw) * 8.6, h + 3.0, this.cz + Math.cos(yaw) * 8.6);
    cam.lookAt(this.cx + (P.pos.x - this.cx) * 0.5, h + 1.0, this.cz + (P.pos.z - this.cz) * 0.5);
  }
  animar(dt, game) {
    const abierta = this.libre(game);
    this.hoja.rotation.y = damp(this.hoja.rotation.y, abierta ? -1.75 : 0, 3, dt);
    if (this.dentro) {
      this.lampara.rotation.y += dt * 0.9;
      if (game.world.rain && this.lluvia) game.world.rain.lines.visible = this.arriba(game.player); // arriba se ve llover
    }
  }
  cercaPuerta(P) { const s = this.puerta().pos; return Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 2.2 && Math.abs(P.pos.y - s.y) < 2; }
  salida(P) { const h = P.pos.y - this.y0, f = this.fase(P.pos.x, P.pos.z); return h < 0.6 && (f < 0.7 || f > TAU - 0.5); }
  arriba(P) { return P.pos.y - this.y0 > ALTO_SALA - 0.1; }
  conHuevo(game) { return game.levelRt && game.levelRt.items.some((it) => it.interior && !it.taken); }
  interact(game) {
    const P = game.player;
    if (this.dentro) {
      if (this.salida(P) || (this.arriba(P) && !this.conHuevo(game))) { this.salir(game); return true; }
      return true;
    }
    if (!this.cercaPuerta(P) || !this.puede(P)) return false;
    if (!this.libre(game)) { game.noriaAviso('🛡️ Vence antes a los guardianes para abrir el faro'); return true; }
    this.entrar(game);
    ui.banner('find', '🗼 Dentro del faro', 'Sube por la escalera de caracol hasta la linterna · salta el tramo roto');
    return true;
  }
  prompt(game, KEY) {
    const P = game.player;
    if (this.dentro) {
      if (this.salida(P)) return `${KEY('E', '🚪')} Salir del faro`;
      if (this.arriba(P)) return this.conHuevo(game) ? '🥚 ¡Acércate al huevo!' : `${KEY('E', '🪜')} Bajar y salir`;
      return '🗼 Sube hasta la linterna';
    }
    if (!this.cercaPuerta(P)) return null;
    return this.libre(game) ? `${KEY('E', '🚪')} Entrar al faro` : '🔒 Puerta del faro · vence a los guardianes';
  }
}

/* ------------------------------------ ESFINGE ------------------------------------ */
const PASILLO = { a: 2.2, largo: 12, h: 6.8 }, SALA = { a: 6.5, fin: 25, h: 6.8 }, ALTAR = 20;
const ATRAS = -7; // la arquitectura sigue por detrás de la entrada: la cámara nunca choca con una pared ni ve negro
// la cámara baja por esta rampa lisa (no peldaño a peldaño: así no da botes)
const rampa = (w) => ALTURA * clamp((RELLANO + PELDANOS * HUELLA - w) / (PELDANOS * HUELLA), 0, 1);
// luz pintada en los vértices: claridad del día en la entrada, penumbra cálida y charcos de luz junto a cada antorcha
const FOCOS = [[2.2, 3], [2.2, 9], [6.5, 15], [6.5, 21]];
function luzDe(x, y, z) {
  const dia = 0.7 * clamp((7 - z) / 7, 0, 1);
  let t = 0;
  for (const [a, w] of FOCOS) for (const s of [-1, 1]) t += 0.5 * Math.exp(-((x - s * a) ** 2 + (z - w) ** 2 + (y - (w === 3 ? 4.4 : 2.6)) ** 2) / 7);
  t += 0.45 * Math.exp(-(x * x + (z - ALTAR) ** 2) / 14);
  const b = 0.25; // penumbra
  return [Math.min(1.15, b + dia + t), Math.min(1.1, b * 0.9 + dia * 0.95 + t * 0.74), Math.min(1.05, b * 0.78 + dia * 0.86 + t * 0.42)];
}
// escalera de bajada: rellano arriba (w < RELLANO) y peldaños hasta el suelo del pasadizo
const RELLANO = 1.6, PELDANOS = 12, HUELLA = 0.42, ALZA = 0.25, ALTURA = PELDANOS * ALZA;
const alturaEscalera = (w) => (w < RELLANO ? ALTURA : Math.max(0, ALTURA - (Math.floor((w - RELLANO) / HUELLA) + 1) * ALZA));

export class Esfinge extends Interior {
  // entrada = punto del suelo entre las patas; (fx, fz) = hacia donde mira la esfinge; sellos = [{x, z}]
  constructor(scene, { x, z, fx, fz, sellos }) {
    super();
    this.ex = x; this.ez = z; this.fx = fx; this.fz = fz;
    this.ey = Math.max(terrainH(x, z), terrainH(x + 1.4, z), terrainH(x - 1.4, z), terrainH(x, z + 1.4), terrainH(x, z - 1.4)) + 0.04;
    this.suelo = terrainH(x, z) - 40;
    this.d = { x: -fx, z: -fz };           // hacia el fondo del pasadizo
    this.l = { x: -fz, z: fx };            // lateral
    this.pilares = [[-3.8, 16], [3.8, 16], [-3.8, 22.5], [3.8, 22.5]];
    this.abierta = 0; this.arena = 0; this.apertura = 0;
    this.construirLosa(scene);
    this.construirSellos(scene, sellos);
    this.construir(scene);
  }
  punto(u, w, h = 0) { return new THREE.Vector3(this.ex + this.l.x * u + this.d.x * w, this.suelo + h, this.ez + this.l.z * u + this.d.z * w); }
  local(x, z) { const dx = x - this.ex, dz = z - this.ez; return { u: dx * this.l.x + dz * this.l.z, w: dx * this.d.x + dz * this.d.z }; }
  medalla() {
    const p = this.punto(0, ALTAR, 1.45);
    return { x: p.x, y: p.y, z: p.z, kind: 'medal', secret: 'esfinge', solid: true, interior: true, guardAt: { x: this.ex, y: this.ey + 1.5, z: this.ez } };
  }

  construirLosa(scene) {
    const g = new THREE.Group(); g.position.set(this.ex, this.ey, this.ez); g.rotation.y = Math.atan2(this.fx, this.fz); scene.add(g);
    for (const [w, d, px, pz] of [[3.4, 0.35, 0, -1.55], [3.4, 0.35, 0, 1.55], [0.35, 2.75, -1.52, 0], [0.35, 2.75, 1.52, 0]]) { const m = caja(w, 0.34, d, 0xb98d52); m.position.set(px, -0.02, pz); g.add(m); }
    const hueco = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.75), plano(0x140b04)); hueco.rotation.x = -Math.PI / 2; hueco.position.y = 0.05; g.add(hueco);
    this.gradas = [0, 1, 2, 3, 4].map((i) => { const e = caja(2.3 - i * 0.18, 0.05, 0.36, [0xc89c5c, 0xa87c46, 0x86643a, 0x644a2c, 0x45331f][i]); e.position.set(0, 0.075, 1.05 - i * 0.5); e.visible = false; g.add(e); return e; });
    const losa = caja(2.7, 0.22, 2.75, 0xc89c5c); losa.position.y = 0.14; g.add(losa); this.losa = losa;
    this.glifos = [];
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, i === 0 ? 3 : i === 1 ? 4 : 16), plano(0x6a4a26)); m.rotation.x = -Math.PI / 2; m.position.set((i - 1) * 0.75, 0.13, 0); losa.add(m); this.glifos.push(m); }
    const luz = brillo(0xffb21e, 3.4); luz.position.y = 0.7; g.add(luz); this.luzLosa = luz;
  }
  // COLISIONES (aparte de las mallas): cajas giradas igual que ellas, con las mismas medidas. La base llega hasta debajo
  // del terreno para que no quede hueco, y se sube andando aunque la duna baje por un lado
  colisiones(K) {
    const caja = (cx, cz, fx, fz, a, b, y0, y1, recorrido = 0) => { // a = medio ancho, b = medio fondo
      const r = Math.hypot(a, b);
      const s = K.solid(cx - r - recorrido, cx + r + recorrido, y0, y1, cz - r - recorrido, cz + r + recorrido, 'static');
      s.rect = { cx, cz, fx, fz, a, b };
      return s;
    };
    const { ex, ez, fx, fz, ey } = this;
    const en = (u, v) => [ex + fz * u + fx * v, ez - fx * u + fz * v]; // (u, v) en la losa: ancho y frente
    const pieza = (u, v, a, b, top, rec) => { const s = caja(...en(u, v), fx, fz, a, b, ey - 2, ey + top, rec); s.step = 1.0; return s; };
    pieza(0, 0, 1.695, 1.725, 0.09);                                              // fondo del marco (sobre los peldaños)
    for (const [u, v, a, b] of [[0, -1.55, 1.7, 0.175], [0, 1.55, 1.7, 0.175], [-1.52, 0, 0.175, 1.375], [1.52, 0, 0.175, 1.375]]) pieza(u, v, a, b, 0.15);
    this.tapa = pieza(0, 0, 1.35, 1.375, 0.25, 3);                                // la losa con los símbolos (se corre al abrir)
    for (const s of this.sellos) {
      const d = Math.hypot(ex - s.x, ez - s.z), sx = (ex - s.x) / d, sz = (ez - s.z) / d;
      caja(s.x, s.z, sx, sz, 0.65, 0.5, s.y - 2, s.y + 0.195).step = 0.8;         // peana
      caja(s.x, s.z, sx, sz, 0.425, 0.25, s.y, s.y + 2.14).noMantle = true;       // estela
      caja(s.x, s.z, sx, sz, 0.5, 0.325, s.y + 2.14, s.y + 2.36).noMantle = true; // remate
    }
  }
  construirSellos(scene, sellos) {
    this.sellos = sellos.map((s, i) => {
      const y = terrainH(s.x, s.z), g = new THREE.Group(); g.position.set(s.x, y - 0.15, s.z); g.rotation.y = Math.atan2(this.ex - s.x, this.ez - s.z); scene.add(g);
      const base = caja(1.3, 0.35, 1.0, 0xa87c46); base.position.y = 0.17; g.add(base);
      const est = caja(0.85, 2.0, 0.5, 0xc89c5c); est.position.y = 1.3; g.add(est);
      const capa = caja(1.0, 0.22, 0.65, 0xa87c46); capa.position.y = 2.4; g.add(capa);
      const marca = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, i === 0 ? 3 : i === 1 ? 4 : 16), plano(0x5a3c1c)); marca.position.set(0, 1.6, 0.27); g.add(marca);
      const luz = brillo(0xffb21e, 1.6); luz.position.set(0, 3.0, 0); luz.material.opacity = 0.25; g.add(luz);
      return { x: s.x, y, z: s.z, marca, luz, on: false };
    });
  }
  construir(scene) {
    const g = this.grupo = new THREE.Group();
    g.position.copy(this.punto(0, 0)); g.rotation.y = Math.atan2(this.d.x, this.d.z); g.visible = false; scene.add(g);
    // en coordenadas del grupo: z = fondo (w), x = -u
    const pano = (w, h, x, y, z, ry, rx, color, mapa = true) => {
      const geo = new THREE.PlaneGeometry(w, h, Math.ceil(w / 0.8), Math.ceil(h / 0.8));
      const m = new THREE.Mesh(geo, plano(color, { map: mapa ? texLadrillo(w / 3.2, h / 3.2) : null, vertexColors: true }));
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); m.updateMatrix();
      const p = geo.attributes.position, cols = [], q = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).applyMatrix4(m.matrix); cols.push(...luzDe(q.x, q.y, q.z)); }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      g.add(m);
      return m;
    };
    const { a, largo, h } = PASILLO, A = SALA.a, F = SALA.fin, H = SALA.h, L = F - largo, mz = (largo + F) / 2;
    const inicioSuelo = RELLANO + PELDANOS * HUELLA, lp = largo - ATRAS, mp = (largo + ATRAS) / 2;
    pano(a * 2, largo - inicioSuelo, 0, 0, (largo + inicioSuelo) / 2, 0, -Math.PI / 2, 0xb08a54);
    pano(A * 2, L, 0, 0, mz, 0, -Math.PI / 2, 0xb08a54);
    pano(a * 2, lp, 0, h, mp, 0, Math.PI / 2, 0x6a4c2a);
    pano(A * 2, L, 0, H, mz, 0, Math.PI / 2, 0x6a4c2a);
    pano(lp, h, -a, h / 2, mp, Math.PI / 2, 0, 0xd0a466);
    pano(lp, h, a, h / 2, mp, -Math.PI / 2, 0, 0xd0a466);
    pano(L, H, -A, H / 2, mz, Math.PI / 2, 0, 0xc0945a);
    pano(L, H, A, H / 2, mz, -Math.PI / 2, 0, 0xc0945a);
    pano(A * 2, H, 0, H / 2, F, Math.PI, 0, 0xd8ac6c);
    for (const s of [-1, 1]) pano(A - a, H, s * (a + A) / 2, H / 2, largo, 0, 0, 0xb08850);
    // LA ESCALERA: solo las caras que se pisan (desde arriba nada tapa la vista), cada peldaño con su canto dorado
    // y la sombra en el de abajo; zancas laterales que dibujan el perfil de la bajada
    pano(a * 2, RELLANO - ATRAS, 0, ALTURA, (RELLANO + ATRAS) / 2, 0, -Math.PI / 2, 0xc59a5c);
    const franja = (w0, ancho, y, color) => pano(a * 2, ancho, 0, y, w0 + ancho / 2, 0, -Math.PI / 2, color, false);
    franja(RELLANO - 0.09, 0.09, ALTURA + 0.006, 0xf2cf82);
    for (let i = 0; i < PELDANOS; i++) {
      const w0 = RELLANO + i * HUELLA, top = ALTURA - (i + 1) * ALZA;
      if (i < PELDANOS - 1) { pano(a * 2, HUELLA, 0, top, w0 + HUELLA / 2, 0, -Math.PI / 2, i % 2 ? 0xc59a5c : 0xb0874e); franja(w0 + HUELLA - 0.09, 0.09, top + 0.006, 0xf2cf82); }
      franja(w0, 0.17, top + 0.008, 0x40290f);
      for (const s of [-1, 1]) { const z = caja(0.2, top + 0.28, HUELLA, 0x8a6434); z.position.set(s * (a - 0.1), (top + 0.28) / 2, w0 + HUELLA / 2); g.add(z); }
    }
    for (const s of [-1, 1]) { const z = caja(0.2, 0.3, RELLANO - ATRAS, 0x8a6434); z.position.set(s * (a - 0.1), ALTURA + 0.15, (RELLANO + ATRAS) / 2); g.add(z); }
    // marco de la entrada y claridad del exterior
    for (const s of [-1, 1]) {
      const jamba = caja(0.36, h - ALTURA, 0.5, 0x9a7038); jamba.position.set(s * (a - 0.18), ALTURA + (h - ALTURA) / 2, 0); g.add(jamba);
      const sol = brillo(0xfff0c0, 2.6); sol.position.set(s * (a - 0.4), ALTURA + 1.7, -0.4); sol.material.opacity = 0.45; g.add(sol);
    }
    // antorchas, altar y pilares
    for (const [u, w] of this.pilares) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, H, 10), plano(0xb98d52, { map: texLadrillo(1.5, 2.5) })); c.position.set(-u, H / 2, w); g.add(c);
      for (const y of [0.3, H - 0.3]) { const b = caja(1.5, 0.6, 1.5, 0x8a6434); b.position.set(-u, y, w); g.add(b); }
    }
    for (const [r, alto, y, c] of [[1.3, 0.25, 0.125, 0x8a6434], [0.95, 0.25, 0.375, 0xa87c46], [0.55, 0.45, 0.72, 0xd8b060]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, alto, 12), plano(c)); m.position.set(0, y, ALTAR); g.add(m);
    }
    const aro = brillo(0xffb21e, 3); aro.position.set(0, 1.6, ALTAR); g.add(aro);
    this.llamas = [];
    for (const [x, z] of [[-a + 0.25, 3], [a - 0.25, 3], [-a + 0.25, 9], [a - 0.25, 9], [-A + 0.3, 15], [A - 0.3, 15], [-A + 0.3, 21], [A - 0.3, 21], [-2.4, F - 0.3], [2.4, F - 0.3]]) {
      const palo = caja(0.14, 0.6, 0.14, 0x4a3420); palo.position.set(x, 2.1, z); g.add(palo);
      const f = brillo(0xff9a32, 1.15); f.position.set(x, 2.6, z); f.material.opacity = 0.8; g.add(f); this.llamas.push(f);
      if (z === 3) { palo.position.y += 1.8; f.position.y += 1.8; }
    }
    const noche = new THREE.Mesh(new THREE.SphereGeometry(34, 12, 8), plano(0x0a0603, { side: THREE.BackSide })); noche.position.set(0, 2, 12); g.add(noche);
  }

  inicio() { return { pos: this.punto(0, 0.9, ALTURA), facing: Math.atan2(this.d.x, this.d.z) }; }
  puerta() { const x = this.ex + this.fx * 2.4, z = this.ez + this.fz * 2.4; return { pos: new THREE.Vector3(x, terrainH(x, z), z), facing: Math.atan2(this.fx, this.fz) }; }
  dentroDe(x, z, y, P) {
    const { u, w } = this.local(x, z), m = P.R;
    const ok = (Math.abs(u) <= PASILLO.a - m && w >= m && w <= PASILLO.largo + m + 0.01) || (Math.abs(u) <= SALA.a - m && w >= PASILLO.largo + m && w <= SALA.fin - m);
    return ok && !this.pilares.some(([pu, pw]) => Math.abs(u - pu) < 0.75 + m && Math.abs(w - pw) < 0.75 + m) && Math.hypot(u, w - ALTAR) >= 0.75 + m;
  }
  ajustar(x, z) { return { x, z }; }
  solidos(x, z) { return [{ top: this.suelo + alturaEscalera(this.local(x, z).w), bot: this.suelo - 1 }]; }
  yawCamara() { return Math.atan2(this.fx, this.fz); }
  // CÁMARA DEL PASADIZO: siempre mirando hacia el fondo (no gira nunca), detrás y por encima del héroe, bajando por la
  // rampa lisa de la escalera. Solo se desliza adelante/atrás y un poco de lado, con suavizado
  colocarCamara(cam, P, yaw, dt) {
    const { u, w } = this.local(P.pos.x, P.pos.z);
    const sala = clamp((w - PASILLO.largo - 2) / 3, 0, 1);
    const quiere = { w: clamp(w, 0.9, SALA.fin), u: u * (0.25 + 0.5 * sala) };
    if (!this.cam) this.cam = quiere;
    this.cam.w = damp(this.cam.w, quiere.w, 6, dt || 0.016); this.cam.u = damp(this.cam.u, quiere.u, 4, dt || 0.016);
    const c = this.cam;
    cam.position.copy(this.punto(c.u, c.w - 4.6, rampa(c.w) + 3.15));
    const q = this.punto(c.u, c.w + 2.6, rampa(c.w + 2.6) + 0.7); cam.lookAt(q.x, q.y, q.z);
    if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); }
  }
  entrar(game) { this.cam = null; this.yv = null; super.entrar(game); }
  // el dibujo del héroe baja cada escalón con suavidad (la física sigue exacta)
  mover(P, dt, inp, camYaw) {
    super.mover(P, dt, inp, camYaw);
    this.yv = this.yv === null || !this.enSuelo ? P.pos.y : damp(this.yv, P.pos.y, 18, dt);
    if (P.model) P.model.root.position.y = this.yv;
  }
  encendidos() { return this.sellos.filter((s) => s.on).length; }
  animar(dt, game) {
    // la losa NO se abre sola: hay que accionar el mecanismo con E (interact)
    if (this.abierta) this.apertura += dt;
    this.gradas.forEach((e, i) => { const k = clamp((this.apertura - 1.0 - i * 0.28) / 0.35, 0, 1); e.visible = k > 0; e.position.y = 0.075 + (1 - k) * 0.5; });
    this.losa.position.z = damp(this.losa.position.z, this.abierta ? -3.0 : 0, 1.6, dt);
    if (this.tapa) { this.tapa.rect.cx = this.ex + this.fx * this.losa.position.z; this.tapa.rect.cz = this.ez + this.fz * this.losa.position.z; }
    this.luzLosa.material.opacity = 0.2 + this.encendidos() * 0.2 + 0.1 * Math.sin(this.t * 3);
    if (this.arena > 0) { this.arena -= dt; if (Math.random() < dt * 30) game.fx.dustPuff(this.ex + (Math.random() - 0.5) * 3, this.ey + 0.1, this.ez + (Math.random() - 0.5) * 3, 0.9); }
    for (const s of this.sellos) s.luz.material.opacity = s.on ? 0.95 : 0.2 + 0.1 * Math.sin(this.t * 2 + s.x);
    if (this.dentro) for (let i = 0; i < this.llamas.length; i++) this.llamas[i].scale.setScalar(1.15 + 0.03 * Math.sin(this.t * 2.2 + i * 2)); // latido lento, sin parpadeo
  }
  reset(game) {
    super.reset(game);
    this.abierta = 0; this.arena = 0; this.apertura = 0; this.losa.position.z = 0;
    for (let i = 0; i < this.sellos.length; i++) { this.sellos[i].on = false; this.sellos[i].marca.material.color.set(0x5a3c1c); this.glifos[i].material.color.set(0x6a4a26); }
  }
  sello(P) { return this.sellos.find((s) => !s.on && Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 2.6 && Math.abs(P.pos.y - s.y) < 2.5); }
  enLosa(P) { return Math.hypot(P.pos.x - this.ex, P.pos.z - this.ez) < 2.6 && Math.abs(P.pos.y - this.ey) < 2; }
  salidaCerca(P) { return this.local(P.pos.x, P.pos.z).w < 2.0; }
  desplegada() { return this.apertura > 2.6; }
  interact(game) {
    const P = game.player;
    if (this.dentro) { if (this.salidaCerca(P)) this.salir(game); return true; }
    if (!this.puede(P)) return false;
    const s = this.sello(P);
    if (s) {
      const i = this.sellos.indexOf(s);
      s.on = true; s.marca.material.color.set(0xffd24a); this.glifos[i].material.color.set(0xffd24a);
      for (let k = 0; k < 14; k++) game.fx.sparkle(s.x + (Math.random() - 0.5), s.y + 1.6 + Math.random(), s.z + (Math.random() - 0.5), 0xffb21e, 2);
      audio.tip();
      const n = this.encendidos();
      ui.banner('good', `☥ Sello despertado ${n}/3`, n < 3 ? 'Busca los demás alrededor de la Esfinge' : this.libre(game) ? 'Acércate a la losa y ábrela' : 'Ahora derrota a los guardianes de la entrada');
      return true;
    }
    if (!this.enLosa(P)) return false;
    if (!this.abierta) {
      if (this.encendidos() < 3 || !this.libre(game)) { game.noriaAviso(this.encendidos() < 3 ? `☥ Losa sellada · despierta los sellos (${this.encendidos()}/3)` : '🛡️ Vence antes a los guardianes'); return true; }
      this.abierta = 1; this.arena = 2; audio.success();
      ui.banner('good', '🏺 ¡El mecanismo se activa!', 'La losa se corre y la escalera se despliega');
      return true;
    }
    if (!this.desplegada()) return true;
    this.entrar(game);
    ui.banner('find', '🏺 Bajo la Esfinge', 'Baja la escalera y sigue el pasadizo hasta la cámara del huevo');
    return true;
  }
  prompt(game, KEY) {
    const P = game.player;
    if (this.dentro) return this.salidaCerca(P) ? `${KEY('E', '🚪')} Salir a la superficie` : null;
    if (this.sello(P)) return `${KEY('E', '☥')} Despertar el sello`;
    if (!this.enLosa(P)) return null;
    if (this.abierta) return this.desplegada() ? `${KEY('E', '🪜')} Bajar por la escalera` : null;
    if (this.encendidos() < 3) return `🔒 Losa sellada · sellos ${this.encendidos()}/3`;
    return this.libre(game) ? `${KEY('E', '🏺')} ABRIR PASADIZO` : '🔒 Vence a los guardianes para abrir la losa';
  }
}
