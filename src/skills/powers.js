import { Caceria } from './dona_caceria.js';
import { PatasEnergia } from './dona_patas.js';
import { puedeFelina } from './dona_felina.js';
import * as THREE from 'three';
import { EscudoEspejismo } from './escudo_espejismo.js';
import { astro, corona, sombras, halos, sangre } from './dona_vfx.js';
import { crearGeoda } from '../geoda.js';
import { guardianKairo } from './guardian_kairo.js';
import { lanzamientoKairo } from './lanzamiento_kairo.js';
import { BUTTON_TIMES, recharge } from './config.js';
import { rnd, TAU } from './attack.js';
import { Skill, DEG, ease, lerp, clamp, V, boneWorld } from './base.js';
import { terrainH } from '../terrain.js';
import { ui } from '../ui.js';
import { douseFires, smotherFires, propsNear, captureProp, dropFlung, wetGround } from './envreact.js';
import { propModel } from '../props.js';
import { auroraShield, frostArea } from './magicfx.js';
import { MirageWard, TsunamiWave, WaterVortex, FoamPool, WaterShield, MagmaGeyser, ObsidianSpikes, CrystalDebris } from './fx4.js';
import { ObsidianaTK, cristal } from './obsidiana_tk.js';
import { envSpeedMul } from './config.js';
import { crackDecal } from './powers3.js';
import { GroundSwirl } from './swirl.js';
import { addExtra } from './animesp.js';
import { CLONE_ROLES, openSelect, closeSelect, tickSelect, cycleSelect, keySelect, canConfirm, confirmSelect, tickJobs, disposeJobs, copyPower } from './fenecclones.js';
import { auroraShow } from '../auroragfx.js';

// PODERES ESPECIALES NUEVOS (3 por héroe; la Zorra Ártica tiene 4).
// Cada poder es una lista de etapas PREPARACIÓN → EJECUCIÓN → RECUPERACIÓN (como skills/hero.js).
// Números en skills/config.js · efectos visuales en skills/vfx.js y skills/vfx2.js · sonidos en audio.js (sfx).
// Los poderes "de fondo" (vuelo, Fata Morgana) no bloquean a los demás: el gestor los lleva aparte.

const back = (k) => 1 - Math.pow(1 - k, 3); // salida rápida y frenada suave

// ESCUDO QUE ACOMPAÑA AL HÉROE: burbuja ajustada a su cuerpo, centrada en él en CADA fotograma (camina, salta y gira
// con él; nunca se queda donde se activó). Translúcida: el modelo se ve siempre. end() la apaga suavemente.
export function followShield(sk, { color, rim, band = 0xffffff, band2 = null, op = 0.34, fin = 0.35, aros = true } = {}) {
  const p = sk.p;
  const sh = sk.v2.shell(sk.center(0.5), { r: 1, color, rim, opacity: 0, power: 2.8, core: 0.02, life: 0 });
  const mk = (c) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); m.userData.own = true; return m; };
  const bm = mk(band), bm2 = mk(band2 ?? band);
  const geo = new THREE.TorusGeometry(1.03, 0.012, 6, 72);
  const t1 = new THREE.Mesh(geo, bm), t2 = new THREE.Mesh(geo, bm2), t3 = new THREE.Mesh(geo, bm);
  if (aros) sh.mesh.add(t1, t2, t3);
  let endAt = 0;
  sh.onUpdate = (t) => {
    const k = Math.min(1, t / fin) * (endAt ? Math.max(0, 1 - (t - endAt) / 0.45) : 1);
    const s = 1 + 0.025 * Math.sin(t * 7);
    sh.mesh.position.set(p.pos.x, p.pos.y + p.H * 0.52 + (p.pose.dy || 0), p.pos.z);
    sh.mesh.scale.set(p.H * 0.6 * s, p.H * 0.72 * s, p.H * 0.6 * s);
    sh.mat.uniforms.uOp.value = op * k;
    t1.rotation.set(Math.PI / 2 + 0.35 * Math.sin(t * 0.9), t * 1.7, 0);
    t2.rotation.set(0.5 * Math.sin(t * 0.7), -t * 1.3, Math.PI / 2);
    t3.rotation.set(Math.PI / 2 - 0.6, t * 0.8, 0.6);
    bm.opacity = 0.55 * k; bm2.opacity = 0.45 * k;
    if (endAt && t - endAt > 0.5) { geo.dispose(); sh.kill(); }
  };
  return { mesh: sh.mesh, end: () => { if (!endAt && sh.it) endAt = Math.max(0.001, sh.it.t); } };
}
const fadeIO = (k, a = 0.15) => (k < a ? k / a : k > 1 - a ? (1 - k) / a : 1);

/* ====================================================================== */
/*  KOMODO — GÉISER                                                        */
/* ====================================================================== */
export class GeyserSkill extends Skill {
  begin() {
    const d = this.def, p = this.p;
    // anillo de géiseres alrededor + uno bajo cada enemigo cercano
    this.spots = [];
    // sin géiseres entre la cámara y el héroe (taparían la vista)
    const cam = this.g.camera.position, cx = cam.x - p.pos.x, cz = cam.z - p.pos.z, cl = Math.hypot(cx, cz) || 1;
    for (let i = 0; i < d.count * 2 && this.spots.length < d.count; i++) {
      const a = (i / d.count) * TAU * 0.5 + rnd(-0.2, 0.2) + i * 0.37, r = d.ring * rnd(0.6, 1.05);
      const ox = Math.cos(a), oz = Math.sin(a);
      if ((ox * cx + oz * cz) / cl > 0.45) continue;
      this.spots.push({ x: p.pos.x + ox * r, z: p.pos.z + oz * r, delay: rnd(0, 0.45) });
    }
    for (const t of this.combat.inCircle(p.pos.x, p.pos.z, d.ring * 1.6)) this.spots.push({ x: t.pos.x, z: t.pos.z, delay: 0.05, target: true });
    this.start();
    return true;
  }
  build() {
    const d = this.def, pose = this.pose;
    let G = null; // postura de guardián volcánico (solo animación corporal)
    return [
      { name: 'preparacion', dur: d.prep, enter: () => { this.lock(true); this.sfx('rumble'); G = this.guardian = guardianKairo(this); }, tick: (dt) => {
        if (G) G.tick(dt);
        if (Math.random() < 0.4) this.vfx.fire(this.p.pos.x, this.p.pos.y + 0.2, this.p.pos.z, 1, 0.8);
      } },
      { name: 'golpe-y-grietas', dur: d.crackT, enter: this.enterSlam, tick: this.tickCracks },
      { name: 'erupcion', dur: d.exec, enter: this.enterErupt, tick: this.tickErupt },
      // la postura aguanta lo mismo que la protección del botón (el géiser y sus tiempos no cambian)
      { name: 'guardia', dur: Math.max(0, BUTTON_TIMES.escudo.act - d.prep - d.crackT - d.exec - d.recover * 0.5), enter: () => this.lock(false), tick: (dt) => { if (G) G.tick(dt); } },
      { name: 'recuperacion', dur: d.recover, enter: () => { if (G) G.salir(); }, tick: (dt) => { if (G) G.tick(dt); }, exit: () => { if (G) G.fin(); } },
    ];
  }
  enterSlam() {
    const p = this.p;
    this.shake(0.25); this.sfx('crack');
    this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.5, r1: 4, dur: 0.4, color: 0xff7a2a });
    this.vfx.dust(p.pos.x, p.pos.y + 0.1, p.pos.z, 10, 2);
    // grietas de magma: del héroe hacia cada géiser
    for (const s of this.spots) {
      const dx = s.x - p.pos.x, dz = s.z - p.pos.z, len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      const ang = Math.atan2(dx, dz);
      let x = p.pos.x, z = p.pos.z, a = ang;
      const segs = 3;
      for (let i = 0; i < segs; i++) { // grieta quebrada en tramos
        const l = len / segs, na = ang + rnd(-0.35, 0.35);
        this.track(this.v2.crack(x, z, l + 0.3, na, { life: this.def.crackT + 0.6 + s.delay, width: 0.18 + 0.12 * Math.random() }));
        x += Math.sin(na) * l; z += Math.cos(na) * l; a = na;
      }
      this.track(this.vfx.telegraph('disc', { x: s.x, z: s.z, r: this.def.radius, color: 0xff5a1a, opacity: 0.35 })).setProgress(0.2);
    }
  }
  tickCracks(dt, k) {
    if (this.guardian) this.guardian.tick(dt);
    for (const h of this.handles) if (h && h.setProgress) h.setProgress(0.2 + 0.8 * k);
    if (Math.random() < 0.5) { const s = this.spots[Math.floor(Math.random() * this.spots.length)]; this.g.fx.ember(s.x, terrainH(s.x, s.z), s.z, 1); this.g.fx.smokePuff(s.x, terrainH(s.x, s.z) + 0.2, s.z, 0.6, 0x3a2a22); }
  }
  enterErupt() {
    for (const h of this.handles) if (h && h.shape === 'disc') h.kill();
    this.shake(this.def.shake);
    this.sfx('eruption');
    if (this.guardian) this.guardian.golpe(); // encaja la fuerza de la erupción
    this.hitSet = new Set();
  }
  tickErupt(dt, k) {
    const d = this.def, t = this.t;
    this.p.evadeT = Math.max(this.p.evadeT, 0.15); // ESCUDO: las columnas de magma lo protegen
    this.combat.deflect(this.p.pos.x, this.p.pos.z, d.ring); // y frenan los proyectiles
    if (this.guardian) this.guardian.tick(dt);
    for (const s of this.spots) {
      const lt = t - s.delay;
      if (lt < 0) continue;
      if (!s.g) { // nace el géiser
        s.g = new MagmaGeyser(this.g, s.x, s.z, { r: d.radius * 0.6, h: d.height * rnd(0.75, 1.1), life: d.exec - s.delay + 0.3 }); // columna de magma con volumen, corona y salpicaduras
        this.track(s.g);
        const y = s.g.y;
        this.vfx.ring(s.x, null, s.z, { r0: 0.3, r1: d.radius * 1.8, dur: 0.5, color: 0xffa040 });
        this.vfx.fire(s.x, y + 0.2, s.z, 4, 1.3);
        for (let i = 0; i < 6; i++) this.g.fx.rock(s.x, y + 0.3, s.z);
        this.vfx.sparks(s.x, y + 1, s.z, 0xffc060, 10, 4);
        for (const tg of this.combat.inCircle(s.x, s.z, d.radius)) {
          if (this.hitSet.has(tg)) continue; // cada enemigo recibe un solo golpe de géiser
          this.hitSet.add(tg);
          this.hit(tg, d.damage);
          const { dx, dz } = this.awayFrom(tg, s.x, s.z);
          this.combat.push(tg, dx || 0.1, dz, d.force);
          this.burn(tg, d.burnT, d.burnDps);
        }
      }
      const lk = clamp(lt / 0.25, 0, 1), fall = clamp((lt - (d.exec - s.delay) * 0.6) / ((d.exec - s.delay) * 0.4), 0, 1);
      s.g.setHeight(back(lk) * (1 - fall * 0.85));
      if (Math.random() < 0.22) {
        const hgt = s.g.height;
        this.g.fx.flame(s.x, s.g.y + hgt * rnd(0.2, 0.9), s.z, 1.2, 0.5);
        this.g.fx.ember(s.x, s.g.y + hgt * 0.8, s.z, 1.4);
        if (Math.random() < 0.3) this.g.fx.smokePuff(s.x, s.g.y + hgt, s.z, 1.3, 0x40302a);
      }
    }
  }
  burn(t, secs, dps) {
    const c = this.combat;
    this.linger({ life: secs, update: (dt) => { if (!t.dead) { c.damage(t, dps * dt, { quiet: true, cast: this }); if (Math.random() < 0.2) this.g.fx.flame(t.pos.x, t.pos.y + 0.4, t.pos.z, 0.6, 0.3); } }, end: () => {} });
  }
}

/* ====================================================================== */
/*  KOMODO — LAVA NEGRA                                                    */
/* ====================================================================== */
export class BlackLavaSkill extends Skill {
  begin() {
    const p = this.p, d = this.def;
    const tgt = this.combat.aimTarget(p.pos.x, p.pos.z, p.facing, 40 * DEG, d.length);
    if (tgt) this.face(tgt.pos.x, tgt.pos.z);
    this.dir = this.fwd;
    this.origin = V(p.pos.x + this.dir.x * 0.8, 0, p.pos.z + this.dir.z * 0.8);
    this.start();
    return true;
  }
  build() {
    const d = this.def, pose = this.pose;
    let A = null; // animación corporal del lanzamiento (skills/lanzamiento_kairo.js); sin esqueleto, la inclinación de siempre
    return [
      { name: 'preparacion', dur: d.prep, enter: () => { this.lock(true); this.sfx('hiss'); A = this.anim = lanzamientoKairo(this); }, tick: (dt, k) => { // carga el brazo
        if (A) A.tick(); else { pose.rx = -0.25 * k; pose.sy = 1 - 0.08 * k; }
        const c = this.center(0.55);
        this.g.fx.smokePuff(c.x + this.dir.x * 0.6, c.y, c.z + this.dir.z * 0.6, 0.5, 0x15100e);
      } },
      { name: 'propagacion', dur: d.spreadT, enter: this.enterFlow, tick: this.tickFlow },
      { name: 'recuperacion', dur: d.recover, enter: () => { this.lock(false); this.leaveZone(); if (A) A.salir(); if (this.doused) ui.banner('good', `🌑 ¡La lava negra sofoca ${this.doused} ${this.doused > 1 ? 'focos' : 'foco'}!`, `+${30 * this.doused} puntos`); }, tick: (dt, k) => { if (A) A.tick(); else { pose.rx = lerp(0.35, 0, k); pose.sy = lerp(1.05, 1, k); } }, exit: () => { if (A) A.fin(); } },
    ];
  }
  dispose() { if (this.anim) this.anim.limpiar(); super.dispose(); }
  // LA LAVA NEGRA CUBRE MUCHO TERRENO: un río principal ancho y largo y, desde su mitad, dos brazos que
  // se abren a los lados. Todo avanza de forma progresiva (primero el río, luego los brazos), con un charco
  // en el origen, grietas incandescentes en las orillas y suelo quemado que queda después.
  enterFlow() {
    const d = this.def;
    const y0 = this.p.pos.y + 0.6, hf = (x, z) => this.p.floorY(x, z, y0), life = d.spreadT + d.zoneT + d.recover;
    const rot = (v, a) => ({ x: v.x * Math.cos(a) - v.z * Math.sin(a), z: v.x * Math.sin(a) + v.z * Math.cos(a) });
    const mid = V(this.origin.x + this.dir.x * d.length * 0.38, 0, this.origin.z + this.dir.z * d.length * 0.38);
    this.flows = [{ o: this.origin, dir: this.dir, len: d.length, w: d.width, t0: 0, t1: 0.8 }];
    for (const a of [-0.65, 0.65]) this.flows.push({ o: mid, dir: rot(this.dir, a), len: d.length * 0.55, w: d.width * 0.6, t0: 0.35, t1: 1 });
    this.flows.push({ o: V(this.origin.x - this.dir.x * 2.5, 0, this.origin.z - this.dir.z * 2.5), dir: this.dir, len: 6, w: d.width * 1.15, t0: 0, t1: 0.3 }); // charco a los pies de Kairo
    for (const f of this.flows) { f.flow = this.v2.lavaFlow(f.o, f.dir, { len: f.len, width: f.w, life, hf }); f.k = 0; f.cracked = 0; }
    this.flow = this.flows[0].flow;
    this.hitSet = new Set();
    this.shake(0.35);
    this.sfx('lava');
    this.vfx.ring(this.origin.x, null, this.origin.z, { r0: 0.5, r1: d.width * 1.2, dur: 0.6, color: 0xff5a10 });
  }
  tickFlow(dt, k) {
    const d = this.def, pose = this.pose;
    if (this.anim) this.anim.tick(); else { pose.rx = 0.35; pose.sy = 1.05; } // escupe / empuja la lava hacia delante
    this.shake(0.05 + 0.05 * Math.sin(this.t * 20)); // el suelo retumba mientras se extiende
    for (const f of this.flows) {
      const kk = clamp((k - f.t0) / (f.t1 - f.t0), 0, 1), e = back(kk);
      f.k = e;
      f.flow.setProgress(e);
      if (kk <= 0 || kk >= 1) continue;
      const front = f.len * e, fx = f.o.x + f.dir.x * front, fz = f.o.z + f.dir.z * front, fy = terrainH(fx, fz);
      // la lava negra cubre y sofoca los focos de incendio por donde avanza
      this.doused = (this.doused || 0) + smotherFires(this.g, fx, fz, f.w * 0.65, 'lava');
      // frente de la corriente: humo negro denso, brasas y chispas naranjas a todo lo ancho
      for (let i = 0; i < 4; i++) {
        const s = rnd(-0.5, 0.5) * f.w;
        this.g.fx.smokePuff(fx - f.dir.z * s, fy + 0.4, fz + f.dir.x * s, 1.3, 0x0c0908);
        this.g.fx.ember(fx - f.dir.z * s, fy + 0.2, fz + f.dir.x * s, 1.4);
      }
      if (Math.random() < 0.6) this.vfx.sparks(fx, fy + 0.3, fz, 0xff8a2a, 4, 3.4);
      // grietas incandescentes que se abren en las orillas según avanza
      if (front - f.cracked > 2.2) {
        f.cracked = front;
        for (const sd of [-1, 1]) { const x = fx - f.dir.z * sd * f.w * 0.55, z = fz + f.dir.x * sd * f.w * 0.55; this.v2.crack(x, z, rnd(1.5, 3), Math.atan2(f.dir.x, f.dir.z) + sd * rnd(0.6, 1.3), { life: d.zoneT, width: 0.25, color: 0xff4a10 }); }
      }
    }
    for (const t of this.inFlow()) {
      if (this.hitSet.has(t)) continue;
      this.hitSet.add(t);
      this.hit(t, d.damage);
      this.combat.push(t, this.dir.x, this.dir.z, d.force);
      this.vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.4, r1: 2.6, dur: 0.4, color: 0xff6a1a });
      this.vfx.fire(t.pos.x, t.pos.y + 0.3, t.pos.z, 6, 1.2);
    }
  }
  // enemigos sobre la lava (por donde ya ha llegado cada corriente)
  inFlow() {
    return this.combat.targets().filter((t) => this.flows.some((f) => {
      const px = t.pos.x - f.o.x, pz = t.pos.z - f.o.z, along = px * f.dir.x + pz * f.dir.z;
      if (along < 0 || along > f.len * f.k) return false;
      return Math.abs(px * -f.dir.z + pz * f.dir.x) < f.w * 0.5 + t.radius;
    }));
  }
  // punto al azar sobre la lava
  randomOnLava() {
    const f = this.flows[Math.floor(Math.random() * this.flows.length)], r = Math.random() * f.len * f.k, s = rnd(-0.42, 0.42) * f.w;
    return { x: f.o.x + f.dir.x * r - f.dir.z * s, z: f.o.z + f.dir.z * r + f.dir.x * s };
  }
  // la lava se queda ardiendo un tiempo: ralentiza y quema a quien la pisa
  leaveZone() {
    const d = this.def, fx = this.g.fx;
    let drop = 0, bubble = 0;
    this.linger({
      life: d.zoneT,
      update: (dt) => {
        for (const t of this.inFlow()) { this.combat.slow(t, d.slowF, 0.6); this.combat.damage(t, (t.heavy ? d.dps : d.dps * 0.5) * dt, { quiet: true, cast: this }); }
        drop -= dt; bubble -= dt;
        while (drop <= 0) { // brasas y humo por toda la superficie (más cuanto más grande)
          drop += 0.025;
          const q = this.randomOnLava(), y = terrainH(q.x, q.z);
          if (Math.random() < 0.5) fx.ember(q.x, y + 0.1, q.z, 1.2); else fx.smokePuff(q.x, y + 0.3, q.z, 0.9, 0x120d0b);
        }
        if (bubble <= 0) { // burbujas que revientan con un destello
          bubble = rnd(0.12, 0.3);
          const q = this.randomOnLava(), y = terrainH(q.x, q.z);
          this.vfx.ring(q.x, y + 0.15, q.z, { r0: 0.1, r1: rnd(0.6, 1.2), dur: 0.35, color: 0xff7a2a });
          for (let i = 0; i < 4; i++) fx.ember(q.x, y + 0.2, q.z, 1.6);
        }
      },
      end: () => this.scorch(),
    });
  }
  // suelo quemado: manchas oscuras que se quedan un rato después de que la lava se enfríe
  scorch() {
    const geo = new THREE.CircleGeometry(1, 20); geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const q = this.randomOnLava(), r = rnd(1.2, 2.6);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x0e0a08, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.userData.own = true;
      m.position.set(q.x, terrainH(q.x, q.z) + 0.05, q.z); m.scale.set(r, 1, r * rnd(0.6, 1)); m.rotation.y = rnd(0, 6);
      this.vfx.add(m, 12, (it) => { const k = it.t / 12; m.material.opacity = 0.55 * (k > 0.7 ? (1 - k) / 0.3 : 1); if (Math.random() < 0.02) this.g.fx.smokePuff(m.position.x, m.position.y + 0.3, m.position.z, 0.5, 0x2a2624); });
    }
  }
}

/* ====================================================================== */
/*  LINCE — UMBRA (eclipse solar)                                          */
/* ====================================================================== */
/* Remolino de suelo (como el Maelstrom) bajo Dona en Umbra, Penumbra y Luna de Sangre. Nace al activar el poder, sigue a Dona,
   se funde con el efecto principal (crece en la carga, se mantiene mientras dura y se desvanece en la recuperación) y se
   retira al terminar o al cancelarse. Cada poder tiene su propia paleta y sentido de giro. Es solo visual. */
function conRemolino(sk, stages, o) {
  const first = stages[0], last = stages.length - 1;
  stages.forEach((st, i) => {
    const en = st.enter, tk = st.tick;
    st.enter = function () {
      if (i === 0 && !this.sw) {
        this.sw = new GroundSwirl(this.g.scene, this.p.pos.x, this.p.pos.z, { r: o.r, colors: o.colors, flow: o.flow, spin: o.spin, arms: o.arms || 4, shape: 'dot', n: o.n || 90, rise: o.rise || 0.6, strength: o.strength || 0.9, hf: (x, z) => this.gy(x, z) });
        this.swA = 0;
      }
      if (en) en.call(this);
    };
    st.tick = function (dt, k) {
      if (tk) tk.call(this, dt, k);
      const sw = this.sw; if (!sw) return;
      const fin = i === last ? 1 - k : 1;                      // la última etapa lo desvanece
      const gr = o.grow ? o.grow(this, i, k) : 1;
      this.swA += (fin * (o.alpha ? o.alpha(this, i, k) : 1) - this.swA) * Math.min(1, dt * 7);
      sw.moveTo(this.p.pos.x, this.p.pos.z);
      sw.update(dt, clamp(this.swA, 0, 1), clamp(gr, 0.15, 1));
    };
  });
  return stages;
}
function quitaRemolino(sk) { if (sk.sw) { sk.sw.dispose(); sk.sw = null; } }

export class UmbraSkill extends Skill {
  begin() { this.start(); return true; }
  build() {
    const d = this.def, pose = this.pose;
    // MODO DE CACERÍA (con los pies en el suelo): se echa a cuatro patas, acecha y corre como un lince con el jugador
    // al mando; al pulsar PODER otra vez (o a los 4,5 s) frena, se recoge y enlaza con el eclipse de siempre.
    // Es intocable al transformarse y al cargar; mientras corre libre, no.
    const libre = () => { this.p.evadeT = Math.max(this.p.evadeT, 0.15); };
    const polvo = (n, k) => { const p = this.p; for (let j = 0; j < n; j++) this.g.fx.dustPuff(p.pos.x + rnd(-0.4, 0.4), p.pos.y + 0.05, p.pos.z + rnd(-0.4, 0.4), k); };
    this.cazo = puedeFelina(this.p);
    const previas = !this.cazo ? [] : [
      { name: 'descenso', dur: 0.5, enter: () => { this.fel = new Caceria(this); this.av = this.latido = this.motas = 0; }, tick: (dt, k) => { libre(); this.fel.bajar(dt, k); } },
      { name: 'acecho', dur: 0.55, tick: (dt, k) => { libre(); this.fel.acechar(dt, k); } },
      { name: 'caceria', dur: 4.5, enter: () => this.soltarCaza(polvo), tick: (dt) => {
        const p = this.p;
        this.tCaza += dt;
        this.zarpazo(dt);
        p.moveMul = lerp(1, 1.75, ease(Math.min(1, this.tCaza / 0.8))); // aceleración progresiva hasta el sprint
        this.fel.cazar(dt);
        this.avisar(dt, 0.55 * clamp((this.tCaza - (4.5 - 0.9)) / 0.9, 0, 1)); // últimos 0,9 s de carrera (mismo reloj que dispara el ataque)
        if (this.boton) this.g.toolCd[this.boton] = 0;                  // el botón sigue encendido: ataca al pulsarlo
        if (p.swimming || p.scripted || p.locked || p.fly) this.endStage();
      }, exit: () => { const p = this.p; p.cazando = false; p.moveMul = 1; p.preludio = true; this.v0 = { x: p.vx, z: p.vz }; polvo(8, 0.7); } },
      { name: 'frenada', dur: 0.35, enter: () => { this.av0 = this.av || 0; this.vfx.ring(this.p.pos.x, this.p.pos.y + 0.08, this.p.pos.z, { r0: 0.3, r1: 3.6, dur: 0.45, color: 0xc07aff, opacity: 0.85 }); this.sfx('dark'); }, tick: (dt, k) => { const p = this.p, r = (1 - k) * (1 - k); libre(); if (!p.swimming) { p.vx = this.v0.x * r; p.vz = this.v0.z * r; } this.zarpazo(dt); this.fel.frenar(dt, k); this.avisar(dt, lerp(Math.max(this.av0, 0.3), 0.75, k)); } },
      { name: 'carga', dur: 0.45, tick: (dt, k) => {
        libre(); this.fel.cargar(dt, k);
        this.avisar(dt, lerp(0.75, 1, k));
        const c = this.center(0.25), a = rnd(0, TAU); // la energía de Umbra se concentra en ella
        this.g.fx.spark.emit(c.x + Math.cos(a) * 1.3, c.y + rnd(-0.2, 0.7), c.z + Math.sin(a) * 1.3, -Math.cos(a) * 3.6, 0, -Math.sin(a) * 3.6, 0.34, 0.16, 0.03, 0xc9a8ff, 0x4a1a90, 0.85, 0, 0, 0);
      } },
    ];
    return [...previas, ...conRemolino(this, [
      { name: 'oscurecer', dur: d.prep, enter: this.enterDark, tick: (dt, k) => { this.tickDark(dt, k); if (this.patas) { this.patas.set(Math.max(0, 1 - k / 0.45), dt); if (k >= 0.45) { this.patas.fin(); this.patas = null; } } if (this.fel) { this.fel.saltar(dt, Math.min(1, k / 0.85)); if (k >= 0.85) { this.fel.fin(); this.fel = null; } } } },
      { name: 'energia-oscura', dur: d.exec, enter: this.enterBurst, tick: this.tickBurst },
      { name: 'recuperacion', dur: d.recover, enter: () => { this.lock(false); this.amb.end(); this.sombra.fin(); }, tick: (dt, k) => { pose.dy = lerp(0.5, 0, k); pose.rx = lerp(-0.2, 0, k); } },
    ], { r: d.radius * 0.8, colors: [0x07040e, 0x3a1470, 0x9a4ae8], flow: -1, spin: -1, arms: 3, n: 90, grow: (s, i, k) => (i === 0 ? 0.3 + 0.5 * k : 0.8 + 0.2 * Math.sin(s.t * 3)), alpha: (s, i, k) => (i === 0 ? k : 1) })];
  }
  // SEÑAL DE ANTICIPACIÓN (solo presentación): postura de depredador (dona_caceria), latidos cada vez más seguidos,
  // pulsos que se cierran bajo sus patas y partículas que acuden a ella. `a` de 0 a 1 = momento del ataque.
  avisar(dt, a) {
    this.av = a;
    if (this.fel) this.fel.aviso = ease(a);
    if (a <= 0) { this.latido = 0; if (this.patas) this.patas.set(0, dt); return; }
    this.encender(dt, a);
    const p = this.p, fx = this.g.fx;
    this.latido = (this.latido || 0) - dt;
    if (this.latido <= 0) {
      this.latido = lerp(0.34, 0.14, a);
      this.vfx.ring(p.pos.x, p.pos.y + 0.07, p.pos.z, { r0: lerp(1.6, 2.6, a), r1: 0.35, dur: this.latido * 1.1, color: a > 0.7 ? 0xffc860 : 0xb47aff, opacity: 0.45 + 0.5 * a });
      this.sfx('latido');
    }
    this.motas = (this.motas || 0) + dt * (20 + 90 * a);
    for (; this.motas >= 1; this.motas--) {
      const g = rnd(0, TAU), r = rnd(1.1, 2), y = rnd(0.05, 1.3), v = 0.32;
      fx.spark.emit(p.pos.x + Math.cos(g) * r, p.pos.y + y, p.pos.z + Math.sin(g) * r, -Math.cos(g) * r / v + p.vx, (0.35 - y) / v, -Math.sin(g) * r / v + p.vz, v, 0.06 + 0.1 * a, 0.02, Math.random() < 0.25 * a ? 0xffd27a : 0xc9a8ff, 0x4a1a90, 0.9, 0, 0, 1);
    }
  }
  // LAS CUATRO PATAS SE ENCIENDEN: la luz sube desde garras y botas; cada pisada da un pulso y suelta chispas
  encender(dt, a) {
    const p = this.p, fx = this.g.fx, B = p.model.bones;
    if (!this.patas) this.patas = new PatasEnergia(p.model);
    const antes = this.pisaba || (this.pisaba = {});
    ['foot_L', 'foot_R', 'hand_L', 'hand_R'].forEach((n, i) => {
      if (!B[n]) return;
      const w = B[n].getWorldPosition(V()), suelo = this.fel && this.fel.apoyada[n];
      if (suelo && antes[n] === false) { // pisada
        this.patas.pisada(i);
        this.vfx.ring(w.x, p.pos.y + 0.06, w.z, { r0: 0.1, r1: 0.35 + 0.5 * a, dur: 0.22, color: a > 0.75 ? 0xffc860 : 0xa868ff, opacity: 0.3 + 0.5 * a });
      }
      antes[n] = suelo;
      if (Math.random() < a * 0.7) fx.spark.emit(w.x + rnd(-0.12, 0.12), w.y + rnd(-0.04, 0.2), w.z + rnd(-0.12, 0.12), p.vx * 0.7 + rnd(-0.4, 0.4), rnd(0.3, 1.1), p.vz * 0.7 + rnd(-0.4, 0.4), 0.24, 0.03 + 0.05 * a, 0.01, a > 0.75 && i % 2 ? 0xffd27a : 0xd0b0ff, 0x4a1a90, 0.9, 0, 0, 1);
    });
    this.patas.set(Math.min(1, a * 1.05), dt);
  }
  // segunda pulsación de PODER durante la cacería: atacar ya
  get canRecast() { return this.stageName === 'caceria'; }
  recast() { if (!this.canRecast) return false; this.endStage(); return true; }
  // EMBESTIDA: cada choque de su cuerpo contra un enemigo le quita vida, aparte del daño del eclipse. Cuenta una
  // vez por choque: para repetir tiene que separarse de él y volver a embestir (mínimo 0,7 s entre golpes).
  zarpazo(dt) {
    const p = this.p, d = this.def, fx = Math.sin(p.facing), fz = Math.cos(p.facing);
    const choques = this.choques || (this.choques = new Map());
    this.reloj = (this.reloj || 0) + dt;
    const corre = Math.hypot(p.vx, p.vz) > 2.5;
    for (const t of this.combat.enemies()) {
      // cuerpo a cuatro patas: del anca (0,3 m atrás) al hocico (0,65 m delante)
      const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z, u = clamp(dx * fx + dz * fz, -0.3, 0.65);
      const hueco = Math.hypot(dx - fx * u, dz - fz * u) - t.radius - 0.3;
      let c = choques.get(t);
      if (!c) choques.set(t, (c = { libre: true, hasta: 0 }));
      if (hueco > 0.25) { c.libre = true; continue; }                    // se han separado: puede volver a golpear
      if (hueco > 0 || !c.libre || !corre || this.reloj < c.hasta || Math.abs(this.alturaDe(t) - p.pos.y) > 2.6) continue;
      c.libre = false; c.hasta = this.reloj + 0.7;
      this.combat.damage(t, d.damage, { cast: { def: { id: 'embestida' } }, pct: t === this.g.boss ? 3 : null });
      if (!t.heavy) this.combat.push(t, dx, dz, 7);
      if (this.fel) this.fel.golpe = 1;                                   // su cuerpo acusa el choque
      this.zarpas(t, fx, fz);
    }
  }
  alturaDe(t) { return t === this.g.boss ? t.pos.y : t.pos.y + (t.flyHeight || 0); } // la posición del jefe ya incluye su vuelo
  zarpas(t, fx, fz) { // tres tajos de sombra sobre el enemigo alcanzado
    const y = this.alturaDe(t) + (t.heavy ? Math.min(2, t.S.height * 0.4) : 0.8), lx = fz, lz = -fx;
    for (let i = -1; i <= 1; i++) for (let j = 0; j < 9; j++) {
      const u = j / 8 - 0.5;
      this.g.fx.spark.emit(t.pos.x - fx * 0.35 + lx * (u * 1.1 + i * 0.22), y - u * 1.2, t.pos.z - fz * 0.35 + lz * (u * 1.1 + i * 0.22), fx * 1.2, 0, fz * 1.2, 0.22 + j * 0.012, 0.2 * (1 - Math.abs(u)), 0.02, 0xf0dcff, 0x6a20c0, 0.95, 0, 0, 1);
    }
    this.vfx.sparks(t.pos.x, y, t.pos.z, 0xc07aff, 18, 4);
    this.vfx.ring(t.pos.x, t.pos.y + 0.15, t.pos.z, { r0: 0.3, r1: 2.2, dur: 0.35, color: 0x9a4ae8 });
    this.shake(0.22); this.sfx('boom');
  }
  soltarCaza(polvo) {
    const p = this.p, b = this.g.abilities.find((x) => x.key === this.key);
    this.boton = b && b.id; this.tCaza = 0;
    p.preludio = false; p.cazando = true;
    p.vx = Math.sin(p.facing) * 5; p.vz = Math.cos(p.facing) * 5; // impulso inicial de las patas traseras
    polvo(10, 0.8); this.sfx('dark');
    ui.banner('find', '🐾', '¡De cacería! Pulsa PODER otra vez para atacar');
  }
  enterDark() {
    const d = this.def, total = d.prep + d.exec + d.recover + 0.6;
    this.lock(true);
    this.p.preludio = false;
    if (this.g.armButton) this.g.armButton(this.key); // aquí empiezan el escudo y la recarga (tras el acecho)
    this.amb = this.v2.ambience({ color: '#1a1030', alpha: 0.62, blend: 'multiply', exposure: 0.55, dur: total, fin: d.prep, fout: 0.9 });
    this.sun = this.v2.skyBody('sun', { size: 10, life: total, glow: 0xffd070 });
    astro(this.sun, 'sun', 10);
    this.moon = this.v2.shadowDisc(this.sun, 10.4);
    this.sombra = sombras(this, d.radius);
    this.corona = corona(this.v2.coronaRing(this.sun, 10, 0xffa040), 10);
    this.sfx('dark');
    // ESCUDO SOLAR: la rodea y la sigue durante todo el eclipse (oro, naranja y la corona del sol)
    this.shield = followShield(this, { color: 0x12042a, rim: 0x9a4ae8, op: 0.3, aros: false });
    this.p.shieldFx = (this.p.shieldFx || 0) + 1;
  }
  cleanup() { quitaRemolino(this); if (this.patas) { this.patas.fin(); this.patas = null; } if (this.fel) { this.fel.fin(); this.fel = null; if (this.g.armButton) this.g.armButton(this.key); } if (this.cazo) { this.p.cazando = false; this.p.moveMul = 1; } this.p.preludio = false; if (this.shield) { this.shield.end(); this.shield = null; this.p.shieldFx = Math.max(0, (this.p.shieldFx || 1) - 1); } }
  tickDark(dt, k) {
    const pose = this.pose;
    pose.rx = -0.25 * k; pose.dy = 0.5 * ease(k); // se eleva un poco, mirando al cielo
    // la sombra de la luna avanza sobre el disco solar
    this.moon.position.x = lerp(7, 0, ease(k));
    this.moon.position.y = lerp(2.5, 0, ease(k));
    this.moon.material.opacity = Math.min(1, k * 3);
    this.corona.material.opacity = Math.max(0, (k - 0.75) / 0.25) * 0.9;
    this.sun.haloMul = 1 - 0.8 * ease(k); // al taparse el sol se apaga su resplandor
    const c = this.center(0.6);
    if (Math.random() < 0.7) this.g.fx.smokePuff(c.x + rnd(-1, 1), c.y + rnd(-0.5, 0.5), c.z + rnd(-1, 1), 0.7, 0x05030a);
    if (Math.random() < 0.4) this.vfx.sparks(c.x, c.y, c.z, 0xb060ff, 2, 1.2);
  }
  enterBurst() {
    this.moon.position.set(0, 0, 0.05);
    this.corona.material.opacity = 0.9;
    this.pulseI = 0;
    this.nextPulse = 0;
    this.dome = this.track(this.v2.shell(this.center(0.5), { r: 1, color: 0x000000, rim: 0x8a3ad8, opacity: 0.6, power: 3.2, core: 0.1, additive: false, life: this.def.exec }));
  }
  tickBurst(dt, k) {
    const d = this.def, p = this.p, pose = this.pose;
    p.evadeT = Math.max(p.evadeT, 0.15); // ESCUDO: oculta en la oscuridad del eclipse
    pose.dy = 0.5; pose.rx = -0.2; pose.spin = Math.sin(this.t * 3) * 0.2;
    this.corona.rotation.z += dt * 0.5;
    this.corona.material.opacity = 0.75 + 0.2 * Math.sin(this.t * 10);
    const pk = (this.t % (d.exec / d.pulses)) / (d.exec / d.pulses);
    this.dome.mesh.position.copy(this.center(0.5));
    this.dome.mesh.scale.setScalar(1 + d.radius * ease(pk));
    this.dome.mat.uniforms.uOp.value = 0.45 * (1 - pk);
    if (this.t >= this.nextPulse && this.pulseI < d.pulses) { // pulso de energía oscura
      this.pulseI++;
      this.nextPulse += d.exec / d.pulses;
      this.shake(0.18);
      this.sfx('boom');
      this.sombra.azotar(this.combat.inCircle(p.pos.x, p.pos.z, d.radius));
      this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.6, r1: d.radius, dur: 0.7, color: 0x9a4ae8 });
      this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.3, r1: d.radius * 0.85, dur: 0.6, color: 0x2a1040, additive: false, opacity: 0.6 });
      for (let i = 0; i < 18; i++) { const a = rnd(0, TAU), r = rnd(1, d.radius); this.g.fx.smokePuff(p.pos.x + Math.cos(a) * r, p.pos.y + 0.4, p.pos.z + Math.sin(a) * r, 1, 0x06040c); }
      for (const t of this.combat.inCircle(p.pos.x, p.pos.z, d.radius)) {
        this.hit(t, d.damage);
        this.combat.blind(t, d.blindT);
        this.combat.mark(t, d.markT);
        this.vfx.sparks(t.pos.x, t.pos.y + 0.8, t.pos.z, 0xc07aff, 8, 2.4);
      }
    }
  }
}

// anillo de fases lunares a sus pies: se van apagando y marcan cuánto escudo queda
class FasesLunares {
  constructor(sk) {
    this.sk = sk; this.g = new THREE.Group(); this.mats = []; this.geos = [];
    const disco = new THREE.CircleGeometry(0.17, 28), aro = new THREE.RingGeometry(1.33, 1.37, 72);
    this.geos.push(disco, aro);
    const mat = (color, opacity, aditivo = true) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false }); this.mats.push(m); return m; };
    const pon = (geo, m, x, z) => { const o = new THREE.Mesh(geo, m); o.rotation.x = -Math.PI / 2; o.position.set(x, 0, z); o.frustumCulled = false; this.g.add(o); return o; };
    pon(aro, mat(0x9a7aff, 0.55), 0, 0);
    this.lunas = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU, x = Math.sin(a) * 1.35, z = Math.cos(a) * 1.35, f = (i - 4) / 4; // fase: la sombra cruza el disco
      const luz = pon(disco, mat(0xf0eaff, 0.95), x, z), sombra = pon(disco, mat(0x160a34, 0.92, false), x + f * 0.3, z);
      sombra.position.y = 0.004; sombra.visible = Math.abs(f) < 0.99;
      this.lunas.push([luz, sombra]);
    }
    sk.g.scene.add(this.g);
  }
  update(queda) {
    const p = this.sk.p;
    this.g.position.set(p.pos.x, p.floorY(p.pos.x, p.pos.z, p.pos.y + 0.5) + 0.07, p.pos.z);
    this.g.rotation.y += 0.006;
    this.lunas.forEach(([l, s], i) => { const viva = i < Math.ceil(queda * 8); l.material.opacity = viva ? 0.95 : 0.14; s.material.opacity = viva ? 0.92 : 0.2; });
  }
  fin() { if (!this.g) return; this.g.removeFromParent(); for (const m of this.mats) m.dispose(); for (const x of this.geos) x.dispose(); this.g = null; this.sk.fases = null; }
}

/* ====================================================================== */
/*  LINCE — PENUMBRA (eclipse lunar)                                       */
/* ====================================================================== */
export class PenumbraSkill extends Skill {
  begin() { this.start(); return true; }
  build() {
    const d = this.def, pose = this.pose;
    // PREPARACIÓN FELINA (solo con los pies en el suelo): carrera a cuatro patas, freno, incorporación e invocación
    // de la luna. Es previa al escudo: sus 4 s y la recarga empiezan al nacer la cúpula. Mientras dura, es intocable.
    const felina = puedeFelina(this.p);
    const libre = () => { this.p.evadeT = Math.max(this.p.evadeT, 0.15); };
    const previas = !felina ? [] : [
      // la misma entrada y el mismo galope de guepardo que Umbra (misma velocidad y zancada), sin mando del jugador
      { name: 'descenso', dur: 0.5, enter: () => { this.fel = new Caceria(this); this.sfx('moon'); }, tick: (dt, k) => { libre(); this.fel.bajar(dt, k); } },
      { name: 'carrera', dur: 0.9, tick: (dt) => { libre(); this.fel.embestir(dt); } },
    ];
    const llamada = !felina ? [] : [
      // GUARDIA LUNAR: frena y se agazapa para proteger; la luz violeta y plata nace bajo sus patas
      { name: 'luna', dur: 0.65, enter: () => { this.enterCall(); this.brilloT = 0; }, tick: (dt, k) => {
        libre(); this.p.preludio = true; this.fel.guardia(dt, Math.min(1, k / 0.8), 1);
        this.moonShade(k * 0.15); this.haz(k); this.luzPatas(dt, k);
      } },
    ];
    return [...previas, ...conRemolino(this, [
      ...llamada,
      { name: 'invocar', dur: d.prep, enter: () => { if (!felina) this.enterCall(); this.enterShield(); }, tick: (dt, k) => {
        if (this.fel) { this.fel.guardia(dt, 1, 1); this.luzPatas(dt, 1); } else { pose.rx = -0.3 * k; pose.sy = 1 + 0.05 * k; }
        const r = 0.2 + d.radius * back(k); // la cúpula nace del suelo y sube hasta cerrarse a su alrededor
        this.sphere.mesh.scale.set(r, r * Math.max(0.05, ease(k)), r);
        this.sphere.mesh.position.copy(this.center(0.45 * ease(k)));
        this.moonShade(k * 0.4);
        this.haz(1 - k * 0.5);
      } },
      { name: 'esfera-lunar', dur: d.exec, enter: () => { this.p.speedBuff = d.speedMul; this.waveT = 0; this.golpeT = 0; this.haz(0); this.fases = new FasesLunares(this); this.pulso(); this.firme = 1; this.cuatro = 1; }, tick: this.tickSphere, exit: () => { this.p.speedBuff = 1; } },
      { name: 'disolver', dur: d.recover, enter: () => { if (this.shield) { this.shield.mesh.visible = true; this.shield.end(); } this.halo.fin(); if (this.fases) this.fases.fin(); this.petalos(); }, tick: (dt, k) => {
        pose.rx = 0;
        if (this.fel) { this.fel.patrulla(dt, this.firme, Math.min(this.cuatro, 1 - ease(k))); if (k > 0.98) { this.fel.fin(); this.fel = null; } } // se incorpora al desaparecer el escudo
        this.sphere.mesh.position.copy(this.center(0.45));
        this.sphere.mesh.scale.setScalar(d.radius * (1 + 0.3 * k));
        this.sphere.mat.uniforms.uOp.value = 0.6 * (1 - k);
      }, exit: () => { if (this.fel) { this.fel.fin(); this.fel = null; } this.amb.end(); } },
    ], { r: d.radius * 1.15, colors: [0x180c3a, 0x7a4ad8, 0xe8e0ff], flow: 1, spin: 1, arms: 5, n: 80, rise: 0.5, grow: (s, i, k) => (i === 0 ? 0.3 + 0.7 * ease(k) : 1), alpha: (s, i, k) => (i === 0 ? k : 0.9) })];
  }
  // A CUATRO PATAS MIENTRAS DURE EL ESCUDO: corre como en Umbra y, quieta, mantiene la guardia. Solo cede si nada,
  // vuela, rescata o lleva a alguien, o si otro poder suyo ya la está moviendo a cuatro patas.
  enCuatro(dt) {
    const p = this.p, quieta = p.grounded && Math.hypot(p.vx, p.vz) < 0.8;
    const otro = [this.hs.cur, ...this.hs.bg].some((s) => s && s !== this && s.fel);
    // activado en el aire o en el agua: se echa a cuatro patas en cuanto pisa y está quieta
    if (!this.fel && quieta && !otro && puedeFelina(p) && !p.carrying.length) { this.fel = new Caceria(this); p.preludio = false; this.firme = 1; this.cuatro = 0; }
    if (!this.fel) return;
    const libre = !p.swimming && !p.fly && !p.scripted && !otro && p.rescueT <= 0 && !p.carrying.length;
    this.firme = clamp(this.firme + (quieta ? dt / 0.35 : -dt / 0.2), 0, 1);
    this.cuatro = clamp(this.cuatro + (libre ? dt / 0.25 : -dt / 0.2), 0, 1);
    if (otro && this.cuatro === 0) return; // no tocar la postura que manda el otro poder
    this.fel.patrulla(dt, ease(this.firme), ease(this.cuatro));
  }
  luzPatas(dt, k) { // anillos y motas que suben desde el suelo hasta cerrar la cúpula
    const p = this.p;
    this.brilloT -= dt;
    if (this.brilloT <= 0) { this.brilloT = 0.18; this.vfx.ring(p.pos.x, p.pos.y + 0.06, p.pos.z, { r0: 1.5, r1: 0.35, dur: 0.4, color: Math.random() < 0.5 ? 0x9a6aff : 0xe6dcff, opacity: 0.75 }); }
    for (let i = 0; i < 2; i++) {
      const a = rnd(0, TAU), r = rnd(0.45, 0.95);
      this.g.fx.spark.emit(p.pos.x + Math.cos(a) * r, p.pos.y + 0.05, p.pos.z + Math.sin(a) * r, -Math.cos(a) * 0.4, 1 + 1.6 * k, -Math.sin(a) * 0.4, 0.5, 0.1, 0.02, i ? 0xe6dcff : 0x9a6aff, 0x2a1060, 0.9, 0, 0, 1);
    }
  }
  pulso() { // la protección queda cerrada
    const p = this.p, c = this.center(0.45);
    this.vfx.ring(c.x, p.pos.y + 0.1, c.z, { r0: 0.4, r1: this.def.radius, dur: 0.45, color: 0xe6dcff, opacity: 0.9 });
    this.vfx.sparks(c.x, c.y + 0.3, c.z, 0xe6dcff, 24, 3);
    this.sfx('moon');
  }
  // HAZ DE LUZ LUNAR que baja hasta ella durante la invocación
  haz(a) {
    if (!this.rayo) {
      if (a <= 0) return;
      const geo = new THREE.CylinderGeometry(0.06, 0.42, 14, 24, 1, true);
      const mat = new THREE.MeshBasicMaterial({ color: 0xcfc4ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
      this.rayo = new THREE.Mesh(geo, mat);
      this.prop(this.rayo);
      this.track({ kill: () => { geo.dispose(); mat.dispose(); } });
    }
    this.rayo.position.set(this.p.pos.x, this.p.pos.y + 7, this.p.pos.z);
    this.rayo.material.opacity = 0.11 * a;
    this.rayo.visible = a > 0;
  }
  enterCall() {
    const d = this.def, total = d.prep + d.exec + d.recover + 0.9;
    this.amb = this.v2.ambience({ color: '#3a4a78', alpha: 0.35, blend: 'multiply', exposure: 0.85, dur: total, fin: 0.6, fout: 0.6 });
    this.moon = this.v2.skyBody('moon', { size: 8.5, life: total, glow: 0xb49aff, side: -0.45 });
    astro(this.moon, 'moon', 8.5);
    this.halo = halos(this);
    // sombra de la Tierra sobre la luna: tono gris-cobrizo que avanza (eclipse lunar, no tapa: tiñe)
    this.shade = this.v2.shadowDisc(this.moon, 8.8);
    this.shade.material.color.set(0x2a1650);
  }
  // nace la cúpula: aquí empiezan los 4 s de protección y la cuenta de la recarga
  enterShield() {
    const d = this.def, total = d.prep + d.exec + d.recover + 0.4;
    this.p.preludio = false;
    if (this.g.armButton) this.g.armButton(this.key);
    this.sphere = this.track(this.v2.shell(this.center(0.05), { r: 0.2, color: 0x3a2070, rim: 0xd8c8ff, opacity: 0.45, power: 3.2, core: 0.03, life: total }));
    this.sfx('moon');
    // ESCUDO LUNAR: plata y azul de la luna, ajustado a su cuerpo y siguiéndola en todo momento
    this.shield = followShield(this, { color: 0x1c0e42, rim: 0xe6dcff, band: 0xe6dcff, band2: 0x7a9aff, op: 0.55, fin: 0.25 });
    this.p.shieldFx = (this.p.shieldFx || 0) + 1;
  }
  bloqueo(x, y, z) { // destello y onda donde la barrera detiene el golpe
    this.p.blockT = 0.3;
    this.vfx.orb(V(x, y, z), { r: 0.42, color: 0xe6dcff, life: 0.18 });
    this.vfx.ring(x, y, z, { r0: 0.15, r1: 1.3, dur: 0.35, color: 0xb8a4ff, opacity: 0.85 });
    this.vfx.sparks(x, y, z, 0xe6dcff, 14, 3);
  }
  petalos() { // la barrera se deshace en pétalos de luz y sombra que caen
    const p = this.p;
    for (let i = 0; i < 46; i++) {
      const a = rnd(0, TAU), h = rnd(0.2, 1.3), r = p.H * 0.62;
      this.g.fx.spark.emit(p.pos.x + Math.cos(a) * r, p.pos.y + p.H * h * 0.9, p.pos.z + Math.sin(a) * r, Math.cos(a) * 0.7, rnd(-0.9, -0.2), Math.sin(a) * 0.7, rnd(0.5, 1), 0.11, 0.02, i % 2 ? 0xe6dcff : 0x9a6aff, 0x2a1060, 0.9, 0, 0, i % 3 ? 1 : 0);
    }
  }
  cleanup() {
    quitaRemolino(this);
    if (this.fel) { this.fel.fin(); this.fel = null; }
    if (this.fases) this.fases.fin();
    this.p.preludio = false; this.p.speedBuff = 1;
    if (this.shield) { this.shield.end(); this.shield = null; this.p.shieldFx = Math.max(0, (this.p.shieldFx || 1) - 1); }
  }
  moonShade(k) {
    this.shade.position.x = lerp(-8, 0, ease(k));
    this.shade.material.opacity = 0.55 * Math.min(1, k * 2);
  }
  tickSphere(dt, k) {
    const d = this.def, p = this.p, pose = this.pose;
    const resta = d.exec - this.t, aviso = resta < 1 ? 0.55 + 0.45 * Math.abs(Math.cos(resta * 11)) : 1;
    pose.rx = 0;
    this.enCuatro(dt);
    const c = this.center(0.45);
    this.sphere.mesh.position.copy(c);
    this.sphere.mesh.scale.setScalar(d.radius * (1 + 0.03 * Math.sin(this.t * 6)));
    this.sphere.mat.uniforms.uOp.value = (0.32 + 0.08 * Math.sin(this.t * 4)) * aviso;
    this.moonShade(0.4 + 0.6 * k);
    p.evadeT = Math.max(p.evadeT, 0.15); // la esfera lunar anula los golpes
    // cada bloqueo se ve en la cúpula: al devolver un proyectil o cuando un enemigo la golpea de cerca
    const dev = this.combat.projectiles.filter((q) => !q.dead && q.light && q.owner === 'boss' && Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < d.radius).map((q) => q.pos.clone());
    this.combat.deflect(p.pos.x, p.pos.z, d.radius); // y devuelve los proyectiles
    for (const q of dev) this.bloqueo(q.x, q.y, q.z);
    this.golpeT -= dt;
    if (this.golpeT <= 0) {
      const t = this.combat.enemies().find((e) => Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < e.radius + 1.7);
      if (t) { this.golpeT = 0.55; const a = Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z); this.bloqueo(p.pos.x + Math.sin(a) * p.H * 0.6, p.pos.y + p.H * 0.6, p.pos.z + Math.cos(a) * p.H * 0.6); }
    }
    this.fases.update(1 - k);
    // último segundo: la cúpula avisa con un parpadeo suave
    if (this.shield) this.shield.mesh.visible = resta >= 1 || Math.floor(resta * 10) % 3 !== 0;
    for (const t of this.combat.inCircle(p.pos.x, p.pos.z, d.radius)) {
      this.combat.slow(t, d.slowF, 0.5);
      if (!t.prop && Math.random() < 0.12) this.vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.9, r1: 0.4, dur: 0.45, color: 0x1a0c3a, additive: false, opacity: 0.65 }); // sombra que lo frena
      if (!t.heavy) { const { dx, dz } = this.awayFrom(t, p.pos.x, p.pos.z); this.shove(t, dx, dz, d.force, dt); }
    }
    this.waveT -= dt;
    if (this.waveT <= 0) { // onda de luz plateada
      this.waveT = d.wave;
      this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.5, r1: d.radius * 1.5, dur: 0.9, color: 0xe6dcff, opacity: 0.7 });
      this.vfx.ring(p.pos.x, p.pos.y + p.H * 0.5, p.pos.z, { r0: 0.4, r1: d.radius, dur: 0.7, color: 0x9a6aff, opacity: 0.5 });
    }
    const a = this.t * 2.2;
    for (let i = 0; i < 2; i++) { // motas de luz lunar que orbitan
      const aa = a + i * Math.PI;
      this.vfx.orb(V(c.x + Math.cos(aa) * d.radius * 0.8, c.y + Math.sin(aa * 1.7) * 1.2, c.z + Math.sin(aa) * d.radius * 0.8), { r: 0.16, color: 0xe8eeff, life: 0.35 });
    }
    if (Math.random() < 0.3) this.g.fx.smokePuff(c.x + rnd(-2, 2), p.pos.y + 0.2, c.z + rnd(-2, 2), 0.7, 0x1a2040);
  }
}

/* ====================================================================== */
/*  LINCE — LUNA DE SANGRE                                                 */
/* ====================================================================== */
export class BloodMoonSkill extends Skill {
  begin() { this.start(); return true; }
  build() {
    const d = this.def, pose = this.pose;
    return conRemolino(this, [
      { name: 'luna-roja', dur: d.prep, enter: this.enterMoon, tick: this.tickCharge },
      // CARGADA: se queda en el suelo con la energía contenida hasta que el jugador vuelve a pulsar el botón
      { name: 'contener', dur: 1e9, enter: this.enterHold, tick: this.tickHold },
      { name: 'onda-carmesi', dur: d.exec, enter: this.enterWave, tick: this.tickWave },
      { name: 'recuperacion', dur: d.recover, enter: () => { this.amb.end(); this.amb2.end(); this.moon.end(); this.rios.fin(); }, tick: (dt, k) => { this.throwK = 1 - ease(k); this.chargeK = 0; pose.rx = lerp(0.12, 0, k); pose.sy = lerp(0.96, 1, k); } },
    ], { r: d.radius * 0.75, colors: [0x2a0004, 0xc0121c, 0xff7a5a], flow: -1, spin: -1, arms: 4, n: 110, rise: 0.8, strength: 1.0, grow: (s, i, k) => (i === 0 ? 0.3 + 0.4 * k : i === 1 ? 0.7 + 0.1 * Math.sin(s.t * 5) : i === 2 ? 0.8 + 0.2 * k : 1), alpha: (s, i, k) => (i === 0 ? k : 1) });
  }
  get canRecast() { return this.stageName === 'contener'; }
  recast() {
    if (this.stageName !== 'contener') return false;
    this.endStage();
    if (this.g.armButton) this.g.armButton(this.key); // el poder y su recarga cuentan desde el lanzamiento
    return true;
  }
  cleanup() { quitaRemolino(this); if (this.moon && this.moon.end) this.moon.end(); if (this.amb) { this.amb.end(); this.amb2.end(); } }
  enterMoon() {
    const d = this.def;
    this.amb = this.v2.ambience({ color: '#ff1a10', alpha: 0.45, blend: 'multiply', exposure: 0.85, dur: 1e6, fin: d.prep * 0.8, fout: 1.2 });
    this.amb2 = this.v2.ambience({ color: '#ff2a2a', alpha: 0.14, blend: 'screen', exposure: 1, dur: 1e6, fin: d.prep, fout: 1.2 });
    this.moon = this.v2.skyBody('blood', { size: 24, dist: 55, hold: true, glow: 0xff2010 });
    astro(this.moon, 'blood', 24);
    this.rios = sangre(this, this.moon.group, () => this.handsPos());
    this.sfx('blood');
    this.shake(0.08);
    this.chargeK = 0; this.throwK = 0;
    this.setBones((B, dt, t, fx) => this.chargeBones(B, fx, t));
    // FASE 1 · el terreno se agrieta a su alrededor y la energía carmesí brota de las grietas
    this.cracks = crackDecal(d.radius * 0.62);
    this.prop(this.cracks.m);
    this.track({ kill: () => this.cracks.dispose() });
    this.crackK = 0; this.quakeT = 0;
  }
  // grietas bajo Dona: crecen con la carga, laten y sueltan energía roja; vibración del suelo
  tickCracks(dt, target) {
    const C = this.cracks, p = this.p;
    if (!C) return;
    this.crackK = Math.min(target, this.crackK + dt * 0.9);
    if (!this.waveOrigin) C.m.position.set(p.pos.x, p.pos.y + 0.04, p.pos.z);
    C.U.uReveal.value = this.crackK; C.U.uT.value = this.t;
    const o = C.m.position, n = 1 + Math.round(3 * this.crackK);
    for (let i = 0; i < n; i++) { // energía que sube de las grietas ya abiertas
      const q = C.pts[Math.floor(Math.random() * C.pts.length)];
      if (!q || Math.hypot(q[0], q[1]) > this.crackK) continue;
      const x = o.x + q[0] * C.radius, z = o.z - q[1] * C.radius;
      this.g.fx.spark.emit(x, terrainH(x, z) + 0.05, z, rnd(-0.2, 0.2), rnd(1.5, 3.5), rnd(-0.2, 0.2), rnd(0.4, 0.8), 0.08, 0.02, 0xff5040, 0x8a0008, 0.9, 0, -1, 1);
    }
    this.quakeT -= dt;
    if (this.quakeT <= 0) { this.quakeT = 0.35 - 0.2 * this.crackK; this.shake(0.025 + 0.05 * this.crackK); if (Math.random() < 0.4) this.g.fx.dustPuff(o.x + rnd(-2, 2) * this.crackK, o.y, o.z + rnd(-2, 2) * this.crackK, 0.8); }
    this.pose.rz = Math.sin(this.t * 40) * 0.012 * this.crackK; // el cuerpo vibra con la energía contenida
  }
  // postura de concentración EN EL SUELO: pies plantados, rodillas flexionadas, manos juntas delante del pecho
  // (al lanzar, los brazos se abren hacia delante y arriba)
  chargeBones(B, fx, t) {
    const e = this.chargeK || 0, th = this.throwK || 0, br = 0.04 * Math.sin(t * 3.2) * e; // respiración contenida
    for (const S of ['L', 'R']) {
      const sg = S === 'L' ? 1 : -1;
      fx.rot(B[`upper_arm_${S}`], 1, 0, 0, -0.85 * e - 0.9 * th + br);
      fx.rot(B[`upper_arm_${S}`], 0, 0, 1, sg * (0.35 * e - 0.25 * th));
      fx.rot(B[`forearm_${S}`], 1, 0, 0, -1.1 * e * (1 - th) - 0.15 * th);
      fx.rot(B[`thigh_${S}`], 1, 0, 0, -0.22 * e);
      fx.rot(B[`shin_${S}`], 1, 0, 0, 0.38 * e);
    }
    fx.rot(B.spine || B.spine_1, 1, 0, 0, 0.1 * e - 0.08 * th);
  }
  handsPos() {
    const m = this.p.model;
    const L = m && m.bones && m.bones.hand_L, R = m && m.bones && m.bones.hand_R;
    if (!L || !R) return this.center(0.55);
    m.root.updateMatrixWorld(true);
    const a = L.getWorldPosition(this._ha || (this._ha = new THREE.Vector3())), b = R.getWorldPosition(this._hb || (this._hb = new THREE.Vector3()));
    return V((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  }
  tickCharge(dt, k) {
    const pose = this.pose;
    this.tickCracks(dt, 0.25 + 0.5 * k);
    this.chargeK = ease(Math.min(1, k / 0.4));
    pose.dy = 0; pose.spin = 0; pose.rx = 0.1 * this.chargeK; pose.sy = 1 - 0.04 * this.chargeK; // en el suelo: baja el centro de gravedad
    const h = this.handsPos(), c = this.center(0.45);
    for (let i = 0; i < 3; i++) { // la energía roja llega en espiral desde el suelo hasta sus manos
      const a = this.t * 5 + i * (TAU / 3), r = 3.2 * (1 - k) + 0.35;
      this.vfx.orb(V(h.x + Math.cos(a) * r, lerp(this.p.pos.y + 0.1, h.y, k) + Math.sin(a * 2) * 0.2, h.z + Math.sin(a) * r), { r: 0.12 + 0.08 * k, color: 0xff2a2a, life: 0.35 });
    }
    if (Math.random() < 0.35) this.vfx.sparks(c.x, c.y, c.z, 0xff3a3a, 2, 1.4);
    if (k > 0.6 && Math.random() < 0.15) { const m = this.moon.group.position; this.vfx.bolt(V(m.x, m.y, m.z), V(h.x, h.y, h.z), { color: 0xff3020, life: 0.1, jag: 2, segs: 12 }); }
  }
  enterHold() {
    this.holdOrb = this.track(this.v2.shell(this.handsPos(), { r: 0.3, color: 0x400006, rim: 0xff3a2a, opacity: 0.85, power: 1.6, core: 0.3, life: 0 }));
    this.aura = this.track(this.v2.shell(this.center(0.5), { r: 1, color: 0x200002, rim: 0xff2a20, opacity: 0.0, power: 3, core: 0.02, life: 0 }));
    ui.banner('find', '🔴 Luna de Sangre cargada', 'Pulsa otra vez el botón para lanzarla');
    this.sfx('shimmer');
  }
  tickHold(dt) {
    const pose = this.pose, t = this.t;
    this.tickCracks(dt, 1); // las grietas terminan de extenderse mientras espera la orden
    this.chargeK = 1;
    pose.dy = 0; pose.spin = 0; pose.rx = 0.1; pose.sy = 0.96 + 0.01 * Math.sin(t * 3.2);
    const h = this.handsPos(), pul = 1 + 0.12 * Math.sin(t * 9) + 0.06 * Math.sin(t * 23);
    const grow = Math.min(1, t / 2); // la energía sigue concentrándose mientras espera
    this.holdOrb.mesh.position.copy(h);
    this.holdOrb.mesh.scale.setScalar((0.26 + 0.12 * grow) * pul);
    this.aura.mesh.position.copy(this.center(0.5));
    this.aura.mesh.scale.set(this.p.H * 0.62, this.p.H * 0.72, this.p.H * 0.62);
    this.aura.mat.uniforms.uOp.value = 0.22 + 0.06 * Math.sin(t * 6);
    if (Math.random() < 0.5) { const a = rnd(0, TAU), r = rnd(0.6, 1.4); this.vfx.orb(V(h.x + Math.cos(a) * r, h.y + rnd(-0.5, 0.5), h.z + Math.sin(a) * r), { r: 0.06, color: 0xff4a3a, life: 0.3 }); }
    if (Math.random() < 0.06) { const m = this.moon.group.position; this.vfx.bolt(V(m.x, m.y, m.z), V(h.x, h.y, h.z), { color: 0xff3020, life: 0.08, jag: 1.8, segs: 10 }); }
  }
  enterWave() {
    const d = this.def, p = this.p;
    this.throwK = 1;
    if (this.holdOrb) { this.holdOrb.kill(); this.holdOrb = null; }
    if (this.aura) { this.aura.kill(); this.aura = null; }
    this.shake(0.6); this.sfx('blast');
    this.g.chase.fovKick = 10;
    for (let i = 0; i < 4; i++) this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.5 + i, r1: d.radius * (1 - i * 0.12), dur: 0.7 + i * 0.25, color: i % 2 ? 0x8a0008 : 0xff2a2a, opacity: 0.9 });
    this.wave = this.track(this.v2.shell(this.center(0.4), { r: 1, color: 0x400005, rim: 0xff3030, opacity: 0.55, power: 2.6, core: 0.04, life: d.exec }));
    this.rios.estallar(d.radius);
    // FASE 2 · OLEADA DE TIERRA CARMESÍ: sale de Dona y avanza por el terreno; golpea a cada enemigo cuando la
    // onda le alcanza (no todos a la vez) y lo lanza hacia fuera
    this.waveOrigin = p.pos.clone();
    this.waveHit = new Set();
    this.rockT = 0;
    // rayos de la luna: uno por enemigo (los demás caen alrededor, solo efecto)
    const m = this.moon.group.position, tg = this.combat.targets();
    for (let i = 0; i < d.bolts; i++) {
      const t = tg[i];
      const at = t ? V(t.pos.x, t.pos.y + 0.6, t.pos.z) : V(p.pos.x + rnd(-d.radius, d.radius) * 0.7, p.pos.y, p.pos.z + rnd(-d.radius, d.radius) * 0.7);
      this.vfx.bolt(V(m.x, m.y, m.z), at, { color: 0xff2a1a, life: 0.3, jag: 2.6, segs: 14 });
      this.rios.penacho(at.x, terrainH(at.x, at.z), at.z);
      if (t) this.hit(t, d.boltDamage, t.heavy ? 0.5 : null);
    }
    for (let i = 0; i < 30; i++) { const a = rnd(0, TAU), r = rnd(0, d.radius); this.vfx.sparks(p.pos.x + Math.cos(a) * r, p.pos.y + 0.3, p.pos.z + Math.sin(a) * r, 0xff2a2a, 1, 3); }
  }
  tickWave(dt, k) {
    const d = this.def;
    this.waveFront(dt, k);
    this.chargeK = 1 - ease(k); this.throwK = 1;
    this.pose.dy = 0; this.pose.rx = 0.12; this.pose.spin = 0; this.pose.sy = 0.96;
    this.wave.mesh.position.copy(this.center(0.4));
    this.wave.mesh.scale.set(d.radius * back(k), d.radius * 0.45 * back(k), d.radius * back(k));
    this.wave.mat.uniforms.uOp.value = 0.55 * (1 - k);
    if (Math.random() < 0.6) { const a = rnd(0, TAU), r = d.radius * back(k); this.g.fx.smokePuff(this.p.pos.x + Math.cos(a) * r, this.p.pos.y + 0.3, this.p.pos.z + Math.sin(a) * r, 1.2, 0x400008); }
  }
}

// frente de la oleada carmesí: el suelo se levanta y se rompe a su paso (fragmentos, polvo, energía roja)
BloodMoonSkill.prototype.waveFront = function (dt, k) {
  const d = this.def, o = this.waveOrigin, fx = this.g.fx;
  if (!o) return;
  const R = d.radius * back(Math.min(1, k * 1.25)), prevR = this._wr || 0;
  this._wr = R;
  // las grietas se apagan mientras la onda se las lleva
  if (this.cracks) { this.cracks.U.uOp.value = Math.max(0, 1 - k * 1.6); this.cracks.U.uT.value = this.t; }
  // fragmentos de tierra que saltan, polvo y energía a lo largo del frente
  const n = Math.round(10 + 14 * (1 - k));
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), x = o.x + Math.cos(a) * R, z = o.z + Math.sin(a) * R, y = terrainH(x, z);
    if (Math.random() < 0.35) fx.rock(x, y + 0.1, z);
    if (Math.random() < 0.3) fx.dustPuff(x, y + 0.1, z, 1.2);
    fx.spark.emit(x, y + 0.1, z, Math.cos(a) * 2, rnd(2, 5), Math.sin(a) * 2, rnd(0.3, 0.6), 0.1, 0.02, 0xff4a3a, 0x6a0006, 0.9, 0, 6, 1);
  }
  this.rockT -= dt;
  if (this.rockT <= 0 && R > 1) { this.rockT = 0.08; this.vfx.ring(o.x, null, o.z, { r0: Math.max(0.3, R - 0.8), r1: R + 0.6, dur: 0.18, color: 0xff2a2a, opacity: 0.7 }); }
  // golpe a los enemigos que la onda alcanza (daño, empuje hacia fuera y una sacudida)
  for (const t of this.combat.inCircle(o.x, o.z, R + 0.5)) {
    if (this.waveHit.has(t)) continue;
    this.waveHit.add(t);
    this.hit(t, d.damage);
    const { dx, dz } = this.awayFrom(t, o.x, o.z);
    this.combat.push(t, dx, dz, d.force);
    this.combat.mark(t, d.markT);
    this.vfx.sparks(t.pos.x, t.pos.y + 0.5, t.pos.z, 0xff3a3a, 8, 3);
    this.shake(0.12);
  }
  // la tierra que se levanta también sofoca el fuego que encuentra (poder de Dona contra el fuego: Luna de Sangre)
  if (R - prevR > 0.01) this.doused = (this.doused || 0) + smotherFires(this.g, o.x, o.z, R, 'rock');
};

/* ====================================================================== */
/*  FÉNEC — FATA MORGANA CON CLONES ESPECIALIZADOS (de fondo)               */
/*  Tres clones de colores (azul = poder, rojo = rastreador, amarillo =   */
/*  arena movediza) orbitan alrededor de Bada y absorben golpes. Con la tecla de  */
/*  escudo se elige uno y hace su especialidad (skills/fenecclones.js).   */
/* ====================================================================== */
export class MirageSkill extends Skill {
  // si la elección termina en el mismo fotograma en que se confirma, el escudo se deshace hacia el clon
  soltarEscudo() { if (this.escudo) { this.escudo.disolver(this.picked); this.escudo = null; } }
  static background = true;
  begin() {
    if (!this.p.model) return false;
    this.start();
    return true;
  }
  build() {
    const d = this.def, pose = this.pose;
    return [
      // ACTIVACIÓN: Bada vibra con el calor, el aire se distorsiona y la arena gira hacia ella
      { name: 'calor', dur: d.prep, enter: this.enterHeat, tick: (dt, k) => {
        pose.sy = 1 + 0.06 * Math.sin(this.t * 40) * k; pose.rz = 0.05 * Math.sin(this.t * 33) * k; // tiembla con el calor
        const p = this.p.pos, a = this.t * 14, r = 2.4 * (1 - k) + 0.4;
        for (let i = 0; i < 3; i++) { const b = a + i * TAU / 3; this.g.fx.sparkle(p.x + Math.sin(b) * r, p.y + 0.3 + k * this.p.H * 0.6, p.z + Math.cos(b) * r, CLONE_ROLES[i].color, 0.6); }
      }, exit: this.spawn },
      // PROTECCIÓN: los clones orbitan a su alrededor, absorben golpes y se pueden elegir
      { name: 'fata-morgana', dur: 1e9, tick: this.tickLive }, // protegen `life` s; esperan sin límite a que el jugador elija
      // DESACTIVACIÓN: los clones que no trabajan vuelven a ella y se desvanecen
      { name: 'disipar', dur: 0.5, enter: () => { this.soltarEscudo(); closeSelect(this); if (this.ward) this.ward.end(); this.sfx('shimmer'); }, tick: (dt) => { if (this.ward) this.ward.update(dt); tickJobs(this, dt); }, exit: this.fadeOut },
      // CLONES TRABAJANDO: el escudo ya terminó, pero el clon rojo (o el azul) acaba su especialidad
      { name: 'clones', dur: 9999, enter: this.enterJobs, tick: this.tickJobsOnly },
    ];
  }
  enterHeat() {
    const p = this.p.pos;
    this.sfx('shimmer');
    this.vfx.ring(p.x, null, p.z, { r0: 3.2, r1: 0.6, dur: this.def.prep, color: 0xc89aff, opacity: 0.6 });
    this.vfx.ring(p.x, null, p.z, { r0: 2.4, r1: 0.4, dur: this.def.prep, color: 0xffd890, opacity: 0.5 });
  }
  spawn() {
    const d = this.def, p = this.p;
    // nunca hay más de tres: si un clon de la vez anterior sigue trabajando, su color no se repite
    const fuera = new Set(this.hs.bg.filter((b) => b !== this && b.ward).flatMap((b) => b.ward.jobs.map((m) => m.role.id)));
    const roles = CLONE_ROLES.filter((r) => !fuera.has(r.id));
    this.ward = new MirageWard(this.g, p, { n: roles.length, radius: d.radius, life: d.life, roles });
    this.liveT = 0;
    this.track({ kill: () => { disposeJobs(this); if (this.ward) { this.ward.dispose(); this.ward = null; } } });
    p.mirageGuard = this;
    const q = p.pos;
    this.sfx('warp');
    this.vfx.sand(q.x, q.y + 0.3, q.z, 4);
    this.vfx.ring(q.x, null, q.z, { r0: 0.4, r1: d.radius + 1.2, dur: 0.5, color: 0xffd890 });
    this.vfx.ring(q.x, null, q.z, { r0: 0.3, r1: d.radius + 0.6, dur: 0.4, color: 0xc89aff });
    // ESCUDO DE ESPEJISMO: envuelve a Bada mientras elige (sustituye a la cúpula cilíndrica de los clones)
    if (this.ward.dome) this.ward.dome.visible = false;
    this.escudo = new EscudoEspejismo(this.g);
    this.track({ kill: () => { if (this.escudo) { this.escudo.dispose(); this.escudo = null; } } });
    ui.banner('find', '🪞 FATA MORGANA', 'Elige uno de los tres clones: solo actuará ese');
    openSelect(this);
  }
  tickLive(dt) {
    const w = this.ward;
    if (!w) { this.endStage(); return; }
    w.update(dt);
    tickSelect(this, dt);
    tickJobs(this, dt);
    if (w.done || this.decided) { this.endStage(); return; } // ya se eligió: queda ejecutar
    this.liveT += dt;
    // PROTECCIÓN: mientras elige clon no hay límite de tiempo; ya elegido, queda lo que reste de los `life` s
    const eligiendo = this.selecting && this.phase === 'clone';
    w.shielding = eligiendo || this.liveT <= this.def.life;
    if (w.shielding) this.p.evadeT = Math.max(this.p.evadeT, 0.15);
    if (this.escudo) {
      if (eligiendo) this.escudo.update(dt);
      else { this.escudo.disolver(this.picked); this.escudo = null; } // clon confirmado
    }
  }
  // El juego avisa de un golpe bloqueado: la cúpula lo absorbe (los clones no se rompen: esperan a que se elija)
  absorb(from) {
    if (this.stageName !== 'fata-morgana' || !this.ward || !this.ward.shielding) return false;
    if (!this.ward.absorb(from)) return false;
    if (this.escudo) this.escudo.golpe(from);
    this.sfx('warp');
    return true;
  }
  fadeOut() {
    const q = this.p.pos;
    this.vfx.ring(q.x, null, q.z, { r0: 0.3, r1: 2.2, dur: 0.4, color: 0xffd890, opacity: 0.6 });
    this.vfx.sparks(q.x, q.y + this.p.H * 0.5, q.z, 0xe8c8ff, 10, 2);
  }
  // el escudo terminó: si algún clon sigue con su especialidad, la habilidad deja libre el botón de escudo
  // (se puede volver a lanzar) y solo sigue moviendo a esos clones hasta que terminen
  enterJobs() {
    if (!this.ward || !this.ward.jobs.length) { this.endStage(); return; }
    if (this.p.mirageGuard === this) this.p.mirageGuard = null;
  }
  tickJobsOnly(dt) {
    const w = this.ward;
    if (!w || w.done) { this.endStage(); return; }
    w.update(dt);
    tickJobs(this, dt);
    if (!w.jobs.length) this.endStage();
  }
  // pulsar ESCUDO otra vez confirma lo que el jugador haya señalado
  get canRecast() { return !!this.selecting; }
  recast() { return confirmSelect(this); }
  confirm() { return canConfirm(this) ? confirmSelect(this) : false; } // E o el ataque: solo si hay algo señalado
  cycle(dir) { return cycleSelect(this, dir); }
  get choosing() { return !!this.selecting && this.phase === 'clone'; }
  pick(n) { return keySelect(this, n); } // teclas 7 · 8 · 9
  // Bada lanza su Haboob al elegir el clon azul: el clon lanza el suyo a la vez
  onHeroSkill(key, def, Cls, role) { if (this.ward) copyPower(this, key, def, Cls, role); }
  // la recarga compartida empieza cuando la habilidad del clon elegido ha terminado
  cleanup() {
    closeSelect(this);
    if (this.p.mirageGuard === this) this.p.mirageGuard = null;
    const a = this.g.abilities && this.g.abilities.find((x) => x.hs && x.key === this.key);
    if (a && this.used) this.g.toolCd[a.id] = recharge(this.g.hero.id, this.key, BUTTON_TIMES.escudo.rec) * this.p.cdMul;
  }
}

/* ====================================================================== */
/*  VUELO (Águila: alas · Fénec: orejas) — de fondo                        */
/* ====================================================================== */
/* DASH AÉREO CON TURBO PROPULSIÓN (orejas de Bada) — segunda fase del vuelo. Cuando quedan `auto` s de vuelo se
   lanza SOLO (o antes, si el jugador vuelve a pulsar el botón dentro de `window`):
   · preparación (prep): recoge las orejas hacia atrás y concentra energía en las puntas; frena un poco
   · propulsión (dur): las dos orejas, juntas y hacia atrás, vibran como turbinas y empujan con fuerza → sale
     disparada hacia delante a `speed` (vuelo normal: 7 m/s), sin perder altura; se puede corregir la dirección
   · frenada (decel): recupera poco a poco la velocidad normal, abre las orejas y termina el vuelo con su descenso
     y aterrizaje de siempre. Las paredes la detienen (colisión normal del héroe: nunca atraviesa el escenario). */
const EAR_DASH = { window: 4, auto: 2.1, prep: 0.38, dur: 0.95, decel: 0.7, speed: 30, lift: 2.2, steer: 2.2 };
export class FlightSkill extends Skill {
  static background = true;
  begin() {
    const p = this.p;
    if (p.fly) return false;
    // (sin restricción de entorno: también despega desde el agua)
    if (p.swimming) { p.swimming = false; p.vy = Math.max(p.vy, 4); }
    this.ears = this.def.id === 'ears';
    this.wings = this.chain('wing_L_').length ? { L: this.chain('wing_L_'), R: this.chain('wing_R_') } : null;
    this.earB = this.chain('ear_L_').length ? { L: this.chain('ear_L_'), R: this.chain('ear_R_') } : null;
    this.start();
    return true;
  }
  build() {
    const d = this.def, pose = this.pose;
    return [
      // OREJAS: primero CARGA (las orejas se abren y baten cada vez más rápido, la energía crece a su alrededor)
      ...(this.ears && d.chargeT ? [{ name: 'carga', dur: d.chargeT, enter: this.enterCharge, tick: this.tickCharge }] : []),
      { name: 'despegue', dur: d.takeoffT, enter: this.enterTakeoff, tick: (dt, k) => { pose.sy = k < 0.5 ? 1 - 0.18 * (k / 0.5) : lerp(0.82, 1.08, (k - 0.5) / 0.5); this.flapRate = 1.6; } },
      { name: 'vuelo', dur: 9999, enter: this.enterFly, tick: this.tickFly },
      { name: 'aterrizaje', dur: 0.4, enter: this.enterLand, tick: (dt, k) => { pose.sy = k < 0.4 ? lerp(1, 0.84, k / 0.4) : lerp(0.84, 1, (k - 0.4) / 0.6); } },
    ];
  }
  enterCharge() {
    this.flapRate = 0.2; this.flapPh = 0;
    this.setBones(this.bonesFx.bind(this));
    ui.banner('find', '👂', `Cargando el vuelo… (${this.def.chargeT} s)`);
    this.sfx('wind');
    this.chT = 0;
  }
  tickCharge(dt, k) {
    const p = this.p, pose = this.pose, fx = this.g.fx;
    this.flapRate = 0.2 + 1.4 * k * k;              // las orejas se preparan: cada vez baten más rápido
    pose.sy = 1 - 0.08 * Math.sin(Math.min(1, k * 1.2) * Math.PI * 0.5); pose.dy = -0.03 * k; // se agacha un poco, lista para saltar
    // energía que se acumula alrededor de las orejas y bajo sus pies (crece con la carga)
    this.chT -= dt;
    if (this.chT <= 0) {
      this.chT = 0.06;
      const c = this.center(0.95), a = rnd(0, TAU), r = 0.9 - 0.6 * k;
      fx.sparkle(c.x + Math.cos(a) * r, c.y + rnd(-0.2, 0.3), c.z + Math.sin(a) * r, Math.random() < 0.5 ? 0xffe0a0 : 0xffffff, 0.5);
      this.vfx.orb(this.center(0.95), { r: 0.1 + 0.35 * k, color: 0xffd890, opacity: 0.25 + 0.3 * k, life: 0.15 });
      if (Math.random() < 0.4) this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 1.6 - k, r1: 0.3, dur: 0.3, color: 0xffd890, opacity: 0.4 });
    }
    if (Math.random() < 0.3 * k) this.vfx.sand(p.pos.x, p.pos.y + 0.05, p.pos.z, 1);
    if (k > 0.33 && !this.ch1) { this.ch1 = true; this.sfx('flap'); }
    if (k > 0.66 && !this.ch2) { this.ch2 = true; this.sfx('flap'); }
  }
  enterTakeoff() {
    const p = this.p;
    this.flapRate = 1;
    this.flapPh = this.flapPh || 0;
    this.setBones(this.bonesFx.bind(this));
    this.sfx(this.ears ? 'flap' : 'wind');
    if (this.ears) this.vfx.sand(p.pos.x, p.pos.y + 0.1, p.pos.z, 5);
    else this.vfx.dust(p.pos.x, p.pos.y + 0.1, p.pos.z, 12, 2);
    this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.4, r1: 4, dur: 0.5, color: this.ears ? 0xffd890 : 0xcfefff });
  }
  enterFly() {
    const d = this.def, p = this.p;
    p.fly = { kind: d.id, t: 0, max: d.flyT, speed: d.speed, climb: d.climb, sink: d.sink, ceil: d.ceil, ceil2: d.ceil2 || 0, lean: this.ears ? 0.25 : 0.75, minT: 0.6 };
    if (!this.ears && d.levels) { p.fly.levels = d.levels; p.fly.level = 1; } // águila: tres niveles de altura
    if (!this.ears) this.g.chase.flight = p; // cámara de vuelo
    p.vy = d.climb * 1.4;
    p.grounded = false; p.support = null;
    if (!this.ears) { this.camWas = { dist: this.g.chase.distTarget }; ui.banner('find', '🦅', d.levels ? 'SALTAR = subir de nivel (3 alturas) · V o Ctrl = bajar · L = aterrizar · SPRINT = más rápido' : 'SALTAR = subir · suelta = planear · SPRINT = más rápido · baja al suelo para aterrizar'); }
    else { ui.banner('find', '👂', d.ceil2 ? 'Mantén SALTAR para subir · arriba, SALTAR otra vez = nivel 2 · V o Ctrl = volver al nivel 1' : 'Mantén SALTAR para subir'); this.camWas = { dist: this.g.chase.distTarget }; }
    this.flapT = 0;
  }
  tickFly(dt) {
    const d = this.def, p = this.p, pose = this.pose, f = p.fly;
    if (!f || f.kind !== d.id) { this.endStage(); return; }
    const climbing = p.vy > 0.8, k = Math.min(1, Math.hypot(p.vx, p.vz) / d.speed);
    const lv = f.levels ? (f.ending ? 0 : f.level) : 2;
    // el águila aletea más cerca del suelo y planea con las alas abiertas en lo alto; el fénec aletea sin parar
    this.flapRate = climbing ? 1.5 : this.ears ? 1 + 0.7 * k : f.ending ? 0.9 : [0.9, 0.7, 0.45, 0.22][lv] + 0.3 * (1 - k);
    if (this.ears) { pose.rz = 0.12 * Math.sin(this.t * 2.3) * (1 - 0.5 * k); pose.dy = 0.06 * Math.sin(this.t * d.flap * 0.5); pose.rx = (pose.rx || 0) + 0.16 * k; } // cuelga bajo las orejas y, al avanzar, se inclina hacia delante impulsada por ellas
    else pose.rz = clamp(-(p.vx * Math.cos(p.facing) - p.vz * Math.sin(p.facing)) * 0.03, -0.35, 0.35);
    // sonido de aleteo
    this.flapT -= dt * this.flapRate;
    if (this.flapT <= 0) { this.flapT = this.ears ? 0.18 : 0.42; if (this.ears || climbing) this.sfx('flap'); }
    const c = this.center(0.6);
    if (this.ears) { if (Math.random() < 0.35) this.vfx.sparks(c.x, c.y + p.H * 0.4, c.z, 0xffe0a0, 1, 1); }
    else if (Math.random() < 0.4) this.g.fx.mist(c.x - Math.sin(p.facing) * 0.8, c.y, c.z - Math.cos(p.facing) * 0.8, 0xe8f6ff, 0.5); // estela de aire
    if (this.ears && f.max - f.t < 1.2 && Math.random() < 0.2) ui.alert('👂 ¡Se cansan las orejas!', 700);
    // IMPULSO AÉREO DE LAS OREJAS (Bada): al final del vuelo puede soltar una ráfaga concentrada que la lanza hacia delante
    if (this.ears && !this.dashed && !f.ending && f.max - f.t < EAR_DASH.auto) this.earDash(); // TURBO automático antes de bajar
    if (this.dash) this.tickEarDash(dt);
    if (this.ears && this.camWas) { // la cámara acompaña la altura: se aleja y sube un poco en el nivel 2
      const ch = this.g.chase, want = this.camWas.dist + (f.lvl2 ? 4 : 1);
      ch.distTarget = lerp(ch.distTarget, want, Math.min(1, dt * 1.5));
      if (f.lvl2 && ch.pitch < 0.55) ch.pitch = lerp(ch.pitch, 0.55, Math.min(1, dt * 1.2));
    }
    // cámara aérea del águila: se aleja y mira desde arriba para explorar el mapa
    if (!this.ears) {
      const ch = this.g.chase;
      const cd = f.levels && d.camDists ? (lv ? d.camDists[lv - 1] : d.camDists[0]) : d.camDist, cp = f.levels && d.camPitches ? (lv ? d.camPitches[lv - 1] : d.camPitches[0]) : d.camPitch;
      ch.distTarget = lerp(ch.distTarget, cd, Math.min(1, dt * 1.5));
      if (ch.pitch < cp || f.levels) ch.pitch = lerp(ch.pitch, cp, Math.min(1, dt * 1.2));
      if (f.levels) pose.rx = (pose.rx || 0) + (lv === 3 ? -0.08 : 0) + (f.ending ? 0.12 : 0); // en lo alto, cuerpo estirado; al bajar, se inclina hacia el suelo
    }
  }
  enterLand() {
    const p = this.p;
    this.dash = null; // si aterriza en mitad del turbo, las orejas vuelven a su sitio
    this.sfx('land');
    if (this.ears) this.vfx.sand(p.pos.x, p.pos.y + 0.1, p.pos.z, 6);
    else this.vfx.dust(p.pos.x, p.pos.y + 0.1, p.pos.z, 10, 2);
    this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.3, r1: 3, dur: 0.45, color: this.ears ? 0xffd890 : 0xffffff });
    this.restoreCam();
  }
  restoreCam() { if (this.g.chase.flight === this.p) this.g.chase.flight = null; if (this.camWas) { this.g.chase.distTarget = this.p.cam.dist; this.camWas = null; } }
  /* CABEZA LIBRE EN VUELO (Ámbar): el cuello y la cabeza giran a derecha e izquierda sin girar el cuerpo. Mira hacia
     donde gira (anticipa la curva) y, en vuelo recto, de vez en cuando explora el paisaje a un lado y al otro.
     Muelle amortiguado (acelera y frena con suavidad) y límite anatómico de ±50°. */
  headLook(bones, dt, fx) {
    const H = this.hl || (this.hl = { y: 0, v: 0, prev: this.p.facing, scanT: 2.5, hold: 0, glance: 0 });
    const f = this.p.facing, turn = Math.atan2(Math.sin(f - H.prev), Math.cos(f - H.prev)) / Math.max(dt, 1e-3);
    H.prev = f;
    H.scanT -= dt;
    if (H.hold > 0) { H.hold -= dt; if (H.hold <= 0) H.glance = 0; }
    else if (H.scanT <= 0 && Math.abs(turn) < 0.4) { H.scanT = 2.8 + Math.random() * 3; H.hold = 0.9 + Math.random() * 0.8; H.glance = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.4); }
    const target = clamp(turn * 0.3 + H.glance, -0.87, 0.87);
    H.v += ((target - H.y) * 34 - H.v * 9.5) * dt;
    H.y = clamp(H.y + H.v * dt, -0.87, 0.87);
    if (bones.neck) fx.rot(bones.neck, 0, 1, 0, H.y * 0.45);
    if (bones.head) { fx.rot(bones.head, 0, 1, 0, H.y * 0.55); fx.rot(bones.head, 0, 0, 1, -H.y * 0.12); } // una leve inclinación al mirar
  }
  // aleteo de alas u orejas encima de la animación
  bonesFx(bones, dt, t, fx) {
    if (!this.ears && this.stageName === 'vuelo') this.headLook(bones, dt, fx);
    this.flapPh = (this.flapPh || 0) + dt * this.def.flap * 0.4 * (this.flapRate || 1);
    const ph = this.flapPh, s = Math.sin(ph);
    if (this.wings) { // alas: batido amplio que se curva en la punta; planeo = alas abiertas y quietas
      const amp = 0.35 + 0.45 * Math.min(1, this.flapRate);
      this.wings.L.forEach((b, i) => fx.rot(b, 0, 0, 1, (s * amp - 0.1) * (i === 0 ? 1 : 0.45) + Math.sin(ph - i * 0.6) * 0.15 * i * 0.3));
      this.wings.R.forEach((b, i) => fx.rot(b, 0, 0, 1, -((s * amp - 0.1) * (i === 0 ? 1 : 0.45) + Math.sin(ph - i * 0.6) * 0.15 * i * 0.3)));
    }
    if (this.earB && this.dash) { // TURBO: orejas recogidas hacia atrás, juntas, vibrando como dos turbinas
      const D = this.dash, ph2 = D.st === 'prep' ? D.k : 1, open = D.st === 'decel' ? D.k : 0; // 0 → 1 en cada fase
      const fold = (D.st === 'prep' ? ease(ph2) : 1) * (1 - ease(open));
      const buzz = D.st === 'turbo' ? Math.sin(this.t * 70) * 0.06 * (0.4 + D.pow) : 0;
      const spread = 0.85 * (1 - fold), flapK = 1 - fold;
      this.earB.L.forEach((b, i) => { fx.rot(b, 1, 0, 0, (i === 0 ? 1.25 : 0.4) * fold + buzz); fx.rot(b, 0, 0, 1, i === 0 ? -(spread + s * 0.4 * flapK) : -s * 0.16 * flapK); });
      this.earB.R.forEach((b, i) => { fx.rot(b, 1, 0, 0, (i === 0 ? 1.25 : 0.4) * fold + buzz); fx.rot(b, 0, 0, 1, i === 0 ? spread + s * 0.4 * flapK : s * 0.16 * flapK); });
    } else if (this.earB) { // orejas: se abren hacia los lados y baten como hélices
      const open = 0.85, amp = 0.4;
      this.earB.L.forEach((b, i) => { fx.rot(b, 0, 0, 1, i === 0 ? -(open + s * amp) : -s * amp * 0.4); fx.rot(b, 1, 0, 0, Math.cos(ph) * 0.25); });
      this.earB.R.forEach((b, i) => { fx.rot(b, 0, 0, 1, i === 0 ? open + s * amp : s * amp * 0.4); fx.rot(b, 1, 0, 0, Math.cos(ph) * 0.25); });
    }
  }
  // el águila aterriza con V (o Ctrl) desde el nivel 1; Bada, al final del vuelo, puede hacer su impulso aéreo
  get canRecast() { const f = this.p.fly; return !!(this.ears && this.stageName === 'vuelo' && !this.dashed && f && !f.ending && f.max - f.t < EAR_DASH.window); }
  recast() {
    if (this.ears) return this.earDash();
    if (this.p.fly) this.p.fly.ending = true; ui.banner('find', '🦅', 'Aterrizando…'); return true;
  }
  // DASH AÉREO CON TURBO PROPULSIÓN: empieza la preparación (las fases avanzan en tickEarDash)
  earDash() {
    if (this.dashed || !this.p.fly) return false;
    const p = this.p;
    this.dashed = true;
    const hs = Math.hypot(p.vx, p.vz);
    const alt = p.pos.y - (p.floorY ? p.floorY(p.pos.x, p.pos.z, p.pos.y) : terrainH(p.pos.x, p.pos.z));
    this.dash = { st: 'prep', t: 0, k: 0, pow: 0, dir: hs > 1.5 ? { x: p.vx / hs, z: p.vz / hs } : { x: Math.sin(p.facing), z: Math.cos(p.facing) }, trail: 0, stuck: 0, alt: clamp(alt, 2.5, 9) };
    p.fly.max = Math.max(p.fly.max, p.fly.t + EAR_DASH.prep + EAR_DASH.dur + EAR_DASH.decel + 0.1); // el vuelo no termina en mitad del turbo
    ui.banner('find', '👂💨', '¡Turbo de orejas!');
    this.sfx('wind');
    return true;
  }
  // puntas de las orejas en el mundo (de ahí salen la energía y las estelas)
  earTips() {
    const out = [];
    if (this.earB) {
      this.p.model.root.updateMatrixWorld(true);
      for (const side of ['L', 'R']) { const ch = this.earB[side], b = ch[ch.length - 1]; if (b) out.push(b.getWorldPosition(V())); }
    }
    if (!out.length) { const c = this.center(1), f = this.fwd; out.push(V(c.x - f.z * 0.4, c.y, c.z + f.x * 0.4), V(c.x + f.z * 0.4, c.y, c.z - f.x * 0.4)); }
    return out;
  }
  // dirección que pide el jugador (relativa a la cámara) o null
  inputDir() {
    const g = this.g, ax = g.input && g.input.moveAxes ? g.input.moveAxes() : { x: 0, y: 0 };
    if (Math.hypot(ax.x, ax.y) < 0.15) return null;
    const yaw = g.chase.yaw, x = -Math.sin(yaw) * ax.y + Math.cos(yaw) * ax.x, z = -Math.cos(yaw) * ax.y - Math.sin(yaw) * ax.x, l = Math.hypot(x, z) || 1;
    return { x: x / l, z: z / l };
  }
  tickEarDash(dt) {
    const D = this.dash, p = this.p, f = p.fly, fx = this.g.fx, pose = this.pose;
    if (!f) { this.dash = null; return; }
    D.t += dt;
    const dur = EAR_DASH[D.st === 'prep' ? 'prep' : D.st === 'turbo' ? 'dur' : 'decel'];
    D.k = Math.min(1, D.t / dur);
    // corrección suave de la dirección con el movimiento (nunca un giro brusco)
    const want = this.inputDir();
    if (want && D.st !== 'prep') {
      const a0 = Math.atan2(D.dir.x, D.dir.z), a1 = Math.atan2(want.x, want.z);
      const da = clamp(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)), -EAR_DASH.steer * dt, EAR_DASH.steer * dt);
      D.dir = { x: Math.sin(a0 + da), z: Math.cos(a0 + da) };
    }
    const tips = this.earTips(), c = this.center(0.6), bx = -D.dir.x, bz = -D.dir.z;
    let sp;
    if (D.st === 'prep') {
      // PREPARACIÓN: frena un poco, se encoge y concentra energía en las puntas de las orejas
      sp = f.speed * (1 - 0.45 * ease(D.k));
      pose.sy = 1 - 0.1 * ease(D.k); pose.rx = -0.15 * D.k;
      p.vy = Math.max(p.vy, 0);
      if (Math.random() < 0.7) for (const q of tips) { this.vfx.orb(q, { r: 0.08 + 0.18 * D.k, color: 0xffe2a0, opacity: 0.35 + 0.35 * D.k, life: 0.12 }); if (Math.random() < 0.4) fx.sparkle(q.x + rnd(-0.3, 0.3), q.y + rnd(-0.2, 0.3), q.z + rnd(-0.3, 0.3), 0xfff0c8, 0.5); }
      if (D.k >= 1) {
        // PROPULSIÓN: estallido de aire detrás de las orejas y salida disparada
        D.st = 'turbo'; D.t = 0; D.k = 0;
        p.facing = Math.atan2(D.dir.x, D.dir.z);
        for (const q of tips) {
          this.vfx.ring(q.x + bx * 0.4, q.y, q.z + bz * 0.4, { r0: 0.2, r1: 2.2, dur: 0.3, color: 0xffe4b0, opacity: 0.8 });
          this.vfx.orb(q, { r: 0.5, color: 0xfff0d0, opacity: 0.55, life: 0.14 });
          for (let i = 0; i < 10; i++) fx.spark.emit(q.x, q.y, q.z, bx * rnd(8, 13) + rnd(-1.2, 1.2), rnd(-0.8, 1.2), bz * rnd(8, 13) + rnd(-1.2, 1.2), rnd(0.3, 0.5), 0.06, 0.02, 0xfff4d8, 0xd6a84f, 0.9, 0, 0, 1);
        }
        this.vfx.sand(p.pos.x, p.pos.y, p.pos.z, 3);
        this.g.chase.fovKick = 9; this.shake(0.08);
        this.sfx('wind'); this.sfx('flap');
      }
    } else if (D.st === 'turbo') {
      // aceleración rápida (0,15 s) y velocidad punta sostenida con la vibración de las "turbinas"
      D.pow = Math.min(1, D.t / 0.15);
      sp = lerp(f.speed * 0.55, EAR_DASH.speed, ease(D.pow));
      pose.rx = 0.42 * D.pow; pose.sy = 1.06; pose.rz = 0;
      p.vy = Math.max(p.vy, EAR_DASH.lift * (1 - D.k)); // no pierde altura durante el turbo
      // ESTELAS DE VELOCIDAD detrás de cada oreja + ráfagas de viento y energía (moderadas: no tapan la vista)
      D.trail -= dt;
      if (D.trail <= 0) {
        D.trail = 0.03;
        for (const q of tips) {
          this.vfx.orb(V(q.x + bx * 0.35, q.y, q.z + bz * 0.35), { r: 0.16, color: 0xffe0a8, opacity: 0.45, life: 0.28 });
          fx.spark.emit(q.x, q.y, q.z, bx * rnd(9, 14), rnd(-0.3, 0.3), bz * rnd(9, 14), rnd(0.18, 0.3), 0.05, 0.015, 0xffffff, 0xffc870, 0.8, 0, 0, 1);
        }
        fx.mist(c.x + bx * 1.1, c.y, c.z + bz * 1.1, 0xfff2dc, 0.5);
      }
      if (Math.random() < 0.18) this.vfx.ring(c.x + bx * 1.4, c.y + 0.3, c.z + bz * 1.4, { r0: 0.3, r1: 1.4, dur: 0.22, color: 0xffe8c0, opacity: 0.45 });
      // pared delante: la colisión del héroe la detiene → pasa a la frenada (sin atravesar nada ni quedarse atascada)
      const moved = D.last ? Math.hypot(p.pos.x - D.last.x, p.pos.z - D.last.z) : sp * dt;
      D.stuck = moved < sp * dt * 0.3 && D.t > 0.1 ? D.stuck + dt : 0;
      if (D.k >= 1 || D.stuck > 0.08) { D.st = 'decel'; D.t = 0; D.k = 0; D.from = D.stuck > 0.08 ? 2 : sp; }
    } else {
      // FRENADA: recupera la velocidad normal de vuelo y abre las orejas
      sp = lerp(D.from, f.speed, ease(D.k));
      pose.rx = 0.42 * (1 - ease(D.k));
      if (Math.random() < 0.5 * (1 - D.k)) for (const q of tips) this.vfx.orb(V(q.x + bx * 0.3, q.y, q.z + bz * 0.3), { r: 0.12, color: 0xffe0a8, opacity: 0.3 * (1 - D.k), life: 0.22 });
      if (D.k >= 1) { this.dash = null; f.max = Math.min(f.max, f.t + 0.05); return; } // termina el vuelo: descenso y aterrizaje normales
    }
    p.vx = D.dir.x * sp; p.vz = D.dir.z * sp;
    if (D.st !== 'prep') p.facing = Math.atan2(D.dir.x, D.dir.z);
    // mantiene su altura sobre el terreno que tiene DELANTE (dunas, cuestas): el impulso no la estampa contra el suelo
    if (D.st !== 'prep') {
      const ax = p.pos.x + D.dir.x * Math.max(2, sp * 0.25), az = p.pos.z + D.dir.z * Math.max(2, sp * 0.25);
      const gyA = Math.max(terrainH(ax, az), terrainH(p.pos.x, p.pos.z)), want = gyA + D.alt * (D.st === 'decel' ? 1 - 0.3 * D.k : 1);
      p.vy = Math.max(p.vy, clamp((want - p.pos.y) * 4, -2, 14));
    }
    D.last = { x: p.pos.x, z: p.pos.z };
  }
  dispose() {
    this.restoreCam();
    if (this.p.fly && this.p.fly.kind === this.def.id) this.p.fly = null;
    super.dispose();
  }
}

/* ====================================================================== */
/*  ZORRA ÁRTICA — AURORA POLAR                                            */
/* ====================================================================== */
// ONDA DE AURORA con profundidad: un muro circular de luz boreal que avanza y columnas que brotan en el borde
function auroraWave(sk, c, R, llega) {
  const frag = `uniform float uT; uniform float uA; varying vec2 vU;
    void main(){ float x = vU.x * 6.2831853;
      float top = 0.55 + 0.2 * sin(x * 7.0 + uT * 5.0) + 0.15 * sin(x * 13.0 - uT * 7.0);
      float cortina = smoothstep(top, top - 0.45, vU.y) * (0.65 + 0.35 * sin(x * 31.0 + uT * 3.0));
      vec3 col = mix(vec3(0.15, 0.8, 1.0), vec3(0.6, 0.35, 1.0), smoothstep(0.1, 0.7, vU.y + 0.12 * sin(x * 3.0 + uT)));
      gl_FragColor = vec4(col, cortina * uA); }`;
  const material = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uA: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: frag,
  });
  const mat = material();
  const muro = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true), mat);
  muro.userData.temp = true; muro.renderOrder = 6;
  sk.vfx.add(muro, llega + 0.5, (it) => {
    const u = Math.min(1, it.t / llega), r = 0.6 + (R - 0.6) * u;
    muro.scale.set(r, 2.6, r); muro.position.set(c.x, c.y + 1.3, c.z);
    mat.uniforms.uT.value = it.t; mat.uniforms.uA.value = 1 - Math.max(0, (it.t - llega) / 0.5);
  });
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + 0.3, x = c.x + Math.cos(a) * R * 0.93, z = c.z + Math.sin(a) * R * 0.93;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 1, 10, 1, true), material());
    col.userData.temp = true; col.renderOrder = 6;
    sk.vfx.add(col, 2.6, (it) => {
      const t = it.t - llega * 0.8, k = t < 0 ? 0 : Math.min(1, t / 0.35) * Math.max(0, 1 - Math.max(0, t - 1));
      col.position.set(x, terrainH(x, z) + 2.2, z); col.scale.set(1, 4.4 * Math.max(0.001, k), 1);
      col.material.uniforms.uT.value = it.t + i; col.material.uniforms.uA.value = 0.75 * k;
    });
  }
}

export class AuroraSkill extends Skill {
  begin() { this.start(); return true; }
  build() {
    const d = this.def, pose = this.pose;
    return [
      // INVOCACIÓN: pose de invocación; el ESCUDO de aurora la envuelve poco a poco, nieve y cristales flotando
      // y energía que se acumula bajo sus patas
      { name: 'canalizar', dur: d.prep, enter: this.enterCall, tick: this.tickCall },
      { name: 'zona-polar', dur: d.exec, enter: this.enterZone, tick: this.tickZone },
      { name: 'recuperacion', dur: d.recover, enter: () => { this.lock(false); }, tick: (dt, k) => { pose.rx = lerp(-0.15, 0, k); pose.dy = lerp(0.1, 0, k); this.tickZone(dt, 1); } },
    ];
  }
  /* ESCUDO DE AURORA + ÁREA DE CONGELACIÓN (efectos con su propia vida: duran toda la congelación, más que la
     habilidad, y siempre centrados en Kira, se mueva o no). El aro del suelo marca el radio REAL (d.radius):
     todo lo que esté dentro queda congelado 5 s; lo de fuera, no. */
  enterCall() {
    const d = this.def, p = this.p;
    const fin = d.freezeIn ?? 0.45, hold = d.freezeHold ?? 5, fout = d.freezeOut ?? 0.9;
    const total = d.prep + fin + hold + fout;
    this.lock(true);
    this.c0 = null; // centro de la zona: se fija al liberar la onda
    // las cuatro colas se elevan y se despliegan (la azul, además, la levanta su propia capa de poder)
    this.alza = p.model.tailFuse = { rise: { blue: 0, pink: 0, red: 0, orange: 0 }, conv: 0, spin: 0 };
    this.amb = this.v2.ambience({ color: '#3a5a8a', alpha: 0.22, blend: 'multiply', exposure: 0.8, dur: total, fin: d.prep, fout: 1.2 }); // luz polar suave: el escudo resalta
    this.sfx('aurora');
    const shield = auroraShield(this.vfx.group), area = frostArea(this.vfx.group, d.radius, terrainH);
    const T0 = d.prep, END = total, sk = this;
    this.shieldK = 0;
    this.fx0 = { shield, area };
    // el escudo y el área se liberan una sola vez: al terminar, al deshacer o si el juego limpia los efectos (reinicio)
    const portador = new THREE.Group(); let libre = false;
    const libera = () => { if (libre) return; libre = true; shield.dispose(); area.dispose(); if (sk.fx0 && sk.fx0.shield === shield) sk.fx0 = null; };
    portador.userData.alMorir = libera;
    this.fx0.item = this.vfx.add(portador, END + 0.3, (it) => {
      const t = it.t, c = p.pos, z = sk.c0 || p.pos;
      // escudo: crece en la invocación, se mantiene mientras dura la congelación y se apaga suavemente al final
      const F = p.model && p.model.tailFuse, fusion = !!F && 'core' in F; // durante la Convergencia el escudo se aparta: las colas deben verse
      sk.velo = Math.max(0, Math.min(1, (sk.velo ?? 1) + (fusion ? -0.08 : 0.03)));
      const ks = Math.min(1, t / T0) * (t > END - 0.8 ? Math.max(0, (END - t) / 0.8) : 1) * sk.velo;
      sk.shieldK = ks;
      const pulse = 1 + 0.03 * Math.sin(t * 5);
      shield.set(V(c.x, c.y + p.H * 0.5 + (p.pose.dy || 0), c.z), p.H * 0.48 * pulse, p.H * 0.62 * pulse, 0.85 * ks, t);
      // área: aparece al liberar el poder (se expande en 0,35 s) y desaparece con el deshielo
      const ka = t < T0 ? 0 : Math.min(1, (t - T0) / 0.35) * (t > END - fout ? Math.max(0, (END - t) / fout) : 1);
      const gy = p.floorY ? p.floorY(z.x, z.z, z.y + 0.5) : terrainH(z.x, z.z);
      area.set(z.x, gy, z.z, ka, t);
      if (ka > 0.3 && Math.random() < 0.6) { // escarcha y destellos dentro del área
        const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * d.radius;
        sk.g.fx.sparkle(z.x + Math.cos(a) * r, gy + rnd(0.1, 1.6), z.z + Math.sin(a) * r, [0x60ffa0, 0x40e0ff, 0xa070ff, 0xe8fbff][Math.floor(Math.random() * 4)], 0.6);
      }
      if (t >= END - 0.001) libera();
    });
  }
  tickCall(dt, k) {
    const p = this.p, pose = this.pose, fx = this.g.fx, e = ease(k);
    pose.rx = -0.45 * e; pose.dy = 0.25 * e; // mira al cielo con las colas alzadas
    if (this.alza) for (const c of ['pink', 'red', 'orange']) this.alza.rise[c] = 0.55 * e;
    // la energía se concentra bajo sus patas: anillos que se cierran hacia ella
    if (Math.random() < 0.35) this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 2.6, r1: 0.4, dur: 0.35, color: Math.random() < 0.5 ? 0x7ae8ff : 0xa07aff, opacity: 0.5 });
    // nieve y cristales de hielo que flotan a su alrededor
    for (let i = 0; i < 2; i++) { const a = rnd(0, TAU), r = rnd(0.5, 1.6); fx.sparkle(p.pos.x + Math.cos(a) * r, p.pos.y + rnd(0.2, p.H * 1.2), p.pos.z + Math.sin(a) * r, Math.random() < 0.5 ? 0xe8fbff : 0x8fe4ff, 0.6); }
    if (Math.random() < 0.5) fx.iceShard(p.pos.x + rnd(-1, 1), p.pos.y + rnd(0.3, 1.4), p.pos.z + rnd(-1, 1), 0.6);
  }
  enterZone() {
    const d = this.def, p = this.p;
    // LIBERACIÓN: el frío se expande desde ella hasta el aro (radio real) en ondas de colores de aurora
    const fin = d.freezeIn ?? 0.45, hold = d.freezeHold ?? 5, fout = d.freezeOut ?? 0.9;
    // CONGELACIÓN EN EL ÁREA: todo lo que entre en el radio mientras dura queda congelado EXACTAMENTE 5 s
    const c0 = this.c0 = p.pos.clone(), llega = d.radius / d.waveSpeed;
    if (this.g.frost) { this.g.frost.start(llega + fin + hold + fout, { fin, fout, area: { center: () => c0, r: d.radius, speed: d.waveSpeed, bossK: d.bossSlow, dmgPct: true, sinJefe: true } }); this.hielo = true; }
    [0x3a8cff, 0x40f0ff, 0x40ffd0, 0xa070ff, 0x60ffa0].forEach((col, i) => this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.4, r1: d.radius * (1 - i * 0.04), dur: llega + i * 0.08, color: col, opacity: 0.55 }));
    auroraWave(this, c0, d.radius, llega);
    this.show = auroraShow(this, c0, terrainH, auroraWave); // danza de auroras, descarga polar, fractura y daño final
    if (this.g.cores) this.auroraCore = this.g.cores.aurora(c0, llega + fin + hold + fout, d.radius); // núcleo eléctrico sobre la zona (solo dibujo)
    this.sfx('chime');
    this.shake(0.22);
    // DESCARGA DE HIELO: del cuerpo a cada enemigo del área, con cristales que se cierran sobre él, y una onda de
    // carámbanos que brota del suelo hasta el borde
    this.pendientes = new Set(this.combat.inCircle(c0.x, c0.z, d.radius)); // cada uno recibe el frío cuando le alcanza la onda
    this.tOnda = 0;
    const spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.16, 1, 5), new THREE.MeshStandardMaterial({ color: 0xd8f4ff, emissive: 0x2a86c0, roughness: 0.15, transparent: true, opacity: 0.9 }), 42);
    const o = new THREE.Object3D();
    spikes.userData.temp = true;
    this.picos = this.vfx.add(spikes, 1.7, (it) => {
      for (let i = 0; i < 42; i++) {
        const a = i * 2.39996, r = 1.2 + (d.radius - 1.4) * ((i % 7) / 6), born = (r / d.radius) * 0.4, u = clamp((it.t - born) / 0.18, 0, 1) * (1 - clamp((it.t - 1.2) / 0.5, 0, 1));
        const x = c0.x + Math.cos(a) * r, z = c0.z + Math.sin(a) * r, h = (0.5 + (i % 3) * 0.3) * Math.max(u, 0.001);
        o.position.set(x, terrainH(x, z) + h * 0.45, z); o.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); o.scale.set(Math.max(u, 0.001), h, Math.max(u, 0.001)); o.updateMatrix();
        spikes.setMatrixAt(i, o.matrix);
      }
      spikes.instanceMatrix.needsUpdate = true;
    });
    spikes.frustumCulled = false;
    this.lock(false); // ella puede moverse: el escudo y el área la siguen
    this.tickT = 0; this.freezeT = d.freezeEvery * 0.5;
  }
  tickZone(dt) {
    const d = this.def, g = this.g, p = this.p, at = this.c0 || p.pos; // la zona queda donde nació la onda
    // las colas vuelven a su sitio
    if (this.alza) { let queda = false; for (const c in this.alza.rise) { this.alza.rise[c] = Math.max(0, this.alza.rise[c] - dt * 0.9); if (this.alza.rise[c] > 0) queda = true; } if (!queda) this.soltarColas(); }
    // la onda alcanza a cada enemigo
    if (this.pendientes && this.pendientes.size) {
      this.tOnda += dt;
      const r = 0.6 + d.waveSpeed * this.tOnda;
      for (const t of this.pendientes) {
        if (Math.hypot(t.pos.x - at.x, t.pos.z - at.z) > r + (t.radius || 0)) continue;
        this.pendientes.delete(t);
        if (t.dead) continue;
        this.vfx.orb(V(t.pos.x, t.pos.y + 0.8, t.pos.z), { r: 0.55, color: 0xdff8ff, life: 0.3, opacity: 0.8 });
        this.vfx.ice(t.pos.x, t.pos.y + 0.6, t.pos.z, 14);
        if (this.auroraCore && this.auroraCore.alive) this.auroraCore.zap(t); // descarga del núcleo al enemigo que se congela (solo dibujo)
        this.combat.root(t, d.freezeT);
      }
    }
    // dentro del área sus recargas avanzan más rápido, como antes
    if (Math.hypot(p.pos.x - at.x, p.pos.z - at.z) <= d.radius) {
      for (const id in g.toolCd) if (g.toolCd[id] > 0) g.toolCd[id] = Math.max(0, g.toolCd[id] - dt * d.cdHeal);
      p.cd = Math.max(0, p.cd - dt * d.cdHeal);
    }
    for (const t of this.combat.inCircle(at.x, at.z, d.radius)) { this.combat.slow(t, d.slowF, 0.6); this.dot(t, d.damage, dt); }
    this.freezeT -= dt;
    if (this.freezeT <= 0) { // pulso de congelación dentro del aro
      this.freezeT = d.freezeEvery;
      this.vfx.ring(at.x, null, at.z, { r0: 0.5, r1: d.radius, dur: 0.7, color: 0xa0f0ff, opacity: 0.6 });
      for (const t of this.combat.inCircle(at.x, at.z, d.radius)) {
        this.combat.root(t, d.freezeT);
        this.vfx.ice(t.pos.x, t.pos.y + 0.4, t.pos.z, 6);
      }
    }
    if (Math.random() < 0.4) { const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * d.radius, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r; g.fx.iceShard(x, terrainH(x, z) + 0.2, z, 0.8); }
  }
  soltarColas() { if (this.alza && this.p.model && this.p.model.tailFuse === this.alza) this.p.model.tailFuse = null; this.alza = null; }
  // el segundo clic deshace lo que el primero dejó en la escena (escudo, área, hielo)
  undo() {
    if (this.fx0) { this.vfx.kill(this.fx0.item); this.fx0 = null; }
    if (this.picos) this.vfx.kill(this.picos);
    if (this.show) this.show.kill();
    if (this.hielo && this.g.frost) { this.g.frost.T = 0; this.g.frost.clear(); }
    if (this.amb && this.amb.kill) this.amb.kill();
  }
  cleanup() { this.soltarColas(); }
}

/* ====================================================================== */
/*  ZORRA ÁRTICA — SOLSTICIO DE VERANO                                     */
/* ====================================================================== */
// KIRA — CARGA, DIRECCIÓN Y LANZAMIENTO (Solsticio y Rueda de las Estaciones)
// 1.ª pulsación: carga (el poder aún no sale). Mientras está cargado, el jugador la orienta con las teclas de
// dirección (una franja y un círculo en el suelo marcan hacia dónde y dónde caerá). 2.ª pulsación: se lanza en esa
// dirección. Si espera demasiado (AIM_MAX s) se lanza solo hacia donde mira.
export const AIM_MAX = 10;
export function aimPoint(sk, range) {
  const p = sk.p, f = sk.fwd;
  // si hay un enemigo justo en la línea de tiro (cono estrecho), el poder va a él; si no, a la distancia máxima
  const t = sk.combat.aimTarget(p.pos.x, p.pos.z, p.facing, 12 * DEG, range);
  const d = t ? Math.min(range, Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z)) : range;
  const x = p.pos.x + f.x * d, z = p.pos.z + f.z * d;
  return V(x, p.floorY(x, z, p.pos.y + 2), z);
}
export function aimShow(sk, range, r, color) {
  const p = sk.p, at = aimPoint(sk, range);
  if (!sk.aimStrip) {
    sk.aimStrip = sk.track(sk.vfx.telegraph('strip', { x: p.pos.x, z: p.pos.z, x2: at.x, z2: at.z, width: 1.1, color, opacity: 0.28 }));
    sk.aimDisc = sk.track(sk.vfx.telegraph('disc', { x: at.x, z: at.z, r, color, opacity: 0.22 }));
  }
  sk.aimStrip.set(p.pos.x, p.pos.z, { x2: at.x, z2: at.z }); sk.aimStrip.setProgress(0.5 + 0.5 * Math.sin(sk.t * 5) * 0.5 + 0.25);
  sk.aimDisc.set(at.x, at.z, { r }); sk.aimDisc.setProgress(1);
  return at;
}
export function aimHide(sk) {
  for (const k of ['aimStrip', 'aimDisc']) if (sk[k]) { sk[k].kill(); sk[k] = null; }
}
/* ---------- SOL DEL SOLSTICIO (Kyra) ----------
   Sol con volumen y capas: NÚCLEO de plasma (granulación que hierve, manchas brillantes y oscurecimiento del borde),
   CORONA en dos capas que fluye, LLAMARADAS y FILAMENTOS que se retuercen a su alrededor (billboard), anillos de
   plasma inclinados que giran, DESTELLO de lente y ONDAS DE CALOR con refracción real del fondo (calima).
   mesh = grupo (la habilidad lo mueve y lo escala como antes). */
const SUN_NOISE = `
  float sh21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sh21(i), sh21(i + vec2(1, 0)), f.x), mix(sh21(i + vec2(0, 1)), sh21(i + vec2(1, 1)), f.x), f.y); }
  float sfbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * sn(p); p = p * 2.07 + 3.1; a *= 0.5; } return v; }`;
class SolarSun {
  constructor(cam) {
    this.cam = cam; this.t = 0; this.k = 0; this.flash = 0;
    this.mesh = new THREE.Group(); this.mesh.userData.own = true;
    this.U = { uT: { value: 0 }, uK: { value: 0 }, uFlash: { value: 0 } };
    const U = this.U;
    // NÚCLEO: plasma con granulación animada y borde oscurecido (sensación de esfera con volumen)
    this.coreMat = new THREE.ShaderMaterial({ uniforms: U, toneMapped: false,
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vL; void main(){ vL = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uT; uniform float uK; uniform float uFlash; varying vec3 vN; varying vec3 vV; varying vec3 vL; ${SUN_NOISE}
        void main(){ vec3 n = normalize(vL); vec2 uv = vec2(atan(n.z, n.x) * 1.6, n.y * 2.4);
          float g = sfbm(uv * 3.0 + vec2(uT * 0.25, -uT * 0.18)); float cells = sfbm(uv * 9.0 - uT * 0.6);
          float spots = smoothstep(0.72, 0.9, sfbm(uv * 2.0 + uT * 0.1));
          float mu = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0); float limb = pow(mu, 0.45);
          vec3 c = mix(vec3(0.95, 0.25, 0.02), vec3(1.0, 0.62, 0.16), g) * (0.65 + 0.6 * cells) + vec3(1.0, 0.9, 0.6) * spots * 0.6;
          c *= mix(0.45, 1.1, limb) * (0.78 + 0.22 * uK); c += uFlash * 2.0;
          gl_FragColor = vec4(c, 1.0); }` });
    this.core = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.coreMat);
    // CORONA: dos capas aditivas con fresnel y plasma que fluye hacia fuera
    this.coronaMats = [1.35, 1.8].map((s, i) => new THREE.ShaderMaterial({ uniforms: { ...U, uS: { value: i } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, toneMapped: false,
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vL; void main(){ vL = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uT; uniform float uK; uniform float uS; uniform float uFlash; varying vec3 vN; varying vec3 vV; varying vec3 vL; ${SUN_NOISE}
        void main(){ vec3 n = normalize(vL); float mu = abs(dot(normalize(vN), normalize(vV)));
          float flow = sfbm(vec2(atan(n.z, n.x) * 2.0 + uS * 3.0, n.y * 3.0 - uT * (0.5 + uS * 0.3)));
          float a = pow(mu, 1.6 + uS) * (0.45 + 0.55 * flow) * (0.5 + 0.5 * uK) * (uS > 0.5 ? 0.45 : 0.85) + uFlash * mu;
          gl_FragColor = vec4(mix(vec3(1.0, 0.45, 0.05), vec3(1.0, 0.85, 0.4), flow) * a * 1.0, a); }` }));
    this.coronas = this.coronaMats.map((m, i) => { const o = new THREE.Mesh(new THREE.SphereGeometry(i ? 1.8 : 1.35, 40, 28), m); o.renderOrder = 8; return o; });
    // LLAMARADAS + FILAMENTOS + rayos (plano que mira a la cámara)
    this.flareMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT; uniform float uK; uniform float uFlash; varying vec2 vUv; ${SUN_NOISE}
        void main(){ vec2 q = (vUv - 0.5) * 2.0; float r = length(q) * 4.0, a = atan(q.y, q.x);
          // prominencias: lenguas de plasma que salen del borde y se retuercen
          float prom = sfbm(vec2(a * 3.0 + sin(uT * 0.5) * 0.5, r * 1.3 - uT * 0.9));
          float tongue = smoothstep(0.55, 0.85, prom) * smoothstep(2.4, 1.0, r) * smoothstep(0.95, 1.1, r);
          // filamentos finos que giran alrededor
          float fil = pow(abs(sin(a * 7.0 + r * 2.0 - uT * 1.2 + prom * 4.0)), 30.0) * smoothstep(3.0, 1.1, r) * smoothstep(0.95, 1.2, r);
          // rayos largos y halo
          float rays = pow(abs(sin(a * 6.0 + uT * 0.15)), 18.0) * exp(-max(r - 1.0, 0.0) * 0.9) * 0.6 + pow(abs(sin(a * 11.0 - uT * 0.1)), 40.0) * exp(-max(r - 1.0, 0.0) * 0.6) * 0.5;
          float halo = exp(-max(r - 0.9, 0.0) * 1.8) * 0.5;
          float v = (tongue * 1.2 + fil * 0.9 + rays + halo) * (0.35 + 0.65 * uK) + uFlash * exp(-r * 0.5) * 1.5;
          v *= smoothstep(4.0, 3.2, r);
          gl_FragColor = vec4(mix(vec3(1.0, 0.4, 0.05), vec3(1.0, 0.68, 0.14), smoothstep(0.0, 1.2, v)) * v * 0.7, v * 0.7); }` });
    this.flare = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), this.flareMat); this.flare.renderOrder = 9;
    // destello de lente: estela anamórfica horizontal
    this.glintMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uK; uniform float uFlash; uniform float uT; varying vec2 vUv;
        void main(){ vec2 q = vUv - 0.5; float s = exp(-pow(q.y * 60.0, 2.0)) * exp(-abs(q.x) * 4.0) + exp(-pow(q.x * 60.0, 2.0)) * exp(-abs(q.y) * 7.0) * 0.5;
          float v = s * (0.25 + 0.5 * uK + 0.15 * sin(uT * 3.0)) + uFlash * s * 2.0; gl_FragColor = vec4(vec3(1.0, 0.66, 0.25) * v * 0.55, v * 0.55); }` });
    this.glint = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), this.glintMat); this.glint.renderOrder = 10;
    // anillos de plasma inclinados que giran (campo magnético del sol)
    this.loopMat = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.loopGeo = new THREE.TorusGeometry(1.55, 0.025, 6, 90);
    this.loops = [0, 1, 2].map((i) => { const m = new THREE.Mesh(this.loopGeo, this.loopMat); m.rotation.set(0.6 + i * 0.9, i * 1.3, 0.3 * i); m.scale.setScalar(1 + i * 0.18); return m; });
    // ONDAS DE CALOR: capa de refracción real (el fondo tiembla alrededor del sol)
    this.hazeMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.0, transmission: 1, thickness: 0.5, ior: 1.1, transparent: true, depthWrite: false, opacity: 1, specularIntensity: 0, envMapIntensity: 0 });
    this.haze = new THREE.Mesh(new THREE.SphereGeometry(2.3, 32, 20), this.hazeMat); this.haze.renderOrder = 7;
    this.mesh.add(this.haze, this.core, ...this.coronas, ...this.loops, this.flare, this.glint);
    this.mesh.traverse((o) => { o.userData.own = true; o.castShadow = false; o.frustumCulled = false; });
  }
  update(dt, k) {
    this.t += dt; this.k = k; this.flash = Math.max(0, this.flash - dt * 3);
    const U = this.U; U.uT.value = this.t; U.uK.value = k; U.uFlash.value = this.flash;
    this.core.rotation.y += dt * 0.25;
    this.loops.forEach((m, i) => { m.rotation.z += dt * (0.6 + i * 0.35) * (i % 2 ? -1 : 1); m.rotation.x += dt * 0.15; });
    this.loopMat.opacity = 0.25 + 0.45 * k;
    if (this.cam) { this.flare.quaternion.copy(this.cam.quaternion); this.glint.quaternion.copy(this.cam.quaternion); }
    this.flare.rotation.z += 0; // la orientación sigue a la cámara
    this.haze.scale.setScalar(1 + 0.04 * Math.sin(this.t * 9));
  }
  dispose() {
    for (const o of [this.core, ...this.coronas, this.flare, this.glint, this.haze]) { o.geometry.dispose(); o.material.dispose(); }
    this.loopGeo.dispose(); this.loopMat.dispose();
  }
}

export class SolsticeSkill extends Skill {
  begin() { this.start(); return true; }
  build() {
    const d = this.def, pose = this.pose;
    return [
      { name: 'aura-solar', dur: d.prep, enter: this.enterAura, tick: (dt, k) => { this.tickAura(dt, k); aimShow(this, d.range, d.radius, 0xffc040); } },
      // CARGADO: espera la orden del jugador; mientras, se orienta con las teclas de dirección
      { name: 'contener', dur: AIM_MAX, enter: this.enterHold, tick: this.tickHold, exit: () => { this.at = aimPoint(this, d.range); aimHide(this); } },
      { name: 'lanzamiento', dur: d.fly, enter: this.enterThrow, tick: this.tickThrow },
      { name: 'expansion', dur: d.exec, enter: this.enterBurst, tick: this.tickBurst },
      { name: 'recuperacion', dur: d.recover, enter: () => { this.lock(false); this.amb.end(); if (this.sun && this.sun.end) this.sun.end(); }, tick: (dt, k) => { this.sunDy = lerp(0.6, 0, ease(k)); pose.rx = lerp(0.15, 0, k); } }, // Kyra sigue apoyada en el suelo
    ];
  }
  get canRecast() { return this.stageName === 'contener'; }
  recast() {
    if (this.stageName !== 'contener') return false;
    this.endStage();
    if (this.g.armButton) this.g.armButton(this.key); // el escudo y su recarga cuentan desde el lanzamiento
    return true;
  }
  cleanup() { aimHide(this); if (this.amb) this.amb.end(); if (this.sun && this.sun.end) this.sun.end(); }
  enterHold() {
    ui.banner('find', '🌞 Solsticio cargado', 'Oriéntalo con las teclas de dirección y pulsa otra vez el botón para lanzarlo');
    this.sfx('shimmer');
  }
  tickHold(dt) {
    this.tickAura(dt, 1);
    aimShow(this, this.def.range, this.def.radius, 0xffc040);
  }
  // el sol cargado sale de sus manos y vuela hasta el punto elegido
  // el MISMO sol que se ha cargado delante de ella sale volando hacia el punto elegido (no se crea otro)
  enterThrow() {
    this.from = this.ball.mesh.position.clone();
    this.sfx('whoosh');
  }
  tickThrow(dt, k) {
    const a = this.from, b = this.at, e = ease(k);
    const x = lerp(a.x, b.x, e), z = lerp(a.z, b.z, e), y = lerp(a.y, b.y + 0.8, e) + Math.sin(k * Math.PI) * 1.6;
    this.ball.mesh.position.set(x, y, z);
    this.ball.mesh.scale.setScalar(this.ballS * (1 + 0.5 * k));
    this.sunFx.update(dt, 1);
    this.pose.rx = 0.15; this.sunDy = 0.6 * (1 - k * 0.3);
    if (Math.random() < 0.8) this.vfx.sparks(x, y, z, 0xffe080, 2, 1.4);
  }
  enterAura() {
    const d = this.def, total = 60; // dura lo que tarde en lanzarse; se apaga al terminar
    this.lock(true);
    this.amb = this.v2.ambience({ color: '#ffb040', alpha: 0.2, blend: 'screen', exposure: 1.18, dur: total, fin: d.prep, fout: 0.9 });
    // UN SOLO SOL: nace delante de ella y crece mientras acumula energía; es el mismo que después se lanza
    // (antes había además un sol en el cielo y una esfera solar alrededor de su cuerpo: ya no)
    this.sun = null; this.aura = null;
    // EL SOL: núcleo de plasma, corona, llamaradas, filamentos, destello y calima (SolarSun)
    this.sunFx = new SolarSun(this.g.chase && this.g.chase.camera);
    this.sunFx.mesh.position.copy(this.sunPos()); this.sunFx.mesh.scale.setScalar(0.2);
    this.prop(this.sunFx.mesh); this.track({ kill: () => this.sunFx.dispose() });
    this.ball = { mesh: this.sunFx.mesh };
    this.sunFx.flash = 0.8; // activación: destello y onda de energía
    { const c = this.sunPos(); this.vfx.ring(c.x, null, c.z, { r0: 0.3, r1: 3.5, dur: 0.5, color: 0xffd060, opacity: 0.8 }); }
    this.ballS = 0.2;
    this.sfx('sun');
    this.rayA = 0;
  }
  // posición del sol: delante de ella, a la altura del pecho
  sunPos() { const p = this.p, f = this.fwd; return V(p.pos.x + f.x * 0.95, p.pos.y + p.H * 0.62 + (this.sunDy || 0), p.pos.z + f.z * 0.95); } // el sol mantiene su altura; Kyra no se eleva
  tickAura(dt, k) {
    const d = this.def, pose = this.pose;
    this.p.evadeT = Math.max(this.p.evadeT, 0.15); // ESCUDO: la energía solar la protege (como antes)
    this.combat.deflect(this.p.pos.x, this.p.pos.z, 3);
    this.sunDy = 0.6 * ease(k); pose.rx = 0.15 * Math.sin(this.t * 4) * k; pose.sy = 1 + 0.06 * k;
    // el sol acumula la energía: crece y late delante de ella
    const c = this.sunPos();
    this.ballS = 0.2 + 0.45 * ease(k) + 0.04 * Math.sin(this.t * 14);
    this.ball.mesh.position.copy(c);
    this.ball.mesh.scale.setScalar(this.ballS);
    this.sunFx.update(dt, ease(k)); // anticipación → máxima intensidad mientras se contiene
    // rayos solares que giran a su alrededor
    this.rayA += dt * 2.5;
    if (Math.random() < 0.6) {
      const a = this.rayA + rnd(0, TAU);
      this.v2.beam(c, V(c.x + Math.cos(a) * 5, c.y + rnd(-0.5, 2.5), c.z + Math.sin(a) * 5), { r: 0.12, color: 0xffd060, opacity: 0.55, life: 0.25 });
    }
    if (Math.random() < 0.7) this.vfx.sparks(c.x, c.y, c.z, 0xffe080, 2, 1.8);
    if (Math.random() < 0.4) this.vfx.ring(c.x, null, c.z, { r0: 0.5, r1: 2.5, dur: 0.5, color: 0xffb030, opacity: 0.4 }); // ondas de calor
  }
  enterBurst() {
    const d = this.def, p = this.at; // la expansión solar ocurre donde cae el sol lanzado (no alrededor de ella)
    this.shake(0.4); this.sfx('blast');
    this.g.chase.fovKick = 6;
    // CULMINACIÓN: el sol estalla en un destello solar (se hincha y se apaga en un instante) y la pantalla se ilumina
    this.sunFx.flash = 1.2; this.popT = 0;
    if (this.v2.ambience) this.v2.ambience({ color: '#ffb040', alpha: 0.24, blend: 'screen', dur: 0.55, fin: 0.03, fout: 0.5 });
    const bc = V(p.x, p.y + 0.8, p.z);
    this.dome = this.track(this.v2.shell(bc, { r: 1, color: 0xff7a10, rim: 0xfff0a0, opacity: 0.7, power: 1.6, core: 0.12, life: d.exec }));
    for (let i = 0; i < d.rays; i++) {
      const a = (i / d.rays) * TAU, c = bc;
      this.v2.beam(c, V(c.x + Math.cos(a) * d.radius * 1.2, c.y + 0.5, c.z + Math.sin(a) * d.radius * 1.2), { r: 0.3, color: 0xffc040, opacity: 0.6, life: 0.7 });
    }
    this.vfx.ring(p.x, null, p.z, { r0: 0.5, r1: d.radius, dur: 0.6, color: 0xffd060 });
    this.vfx.ring(p.x, null, p.z, { r0: 0.5, r1: d.radius * 0.8, dur: 0.8, color: 0xff6a10 });
    this.vfx.fire(p.x, p.y + 0.2, p.z, 18, 1.4);
    // la expansión solar apaga los focos de incendio de su zona (misma extinción que el resto de poderes)
    const dz0 = smotherFires(this.g, p.x, p.z, d.radius, 'sun');
    if (dz0) ui.banner('good', `🌞 ¡El Solsticio apaga ${dz0} ${dz0 > 1 ? 'focos' : 'foco'}!`, `+${30 * dz0} puntos`);
    const c = this.combat;
    for (const t of c.inCircle(p.x, p.z, d.radius)) {
      this.hit(t, d.damage);
      const { dx, dz } = this.awayFrom(t, p.x, p.z);
      c.push(t, dx, dz, d.force);
      this.linger({ life: d.burnT, update: (dt) => { if (!t.dead) { c.damage(t, d.burnDps * dt, { quiet: true }); if (Math.random() < 0.2) this.g.fx.flame(t.pos.x, t.pos.y + 0.4, t.pos.z, 0.6, 0.3); } }, end: () => {} });
    }
  }
  tickBurst(dt, k) {
    const d = this.def;
    // el sol se expande y se disipa en los primeros instantes de la explosión
    if (this.sunFx && this.ball.mesh.visible) {
      this.popT += dt; const e = Math.min(1, this.popT / 0.3);
      this.ball.mesh.scale.setScalar(this.ballS * 1.5 * (1 + 2.2 * e));
      this.sunFx.update(dt, 1 - e * 0.5);
      if (e >= 1) this.ball.mesh.visible = false;
    }
    this.p.evadeT = Math.max(this.p.evadeT, 0.15);
    this.sunDy = 0.6; this.pose.rx = 0.15;
    this.dome.mesh.position.set(this.at.x, this.at.y + 0.6, this.at.z);
    this.dome.mesh.scale.set(d.radius * back(k), d.radius * 0.6 * back(k), d.radius * back(k));
    this.dome.mat.uniforms.uOp.value = 0.85 * (1 - k);
    if (Math.random() < 0.7) { const a = rnd(0, TAU), r = d.radius * back(k); this.g.fx.flame(this.at.x + Math.cos(a) * r, this.at.y + 0.2, this.at.z + Math.sin(a) * r, 0.8, 0.3); }
  }
}

const Maelstrom_DEBRIS = { geo: null, mat: null }; // rocas y fragmentos que arranca el remolino (compartidos)

/* ====================================================================== */
/*  JAGLION — TRANSFORMACIÓN EN ROCA (botón VELOCIDAD)                     */
/*  Misma mecánica de siempre (transformarse → rodar controlado por el     */
/*  jugador → volver a su forma; segunda pulsación = salir antes).         */
/*  Animación: anticipación (se agacha y recoge brazos y piernas), se      */
/*  enrosca mientras la roca le cubre (fragmentos que se juntan), cae con  */
/*  peso, rueda sin deslizar (giro = distancia / radio), se inclina con    */
/*  la inercia, rebota al aterrizar y se abre al recuperar su forma.       */
/* ====================================================================== */
const dampK = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2); // Bézier "ease in-out"
const easeOutBack = (k, s = 1.6) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);
let BLOB_TEX = null;
function blobTex() { // sombra de contacto: mancha oscura de bordes suaves
  if (BLOB_TEX) return BLOB_TEX;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  BLOB_TEX = new THREE.CanvasTexture(c);
  return BLOB_TEX;
}
const _qv = new THREE.Quaternion(), _ev = new THREE.Vector3();
export class RockSkill extends Skill {
  begin() { this.start(); return true; }
  build() {
    const d = this.def;
    return [
      { name: 'transformacion', dur: d.transformT, enter: this.enterTransform, tick: this.tickTransform },
      // en su hábitat (mundo de roca) rueda el DOBLE de tiempo (NATURAL_ENV)
      { name: 'rodar', dur: d.rollT * envSpeedMul(this.p.hero.id, this.g.world.sc && this.g.world.sc.id), enter: this.enterRoll, tick: this.tickRoll, exit: this.exitRoll },
      { name: 'recuperar-forma', dur: d.recover, enter: this.enterRecover, tick: this.tickRecover },
    ];
  }
  ballR() { return this.p.H * 0.5 * this.def.radius; }
  // la bola: un grupo que se aplasta y se inclina (inercia) y, dentro, la roca que rueda
  makeBall() {
    const R = this.ballR();
    const geoda = crearGeoda();
    this.geoda = geoda;
    let rock;
    if (geoda) {
      rock = new THREE.Group();
      rock.add(geoda.group);
      rock.rotation.set(rnd(0, TAU), rnd(0, TAU), 0); // cada transformación muestra otra cara
      this.chunkMat = geoda.matAstilla;
      this._pg = geoda.astilla;
    } else if (propModel('roca')) {
      const real = propModel('roca');
      // ROCA 3D DEL ARCHIVO roca.glb: se respetan su malla y sus materiales (color, normales y rugosidad).
      // El modelo llega normalizado (base en y=0, altura 1, ≈1 de ancho): se escala a diámetro 2 y se baja 1 para
      // que su CENTRO quede en el pivote → gira sobre su eje real y, con el grupo a escala R, mide R de radio.
      rock = new THREE.Group();
      real.scale.setScalar(2);
      real.position.y = -1;
      real.rotation.set(rnd(0, TAU), rnd(0, TAU), 0); // cada transformación muestra otra cara de la roca
      real.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (!this.rockSrcMat) this.rockSrcMat = o.material; } });
      rock.add(real);
      const sm = this.rockSrcMat || {};
      this.chunkMat = new THREE.MeshStandardMaterial({ map: sm.map || null, normalMap: sm.normalMap || null, color: sm.map ? 0xffffff : 0x8c7a62, roughness: 0.95, flatShading: true });
      this.chunkMat.userData.own = true;
      this._pg = new THREE.DodecahedronGeometry(1, 0);
    } else {
    const mat = new THREE.MeshStandardMaterial({ color: 0x8c7a62, roughness: 0.95, flatShading: true, emissive: 0x2a1a0a, emissiveIntensity: 0.12 });
    mat.userData.own = true;
    rock = new THREE.Mesh(this.v2.rockGeo, mat);
    rock.castShadow = true; rock.receiveShadow = true;
    // placas y aristas de roca encima de la esfera: se ve como un cuerpo de piedra, no como una bola lisa
    const pm = [0x6b5a48, 0x7a6a56, 0x544638].map((c) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true }); m.userData.own = true; return m; });
    const pg = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 14; i++) {
      const u = rnd(-1, 1), a = rnd(0, TAU), s = Math.sqrt(1 - u * u);
      const m = new THREE.Mesh(pg, pm[i % 3]);
      m.position.set(Math.cos(a) * s * 0.86, u * 0.86, Math.sin(a) * s * 0.86);
      m.scale.set(rnd(0.16, 0.24), rnd(0.07, 0.11), rnd(0.16, 0.24));
      m.lookAt(m.position.clone().multiplyScalar(2)); m.castShadow = true;
      rock.add(m);
    }
    this._pg = pg;
    this.chunkMat = pm[0];
    }
    const grp = new THREE.Group();
    grp.add(rock);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: 0 }));
    blob.material.userData.own = true;
    blob.rotation.x = -Math.PI / 2; blob.renderOrder = 2;
    this.prop(grp); this.prop(blob);
    this.grp = grp; this.rock = rock; this.blob = blob;
    this.roll = new THREE.Quaternion();
    this.sq = 0; this.sqV = 0;         // muelle de aplastamiento (impactos)
    this.tilt = new THREE.Vector2();   // inclinación por inercia
    this.lastV = new THREE.Vector2(this.p.vx, this.p.vz);
    this.last = this.p.pos.clone();
    grp.scale.setScalar(0.0001);
    return R;
  }
  // brazos y piernas recogidos hacia el torso (k = 0 normal … 1 enroscado)
  tuckBones(B, fx) {
    const k = this.tuck || 0;
    for (const S of ['L', 'R']) {
      const sg = S === 'L' ? 1 : -1;
      fx.rot(B[`upper_arm_${S}`], 1, 0, 0, -0.7 * k);
      fx.rot(B[`upper_arm_${S}`], 0, 0, 1, -sg * 0.35 * k);
      fx.rot(B[`forearm_${S}`], 1, 0, 0, -1.6 * k);
      fx.rot(B[`thigh_${S}`], 1, 0, 0, -1.0 * k);
      fx.rot(B[`shin_${S}`], 1, 0, 0, 1.5 * k);
    }
    fx.rot(B.spine || B.spine_1, 1, 0, 0, 0.55 * k);
  }
  updBlob(R, k) {
    const p = this.p, gy = p.floorY ? p.floorY(p.pos.x, p.pos.z, p.pos.y + 0.5) : terrainH(p.pos.x, p.pos.z);
    const h = Math.max(0, p.pos.y - gy);
    this.blob.position.set(p.pos.x, gy + 0.04, p.pos.z);
    this.blob.scale.setScalar(R * 2.3 * (1 + h * 0.25));
    this.blob.material.opacity = k * clamp(1 - h * 0.35, 0.15, 1);
  }
  // PIEDRA SOBRE SU PROPIO CUERPO: los materiales del héroe se clonan con el frente de roca (el mismo sombreador del
  // Gigante de Roca) que sube de los pies a la cabeza; el modelo original no se toca y se restaura al terminar
  stoneBody() {
    const p = this.p;
    this.U = { uRise: { value: 0 }, uAmt: { value: 1 }, uFeet: { value: p.pos.y }, uHt: { value: p.H }, uGlow: { value: 0 } };
    this.swaps = [];
    if (!p.model || !p.model.root) return;
    const cache = new Map();
    p.model.root.traverse((o) => {
      if (!o.isMesh || !o.material || o.userData.weapon || (o.parent && o.parent.userData && o.parent.userData.weapon)) return;
      if (!o.isSkinnedMesh && !o.userData.body) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const sz = o.geometry.boundingBox.getSize(new THREE.Vector3()), ns = 6 / Math.max(0.05, Math.max(sz.x, sz.y, sz.z));
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const out = mats.map((m) => { const key = m.uuid + ns.toFixed(2); if (!cache.has(key)) cache.set(key, petrifyMaterial(m, this.U, ns)); return cache.get(key); });
      this.swaps.push({ o, mat: o.material });
      o.material = Array.isArray(o.material) ? out : out[0];
    });
    this.newMats = [...cache.values()];
  }
  cleanup() {
    if (this.swaps) { for (const s of this.swaps) s.o.material = s.mat; this.swaps = null; }
    if (this.newMats) { for (const m of this.newMats) m.dispose(); this.newMats = null; }
    if (this.chunkMat && this.chunkMat.userData.own) { this.chunkMat.dispose(); this.chunkMat = null; }
    this.pose.sc = 1;
  }
  enterTransform() {
    this.lock(true);
    this.makeBall();
    this.stoneBody();
    this.tuck = 0;
    this.setBones((B, dt, t, fx) => this.tuckBones(B, fx));
    this.sfx('crack');
    this.crk = 0;
    // fragmentos de roca que se separan del suelo y se juntan alrededor de su cuerpo
    const p = this.p, R = this.ballR(), m = this.chunkMat;
    this.chunks = [];
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Mesh(this._pg, m), a = rnd(0, TAU), r = rnd(1.2, 2.2);
      c.scale.setScalar(rnd(0.12, 0.2) * R / 0.85);
      this.prop(c);
      this.chunks.push({ c, x0: Math.cos(a) * r, z0: Math.sin(a) * r, d: rnd(0, 0.2), spin: rnd(4, 9) });
    }
    this.landed = false;
  }
  tickTransform(dt, k) {
    const pose = this.pose, p = this.p, R = this.ballR();
    // FASE A — ANTICIPACIÓN (0–30 %): flexiona las piernas, baja el centro de gravedad y empieza a comprimirse
    const a = easeInOut(clamp(k / 0.3, 0, 1));
    // FASE B — PIEDRA (12–72 %): la roca sube de los pies a la cabeza con grietas finas y brillo interior suave
    if (this.U) {
      this.U.uFeet.value = p.pos.y; this.U.uHt.value = p.H;
      this.U.uRise.value = 1.1 * easeInOut(clamp((k - 0.12) / 0.6, 0, 1));
      this.U.uGlow.value = 0.35 * Math.sin(clamp((k - 0.2) / 0.8, 0, 1) * Math.PI);
    }
    // ...y se enrosca y comprime hasta una forma casi esférica (25–90 %)
    const c = easeInOut(clamp((k - 0.25) / 0.65, 0, 1));
    this.tuck = Math.max(a * 0.55, c);
    pose.sy = lerp(1, 0.86, a) * lerp(1, 0.66, c);
    pose.sc = lerp(1, 0.78, c);         // se compacta (de su altura a la de la roca), siempre con los pies en el suelo
    pose.rx = 0.25 * a + 0.9 * c;      // se inclina hacia delante (no hacia atrás): rueda hacia donde mira
    pose.dy = -0.06 * a;
    pose.hidden = k > 0.9;              // desaparece cuando la roca ya lo envuelve por completo (sin parpadeos)
    // grietas que crujen mientras se petrifica
    if (k > 0.2 && k < 0.75) { this.crk -= dt; if (this.crk <= 0) { this.crk = 0.22; this.sfx('crack'); } }
    // FASE C — LA ROCA (55–100 %): la roca real crece desde dentro del cuerpo de piedra con un pequeño rebote
    const g = clamp((k - 0.55) / 0.45, 0, 1), s = R * Math.max(0.0001, easeOutBack(g, 1.2));
    this.grp.scale.set(s * (1 + 0.12 * (1 - g)), s * (1 - 0.18 * (1 - g)), s * (1 + 0.12 * (1 - g)));
    this.grp.position.set(p.pos.x, p.pos.y + R * lerp(1.15, 1, g) - 0.06 * a, p.pos.z);
    this.rock.quaternion.setFromAxisAngle(V(Math.cos(p.facing), 0, -Math.sin(p.facing)), c * 1.6);
    this.roll.copy(this.rock.quaternion);
    for (const q of this.chunks) { // fragmentos que vuelan hacia el cuerpo y se integran en la bola
      const u = clamp((k - q.d) / 0.75, 0, 1), e = easeInOut(u);
      q.c.visible = u < 1;
      q.c.position.set(p.pos.x + q.x0 * (1 - e), p.pos.y + 0.15 + R * (1.6 * Math.sin(e * Math.PI) * 0.5 + e), p.pos.z + q.z0 * (1 - e));
      q.c.rotation.set(this.t * q.spin, this.t * q.spin * 0.7, 0);
    }
    this.updBlob(R, clamp(k * 2, 0, 1));
    // partículas suaves: polvo bajo los pies al agacharse, chinas de piedra que se desprenden mientras se petrifica
    if (k < 0.35 && Math.random() < 0.35) this.g.fx.dustPuff(p.pos.x + rnd(-0.6, 0.6), p.pos.y + 0.05, p.pos.z + rnd(-0.6, 0.6), 0.5);
    if (k > 0.2 && k < 0.85 && Math.random() < 0.3) this.g.fx.rock(p.pos.x + rnd(-0.3, 0.3), p.pos.y + p.H * rnd(0.2, 0.8) * (pose.sc || 1), p.pos.z + rnd(-0.3, 0.3));
    if (k > 0.55 && Math.random() < 0.3) this.g.fx.dustPuff(p.pos.x + rnd(-R, R), p.pos.y + 0.1, p.pos.z + rnd(-R, R), 0.6);
  }
  enterRoll() {
    const p = this.p, R = this.ballR();
    this.lock(false);
    for (const q of this.chunks) q.c.visible = false;
    p.moveMul = 1;
    this.rollAge = 0;
    this.gPrev = null; this.slPrev = 0;
    this.hitCd = new Map();
    this.rollSnd = 0;
    this.tuck = 1;
    this.pose.sc = 1;
    // cae con todo su peso: aplastamiento, polvo y una sacudida corta
    this.impact(0.55, 0.16);
    this.choque(p.pos.x, p.pos.y, p.pos.z, 1);
    this.dirPrev = null; this.giroT = 0;
    this.wasGround = true; this.airVy = 0;
  }
  // impacto: el muelle de aplastamiento recibe un empujón (k = fuerza 0..1)
  impact(k, shake) {
    this.sqV -= 6 * k;
    if (shake) this.shake(shake);
  }
  tickRoll(dt) {
    const d = this.def, p = this.p, pose = this.pose, R = this.ballR();
    pose.hidden = true;
    // ACELERACIÓN PROGRESIVA (peso e inercia): arranca despacio y alcanza su velocidad en accelT s, con pequeñas
    // variaciones naturales de velocidad (nunca constante como una máquina)
    this.rollAge += dt;
    const acc = easeInOut(clamp(this.rollAge / (d.accelT || 0.9), 0, 1));
    p.moveMul = (1 + (d.speedMul - 1) * acc) * (1 + 0.035 * Math.sin(this.t * 2.3) + 0.025 * Math.sin(this.t * 5.7 + 1));
    p.evadeT = Math.max(p.evadeT, 0.15); // la coraza de roca anula los golpes
    // GIRO = distancia recorrida / radio (sobre el suelo real): la bola nunca patina ni gira en vacío
    const mx = p.pos.x - this.last.x, mz = p.pos.z - this.last.z, dist = Math.hypot(mx, mz);
    this.last.copy(p.pos);
    if (dist > 1e-4 && dist < 3) {
      const ax = V(mz / dist, 0, -mx / dist);
      this.roll.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, dist / R));
      this.rock.quaternion.copy(this.roll);
    }
    const sp = dist / Math.max(dt, 1e-3);
    // INERCIA: al acelerar, frenar o girar, la masa se inclina un poco (y vuelve con un muelle suave)
    const ax2 = (p.vx - this.lastV.x) / Math.max(dt, 1e-3), az2 = (p.vz - this.lastV.y) / Math.max(dt, 1e-3);
    this.lastV.set(p.vx, p.vz);
    const tx = clamp(-az2 * 0.006, -0.16, 0.16), tz = clamp(ax2 * 0.006, -0.16, 0.16);
    this.tilt.x = dampK(this.tilt.x, tx, 6, dt); this.tilt.y = dampK(this.tilt.y, tz, 6, dt);
    // muelle de aplastamiento (impactos) bien amortiguado: sin temblores
    this.sqV += (-60 * this.sq - 9 * this.sqV) * dt; this.sq += this.sqV * dt;
    const sq = clamp(this.sq, -0.28, 0.2);
    const wob = 0.012 * Math.sin(this.t * 13) * Math.min(1, sp / 8); // pequeña vibración natural de la roca al rodar rápido
    this.grp.scale.set(R * (1 - sq * 0.6), R * (1 + sq + wob), R * (1 - sq * 0.6));
    this.grp.rotation.set(this.tilt.x, 0, this.tilt.y);
    // BACHES: al pasar por irregularidades del terreno (cambio brusco de pendiente) la roca vibra un poco y suelta polvo
    const gyN = terrainH(p.pos.x, p.pos.z);
    if (p.grounded && this.gPrev !== null && dist > 1e-3) {
      const sl = (gyN - this.gPrev) / dist, dsl = Math.abs(sl - this.slPrev);
      if (dsl > 0.18 && sp > 2) {
        this.impact(Math.min(0.3, dsl * 0.5));
        if (Math.random() < 0.6) this.g.fx.dustPuff(p.pos.x, p.pos.y + 0.06, p.pos.z, 0.5);
        
      }
      this.slPrev = sl;
    }
    this.gPrev = gyN;
    if (this.geoda) {
      // QUIETA: la energía late dentro y la corteza vibra muy poco
      const quieta = p.grounded ? clamp(1 - sp / 1.5, 0, 1) : 0;
      this.rock.quaternion.copy(this.roll);
      if (quieta > 0) this.rock.quaternion.multiply(_qv.setFromAxisAngle(_ev.set(Math.sin(this.t * 7.3), Math.sin(this.t * 5.1), Math.cos(this.t * 8.7)).normalize(), 0.016 * quieta * Math.sin(this.t * 31)));
      this.geoda.pulso(this.t, 0.85 + 0.35 * quieta + Math.max(0, this.sqV * -0.12));
      // apoya en su punto más bajo real: ni se hunde ni flota; el vaivén de la silueta le da peso
      const alto = this.geoda.apoyo(this.rock.quaternion, this.grp.scale, this.grp.rotation);
      this.altoS = this.altoS === undefined || alto > this.altoS ? alto : dampK(this.altoS, alto, 18, dt);
      this.grp.position.set(p.pos.x, p.pos.y + this.altoS, p.pos.z);
      // CAMBIO DE DIRECCIÓN BRUSCO: derrapa, se sacude y despide grava hacia fuera
      this.giroT -= dt;
      if (sp > 3) {
        const d = Math.atan2(mx, mz);
        if (this.dirPrev !== null && this.giroT <= 0 && Math.abs(Math.atan2(Math.sin(d - this.dirPrev), Math.cos(d - this.dirPrev))) > 0.3 && p.grounded) {
          this.giroT = 0.35; this.impact(0.25, 0.06); this.sfx('roll');
          for (let i = 0; i < 5; i++) this.g.fx.dustPuff(p.pos.x + rnd(-R, R), p.pos.y + 0.1, p.pos.z + rnd(-R, R), 1);
        }
        this.dirPrev = d;
      }
      // destellos minerales en las cavidades (la geoda es maciza: no se le desprende nada)
      if (Math.random() < 0.22) {
        const h = this.geoda.huecos[Math.floor(Math.random() * this.geoda.huecos.length)];
        _ev.copy(h.d).applyQuaternion(this.rock.quaternion).multiply(this.grp.scale).applyEuler(this.grp.rotation);
        if (_ev.y > -0.3 * R) this.g.fx.sparkle(p.pos.x + _ev.x, this.grp.position.y + _ev.y, p.pos.z + _ev.z, Math.random() < 0.5 ? 0xffb030 : 0xffe0a0, 0.5);
      }
    } else this.grp.position.set(p.pos.x, p.pos.y + R * (1 + sq), p.pos.z);
    this.updBlob(R, 1);
    // ATERRIZAJE: tras un salto o una caída, golpe proporcional a la velocidad de caída (fragmentos y polvo)
    if (!p.grounded) this.airVy = Math.min(this.airVy, p.vy);
    if (p.grounded && !this.wasGround) {
      const f = clamp(-this.airVy / 14, 0.15, 1);
      this.impact(f, 0.05 + 0.18 * f);
      this.choque(p.pos.x, p.pos.y, p.pos.z, f);
      this.sfx('roll');
      this.airVy = 0;
    }
    this.wasGround = p.grounded;
    if (p.grounded && sp > 3) {
      const ux = mx / (dist || 1), uz = mz / (dist || 1);
      // polvo que levanta detrás (menos en línea recta, más al girar o frenar en seco)
      const lat = Math.min(1, Math.hypot(ax2, az2) / 40);
      if (Math.random() < 0.3 + 0.5 * lat) this.g.fx.dustPuff(p.pos.x - ux * R, p.pos.y + 0.08, p.pos.z - uz * R, 0.8 + 0.6 * lat);
      
      this.rollSnd -= dt;
      if (this.rollSnd <= 0) { this.rollSnd = 0.45; this.sfx('roll'); this.shake(d.shake * 0.5); }
    }
    // arrolla a los enemigos
    for (const [t, c] of this.hitCd) this.hitCd.set(t, c - dt);
    for (const t of this.combat.inCircle(p.pos.x, p.pos.z, R + 0.2)) {
      if ((this.hitCd.get(t) || 0) > 0 || sp < 2) continue;
      this.hitCd.set(t, d.hitEvery);
      this.hit(t, d.hitDamage);
      this.combat.push(t, p.vx || 0.1, p.vz, d.hitForce);
      this.impact(0.35, 0.2); this.sfx('stick');
      this.choque(t.pos.x, t.pos.y + 0.4, t.pos.z, 0.7);
    }
  }
  exitRoll() {
    this.p.moveMul = 1;
  }
  // golpe contra el suelo o un enemigo: solo polvo en corona (la geoda no pierde trozos)
  choque(x, y, z, f) {
    const R = this.ballR();
    for (let i = 0; i < 6 + Math.round(8 * f); i++) { const a = rnd(0, TAU), r = R * rnd(0.6, 1.5); this.g.fx.dustPuff(x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r, 0.7 + f); }
  }
  // RECUPERAR SU FORMA: la roca se abre en fragmentos y Jaglion se despliega con un pequeño rebote (seguimiento)
  enterRecover() {
    const p = this.p, R = this.ballR();
    this.sfx('crack');
    this.shake(0.14);
    
    for (let i = 0; i < 5; i++) this.g.fx.dustPuff(p.pos.x + rnd(-R, R), p.pos.y + 0.1, p.pos.z + rnd(-R, R), 0.9);
    this.choque(p.pos.x, p.pos.y, p.pos.z, 0.8);
  }
  tickRecover(dt, k) {
    const pose = this.pose, p = this.p, R = this.ballR();
    const open = easeOutBack(clamp(k / 0.7, 0, 1), 1.3); // se despliega y se pasa un poco (rebote)
    pose.hidden = k < 0.12;
    this.tuck = clamp(1 - open, 0, 1);
    pose.sy = lerp(0.6, 1, open);
    pose.sc = lerp(0.78, 1, clamp(open, 0, 1));
    if (this.U) { this.U.uFeet.value = p.pos.y; this.U.uRise.value = 1.1 * (1 - easeInOut(clamp((k - 0.15) / 0.75, 0, 1))); this.U.uGlow.value = 0; }
    pose.rx = 0.6 * (1 - easeInOut(clamp(k / 0.8, 0, 1)));
    const s = R * Math.max(0.0001, 1 - easeInOut(clamp(k / 0.35, 0, 1)));
    this.grp.scale.setScalar(s);
    this.grp.position.set(p.pos.x, p.pos.y + R, p.pos.z);
    this.updBlob(R, 1 - k);
  }
  get canRecast() { return this.stageName === 'rodar'; }
  recast() { this.endStage(); return true; }
  dispose() { this.p.moveMul = 1; if (this._pg && !this.geoda) this._pg.dispose(); this._pg = null; super.dispose(); }
}


/* ====================================================================== */
/*  JAGLION — GIGANTE DE ROCA (botón ESCUDO)                               */
/*  Es SU MISMO MODELO (malla, esqueleto, cabeza, melena, orejas y cola)   */
/*  que crece ×1,75 y se convierte en piedra: la roca sube de los pies a   */
/*  la cabeza conservando sus rasgos (la piedra toma las luces y sombras   */
/*  de su pelaje y su traje), con placas de roca integradas en los brazos, */
/*  grietas finas y un brillo interior muy suave. El colisionador y la     */
/*  cámara crecen con él; al terminar recupera su tamaño sin saltos.       */
/* ====================================================================== */
const STONE_VS = `
  vec4 gwp = modelMatrix * vec4(transformed, 1.0);
  vGWY = gwp.y;
  vGOP = position * uNS;
`;
const STONE_FS_HEAD = `
  uniform float uRise; uniform float uAmt; uniform float uFeet; uniform float uHt; uniform float uGlow;
  varying float vGWY; varying vec3 vGOP;
  float gHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float gNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(gHash(i), gHash(i + vec3(1,0,0)), f.x), mix(gHash(i + vec3(0,1,0)), gHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(gHash(i + vec3(0,0,1)), gHash(i + vec3(1,0,1)), f.x), mix(gHash(i + vec3(0,1,1)), gHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
export function petrifyMaterial(src, U, ns) {
  const m = src.clone();
  m.userData.own = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uNS: { value: ns } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uNS; varying float vGWY; varying vec3 vGOP;')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + STONE_VS);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + STONE_FS_HEAD)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gH = clamp((vGWY - uFeet) / uHt, 0.0, 1.2);
        float gStone = (1.0 - smoothstep(uRise - 0.07, uRise, gH)) * uAmt;       // frente de roca que sube de los pies a la cabeza
        float gN = gNoise(vGOP * 3.0) * 0.6 + gNoise(vGOP * 9.0) * 0.4;
        float gLum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));               // conserva los rasgos (claros y oscuros de su diseño)
        vec3 gRock = mix(vec3(0.36, 0.31, 0.26), vec3(0.58, 0.52, 0.44), gN);    // piedra natural con variaciones de color
        gRock = mix(gRock, vec3(0.3, 0.32, 0.33), smoothstep(0.62, 0.8, gNoise(vGOP * 1.7))); // vetas minerales grises
        vec3 gStoneCol = gRock * (0.45 + 1.15 * gLum);
        float gCr = 1.0 - smoothstep(0.0, 0.035, abs(gNoise(vGOP * 4.5 + 7.0) - 0.5));  // grietas pequeñas y controladas
        gStoneCol *= 1.0 - 0.45 * gCr;
        float gEdge = smoothstep(uRise - 0.07, uRise - 0.02, gH) * (1.0 - smoothstep(uRise - 0.02, uRise, gH)) * uAmt;
        diffuseColor.rgb = mix(diffuseColor.rgb, gStoneCol, gStone) + vec3(0.25, 0.18, 0.1) * gEdge;
        float gGlowK = gCr * gStone * uGlow;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance = mix(totalEmissiveRadiance, totalEmissiveRadiance * 0.25, gStone) + vec3(1.0, 0.42, 0.08) * gGlowK * 0.55;`);
    if (!/roughnessmap_fragment/.test(sh.fragmentShader)) return;
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.92, gStone);');
  };
  m.customProgramCacheKey = () => 'petrify-' + (src.customProgramCacheKey ? src.customProgramCacheKey() : src.type);
  return m;
}

const damp1 = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export class GiantSkill extends Skill {
  begin() {
    if (!this.p.model || !this.p.model.root) return false;
    this.start();
    return true;
  }
  build() {
    const d = this.def;
    return [
      { name: 'transformacion', dur: d.prep, enter: this.enterGrow, tick: this.tickGrow },
      { name: 'gigante', dur: d.exec, enter: this.enterGiant, tick: this.tickGiant },
      { name: 'recuperar-tamano', dur: d.recover, enter: this.enterShrink, tick: this.tickShrink },
    ];
  }
  enterGrow() {
    const p = this.p, d = this.def;
    this.H0 = p.H; this.R0 = p.R; this.cam0 = { ...p.cam };
    this.chase0 = { dist: this.g.chase.distTarget, aim: this.g.chase.aim };
    this.sc = 1; this.stoneRise = 0;
    // materiales petrificables (clones: el modelo original no se toca y se restaura al terminar)
    this.U = { uRise: { value: 0 }, uAmt: { value: 1 }, uFeet: { value: p.pos.y }, uHt: { value: p.H }, uGlow: { value: 0 } };
    this.swaps = [];
    const cache = new Map();
    p.model.root.traverse((o) => {
      if (!o.isMesh || !o.material || o.userData.weapon || (o.parent && o.parent.userData && o.parent.userData.weapon)) return;
      if (!o.isSkinnedMesh && !o.userData.body) return; // solo el cuerpo del héroe (no armas ni efectos)
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const sz = o.geometry.boundingBox.getSize(new THREE.Vector3()), ns = 6 / Math.max(0.05, Math.max(sz.x, sz.y, sz.z));
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const out = mats.map((m) => { const key = m.uuid + ns.toFixed(2); if (!cache.has(key)) cache.set(key, petrifyMaterial(m, this.U, ns)); return cache.get(key); });
      this.swaps.push({ o, mat: o.material });
      o.material = Array.isArray(o.material) ? out : out[0];
    });
    this.newMats = [...cache.values()];
    // placas de roca integradas en los brazos (las mismas de Jaglion, pegadas a sus huesos; crecen con él)
    this.armor = ObsidianSkill.prototype.buildArmor.call(this);
    this.stanceK = 0; this.punchK = 0; this.giantK = 0;
    this.setBones((B, dt, t, fx) => this.giantBones(B, fx, t));
    this.stepAcc = 0; this.hitCd = new Map();
    this.sfx('rumble');
  }
  // postura: firme y baja al empezar; de gigante, hombros adelantados y brazos algo abiertos y pesados
  giantBones(B, fx, t) {
    const e = this.stanceK || 0, gk = this.giantK || 0, pu = this.punchK || 0, br = Math.sin(t * 1.6) * 0.04 * gk; // respiración pesada
    for (const S of ['L', 'R']) {
      const sg = S === 'L' ? 1 : -1;
      fx.rot(B[`upper_arm_${S}`], 1, 0, 0, -0.55 * e - 0.15 * gk - 1.1 * pu + br);
      fx.rot(B[`upper_arm_${S}`], 0, 0, 1, sg * 0.22 * gk);
      fx.rot(B[`forearm_${S}`], 1, 0, 0, -0.9 * e - 0.35 * gk + 0.7 * pu);
      fx.rot(B[`thigh_${S}`], 1, 0, 0, -0.3 * e);
      fx.rot(B[`shin_${S}`], 1, 0, 0, 0.45 * e);
    }
    fx.rot(B.spine || B.spine_1, 1, 0, 0, 0.1 * e + 0.08 * gk + 0.22 * pu - br * 0.5);
    fx.rot(B.neck || B.head, 1, 0, 0, -0.12 * gk); // levanta la cabeza: pose imponente
    // PUÑETAZO DE PIEDRA: carga (brazo atrás y codo doblado, tronco girado) → golpe (brazo extendido al frente,
    // tronco que acompaña) → recupera la guardia. El otro brazo se queda en guardia delante de la cara.
    const P = this.punch;
    if (P) {
      const S = P.arm, sg = S === 'L' ? 1 : -1, O = S === 'L' ? 'R' : 'L';
      const w = P.wind, x = P.ext;                          // 0…1 carga y 0…1 extensión
      fx.rot(B[`upper_arm_${S}`], 1, 0, 0, 0.35 * w - 1.45 * x);
      fx.rot(B[`upper_arm_${S}`], 0, 0, 1, sg * (0.25 * w - 0.15 * x));
      fx.rot(B[`forearm_${S}`], 1, 0, 0, -1.4 * w * (1 - x) - 0.15 * x);
      fx.rot(B[`upper_arm_${O}`], 1, 0, 0, -0.7 * (w + x) * 0.6);   // guardia del otro brazo
      fx.rot(B[`forearm_${O}`], 1, 0, 0, -1.3 * (w + x) * 0.6);
      fx.rot(B.spine || B.spine_1, 0, 1, 0, sg * (0.38 * w - 0.5 * x)); // el tronco gira: el golpe sale de la cadera
      fx.rot(B.spine || B.spine_1, 1, 0, 0, 0.15 * x);
    }
  }
  /* ---------- PUÑETAZOS EN FORMA DE GIGANTE (botón ARMA o volver a pulsar el del Gigante) ---------- */
  get canPunch() { return this.stageName === 'gigante'; }
  get canRecast() { return this.canPunch; }
  recast() { return this.punchCmd(); }
  punchCmd() {
    if (!this.canPunch) return false;
    if (this.punch) { this.punchQueued = true; return true; } // encadena el siguiente con el otro puño
    this.startPunch();
    return true;
  }
  startPunch() {
    const d = this.def;
    this.punchArm = this.punchArm === 'L' ? 'R' : 'L';
    this.punch = { arm: this.punchArm, t: 0, wind: 0, ext: 0, hit: false, windT: d.punchWind, strikeT: d.punchStrike, backT: d.punchBack };
    this.sfx('roll');
  }
  tickPunch(dt) {
    const P = this.punch; if (!P) return;
    P.t += dt;
    const a = P.windT, b = a + P.strikeT, c = b + P.backT;
    if (P.t < a) { const k = P.t / a; P.wind = k * k * (3 - 2 * k); P.ext = 0; }
    else if (P.t < b) { const k = (P.t - a) / P.strikeT; P.wind = 1 - k; P.ext = 1 - Math.pow(1 - k, 3); this.pose.rx += 0.08 * P.ext; if (!P.hit && k > 0.45) this.punchHit(P); }
    else if (P.t < c) { const k = (P.t - b) / P.backT; P.ext = 1 - k * k * (3 - 2 * k); P.wind = 0; }
    else { this.punch = null; if (this.punchQueued && this.canPunch) { this.punchQueued = false; this.startPunch(); } return; }
    // pequeño paso hacia delante con el golpe (todo el peso del gigante va en el puño)
    if (P.t >= a && P.t < b) { const f = this.fwd; this.p.vx += f.x * 22 * dt; this.p.vz += f.z * 22 * dt; }
    this.pose.spin += (P.arm === 'L' ? 1 : -1) * (0.18 * P.wind - 0.22 * P.ext);
  }
  // IMPACTO sincronizado con la extensión del brazo: daño real, empuje, fragmentos de piedra, polvo y temblor
  punchHit(P) {
    P.hit = true;
    const d = this.def, p = this.p, f = this.fwd, sc = this.sc || d.scale;
    const fist = boneWorld(this, `hand_${P.arm}`) || V(p.pos.x + f.x * 1.6 * sc, p.pos.y + p.H * 0.55, p.pos.z + f.z * 1.6 * sc);
    const reach = d.punchReach * sc;
    const hits = this.combat.inCone(p.pos.x, p.pos.z, p.facing, 40 * DEG, reach);
    for (const t of hits) {
      this.combat.damage(t, d.punchDamage); // los puñetazos son un arma: no entran en la tabla del escudo
      this.combat.push(t, f.x, f.z, d.punchForce);
      this.vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.3, r1: 2.2, dur: 0.35, color: 0xc8a878, opacity: 0.6, additive: false });
    }
    const n = hits.length ? 14 : 6;
    for (let i = 0; i < n; i++) this.g.fx.rock(fist.x, fist.y, fist.z);
    for (let i = 0; i < (hits.length ? 6 : 2); i++) this.g.fx.dustPuff(fist.x + (Math.random() - 0.5) * 0.8, fist.y, fist.z + (Math.random() - 0.5) * 0.8, 1.2);
    this.vfx.orb(fist.clone(), { r: 0.35, color: 0xffe0b0, opacity: 0.8, life: 0.12, grow: 2.2 });
    this.shake(hits.length ? 0.32 : 0.12);
    this.sfx(hits.length ? 'boom' : 'crack');
    if (hits.length) { this.g.slowT = Math.max(this.g.slowT || 0, 0.07); this.g.chase.fovKick = Math.max(this.g.chase.fovKick, 3); }
  }
  // tamaño actual: escala del modelo, colisionador, velocidad de la animación y cámara
  setScale(s) {
    const p = this.p, d = this.def;
    this.sc = s;
    this.pose.sc = s;
    p.H = this.H0 * s;
    p.R = this.R0 * (1 + (s - 1) * 0.8);
    p.animMul = 1 / s; // zancadas largas y pesadas (el ciclo de pasos se ralentiza con el tamaño: sin patinar)
    const ch = this.g.chase;
    ch.distTarget = this.chase0.dist * (1 + 0.62 * (s - 1));
    ch.aim = this.chase0.aim * (1 + 0.85 * (s - 1));
    this.U.uHt.value = p.H;
    this.U.uFeet.value = p.pos.y;
    void d;
  }
  tickGrow(dt, k) {
    const pose = this.pose, d = this.def, fx = this.g.fx, p = this.p;
    // FASE 1 (0–25 %): posición firme, baja el centro de gravedad
    this.stanceK = easeInOut(clamp(k / 0.25, 0, 1)) * (1 - 0.6 * easeInOut(clamp((k - 0.75) / 0.25, 0, 1)));
    pose.sy = 1 - 0.07 * this.stanceK; pose.rx = 0.1 * this.stanceK;
    // FASE 2 (10–95 %): la roca cubre su cuerpo siguiendo su anatomía, de los pies a la cabeza (FASE 4: la cabeza al final)
    this.U.uRise.value = 1.08 * easeInOut(clamp((k - 0.1) / 0.85, 0, 1));
    this.U.uGlow.value = 0.6 * clamp((k - 0.4) / 0.6, 0, 1);
    // FASE 3 (30–90 %): crece progresivamente (curva suave, sin saltos de escala)
    this.setScale(1 + (d.scale - 1) * easeInOut(clamp((k - 0.3) / 0.6, 0, 1)));
    // las placas de roca brotan en los brazos
    const a = clamp((k - 0.25) / 0.6, 0, 1);
    for (const q of this.armor) {
      const g = clamp((a - q.at) / 0.14, 0, 1), e = g < 1 ? 1 + 0.25 * Math.sin(g * Math.PI) : 1;
      q.m.scale.copy(q.s).multiplyScalar(Math.max(0.0001, g * e));
      if (g > 0 && !q.on) q.on = true;
    }
    this.shake(0.03 + 0.05 * k);
    this.stoneWeapon(); // el arma se vuelve piedra con el mismo frente de roca que el cuerpo
    void fx; void p;
  }
  // ARMA DE PIEDRA: las piezas sólidas del arma usan el mismo material petrificado (mismo frente de roca, que sube
  // de los pies a la cabeza y baja al terminar); los brillos de energía del arma se apagan mientras es de piedra.
  // Se revisa en cada fotograma por si el arma se saca durante la transformación. Al terminar, todo vuelve a su material.
  stoneWeapon() {
    const W = this.g.weapons, inst = W && W.inst && this.p.model ? W.inst.get(this.p.model) : null;
    this.wSwaps = this.wSwaps || new Map(); this.wGlow = this.wGlow || new Map();
    if (inst) for (const pt of inst.parts) pt.w.group.traverse((o) => { // en la mano o guardada a la espalda
      if (this.wSwaps.has(o) || this.wGlow.has(o) || o.userData.stoneSkip) return;
      const m = o.material;
      if (o.isMesh && m && !Array.isArray(m) && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && !m.transparent) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const sz = o.geometry.boundingBox.getSize(new THREE.Vector3()), ns = 6 / Math.max(0.05, Math.max(sz.x, sz.y, sz.z));
        const pm = petrifyMaterial(m, this.U, ns);
        this.wSwaps.set(o, m); o.material = pm; this.newMats.push(pm);
      } else if (o.isMesh || o.isSprite || o.isLine || o.isPoints) this.wGlow.set(o, o.visible);
    });
    // brillo del arma: se apaga cuando la piedra lo alcanza (frente por encima de la mitad del cuerpo)
    const off = this.U.uRise.value > 0.55;
    if (W) W.stoneHide = off;
    for (const [o, vis] of this.wGlow) o.visible = off ? false : vis;
  }
  restoreWeapon() {
    if (this.g.weapons) this.g.weapons.stoneHide = false;
    if (this.wSwaps) { for (const [o, m] of this.wSwaps) o.material = m; this.wSwaps.clear(); }
    if (this.wGlow) { for (const [o, vis] of this.wGlow) o.visible = vis; this.wGlow.clear(); }
  }
  // FASE 5: recupera el equilibrio, levanta la cabeza y da un pisotón que hace temblar el suelo
  enterGiant() {
    const p = this.p, d = this.def;
    this.U.uRise.value = 1.1;
    this.sfx('boom'); this.shake(0.4); // (sin polvo ni tierra: solo la roca sólida de su cuerpo)
    for (const t of this.combat.inCircle(p.pos.x, p.pos.z, d.slamRadius)) {
      this.hit(t, d.slamDamage * 0.5);
      const { dx, dz } = this.awayFrom(t, p.pos.x, p.pos.z);
      this.combat.push(t, dx, dz, d.slamForce * 0.6);
    }
    p.speedBuff = d.speedMul;
  }
  tickGiant(dt, k) {
    const pose = this.pose, d = this.def, p = this.p, fx = this.g.fx;
    this.stanceK = damp1(this.stanceK, 0, 4, dt);
    this.giantK = Math.min(1, this.giantK + dt * 2.5);
    this.setScale(d.scale);
    this.stoneWeapon();
    this.U.uGlow.value = 0.55 + 0.15 * Math.sin(this.t * 2.2);
    // idle: respiración pesada (el pecho sube y baja un poco)
    const hs = Math.hypot(p.vx, p.vz);
    pose.sy = 1 + 0.012 * Math.sin(this.t * 1.6) * (hs < 0.5 ? 1 : 0.3);
    // GIRAR CON INERCIA: el cuerpo se inclina un poco hacia el lado del giro
    const turn = angDiff(p.facing, this.lastFacing ?? p.facing) / Math.max(dt, 1e-3);
    this.lastFacing = p.facing;
    this.lean = damp1(this.lean || 0, clamp(-turn * 0.03, -0.1, 0.1), 5, dt);
    pose.rz = this.lean;
    // reacción al recibir un golpe (el escudo lo para, pero la masa se balancea)
    if (p.blockT > 0) { pose.rx = -0.06 * Math.sin((p.blockT / 0.35) * Math.PI); this.shake(0.08); }
    // PASOS CONTUNDENTES: cada zancada (más larga con el tamaño) hace temblar el suelo y levanta polvo
    if (p.grounded && hs > 0.6) {
      this.stepAcc += hs * dt;
      const stride = 1.15 * d.scale;
      if (this.stepAcc > stride) {
        this.stepAcc -= stride;
        this.side = -(this.side || 1);
        const fx_ = Math.cos(p.facing) * 0.35 * this.side, fz_ = -Math.sin(p.facing) * 0.35 * this.side;
        this.shake(d.stepShake); this.sfx('land'); // pasos pesados: tiembla la cámara, sin polvo ni tierra
        void fx_; void fz_;
      }
    }
    // los enemigos que choca salen despedidos (pequeño daño)
    for (const [t, c] of this.hitCd) this.hitCd.set(t, c - dt);
    for (const t of this.combat.inCircle(p.pos.x, p.pos.z, p.R + 0.8)) {
      if ((this.hitCd.get(t) || 0) > 0) continue;
      this.hitCd.set(t, 0.7);
      this.hit(t, d.bodyDamage);
      const { dx, dz } = this.awayFrom(t, p.pos.x, p.pos.z);
      this.combat.push(t, dx, dz, d.bodyPush);
      this.vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.3, r1: 1.8, dur: 0.3, color: 0xc8a878, opacity: 0.5 });
    }
    this.tickPunch(dt);
    // ATAQUE FINAL: preparación (levanta los puños) y golpe pesado al suelo justo antes de volver a su tamaño
    const wind = clamp((k - 0.72) / 0.2, 0, 1), down = clamp((k - 0.92) / 0.08, 0, 1);
    this.punchK = easeInOut(wind) * (1 - easeInOut(down)) - 0.25 * easeInOut(down);
    if (down > 0 && !this.slammed) {
      this.slammed = true;
      this.sfx('boom'); this.shake(0.5); // golpe al suelo: sin grietas, rocas ni polvo levantándose
      for (const t of this.combat.inCircle(p.pos.x, p.pos.z, d.slamRadius)) {
        this.hit(t, d.slamDamage);
        const { dx, dz } = this.awayFrom(t, p.pos.x, p.pos.z);
        this.combat.push(t, dx, dz, d.slamForce);
      }
    }
  }
  enterShrink() {
    this.p.speedBuff = 1;
    this.sfx('crack');
  }
  // RECUPERACIÓN: vuelve a su tamaño poco a poco y la piedra se retira de la cabeza a los pies
  tickShrink(dt, k) {
    const d = this.def, p = this.p;
    this.punchK = damp1(this.punchK, 0, 8, dt);
    this.giantK = 1 - easeInOut(k);
    this.setScale(1 + (d.scale - 1) * (1 - easeInOut(k)));
    this.U.uRise.value = 1.1 * (1 - easeInOut(k));
    this.U.uGlow.value = 0.5 * (1 - k);
    for (const q of this.armor || []) q.m.scale.copy(q.s).multiplyScalar(Math.max(0.0001, 1 - easeInOut(Math.min(1, k * 1.4)))); // las placas se recogen
    this.stoneWeapon();
    void p;
  }
  cleanup() {
    const p = this.p;
    if (this.swaps) { for (const s of this.swaps) s.o.material = s.mat; this.swaps = null; }
    this.restoreWeapon(); // el arma recupera su material y sus brillos
    if (this.newMats) { for (const m of this.newMats) m.dispose(); this.newMats = null; }
    if (this.armor) for (const q of this.armor) if (q.m.parent) q.m.parent.remove(q.m);
    if (this.H0) { p.H = this.H0; p.R = this.R0; }
    p.animMul = 1; p.speedBuff = 1;
    if (this.chase0) { this.g.chase.distTarget = this.chase0.dist; this.g.chase.aim = this.chase0.aim; }
  }
}

/* ====================================================================== */
/*  JAGLION — OBSIDIANA: AVALANCHA DE ROCA                                 */
/* ====================================================================== */
export class ObsidianSkill extends Skill {
  begin() {
    const p = this.p, d = this.def;
    const tgt = this.combat.aimTarget(p.pos.x, p.pos.z, p.facing, 40 * DEG, d.length);
    if (tgt) this.face(tgt.pos.x, tgt.pos.z);
    this.dir = this.fwd;
    this.o = V(p.pos.x - this.dir.x * 1.5, 0, p.pos.z - this.dir.z * 1.5);
    this.start();
    return true;
  }
  build() {
    const d = this.def, pose = this.pose;
    return [
      { name: 'invocar', dur: d.prep, enter: this.enterCall, tick: this.tickCall },
      { name: 'puno', dur: d.fistT || 0.3, enter: this.enterFist, tick: this.tickFist },
      { name: 'avalancha', dur: d.exec, enter: this.enterRun, tick: this.tickRun },
      { name: 'recuperacion', dur: d.recover, enter: () => { this.tkEnd(); this.lock(false); this.finale(); this.shatter(); this.crumbleArmor(); }, tick: (dt, k) => { const u = d.prep + (d.fistT || 0.3) + d.exec; this.heroPose(u + k * d.recover); } },
    ];
  }
  /* ---------- TELEQUINESIS DE OBSIDIANA: el aspecto está en obsidiana_tk.js (fragmentos que brotan, quedan
     suspendidos, apuntan y salen disparados con la mente) ---------- */
  tkCrear() {
    this.tk = new ObsidianaTK(this, ease);
    this.track(this.tk);
    this.tkLuz = new THREE.PointLight(0x9a5aff, 0, 14, 1.7); this.prop(this.tkLuz);
  }
  tkCentro() { const p = this.p; return V(p.pos.x, p.pos.y + p.H * 0.5, p.pos.z); }
  tkMover(dt, T) {
    if (this.tk) this.tk.update(dt, T);
    if (this.tkLuz) { const c = this.tkCentro(); this.tkLuz.position.set(c.x, c.y + 1.2, c.z); this.tkLuz.intensity = 4 * clamp(T / 0.25, 0, 1) * clamp(1.6 - T * 0.6, 0.2, 1); }
  }
  enterFist() {
    const c = this.tkCentro();
    this.vfx.ring(c.x, null, c.z, { r0: 4.2, r1: 0.6, dur: 0.3, color: 0x8a4aff, opacity: 0.7 }); // la energía se recoge hacia él
    this.sfx('crack');
  }
  tickFist(dt) {
    this.heroPose(this.def.prep + this.t);
    this.tkMover(dt, this.def.prep + this.t);
  }
  tkEnd() { if (this.tk) this.tk.kill(); this.tk = null; if (this.tkLuz) this.tkLuz.intensity = 0; }
  // 1) POSTURA DE COMBATE: se agacha, adelanta el cuerpo y sube los puños en guardia
  // 2) Mientras tanto los brazos se recubren de enormes placas de roca (del hombro al puño)
  // 3) Cuando la armadura está completa, golpea el suelo y brotan las estalactitas
  enterCall() {
    this.lock(true);
    this.sfx('rumble');
    this.shake(0.15);
    const d = this.def;
    this.hk = null;
    this.tkCrear();
    ui.banner('find', '🖤 Telequinesis de Obsidiana', 'Jaglion levanta la obsidiana con la mente…');
    this.strip = this.track(this.vfx.telegraph('strip', { x: this.o.x, z: this.o.z, x2: this.o.x + this.dir.x * d.length, z2: this.o.z + this.dir.z * d.length, width: d.width, color: 0x6a40a0, opacity: 0.3 }));
    this.armor = this.buildArmor();
    this.setBones((B, dt, t, fx) => this.stanceBones(B, fx));
  }
  tickCall(dt, k) {
    const pose = this.pose;
    this.tkMover(dt, this.t);
    this.heroPose(this.t);
    this.strip.setProgress(k);
    this.shake(0.03 + 0.06 * k);
    // GRIETAS LUMINOSAS violetas y negras que se abren por el terreno ANTES de la erupción, avanzando por el recorrido, con polvo y piedrecillas que tiemblan
    { const d2 = this.def, ux = this.dir.x, uz = this.dir.z, reach = d2.length * 0.8 * k; this.crackAt = this.crackAt ?? 0;
      while (this.crackAt < reach) {
        const r = this.crackAt, s = rnd(-0.4, 0.4) * d2.width, x = this.o.x + ux * r - uz * s, z = this.o.z + uz * r + ux * s;
        this.track(this.v2.crack(x, z, rnd(1.4, 2.6), Math.atan2(ux, uz) + rnd(-0.6, 0.6), { life: d2.prep + d2.exec + d2.recover + 0.3, width: 0.12, color: Math.random() < 0.7 ? 0x9a5aff : 0x2a0a50 }));
        this.g.fx.spark.emit(x, terrainH(x, z) + 0.1, z, rnd(-0.3, 0.3), rnd(1, 2.4), rnd(-0.3, 0.3), rnd(0.5, 0.9), 0.05, 0.01, 0xc8a0ff, 0x4a1a9a, 0.9, 0, -2, 1);
        this.crackAt += rnd(0.8, 1.4);
      }
      if (Math.random() < 0.5) { const r = rnd(0, reach + 1), s = rnd(-0.5, 0.5) * d2.width, x = this.o.x + ux * r - uz * s, z = this.o.z + uz * r + ux * s; this.g.fx.rock(x, terrainH(x, z) + 0.1, z); }
      if (this.p.model) pose.dy += 0.008 * Math.sin(this.t * 38) * k;   // concentra energía: el cuerpo vibra con la fuerza acumulada
    }
    // las placas de roca van cubriendo los brazos, del hombro al puño
    const fx = this.g.fx, a = clamp((k - 0.2) / 0.7, 0, 1);
    for (const q of this.armor) {
      const g = clamp((a - q.at) / 0.14, 0, 1), e = g < 1 ? 1 + 0.25 * Math.sin(g * Math.PI) : 1; // crece con un pequeño rebote
      q.m.scale.copy(q.s).multiplyScalar(Math.max(0.0001, g * e));
      if (g > 0 && !q.on) { q.on = true; q.m.getWorldPosition(this._wp || (this._wp = new THREE.Vector3())); fx.dustPuff(this._wp.x, this._wp.y - 0.1, this._wp.z, 0.6); if (Math.random() < 0.5) fx.rock(this._wp.x, this._wp.y, this._wp.z); }
    }
    if (a > 0 && a < 1 && Math.random() < 0.35) this.sfx('roll');
    if (Math.random() < 0.4) { const s = rnd(-0.5, 0.5) * this.def.width; this.g.fx.rock(this.o.x - this.dir.z * s, terrainH(this.o.x, this.o.z) + 0.2, this.o.z + this.dir.x * s); }
  }
  /* POSE DE SUPERHÉROE (solo huesos e inclinación; tiempos, piedras y daño son los de siempre)
     preparación firme → carga con el brazo derecho atrás y el izquierdo al frente → lanzamiento con todo el torso → guardia → reposo.
     `T` = segundos desde que empieza el poder; el lanzamiento coincide con la salida de la obsidiana. */
  heroPose(T) {
    const d = this.def, sale = d.prep + (d.fistT || 0.3), fin = sale + d.exec + d.recover;
    const cero = { aR: 0, aRz: 0, eR: 0, aL: 0, aLz: 0, eL: 0, tR: 0, tL: 0, tz: 0, sR: 0, sL: 0, giro: 0, pecho: 0, cab: 0, cabx: 0, rx: 0, sy: 1, dy: 0 };
    const firme = { ...cero, aR: -0.15, aRz: 0.55, eR: -1.25, aL: -0.15, aLz: 0.55, eL: -1.25, tR: -0.3, tL: -0.3, tz: 0.2, sR: 0.5, sL: 0.5, pecho: -0.16, cabx: 0.06, sy: 0.98, dy: -0.06 };
    const carga = { ...cero, aR: 1.0, aRz: 1.45, eR: -0.95, aL: -1.55, aLz: 0.12, eL: -0.15, tR: 0.22, tL: -0.62, tz: 0.2, sR: 0.55, sL: 0.75, giro: -0.6, pecho: -0.14, cab: 0.45, rx: -0.08, sy: 0.97, dy: -0.09 };
    const lanza = { ...cero, aR: -1.75, aRz: 0.08, eR: -0.08, aL: 0.75, aLz: 0.6, eL: -1.2, tR: 0.45, tL: -0.82, tz: 0.14, sR: 0.3, sL: 0.85, giro: 0.5, pecho: 0.22, cab: -0.35, cabx: -0.18, rx: 0.24, sy: 0.96, dy: -0.11 };
    const guardia = { ...cero, aR: -1.0, aRz: 0.25, eR: -0.7, aL: -0.45, aLz: 0.4, eL: -1.2, tR: -0.1, tL: -0.45, tz: 0.16, sR: 0.45, sL: 0.55, giro: 0.14, pecho: 0.08, cab: -0.1, rx: 0.12, sy: 0.98, dy: -0.06 };
    const claves = [[0, cero], [d.prep * 0.85, firme], [sale - 0.08, carga], [sale + 0.14, lanza], [sale + 0.75, lanza], [sale + 1.35, guardia], [fin - d.recover, guardia], [fin, cero]];
    let i = 0;
    while (i < claves.length - 2 && T > claves[i + 1][0]) i++;
    const [t0, A] = claves[i], [t1, B] = claves[i + 1];
    let u = clamp((T - t0) / Math.max(1e-3, t1 - t0), 0, 1);
    if (B === lanza && A === carga) u = 1 - Math.pow(1 - u, 3) + Math.sin(u * Math.PI) * 0.08; // latigazo: arranca fuerte y rebasa un poco
    else u = u * u * (3 - 2 * u);
    const P = this.hk || (this.hk = {});
    for (const n in cero) P[n] = A[n] + (B[n] - A[n]) * u;
    this.pose.rx = P.rx; this.pose.sy = P.sy; this.pose.dy = P.dy;
  }
  stanceBones(B, fx) {
    const P = this.hk;
    if (!P) return;
    const col = B.spine || B.spine_1, pecho = B.chest || B.spine_2 || B.spine_3;
    fx.rot(col, 0, 1, 0, P.giro * (pecho ? 0.55 : 1)); fx.rot(pecho, 0, 1, 0, P.giro * 0.45);
    fx.rot(pecho || col, 1, 0, 0, P.pecho);
    fx.rot(B.head, 0, 1, 0, P.cab); fx.rot(B.head, 1, 0, 0, P.cabx);
    for (const [S, k] of [['L', 1], ['R', -1]]) {
      fx.rot(B[`upper_arm_${S}`], 1, 0, 0, P['a' + S]); fx.rot(B[`upper_arm_${S}`], 0, 0, 1, k * P['a' + S + 'z']);
      fx.rot(B[`forearm_${S}`], 1, 0, 0, P['e' + S]);
      fx.rot(B[`thigh_${S}`], 1, 0, 0, P['t' + S]); fx.rot(B[`thigh_${S}`], 0, 0, 1, k * P.tz);
      fx.rot(B[`shin_${S}`], 1, 0, 0, P['s' + S]);
    }
  }
  // placas de roca pegadas a los huesos de los brazos (siguen cualquier animación) y un guantelete en cada puño
  buildArmor() {
    const B = this.p.model && this.p.model.bones, out = [];
    if (!B) return out;
    const H = this.p.H || 1.8;
    const mats = [0x6b5a48, 0x544638, 0x7a6a56].map((c) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0.02, flatShading: true }); m.userData.own = true; return m; });
    const geo = new THREE.DodecahedronGeometry(1, 0), geo2 = new THREE.IcosahedronGeometry(1, 0);
    const ws = new THREE.Vector3(), dir = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3();
    const segs = [['upper_arm', 'forearm', 3, 0.075, 0], ['forearm', 'hand', 4, 0.085, 0.4]];
    for (const S of ['L', 'R']) {
      for (const [bn, cn, n, sz, at0] of segs) {
        const b = B[`${bn}_${S}`], c = B[`${cn}_${S}`];
        if (!b || !c) continue;
        b.updateWorldMatrix(true, false); b.getWorldScale(ws);
        const inv = 1 / (ws.x || 1), len = c.position.length() || 0.1;
        dir.copy(c.position).normalize();
        up.set(0, 0, 1); if (Math.abs(dir.dot(up)) > 0.9) up.set(1, 0, 0);
        side.crossVectors(dir, up).normalize(); up.crossVectors(side, dir).normalize();
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          for (let j = 0; j < 3; j++) { // tres placas alrededor del brazo
            const a = j * 2.094 + i * 0.6, r = H * 0.05 * inv;
            const m = new THREE.Mesh(j === 1 ? geo2 : geo, mats[(i + j) % 3]);
            m.position.copy(dir).multiplyScalar(len * t).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
            m.rotation.set(i * 1.7 + j, j * 2.1, i * 0.9);
            const k = H * sz * inv * (0.85 + 0.3 * t);
            const s = new THREE.Vector3(k, k * 0.6, k * 1.35);
            m.scale.setScalar(0.0001); m.castShadow = true;
            b.add(m);
            out.push({ m, s, at: at0 + (t * 0.4) * (bn === 'forearm' ? 1 : 0.9) + j * 0.03, on: false });
          }
        }
        if (cn === 'hand') { // guantelete: un gran bloque de roca sobre el puño
          const m = new THREE.Mesh(geo, mats[1]);
          m.position.copy(c.position).multiplyScalar(1.02);
          const k = H * 0.1 * inv;
          b.add(m); m.scale.setScalar(0.0001); m.castShadow = true;
          out.push({ m, s: new THREE.Vector3(k * 1.1, k * 0.95, k * 1.1), at: 0.86, on: false });
        }
      }
    }
    for (const q of out) this.track({ kill: () => { if (q.m.parent) q.m.parent.remove(q.m); } });
    this.track({ kill: () => { mats.forEach((m) => m.dispose()); geo.dispose(); geo2.dispose(); } });
    return out;
  }
  // REMATE: un gran cristal de obsidiana emerge bajo el objetivo principal (o al final del recorrido si no hay enemigos) con onda y esquirlas
  finale() {
    const d = this.def, ux = this.dir.x, uz = this.dir.z, fx = this.g.fx;
    let tx = this.o.x + ux * d.length * 0.85, tz = this.o.z + uz * d.length * 0.85, best = 1e9;
    for (const t of this.combat.inCircle(this.o.x + ux * d.length * 0.5, this.o.z + uz * d.length * 0.5, d.length * 0.6)) {
      const along = (t.pos.x - this.o.x) * ux + (t.pos.z - this.o.z) * uz, lat = Math.abs((t.pos.x - this.o.x) * -uz + (t.pos.z - this.o.z) * ux);
      if (along < 2 || lat > d.width * 0.7) continue;
      const sc = lat - (t.heavy ? 3 : 0) - along * 0.05; if (sc < best) { best = sc; tx = t.pos.x; tz = t.pos.z; }
    }
    const ty = terrainH(tx, tz);
    this.spikes.add(tx, tz, { h: 4.6, w: 1.15, tiltX: 0, tiltZ: 0 });
    if (this.g.cores) this.g.cores.obsidian(tx, ty, tz); // núcleo de magma bajo el pincho final (solo dibujo)
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + rnd(0, 1); this.spikes.add(tx + Math.cos(a) * 1.1, tz + Math.sin(a) * 1.1, { h: rnd(1.6, 2.6), w: rnd(0.4, 0.6), tiltX: Math.sin(a) * 0.35, tiltZ: -Math.cos(a) * 0.35 }); }
    this.debris.burst(tx, ty + 0.3, tz, 18, 1.5, 0.13);
    this.vfx.ring(tx, null, tz, { r0: 0.4, r1: 6.5, dur: 0.6, color: 0x8a4aff, opacity: 0.85 });
    this.vfx.ring(tx, null, tz, { r0: 0.2, r1: 3.5, dur: 0.4, color: 0xf0e0ff, opacity: 0.8 });
    this.vfx.orb(V(tx, ty + 1.2, tz), { r: 1.2, color: 0xc8a0ff, opacity: 0.6, life: 0.25, grow: 2.4 });
    for (let i = 0; i < 30; i++) { const a = rnd(0, TAU), v = rnd(3, 9); fx.spark.emit(tx, ty + 0.6, tz, Math.cos(a) * v, rnd(3, 9), Math.sin(a) * v, rnd(0.5, 1.0), 0.1, 0.015, i % 3 ? 0xc8a0ff : 0xffffff, 0x2a0a5a, 0.95, 0, -9, 1); }
    for (let i = 0; i < 8; i++) fx.dustPuff(tx + rnd(-1.2, 1.2), ty, tz + rnd(-1.2, 1.2), 2.2);
    for (const t of this.combat.inCircle(tx, tz, 3.2)) { this.hit(t, d.damage * 0.5); const { dx, dz } = this.awayFrom(t, tx, tz); this.combat.push(t, dx, dz, d.force * 0.6); }
    this.shake(0.55); this.sfx('boom');
  }
  // al terminar, las placas se resquebrajan y caen en pedazos
  crumbleArmor() {
    const fx = this.g.fx, wp = new THREE.Vector3();
    for (const q of this.armor || []) {
      q.m.getWorldPosition(wp);
      fx.rock(wp.x, wp.y, wp.z);
      if (Math.random() < 0.4) fx.dustPuff(wp.x, wp.y - 0.2, wp.z, 0.7);
      if (q.m.parent) q.m.parent.remove(q.m);
    }
    this.armor = [];
    this.sfx('crack');
  }
  enterRun() {
    const d = this.def;
    this.strip.kill();
    // golpe: los puños de roca caen contra el suelo delante de Jaglion
    const p = this.p, fx = this.g.fx, hx = p.pos.x + this.dir.x * 0.9, hz = p.pos.z + this.dir.z * 0.9, hy = terrainH(hx, hz);
    for (let i = 0; i < 10; i++) fx.rock(hx, hy + 0.2, hz);
    for (let i = 0; i < 6; i++) fx.dustPuff(hx + rnd(-0.6, 0.6), hy, hz + rnd(-0.6, 0.6), 1.8);
    this.vfx.ring(hx, null, hz, { r0: 0.3, r1: 3.5, dur: 0.4, color: 0xb89a70, opacity: 0.6, additive: false });
    this.shake(d.shake * 1.6);
    this.sfx('avalanche');
    // ESTALLIDO DE ENERGÍA OSCURA al soltar la avalancha: dos ondas de choque violeta, un anillo de fragmentos y un destello negro-violeta
    this.vfx.ring(hx, null, hz, { r0: 0.4, r1: 7, dur: 0.55, color: 0x8a4aff, opacity: 0.8 });
    this.vfx.ring(hx, null, hz, { r0: 0.2, r1: 4.2, dur: 0.35, color: 0xe6d0ff, opacity: 0.7 });
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, v = rnd(5, 11); fx.spark.emit(hx, hy + 0.3, hz, Math.cos(a) * v, rnd(2, 6), Math.sin(a) * v, rnd(0.4, 0.8), 0.09, 0.015, i % 3 ? 0xb890ff : 0xffffff, 0x3a1a7a, 0.95, 0, -9, 1); }
    this.obsLight = new THREE.PointLight(0x9a5aff, 0, 15, 1.7); this.prop(this.obsLight);
    // ESTALACTITAS: púas de obsidiana que brotan del suelo al paso del frente, y fragmentos que saltan
    this.spikes = this.track(new ObsidianSpikes(this.g, 72, d.exec + d.recover + 0.6));
    this.debris = this.track(new CrystalDebris(this.g, 200, d.exec + d.recover + 2));
    { // las esquirlas son astillas de la misma obsidiana (antes triángulos planos)
      const geo = cristal(), M = this.debris.mesh.material; this.debris.mesh.geometry = geo;
      M.vertexColors = true; M.color.setHex(0x241c3a);
      this.debris.mesh.addEventListener('removed', () => geo.dispose());
    }
    this.nextRow = 1.5;
    this.hitSet = new Set();
  }
  tickRun(dt, k) {
    const d = this.def, ux = this.dir.x, uz = this.dir.z;
    this.heroPose(d.prep + (d.fistT || 0.3) + this.t);
    const front = d.length * ease(k) + 1;
    this.tkMover(dt, d.prep + (d.fistT || 0.3) + this.t);
    // frente: polvo, destellos cristalinos y vibración
    const fx = this.o.x + ux * front, fz = this.o.z + uz * front, fy = terrainH(fx, fz);
    // filas de estalactitas que brotan inclinadas hacia delante, con grieta violeta y esquirlas
    while (this.nextRow < front && this.nextRow < d.length) {
      const r = this.nextRow, n = 3;
      for (let j = 0; j < n; j++) {
        const s = ((j + rnd(0.15, 0.85)) / n - 0.5) * d.width * 0.95, x = this.o.x + ux * r - uz * s, z = this.o.z + uz * r + ux * s;
        const tilt = rnd(0.25, 0.55), side = rnd(-0.25, 0.25);
        this.spikes.add(x, z, { h: rnd(0.7, 1.6) * (1 - Math.abs(s) / d.width * 0.55), w: rnd(0.34, 0.6), tiltX: tilt * (uz >= 0 ? 1 : -1) * Math.abs(uz) + side * ux, tiltZ: -tilt * ux + side * uz });
        this.debris.burst(x, terrainH(x, z) + 0.2, z, 2, 0.8, 0.08);
      }
      this.track(this.v2.crack(this.o.x + ux * (r - 1.1), this.o.z + uz * (r - 1.1), 1.3, Math.atan2(ux, uz) + rnd(-0.3, 0.3), { life: d.exec - this.t + d.recover + 0.4, width: 0.16, color: 0x8a50ff }));
      this.nextRow += rnd(0.9, 1.3);
    }
    for (let i = 0; i < 3; i++) { const s = rnd(-0.5, 0.5) * d.width; this.g.fx.dustPuff(fx - uz * s, fy + 0.2, fz + ux * s, 1.8); }
    // ENERGÍA OSCURA: onda de choque que viaja con el frente, arcos negro-violeta entre fragmentos y luz violeta que parpadea
    this.waveT = (this.waveT || 0) - dt;
    if (this.waveT <= 0) { this.waveT = 0.14; this.vfx.ring(fx, null, fz, { r0: 0.8, r1: d.width * 0.62, dur: 0.32, color: 0x7a3aff, opacity: 0.5 }); }
    if (Math.random() < 0.7) { const a = rnd(-0.5, 0.5) * d.width, b = rnd(-0.5, 0.5) * d.width, back = rnd(0.5, 4); this.vfx.bolt(V(fx - uz * a, fy + rnd(0.2, 1.4), fz + ux * a), V(fx - ux * back - uz * b, fy + rnd(0.1, 1), fz - uz * back + ux * b), { color: Math.random() < 0.5 ? 0xa070ff : 0xf0e0ff, life: 0.09, jag: 0.5, segs: 7 }); }
    if (this.obsLight) { this.obsLight.position.set(fx - ux * 1.2, fy + 1.4, fz - uz * 1.2); this.obsLight.intensity = (4 + 3 * Math.sin(this.t * 31)) * (1 - 0.5 * k); }
    if (Math.random() < 0.6) { const a = rnd(-0.5, 0.5) * d.width; this.g.fx.spark.emit(fx - uz * a - ux * rnd(0, 3), fy + 0.2, fz + ux * a - uz * rnd(0, 3), rnd(-0.4, 0.4), rnd(2.2, 4), rnd(-0.4, 0.4), rnd(1.0, 1.6), rnd(0.05, 0.1), 0.01, 0x2a2238, 0x0a0614, 1, 0, -1.2, 0); }  // piedrecillas que levitan sobre las grietas
    for (let i = 0; i < 3; i++) { const a = rnd(-0.5, 0.5) * d.width; this.g.fx.spark.emit(fx - uz * a, fy + 0.3, fz + ux * a, ux * rnd(2, 6) + rnd(-1, 1), rnd(2, 6), uz * rnd(2, 6) + rnd(-1, 1), rnd(0.4, 0.8), 0.07, 0.01, Math.random() < 0.5 ? 0xb890ff : 0x2a1a4a, 0x1a0a30, 0.9, 0, -8, 1); }
    // la avalancha de estalactitas aplasta y apaga los focos de incendio que encuentra a su paso
    this.doused = (this.doused || 0) + smotherFires(this.g, fx, fz, d.width * 0.6, 'rock');
    if (Math.random() < 0.6) this.vfx.sparks(fx, fy + 1, fz, 0xc8a0ff, 3, 3);
    if (Math.random() < 0.4) this.g.fx.rock(fx, fy + 0.5, fz);
    this.shake(0.12);
    for (const t of this.combat.targets()) {
      if (this.hitSet.has(t)) continue;
      const px = t.pos.x - this.o.x, pz = t.pos.z - this.o.z, along = px * ux + pz * uz, side = Math.abs(-px * uz + pz * ux);
      if (along < front && along > front - 4 && side < d.width * 0.5 + t.radius) {
        this.hitSet.add(t);
        this.hit(t, d.damage);
        this.combat.push(t, ux, uz, d.force);
        this.combat.root(t, d.rootT);
        this.shake(0.3); this.sfx('crack');
        this.vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.5, r1: 3, dur: 0.4, color: 0xb080ff });
        this.vfx.sparks(t.pos.x, t.pos.y + 0.8, t.pos.z, 0xe0d0ff, 12, 3.5);
        this.debris.burst(t.pos.x, t.pos.y + 0.8, t.pos.z, 22, 1.3, 0.11); // impacto: estalla en esquirlas
        this.g.fx.dustPuff(t.pos.x, t.pos.y + 0.3, t.pos.z, 2.6);
        // PESO Y DESTRUCCIÓN: onda doble, corona de esquirlas oscuras y rayos que salen del enemigo; sacudida fuerte
        this.vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.3, r1: 5, dur: 0.45, color: 0x6a2aff, opacity: 0.75 });
        for (let i = 0; i < 14; i++) { const a = rnd(0, TAU), v = rnd(3, 8); this.g.fx.spark.emit(t.pos.x, t.pos.y + 0.8, t.pos.z, Math.cos(a) * v, rnd(2, 7), Math.sin(a) * v, rnd(0.4, 0.8), 0.08, 0.01, i % 2 ? 0xe0c8ff : 0x2a1a4a, 0x1a0a30, 0.95, 0, -9, 1); }
        for (let i = 0; i < 3; i++) this.vfx.bolt(V(t.pos.x, t.pos.y + 0.8, t.pos.z), V(t.pos.x + rnd(-2.5, 2.5), t.pos.y + rnd(0, 2), t.pos.z + rnd(-2.5, 2.5)), { color: 0xc8a0ff, life: 0.12, jag: 0.5, segs: 7 });
        this.shake(0.4);
      }
    }
  }
  // al detenerse, la obsidiana estalla en cristales
  shatter() {
    const d = this.def, ux = this.dir.x, uz = this.dir.z;
    this.sfx('crack');
    if (this.doused) ui.banner('good', `🖤 ¡Las estalactitas apagan ${this.doused} ${this.doused > 1 ? 'focos' : 'foco'}!`, `+${30 * this.doused} puntos`);
    for (let i = 0; i < 24; i++) {
      const r = rnd(0, d.length), s = rnd(-0.5, 0.5) * d.width, x = this.o.x + ux * r - uz * s, z = this.o.z + uz * r + ux * s;
      this.vfx.sparks(x, terrainH(x, z) + 0.6, z, i % 2 ? 0xd8c8ff : 0x8a60c0, 2, 2.4);
    }
    // las estalactitas estallan en fragmentos
    if (this.spikes) this.spikes.shatterAll(this.debris);
  }
}

/* ====================================================================== */
/*  NUTRIA — TSUNAMI                                                       */
/* ====================================================================== */
/* Nilo lanza el tsunami con todo el cuerpo: los brazos suben juntos (acumulación), se echan atrás en la formación y se
   lanzan hacia delante cuando la ola avanza; la cola ya se anima aparte (golpe de cola). Solo toca huesos de brazos/tronco
   mientras dura el poder y se retira solo. */
function niloThrowArms(sk) {
  const m = sk.p.model; if (!m || !m.bones) return null;
  const d = sk.def, T = [d.gatherT, d.formT, d.travelT];
  let t = 0;
  const run = (B, dt, tt, fx) => {
    t += dt; if (!B.upper_arm_L || !B.upper_arm_R) return;
    let up = 0, back = 0, thr = 0;
    if (t < T[0]) up = ease(t / T[0]);
    else if (t < T[0] + T[1]) { const u = (t - T[0]) / T[1]; up = 1; back = ease(u); }
    else if (t < T[0] + T[1] + 0.35) { const u = (t - T[0] - T[1]) / 0.35; up = 1 - ease(u) * 0.3; back = 1 - ease(Math.min(1, u * 1.6)); thr = ease(Math.min(1, u * 1.4)); }
    else if (t < T[0] + T[1] + T[2]) { up = 0.7; thr = 1; }
    else { const u = Math.min(1, (t - T[0] - T[1] - T[2]) / 0.5); up = 0.7 * (1 - ease(u)); thr = 1 - ease(u); }
    for (const [S, sg] of [['L', 1], ['R', -1]]) {
      fx.rot(B[`upper_arm_${S}`], 0, 0, 1, sg * 0.9 * up);                 // los brazos se abren y suben
      fx.rot(B[`upper_arm_${S}`], 1, 0, 0, -0.55 * back + 0.5 * thr);        // se echan atrás y se lanzan al frente
      if (B[`forearm_${S}`]) fx.rot(B[`forearm_${S}`], 1, 0, 0, -0.4 * up * (1 - thr));
    }
    if (B.chest) fx.rot(B.chest, 1, 0, 0, -0.22 * back + 0.2 * thr);       // pecho: arco hacia atrás y empuje
    if (t > T[0] + T[1] + T[2] + 0.7) off();
  };
  const off = addExtra(m, run);
  sk.track({ kill: off });
  return off;
}

export class TsunamiSkill extends Skill {
  begin() {
    const p = this.p, d = this.def;
    const tgt = this.combat.aimTarget(p.pos.x, p.pos.z, p.facing, 40 * DEG, d.length);
    if (tgt) this.face(tgt.pos.x, tgt.pos.z);
    this.dir = this.fwd;
    this.o = V(p.pos.x - this.dir.x * 3.5, 0, p.pos.z - this.dir.z * 3.5); // la ola nace DETRÁS de la nutria
    this.vh = d.visH || d.height; // altura visual de la ola (la zona de impacto sigue usando d.height)
    this.start();
    return true;
  }
  build() {
    const d = this.def, pose = this.pose;
    return [
      { name: 'acumulacion', dur: d.gatherT, enter: this.enterGather, tick: this.tickGather },
      { name: 'formacion', dur: d.formT, enter: this.enterForm, tick: this.tickForm },
      { name: 'avance', dur: d.travelT, enter: this.enterTravel, tick: this.tickTravel },
      { name: 'rompiente', dur: d.crashT, enter: this.enterCrash, tick: this.tickCrash },
      { name: 'recuperacion', dur: d.recover, enter: () => this.lock(false), tick: (dt, k) => { pose.dy = lerp(pose.dy, 0, k); pose.rx = lerp(pose.rx, 0, k); pose.rz = 0; pose.spin = 0; } },
    ];
  }
  enterGather() {
    const d = this.def, ch = this.g.chase;
    this.lock(true);
    this.cam0 = { dist: ch.distTarget, pitch: ch.pitch };
    ch.distTarget = Math.max(ch.distTarget, 13); // la cámara se eleva para ver formarse la ola detrás de la nutria
    // la ola (cuerpo de agua con volumen, cortina de espuma y lengua de espuma)
    const wv = this.wave = new TsunamiWave(this.o, this.dir, { width: d.width });
    this.vfx.group.add(wv.group);
    this.track({ kill: () => { this.vfx.group.remove(wv.group); wv.dispose(); } });
    // SEGUNDA OLA más baja que sigue a la principal con retraso: da profundidad y la sensación de un frente de agua en capas
    const w2 = this.wave2 = new TsunamiWave(this.o, this.dir, { width: d.width * 0.9 });
    this.vfx.group.add(w2.group); w2.group.visible = false;
    this.track({ kill: () => { this.vfx.group.remove(w2.group); w2.dispose(); this.wave2 = null; } });
    // luz turquesa que viaja con el frente de la ola e ilumina el escenario
    this.wLight = new THREE.PointLight(0x6ae4ff, 0, 16, 1.6); this.prop(this.wLight);
    this.armsOff = niloThrowArms(this);
    // columna de agua que gira alrededor de la nutria mientras acumula energía
    const vx = this.vortex = new WaterVortex(1.5, Math.max(2.6, this.p.H * 2.2));
    this.vfx.group.add(vx.group);
    this.vortexH = this.track({ kill: () => { if (this.vortex) { this.vfx.group.remove(vx.group); vx.dispose(); this.vortex = null; } } });
    this.sfx('wave');
    this.hitSet = new Set();
  }
  liftCam(dt) { const ch = this.g.chase; if (ch.pitch < 0.75) ch.pitch = lerp(ch.pitch, 0.75, Math.min(1, dt * 3)); }
  dispose() {
    if (this.cam0) { this.g.chase.distTarget = this.cam0.dist; this.g.chase.pitch = this.cam0.pitch; this.cam0 = null; }
    if (this.carried && this.carried.length) { dropFlung(this.g, this.carried, 6); this.carried = []; } // si se interrumpe, lo arrastrado cae donde esté
    super.dispose();
  }
  // PREPARACIÓN: la nutria se agacha y alza los brazos; el agua gira a su alrededor y corre hacia atrás, donde la ola empieza a crecer
  tickGather(dt, k) {
    const d = this.def, pose = this.pose, p = this.p, vh = this.vh;
    this.liftCam(dt);
    pose.rx = -0.35 * k; pose.dy = -0.12 * Math.sin(Math.PI * Math.min(1, k * 1.6)) + 0.3 * k * k; // se agacha y luego se eleva
    pose.rz = 0.035 * Math.sin(this.t * 38) * k; // tiembla de pura fuerza
    this.wave.shape(vh * 0.3 * ease(k), 0, 0, 0.3 * k);
    this.wave.update(dt, { foam: 0.6 + 0.4 * k });
    if (this.vortex) this.vortex.update(dt, k, p.pos.x, p.pos.y, p.pos.z);
    if (Math.random() < 0.8) { const s = rnd(-0.5, 0.5) * d.width; this.vfx.splash(this.o.x - this.dir.z * s, terrainH(this.o.x, this.o.z) + 0.2, this.o.z + this.dir.x * s, 2, 0.6); }
    // gotas y destellos que suben en espiral alrededor de la nutria
    for (let i = 0; i < 2; i++) {
      const a = this.t * 9 + i * Math.PI, r = lerp(2.6, 1.1, k);
      this.g.fx.spray(p.pos.x + Math.cos(a) * r, p.pos.y + 0.1, p.pos.z + Math.sin(a) * r, -Math.cos(a) * 2, 3 + k * 3, -Math.sin(a) * 2, 0.9);
    }
    if (Math.random() < 0.5) this.g.fx.sparkle(p.pos.x + rnd(-1, 1), p.pos.y + rnd(0.3, p.H * 1.6), p.pos.z + rnd(-1, 1), 0x9ff0ff, 1.2);
    // el agua corre por el suelo hacia la ola
    if (Math.random() < 0.6) this.g.fx.spray(p.pos.x + rnd(-2, 2), p.pos.y + 0.1, p.pos.z + rnd(-2, 2), -this.dir.x * 5, 0.5, -this.dir.z * 5, 1);
    this.shake(0.03 * k);
  }
  enterForm() {
    const p = this.p.pos;
    this.shake(0.15);
    this.vfx.ring(p.x, null, p.z, { r0: 0.6, r1: 4.5, dur: 0.45, color: 0x8ae8ff });
    this.vfx.splash(p.x, p.y + 0.4, p.z, 18, 1.2);
  }
  // FORMACIÓN: la columna estalla hacia atrás y la ola se alza enorme detrás de la nutria
  tickForm(dt, k) {
    const vh = this.vh, p = this.p;
    this.pose.rx = -0.35; this.pose.dy = 0.3 + 0.2 * k; this.pose.rz = 0.02 * Math.sin(this.t * 40);
    this.liftCam(dt);
    if (this.vortex) { this.vortex.update(dt, 1 - k, p.pos.x, p.pos.y, p.pos.z); this.vortex.group.scale.set(1 + k * 1.5, 1 - k * 0.6, 1 + k * 1.5); }
    this.wave.shape(vh * lerp(0.3, 1, back(k)), 0.45 * k, 0, k);
    this.wave.update(dt, { foam: 1 });
    if (this.wave2) { this.wave2.group.visible = true; this.wave2.shape(vh * 0.5 * back(k), 0.3 * k, 0, k); this.wave2.update(dt, { foam: 1 }); }
    // chorros que saltan de la nutria a la ola
    for (let i = 0; i < 3; i++) this.g.fx.spray(p.pos.x + rnd(-0.8, 0.8), p.pos.y + rnd(0.5, 1.5), p.pos.z + rnd(-0.8, 0.8), -this.dir.x * rnd(5, 9), rnd(4, 7), -this.dir.z * rnd(5, 9), 1.2);
    this.crest(0.6);
  }
  enterTravel() {
    this.shake(0.25); this.pose.spin = 0;
    this.sfx('boom');
    this.vortexH.kill();
    this.carried = []; this.doused = 0; this.lastWet = 0; this.ringT = 0; this.mistT = 0;
  }
  // AVANCE: la ola arrasa hacia delante; la nutria cabalga los primeros metros
  tickTravel(dt, k) {
    const d = this.def, pose = this.pose, vh = this.vh;
    pose.rx = 0.25; pose.dy = 0.5; pose.rz = 0;
    const dist = d.length * ease(k);
    this.wave.shape(vh * (1 + 0.05 * Math.sin(this.t * 6)), 0.45 + 0.5 * k, dist, 1);
    this.wave.update(dt, { foam: 1 });
    if (this.wave2) { this.wave2.shape(vh * 0.55 * (1 + 0.06 * Math.sin(this.t * 5 + 1)), 0.35 + 0.4 * k, Math.max(0, dist - 4.5 - 2 * k), 1); this.wave2.update(dt, { foam: 1 }); }
    this.crest(1);
    if (this.wLight) { const fr = this.wave.front; this.wLight.position.set(fr.x - this.dir.x * 1.5, terrainH(fr.x, fr.z) + vh * 0.7, fr.z - this.dir.z * 1.5); this.wLight.intensity = 5 * Math.sin(Math.min(1, k * 4) * Math.PI * 0.5) * (1 - 0.3 * k); }
    // el frente lanza chorros de agua hacia arriba y delante; fuerza sensación de masa de agua enorme
    for (let i = 0; i < 4; i++) { this.wave.crestAt(rnd(-0.5, 0.5), this._c2 || (this._c2 = new THREE.Vector3())); const c = this._c2; this.g.fx.spray(c.x, c.y + 0.2, c.z, this.dir.x * rnd(4, 9), rnd(5, 10), this.dir.z * rnd(4, 9), 1.7); }
    // la nutria cabalga la ola los primeros metros
    if (k < 0.35) { const f = this.wave.front; this.p.pos.x = lerp(this.p.pos.x, f.x - this.dir.x * 1.2, 0.15); this.p.pos.z = lerp(this.p.pos.z, f.z - this.dir.z * 1.2, 0.15); }
    // arrastra y golpea a los enemigos en el frente
    const f = this.wave.front, ux = this.dir.x, uz = this.dir.z;
    for (const t of this.combat.targets()) {
      const px = t.pos.x - f.x, pz = t.pos.z - f.z, along = px * ux + pz * uz, side = Math.abs(-px * uz + pz * ux);
      if (along < 1.5 && along > -d.height * 1.5 && side < d.width * 0.5 + t.radius) {
        if (!this.hitSet.has(t)) { this.hitSet.add(t); this.hit(t, d.damage); this.impact(t); }
        this.shove(t, ux, uz, d.carry, dt);
      }
    }
    this.shake(0.05);
    this.worldTick(dt, dist);
  }
  // IMPACTO: el agua revienta contra el enemigo
  impact(t) {
    const q = t.pos, ux = this.dir.x, uz = this.dir.z;
    this.vfx.splash(q.x, q.y + 1, q.z, 22, 1.6);
    for (let i = 0; i < 10; i++) this.g.fx.spray(q.x, q.y + rnd(0.5, 2), q.z, ux * rnd(3, 8) + rnd(-2, 2), rnd(3, 7), uz * rnd(3, 8) + rnd(-2, 2), 1.3);
    for (let i = 0; i < 4; i++) this.g.fx.mist(q.x + rnd(-1, 1), q.y + rnd(0.5, 2), q.z + rnd(-1, 1), 0xffffff, 1.6);
    this.vfx.ring(q.x, null, q.z, { r0: 0.5, r1: 3.2, dur: 0.4, color: 0xcfefff });
    if (this.v2) this.v2.shell(new THREE.Vector3(q.x, q.y + 1, q.z), { r: 1.4, color: 0x6ad0ff, rim: 0xffffff, opacity: 0.6, life: 0.25 });
    this.shake(0.14);
    this.sfx('stick');
  }
  // LA OLA EN EL ESCENARIO: apaga los incendios que cruza, arrastra escombros y troncos, y deja el suelo mojado
  worldTick(dt, dist) {
    const d = this.def, f = this.wave.front, ux = this.dir.x, uz = this.dir.z, g = this.g, vh = this.vh;
    this.doused += douseFires(g, f.x, f.z, d.width * 0.55);
    for (const pr of propsNear(g, f.x, f.z, d.width * 0.5)) {
      const it = captureProp(g, pr);
      if (!it) continue;
      it.side = clamp((-(pr.pos.x - f.x) * uz + (pr.pos.z - f.z) * ux), -d.width * 0.45, d.width * 0.45);
      it.h = rnd(0.4, 0.8);
      this.carried.push(it);
      this.vfx.splash(pr.pos.x, pr.pos.y + 0.8, pr.pos.z, 14, 1.4);
      this.sfx('stick');
    }
    for (const it of this.carried) { // los objetos ruedan dentro de la ola, a su misma velocidad
      const m = it.mesh, x = f.x - uz * it.side - ux * 0.8, z = f.z + ux * it.side - uz * 0.8;
      m.position.set(x, terrainH(x, z) + vh * it.h + Math.sin(this.t * 5 + it.side) * 0.3, z);
      m.rotation.x += it.spin.x * dt; m.rotation.z += it.spin.z * dt;
    }
    if (dist - this.lastWet > 3.5) { // estela mojada que se seca poco a poco
      this.lastWet = dist;
      for (const s of [-0.22, 0.22]) { const x = f.x - uz * (s + rnd(-0.08, 0.08)) * d.width - ux * 2, z = f.z + ux * (s + rnd(-0.08, 0.08)) * d.width - uz * 2; wetGround(g, x, z, d.width * rnd(0.32, 0.4), rnd(8, 11)); }
    }
    this.ringT -= dt;
    if (this.ringT <= 0) { this.ringT = 0.22; this.vfx.ring(f.x + ux * 1.5, null, f.z + uz * 1.5, { r0: 0.6, r1: d.width * 0.45, dur: 0.45, color: 0xa8e4ff }); } // onda expansiva a ras de suelo
    // bruma que queda flotando detrás de la cresta
    this.mistT -= dt;
    if (this.mistT <= 0) { this.mistT = 0.09; const s = rnd(-0.45, 0.45) * d.width, x = f.x - uz * s - ux * vh * 0.8, z = f.z + ux * s - uz * vh * 0.8; g.fx.mist(x, terrainH(x, z) + vh * rnd(0.5, 1.1), z, 0xeaf8ff, 1.6); }
  }
  crest(k) { // espuma, salpicaduras y burbujas en la cresta
    const ux = this.dir.x, uz = this.dir.z, vh = this.vh, c = this._c || (this._c = new THREE.Vector3());
    for (let i = 0; i < 6; i++) {
      this.wave.crestAt(rnd(-0.48, 0.48), c);
      this.g.fx.spray(c.x, c.y, c.z, ux * rnd(3, 6) * k, rnd(1.5, 4), uz * rnd(3, 6) * k, 1.5);
      if (Math.random() < 0.35) this.g.fx.mist(c.x, c.y + 0.3, c.z, 0xffffff, 1.5);
      if (Math.random() < 0.3) this.g.fx.sparkle(c.x - ux * 2, c.y - vh * 0.5, c.z - uz * 2, 0xbfeaff, 0.6); // burbujas
    }
  }
  // ROMPIENTE: la ola se curva, cae y estalla en espuma
  enterCrash() {
    this.sfx('boom'); this.shake(0.5);
    const f = this.wave.front, ux = this.dir.x, uz = this.dir.z, g = this.g, d = this.def;
    for (const rr of [[1.5, d.width * 0.9, 0.7, 0xe8f8ff], [0.5, d.width * 0.55, 0.45, 0x8ae8ff]]) this.vfx.ring(f.x, null, f.z, { r0: rr[0], r1: rr[1], dur: rr[2], color: rr[3], opacity: 0.8 });
    // lo arrastrado sale despedido hacia delante y se queda en el suelo
    for (const it of this.carried || []) it.vel = new THREE.Vector3(ux * rnd(5, 9), rnd(3, 6), uz * rnd(5, 9));
    if (this.carried && this.carried.length) dropFlung(g, this.carried, 8);
    this.carried = [];
    this.doused += douseFires(g, f.x + ux * 3, f.z + uz * 3, d.width * 0.7);
    wetGround(g, f.x, f.z, d.width * 0.45, 10);
    if (this.doused) {
      ui.banner('good', `💧 ¡El tsunami apaga ${this.doused} ${this.doused > 1 ? 'focos' : 'foco'}!`, `+${30 * this.doused} puntos`);
      this.sfx('chime');
    }
    // charco de espuma que se queda en el suelo y se deshace poco a poco
    const pool = new FoamPool(f.x + ux * 2, f.z + uz * 2, d.width * 0.55, this.dir), life = 3;
    pool.mesh.userData.own = true;
    this.vfx.add(pool.mesh, life, (it, dt) => { pool.update(dt, it.t / life); if (it.t + dt >= life) pool.geo.dispose(); });
    for (let i = 0; i < 10; i++) { const s = rnd(-0.5, 0.5) * d.width, x = f.x - uz * s + ux * 1.5, z = f.z + ux * s + uz * 1.5; g.fx.mist(x, terrainH(x, z) + rnd(0.5, 2.5), z, 0xffffff, 2.6); }
  }
  tickCrash(dt, k) { // la ola cae y se deshace en espuma
    const d = this.def, vh = this.vh;
    this.wave.shape(vh * (1 - ease(k)) + 0.01, 0.95 + 0.45 * k, d.length + k * 2, 1 - k);
    this.wave.setOpacity(1 - k);
    this.wave.update(dt, { foam: 1 + k });
    if (this.wave2) { this.wave2.shape((vh * 0.55) * (1 - ease(k)) + 0.01, 0.8 + 0.5 * k, d.length - 2.5 + k * 2.5, 1 - k); this.wave2.setOpacity(1 - k); this.wave2.update(dt, { foam: 1 + k }); }
    if (this.wLight) this.wLight.intensity = 5 * (1 - k) * (1 + 0.6 * Math.sin(k * 20));
    // columna de rociada: al romper, un muro de gotas se eleva y cae sobre la zona
    for (let i = 0; i < 5; i++) { const s2 = rnd(-0.5, 0.5) * d.width, fx2 = this.wave.front; this.g.fx.spray(fx2.x - this.dir.z * s2, terrainH(fx2.x, fx2.z) + 0.3, fx2.z + this.dir.x * s2, this.dir.x * rnd(1, 4), rnd(6, 12) * (1 - k * 0.6), this.dir.z * rnd(1, 4), 1.8); }
    const f = this.wave.front;
    for (let i = 0; i < 6; i++) { const s = rnd(-0.5, 0.5) * d.width; this.vfx.splash(f.x - this.dir.z * s, terrainH(f.x, f.z) + 0.3, f.z + this.dir.x * s, 3, 1.4); }
    if (k < 0.1) this.vfx.ring(f.x, null, f.z, { r0: 1, r1: d.width * 0.7, dur: 0.6, color: 0xcfefff });
  }
}

/* ====================================================================== */
/*  NUTRIA — MAELSTROM (escudo de agua + remolino de absorción)            */
/* ====================================================================== */
/* Cuerpo de Nilo en el Maelstrom: cola y brazos acompañan al agua. Con el movimiento la cola late en ondas hacia atrás y los
   brazos se abren como alerones; parado, giran suavemente con la corriente. Solo toca cola, brazos y tronco mientras dura. */
function niloMaelstromBody(sk) {
  const m = sk.p.model; if (!m || !m.bones) return null;
  let t = 0;
  const off = addExtra(m, (B, dt, tt, fx) => {
    t += dt;
    const M = sk.mv || { sp: 0 }, a = sk.stageName === 'romper' ? 0.4 : 1, sp = M.sp || 0;
    for (let k = 1; k <= 6; k++) { const b = B[`tail_${k}`]; if (b) fx.rot(b, 0, 1, 0, Math.sin(t * (4 + 5 * sp) - k * 0.7) * (0.14 + 0.2 * sp) * a); if (b) fx.rot(b, 1, 0, 0, (0.1 + 0.25 * sp) * a); }
    for (const [S, sg] of [['L', 1], ['R', -1]]) {
      if (B[`upper_arm_${S}`]) { fx.rot(B[`upper_arm_${S}`], 0, 0, 1, sg * (0.5 + 0.35 * sp + Math.sin(t * 3 + sg) * 0.08) * a); fx.rot(B[`upper_arm_${S}`], 1, 0, 0, -0.2 * sp * a); }
      if (B[`forearm_${S}`]) fx.rot(B[`forearm_${S}`], 1, 0, 0, -0.3 * a);
    }
    if (B.chest) fx.rot(B.chest, 0, 1, 0, Math.sin(t * 2.4) * 0.1 * (0.4 + sp) * a);
  });
  sk.track({ kill: off });
  return off;
}

export class MaelstromSkill extends Skill {
  static background = true;
  begin() {
    const p = this.p;
    this.at = V(p.pos.x, 0, p.pos.z);
    this.at.y = p.floorY(this.at.x, this.at.z, p.pos.y + 1);
    this.start();
    return true;
  }
  build() {
    const d = this.def, pose = this.pose;
    return [
      // ACTIVACIÓN: se abre el remolino bajo la Nutria, que se eleva girando mientras el agua cierra la cúpula
      { name: 'formar', dur: d.prep, enter: this.enterForm, tick: (dt, k) => {
        pose.spin = back(k) * TAU; pose.rx = -0.15 * Math.sin(k * Math.PI);
        this.hover(dt, back(k));
        if (this.shield) { this.shield.update(dt, { grow: back(k) }); this.liftShield(back(k)); }
        this.p.evadeT = Math.max(this.p.evadeT, 0.15);
      }, exit: this.closeDome },
      // PROTECCIÓN: la Nutria flota sobre el remolino dentro de la cúpula; el remolino absorbe todo hacia su centro
      { name: 'escudo', dur: d.exec, enter: () => { this.pose.spin = 0; this.pose.rx = 0; }, tick: this.tickShield },
      // RUPTURA: la cúpula cae, el remolino colapsa y lo absorbido sale despedido
      { name: 'romper', dur: d.recover, enter: this.enterBreak, tick: (dt, k) => {
        this.hover(dt, 1 - back(k));
        if (this.shield) { this.shield.update(dt, { fall: back(k) }); this.liftShield(1 - back(k)); }
      } },
    ];
  }
  // la Nutria queda suspendida en el aire sobre el centro del remolino, sostenida por su energía
  // MOVILIDAD: Nilo ya NO queda fijo; se desplaza con sus controles de siempre (algo más despacio) y el cuerpo, la cola y los
  // brazos acompañan al agua. La elevación es solo visual (pose.dy + la cúpula sube con él): la física y los controles no cambian.
  hover(dt, k) {
    const p = this.p, d = this.def, pose = this.pose;
    this.tt = (this.tt || 0) + dt;
    // velocidad y giro actuales → inclinación hacia donde va, balanceo en las curvas y recuperación elástica al detenerse
    const sp = Math.hypot(p.vx, p.vz), spK = Math.min(1, sp / 6);
    const hd = Math.atan2(p.vx, p.vz), fa = p.facing;
    const turn = sp > 0.5 ? Math.atan2(Math.sin(hd - fa), Math.cos(hd - fa)) : 0;
    const M = this.mv || (this.mv = { lean: 0, roll: 0, sp: 0, wob: 0, wv: 0, prevSp: 0 });
    M.sp += (spK - M.sp) * Math.min(1, dt * 7);
    if (M.prevSp > 0.5 && spK < 0.15) M.wv += 1.6;                         // al frenar rebota un poco (recuperación)
    M.prevSp = spK;
    M.wv += (-60 * M.wob - 7 * M.wv) * dt; M.wob += M.wv * dt;
    M.lean += (0.34 * M.sp - M.lean) * Math.min(1, dt * 6);
    M.roll += ((-turn * 0.18 * M.sp) - M.roll) * Math.min(1, dt * 6);
    pose.dy = d.hover * k + 0.1 * k * Math.sin(this.tt * 3) - 0.05 * M.sp * k;
    pose.rx = Math.max(pose.rx, 0) + M.lean * k - M.wob * 0.12;
    pose.rz = M.roll * k;
    if (this.stageName === 'escudo') pose.spin = Math.sin(this.tt * 2.2) * 0.35 * M.sp;   // giro suave al desplazarse
    // el remolino y la cúpula acompañan a Nilo: el remolino va con un pequeño retraso elástico y se estira al correr
    const at = this.at, f = Math.min(1, dt * 5.5);
    at.x += (p.pos.x - at.x) * f; at.z += (p.pos.z - at.z) * f;
    at.y = p.floorY(at.x, at.z, p.pos.y + 1);
    if (this.wp && this.wp.group) { this.wp.group.position.set(at.x, at.y + 0.08, at.z); }
    // el agua reacciona: estela de espuma y gotas hacia atrás, y una onda a cada impulso
    if (k > 0.5 && sp > 1.2) {
      const bx = -p.vx / sp, bz = -p.vz / sp, g = this.g;
      for (let i = 0; i < 2; i++) g.fx.spray(p.pos.x + bx * 0.5 + rnd(-0.4, 0.4), at.y + 0.15, p.pos.z + bz * 0.5 + rnd(-0.4, 0.4), bx * rnd(2, 5), rnd(1, 3), bz * rnd(2, 5), 1);
      this.wakeT = (this.wakeT || 0) - dt;
      if (this.wakeT <= 0) { this.wakeT = 0.2; this.vfx.ring(p.pos.x + bx * 0.6, null, p.pos.z + bz * 0.6, { r0: 0.3, r1: 1.7, dur: 0.4, color: 0xa8e4ff, opacity: 0.45 }); }
    }
  }
  // la cúpula sube con Nilo (la elevación visual) para que lo siga envolviendo
  liftShield(k) { const sh = this.shield; if (sh && sh.group) sh.group.position.y += this.def.hover * k; }
  enterForm() {
    const p = this.p, d = this.def, at = this.at;
    this.mm0 = p.moveMul; p.moveMul = p.moveMul * 0.88;   // se mueve con normalidad, un poco más despacio dentro del remolino
    this.niloSwirl = niloMaelstromBody(this);
    // EL REMOLINO ORIGINAL: embudo en espiral con paredes de agua y núcleo oscuro bajo la Nutria
    this.wp = this.v2.whirlpool(at.x, at.z, { r: d.radius, life: d.prep + d.exec + d.recover, y: at.y });
    this.track({ kill: () => this.vfx.kill(this.wp.it) });
    this.shield = new WaterShield(this.g, p, { radius: d.shieldR, height: Math.max(2.3, p.H * d.shieldH) });
    this.track({ kill: () => { if (this.shield) { this.shield.dispose(); this.shield = null; } } });
    p.waterGuard = this;
    this.sfx('vortex');
    this.vfx.splash(at.x, at.y + 0.3, at.z, 20, 1.4);
    this.vfx.ring(at.x, null, at.z, { r0: 0.5, r1: d.radius, dur: 0.6, color: 0x5ac8ff });
  }
  closeDome() {
    const p = this.p, q = p.pos, d = this.def;
    this.sfx('chime');
    this.vfx.ring(this.at.x, null, this.at.z, { r0: d.shieldR * 0.8, r1: d.shieldR * 2.4, dur: 0.45, color: 0xbfeaff });
    if (this.v2) this.v2.shell(new THREE.Vector3(q.x, q.y + p.H * 0.6, q.z), { r: d.shieldR * 1.05, color: 0x8ad8ff, rim: 0xffffff, opacity: 0.5, life: 0.3 });
    ui.banner('find', '🌀', 'Maelstrom: el escudo bloquea los golpes y el remolino lo absorbe todo');
  }
  tickShield(dt) {
    const d = this.def, p = this.p, c = this.combat, sh = this.shield, at = this.at;
    if (!sh) { this.endStage(); return; }
    this.hover(dt, 1);
    const left = d.exec - this.t;
    sh.update(dt, { grow: 1, warn: left < 1 ? 1 - left : 0 }); this.liftShield(1);
    p.evadeT = Math.max(p.evadeT, 0.15);           // ESCUDO: los golpes no le hacen daño
    c.deflect(p.pos.x, p.pos.z, d.shieldR + 0.4);  // los proyectiles rebotan en la cúpula
    this.absorbWorld(dt);
    // SUCCIÓN: los enemigos giran en espiral hacia el centro; en el núcleo oscuro los esbirros desaparecen
    if (!this.touch) this.touch = new Map();
    for (const t of c.targets()) {
      const dx = at.x - t.pos.x, dz = at.z - t.pos.z, dist = Math.hypot(dx, dz);
      if (dist > d.radius + t.radius) continue;
      const k = 1 - dist / (d.radius + t.radius);
      const tx = dx - dz * 0.9, tz = dz + dx * 0.9;
      if (t.heavy) c.push(t, tx, tz, d.pull * (0.5 + k) * dt * 2);
      else this.shove(t, tx, tz, d.pull * (0.6 + 1.6 * k), dt);
      this.dot(t, d.dps, dt);
      c.slow(t, 0.6, 0.4);
      if (dist < d.shieldR + t.radius) { const last = this.touch.get(t) || 0; if (this.t - last > 0.5) { this.touch.set(t, this.t); sh.impact(t.pos); } }
      if (dist < d.coreRadius + t.radius && !t.heavy) { this.vfx.splash(t.pos.x, t.pos.y + 0.5, t.pos.z, 10, 1); c.damage(t, 99); }
    }
    // los proyectiles enemigos también caen al remolino
    for (const pr of c.projectiles) if (!pr.dead && pr.owner === 'boss' && Math.hypot(pr.pos.x - at.x, pr.pos.z - at.z) < d.radius) { pr.vel.x += (at.x - pr.pos.x) * dt * 3; pr.vel.z += (at.z - pr.pos.z) * dt * 3; }
    // corrientes circulares: espuma y burbujas que giran hacia el centro
    for (let i = 0; i < 3; i++) {
      const a = this.t * 4 + rnd(0, TAU), r = rnd(1, d.radius);
      const x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r;
      this.g.fx.spray(x, at.y + 0.2, z, -Math.sin(a) * 5 - Math.cos(a) * 2, 0.4, Math.cos(a) * 5 - Math.sin(a) * 2, 1);
    }
    if (Math.random() < 0.4) this.g.fx.sparkle(at.x + rnd(-1, 1), at.y + rnd(0.2, 2), at.z + rnd(-1, 1), 0x9ad8ff, 0.8);
    if (Math.random() < 0.3) this.g.fx.mist(at.x + rnd(-2, 2), at.y + 0.6, at.z + rnd(-2, 2), 0x9ac8e8, 1.2);
    this.shake(0.03);
  }
  // EL REMOLINO EN EL ESCENARIO: absorbe escombros, rocas y troncos cercanos, que giran en espiral y suben
  // por el embudo; también apaga los fuegos que alcanza
  absorbWorld(dt) {
    const d = this.def, at = this.at, g = this.g;
    if (!this.orbit) { this.orbit = []; this.doused = 0; }
    this.tearUp(dt);
    this.doused += douseFires(g, at.x, at.z, d.radius);
    for (const pr of propsNear(g, at.x, at.z, d.radius * 1.35)) {
      const it = captureProp(g, pr);
      if (!it) continue;
      it.a = Math.atan2(pr.pos.z - at.z, pr.pos.x - at.x);
      it.r = Math.hypot(pr.pos.x - at.x, pr.pos.z - at.z);
      it.h = 0.2;
      this.orbit.push(it);
      this.vfx.splash(pr.pos.x, pr.pos.y + 0.5, pr.pos.z, 12, 1.2);
    }
    // FUERZA GRAVITATORIA: todo lo atrapado gira en espiral cada vez más deprisa, se acerca al centro, baja por el
    // embudo y el núcleo oscuro lo traga (desaparece con una pequeña salpicadura)
    for (let i = this.orbit.length - 1; i >= 0; i--) {
      const it = this.orbit[i], R = d.radius, k = 1 - Math.min(1, it.r / R);
      it.age = (it.age || 0) + dt;
      const lift = Math.min(1, it.age / 0.6);                      // primero se despega del suelo y empieza a flotar
      it.a += dt * (1.2 + 7 * k * k) * lift;                         // gira más rápido cuanto más cerca del centro
      it.r = Math.max(0, it.r - dt * (0.5 + 3.2 * k * k) * lift);    // la succión crece al acercarse
      const hTop = it.debris ? 1.2 + it.size : 2.2;
      it.h = k < 0.7 ? lerp(it.h, hTop * Math.sin(Math.min(1, k / 0.7) * Math.PI * 0.5 + 0.15), Math.min(1, dt * 2)) : it.h - dt * (2 + 6 * (k - 0.7)); // sube flotando y cae por el embudo
      const m = it.mesh;
      m.position.set(at.x + Math.cos(it.a) * it.r, at.y + Math.max(-0.6, it.h), at.z + Math.sin(it.a) * it.r);
      const tumble = 1 + 3 * k;
      m.rotation.x += it.spin.x * dt * tumble; m.rotation.y += it.spin.y * dt * 2 * tumble; m.rotation.z += it.spin.z * dt * tumble;
      const shrink = k > 0.75 ? Math.max(0, 1 - (k - 0.75) / 0.25) : 1;
      m.scale.copy(it.s0).multiplyScalar(Math.max(0.001, (1 - 0.25 * k) * shrink));
      if (Math.random() < dt * 5) g.fx.spray(m.position.x, m.position.y, m.position.z, -Math.sin(it.a) * 2, 0.6, Math.cos(it.a) * 2, 0.7);
      if (it.r < d.coreRadius * 0.6 || shrink <= 0.02) { // absorbido
        g.fx.spray(at.x, at.y + 0.2, at.z, rnd(-1, 1), rnd(1, 3), rnd(-1, 1), 0.9);
        g.fx.sparkle(at.x + rnd(-0.3, 0.3), at.y + 0.3, at.z + rnd(-0.3, 0.3), 0x9ad8ff, 0.6);
        g.scene.remove(m); if (it.debris) { /* geometría y material compartidos */ } else m.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
        this.orbit.splice(i, 1);
        this.absorbed = (this.absorbed || 0) + 1;
      }
    }
    for (let i = 0; i < 2; i++) { const a = this.t * 7 + i * Math.PI, r = 0.6 + Math.random() * 0.6; g.fx.spray(at.x + Math.cos(a) * r, at.y + 0.3, at.z + Math.sin(a) * r, -Math.sin(a) * 2, rnd(4, 7), Math.cos(a) * 2, 1.1); }
  }
  // arranca del suelo rocas, piedras y fragmentos cercanos (del color del terreno) y los atrapa en el remolino
  tearUp(dt) {
    const d = this.def, at = this.at, g = this.g;
    if (!Maelstrom_DEBRIS.geo) {
      Maelstrom_DEBRIS.geo = [new THREE.DodecahedronGeometry(1, 0), new THREE.IcosahedronGeometry(1, 0), new THREE.BoxGeometry(1.6, 0.5, 0.7)];
      Maelstrom_DEBRIS.mat = [0x6a6258, 0x847a6c, 0x5a4a3a, 0x8a6a48].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true }));
    }
    this.tearT = (this.tearT || 0) - dt;
    const alive = this.orbit.filter((o) => o.debris).length;
    if (this.tearT > 0 || alive > 22) return;
    this.tearT = 0.09;
    const a = rnd(0, TAU), r = d.radius * rnd(0.8, 1.25), x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, y = terrainH(x, z);
    const kind = Math.floor(Math.random() * 3), size = kind === 2 ? rnd(0.12, 0.22) : rnd(0.1, 0.32);
    const m = new THREE.Mesh(Maelstrom_DEBRIS.geo[kind], Maelstrom_DEBRIS.mat[kind === 2 ? 2 + Math.floor(Math.random() * 2) : Math.floor(Math.random() * 2)]);
    m.scale.set(size * rnd(0.8, 1.3), size * rnd(0.6, 1), size * rnd(0.8, 1.3));
    m.position.set(x, y + 0.05, z);
    m.castShadow = true;
    g.scene.add(m);
    this.orbit.push({ mesh: m, size, s0: m.scale.clone(), spin: new THREE.Vector3(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)), a, r, h: 0.05, debris: true });
    g.fx.dustPuff(x, y + 0.05, z, 0.6); // la tierra se levanta donde arranca
  }
  // El juego avisa de un golpe bloqueado: la onda recorre la cúpula desde el impacto
  absorb(from) {
    if (!this.shield || this.stageName === 'romper') return false;
    this.shield.impact(from);
    this.sfx('slurp');
    return true;
  }
  // las rocas arrancadas que aún giran se hunden en el núcleo (no salen despedidas: comparten geometría)
  swallowDebris() {
    if (!this.orbit) return;
    for (const it of this.orbit) if (it.debris) this.g.scene.remove(it.mesh);
    this.orbit = this.orbit.filter((it) => !it.debris);
  }
  enterBreak() {
    const d = this.def, p = this.p, at = this.at, g = this.g;
    if (p.waterGuard === this) p.waterGuard = null;
    this.swallowDebris();
    // lo absorbido sale despedido en todas direcciones y cae alrededor
    for (const it of this.orbit || []) { const a = it.a + 0.6; it.vel = new THREE.Vector3(Math.cos(a) * rnd(6, 10), rnd(5, 9), Math.sin(a) * rnd(6, 10)); }
    if (this.orbit && this.orbit.length) dropFlung(g, this.orbit, 8);
    this.orbit = [];
    this.sfx('boom'); this.shake(0.35);
    this.vfx.splash(at.x, at.y + 0.4, at.z, 30, 2);
    this.vfx.ring(at.x, null, at.z, { r0: d.radius * 0.6, r1: d.radius * 1.8, dur: 0.9, color: 0x5ac8ff });
    this.vfx.ring(at.x, null, at.z, { r0: 0.5, r1: d.radius * 1.1, dur: 0.6, color: 0xbfeaff });
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.fx.spray(p.pos.x + Math.cos(a) * d.shieldR, p.pos.y + rnd(0.3, 2), p.pos.z + Math.sin(a) * d.shieldR, Math.cos(a) * rnd(4, 7), rnd(1, 4), Math.sin(a) * rnd(4, 7), 1.2); }
    wetGround(g, at.x, at.z, d.radius * 0.8, 10);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; wetGround(g, at.x + Math.cos(a) * d.radius * 0.9, at.z + Math.sin(a) * d.radius * 0.9, rnd(1.4, 2.2), rnd(7, 10)); }
    for (const t of this.combat.inCircle(at.x, at.z, d.radius)) {
      this.hit(t, d.collapseDamage);
      const { dx, dz } = this.awayFrom(t, at.x, at.z);
      this.combat.push(t, dx || 0.1, dz, d.collapseForce);
    }
    if (this.doused) ui.banner('good', `💧 ¡El remolino apaga ${this.doused} ${this.doused > 1 ? 'focos' : 'foco'}!`, `+${30 * this.doused} puntos`);
  }
  dispose() {
    this.swallowDebris();
    if (this.orbit && this.orbit.length) { dropFlung(this.g, this.orbit, 6); this.orbit = []; }
    super.dispose();
  }
  cleanup() {
    if (this.p.waterGuard === this) this.p.waterGuard = null;
    if (this.mm0 != null) { this.p.moveMul = this.mm0; this.mm0 = null; }   // recupera su velocidad normal
    if (this._script) { this.script(false); this.p.vy = 0; }
  }
}

export const POWER_CLASSES = {
  geyser: GeyserSkill, blacklava: BlackLavaSkill,
  umbra: UmbraSkill, penumbra: PenumbraSkill, bloodmoon: BloodMoonSkill,
  mirage: MirageSkill, ears: FlightSkill, flight: FlightSkill,
  aurora: AuroraSkill, solstice: SolsticeSkill,
  rock: RockSkill, obsidian: ObsidianSkill, giant: GiantSkill,
  tsunami: TsunamiSkill, maelstrom: MaelstromSkill,
};
