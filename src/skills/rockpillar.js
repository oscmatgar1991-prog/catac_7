import * as THREE from 'three';
import { Skill, lerp, clamp } from './base.js';
import { Audio3D as audio } from '../audio.js';
import { ui } from '../ui.js';

/* ======================================================================
   JAGLION — ROCA EMERGENTE (botón de la Transformación en Roca, DOBLE pulsación)
   (Antes era el pilar de Dona al pulsar su velocidad quieta; Dona conserva solo el subterranismo.)
   Fases:
   1 APOYO     (0,35 s) Jaglion flexiona las patas; el suelo se agrieta a sus pies.
   2 EMERGE    la roca sube de debajo del terreno de forma continua y lo eleva.
   3 CORONA    al llegar arriba se yergue, estable sobre la roca (es un sólido: se puede estar encima y bajar).
   Sin sacudidas de cámara, temblores ni ondas. La roca se dibuja en rocagfx.js y la mueve el mundo (W.spawnPillar).
   ====================================================================== */
export class RockPillarSkill extends Skill {
  begin() {
    const p = this.p, w = this.g.world;
    if (!w || !w.spawnPillar || p.fly || p.swimming || !p.grounded) {
      if (!p.grounded) ui.banner('find', '🪨', 'Necesitas estar en el suelo para levantar la roca');
      return false;
    }
    this.dur = this.def.quakeT + this.def.riseT + this.def.settleT;
    this.start();
    return true;
  }
  build() {
    const d = this.def;
    return [
      { name: 'temblor', dur: d.quakeT, enter: this.enterQuake, tick: this.tickQuake },
      { name: 'emerge', dur: d.riseT, enter: this.enterRise, tick: this.tickRise },
      { name: 'corona', dur: d.settleT, enter: this.enterTop, tick: this.tickTop },
    ];
  }
  enterQuake() {
    const p = this.p, q = p.pos, gy = p.floorY(q.x, q.z, q.y + 0.5);
    this.at = new THREE.Vector3(q.x, gy, q.z);
    audio.sfx && audio.sfx('rumble');
  }
  tickQuake(dt, k) {
    const q = this.at;
    this.pose.sy = 1 - 0.07 * Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5); // flexiona y se prepara
    if (Math.random() < dt * 16) this.g.fx.dustPuff(q.x + (Math.random() - 0.5) * 2.4, q.y + 0.05, q.z + (Math.random() - 0.5) * 2.4, 0.5);
  }
  enterRise() {
    const d = this.def, p = this.p, q = this.at;
    // la roca sube progresivamente: altura / tiempo de subida
    this.pillar = this.g.world.spawnPillar(q.x, q.z, p.pos.y, { rise: d.height / d.riseT, height: d.height, life: d.life });
    audio.sfx && audio.sfx('avalanche');
  }
  tickRise(dt, k) {
    this.pose.sy = 0.93 + 0.03 * k; // aguanta el empuje con las patas flexionadas
  }
  enterTop() {
    audio.sfx && audio.sfx('land');
    ui.alert('🪨 Roca emergente', 800);
  }
  tickTop(dt, k) {
    // se yergue con suavidad y queda estable sobre la roca
    this.pose.sy = lerp(0.96, 1, clamp(k * 1.4, 0, 1));
  }
}
