import * as THREE from 'three';
import { Orc } from './orcs.js';
import { bloquea } from './colision_actor.js';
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
    if (bloquea(w, it.x, it.z, 0.7, y, 1.8)) continue; // nadie nace metido en una roca, un árbol o una pared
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
    const w = combat.game.world;
    this.seco = !w.hasWater || spot.y > w.waterY; // los puestos en seco salen a la orilla si el agua los cubre
    this.orilla = null;
  }
  // no sale de su zona: al llegar al límite se planta (no se queda dando pasos)
  acotar(x, z) {
    if (this.orilla) return { x, z };
    const dx = x - this.home.x, dz = z - this.home.z, d = Math.hypot(dx, dz), max = LEASH - 0.3;
    return d > max ? { x: this.home.x + (dx / d) * max, z: this.home.z + (dz / d) * max } : { x, z };
  }
  dentro(x, z) { return !!this.orilla || Math.hypot(x - this.home.x, z - this.home.z) <= LEASH - 0.2; } // las rutas no salen de su zona
  // además de las paredes: desniveles y objetos que no puede subir, y muros del castillo
  tramo(x0, z0, x, z, piso) {
    const base = super.tramo(x0, z0, x, z, piso);
    if (base === null || this.orilla) return base;
    const g = this.combat.game, y = g.player.floorY(x, z, piso + 1.2);
    if (Math.abs(y - piso) > 1.3 || Math.abs(y - this.home.y) > DY + 1) return null;
    return g.world.sc.castillo && this.pared(x, z, y) ? null : y;
  }
  pisoActual() { return this.last.y; }
  pared(x, z, y) {
    return this.combat.game.world.solidsNear(x - 0.3, x + 0.3, z - 0.3, z + 0.3, []).some((s) => s.tag !== 'tree' && s.y0 < y + 1.5 && s.y1 > y + 0.8 && x > s.x0 - 0.3 && x < s.x1 + 0.3 && z > s.z0 - 0.3 && z < s.z1 + 0.3);
  }
  // punto seco más cercano
  buscarOrilla() {
    const g = this.combat.game, nivel = g.world.waterY;
    for (let r = 2; r <= 60; r += 2) for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2, x = this.pos.x + Math.sin(a) * r, z = this.pos.z + Math.cos(a) * r;
      const y = g.player.floorY(x, z, this.pos.y + 3);
      if (y > nivel + 0.3) return new THREE.Vector3(x, y, z);
    }
    return null;
  }
  target() {
    return this.orilla ? { pos: this.orilla, R: 0, patrol: true } : super.target();
  }
  update(dt) {
    if (this.dead) return;
    const p = this.combat.game.player, w = this.combat.game.world, floorY = this.last.y;
    if (this.seco && w.hasWater) {
      if (!this.orilla && floorY < w.waterY - 0.45) this.orilla = this.buscarOrilla();
      if (this.orilla) {
        this.atkCd = Math.max(this.atkCd, 0.4);
        if (this.orilla.y < w.waterY + 0.1) this.orilla = this.buscarOrilla(); // el agua siguió subiendo
        else if (Math.hypot(this.pos.x - this.orilla.x, this.pos.z - this.orilla.z) < 1.6) { this.home = this.orilla.clone(); this.orilla = null; } // nuevo puesto, en seco
      }
    }
    super.update(dt);
    if (this.dead) return;
    // pisa el suelo real (cima, plataforma, fondo de la laguna...) y no se aleja ni cae de la zona del huevo
    let y = p.floorY(this.pos.x, this.pos.z, floorY + 1.2);
    // dentro del castillo las paredes son sólidos: no se atraviesan
    // (red de seguridad para empujones y atracciones; al caminar ya lo evita `tramo`)
    const pared = this.combat.game.world.sc.castillo && this.pared(this.pos.x, this.pos.z, y);
    const fuera = Math.abs(y - floorY) > 1.3 || Math.abs(y - this.home.y) > DY + 1 || Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > LEASH;
    if (pared || (!this.orilla && fuera)) {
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

// ¿se puede ir andando en línea recta de (x0, z0) a (x1, z1) sin chocar con nada ni saltar desniveles?
function aPie(game, x0, z0, x1, z1, piso) {
  const p = game.player, w = game.world, n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4);
  for (let i = 1; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n, y = p.floorY(x, z, piso + 1.2);
    if (Math.abs(y - piso) > 0.9) return false;
    // (junto al propio huevo puede haber un pedestal: el primer metro no cuenta)
    if (Math.hypot(x - x0, z - z0) > 1.6 && bloquea(w, x, z, 0.55, y, 1.8)) return false;
    piso = y;
  }
  return true;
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
      // el puesto debe estar despejado y comunicado en línea recta con el huevo: nadie nace dentro de una roca,
      // tras un muro ni al otro lado de una reja
      if (!aPie(game, egg.x, egg.z, x, z, fy)) continue;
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
    if (d.seco == null) d.seco = g.seco; else g.seco = d.seco; // si reaparece bajo el agua, también sale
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
