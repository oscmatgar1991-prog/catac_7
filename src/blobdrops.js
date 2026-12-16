/*
   BLOBS DE ÉTER SOLTADOS EN COMBATE (enemigos derrotados y jefes de zona).
   Usan el mismo modelo de Blob del mundo y la misma energía que los del mapa (ENERGY.blob); no cuentan para la
   colección del nivel. Un solo lote instanciado para todos: se reutiliza, no crea geometría por cada Blob.
*/
import * as THREE from 'three';
import { FruitBatch, FRUIT_BY_LEVEL } from './fruits.js';
import { glowSprite } from './blobfx.js';
import { Audio3D as audio } from './audio.js';

const CAP = 40;
const LIFE = 30;            // s en el suelo antes de desaparecer
const MAGNET = 3.2;         // a esta distancia vuelan hacia el héroe
const COLOR = 0x6fe8ff;
const rnd = (a, b) => a + Math.random() * (b - a);

// JEFES DE ZONA: fracciones de vida que, al bajar de ellas, sueltan un Blob (más 2 al cambiar de fase)
const BOSS_MARKS = [0.85, 0.7, 0.55, 0.4, 0.25, 0.1];

export class BlobDrops {
  constructor(game) {
    this.g = game;
    this.list = [];
    this.batch = null;
    this.fruit = null;
    this.glows = [];
    this.group = new THREE.Group();
    this.t = 0;
    this.boss = null;
  }

  // cada mundo usa su propio Blob
  setLevel(levelId) {
    const fruit = FRUIT_BY_LEVEL[levelId] || 'blob_campfire';
    this.clear();
    if (fruit !== this.fruit) {
      if (this.batch) this.group.remove(this.batch.group);
      this.fruit = fruit;
      this.batch = new FruitBatch(fruit, CAP);
      this.group.add(this.batch.group);
    }
    for (let i = 0; i < CAP; i++) this.batch.hide(i);
    this.batch.commit();
    if (!this.group.parent) this.g.scene.add(this.group);
  }

  clear() {
    for (const b of this.list) { if (this.batch) this.batch.hide(b.i); b.glow.visible = false; }
    this.list.length = 0;
    if (this.batch) this.batch.commit();
    this.boss = null;
  }

  // suelta n Blobs alrededor de un punto: saltan en abanico y se posan en el suelo
  drop(pos, n, { spread = 1.1 } = {}) {
    if (!this.batch) return 0;
    const P = this.g.player, used = new Set(this.list.map((b) => b.i));
    const a0 = Math.random() * Math.PI * 2;
    let made = 0;
    for (let k = 0; k < n; k++) {
      let i = 0; while (i < CAP && used.has(i)) i++;
      if (i >= CAP) break;
      used.add(i);
      const a = a0 + (k / n) * Math.PI * 2, r = spread * rnd(0.8, 1.2);
      let x = pos.x + Math.sin(a) * r, z = pos.z + Math.cos(a) * r;
      let y = P.floorY(x, z, pos.y + 1);
      if (Math.abs(y - pos.y) > 2.5) { x = pos.x; z = pos.z; y = P.floorY(x, z, pos.y + 1); } // ni barrancos ni muros
      let glow = this.glows[i];
      if (!glow) { glow = this.glows[i] = glowSprite(COLOR); this.group.add(glow); }
      this.list.push({ i, glow, t: 0, ph: Math.random() * 6.28, from: new THREE.Vector3(pos.x, pos.y + 0.8, pos.z), to: new THREE.Vector3(x, y + 0.7, z), p: new THREE.Vector3(pos.x, pos.y + 0.8, pos.z), mag: 0 });
      made++;
    }
    if (made) {
      for (let j = 0; j < 10; j++) this.g.fx.sparkle(pos.x + rnd(-0.4, 0.4), pos.y + rnd(0.4, 1.4), pos.z + rnd(-0.4, 0.4), COLOR, 2.6);
      audio.sfx('shimmer');
    }
    return made;
  }

  // DURANTE UN JEFE DE ZONA: Blobs por la vida que se le quita y por cada fase nueva, y uno de auxilio si el héroe
  // se queda sin energía y no hay ninguno en el suelo
  bossRewards(dt) {
    const B = this.g.boss;
    if (!B || B.victory || B.state === 'dead' || B.state === 'enter') return;
    let S = this.boss;
    if (!S || S.ref !== B) S = this.boss = { ref: B, mark: 0, phase: B.phase || 1, dry: 0 };
    const frac = B.hpMax ? B.hp / B.hpMax : 1;
    let n = 0;
    while (S.mark < BOSS_MARKS.length && frac <= BOSS_MARKS[S.mark]) { n++; S.mark++; }
    if ((B.phase || 1) > S.phase) { S.phase = B.phase; n += 2; }
    S.dry = this.g.energy.v < 30 && !this.list.length ? S.dry + dt : 0;
    if (S.dry > 9) { S.dry = 0; n += 1; }
    if (!n) return;
    // caen entre el héroe y el jefe (siempre dentro de la arena), a unos pasos del héroe
    const P = this.g.player.pos, k = 0.3;
    this.drop({ x: P.x + (B.pos.x - P.x) * k + rnd(-1.5, 1.5), y: P.y, z: P.z + (B.pos.z - P.z) * k + rnd(-1.5, 1.5) }, n, { spread: 1.6 });
  }

  update(dt, playing) {
    if (!this.batch) return;
    this.t += dt;
    if (playing) this.bossRewards(dt);
    if (!this.list.length) return;
    const g = this.g, P = g.player.pos, camQ = g.camera.quaternion;
    for (let n = this.list.length - 1; n >= 0; n--) {
      const b = this.list[n];
      b.t += dt;
      const k = Math.min(1, b.t / 0.55);
      if (k < 1) { b.p.lerpVectors(b.from, b.to, k); b.p.y += Math.sin(k * Math.PI) * 1.3; }
      const dx = P.x - b.p.x, dy = P.y + 0.9 - b.p.y, dz = P.z - b.p.z, d = Math.hypot(dx, dy, dz);
      if (playing && b.t > 0.45 && (b.mag || d < MAGNET)) { // imán: acelera hasta el héroe
        b.mag += dt * 22;
        const step = Math.min(1, ((4 + b.mag) * dt) / Math.max(0.001, d));
        b.p.x += dx * step; b.p.y += dy * step; b.p.z += dz * step;
      } else if (k >= 1) b.p.set(b.to.x, b.to.y + Math.sin(this.t * 3 + b.ph) * 0.12, b.to.z);
      const got = playing && b.t > 0.45 && d < 0.9;
      if (got || b.t > LIFE) {
        if (got) this.collect(b);
        this.batch.hide(b.i); b.glow.visible = false;
        this.list.splice(n, 1);
        continue;
      }
      const blink = b.t > LIFE - 5 && Math.sin(b.t * 14) < 0 ? 0.55 : 1; // aviso antes de desaparecer
      this.batch.set(b.i, b.p.x, b.p.y, b.p.z, this.t * 1.8 + b.ph, (0.6 + 0.4 * k) * blink, this.t, b.ph, camQ);
      b.glow.visible = true;
      b.glow.position.copy(b.p);
      b.glow.scale.setScalar(1.5 + 0.2 * Math.sin(this.t * 6 + b.ph));
    }
    this.batch.commit();
  }

  collect(b) {
    const g = this.g, P = g.player.pos;
    audio.sfx('blob');
    g.energy.gain();
    for (let j = 0; j < 8; j++) g.fx.sparkle(P.x + rnd(-0.4, 0.4), P.y + rnd(0.5, 1.7), P.z + rnd(-0.4, 0.4), COLOR, 3);
    g.vfx.ring(P.x, null, P.z, { r0: 0.2, r1: 1.4, dur: 0.35, color: COLOR });
  }
}
