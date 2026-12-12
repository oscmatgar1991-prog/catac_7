import * as THREE from 'three';
import { Orc } from './orcs.js';
import { EJERCITO, modeloEnemigo } from './enemigos.js';
import { terrainH } from './terrain.js';
import { ui } from './ui.js';

/* GUARDIA DEL HUEVO: en cada mundo, 3 soldados y 1 jefe de soldados custodian el huevo. El huevo no se puede recoger
   (scenarios/campfire_rt.js) hasta derrotarlos a todos, el jefe incluido. */
const LEASH = 10, DY = 2.2;

class Guardian extends Orc {
  constructor(combat, spot, home, jefe, glb) {
    super(combat, spot.x, spot.z, home, jefe, glb);
    this.guard = true;
    this.pos.y = spot.y; this.group.position.copy(this.pos);
    this.last = this.pos.clone();
  }
  update(dt) {
    if (this.dead) return;
    const p = this.combat.game.player, floorY = this.last.y;
    super.update(dt);
    if (this.dead) return;
    // pisa el suelo real (cima, plataforma, fondo de la laguna...) y no se aleja ni cae de la zona del huevo
    let y = p.floorY(this.pos.x, this.pos.z, floorY + 1.2);
    if (Math.abs(y - floorY) > 1.3 || Math.abs(y - this.home.y) > DY + 1 || Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > LEASH) {
      this.pos.x = this.last.x; this.pos.z = this.last.z; y = floorY; this.vel.set(0, 0, 0);
      this.group.position.x = this.pos.x; this.group.position.z = this.pos.z;
    }
    this.group.position.y += y - this.pos.y;
    this.pos.y = y;
    this.last.copy(this.pos);
  }
}

// puntos con suelo a la altura del huevo, repartidos a su alrededor
function spots(game, egg, n) {
  const p = game.player, out = [];
  const fy = p.floorY(egg.x, egg.z, egg.y);
  for (const tol of [0.8, 1.4, DY]) {
    for (const r of [4, 5.5, 3, 7, 2]) for (let k = 0; k < 12 && out.length < n; k++) {
      const a = k * Math.PI * (7 / 12) + r, x = egg.x + Math.sin(a) * r, z = egg.z + Math.cos(a) * r;
      const y = p.floorY(x, z, fy + 1.5);
      if (Math.abs(y - fy) > tol || out.some((o) => Math.hypot(o.x - x, o.z - z) < 2)) continue;
      out.push(new THREE.Vector3(x, y, z));
    }
    if (out.length >= n) break;
  }
  while (out.length < n) out.push(new THREE.Vector3(egg.x + out.length - 1.5, fy, egg.z + 1.5));
  return { fy, list: out };
}

export class EggGuard {
  constructor(game) {
    this.game = game; this.list = []; this.egg = null; this.cleared = false; this.hintT = 0;
    const id = game.mission && game.mission.id;
    const egg = game.levelRt && game.levelRt.items.find((it) => it.kind === 'medal' && !it.taken);
    if (!egg || !EJERCITO[id]) { this.cleared = true; return; }
    this.egg = egg;
    const { fy, list } = spots(game, egg, 4);
    const home = new THREE.Vector3(egg.x, fy, egg.z);
    const e = EJERCITO[id];
    this.defs = list.map((s, i) => ({ spot: s, home, jefe: i === 0, glb: i && e.guard ? e.guard : modeloEnemigo(id, i === 0) }));
    this.list = this.defs.map((d) => this.make(d));
  }
  make(d) {
    const g = new Guardian(this.game.combat, d.spot, d.home, d.jefe, d.glb);
    g.facing = Math.atan2(d.spot.x - d.home.x, d.spot.z - d.home.z); // miran hacia fuera, de espaldas al huevo
    this.game.combat.orcs.push(g);
    return g;
  }
  update(dt) {
    this.hintT = Math.max(0, this.hintT - dt);
    if (this.cleared) return;
    const orcs = this.game.combat.orcs;
    // un combate contra el jefe de zona vacía los enemigos del mapa: los guardianes no derrotados vuelven
    if (!this.game.boss) for (let i = 0; i < this.list.length; i++) if (!this.list[i].dead && !orcs.includes(this.list[i])) this.list[i] = this.make(this.defs[i]);
    if (this.list.every((o) => o.dead)) {
      this.cleared = true;
      ui.banner('good', '🛡️ ¡Guardia derrotada!', 'Ya puedes rescatar el huevo');
    }
  }
  // el héroe toca el huevo con la guardia en pie
  blocked() {
    if (this.cleared) return false;
    if (!this.hintT) {
      this.hintT = 4;
      const jefe = this.list[0];
      ui.banner('find', '🥚 ¡El huevo está protegido!', jefe.dead ? 'Derrota a los soldados que quedan' : `Derrota a ${jefe.cat.name} y a sus soldados`);
    }
    return true;
  }
  dispose() { this.list = []; this.cleared = true; }
}
