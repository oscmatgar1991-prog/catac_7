// VARIANTES DE DOBLE CLIC de las habilidades especiales. No sustituyen nada: el clic simple sigue lanzando la
// habilidad original y estas clases la EXTIENDEN. Se registran desde hero.js (especiales(SKILLS, ...)).
import { geiserNilo } from './geiser_nilo.js';
import { corrientesNilo, prisionAgua, reventon } from './aguagfx.js';
import { anticipoAgua } from './anticipo.js';
import { colaKairo, grietas } from './colafx.js';
import { fuegoKairo } from './fuegokairo.js';
import * as THREE from 'three';
import { OjoDesierto, estallar, polvo } from './ojodesierto.js';
import { Cinta } from './dona_vfx.js';
import { mkSplashFront } from '../eventos.js';
import { GEOS, COLORS } from '../characters/kyratails.js';
import { V, ease, clamp, lerp } from './base.js';
import { Skill } from './base.js';
import { LeafStorm } from './magicfx.js';
import { GroundSwirl } from './swirl.js';
import { glowSprite } from '../blobfx.js';
import { BUTTON_TIMES } from './config.js';
import { Audio3D as audio } from '../audio.js';
import { ui } from '../ui.js';
import { PCT_ATRAPADO } from '../combat.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// resistencia según la categoría del enemigo (soldado · jefe de soldados · jefe de zona)
export const rango = (t) => (t.heavy ? 'jefe' : t.kind === 'bruto' ? 'capitan' : 'soldado');

/* ---------- CAPTURA: deja a un enemigo retenido (y elevado) sin romper su IA; al soltarlo todo vuelve a su sitio ---------- */
export function retener(combat, t, secs, { lift = 0.9, giro = 0, onUpdate, onRelease } = {}) {
  if (!t || t.prop || t.dead || t.held) return false;
  t.held = true;
  let age = 0, done = false;
  const h = {
    life: secs,
    update(dt) {
      if (done) return; // ya soltado: no volver a levantarlo
      if (t.dead) { this.life = 0; return; }
      age += dt;
      const up = ease(clamp(age / 0.45, 0, 1)), down = ease(clamp((secs - age) / 0.25, 0, 1));
      t.liftY = lift * up * down + Math.sin(age * 4) * 0.06 * up;
      t.liftSpin = (t.liftSpin || 0) + giro * dt;
      t.st.root = Math.max(t.st.root, 0.15);
      // jefe de zona: se queda TAMBALEÁNDOSE (la misma reacción que ya tiene a un golpe fuerte); no pierde ninguna mecánica
      if (t.heavy && t.state === 'stagger') t.stateT = Math.min(t.stateT, 0.1);
      if (onUpdate) onUpdate(dt, age, secs);
    },
    end() {
      if (done) return;
      done = true;
      t.held = false; t.liftY = 0; t.liftSpin = 0;
      if (onRelease) onRelease();
    },
  };
  combat.linger(h);
  // interrumpe lo que estaba haciendo
  if (t.heavy) { if (['idle', 'recover', 'tg_charge', 'tg_slam', 'guard', 'charge'].includes(t.state) && !(t.introHold > 0)) { t.state = 'stagger'; t.stateT = 0; if (t.ringMesh) t.ringMesh.visible = false; if (t.arrowMesh) t.arrowMesh.visible = false; } }
  else if (t.setState) t.setState('move');
  return h; // poner h.life = 0 lo suelta antes
}

/* ---------- salpicadura con el MODELO ORIGINAL (AGUA_SALPICADURA): brota, se abre y se hunde; null si no está cargado ---------- */
export function salpicadura(skill, x, y, z, { h = 2.2, w = 1.8, dur = 0.9, delay = 0 } = {}) {
  const g = mkSplashFront(w, h, 1);
  if (!g) return null;
  const water = skill.g.world.waterY;
  g.position.set(x, Math.max(y, water ?? y), z); // nace en la superficie del agua si la hay
  g.rotation.y = rnd(0, TAU);
  g.visible = false;
  skill.vfx.add(g, dur + delay, (it) => {
    const u = (it.t - delay) / dur;
    g.visible = u > 0 && u < 1;
    if (!g.visible) return;
    const rise = u < 0.35 ? ease(u / 0.35) : 1 - ease((u - 0.35) / 0.65);
    g.scale.set(0.45 + 0.85 * ease(u), 0.05 + rise, 0.45 + 0.85 * ease(u));
    g.rotation.y += 0.02;
  });
  return g;
}

/* ---------- NILO: BLINK + ONDA HIDRÁULICA ---------- */
function blinkOnda(BlinkSkill) {
  return class BlinkOndaSkill extends BlinkSkill {
    // no se teletransporta (eso es del Blink de un clic): no necesita buscar un destino libre
    begin() { this.start(); return true; }
    build() {
      const d = this.def, pose = this.pose;
      const gs = (dt, fase, k) => this.geiser && this.geiser.tick(dt, fase, k);
      return [
        // ENTRADA: el agua se arremolina bajo sus pies y un géiser lo eleva; después, la onda de burbujas de siempre
        { name: 'concentrar', dur: 0.35, enter: this.enterGeiser, tick: (dt, k) => { pose.sy = 1 - 0.09 * ease(k); gs(dt, 'concentrar', k); } },
        { name: 'geiser', dur: 0.55, enter: () => { this.shake(0.22); audio.splash(); audio.noiseBurst(0.7, 900, 0.5, 'lowpass'); this.vfx.ring(this.p.pos.x, null, this.p.pos.z, { r0: 0.4, r1: 3.4, dur: 0.5, color: 0xe8fbff }); }, tick: (dt, k) => { pose.sy = k < 0.3 ? lerp(0.91, 1.1, k / 0.3) : lerp(1.1, 1, ease((k - 0.3) / 0.7)); pose.rx = -0.1 * Math.sin(Math.PI * k); gs(dt, 'subir', k); } },
        { name: 'cargar', dur: d.chargeT, enter: this.enterCargar, tick: (dt, k) => {
          gs(dt, 'arriba', k);
          // concentra el agua: baja su centro con suavidad y, al final, se alza para soltarla
          const baja = ease(Math.min(1, k / 0.7)), sube = ease(clamp((k - 0.78) / 0.22, 0, 1));
          pose.sy = lerp(1 - 0.07 * baja, 0.95, sube); pose.rx = lerp(-0.05 * baja, 0.07, sube);
        } },
        { name: 'onda', dur: d.waveT, enter: () => { if (this.geiser) this.geiser.soltar(); this.enterOnda(); }, tick: (dt, k) => { this.tickOnda(dt, k); gs(dt, 'onda', k); } },
        { name: 'recuperacion', dur: d.recover, enter: () => this.lock(false), tick: (dt, k) => { pose.sy = lerp(1.03, 1, k); pose.rx = 0; gs(dt, 'onda', 1); } },
        // el géiser pierde presión y desciende con suavidad
        { name: 'descenso', dur: 0.55, tick: (dt, k) => {
          pose.sy = k < 0.8 ? 1.03 : 1 - 0.09 * Math.sin(Math.PI * clamp((k - 0.8) / 0.2, 0, 1)); gs(dt, 'bajar', k);
          if (k >= 0.85 && !this.posado) { this.posado = true; if (this.geiser && this.geiser.alto > 0.3) { this.geiser.aterriza(); audio.splash(); } }
        }, exit: () => { pose.sy = 1; if (this.geiser) { this.geiser.fin(); this.geiser = null; } } },
      ];
    }
    enterGeiser() {
      this.geiser = geiserNilo(this); this.posado = false;
      audio.whoosh();
      // piernas recogidas y cola arrastrada por el agua mientras está en el aire
      let t = 0;
      this.setBones((B, dt, tt, fx) => { t += dt; const a = ease(clamp(t / 0.9, 0, 1)); this.posturaAire(B, fx, t, a); for (const [S, k] of [['L', 1], ['R', -1]]) { fx.rot(B[`upper_arm_${S}`], 0, 0, 1, k * 0.9 * a); fx.rot(B[`forearm_${S}`], 1, 0, 0, -0.5 * a); } });
    }
    posturaAire(B, fx, t, peso = 1) {
      const q = this.geiser ? this.geiser.aire * peso : 0, agacha = this.geiser && this.stageName === 'concentrar' ? peso : 0;
      const gira = (n, x) => { if (B[n] && x) fx.rot(B[n], 1, 0, 0, x); };
      gira('thigh_L', -0.65 * q - 0.3 * agacha); gira('shin_L', 1.05 * q + 0.55 * agacha);
      gira('thigh_R', -0.2 * q - 0.3 * agacha); gira('shin_R', 0.55 * q + 0.55 * agacha);
      gira('foot_L', 0.35 * q); gira('foot_R', 0.3 * q);
      for (let i = 1; i <= 6; i++) gira(`tail_${i}`, (0.14 + 0.1 * Math.sin(t * 9 - i * 0.8)) * q);
    }
    cleanup() { if (super.cleanup) super.cleanup(); if (this.geiser) { this.geiser.fin(); this.geiser = null; } }
    enterCargar() {
      const d = this.def, c = this.p.pos.clone();
      this.lock(true); audio.whoosh();
      // la corriente sale de Nilo hacia cada enemigo y llega JUSTO cuando la onda lo alcanza (momento de la captura)
      const blancos = this.combat.inCircle(c.x, c.z, d.waveR).filter((t) => !t.prop && !t.dead).map((t) => {
        const falta = clamp((Math.hypot(t.pos.x - c.x, t.pos.z - c.z) - t.radius - 0.6) / (d.waveR - 0.6), 0, 1);
        return { t, llega: d.chargeT + (1 - Math.sqrt(1 - falta)) * d.waveT };
      });
      const enAlto = c.clone(); enAlto.y += this.geiser ? this.geiser.alto : 0; // las corrientes salen de donde está él ahora
      corrientesNilo(this, enAlto, blancos, d.chargeT + d.waveT + 0.35);
      anticipoAgua(this, d.chargeT);
      if (this.geiser) this.geiser.romper();
      // brazos: se elevan, hacen girar el agua en círculos frente al pecho, se recogen y la empujan hacia delante
      let t = 0;
      this.setBones((B, dt, tt, fx) => {
        t += dt;
        const u = clamp(t / d.chargeT, 0, 1);
        const junta = ease(clamp(u / 0.35, 0, 1)), dirige = ease(clamp((u - 0.78) / 0.22, 0, 1)), suelta = 1 - ease(clamp((t - d.chargeT - d.waveT) / d.recover, 0, 1));
        const gira = junta * (1 - dirige), a = t * 11;
        for (const [S, k] of [['L', 1], ['R', -1]]) {
          fx.rot(B[`upper_arm_${S}`], 1, 0, 0, (-0.75 * junta - 0.65 * dirige + 0.22 * Math.sin(a) * k * gira) * suelta);
          fx.rot(B[`upper_arm_${S}`], 0, 0, 1, k * (0.6 * junta - 0.35 * dirige + 0.16 * Math.cos(a) * gira) * suelta);
          fx.rot(B[`forearm_${S}`], 1, 0, 0, (-1.15 * junta + 0.95 * dirige) * suelta);
        }
        fx.rot(B.chest || B.spine, 1, 0, 0, (-0.14 * junta + 0.34 * dirige) * suelta);
        fx.rot(B.chest || B.spine, 0, 1, 0, 0.1 * Math.sin(a * 0.5) * gira);
        fx.rot(B.head, 1, 0, 0, (0.12 * junta - 0.2 * dirige) * suelta);
        this.posturaAire(B, fx, 0.9 + t);
      });
    }
    enterOnda() {
      const d = this.def, c = this.p.pos.clone();
      this.origin = c; this.done = new Set();
      this.shake(0.28);
      audio.splash(); audio.noiseBurst(0.5, 500, 0.6, 'lowpass');
      for (let i = 0; i < 2; i++) this.vfx.ring(c.x, null, c.z, { r0: 0.4, r1: d.waveR * (1 - i * 0.25), dur: d.waveT + i * 0.2, color: i ? 0x49b8ff : 0xe8fbff, opacity: i ? 0.3 : 0.45 });
      // corona de salpicaduras (modelo original) que brota al paso de la onda
      for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 7; i++) {
        const a = (i + ring * 0.5) / 7 * TAU, r = d.waveR * (ring ? 0.85 : 0.45), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        salpicadura(this, x, this.p.floorY(x, z, c.y + 1.5), z, { h: ring ? 0.55 : 0.8, w: 1.1, delay: d.waveT * (ring ? 0.55 : 0.2), dur: 0.6 });
      }
    }
    tickOnda(dt, k) {
      const d = this.def, c = this.origin, r = 0.6 + (d.waveR - 0.6) * (1 - (1 - k) * (1 - k));
      this.pose.sy = lerp(0.95, 1.03, ease(Math.min(1, k * 2.5))); this.pose.rx = 0.07 * (1 - ease(Math.min(1, k * 2.5)));
      for (let i = 0; i < 2; i++) { const a = rnd(0, TAU); this.g.fx.spray(c.x + Math.cos(a) * r, c.y + rnd(0.2, 1.4), c.z + Math.sin(a) * r, Math.cos(a) * 3, rnd(1, 4), Math.sin(a) * 3, 1); }
      for (const t of this.combat.inCircle(c.x, c.z, r)) {
        if (this.done.has(t)) continue; // una sola vez por enemigo
        this.done.add(t);
        this.atrapar(t, c);
      }
    }
    atrapar(t, c) {
      const d = this.def, kind = rango(t), { dx, dz } = this.awayFrom(t, c.x, c.z);
      this.hit(t, d.damage[kind]);
      if (t.prop || t.dead) return;
      this.combat.push(t, dx, dz, 4);
      const secs = d.hold[kind], alto = t.heavy ? t.S.height : t.barH || 1.6, R = alto * (t.heavy ? 0.6 : 0.56);
      const fx = this.g.fx, vfx = this.vfx;
      const prision = prisionAgua(this, R, alto, kind !== 'soldado');
      let destello = false;
      const ok = retener(this.combat, t, secs, {
        lift: t.heavy ? 0.45 : 1.0, giro: t.heavy ? 0 : 0.7,
        onUpdate: (dt, age, total) => {
          // DAÑO PROGRESIVO mientras dura la burbuja: soldado 100 %, jefe de soldados 50 %, jefe de zona 10 % de su vida máxima, repartido en todo el atrapamiento
          if (t.hpMax > 0) this.combat.drain(t, PCT_ATRAPADO[kind] * t.hpMax * 1.001 * dt / total);
          const grow = ease(clamp((age - 0.15) / 0.45, 0, 1)), crack = ease(clamp((age - (total - 0.7)) / 0.6, 0, 1));
          const vib = crack * 0.07;
          prision.actualiza(dt, { x: t.pos.x + rnd(-vib, vib), y: t.pos.y, z: t.pos.z + rnd(-vib, vib), cy: t.pos.y + lerp(0.1, (t.liftY || 0) + alto * 0.5, grow), edad: age, total });
          if (!destello && grow >= 1) { destello = true; audio.sfx('chime'); }
          if (Math.random() < 0.25) fx.spray(t.pos.x + rnd(-R, R) * 0.7, t.pos.y + 0.15, t.pos.z + rnd(-R, R) * 0.7, 0, rnd(0.5, 2), 0, 0.6);
        },
        onRelease: () => {
          if (this.g.cores) this.g.cores.bubbleRelease(null, V(t.pos.x, t.pos.y + (t.liftY || 0) + alto * 0.5, t.pos.z), R);
          fx.splash(t.pos.x, t.pos.y + alto * 0.5, t.pos.z, 24, 1.3);
          vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.3, r1: R * 2.6, dur: 0.45, color: 0xbfeaff });
          salpicadura(this, t.pos.x, t.pos.y, t.pos.z, { h: alto * 1.1, w: R * 1.8, dur: 0.7 });
          audio.splash();
          if (!t.dead) this.combat.slow(t, 0.5, 1.2); // recupera el control poco a poco
          prision.quitar();
          reventon(this, t.pos.x, t.pos.y + (t.liftY || 0) + alto * 0.5, t.pos.y, t.pos.z, R, kind !== 'soldado');
          this.shake(kind === 'jefe' ? 0.3 : 0.18);
        },
      });
      if (!ok) prision.quitar();
    }
  };
}

/* ---------- KYRA: CONGELACIÓN + FUSIÓN DE LAS CUATRO COLAS ---------- */
const ESTACIONES = [['pink', 'spring', 0xff8ad0], ['red', 'summer', 0xff5a2a], ['orange', 'autumn', 0xffa030], ['blue', 'winter', 0x6ad0ff]];
// cinta de luz que deja la punta de una cola: el arco de su color en el aire
function cinta(scene, color, n = 26) {
  const pos = new Float32Array(n * 2 * 3), col = new Float32Array(n * 2 * 3), ix = [], c = new THREE.Color(color), pts = [];
  for (let i = 0; i < n; i++) {
    const a = 1 - i / (n - 1);
    for (let j = 0; j < 2; j++) col.set([c.r * a, c.g * a, c.b * a], (i * 2 + j) * 3);
    if (i < n - 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geo = new THREE.BufferGeometry(); geo.setIndex(ix);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; scene.add(mesh);
  return {
    add(p, ancho) {
      pts.unshift(p.clone()); if (pts.length > n) pts.pop();
      for (let i = 0; i < n; i++) { const q = pts[Math.min(i, pts.length - 1)], w = ancho * (1 - i / n); pos.set([q.x, q.y - w, q.z, q.x, q.y + w, q.z], i * 6); }
      geo.attributes.position.needsUpdate = true;
    },
    opacidad(o) { mat.opacity = o; },
    kill() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}
// núcleo cristalino de las cuatro estaciones
function nucleo(scene) {
  const g = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), P = geo.attributes.position, col = new Float32Array(P.count * 3), c = new THREE.Color();
  for (let f = 0; f < P.count; f += 3) {
    const a = Math.atan2(P.getZ(f) + P.getZ(f + 1) + P.getZ(f + 2), P.getX(f) + P.getX(f + 1) + P.getX(f + 2));
    c.setHex(ESTACIONES[Math.floor((a / TAU + 0.5) * 4) % 4][2]);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (f + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const cristal = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, toneMapped: false }));
  const jaula = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  jaula.scale.setScalar(1.18);
  const halo = glowSprite(0xfff0e0); halo.scale.setScalar(2.6); halo.material.opacity = 0.55; halo.visible = true;
  const aros = ESTACIONES.map(([, , col], i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(1.5 + i * 0.16, 0.035, 6, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.set(i * 0.8, i * 1.3, 0); g.add(m); return m; });
  g.add(cristal, jaula, halo);
  g.traverse((o) => { o.userData.own = true; });
  scene.add(g);
  return {
    g,
    update(dt, escala) { g.scale.setScalar(Math.max(0.001, escala)); cristal.rotation.y += dt * 3; jaula.rotation.y -= dt * 2; jaula.rotation.x += dt; aros.forEach((m, i) => { m.rotation.x += dt * (2 + i); m.rotation.y += dt * (1.5 + i * 0.7); }); },
    kill() { scene.remove(g); geo.dispose(); cristal.material.dispose(); jaula.material.dispose(); halo.material.dispose(); for (const m of aros) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
// fragmentos cristalinos que estallan al fracturarse el hielo
function fragmentos(vfx, at, n) {
  const inst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xd8f4ff, emissive: 0x2a86c0, roughness: 0.12, metalness: 0.2 }), n);
  const P = Array.from({ length: n }, () => ({ a: rnd(0, TAU), v: rnd(1.5, 6), vy: rnd(2, 8), s: rnd(0.05, 0.15), w: rnd(4, 12) })), o = new THREE.Object3D(), c = at.clone();
  inst.frustumCulled = false; inst.userData.temp = true;
  vfx.add(inst, 1.1, (it) => {
    const t = it.t;
    P.forEach((q, i) => {
      o.position.set(c.x + Math.cos(q.a) * q.v * t, c.y + q.vy * t - 10 * t * t, c.z + Math.sin(q.a) * q.v * t);
      o.rotation.set(t * q.w, q.a, t * q.w * 0.6); o.scale.set(q.s, q.s * 2, q.s).multiplyScalar(Math.max(0.001, 1 - t / 1.1)); o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
  });
}

function fusionColas(Skill) {
  return class FusionColasSkill extends Skill {
    begin() { this.start(); return true; }
    build() {
      const d = this.def;
      return [
        { name: 'despertar', dur: d.wakeT, enter: this.enterWake, tick: this.tickWake },
        { name: 'ciclo', dur: d.cycleT || 3.2, enter: this.enterCycle, tick: this.tickCycle },
        { name: 'danza', dur: d.danceT, enter: () => this.sfx('shimmer'), tick: this.tickDance },
        { name: 'convergencia', dur: d.convT, enter: this.enterConv, tick: this.tickConv },
        { name: 'nucleo', dur: d.coreT, enter: this.enterCore, tick: this.tickCore },
        { name: 'explosion', dur: d.blastT, enter: this.enterBlast, tick: this.tickBlast },
        { name: 'recuperacion', dur: d.backT, tick: this.tickBack, exit: this.soltar },
      ];
    }
    tips() {
      const kt = this.p.model.kyraTails, p = this.p;
      return ESTACIONES.map(([color], i) => {
        const T = kt && kt.tails.find((t) => t.color === color);
        return T ? T.tip.clone() : V(p.pos.x + Math.cos(i * TAU / 4), p.pos.y + p.H, p.pos.z + Math.sin(i * TAU / 4));
      });
    }
    // punto de unión: detrás y por encima de ella, al alcance de las cuatro colas
    punto() {
      const p = this.p, kt = p.model.kyraTails;
      let L = p.H * 0.7;
      const T = kt && kt.tails[0];
      if (T) { const a = new THREE.Vector3(), b = new THREE.Vector3(); let s = 0; T.chain[0].getWorldPosition(a); for (const bone of [...T.chain.slice(1), T.end]) { bone.getWorldPosition(b); s += a.distanceTo(b); a.copy(b); } if (s > 0.1) L = s; }
      return V(p.pos.x - Math.sin(p.facing) * L * 0.55, p.pos.y + p.H * 0.35 + L * 0.75, p.pos.z - Math.cos(p.facing) * L * 0.55);
    }
    camara(on) {
      const ch = this.g.chase;
      if (on) {
        if (this.distAntes === undefined) { this.distAntes = ch.distTarget; this.pitchAntes = ch.pitch; }
        ch.distTarget = this.p.cam.dist * 0.72;
      } else if (this.distAntes !== undefined) { ch.distTarget = this.distAntes; ch.pitch = this.pitchAntes; this.distAntes = undefined; }
    }
    // giro suave hasta verla de tres cuartos por detrás, donde las cuatro colas se ven enteras
    encuadrar(dt) {
      const ch = this.g.chase, k = Math.min(1, dt * 3.5), want = this.p.facing + Math.PI + 0.75;
      ch.yaw += Math.atan2(Math.sin(want - ch.yaw), Math.cos(want - ch.yaw)) * k;
      ch.pitch = lerp(ch.pitch, 0.22, k);
    }
    enterWake() {
      this.lock(true);
      this.fur = { k: 0.2, col: 0xffffff, rain: true };
      this.fuse = this.p.model.tailFuse = { rise: {}, conv: 0, spin: 0, dance: 0, clock: 0, helix: 0.5, core: null };
      this.woke = 0;
      this.amb = this.v2.ambience({ color: '#3a2a5a', alpha: 0.14, blend: 'multiply', exposure: 0.88, dur: 3.6, fin: 0.4, fout: 0.8 });
      this.cintas = ESTACIONES.map(([, , col]) => this.track(cinta(this.g.scene, col)));
      // brazos ligeramente abiertos, torso y cabeza acompañan
      this.setBones((B, dt, t, fx) => {
        const s = this.stageName, k = ease(this.stageK);
        const abre = s === 'despertar' ? k : s === 'recuperacion' ? 1 - k : s === 'explosion' ? 1.4 : 1;
        fx.rot(B.upper_arm_L, 0, 0, 1, 0.5 * abre); fx.rot(B.upper_arm_R, 0, 0, 1, -0.5 * abre);
        fx.rot(B.chest, 1, 0, 0, s === 'convergencia' ? -0.12 * k : s === 'nucleo' ? -0.12 - 0.08 * k : s === 'explosion' ? 0.18 * (1 - k) : 0);
        fx.rot(B.head, 1, 0, 0, s === 'convergencia' || s === 'nucleo' ? -0.15 : 0);
      });
      this.camara(true);
      this.sfx('shimmer');
    }
    estela(i, at, n = 1) {
      const fx = this.g.fx, col = COLORS[ESTACIONES[i][1]];
      for (let k = 0; k < n; k++) fx.sparkle(at.x + rnd(-0.25, 0.25), at.y + rnd(-0.2, 0.3), at.z + rnd(-0.25, 0.25), col[Math.floor(Math.random() * col.length)], 0.8);
      if (i === 1 && Math.random() < 0.4) fx.flame(at.x, at.y, at.z, 0.5, 0.15);
      if (i === 3 && Math.random() < 0.25) fx.iceShard(at.x, at.y, at.z, 0.5);
    }
    arcos(o = 1) {
      const tips = this.tips();
      this.cintas.forEach((c, i) => { c.add(tips[i], 0.045 * o); c.opacidad(0.75 * o); });
      return tips;
    }
    tickWake(dt, k) {
      this.encuadrar(dt);
      const tips = this.arcos(k);
      ESTACIONES.forEach(([color, , col], i) => {
        const u = ease(clamp(k * 4.6 - i, 0, 1)); // una cola tras otra
        this.fuse.rise[color] = u;
        if (u > 0.3) this.estela(i, tips[i], 1);
        if (u > 0.5 && this.woke === i) { this.woke++; this.vfx.orb(tips[i].clone(), { r: 0.28, color: col, life: 0.3 }); this.sfx('chime'); }
      });
      this.fur.k = 0.25 + 0.3 * k;
      this.pose.dy = 0.08 * k;
    }
    /* ---------- CICLO DE LAS CUATRO ESTACIONES: la cúpula de aurora congela todo el radio y la zona recorre
       primavera → verano → otoño → invierno (el color del terreno, las partículas y el daño cambian en cada una) ---------- */
    enterCycle() {
      const d = this.def, p = this.p, R = d.blastR;
      this.c0 = p.pos.clone(); this.estacion = -1;
      if (this.g.frost) this.g.frost.start((d.cycleT || 3.2) + d.wakeT * 0 + d.danceT + d.convT + d.coreT + 0.4, { fin: 0.5, fout: 0.9, area: { center: () => this.c0, r: R, speed: 16, bossK: 0.4, dmgPct: true, sinJefe: true } });
      // gran cúpula de aurora (verde, cian y violeta) sobre toda la zona
      if (this.v2 && this.v2.shell) this.v2.shell(V(p.pos.x, p.pos.y + 0.2, p.pos.z), { r: R, color: 0x40ffd0, rim: 0xa070ff, opacity: 0.35, life: (d.cycleT || 3.2) + 0.4 });
      [0x3a8cff, 0x40f0ff, 0x40ffd0, 0xa070ff].forEach((col, i) => this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.4, r1: R * (1 - i * 0.05), dur: 0.6 + i * 0.1, color: col, opacity: 0.6 }));
      this.sfx('aurora');
      ui.banner('find', '🌌 Aurora Polar', 'El Ciclo de las Cuatro Estaciones: todo lo que toca la aurora se congela…');
    }
    tickCycle(dt, k) {
      this.encuadrar(dt);
      const d = this.def, p = this.p, R = d.blastR, c = this.c0, fx = this.g.fx, vfx = this.vfx;
      const s = Math.min(3, Math.floor(k * 4)); // 0 primavera · 1 verano · 2 otoño · 3 invierno
      this.fuse.clock += dt; this.fuse.dance = 0.5; this.fur.k = 0.55;
      this.arcos(0.7).forEach((at, i) => this.estela(i, at, 1));
      this.pose.dy = 0.1;
      if (s !== this.estacion) {
        this.estacion = s;
        const T = [['🌸 Primavera', 'Raíces y flores brotan y estallan', '#ff9ad0', 0xff9ad0], ['☀️ Verano', 'Llamas solares y explosiones de sol', '#ffb020', 0xffb020], ['🍂 Otoño', 'Remolinos de hojas y viento', '#c8601a', 0xe07a20], ['❄️ Invierno', 'Tormenta polar y lanzas de hielo', '#8ad0ff', 0x9fe0ff]][s];
        ui.banner('find', T[0], T[1]);
        this.estAmb = this.v2.ambience({ color: T[2], alpha: 0.2, blend: 'multiply', exposure: 0.95, dur: (d.cycleT || 3.2) / 4 + 0.3, fin: 0.25, fout: 0.3 });
        vfx.ring(c.x, null, c.z, { r0: 0.5, r1: R, dur: 0.7, color: T[3], opacity: 0.8 });
        this.shake(0.15); this.sfx('chime');
        // golpe de la estación: a todo lo que haya en el radio
        for (const t of this.combat.inCircle(c.x, c.z, R)) {
          this.hit(t, [3, 3, 3, 4][s]);
          if (!t.prop && !t.dead) { if (s === 0) this.combat.root(t, 1.5); if (s === 2) { const { dx, dz } = this.awayFrom(t, c.x, c.z); this.combat.push(t, -dx, -dz, 4); } }
        }
      }
      // partículas de la estación repartidas por TODA la zona
      const n = navigator.maxTouchPoints > 0 ? 3 : 6;
      for (let i = 0; i < n; i++) {
        const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * R, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, y = this.gy(x, z);
        if (s === 0) { fx.sparkle(x, y + rnd(0.2, 2.2), z, [0xff9ad0, 0xffffff, 0x7be08a][i % 3], 0.9); if (Math.random() < 0.15) fx.gem(x, y + 0.2, z); }
        else if (s === 1) { fx.flame(x, y + 0.1, z, 0.9, 0.3); if (Math.random() < 0.1) vfx.orb(V(x, y + 0.6, z), { r: 0.3, color: 0xffd060, life: 0.25, grow: 3 }); }
        else if (s === 2) { fx.sparkle(x, y + rnd(0.5, 3), z, [0xe07a20, 0xc84a10, 0xf0b030][i % 3], 2.2); if (Math.random() < 0.2) fx.dustPuff(x, y + 0.2, z, 0.8); }
        else { fx.snow(x, y + rnd(1, 4), z); if (Math.random() < 0.3) fx.iceShard(x, y + 0.3, z, 0.8); if (Math.random() < 0.15) this.v2.beam(V(x, y + 5, z), V(x, y, z), { r: 0.06, color: 0xcfefff, opacity: 0.8, life: 0.2 }); }
      }
    }
    tickDance(dt, k) {
      this.encuadrar(dt);
      const F = this.fuse;
      F.clock += dt; F.dance = ease(clamp(k * 3, 0, 1));
      const tips = this.arcos(1);
      tips.forEach((at, i) => this.estela(i, at, 2));
      this.fur.k = 0.55 + 0.2 * k;
      this.pose.dy = 0.08 + 0.08 * k;
    }
    enterConv() { this.core = this.punto(); this.orbe = this.track(nucleo(this.g.scene)); this.orbe.g.position.copy(this.core); this.orbe.update(0, 0); this.sfx('aurora'); }
    // LAS CUATRO COLAS SE ENROSCAN: la hélice se cierra poco a poco sobre el punto de unión
    tickConv(dt, k) {
      this.encuadrar(dt);
      const F = this.fuse, e = ease(k);
      F.clock += dt; F.dance = 1 - ease(clamp(k * 1.6, 0, 1));
      F.spin += dt * (3 + 9 * e); F.helix = lerp(0.55, 0.05, e) * (this.p.H / 1.5); F.conv = ease(clamp(k * 1.5, 0, 1));
      this.core = this.punto(); F.core = this.core;
      this.orbe.g.position.copy(this.core); this.orbe.update(dt, 0.01 + 0.09 * ease(clamp((k - 0.6) / 0.4, 0, 1)));
      const tips = this.arcos(1);
      if (Math.random() < 0.3) { const i = Math.floor(Math.random() * 4); this.estela(i, tips[i], 1); }
      if (Math.random() < dt * 3 * k) this.vfx.bolt(tips[Math.floor(Math.random() * 4)], this.core, { color: ESTACIONES[Math.floor(Math.random() * 4)][2], life: 0.12, jag: 0.25 });
      this.fur.k = 0.55 - 0.3 * e;
      this.pose.dy = 0.16 + 0.16 * e; this.pose.sy = 1 - 0.06 * e;
    }
    enterCore() {
      this.vfx.orb(this.core.clone(), { r: 0.7, color: 0xc070ff, life: 0.25, opacity: 0.35, grow: 1.4 });
      for (const [, , col] of ESTACIONES) this.vfx.ring(this.core.x, this.core.y, this.core.z, { r0: 0.2, r1: 2.2 + Math.random(), dur: 0.35, color: col });
      this.shake(0.2); this.sfx('chime');
    }
    tickCore(dt, k) {
      this.encuadrar(dt);
      const F = this.fuse;
      F.spin += dt * 12; this.core = this.punto(); F.core = this.core;
      this.orbe.g.position.copy(this.core); this.orbe.update(dt, 0.1 + 0.17 * ease(k) + 0.015 * Math.sin(this.t * 34));
      this.arcos(1 - 0.5 * k);
      this.pose.dy = 0.32; this.pose.sy = 0.94 - 0.05 * ease(k);
    }
    enterBlast() {
      const d = this.def, p = this.p, c = p.pos.clone(), R = d.blastR, vfx = this.vfx, frost = this.g.frost;
      const core = this.core || V(c.x, c.y + p.H, c.z);
      this.orbe.kill();
      this.shake(0.6);
      this.sfx('boom');
      this.sfx('aurora');
      this.g.slowT = Math.max(this.g.slowT || 0, 0.08);
      vfx.orb(core.clone(), { r: 1.0, color: 0xd89aff, life: 0.3, opacity: 0.45, grow: 3.5 });
      // ONDA ÚNICA de cuatro colores entrelazados (cúpula que gira)
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uT: { value: 0 }, uA: { value: 1 } },
        vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = -mv.xyz; gl_Position = projectionMatrix*mv; }',
        fragmentShader: `uniform float uT; uniform float uA; varying vec3 vP; varying vec3 vN; varying vec3 vV;
          void main(){ float ang = atan(vP.z, vP.x) / 6.2831853; float h = fract(ang + vP.y * 0.55 - uT * 1.3) * 4.0;
            vec3 a = vec3(1.0,0.4,0.72), b = vec3(1.0,0.22,0.08), c = vec3(1.0,0.58,0.08), e = vec3(0.3,0.75,1.0);
            float f = fract(h); vec3 col = h < 1.0 ? mix(a,b,f) : h < 2.0 ? mix(b,c,f) : h < 3.0 ? mix(c,e,f) : mix(e,a,f);
            float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
            float braid = pow(0.5 + 0.5*sin(vP.y*22.0 + ang*37.7 - uT*12.0), 6.0);
            gl_FragColor = vec4(col, (rim*0.55 + braid*0.45) * uA); }`,
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, TAU, 0, Math.PI / 2), mat);
      dome.position.set(c.x, c.y, c.z); dome.renderOrder = 7;
      dome.userData.temp = true;
      vfx.add(dome, 1.1, (it) => { const u = clamp(it.t / 1.1, 0, 1), r = 0.6 + (R - 0.6) * (1 - (1 - u) ** 3); dome.scale.set(r, r * 0.5, r); mat.uniforms.uT.value = it.t; mat.uniforms.uA.value = 1 - ease(clamp((u - 0.45) / 0.55, 0, 1)); });
      ESTACIONES.forEach(([, , col], i) => vfx.ring(c.x, null, c.z, { r0: 0.4, r1: R * (1 - i * 0.12), dur: 0.55 + i * 0.12, color: col, opacity: 0.85 }));
      // REMOLINO natural: pétalos, destellos, hojas y copos mezclados, en espiral hacia fuera
      const n = navigator.maxTouchPoints > 0 ? 26 : 48, o = new THREE.Object3D(), tmpC = new THREE.Color();
      ESTACIONES.forEach(([, season], i) => {
        const inst = new THREE.InstancedMesh(GEOS[season](), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }), n);
        const P = Array.from({ length: n }, (_, j) => ({ a: rnd(0, TAU), r: rnd(0.25, 1), y: rnd(0, 1), s: rnd(0.14, 0.3), w: rnd(3, 6), h: rnd(0.4, 3.2), j }));
        P.forEach((q, j) => inst.setColorAt(j, tmpC.setHex(COLORS[season][j % 4])));
        inst.frustumCulled = false;
        inst.userData.temp = true;
        vfx.add(inst, 2.0, (it) => {
          const u = it.t / 2;
          for (const q of P) {
            const a = q.a + it.t * q.w * (1 - u * 0.5), r = 0.4 + R * q.r * ease(Math.min(1, it.t / 0.9));
            o.position.set(c.x + Math.cos(a) * r, c.y + 0.2 + q.y * q.h * ease(Math.min(1, it.t / 0.6)) + Math.sin(a * 2 + i) * 0.25, c.z + Math.sin(a) * r);
            o.rotation.set(a * 1.3, a, q.j + it.t * q.w); o.scale.setScalar(q.s * Math.max(0.001, 1 - ease(clamp((u - 0.6) / 0.4, 0, 1)))); o.updateMatrix();
            inst.setMatrixAt(q.j, o.matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
        });
      });
      // IMPACTO: una sola vez por enemigo, proporcional a su categoría. A los congelados les estalla el hielo.
      this.fracturas = 0;
      for (const t of this.combat.inCircle(c.x, c.z, R)) {
        const kind = rango(t), { dx, dz } = this.awayFrom(t, c.x, c.z);
        const root = t.group || (t.model && t.model.root);
        const helado = !t.prop && !!frost && frost.isFrozen(root);
        if (helado) {
          this.fracturas++;
          frost.break(root);
          fragmentos(vfx, V(t.pos.x, t.pos.y + 0.8, t.pos.z), navigator.maxTouchPoints > 0 ? 18 : 34);
          vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.2, r1: 2.4, dur: 0.4, color: 0xd8f4ff });
          this.sfx('snap');
        }
        this.hit(t, Math.round(d.blast[kind] * (helado ? d.frozenMul : 1)), t.heavy && !t.prop ? (helado ? 8 : 12) : null);
        if (t.prop || t.dead) continue;
        this.combat.push(t, dx, dz, kind === 'soldado' ? 11 : 5);
        this.vfx.orb(V(t.pos.x, t.pos.y + 1, t.pos.z), { r: 0.7, color: 0xfff0d0, life: 0.3 });
        if (kind !== 'jefe') retener(this.combat, t, kind === 'soldado' ? 0.9 : 0.55, { lift: kind === 'soldado' ? 0.8 : 0.35, giro: kind === 'soldado' ? 5 : 0 });
      }
    }
    tickBlast(dt, k) {
      const F = this.fuse;
      F.spin += dt * 8 * (1 - k); F.conv = 1 - ease(k); F.helix = 0.05 + 0.8 * ease(k);
      this.arcos(0.5 * (1 - k));
      this.pose.dy = 0.32 * (1 - k); this.pose.sy = lerp(1.1, 1, k);
      this.fur.k = 1 - 0.5 * k;
    }
    // las colas se separan y recuperan su forma, una detrás de otra
    tickBack(dt, k) {
      const F = this.fuse;
      F.conv = 0; F.core = null; F.dance = 0.35 * Math.sin(k * Math.PI);
      F.clock += dt;
      ESTACIONES.forEach(([color], i) => { F.rise[color] = 1 - ease(clamp(k * 1.6 - i * 0.2, 0, 1)); });
      this.cintas.forEach((c) => c.opacidad(0));
      const tips = this.tips();
      if (Math.random() < 1 - k) { const i = Math.floor(Math.random() * 4); this.estela(i, tips[i], 1); }
      this.fur.k = 0.5 * (1 - k);
      if (k > 0.5) { this.camara(false); this.lock(false); }
    }
    soltar() { if (this.fuse && this.p.model.tailFuse === this.fuse) this.p.model.tailFuse = null; }
    cleanup() {
      this.soltar(); this.camara(false);
      this.pose.dy = 0; this.pose.sy = 1;
      if (this.amb && this.amb.kill) this.amb.kill();
    }
  };
}

/* ---------- KOMODO: COMETA DE FUEGO ----------
   Presión → géiser que lo dispara → equilibrio en la punta → picado en el que la cola ENGANCHA al enemigo, lo levanta,
   lo arrastra en el giro y lo estrella. Sin enemigo válido, cae y da el coletazo igual. Daño, alcance y recarga: los de siempre. */
const COMETA = { presion: 0.4, estallido: 0.35, equilibrio: 0.35, lanzar: 0.2, enganche: 0.2, levantar: 0.2, arrastre: 0.65, azotar: 0.2, retraccion: 0.3, final: 0.35 };
const PICADO = ['lanzar', 'enganche', 'levantar', 'arrastre', 'azotar'];
const RADIO_ARRASTRE = 2.8;
function atrapaCola(Skill) {
  const N = 48;
  return class AtrapaColaSkill extends Skill {
    begin() {
      const d = this.def, p = this.p;
      const t = this.combat.aimTarget(p.pos.x, p.pos.z, p.facing, d.coneDeg * Math.PI / 180, d.range);
      this.target = t && !t.prop && !t.held ? t : null;
      this.kind = this.target ? rango(this.target) : 'soldado';
      this.start();
      return true;
    }
    build() {
      const paso = (name, extra = {}) => ({ name, dur: COMETA[name], ...extra, tick: (dt, k) => this.paso(name, k, dt) });
      return [
        paso('presion', { enter: this.enterPresion }),
        paso('estallido', { enter: this.enterEstallido }),
        paso('equilibrio'),
        paso('lanzar', { enter: () => { audio.whoosh(); this.sfx('flap'); } }),
        paso('enganche', { enter: this.enterEnganche }),
        paso('levantar', { enter: () => this.sfx('flap') }),
        paso('arrastre', { enter: this.enterArrastre }),
        paso('azotar', { enter: () => audio.whoosh() }),
        paso('retraccion', { enter: this.enterRetraccion }),
        paso('final'),
      ];
    }
    viva() { return !!this.target && !this.target.dead; }
    // hasta dónde llega el picado sin atravesar paredes ni caer a un vacío
    destino() {
      const p = this.p, w = this.g.world, t = this.target;
      let dist = 4;
      if (t) dist = Math.max(0, Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) - (t.heavy ? (t.radius || 1) + 2.6 : RADIO_ARRASTRE + 0.6));
      const fx = Math.sin(this.dir), fz = Math.cos(this.dir), y0 = this.base;
      for (;;) {
        const x = p.pos.x + fx * dist, z = p.pos.z + fz * dist, y = p.floorY(x, z, y0 + 2.5);
        let libre = y > y0 - 5 && y < y0 + 3;
        for (let i = 1; libre && i <= 8; i++) {
          const u = i / 8, px = p.pos.x + fx * dist * u, pz = p.pos.z + fz * dist * u, py = y0 + this.altoMax * (1 - u * u) + 0.3;
          for (const s of w.solidsNear ? w.solidsNear(px - 0.5, px + 0.5, pz - 0.5, pz + 0.5, []) : []) if (s.tag !== 'pillar' && px > s.x0 && px < s.x1 && pz > s.z0 && pz < s.z1 && py > s.y0 && py < s.y1 && s.y1 > y0 + 0.6) libre = false;
        }
        if (libre || dist <= 0) return libre ? V(x, y, z) : V(p.pos.x, y0, p.pos.z);
        dist = Math.max(0, dist - 1.5);
      }
    }
    enterPresion() {
      const p = this.p, t = this.target;
      this.lock(true);
      if (t) this.face(t.pos.x, t.pos.z);
      this.dir = p.facing;
      this.golpe = false; this.reach = 0; this.wrap = 0; this.lift = 0; this.rebote = 1; this.tenso = 0; this.du = 0; this.giro = null; this.chorro = null; this.presa = null;
      this.base = p.floorY(p.pos.x, p.pos.z, p.pos.y + 0.5);
      // el géiser solo sale desde suelo firme al aire libre y si hay altura
      this.altoMax = 0;
      if (p.grounded && !p.fly && !p.swimming && !p.interior && !p.noria && !p.driving) {
        let alto = 5.5;
        const w = this.g.world;
        for (const s of w.solidsNear ? w.solidsNear(p.pos.x - 1, p.pos.x + 1, p.pos.z - 1, p.pos.z + 1, []) : []) if (s.y0 > this.base + 1) alto = Math.min(alto, s.y0 - this.base - p.H - 0.3);
        if (alto >= 2.5) this.altoMax = alto;
      }
      this.ini = V(p.pos.x, this.altoMax ? this.base : p.pos.y, p.pos.z);
      this.fin = this.ini.clone();
      this.fuego = fuegoKairo(this);
      if (this.altoMax) this.fuego.presion(this.ini);
      this.pts = Array.from({ length: N }, () => new THREE.Vector3());
      this.tubo = colaKairo(this, N); // el tramo alargado, con el aspecto de su cola
      this.track(this.tubo);
      this.animar();
      this.sfx('flap');
    }
    enterEstallido() {
      if (!this.altoMax) return;
      this.script(true);
      this.chorro = this.fuego.geiser(this.ini);
      const ch = this.g.chase;
      if (ch) { this.distAntes = ch.distTarget; ch.distTarget = Math.max(ch.distTarget, this.p.cam.dist + 3); }
      this.shake(0.35); this.sfx('boom'); audio.sfx('avalanche');
    }
    // POSTURA por fases: agazapado, disparado, brazos abiertos en equilibrio, recogido en el picado y aterrizaje
    animar() {
      const cadena = this.chain('tail_');
      this.setBones((B, dt, time, fx) => {
        const s = this.stageName, k = this.stageK;
        const agacha = s === 'presion' ? ease(k) : s === 'estallido' ? 1 - ease(k) : s === 'retraccion' ? ease(k) : s === 'final' ? 1 - ease(clamp((k - 0.55) / 0.45, 0, 1)) : 0;
        const abre = s === 'estallido' ? ease(k) : s === 'equilibrio' ? 1 : s === 'lanzar' ? 1 - ease(k) : 0;
        const pica = s === 'lanzar' ? ease(k) : /enganche|levantar|arrastre/.test(s) ? 1 : s === 'azotar' ? 1 - ease(k) : 0;
        const latigo = s === 'azotar' ? Math.sin(Math.PI * k) : 0;
        const vaiven = s === 'equilibrio' ? Math.sin(k * Math.PI * 3) * 0.18 : 0;
        fx.rot(B.chest || B.spine, 1, 0, 0, 0.32 * agacha - 0.2 * abre + 0.3 * pica + 0.3 * latigo);
        fx.rot(B.spine, 0, 0, 1, vaiven);
        fx.rot(B.head, 1, 0, 0, -0.2 * agacha - 0.25 * pica);
        for (const [S, lado] of [['L', 1], ['R', -1]]) {
          fx.rot(B[`upper_arm_${S}`], 1, 0, 0, 0.5 * agacha - 0.7 * pica);
          fx.rot(B[`upper_arm_${S}`], 0, 0, 1, lado * (0.3 * agacha + 1.25 * abre + 0.45 * pica) + vaiven);
          fx.rot(B[`forearm_${S}`], 1, 0, 0, -0.9 * agacha - 0.25 * abre);
          fx.rot(B[`thigh_${S}`], 1, 0, 0, -0.75 * agacha - (S === 'L' ? 0.7 : 0.25) * (abre + pica));
          fx.rot(B[`thigh_${S}`], 0, 0, 1, lado * 0.2 * agacha);
          fx.rot(B[`shin_${S}`], 1, 0, 0, 1.2 * agacha + 0.9 * (abre + pica) * (S === 'L' ? 1 : 0.5));
        }
        cadena.forEach((b, i) => {
          const w = (i + 1) / cadena.length;
          const alza = s === 'equilibrio' ? ease(k) : s === 'estallido' ? -0.2 : 0;
          fx.rot(b, 1, 0, 0, alza * (i === 0 ? 1.1 : -0.5 * w) + 0.18 * pica * w - 0.35 * latigo * w);
          fx.rot(b, 0, 1, 0, (s === 'equilibrio' ? Math.sin(k * Math.PI * 2) * 0.25 : s === 'arrastre' ? 0.22 : 0) * w);
        });
      });
    }
    paso(s, k, dt) {
      const p = this.p, t = this.target, H = this.altoMax;
      // ——— cuerpo de Kairo ———
      if (s === 'presion') {
        this.fuego.carga(this.ini); this.fuego.vapor(this.ini);
        this.pose.dy = -0.2 * ease(k); this.pose.sy = 1 - 0.1 * ease(k);
        this.pose.spin = Math.PI * ease(k); // se gira: la cola queda hacia el enemigo
      } else if (s === 'estallido') {
        const y = H * (1 - (1 - k) ** 3);
        if (this._script) { p.pos.y = this.base + y; this.chorro.altura(y); }
        this.pose.dy = -0.2 * (1 - ease(k)); this.pose.sy = 1 + 0.12 * Math.sin(k * Math.PI);
      } else if (s === 'equilibrio') {
        const y = H + Math.sin(k * Math.PI * 3) * 0.3;
        if (this._script) { p.pos.set(this.ini.x + Math.sin(k * 9) * 0.14, this.base + y, this.ini.z + Math.cos(k * 7) * 0.1); this.chorro.altura(y); }
        this.pose.sy = 1; this.pose.rx = 0.08 * Math.sin(k * Math.PI * 3);
        this.fuego.cometa(p.pos, 0.3 + k);
        if (k > 0.5 && this.viva()) this.face(t.pos.x, t.pos.z);
      } else if (PICADO.includes(s)) {
        if (this.du === 0) { this.dir = p.facing; this.fin = this.destino(); if (this.chorro) this.chorro.apaga(); }
        const total = PICADO.reduce((a, n) => a + COMETA[n], 0), antes = PICADO.slice(0, PICADO.indexOf(s)).reduce((a, n) => a + COMETA[n], 0);
        this.du = Math.max(this.du, Math.min(1, (antes + COMETA[s] * k) / total));
        const u = this.du;
        if (this._script) {
          p.pos.set(lerp(this.ini.x, this.fin.x, ease(u)), lerp(this.base + H, this.fin.y, u * u), lerp(this.ini.z, this.fin.z, ease(u)));
          this.fuego.cometa(p.pos, 1);
        }
        this.pose.rx = 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.05));
      }
      // ——— cola y presa ———
      if (s === 'lanzar') { this.reach = ease(k); this.pose.spin = Math.PI; }
      else if (s === 'enganche') { this.reach = 1; this.wrap = ease(k); this.lift = 0.3 * ease(k); this.tenso = 0.4 * ease(k); }
      else if (s === 'levantar') { this.lift = lerp(0.3, 1.3, ease(k)); this.tenso = lerp(0.4, 1, ease(k)); this.acercar(ease(k)); }
      else if (s === 'arrastre') this.arrastrar(k);
      else if (s === 'azotar') {
        this.lift = 1.3 * (1 - k * k); this.colocar(this.dir, RADIO_ARRASTRE);
        this.pose.spin = Math.PI + Math.PI * 0.3 * Math.sin(k * Math.PI);
        if (k >= 1) { this.aterriza(); this.impacto(); }
      } else if (s === 'retraccion') {
        this.rebote = k; this.wrap = 1 - ease(Math.min(1, k * 2)); this.reach = 1 - ease(clamp((k - 0.25) / 0.75, 0, 1)); this.tenso = 0;
        this.pose.spin = lerp(Math.PI, TAU, ease(k)); this.pose.rx = 0.25 * (1 - k); this.pose.dy = -0.2 * ease(k);
      } else if (s === 'final') { this.pose.spin = 0; this.pose.rx = 0; this.pose.dy = -0.2 * (1 - ease(clamp((k - 0.55) / 0.45, 0, 1))); this.reach = 0; }
      if (s !== 'presion' && s !== 'estallido' && s !== 'equilibrio' && s !== 'final') this.dibujar();
      else this.tubo.set(this.pts, { visible: false });
      if (s === 'final' && k >= 1) this.lock(false);
    }
    // ENGANCHE: la cola se cierra como un garfio; desde aquí el enemigo va donde va la cola
    enterEnganche() {
      const t = this.target;
      if (!this.viva()) return;
      const dur = COMETA.enganche + COMETA.levantar + COMETA.arrastre + COMETA.azotar + 0.3;
      this.presa = retener(this.combat, t, dur, { lift: 0, onUpdate: () => { t.liftY = (this.kind === 'jefe' ? 0.27 : this.kind === 'capitan' ? 0.75 : 1) * this.lift; t.liftSpin = this.swing || 0; } }) || null;
      this.sfx('stick'); this.sfx('snap'); this.shake(0.3); this.swing = 0;
      const y = t.pos.y + this.medida().h * 0.45;
      this.vfx.sparks(t.pos.x, y, t.pos.z, 0xff6a10, 26, 4.5);
      this.fuego.atrapa(t.pos, y);
      t.punch = 1;
    }
    libre(x, z, y) { const w = this.g.world, t = this.target; return !w.solidsNear || !w.solidsNear(x - 0.4, x + 0.4, z - 0.4, z + 0.4, []).some((s) => s.y1 > y + 0.6 && s.y0 < y + (t.barH || 1.6)); }
    mover(x, z) { const t = this.target; if (this.libre(x, z, t.pos.y)) { t.pos.x = x; t.pos.z = z; } }
    colocar(ang, r) { const t = this.target; if (!this.viva() || t.heavy || !this.presa) return; this.mover(this.p.pos.x + Math.sin(ang) * r, this.p.pos.z + Math.cos(ang) * r); }
    // tira de la presa hacia sí mientras la levanta
    acercar(k) {
      const t = this.target, p = this.p;
      if (!this.viva() || t.heavy || !this.presa) return;
      if (!this.desde) this.desde = { x: t.pos.x, z: t.pos.z };
      const dx = this.desde.x - p.pos.x, dz = this.desde.z - p.pos.z, l = Math.hypot(dx, dz) || 1, r = lerp(l, Math.min(l, RADIO_ARRASTRE), k);
      this.mover(p.pos.x + (dx / l) * r, p.pos.z + (dz / l) * r);
    }
    enterArrastre() {
      const t = this.target, p = this.p;
      const a0 = this.viva() ? Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z) : this.dir;
      const corto = Math.atan2(Math.sin(a0 - this.dir), Math.cos(a0 - this.dir));
      this.giro = { a0: this.dir + corto, a1: this.dir + TAU, r0: this.viva() ? Math.min(RADIO_ARRASTRE, Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z)) : RADIO_ARRASTRE };
      this.sfx('snap');
    }
    // EL GIRO: Kairo rota como un cometa y la presa enganchada describe el círculo con él
    arrastrar(k) {
      const G = this.giro, t = this.target, e = k * k * (3 - 2 * k), a = lerp(G.a0, G.a1, e);
      this.pose.spin = Math.PI + (a - this.dir);
      this.lift = 1.3 + 0.7 * Math.sin(Math.PI * k);
      this.swing = e * (this.viva() && !t.heavy ? 3 : 0);
      this.colocar(a, lerp(G.r0, RADIO_ARRASTRE, e));
      const y = this.viva() && !t.heavy && this.presa ? t.pos.y + (t.liftY || 0) + 0.5 : this.p.pos.y + 0.4;
      this.fuego.aro(this.p.pos, RADIO_ARRASTRE, a, y);
    }
    // origen: la punta de la cola real del modelo
    origen() {
      const b = this.p.model && this.p.model.bones && (this.p.model.bones.tail_4 || this.p.model.bones.tail_end);
      if (b) { this.p.model.root.updateMatrixWorld(true); return b.getWorldPosition(new THREE.Vector3()); }
      return this.center(0.35);
    }
    medida() { const t = this.target; return { h: t.heavy ? t.S.height : t.barH || 1.6, r: (t.radius || 0.5) * (t.heavy ? 0.85 : 0.95) + 0.12 }; }
    // traza la cola: arco desde la grupa hasta la presa + garfio que la engancha (sin presa, latigazo al suelo)
    dibujar() {
      if (this.tubo.dead) return;
      const t = this.target, p = this.p, o = this.origen(), agarra = this.viva() && !!this.presa;
      const apunta = this.viva() && (agarra || this.stageName === 'lanzar' || this.stageName === 'enganche');
      let start, ang0 = 0, r = 0, h = 1.6, y0 = 0;
      if (apunta) {
        ({ h, r } = this.medida());
        const base = t.pos.y + (t.liftY || 0);
        ang0 = Math.atan2(o.z - t.pos.z, o.x - t.pos.x); y0 = base + h * (t.heavy ? 0.18 : 0.3);
        start = V(t.pos.x + Math.cos(ang0) * r, y0, t.pos.z + Math.sin(ang0) * r);
      } else {
        const a = this.dir + (this.pose.spin || 0) - Math.PI;
        start = V(p.pos.x + Math.sin(a) * RADIO_ARRASTRE, (this.stageName === 'azotar' ? lerp(p.pos.y + 0.8, this.fin.y + 0.2, this.stageK) : p.pos.y + 0.4), p.pos.z + Math.cos(a) * RADIO_ARRASTRE);
      }
      const end = o.clone().lerp(start, this.reach), L = o.distanceTo(end), suelta = 1 - 0.8 * this.tenso;
      const c1 = o.clone(), c2 = end.clone();
      c1.y += (0.5 + L * 0.16) * suelta; c2.y += (0.3 + L * 0.2) * suelta;
      const nArc = apunta && this.wrap > 0.02 ? 28 : N;
      for (let i = 0; i < N; i++) {
        const q = this.pts[i];
        if (i < nArc) {
          const u = i / (nArc - 1), v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, e = u * u * u;
          q.set(o.x * a + c1.x * b + c2.x * c + end.x * e, o.y * a + c1.y * b + c2.y * c + end.y * e, o.z * a + c1.z * b + c2.z * c + end.z * e);
        } else { // GARFIO: pasa por debajo, sube y aprieta
          const u = (i - nArc + 1) / (N - nArc), a = ang0 + u * TAU * 1.35 * this.wrap, rr = r * (1 - 0.08 * this.tenso);
          q.set(t.pos.x + Math.cos(a) * rr, y0 + h * (t.heavy ? 0.1 : 0.28) * (u * u * 1.4 - Math.sin(Math.PI * u) * 0.45) * this.wrap, t.pos.z + Math.sin(a) * rr);
        }
      }
      if (this.rebote < 1) { // al volver, la cola rebota como un látigo pesado
        const salto = Math.sin(this.rebote * 16) * Math.exp(-4 * this.rebote) * 0.5;
        for (let i = 1; i < N; i++) this.pts[i].y += salto * Math.sin(Math.PI * i / (N - 1));
      }
      const fase = this.stageName;
      if (this.reach > 0.02) this.fuego.cola(this.pts, fase === 'lanzar' || fase === 'arrastre' ? this.stageK : -1, fase === 'azotar' || fase === 'arrastre' ? 1.8 : fase === 'retraccion' ? 1 - this.stageK : 1);
      this.tubo.set(this.pts, {
        visible: this.reach > 0.02,
        pulso: fase === 'lanzar' ? this.stageK * 1.15 : fase === 'arrastre' ? this.stageK * 1.1 : fase === 'retraccion' ? 1 - this.stageK : -1,
        firme: fase === 'enganche' ? 0.35 * (1 - this.stageK) : fase === 'azotar' ? 0.2 : 0,
        estela: fase === 'azotar' || fase === 'arrastre' ? 1 : fase === 'lanzar' ? 0.6 : 0,
      });
    }
    aterriza() {
      if (this.chorro) this.chorro.apaga();
      if (this._script) { this.p.pos.copy(this.fin); this.release(0, 0, 0); }
      if (this.distAntes !== undefined) { this.g.chase.distTarget = this.distAntes; this.distAntes = undefined; }
    }
    enterRetraccion() { this.aterriza(); this.impacto(); }
    impacto() {
      if (this.golpe) return;
      this.golpe = true;
      const d = this.def, p = this.p, t = this.target, directo = this.viva(), kind = this.kind;
      this.soltar();
      let x, y, z;
      if (directo) { x = t.pos.x; y = t.pos.y; z = t.pos.z; }
      else { x = p.pos.x + Math.sin(this.dir) * RADIO_ARRASTRE; z = p.pos.z + Math.cos(this.dir) * RADIO_ARRASTRE; y = p.floorY(x, z, p.pos.y + 1.5); }
      this.shake(kind === 'jefe' ? 0.65 : 0.55);
      audio.noiseBurst(0.45, 300, 0.8, 'lowpass'); this.sfx('boom');
      this.vfx.ring(x, null, z, { r0: 0.3, r1: d.splashR + 0.5, dur: 0.4, color: 0xff6a20 });
      this.vfx.ring(x, null, z, { r0: 0.2, r1: d.splashR * 0.6, dur: 0.3, color: 0xffffff });
      this.vfx.dust(x, y + 0.2, z, 24, 3.4);
      this.vfx.sparks(x, y + 0.3, z, 0xffd878, 24, 5);
      grietas(this, x, y, z, d.splashR * 0.95);
      this.fuego.azote(V(x, y, z), d.splashR);
      if (directo) this.hit(t, d.damage[kind]);
      for (const o of this.combat.inCircle(x, z, d.splashR)) {
        if (o === t || o.held) continue;
        this.hit(o, d.splash);
        const { dx, dz } = this.awayFrom(o, x, z);
        this.combat.push(o, dx, dz, 6);
      }
      if (directo && !t.dead && !t.heavy) { const { dx, dz } = this.awayFrom(t, p.pos.x, p.pos.z); this.combat.push(t, dx, dz, 6); this.combat.root(t, 0.6); }
    }
    soltar() { if (this.presa) { this.presa.life = 0; this.presa.end(); this.presa = null; } }
    cleanup() { this.soltar(); this.aterriza(); this.pose.sy = 1; this.pose.dy = 0; this.pose.rx = 0; this.pose.spin = 0; if (this.tubo) this.tubo.kill(); }
  };
}

/* ---------- FENECO: OJO DEL DESIERTO ----------
   Sube en vertical desde donde está batiendo sus orejas como dos hélices, se queda suspendida, invoca el sello justo
   debajo, lo hace estallar desde el aire y vuelve a posarse en el mismo sitio. No hay vuelo libre ni apuntado. */
// pose del cuerpo por fase (ángulos en el espacio del cuerpo); el valor actual persigue al objetivo: movimiento fluido
const OJO0 = { aR: 0, aRz: 0, eR: 0, aL: 0, aLz: 0, eL: 0, tR: 0, sR: 0, tL: 0, sL: 0, tz: 0, pecho: 0, cab: 0, dy: 0, rx: 0 };
const OJO = {
  impulso: () => ({ dy: -0.15, rx: 0.1, tR: -0.6, sR: 1.1, tL: -0.6, sL: 1.1, tz: 0.18, aR: 0.6, aRz: 0.45, eR: -0.7, aL: 0.6, aLz: 0.45, eL: -0.7, pecho: 0.22, cab: 0.15 }),
  ascenso: () => ({ tR: -0.15, sR: 0.45, tL: -0.5, sL: 0.85, tz: 0.08, aR: 0.15, aRz: 0.85, eR: -0.45, aL: 0.15, aLz: 0.85, eL: -0.45, pecho: -0.08, cab: -0.1 }),
  // invoca: primero manos abiertas hacia el sello, luego las levanta como si arrancara la arena del suelo
  invocar: (k) => k < 0.45
    ? { rx: 0.14, tR: -0.35, sR: 0.8, tL: -0.6, sL: 1.05, tz: 0.14, aR: -0.55, aRz: 0.95, eR: -0.25, aL: -0.55, aLz: 0.95, eL: -0.25, pecho: 0.18, cab: 0.34 }
    : { tR: -0.2, sR: 0.6, tL: -0.55, sL: 1.0, tz: 0.18, aR: -1.7, aRz: 0.75, eR: -0.6, aL: -1.7, aLz: 0.75, eL: -0.6, pecho: -0.12, cab: 0.18 },
  golpe: (k) => k < 0.42
    ? { rx: -0.14, tR: -0.8, sR: 1.45, tL: -0.8, sL: 1.45, tz: 0.12, aR: -2.75, aRz: 0.3, eR: -0.35, aL: -2.75, aLz: 0.3, eL: -0.35, pecho: -0.3, cab: -0.15 }
    : { rx: 0.4, tR: 0.15, sR: 0.35, tL: -0.35, sL: 0.6, tz: 0.22, aR: 0.55, aRz: 0.75, eR: -0.15, aL: 0.55, aLz: 0.75, eL: -0.15, pecho: 0.4, cab: 0.25 },
  bajada: () => ({ tR: -0.3, sR: 0.55, tL: -0.45, sL: 0.7, aR: -0.1, aRz: 0.6, eR: -0.5, aL: -0.1, aLz: 0.6, eL: -0.5 }),
  aterrizaje: (k) => k < 0.4 ? { dy: -0.13, tR: -0.55, sR: 1.0, tL: -0.55, sL: 1.0, tz: 0.16, aRz: 0.5, aLz: 0.5, eR: -0.6, eL: -0.6, pecho: 0.18 } : {},
};
function vueloArena(FlightSkill) {
  return class VueloArenaSkill extends FlightSkill {
    get canRecast() { return false; }
    build() {
      const d = this.def;
      return [
        { name: 'impulso', dur: d.impulsoT, enter: this.enterImpulso, tick: this.tickOjo },
        { name: 'ascenso', dur: d.ascensoT, enter: this.enterAscenso, tick: this.tickOjo },
        { name: 'invocar', dur: d.invocaT, enter: this.enterInvocar, tick: this.tickOjo },
        { name: 'golpe', dur: d.golpeT, tick: this.tickOjo },
        { name: 'bajada', dur: d.bajaT, tick: this.tickOjo },
        { name: 'aterrizaje', dur: d.settleT, enter: this.enterPosar, tick: this.tickOjo },
      ];
    }
    suelo(x, z) { return this.p.floorY(x, z, this.sueloY + 0.5); }
    // altura a la que puede subir: la pedida o la que quepa bajo un techo
    techo() {
      const p = this.p, q = p.pos, w = this.g.world;
      let alto = this.def.altura;
      if (w && w.solidsNear) for (const s of w.solidsNear(q.x - 0.6, q.x + 0.6, q.z - 0.6, q.z + 0.6, [])) if (s.y0 > this.sueloY + 1) alto = Math.min(alto, s.y0 - this.sueloY - p.H - 0.4);
      return Math.max(0.6, alto);
    }
    enterImpulso() {
      const p = this.p;
      p.fly = null; this.dash = null;
      this.sueloY = p.floorY(p.pos.x, p.pos.z, p.pos.y + 0.5);
      this.origen = p.pos.clone();
      this.hover = Math.max(this.origen.y, this.sueloY + this.techo());
      this.script(true); this.lock(true);
      this.P = { ...OJO0 }; this.ph = 0; this.rotor = 0; this.ritmo = 1.2; this.golpeado = false;
      this.setBones((B, dt, t, fx) => this.huesos(B, dt, fx));
      this.estelas = this.earB ? [0, 1].map(() => new Cinta(36, { c0: 0xffe9b0, c1: 0xe89a28, add: true, op: 0.55 })) : [];
      this.puntas = [[], []];
      for (const c of this.estelas) this.vfx.group.add(c.mesh);
      const ch = this.g.chase;
      this.camWas = { dist: ch.distTarget }; this.pitchAntes = ch.pitch;
      this.sfx('wind');
      polvo(this.vfx, p.pos, 16, 0.6);
    }
    enterAscenso() { this.sfx('flap'); polvo(this.vfx, this.origen, 46, 1.1); }
    enterInvocar() {
      this.seal = new OjoDesierto(this.g.scene, this.def.blastR, (x, z) => this.suelo(x, z));
      this.sfx('shimmer'); audio.noiseBurst(1.2, 420, 0.5, 'lowpass');
      ui.banner('find', '👁️', 'Ojo del Desierto');
    }
    enterPosar() { this.sfx('land'); polvo(this.vfx, new THREE.Vector3(this.origen.x, this.sueloY, this.origen.z), 22, 0.8); this.restoreCam(); }
    tickOjo(dt, k) {
      const p = this.p, s = this.stageName, o = this.origen, fx = this.g.fx;
      // cuerpo
      const obj = OJO[s] ? OJO[s](k) : {}, ease0 = Math.min(1, dt * (s === 'golpe' ? 18 : 10));
      for (const n in OJO0) this.P[n] += ((obj[n] || 0) - this.P[n]) * ease0;
      this.pose.rx = this.P.rx;
      // orejas: cuánto se abren como rotor y a qué ritmo giran
      const quiero = s === 'impulso' ? ease(k) : s === 'aterrizaje' ? 1 - ease(k) : 1;
      this.rotor += (quiero - this.rotor) * Math.min(1, dt * 8);
      this.ritmo = s === 'impulso' ? 1.2 + 2.2 * k : s === 'ascenso' ? 3.6 : s === 'invocar' ? 2.7 + 0.5 * k : s === 'golpe' ? 4.4 : s === 'bajada' ? 2.2 : 1.4;
      // altura: sube en vertical, flota y baja al mismo punto
      let y = o.y, flota = 0;
      if (s === 'ascenso') y = lerp(o.y, this.hover, 1 - (1 - k) * (1 - k));
      else if (s === 'invocar' || s === 'golpe') { y = this.hover; flota = 1; }
      else if (s === 'bajada') y = lerp(this.hover, this.sueloY, ease(k));
      else if (s === 'aterrizaje') y = this.sueloY;
      p.pos.set(o.x, y + flota * 0.11 * Math.sin(this.ph * 0.5), o.z);
      p.vx = p.vz = p.vy = 0;
      this.pose.dy = this.P.dy + (s === 'ascenso' || flota ? 0.04 * Math.sin(this.ph) : 0);
      this.pose.rz = flota * (0.05 * Math.sin(this.ph * 0.5 + 1) + 0.025 * Math.sin(this.ph * 0.21));
      // cámara: se abre para ver a la Feneco arriba y el sello entero abajo
      if (s !== 'aterrizaje') { const ch = this.g.chase, c = Math.min(1, dt * 2.5); ch.distTarget = lerp(ch.distTarget, p.cam.dist + 7, c); ch.pitch = lerp(ch.pitch, 0.62, c); }
      // aleteo audible y polvo levantado por el aire de las hélices
      this.flapT = (this.flapT || 0) - dt;
      if (this.flapT <= 0 && s !== 'aterrizaje') { this.flapT = 1.4 / Math.max(1, this.ritmo); this.sfx('flap'); }
      this.estelaOrejas();
      // sello
      if (this.seal) {
        const hot = s === 'golpe' ? 1 : s === 'invocar' ? clamp((k - 0.7) / 0.3, 0, 1) : 0;
        this.seal.update(dt, o.x, o.z, hot);
        if (s === 'invocar' || (s === 'golpe' && k < 0.55)) { // arena que sube del sello hacia sus manos
          const a = rnd(0, TAU), r = rnd(0.3, 2.4), u = Math.random();
          fx.sparkle(o.x + Math.cos(a) * r * (1 - u), lerp(this.sueloY + 0.3, p.pos.y + 0.5, u), o.z + Math.sin(a) * r * (1 - u), Math.random() < 0.6 ? 0xffd36a : 0xfff0c0, 1.3);
        }
      }
      if (s === 'golpe' && k >= 0.55 && !this.golpeado) this.golpear();
    }
    /* LAS OREJAS SON DOS HÉLICES: cada una se abre y su punta describe un círculo, en sentidos contrarios, con
       ritmos ligeramente distintos y la punta rezagada respecto a la base (asimétrico y orgánico, sin retorcer la malla) */
    huesos(B, dt, fx) {
      const P = this.P;
      if (!P) return;
      this.ph += dt * TAU * this.ritmo;
      fx.rot(B.chest, 1, 0, 0, P.pecho); fx.rot(B.head, 1, 0, 0, P.cab);
      fx.rot(B.upper_arm_R, 1, 0, 0, P.aR); fx.rot(B.upper_arm_R, 0, 0, 1, -P.aRz); fx.rot(B.forearm_R, 1, 0, 0, P.eR);
      fx.rot(B.upper_arm_L, 1, 0, 0, P.aL); fx.rot(B.upper_arm_L, 0, 0, 1, P.aLz); fx.rot(B.forearm_L, 1, 0, 0, P.eL);
      fx.rot(B.thigh_R, 1, 0, 0, P.tR); fx.rot(B.thigh_R, 0, 0, 1, -P.tz); fx.rot(B.shin_R, 1, 0, 0, P.sR);
      fx.rot(B.thigh_L, 1, 0, 0, P.tL); fx.rot(B.thigh_L, 0, 0, 1, P.tz); fx.rot(B.shin_L, 1, 0, 0, P.sL);
      if (!this.earB) return;
      const w = this.rotor, a = this.ph, b = -this.ph * 0.92 + 2.2;
      const oreja = (cadena, lado, f, abre, cono) => cadena.forEach((hueso, i) => {
        const g = f - (lado < 0 ? 1 : -1) * i * 0.95, m = i === 0 ? 1 : 0.42;
        fx.rot(hueso, 0, 0, 1, lado * w * m * ((i === 0 ? abre : 0) + cono * Math.cos(g) + 0.05 * Math.sin(this.t * 3.3 + lado)));
        fx.rot(hueso, 1, 0, 0, w * m * cono * 1.15 * Math.sin(g));
      });
      oreja(this.earB.L, -1, a, 0.6, 0.55);
      oreja(this.earB.R, 1, b, 0.54, 0.49);
    }
    // estela que dibuja el círculo de cada punta: se guarda respecto al cuerpo para que no se estire al subir
    estelaOrejas() {
      if (!this.estelas.length) return;
      const tips = this.earTips(), q = this.p.pos, cam = this.g.camera;
      this.estelas.forEach((c, i) => {
        const L = this.puntas[i];
        const cad = i ? this.earB.R : this.earB.L, base = cad[cad.length - 2];
        if (base) tips[i].addScaledVector(tips[i].clone().sub(base.getWorldPosition(new THREE.Vector3())), 0.9); // hasta la punta real de la oreja
        L.unshift(tips[i].clone().sub(q));
        if (L.length > 9) L.length = 9;
        c.mat.uniforms.uT.value = this.t; c.mat.uniforms.uA.value = 0.42 * this.rotor;
        c.trazar((u, out) => { const x = u * (L.length - 1), j = Math.floor(x); out.copy(L[j]).lerp(L[Math.min(L.length - 1, j + 1)], x - j).add(q); }, 0.065, cam);
      });
    }
    golpear() {
      this.golpeado = true;
      const d = this.def, o = this.origen, R = d.blastR, fx = this.g.fx;
      const c = new THREE.Vector3(o.x, this.sueloY, o.z);
      this.quitarSello();
      estallar(this.vfx, c, R, (x, z) => this.suelo(x, z));
      this.shake(0.45);
      this.sfx('boom'); audio.noiseBurst(0.7, 650, 0.8, 'lowpass');
      // DAÑO y EMPUJE una sola vez por enemigo, según su categoría
      for (const t of this.combat.inCircle(c.x, c.z, R)) {
        const kind = rango(t), { dx, dz } = this.awayFrom(t, c.x, c.z);
        this.hit(t, d.blast[kind]);
        polvo(this.vfx, t.pos, 10, 0.6);
        if (t.prop || t.dead || kind === 'jefe') continue;
        this.combat.push(t, dx, dz, kind === 'soldado' ? 12 : 6);
        retener(this.combat, t, kind === 'soldado' ? 0.8 : 0.45, { lift: kind === 'soldado' ? 0.9 : 0.3, giro: kind === 'soldado' ? 7 : 0 });
      }
    }
    quitarSello() { if (this.seal) { this.seal.dispose(); this.seal = null; } }
    restoreCam() {
      super.restoreCam();
      if (this.pitchAntes !== undefined) { this.g.chase.pitch = this.pitchAntes; this.pitchAntes = undefined; }
    }
    cleanup() {
      this.quitarSello(); this.restoreCam();
      for (const c of this.estelas || []) { this.vfx.group.remove(c.mesh); c.dispose(); }
      this.estelas = [];
      if (this.origen && !this.g.player.fly) this.p.pose.dy = 0;
    }
  };
}

/* ---------- KYRA · ESCUDO: VÓRTICE DE HOJAS OTOÑALES ----------
   Las hojas suben desde el suelo y giran a su alrededor (ella se mueve libre). Al recibir un golpe o un proyectil se
   compactan un instante en una barrera, estallan y vuelven al remolino. Al acabar se van en espiral ascendente. */
// ENVOLVENTE DEL VÓRTICE: cúpula ámbar casi transparente (solo el borde brilla) con vetas que suben; al recibir un
// golpe, una onda recorre su superficie desde el punto de impacto
export function leafDome(r) {
  const uni = { uT: { value: 0 }, uA: { value: 0 }, uHit: { value: 1 }, uDir: { value: new THREE.Vector3(1, 0, 0) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vO; void main(){ vO = normalize(position); vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = -mv.xyz; gl_Position = projectionMatrix*mv; }',
    fragmentShader: `uniform float uT; uniform float uA; uniform float uHit; uniform vec3 uDir; varying vec3 vN; varying vec3 vV; varying vec3 vO;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        float veta = pow(abs(sin(atan(vO.z, vO.x)*7.0 + vO.y*9.0 - uT*3.2)), 14.0) * 0.5 + pow(abs(sin(atan(vO.z, vO.x)*5.0 - vO.y*13.0 + uT*2.1)), 18.0) * 0.4;
        float ang = acos(clamp(dot(vO, uDir), -1.0, 1.0));
        float onda = smoothstep(0.3, 0.0, abs(ang - uHit*3.3)) * (1.0 - uHit);
        float foco = smoothstep(0.9, 0.0, ang) * (1.0 - uHit) * (1.0 - uHit);
        vec3 col = mix(vec3(0.95,0.42,0.05), vec3(1.0,0.85,0.35), clamp(f + onda, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(f*0.62 + veta*0.16 + onda*0.85 + foco*0.5, 0.0, 1.0) * uA); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 24), mat);
  mesh.scale.set(1, 1.12, 1); mesh.renderOrder = 6;
  return { mesh, uni, dispose() { mesh.geometry.dispose(); mat.dispose(); } };
}

export class LeafWardSkill extends Skill {
  static background = true;
  begin() { this.start(); return true; }
  build() {
    const d = this.def;
    return [
      { name: 'alzar', dur: d.rise, enter: this.enterRise, tick: (dt, k) => this.girar(dt, 0.6 + (d.radius - 0.6) * ease(k), 0.4 + 2.2 * ease(k), ease(k), 0) },
      { name: 'escudo', dur: Math.max(0.5, BUTTON_TIMES.escudo.act - d.rise), tick: (dt) => this.girar(dt, d.radius, 2.6, 1, 0) },
      { name: 'dispersar', dur: d.leave, enter: () => { this.open = false; this.g.onShieldBlock = null; this.sfx('shimmer'); }, tick: (dt, k) => this.girar(dt, d.radius + 1.6 * k, 2.6 + 2.5 * k, 1 - ease(k), 3.2 * k * k) },
    ];
  }
  enterRise() {
    const mob = navigator.maxTouchPoints > 0, p = this.p;
    this.storm = new LeafStorm(this.g.scene, { n: mob ? 240 : 420, spare: mob ? 140 : 240, height: 2.6 });
    // BARRERA: las mismas hojas apretadas en una pared alrededor de ella (solo se ve al recibir un golpe)
    const N = 150, mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7, emissive: 0x6a3000, emissiveIntensity: 0.6, transparent: true });
    const wall = new THREE.InstancedMesh(GEOS.autumn(), mat, N), o = new THREE.Object3D(), col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const a = i * 2.39996, y = (i + 0.5) / N * 2.2, r = this.def.radius * (0.82 + 0.1 * Math.sin((y / 2.2) * Math.PI));
      o.position.set(Math.cos(a) * r, y + 0.1, Math.sin(a) * r); o.rotation.set(rnd(-0.5, 0.5), -a + Math.PI / 2, rnd(-1.4, 1.4)); o.scale.setScalar(rnd(0.11, 0.18)); o.updateMatrix();
      wall.setMatrixAt(i, o.matrix); wall.setColorAt(i, col.setHex(COLORS.autumn[i % 4]));
    }
    wall.frustumCulled = false; wall.visible = false; this.g.scene.add(wall);
    this.wall = wall; this.hard = 0; this.open = true;
    const storm = this.storm, scene = this.g.scene;
    // ENVOLVENTE y dos CINTURONES de hojas inclinados que giran en sentidos opuestos: capas y profundidad
    const dome = leafDome(this.def.radius * 0.96);
    scene.add(dome.mesh);
    const rings = [[1, 0.34], [-1, -0.42]].map(([dir, tilt]) => {
      const M = mob ? 34 : 56, rm = mat.clone(), ring = new THREE.InstancedMesh(wall.geometry, rm, M);
      for (let i = 0; i < M; i++) {
        const a = (i / M) * TAU, r = this.def.radius * rnd(0.98, 1.12);
        o.position.set(Math.cos(a) * r, rnd(-0.14, 0.14), Math.sin(a) * r); o.rotation.set(rnd(-0.6, 0.6), -a, rnd(-0.6, 0.6)); o.scale.setScalar(rnd(0.07, 0.13)); o.updateMatrix();
        ring.setMatrixAt(i, o.matrix); ring.setColorAt(i, col.setHex(COLORS.autumn[(i + (dir > 0 ? 0 : 2)) % 4]));
      }
      const pivot = new THREE.Group(); pivot.add(ring); pivot.rotation.z = tilt; ring.frustumCulled = false; scene.add(pivot);
      return { pivot, ring, mat: rm, dir };
    });
    this.dome = dome; this.rings = rings; this.domeT = 0;
    // REMOLINO DE HOJAS EN EL SUELO: brazos en espiral rojos, naranjas y dorados con hojas que giran hacia ella
    this.swirl = new GroundSwirl(scene, p.pos.x, p.pos.z, { r: this.def.radius * 1.25, colors: [0x7a2410, 0xe8661a, 0xffd25a], flow: -1, spin: 1, arms: 3, shape: 'leaf', n: 70, rise: 0.9, strength: 0.9 });
    this.track({ kill: () => this.swirl.dispose() });
    this.track({ kill: () => {
      storm.dispose(); scene.remove(wall, dome.mesh); dome.dispose();
      for (const R of rings) { scene.remove(R.pivot); R.mat.dispose(); R.ring.dispose(); }
      wall.geometry.dispose(); mat.dispose(); wall.dispose();
    } });
    this.g.onShieldBlock = (from) => this.golpe(from);
    this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.3, r1: this.def.radius * 1.3, dur: 0.6, color: 0xffb040 });
    this.sfx('wind'); audio.whoosh();
  }
  // golpe recibido o proyectil desviado: las hojas se compactan, estallan hacia el atacante y regresan
  golpe(from) {
    if (!this.open || this.hard > 0.25) return;
    this.hard = 0.45;
    const p = this.p, c = p.pos;
    let dx = from ? from.x - c.x : rnd(-1, 1), dz = from ? from.z - c.z : rnd(-1, 1);
    const l = Math.hypot(dx, dz) || 1, x = c.x + (dx / l) * this.def.radius, z = c.z + (dz / l) * this.def.radius;
    this.storm.burst(x, c.y + 1, z, 34, 0.9);
    this.dome.uni.uDir.value.set(dx / l, 0.05, dz / l).normalize(); this.dome.uni.uHit.value = 0; // onda desde el impacto
    for (let i = 0; i < 14; i++) { const ox = x + rnd(-0.8, 0.8), oy = c.y + rnd(0.3, 2), oz = z + rnd(-0.8, 0.8); this.g.fx.spark.emit(ox, oy, oz, (c.x - ox) * 3.2, (c.y + 1 - oy) * 3.2, (c.z - oz) * 3.2, 0.3, 0.09, 0.02, 0xffe08a, 0xff8a20, 0.9, 0, 0, 1); } // ABSORCIÓN
    this.vfx.orb(V(x, c.y + 1, z), { r: 0.45, color: 0xffd86a, life: 0.25 });
    for (let i = 0; i < 12; i++) this.g.fx.sparkle(x + rnd(-0.5, 0.5), c.y + rnd(0.3, 1.8), z + rnd(-0.5, 0.5), 0xffd86a, 1.1);
    this.shake(0.08); this.sfx('stick');
  }
  girar(dt, r, h, k, sube) {
    const p = this.p, c = V(p.pos.x, p.pos.y + sube, p.pos.z);
    this.hard = Math.max(0, (this.hard || 0) - dt);
    const comp = clamp(this.hard / 0.3, 0, 1);
    this.storm.update(dt, c, { r: r * (1 - 0.12 * comp), h: h * (1 - 0.1 * comp), k: k * (1 - 0.35 * comp) });
    for (const m of this.storm.cores) m.material.opacity *= 0.45; // el embudo, tenue: Kyra se sigue viendo
    this.swirl.moveTo(p.pos.x, p.pos.z); this.swirl.update(dt, clamp(k * 1.3, 0, 1), clamp(r / this.def.radius, 0.2, 1.3));
    const U = this.dome.uni, grow = 1 + sube * 0.18;
    U.uT.value += dt; U.uA.value = k; U.uHit.value = Math.min(1, U.uHit.value + dt * 2.2);
    this.dome.mesh.position.set(c.x, c.y + p.H * 0.5, c.z);
    this.dome.mesh.scale.set(grow * (1 - 0.08 * comp), grow * 1.12, grow * (1 - 0.08 * comp));
    for (const R of this.rings) {
      R.pivot.position.set(c.x, c.y + p.H * (0.5 + R.dir * 0.12) + sube * 0.3 * R.dir, c.z);
      R.ring.rotation.y += dt * R.dir * (2.4 + comp * 4);
      R.pivot.scale.setScalar(Math.max(0.01, (0.35 + 0.65 * k) * (1 + sube * 0.3) * (1 - 0.1 * comp)));
      R.mat.opacity = Math.min(1, k * 1.4);
    }
    this.wall.visible = comp > 0.01;
    this.wall.position.set(p.pos.x, p.pos.y, p.pos.z); this.wall.rotation.y += dt * 2.5;
    this.wall.material.opacity = comp; this.wall.scale.setScalar(1 + 0.25 * (1 - comp));
    if (this.open) {
      const n = this.combat.projectiles.filter((q) => q.owner === 'boss' && !q.dead && Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < this.def.radius + 0.4);
      if (n.length) this.golpe(n[0].pos);
      this.combat.deflect(p.pos.x, p.pos.z, this.def.radius);
    }
    if (Math.random() < 0.5 * k) { const a = rnd(0, TAU), rr = r * rnd(0.5, 1); this.g.fx.sparkle(c.x + Math.cos(a) * rr, c.y + rnd(0.2, h), c.z + Math.sin(a) * rr, 0xffd86a, 0.8); }
  }
  cleanup() { this.g.onShieldBlock = null; }
}

export function especiales(S, base) {
  return { blinkonda: blinkOnda(base.BlinkSkill), fusion: fusionColas(base.Skill), atrapacola: atrapaCola(base.Skill), vueloarena: vueloArena(base.FlightSkill) };
}
