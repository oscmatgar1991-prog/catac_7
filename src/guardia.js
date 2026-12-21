import * as THREE from 'three';
import { Orc } from './orcs.js';
import { EJERCITO, modeloEnemigo } from './enemigos.js';
import { CFG } from './terrain.js';
import { ui } from './ui.js';

/* GUARDIA DEL HUEVO: en cada mundo, 3 soldados y 1 jefe de soldados custodian el huevo. El huevo no se puede recoger
   (scenarios/campfire_rt.js) hasta derrotarlos a todos, el jefe incluido. */
const LEASH = 10, DY = 2.2;
// En estos mundos los soldados NO custodian el huevo: se reparten por el mapa y el huevo se recoge libremente
const REPARTIDOS = new Set(['campfire', 'flood', 'fire']);

// puntos de juego repartidos: se toman donde están los blobs (zonas transitables), lejos entre sí, del inicio y del huevo
function zonas(game, n, egg) {
  const p = game.player, w = game.world, S = CFG.START, victims = game.victims || [];
  const cand = [];
  for (const it of game.levelRt.items) {
    if (it.kind !== 'cone') continue;
    const y = p.floorY(it.x, it.z, it.y + 0.5);
    if (w.hasWater && y < w.waterY + 0.2) continue;
    if ([[2, 0], [-2, 0], [0, 2], [0, -2]].some(([ox, oz]) => Math.abs(p.floorY(it.x + ox, it.z + oz, y + 1) - y) > 1.2)) continue;
    if (Math.hypot(it.x - S.x, it.z - S.z) < 20 || (egg && Math.hypot(it.x - egg.x, it.z - egg.z) < 16)) continue;
    if (victims.some((v) => v.root && Math.hypot(v.root.position.x - it.x, v.root.position.z - it.z) < 6)) continue;
    cand.push(new THREE.Vector3(it.x, y, it.z));
  }
  const out = [];
  const far = (c) => (out.length ? Math.min(...out.map((o) => Math.hypot(o.x - c.x, o.z - c.z))) : Math.hypot(c.x - S.x, c.z - S.z));
  while (out.length < n && cand.length) {
    cand.sort((a, b) => far(b) - far(a));
    out.push(cand.shift());
  }
  return out;
}

export class Guardian extends Orc {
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
    // dentro del castillo las paredes son sólidos: no se atraviesan
    const pared = this.combat.game.world.sc.castillo && this.combat.game.world.solidsNear(this.pos.x - 0.3, this.pos.x + 0.3, this.pos.z - 0.3, this.pos.z + 0.3, []).some((s) => s.tag !== 'tree' && s.y0 < y + 1.5 && s.y1 > y + 0.8 && this.pos.x > s.x0 - 0.3 && this.pos.x < s.x1 + 0.3 && this.pos.z > s.z0 - 0.3 && this.pos.z < s.z1 + 0.3);
    if (pared || Math.abs(y - floorY) > 1.3 || Math.abs(y - this.home.y) > DY + 1 || Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > LEASH) {
      this.pos.x = this.last.x; this.pos.z = this.last.z; y = floorY; this.vel.set(0, 0, 0);
      this.group.position.x = this.pos.x; this.group.position.z = this.pos.z;
    }
    // formación abierta (Nieve): se separan entre sí y del héroe, sin salirse del suelo de la zona
    if (this.sep) {
      for (const o of this.combat.orcs) {
        if (o === this || o.dead || !o.guard) continue;
        const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz), min = this.sep + o.sep;
        if (d >= min || d < 1e-3) continue;
        const k = Math.min(min - d, 4 * dt), nx = this.pos.x + (dx / d) * k, nz = this.pos.z + (dz / d) * k;
        const ny = p.floorY(nx, nz, y + 1.2);
        if (Math.abs(ny - y) < 0.4) { this.pos.x = nx; this.pos.z = nz; y = ny; this.group.position.x = nx; this.group.position.z = nz; }
      }
    }
    this.group.position.y += y - this.pos.y;
    this.pos.y = y;
    this.last.copy(this.pos);
  }
}

// puntos con suelo a la altura del huevo, repartidos a su alrededor
function spots(game, egg, n, hueco = 2) {
  const p = game.player, out = [];
  const fy = p.floorY(egg.x, egg.z, egg.y);
  for (const tol of [0.8, 1.4, DY]) {
    for (const r of [4, 5.5, 3, 7, 2]) for (let k = 0; k < 12 && out.length < n; k++) {
      const a = k * Math.PI * (7 / 12) + r, x = egg.x + Math.sin(a) * r, z = egg.z + Math.cos(a) * r;
      const y = p.floorY(x, z, fy + 1.5);
      if (Math.abs(y - fy) > tol || out.some((o) => Math.hypot(o.x - x, o.z - z) < hueco)) continue;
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
    const huevo = game.levelRt && game.levelRt.items.find((it) => it.kind === 'medal' && !it.taken);
    const egg = huevo && (huevo.guardAt || huevo); // (el de la noria se vigila desde abajo)
    if (!EJERCITO[id]) { this.cleared = true; return; }
    if (REPARTIDOS.has(id)) {
      const e = EJERCITO[id];
      this.cleared = true; this.free = true;
      this.defs = zonas(game, 4, egg).map((s, i) => ({ spot: s, home: s.clone(), jefe: i === 0, glb: modeloEnemigo(id, i === 0) || e.soldier }));
      this.list = this.defs.map((d) => this.make(d));
      return;
    }
    if (!egg) { this.cleared = true; return; }
    this.egg = egg;
    const abierto = id === 'ice'; // zona de combate ancha: formación más separada
    const { fy, list } = spots(game, egg, 4, abierto ? 4 : 2);
    const home = new THREE.Vector3(egg.x, fy, egg.z);
    const e = EJERCITO[id];
    this.defs = list.map((s, i) => ({ spot: s, home, sep: abierto ? (i ? 1.2 : 1.7) : 0, slot: abierto ? (i * Math.PI) / 2 : null, jefe: i === 0, glb: i && e.guard ? e.guard : modeloEnemigo(id, i === 0) }));
    this.list = this.defs.map((d) => this.make(d));
  }
  make(d) {
    const g = new Guardian(this.game.combat, d.spot, d.home, d.jefe, d.glb);
    g.sep = d.sep || 0; if (d.slot != null) g.slot = d.slot; // cada uno rodea por su lado
    g.facing = Math.atan2(d.spot.x - d.home.x, d.spot.z - d.home.z); // miran hacia fuera, de espaldas al huevo
    this.game.combat.orcs.push(g);
    return g;
  }
  update(dt) {
    this.hintT = Math.max(0, this.hintT - dt);
    if (this.cleared && !this.free) return;
    const orcs = this.game.combat.orcs;
    // un combate contra el jefe de zona vacía los enemigos del mapa: los guardianes no derrotados vuelven
    if (!this.game.boss) for (let i = 0; i < this.list.length; i++) if (!this.list[i].dead && !orcs.includes(this.list[i])) this.list[i] = this.make(this.defs[i]);
    if (!this.free && this.list.every((o) => o.dead)) {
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
