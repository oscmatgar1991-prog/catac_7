/* BRAZOS HIDRÁULICOS DE RESCATE (premio de Avalancha Roca · sustituyen al gato hidráulico)
   Un módulo en la espalda del héroe guarda dos brazos mecánicos con pistones visibles. Junto a un obstáculo (los mismos que ya existen en el
   mundo: ramas, troncos, montones de piedras y tablones) o junto a una persona atrapada, E los despliega:
     · LEVANTAR  (troncos, rocas, montones) → la garra agarra el bloque, lo eleva y lo aparta del camino
     · CORTAR    (ramas y estructuras de madera) → la cizalla hidráulica corta y separa la pieza
     · LIBERAR   → si hay alguien atrapado, retira uno a uno los escombros que lo bloquean
   Solo actúan sobre obstáculos del mundo (world.obstacles); nada más se puede levantar.
   Límites: depósito de presión (cada maniobra gasta; se recarga despacio) y sobrecalentamiento (si se encadenan maniobras se bloquea hasta enfriar). */
import * as THREE from 'three';
import { ui } from './ui.js';
import { Audio3D as audio } from './audio.js';
import { terrainH } from './terrain.js';

export const BRAZOS = { press: 100, liftCost: 34, cutCost: 22, regen: 5, heatPer: 34, cool: 9, lock: 8, reach: 3.3, near: 3.7 };

const mat = (color, { metal = 0.1, rough = 0.6, emissive = 0, ei = 0 } = {}) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive, emissiveIntensity: ei });
const add = (geo, m, parent, o = {}) => {
  const x = new THREE.Mesh(geo, m);
  x.position.set(o.x || 0, o.y || 0, o.z || 0); x.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); x.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
  parent.add(x);
  return x;
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* un tramo: cilindro de acero a lo largo de +Z con pistón (barril + vástago) y juntas */
function segment(len, r, STEEL, ORANGE, DARK) {
  const g = new THREE.Group();
  add(new THREE.CylinderGeometry(r, r * 1.08, len, 12), STEEL, g, { z: len / 2, rx: Math.PI / 2 });
  add(new THREE.BoxGeometry(r * 2.4, r * 0.7, len * 0.55), ORANGE, g, { z: len * 0.42, y: r * 1.05 });                   // carcasa industrial
  // pistón hidráulico paralelo al tramo
  const barrel = add(new THREE.CylinderGeometry(r * 0.52, r * 0.52, len * 0.5, 10), DARK, g, { z: len * 0.32, y: -r * 1.35, rx: Math.PI / 2 });
  const rod = add(new THREE.CylinderGeometry(r * 0.26, r * 0.26, len * 0.5, 8), STEEL, g, { z: len * 0.7, y: -r * 1.35, rx: Math.PI / 2 });
  g.userData = { barrel, rod };
  return g;
}

/* modelo: módulo dorsal + dos brazos articulados con garra y cizalla intercambiables */
export function buildBrazos() {
  const g = new THREE.Group();
  const STEEL = mat(0xaab4c0, { metal: 0.95, rough: 0.3 }), DARK = mat(0x23272e, { metal: 0.85, rough: 0.4 }), ORANGE = mat(0xe8801a, { metal: 0.5, rough: 0.45, emissive: 0x3a1a00, ei: 0.2 });
  const pack = new THREE.Group(); g.add(pack);
  add(new THREE.BoxGeometry(0.34, 0.26, 0.12), DARK, pack);
  add(new THREE.BoxGeometry(0.3, 0.1, 0.05), ORANGE, pack, { y: 0.06, z: -0.06 });
  add(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 14), STEEL, pack, { x: 0, y: -0.14, z: -0.04, rz: Math.PI / 2 });         // depósito hidráulico
  const gauge = add(new THREE.CircleGeometry(0.028, 16), mat(0x111111, { emissive: 0x2cff88, ei: 1.2 }), pack, { x: 0.09, y: 0.0, z: -0.062, ry: Math.PI });
  const heat = add(new THREE.CircleGeometry(0.02, 12), mat(0x111111, { emissive: 0xff5a1a, ei: 0.2 }), pack, { x: -0.09, y: 0.0, z: -0.062, ry: Math.PI });
  const arms = [];
  for (const s of [-1, 1]) {
    const root = new THREE.Group(); root.position.set(s * 0.2, 0.06, 0.04); g.add(root);
    add(new THREE.SphereGeometry(0.052, 14, 10), STEEL, root);
    const seg1 = segment(1, 0.058, STEEL, ORANGE, DARK), seg2 = segment(1, 0.05, STEEL, ORANGE, DARK);
    root.add(seg1); // seg1 y seg2 cuelgan de la raíz (el tipo de IK los coloca en coordenadas del módulo)
    const elbow = new THREE.Group(); g.add(elbow); elbow.add(seg2);
    add(new THREE.SphereGeometry(0.048, 14, 10), DARK, elbow);
    // cabezal con herramientas intercambiables: garra (2 mandíbulas) y cizalla (2 hojas)
    const head = new THREE.Group(); head.visible = true;
    const wrist = new THREE.Group(); wrist.add(head); g.add(wrist);
    add(new THREE.CylinderGeometry(0.04, 0.05, 0.1, 12), STEEL, head, { z: 0.05, rx: Math.PI / 2 });
    const claw = new THREE.Group(); head.add(claw);
    const jaws = [-1, 1].map((j) => { const p = new THREE.Group(); p.position.set(0, 0, 0.1); claw.add(p); add(new THREE.BoxGeometry(0.035, 0.05, 0.26), DARK, p, { x: j * 0.06, z: 0.13 }); add(new THREE.BoxGeometry(0.035, 0.07, 0.06), ORANGE, p, { x: j * 0.06 - j * 0.02, z: 0.26 }); return p; });
    const cutter = new THREE.Group(); head.add(cutter); cutter.visible = false;
    const blades = [-1, 1].map((j) => { const p = new THREE.Group(); p.position.set(0, 0, 0.1); cutter.add(p); add(new THREE.BoxGeometry(0.02, 0.09, 0.24), STEEL, p, { x: j * 0.03, z: 0.12 }); add(new THREE.BoxGeometry(0.012, 0.1, 0.05), mat(0xe8e8e8, { metal: 1, rough: 0.15 }), p, { x: j * 0.03, z: 0.25 }); return p; });
    arms.push({ s, root, seg1, seg2, elbow, wrist, claw, jaws, cutter, blades });
  }
  g.userData = { pack, arms, gauge, heat, L1: 0.55, L2: 0.55 };
  return g;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
/* coloca los brazos para que cada punta llegue a su objetivo (coordenadas locales del módulo); ext = 0 (plegados) … 1 (extendidos) */
export function poseBrazos(model, tips, ext, tool, grip, t) {
  const U = model.userData, L = (0.42 + 0.62 * ext);
  U.arms.forEach((A, i) => {
    const R = A.root.position;
    let tip = tips[i];
    // plegados: la punta queda junto al módulo
    if (ext < 0.02) tip = _a.set(R.x * 1.2, R.y + 0.14, R.z - 0.22);
    const to = _b.copy(tip).sub(R), dist = clamp(to.length(), 0.16, 2 * L - 0.02), dir = to.normalize();
    const cosA = (L * L + dist * dist - L * L) / (2 * L * dist), a = Math.acos(clamp(cosA, -1, 1));
    // el codo se dobla hacia arriba y hacia fuera
    const side = _c.copy(_up).addScaledVector(dir, -_up.dot(dir)); if (side.lengthSq() < 1e-4) side.set(0, 0, 1);
    side.normalize();
    const E = _d.copy(R).addScaledVector(dir, Math.cos(a) * L).addScaledVector(side, Math.sin(a) * L);
    const T = _a.copy(R).addScaledVector(dir, dist);
    // tramo 1: de la raíz al codo (el hijo seg1 está en la raíz, que ya está en R: se orienta en local)
    const q1 = new THREE.Quaternion().setFromRotationMatrix(_m.lookAt(R, E, _up));
    A.seg1.position.set(0, 0, 0); A.seg1.quaternion.copy(q1); A.seg1.scale.set(1, 1, R.distanceTo(E));
    A.elbow.position.copy(E);
    const q2 = new THREE.Quaternion().setFromRotationMatrix(_m.lookAt(E, T, _up));
    A.seg2.position.set(0, 0, 0); A.seg2.quaternion.copy(q2); A.seg2.scale.set(1, 1, E.distanceTo(T));
    A.wrist.position.copy(T); A.wrist.quaternion.copy(q2);
    A.claw.visible = tool === 'garra'; A.cutter.visible = tool === 'cizalla';
    const open = 0.55 * (1 - grip);               // grip 1 = cerrada
    A.jaws.forEach((p, k) => { p.rotation.y = (k ? 1 : -1) * open; });
    const cut = 0.45 * (0.5 + 0.5 * Math.sin(t * 22)) * (grip > 0.5 ? 1 : 0.1);
    A.blades.forEach((p, k) => { p.rotation.y = (k ? 1 : -1) * (0.05 + cut); });
    // los pistones se alargan con la extensión
    for (const sg of [A.seg1, A.seg2]) sg.userData.rod.position.z = 1 * (0.55 + 0.25 * ext);
  });
}

export class Brazos {
  constructor(g) {
    this.g = g;
    this.state = 'idle';       // idle | deploy | work | retract
    this.p = BRAZOS.press; this.heat = 0; this.lock = 0;
    this.tipW = [new THREE.Vector3(), new THREE.Vector3()];
    this.ext = 0; this.grip = 0; this.tool = 'garra';
    this.job = null; this.queue = [];
    this.t = 0; this.st = 0;
    this.debris = [];
    this.mark = null;
  }
  reset() {
    for (const d of this.debris) { if (d.g.parent) d.g.parent.remove(d.g); } this.debris = [];
    if (this.mark) this.mark.visible = false; this.state = 'idle'; this.p = BRAZOS.press; this.heat = 0; this.lock = 0; this.ext = 0; this.grip = 0; this.job = null; this.queue = []; }
  get busy() { return this.state !== 'idle'; }

  /* obstáculo vivo más cercano dentro del alcance */
  nearestObstacle() {
    const g = this.g, p = g.player.pos;
    let best = null, bd = BRAZOS.near;
    for (const o of g.world.obstacles) {
      if (!o.alive) continue;
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  kindOf(o) { return o.kind === 'branch' ? 'cut' : 'lift'; }   // ramas → cizalla · troncos, rocas y montones → garra
  costOf(o) { return this.kindOf(o) === 'cut' ? BRAZOS.cutCost : BRAZOS.liftCost; }
  ready(o) {
    if (this.lock > 0 || this.heat >= 100) return { ok: false, msg: `Brazos sobrecalentados · ${Math.ceil(this.lock || BRAZOS.lock)} s` };
    if (this.p < this.costOf(o)) return { ok: false, msg: 'Presión hidráulica baja: espera a que se recargue' };
    return { ok: true };
  }
  /* E: liberar a una persona atrapada (todos sus escombros, uno a uno) o retirar el obstáculo cercano */
  start(victim) {
    const g = this.g;
    if (this.busy) return true;
    const list = victim ? victim.blockers.filter((o) => o.alive) : [this.nearestObstacle()].filter(Boolean);
    if (!list.length) return false;
    const r = this.ready(list[0]);
    if (!r.ok) { ui.banner('find', '🦾 Brazos hidráulicos', r.msg); audio.tone(180, 0.12, 'sawtooth', 0.06); return true; }
    this.queue = list; this.victim = victim || null;
    this.next(); this.state = 'deploy'; this.st = 0;
    audio.tone(220, 0.1, 'square', 0.08);
    return true;
  }
  next() {
    const o = this.queue.shift();
    if (!o) { this.job = null; return false; }
    this.job = { o, kind: this.kindOf(o), t: 0, from: new THREE.Vector3(o.g.position.x, o.g.position.y, o.g.position.z), done: false, ry0: o.g.rotation.y };
    this.tool = this.job.kind === 'cut' ? 'cizalla' : 'garra';
    this.p -= this.costOf(o); this.heat += BRAZOS.heatPer;
    return true;
  }

  update(dt) {
    const g = this.g, p = g.player;
    this.t += dt; this.dt = dt;
    this.p = Math.min(BRAZOS.press, this.p + BRAZOS.regen * dt * (this.busy ? 0.3 : 1));
    this.heat = Math.max(0, this.heat - BRAZOS.cool * dt);
    if (this.lock > 0) { this.lock = Math.max(0, this.lock - dt); if (this.lock <= 0) { this.heat = 20; ui.banner('good', '🦾 Brazos enfriados', 'Listos de nuevo'); } }
    else if (this.heat >= 100) { this.lock = BRAZOS.lock; ui.banner('find', '🔥 ¡Brazos sobrecalentados!', `Bloqueados ${BRAZOS.lock} s para enfriar`); }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i]; d.ttl -= dt;
      if (d.ttl < 1.5) d.g.scale.setScalar(Math.max(0.001, d.ttl / 1.5));
      if (d.ttl <= 0) { if (d.g.parent) d.g.parent.remove(d.g); this.debris.splice(i, 1); }
    }
    // objetos compatibles: con los brazos listos, un anillo marca el obstáculo que se puede levantar o cortar
    const near = g.prem.t.gato > 0 && g.state === 'playing' && !this.busy ? this.nearestObstacle() : null;
    if (!this.mark) {
      this.mark = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 40), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
      this.mark.rotation.x = -Math.PI / 2; this.mark.visible = false; g.scene.add(this.mark);
    }
    this.mark.visible = !!near;
    if (near) { const gp = near.g.position; this.mark.position.set(near.x, terrainH(near.x, near.z) + 0.1, near.z); this.mark.scale.setScalar(Math.max(1.1, (near.r || near.w || 1.2) * 0.9) * (1 + 0.06 * Math.sin(this.t * 6))); this.mark.material.opacity = 0.55 + 0.25 * Math.sin(this.t * 6); }
    const it = g.equipo && g.equipo.items.gato;
    if (!it) return;
    const model = it.obj;
    if (g.state !== 'playing') { if (this.busy) this.reset(); }
    // indicadores del módulo
    const U = model.userData; U.gauge.material.emissiveIntensity = 0.3 + 1.4 * (this.p / BRAZOS.press); U.gauge.material.emissive.setHex(this.p < 30 ? 0xff4a2a : 0x2cff88);
    U.heat.material.emissiveIntensity = 0.2 + 2.2 * Math.min(1, this.heat / 100);
    if (!this.busy) { this.ext = Math.max(0, this.ext - dt * 3); this.grip = 0; if (this.ext > 0.001) this.pose(model, null); return; }
    // ---- máquina de estados ----
    this.st += dt;
    const J = this.job;
    if (this.state === 'deploy') {
      this.ext = Math.min(1, this.st / 0.55);
      if (J) this.aim(J.o.g.position, 0);
      if (this.st >= 0.6) { this.state = 'work'; this.st = 0; if (J) J.t = 0; }
    } else if (this.state === 'work' && J) {
      J.t += dt;
      const o = J.o, t = J.t;
      if (J.kind === 'lift') this.workLift(J, t); else this.workCut(J, t);
      if (J.done) {
        const grp = o.g, keep = J.kind === 'lift' ? grp.position.clone() : null;
        g.world.breakObstacle(o);
        if (keep) { grp.position.copy(keep); g.scene.add(grp); this.debris.push({ g: grp, ttl: 14 }); } // el bloque apartado queda en el suelo un rato y se desvanece
        for (let i = 0; i < 14; i++) g.fx.sparkle(o.x + (Math.random() - 0.5) * 2, p.pos.y + 0.4 + Math.random(), o.z + (Math.random() - 0.5) * 2, 0xc4cfdc, 2.4);
        g.chase.shake(0.12);
        if (this.victim && !this.queue.length) ui.banner('good', '🦾 ¡Liberado!', 'Los brazos hidráulicos retiran los escombros');
        if (this.queue.length) { this.next(); this.st = 0; this.state = 'deploy'; this.ext = 1; } else { this.job = null; this.state = 'retract'; this.st = 0; }
      }
    } else if (this.state === 'retract') {
      this.ext = Math.max(0, 1 - this.st / 0.5); this.grip = Math.max(0, this.grip - dt * 3);
      if (this.st >= 0.55) { this.state = 'idle'; this.ext = 0; this.job = null; }
    }
    this.pose(model, J ? J.tipOverride : null);
  }

  // punta de cada brazo: sobre el obstáculo (agarra por los dos lados)
  aim(pt, lift) {
    const p = this.g.player.pos, dx = pt.x - p.x, dz = pt.z - p.z, d = Math.hypot(dx, dz) || 1, nx = -dz / d, nz = dx / d;
    const yb = pt.y + 0.55 + lift;
    this.tipW[0].set(pt.x + nx * 0.9, yb, pt.z + nz * 0.9);
    this.tipW[1].set(pt.x - nx * 0.9, yb, pt.z - nz * 0.9);
    this._aimed = true;
  }
  workLift(J, t) {
    const o = J.o, g = this.g, p = g.player.pos;
    const dx = J.from.x - p.x, dz = J.from.z - p.z, d = Math.hypot(dx, dz) || 1, ox = dx / d, oz = dz / d;
    const ss = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
    // 0–.5 se acerca y agarra · .5–1.0 eleva y acerca el bloque · 1.0–1.7 lo transporta 3 m a un lado (se balancea con el movimiento del héroe)
    // · 1.7 suelta: cae con gravedad, rebota una vez y se asienta (2.7 s en total)
    const grab = clamp(t / 0.45, 0, 1), a = ss((t - 0.5) / 0.5), b = ss((t - 1.0) / 0.7);
    const carry = Math.min(d, 1.9), cx = p.x + ox * carry, cz = p.z + oz * carry, nx = -oz, nz = ox;
    if (t < 1.7) {
      const x = J.from.x + (cx - J.from.x) * a + nx * 3.2 * b, z = J.from.z + (cz - J.from.z) * a + nz * 3.2 * b;
      const y = J.from.y + 1.25 * a - 0.2 * b;
      // péndulo: el peso se balancea contra el movimiento del héroe y al cambiar de dirección
      const vx = g.player.vx || 0, vz = g.player.vz || 0;
      J.sw = J.sw || { x: 0, z: 0 };
      J.sw.x += ((-vz * 0.06) - J.sw.x) * Math.min(1, (this.dt || 0.016) * 4); J.sw.z += ((vx * 0.06) - J.sw.z) * Math.min(1, (this.dt || 0.016) * 4);
      o.g.position.set(x, y, z);
      o.g.rotation.x = J.sw.x + Math.sin(t * 5) * 0.015 * a; o.g.rotation.z = Math.sin(a * Math.PI) * 0.12 + J.sw.z;
      J.rel = { x, y, z, vy: 0, bounced: false, rx: o.g.rotation.x, rz: o.g.rotation.z };
      this.grip = grab;
      if (t > 0.5 && t < 0.56) audio.tone(140, 0.2, 'sawtooth', 0.08);
    } else {
      const R = J.rel, dt = this.dt || 0.016;
      R.vy -= 14 * dt; R.y += R.vy * dt;
      const floor = terrainH(R.x, R.z) + (J.from.y - terrainH(J.from.x, J.from.z));
      if (R.y <= floor) {
        R.y = floor;
        if (!R.bounced) { R.bounced = true; R.vy = Math.abs(R.vy) * 0.28; g.chase.shake(0.18); for (let i = 0; i < 12; i++) { g.fx.dustPuff(R.x, floor + 0.3, R.z, 0.9); g.fx.rock(R.x, floor + 0.4, R.z); } audio.tone(90, 0.25, 'sawtooth', 0.1); }
        else R.vy = 0;
      }
      R.rx += (0.08 * Math.sin(J.from.x) - R.rx) * Math.min(1, dt * 3); R.rz += (0.1 * Math.cos(J.from.z) - R.rz) * Math.min(1, dt * 3);
      o.g.position.set(R.x, R.y, R.z); o.g.rotation.x = R.rx; o.g.rotation.z = R.rz;
      this.grip = Math.max(0, 1 - (t - 1.7) / 0.4);
      if (t > 2.7) J.done = true;
    }
    this.aim(o.g.position, 0);
  }
  workCut(J, t) {
    const o = J.o, g = this.g;
    this.grip = clamp(t / 0.35, 0, 1);
    this.aim(J.from, 0);
    // la rama tiembla bajo la cizalla; chispas y astillas; a los 1.3 s se separa
    o.g.position.set(J.from.x + (Math.random() - 0.5) * 0.04, J.from.y, J.from.z + (Math.random() - 0.5) * 0.04);
    if (t > 0.35 && Math.random() < (this.dt || 0.016) * 40) g.fx.sparkle(J.from.x + (Math.random() - 0.5) * 0.6, J.from.y + 0.7, J.from.z + (Math.random() - 0.5) * 0.6, 0xffd070, 2);
    if (t > 0.9) { const k = clamp((t - 0.9) / 0.4, 0, 1); o.g.scale.setScalar(1 - 0.35 * k); o.g.position.y = J.from.y - 0.15 * k; }
    if (t > 1.4) J.done = true;
  }
  pose(model, tipOverride) {
    // las puntas están en mundo → local del módulo
    model.updateMatrixWorld(true);
    const tips = this._aimed ? this.tipW.map((w) => model.worldToLocal(w.clone())) : [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0)];
    poseBrazos(model, tips, this.ext, this.tool, this.grip, this.t);
  }
}
