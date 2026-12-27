/* DRON DE EXPLORACIÓN (premio de Haboob · sustituye al paracaídas)
   Va plegado en la espalda del héroe (equipo.js). Al usarlo se despliega, despega y el jugador lo pilota con los controles de siempre:
     · mover/joystick → vuela (la inclinación de la cámara también sube y baja el dron) · mirar → gira la cámara · SALTAR → subir · BAJAR (Mayús/V) → bajar
     · E (interactuar) → cambia de modo: CÁMARA → VISIÓN TÉRMICA → FOCO LED → REGRESAR (vuelve solo, se acopla a la espalda)
   Tres funciones reales:
     1. CÁMARA   · vista desde el dron por encima de obstáculos y barrancos (alcance 70 m del héroe)
     2. TÉRMICA  · filtro térmico y firmas de calor de personas, animales, enemigos y del huevo secreto; las personas OCULTAS que entran en el
                   cono del sensor se descubren de verdad (game.reveal)
     3. FOCO LED · usa la luz de la linterna del juego (game.torch, sin añadir luces) desde el dron y descubre a los ocultos en la oscuridad
   Batería limitada (60 s de vuelo; térmica y foco gastan más); se recarga acoplado y se llena en cada mundo. Si el héroe recibe daño, el dron regresa. */
import * as THREE from 'three';
import { terrainH } from './terrain.js';
import { ui } from './ui.js';
import { Audio3D as audio } from './audio.js';

// El tiempo de vuelo lo marca el premio (TIMES.paracaidas en premios.js): la «batería» es el tiempo que queda. Térmica y LED gastan tiempo extra.
const BAT = { therm: 0.5, led: 0.7, low: 15, range: 70, speed: 9, ceil: 48 };
const MODES = ['CÁMARA', 'VISIÓN TÉRMICA', 'FOCO LED', 'REGRESAR'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const mat = (color, { metal = 0.1, rough = 0.6, emissive = 0, ei = 0, opacity = 1, add = false } = {}) => {
  const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive, emissiveIntensity: ei, transparent: opacity < 1 || add, opacity });
  if (add) { m.blending = THREE.AdditiveBlending; m.depthWrite = false; }
  return m;
};
const add = (geo, m, parent, o = {}) => {
  const x = new THREE.Mesh(geo, m);
  x.position.set(o.x || 0, o.y || 0, o.z || 0); x.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); x.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
  parent.add(x);
  return x;
};

/* modelo del dron: estructura compacta negra y gris metálico, 4 hélices con aro protector, cámara estabilizada, sensor térmico y foco LED */
export function buildDron() {
  const g = new THREE.Group();
  const BLACK = () => mat(0x15171b, { metal: 0.6, rough: 0.38 }), GREY = () => mat(0x8d96a1, { metal: 0.92, rough: 0.28 }), DARK = () => mat(0x2b2f36, { metal: 0.8, rough: 0.42 });
  // cuerpo aerodinámico: fuselaje + carenado superior + panel gris
  add(new THREE.BoxGeometry(0.2, 0.06, 0.3), BLACK(), g);
  add(new THREE.CylinderGeometry(0.075, 0.09, 0.05, 6), DARK(), g, { y: 0.045, sz: 1.5 });
  add(new THREE.BoxGeometry(0.12, 0.012, 0.17), GREY(), g, { y: 0.074 });
  add(new THREE.BoxGeometry(0.08, 0.02, 0.05), mat(0x15171b, { metal: 0.3, rough: 0.2, emissive: 0x0a3a66, ei: 0.4 }), g, { y: 0.086, z: -0.05 });   // panel solar/antena
  // cámara estabilizada (cardán) y sensor térmico
  const gim = new THREE.Group(); gim.position.set(0, -0.02, 0.15); g.add(gim);
  add(new THREE.SphereGeometry(0.036, 18, 12), BLACK(), gim);
  add(new THREE.CylinderGeometry(0.018, 0.022, 0.03, 14), GREY(), gim, { rx: Math.PI / 2, z: 0.032 });
  add(new THREE.CircleGeometry(0.014, 14), mat(0x0a1a2a, { metal: 0.9, rough: 0.05, emissive: 0x2a7acc, ei: 0.6 }), gim, { z: 0.048 });
  const therm = add(new THREE.BoxGeometry(0.05, 0.026, 0.03), DARK(), g, { y: -0.026, z: 0.1 });
  const thLens = add(new THREE.CircleGeometry(0.009, 12), mat(0xff9a2a, { emissive: 0xff7a10, ei: 0.5 }), therm, { z: 0.0155, x: 0.012 });
  // foco LED de alta intensidad
  const lamp = new THREE.Group(); lamp.position.set(0, -0.034, 0.09); g.add(lamp);
  add(new THREE.CylinderGeometry(0.02, 0.026, 0.026, 16), GREY(), lamp, { rx: Math.PI / 2 });
  const led = add(new THREE.CircleGeometry(0.0185, 16), mat(0xffffff, { emissive: 0xfff2c0, ei: 1.2 }), lamp, { z: 0.014 });
  const cone = add(new THREE.ConeGeometry(0.16, 0.9, 20, 1, true), mat(0xfff0c0, { add: true, opacity: 0.1 }), lamp, { z: 0.46, rx: -Math.PI / 2 });
  cone.visible = false;
  // patines
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 8), GREY(), g, { x: s * 0.075, y: -0.06, rx: Math.PI / 2 }); for (const z of [-0.07, 0.07]) add(new THREE.BoxGeometry(0.008, 0.04, 0.008), GREY(), g, { x: s * 0.075, y: -0.04, z }); }
  // luces de estado (verde / rojo) y cuatro brazos con hélices
  const sl = add(new THREE.SphereGeometry(0.008, 8, 6), mat(0x22ff66, { emissive: 0x22ff66, ei: 2 }), g, { x: -0.07, y: 0.02, z: -0.15 });
  const sr = add(new THREE.SphereGeometry(0.008, 8, 6), mat(0xff3030, { emissive: 0xff3030, ei: 2 }), g, { x: 0.07, y: 0.02, z: -0.15 });
  const arms = [], rotors = [];
  [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sz], i) => {
    const arm = new THREE.Group(); arm.position.set(sx * 0.09, 0.0, sz * 0.12); g.add(arm);
    const dir = new THREE.Group(); dir.rotation.y = Math.atan2(sx, sz); arm.add(dir);
    add(new THREE.BoxGeometry(0.022, 0.018, 0.2), DARK(), dir, { z: 0.1 });
    const motor = add(new THREE.CylinderGeometry(0.022, 0.026, 0.035, 14), GREY(), dir, { z: 0.2, y: 0.012 });
    const rot = new THREE.Group(); rot.position.set(0, 0.034, 0.2); dir.add(rot);
    for (let b = 0; b < 2; b++) add(new THREE.BoxGeometry(0.19, 0.003, 0.018), mat(0x101215, { rough: 0.5 }), rot, { ry: b * Math.PI / 2 });
    add(new THREE.CircleGeometry(0.095, 24), mat(0x9fd8ff, { add: true, opacity: 0.1 }), rot, { rx: -Math.PI / 2, y: 0.002 }).visible = true;
    add(new THREE.TorusGeometry(0.1, 0.004, 6, 28), GREY(), dir, { z: 0.2, y: 0.034, rx: Math.PI / 2 });   // aro protector
    arms.push({ pivot: arm, sx, sz, dir }); rotors.push(rot);
  });
  g.userData = {
    arms, rotors, led, cone, lamp, gim, sl, sr, thLens,
    fold: 1,
    // plegado 1 = brazos recogidos junto al fuselaje, 0 = desplegados en aspa
    setFold(f) { this.fold = f; for (const a of arms) { const open = Math.atan2(a.sx, a.sz), shut = a.sx * (Math.PI - 0.12); a.dir.rotation.y = open + (shut - open) * f; } },
    spin(t, power) { rotors.forEach((r, i) => { r.rotation.y = t * (power * 80) * (i % 2 ? 1 : -1); }); },
  };
  g.userData.setFold(1);
  return g;
}

/* textura de brillo para las firmas térmicas */
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,220,120,.85)'); gr.addColorStop(0.6, 'rgba(255,90,20,.35)'); gr.addColorStop(1, 'rgba(255,40,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* acabados del dron cuando acompaña en la mina: carenado con filos de luz, balizas en los motores y propulsión */
function decoCompa(rotors) {
  const g = new THREE.Group(), tex = glowTexture(), brillos = [], balizas = [];
  const luz = (c) => new THREE.MeshBasicMaterial({ color: c, fog: false });
  const casco = mat(0x3a414c, { metal: 0.95, rough: 0.22 });
  add(new THREE.SphereGeometry(0.085, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), casco, g, { y: 0.045, sx: 1.05, sy: 0.6, sz: 1.55 });
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.008, 0.012, 0.25), luz(0x45e6ff), g, { x: s * 0.103, y: 0.012 });
    add(new THREE.BoxGeometry(0.03, 0.016, 0.11), casco, g, { x: s * 0.116, y: -0.006, z: -0.02, rz: s * -0.3 });
  }
  add(new THREE.BoxGeometry(0.12, 0.014, 0.008), luz(0xff9a2a), g, { y: 0.02, z: -0.155 });
  add(new THREE.CylinderGeometry(0.003, 0.003, 0.075, 6), casco, g, { y: 0.13, z: -0.08 });
  balizas.push(add(new THREE.SphereGeometry(0.009, 10, 8), luz(0x45e6ff), g, { y: 0.17, z: -0.08 }));
  const sprite = (color, size, op, parent, y) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: op })); s.scale.setScalar(size); s.position.y = y; parent.add(s); return s; };
  for (const r of rotors) {
    add(new THREE.TorusGeometry(0.094, 0.0022, 6, 36), luz(0x45e6ff), r.parent, { x: r.position.x, y: r.position.y - 0.012, z: r.position.z, rx: Math.PI / 2 }).userData.deco = true;
    add(new THREE.SphereGeometry(0.012, 8, 6), casco, r, { y: 0.006 }).userData.deco = true;
    const b = sprite(0x6fd8ff, 0.13, 0.55, r.parent, r.position.y - 0.075); b.position.x = r.position.x; b.position.z = r.position.z; b.userData.deco = true; brillos.push(b);
  }
  const extras = []; for (const r of rotors) for (const o of [...r.parent.children, ...r.children]) if (o.userData.deco) extras.push(o);
  return {
    g,
    set(on) { g.visible = on; for (const o of extras) o.visible = on; },
    animar(t) { brillos.forEach((b, i) => { b.material.opacity = 0.38 + 0.18 * Math.sin(t * 19 + i * 1.7); }); balizas[0].visible = (t % 1.1) < 0.75; },
  };
}

const CSS = `
.dron-ov { position: fixed; inset: 0; z-index: 8; pointer-events: none; display: none; }
.dron-ov.show { display: block; }
.dron-ov .dv-th { position: absolute; inset: 0; backdrop-filter: grayscale(1) contrast(1.5) brightness(.72) sepia(1) hue-rotate(-40deg) saturate(3.6); opacity: 0; transition: opacity .25s; }
.dron-ov .dv-th::before { content: ''; position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(20,0,10,.6) 100%), repeating-linear-gradient(to bottom, rgba(0,0,0,.0) 0 2px, rgba(0,0,0,.14) 2px 3px); }
.dron-ov.therm .dv-th { opacity: 1; }
.dron-ov .dv-frame { position: absolute; inset: 14px; border: 1px solid rgba(160,220,255,.28); border-radius: 6px; box-shadow: inset 0 0 60px rgba(0,0,0,.35); }
.dron-ov .dv-frame::before, .dron-ov .dv-frame::after { content: ''; position: absolute; width: 26px; height: 26px; border: 2px solid rgba(170,230,255,.8); }
.dron-ov .dv-frame::before { left: -1px; top: -1px; border-right: 0; border-bottom: 0; }
.dron-ov .dv-frame::after { right: -1px; bottom: -1px; border-left: 0; border-top: 0; }
.dron-ov .dv-cross { position: absolute; left: 50%; top: 50%; width: 34px; height: 34px; margin: -17px 0 0 -17px; border: 1px solid rgba(190,235,255,.55); border-radius: 50%; }
.dron-ov .dv-cross::before { content: ''; position: absolute; left: 50%; top: -9px; bottom: -9px; width: 1px; background: rgba(190,235,255,.45); }
.dron-ov .dv-cross::after { content: ''; position: absolute; top: 50%; left: -9px; right: -9px; height: 1px; background: rgba(190,235,255,.45); }
.dron-ov .dv-top { position: absolute; top: 96px; left: 50%; transform: translateX(-50%); display: flex; gap: 10px; align-items: center; padding: 6px 16px; border-radius: 999px; background: rgba(6,12,22,.66); border: 1px solid rgba(150,215,255,.4); font: 600 13px/1 var(--f-label, system-ui); letter-spacing: .16em; color: #d6efff; text-transform: uppercase; }
.dron-ov .dv-top b { color: #7fd4ff; }
.dron-ov .dv-rec { width: 8px; height: 8px; border-radius: 50%; background: #ff3a3a; animation: dvrec 1s steps(2) infinite; }
@keyframes dvrec { 50% { opacity: .15; } }
.dron-ov .dv-bat { position: absolute; right: 32px; bottom: 34px; width: 150px; font: 600 11px/1 var(--f-label, system-ui); letter-spacing: .1em; color: #cfe6f7; }
.dron-ov .dv-bat .bar { height: 7px; margin-top: 5px; border-radius: 4px; background: rgba(255,255,255,.16); overflow: hidden; }
.dron-ov .dv-bat .bar i { display: block; height: 100%; background: #5fe08a; transition: width .2s; }
.dron-ov .dv-bat.low .bar i { background: #ff6a4a; animation: dvrec .7s steps(2) infinite; }
.dron-ov .dv-info { position: absolute; left: 34px; bottom: 34px; font: 600 11px/1.6 var(--f-label, system-ui); letter-spacing: .08em; color: #cfe6f7; text-shadow: 0 1px 3px #000; }
.dron-ov .dv-hint { position: absolute; left: 50%; bottom: 30px; transform: translateX(-50%); font: 500 11px/1 var(--f-label, system-ui); letter-spacing: .1em; color: rgba(220,240,255,.8); text-shadow: 0 1px 3px #000; white-space: nowrap; }
`;

export class Dron {
  constructor(g) {
    this.g = g;
    this.state = 'idle';       // idle | deploy | fly | return
    this.mode = 0;
    this.batt = 100;
    this.t = 0;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = -0.1;
    this.obj = buildDron(); this.obj.visible = false; g.scene.add(this.obj);
    this.sprites = []; this.tex = null;
    this.stT = 0;
    this.found = 0;
    this._lowWarn = false;
  }
  get active() { return this.state !== 'idle'; }
  get controlling() { return this.state === 'fly'; }
  get therm() { return this.state === 'fly' && this.mode === 1; }
  get led() { return this.state !== 'idle' && this.mode === 2 && this.state !== 'deploy'; }
  reset() { // al empezar un mundo: batería llena y el dron en la espalda
    this.state = 'idle'; this.mode = 0; this.batt = 100; this.obj.visible = false; this.hideOverlay(); this.setSprites(0);
    if (this.g.torch) this.g.torch.intensity = 0;
  }

  /* ---------- acompañante (mina de Rockslide): el mismo dron sigue al héroe e ilumina; no gasta tiempo ni se pilota ---------- */
  acompanar(pos) {
    this.compa = pos; this.obj.visible = true; this.obj.userData.setFold(0); this.obj.position.copy(pos); this.obj.scale.setScalar(1.25);
    if (!this.deco) { this.deco = decoCompa(this.obj.userData.rotors); this.obj.add(this.deco.g); }
    this.deco.set(true);
    if (!this.halo) { this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff0c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.55 })); this.halo.scale.setScalar(0.2); this.halo.position.set(0, -0.04, 0.12); this.obj.add(this.halo); }
    this.halo.visible = true;
  }
  seguir(pos, yaw, t, pitch = 0.12, roll = 0) {
    if (!this.compa) return;
    this.obj.position.copy(pos); this.obj.rotation.set(pitch, yaw, roll, 'YXZ');
    const O = this.obj.userData;
    O.spin(t, 1); O.cone.visible = true; O.led.material.emissiveIntensity = 3.2; O.gim.rotation.x = 0.3; this.deco.animar(t);
    O.cone.material.opacity = 0.06;
  }
  guardar() {
    if (!this.compa) return;
    this.compa = null; this.obj.visible = false; this.obj.scale.setScalar(1); if (this.halo) this.halo.visible = false; if (this.deco) this.deco.set(false); this.obj.userData.cone.visible = false; this.obj.userData.cone.material.opacity = 0.1; this.obj.userData.setFold(1);
    if (this.g.torch) this.g.torch.intensity = 0;
  }

  /* ---------- arranque / regreso ---------- */
  launch() {
    const g = this.g, p = g.player;
    if (this.compa) return { ok: false, msg: 'El dron ya te está acompañando' };
    if (p.interior) return { ok: false, msg: 'Aquí dentro no se puede desplegar' };
    if (this.state !== 'idle') return { ok: false, msg: 'El dron ya está en vuelo' };
    if (g.vehicles && g.vehicles.driving) return { ok: false, msg: 'No puedes usarlo mientras conduces' };
    if (p.swimming || p.fly) return { ok: false, msg: 'Ahora no se puede desplegar' };
    const it = g.equipo && g.equipo.items.paracaidas;
    if (it) it.obj.getWorldPosition(this.pos); else this.pos.set(p.pos.x, p.pos.y + 1.1, p.pos.z);
    this.home = this.pos.clone();
    this.auto = true; this.wp = this.planTour(); this.wi = 0; this.batt = 100;
    this.state = 'deploy'; this.stT = 0; this.mode = 0; this.vel.set(0, 0, 0);
    this.yaw = p.facing; this.pitch = -0.12;
    this.obj.visible = true; this.obj.userData.setFold(1);
    this.obj.position.copy(this.pos);
    this.showOverlay();
    ui.banner('good', '🛸 Dron de exploración', 'Despega y recorre el mapa solo · cualquier control te da el mando · E cambia de modo');
    audio.whoosh && audio.whoosh();
    return { ok: true, closeBag: true };
  }
  recall(msg) {
    if (this.state === 'idle' || this.state === 'return') return;
    this.state = 'return'; this.stT = 0;
    if (msg) ui.banner('find', '🛸 El dron regresa', msg);
    this.mode = 0; this.setSprites(0);
  }
  dock() {
    this.state = 'idle'; this.obj.visible = false; this.mode = 0; this.hideOverlay(); this.setSprites(0);
    ui.banner('good', '🛸 Dron acoplado', 'Vuelve a la espalda · empieza su recarga');
    if (this.g.prem) this.g.prem.endUse('paracaidas');
    audio.tone && audio.tone(660, 0.1, 'triangle', 0.08);
  }
  // E mientras vuela: CÁMARA → TÉRMICA → LED → REGRESAR
  cycle() {
    if (this.state !== 'fly') return false;
    this.mode = (this.mode + 1) % MODES.length;
    if (this.mode === 3) { this.recall(); return true; }
    ui.banner('good', `🛸 ${MODES[this.mode]}`, ['Vista libre desde el dron', 'Detecta firmas de calor: personas, animales y enemigos', 'Ilumina cuevas y zonas oscuras'][this.mode]);
    audio.tone && audio.tone(780, 0.07, 'square', 0.06);
    return true;
  }

  /* ---------- interfaz ---------- */
  ensureOverlay() {
    if (this.ov) return;
    if (!document.getElementById('dron-css')) { const s = document.createElement('style'); s.id = 'dron-css'; s.textContent = CSS; document.head.appendChild(s); }
    const ov = this.ov = document.createElement('div');
    ov.className = 'dron-ov';
    ov.innerHTML = '<div class="dv-th"></div><div class="dv-frame"></div><div class="dv-cross"></div><div class="dv-top"><span class="dv-rec"></span><span>DRON</span><b class="dv-mode"></b></div><div class="dv-info"></div><div class="dv-bat"><span class="dv-bt"></span><div class="bar"><i></i></div></div><div class="dv-hint"></div>';
    document.body.appendChild(ov);
    this.q = (s) => ov.querySelector(s);
  }
  showOverlay() { this.ensureOverlay(); this.ov.classList.add('show'); }
  hideOverlay() { if (this.ov) this.ov.classList.remove('show', 'therm'); }
  hud() {
    if (!this.ov) return;
    const showFull = this.state === 'fly';
    this.ov.querySelector('.dv-frame').style.display = showFull ? '' : 'none';
    this.ov.querySelector('.dv-cross').style.display = showFull ? '' : 'none';
    this.ov.classList.toggle('therm', this.therm);
    this.q('.dv-mode').textContent = MODES[this.mode];
    const b = this.q('.dv-bat'); b.classList.toggle('low', this.batt < BAT.low);
    this.q('.dv-bt').textContent = `TIEMPO DE VUELO ${Math.ceil(this.g.prem ? this.g.prem.t.paracaidas : 0)} s`;
    this.q('.bar i').style.width = Math.max(0, this.batt) + '%';
    const p = this.g.player.pos, d = Math.hypot(this.pos.x - p.x, this.pos.z - p.z), alt = this.pos.y - terrainH(this.pos.x, this.pos.z);
    this.q('.dv-info').innerHTML = `ALT ${alt.toFixed(0)} m<br>DIST ${d.toFixed(0)} / ${BAT.range} m${this.mode === 1 ? `<br>FIRMAS ${this.sigCount || 0}` : ''}`;
    this.q('.dv-hint').textContent = this.auto ? 'Recorrido automático · mueve la palanca / WASD para tomar el mando · E modo' : IS_TOUCHLIKE() ? 'Palanca: volar · Saltar: subir · Interactuar: modo' : 'WASD volar · Espacio subir · Mayús bajar · E modo';
  }

  /* ---------- por fotograma ---------- */
  update(dt, move, look) {
    const g = this.g, p = g.player;
    this.t += dt;
    const O = this.obj.userData;
    if (this.state === 'idle') return;
    if (g.state !== 'playing') { this.reset(); return; }
    this.stT += dt;
    // batería
    const P = g.prem, TT = 40;
    const extra = (this.therm ? BAT.therm : 0) + (this.mode === 2 && this.state === 'fly' ? BAT.led : 0);
    if (P && this.state !== 'return') P.t.paracaidas = Math.max(0, P.t.paracaidas - extra * dt);   // térmica y LED consumen tiempo de vuelo extra
    this.batt = P ? Math.max(0, 100 * P.t.paracaidas / TT) : this.batt;
    if (this.batt < BAT.low && !this._lowWarn && this.state === 'fly') { this._lowWarn = true; ui.banner('find', '🔋 Poco tiempo de vuelo', 'El dron regresará solo al agotarse'); }
    if (this.batt >= BAT.low + 10) this._lowWarn = false;
    if (this.batt <= 0 && this.state === 'fly') this.recall('Tiempo de vuelo agotado');

    const hover = new THREE.Vector3(p.pos.x, p.pos.y + p.H + 2.2, p.pos.z);
    if (this.state === 'deploy') {
      const u = Math.min(1, this.stT / 1.1);
      O.setFold(1 - Math.min(1, this.stT / 0.55));
      const e = u * u * (3 - 2 * u);
      this.pos.lerpVectors(this.home, hover, e);
      this.pos.x += Math.sin(this.t * 7) * 0.01;
      O.spin(this.t, Math.min(1, this.stT / 0.5));
      if (u >= 1) { this.state = 'fly'; this.vel.set(0, 0, 0); this.pitch = -0.12; }
    } else if (this.state === 'fly') {
      this.control(dt, move, look);
      O.spin(this.t, 1);
    } else if (this.state === 'return') {
      const it = g.equipo && g.equipo.items.paracaidas, back = it ? it.obj.getWorldPosition(new THREE.Vector3()) : hover;
      const to = back.clone().sub(this.pos), d = to.length();
      const sp = Math.min(12, 3 + d * 1.6);
      this.pos.addScaledVector(to.normalize(), Math.min(d, sp * dt));
      this.yaw = Math.atan2(to.x, to.z) || this.yaw;
      O.setFold(Math.max(0, Math.min(1, (1.6 - d) / 1.6)));
      O.spin(this.t, d < 0.8 ? d / 0.8 : 1);
      if (d < 0.35) { this.dock(); return; }
    }
    // modelo (en la vista del dron no se dibuja a sí mismo)
    this.obj.visible = this.state !== 'fly';
    this.obj.position.copy(this.pos);
    const sx = this.vel.x, sz = this.vel.z, fw = sx * Math.sin(this.yaw) + sz * Math.cos(this.yaw), rt = sx * -Math.cos(this.yaw) + sz * Math.sin(this.yaw);
    this.obj.rotation.set(clamp(fw * 0.03, -0.3, 0.3), this.yaw, clamp(-rt * 0.03, -0.3, 0.3), 'YXZ');
    this.obj.userData.gim.rotation.x = -this.pitch * 0.8;
    // luces de estado y foco
    O.sl.material.emissiveIntensity = O.sr.material.emissiveIntensity = 1.4 + Math.sin(this.t * 9) * 0.9;
    const led = this.mode === 2 && this.state === 'fly';
    O.cone.visible = led; O.led.material.emissiveIntensity = led ? 3.2 : 0.4;
    O.thLens.material.emissiveIntensity = this.mode === 1 ? 2 + Math.sin(this.t * 6) : 0.4;
    if (this.state === 'fly') { this.thermal(dt); this.hud(); } else { this.setSprites(0); this.hud(); }
  }

  control(dt, move, look) {
    const g = this.g, p = g.player;
    // cualquier control del jugador toma el mando; si no toca nada, el dron sigue su recorrido autónomo
    if (this.auto && (Math.hypot(move.x, move.y) > 0.25 || move.jump || move.down || Math.abs(look.dx) + Math.abs(look.dy) > 0.004)) {
      this.auto = false; ui.banner('good', '🛸 Control manual', 'Tienes el mando del dron');
    }
    let want = new THREE.Vector3();
    if (this.auto) {
      want = this.autoPilot(dt);
    } else {
      this.yaw -= look.dx * 1.0;
      this.pitch = clamp(this.pitch - look.dy * 1.0, -1.1, 0.55);
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      const fwd = move.y, str = move.x;
      want.set((sy * fwd - cy * str) * BAT.speed, 0, (cy * fwd + sy * str) * BAT.speed);
      // la cámara inclinada hacia abajo/arriba también mueve el dron en vertical
      want.y = Math.sin(this.pitch) * fwd * BAT.speed * 0.7 + ((move.jump ? 1 : 0) - (move.down ? 1 : 0)) * 6;
    }
    this.vel.x = THREE.MathUtils.damp(this.vel.x, want.x, 4, dt);
    this.vel.y = THREE.MathUtils.damp(this.vel.y, want.y, 4, dt);
    this.vel.z = THREE.MathUtils.damp(this.vel.z, want.z, 4, dt);
    const n = this.pos.clone().addScaledVector(this.vel, dt);
    // alcance máximo alrededor del héroe
    const dx = n.x - p.pos.x, dz = n.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > BAT.range) { n.x = p.pos.x + dx / d * BAT.range; n.z = p.pos.z + dz / d * BAT.range; if (!this._rangeT || this.t - this._rangeT > 4) { this._rangeT = this.t; ui.banner('find', '📡 Fuera de alcance', 'El dron no puede alejarse más del héroe'); } }
    // suelo y techo
    const gh = terrainH(n.x, n.z);
    n.y = clamp(n.y, gh + 0.9, Math.min(gh + BAT.ceil, p.pos.y + BAT.ceil));
    // colisión con sólidos del mundo (edificios, rocas, puentes…)
    const R = 0.4;
    for (const s of g.world.solidsNear(n.x - R, n.x + R, n.z - R, n.z + R, this._tmp || (this._tmp = []))) {
      if (s.tag === 'tree' && n.y > s.y1) continue;
      if (n.x > s.x0 - R && n.x < s.x1 + R && n.z > s.z0 - R && n.z < s.z1 + R && n.y > s.y0 - R && n.y < s.y1 + R) {
        // sale por el lado más cercano (o por encima)
        const up = s.y1 + R - n.y, px = Math.min(n.x - (s.x0 - R), s.x1 + R - n.x), pz = Math.min(n.z - (s.z0 - R), s.z1 + R - n.z);
        if (up < Math.min(px, pz) + 0.2) n.y = s.y1 + R; else if (px < pz) { n.x = n.x - (s.x0 - R) < s.x1 + R - n.x ? s.x0 - R : s.x1 + R; this.vel.x = 0; } else { n.z = n.z - (s.z0 - R) < s.z1 + R - n.z ? s.z0 - R : s.z1 + R; this.vel.z = 0; }
      }
    }
    this.pos.copy(n);
    // el héroe no se mueve mientras pilotas (queda quieto, protegido por el aviso de daño)
    p.vx = p.vz = 0;
  }

  /* RECORRIDO AUTÓNOMO: una ronda de puntos alrededor del héroe a distintas distancias y alturas (zonas altas para ver el panorama, bajas para
     inspeccionar). Entre punto y punto el dron vira suave, sube y baja con el terreno y mira hacia donde va. */
  planTour() {
    const p = this.g.player.pos, base = this.g.player.facing, wp = [];
    const R = [26, 44, 58, 34, 52, 24, 40], H = [9, 20, 30, 12, 26, 8, 18];
    for (let i = 0; i < R.length; i++) {
      const a = base + i * (Math.PI * 2 / R.length) * 1.0 + (i % 2 ? 0.25 : -0.15);
      wp.push({ x: p.x + Math.sin(a) * R[i], z: p.z + Math.cos(a) * R[i], h: H[i] });
    }
    return wp;
  }
  autoPilot(dt) {
    const wp = this.wp[this.wi];
    if (!wp) { this.recall('Recorrido terminado'); return new THREE.Vector3(); }
    const gh = terrainH(wp.x, wp.z), ty = gh + wp.h;
    const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z, dy = ty - this.pos.y, dh = Math.hypot(dx, dz);
    if (dh < 4 && Math.abs(dy) < 3) { this.wi++; return new THREE.Vector3(this.vel.x, 0, this.vel.z); }
    const sp = BAT.speed * (dh < 12 ? 0.55 + dh / 27 : 1);
    const want = new THREE.Vector3(dx / dh * sp, clamp(dy * 0.8, -5, 5), dz / dh * sp);
    // vira suave hacia el rumbo y mira un poco hacia el suelo que sobrevuela
    const hd = Math.atan2(dx, dz); let da = hd - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
    this.yaw += da * Math.min(1, dt * 1.8);
    const tp = clamp(-Math.atan2(this.pos.y - gh, 14) * 0.9 + Math.sin(this.t * 0.6) * 0.06, -0.5, 0.1);
    this.pitch = THREE.MathUtils.damp(this.pitch, tp, 2, dt);
    return want;
  }

  /* cámara: la vista del dron (se aplica después de la cámara de seguimiento) */
  camera(cam) {
    if (this.state !== 'fly') return;
    const cp = Math.cos(this.pitch);
    cam.position.copy(this.pos).add(new THREE.Vector3(0, -0.03, 0));
    cam.lookAt(this.pos.x + Math.sin(this.yaw) * cp, this.pos.y + Math.sin(this.pitch), this.pos.z + Math.cos(this.yaw) * cp);
    if (Math.abs(cam.fov - 72) > 0.1) { cam.fov = 72; cam.updateProjectionMatrix(); }
    this._camFov = true;
  }
  restoreCamera(cam, fov) { if (this._camFov) { this._camFov = false; cam.fov = fov; cam.updateProjectionMatrix(); } }

  /* ---------- 2. visión térmica ---------- */
  setSprites(n) { for (let i = 0; i < this.sprites.length; i++) this.sprites[i].visible = i < n; }
  sprite(i) {
    if (!this.sprites[i]) {
      if (!this.tex) this.tex = glowTexture();
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
      s.renderOrder = 30; this.g.scene.add(s); this.sprites[i] = s;
    }
    return this.sprites[i];
  }
  thermal(dt) {
    if (this.mode !== 1) { this.setSprites(0); this.sigCount = 0; return; }
    const g = this.g, dp = this.pos, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let n = 0, hot = 0;
    const put = (x, y, z, size, color) => { const s = this.sprite(n++); s.position.set(x, y, z); s.scale.setScalar(size * 1.5 * (1 + 0.1 * Math.sin(this.t * 6 + n))); s.material.color.setHex(color); s.visible = true; };
    for (const v of g.victims) {
      if (v.state !== 'waiting' && v.state !== 'drowning') continue;
      const dx = v.wpos.x - dp.x, dz = v.wpos.z - dp.z, d = Math.hypot(dx, dz);
      if (d > 65) continue;
      put(v.wpos.x, v.wpos.y + 0.9, v.wpos.z, v.hidden ? 2.6 : 2.0, v.hidden ? 0xffffff : 0xffc850);
      hot++;
      // una persona oculta dentro del cono del sensor y a menos de 34 m queda descubierta de verdad
      if (v.hidden && d < 34 && d > 0.5 && (dx * fx + dz * fz) / d > 0.4) g.reveal(v);
    }
    const foes = g.combat ? g.combat.enemies() : [];
    for (const e of foes) {
      if (!e.pos || (e.hp !== undefined && e.hp <= 0)) continue;
      const d = Math.hypot(e.pos.x - dp.x, e.pos.z - dp.z);
      if (d > 65) continue;
      put(e.pos.x, e.pos.y + (e.radius || 0.6) + 0.4, e.pos.z, 2.2 + (e.radius || 0.6), 0xff4020); hot++;
    }
    const egg = g.prem && g.prem.egg && g.prem.egg();
    if (egg && Math.hypot(egg.x - dp.x, egg.z - dp.z) < 55) { put(egg.x, (egg.y || terrainH(egg.x, egg.z)) + 0.6, egg.z, 2.4 + Math.sin(this.t * 4) * 0.5, 0xff40d0); hot++; }
    this.setSprites(n);
    this.sigCount = hot;
  }

  /* ---------- 3. foco LED: reutiliza la linterna del juego (número fijo de luces) ---------- */
  applyLight(torch, target, real) {
    if (this.compa) { // alumbra al héroe desde el dron (la roca tiene su propio sombreado en mina.js)
      const h = this.g.player.pos;
      torch.position.copy(this.compa); target.position.set(h.x, h.y + 0.6, h.z);
      torch.intensity = THREE.MathUtils.damp(torch.intensity, 28, 8, real);
      return true;
    }
    if (!this.led) return false;
    const fx = Math.sin(this.yaw) * Math.cos(this.pitch), fy = Math.sin(this.pitch), fz = Math.cos(this.yaw) * Math.cos(this.pitch);
    torch.position.copy(this.pos);
    target.position.set(this.pos.x + fx * 16, this.pos.y + fy * 16, this.pos.z + fz * 16);
    torch.intensity = THREE.MathUtils.damp(torch.intensity, 160, 8, real);
    const g = this.g;
    for (const v of g.victims) {
      if (!v.hidden || v.state !== 'waiting') continue;
      const dx = v.wpos.x - this.pos.x, dz = v.wpos.z - this.pos.z, dy = v.wpos.y + 0.8 - this.pos.y, d = Math.hypot(dx, dz, dy);
      if (d < 28 && d > 0.5 && (dx * fx + dy * fy + dz * fz) / d > 0.82) g.reveal(v);
    }
    return true;
  }
}
const IS_TOUCHLIKE = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
