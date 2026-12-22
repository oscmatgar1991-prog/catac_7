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
import { PAL, Bag, rbox, cyl, ball, torus, fundir } from './gear/kit.js';

export const BRAZOS = { press: 100, liftCost: 34, cutCost: 22, regen: 5, heatPer: 34, cool: 9, lock: 8, reach: 3.3, near: 3.7 };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* un tramo de longitud 1 a lo largo de +Z (la pose lo estira): carcasa, raíles, pistón y línea de luz */
function segment(r, M) {
  const g = new THREE.Group(), bag = new Bag();
  bag.add(rbox(r * 1.25, r * 1.25, 0.9, r * 0.45), M.GR, { z: 0.5 });
  bag.add(rbox(r * 1.95, r * 0.75, 0.5, r * 0.3), M.S, { z: 0.48, y: r * 0.78 });                       // coraza protectora
  bag.add(rbox(r * 0.34, r * 0.16, 0.4, r * 0.08), M.LUZ, { z: 0.48, y: r * 1.2 });                      // conducto luminoso
  for (const x of [-1, 1]) {
    bag.add(rbox(r * 0.3, r * 1.35, 0.6, r * 0.12), M.B, { x: x * r * 0.82, z: 0.46 });                 // placas laterales
    bag.add(cyl(r * 0.17, r * 0.17, 0.72, 8).rotateX(Math.PI / 2), M.K, { x: x * r * 1.12, y: -r * 0.55, z: 0.45 });   // conductos
  }
  for (const z of [0.14, 0.82]) bag.add(rbox(r * 1.8, r * 1.8, 0.07, r * 0.5), M.G, { z });
  bag.into(g);
  // pistón hidráulico bajo el tramo
  const barrel = new THREE.Mesh(cyl(r * 0.34, r * 0.34, 0.42, 10).rotateX(Math.PI / 2), M.K); barrel.position.set(0, -r * 1.2, 0.34); g.add(barrel);
  const rod = new THREE.Group(); rod.add(new THREE.Mesh(cyl(r * 0.18, r * 0.18, 0.4, 8).rotateX(Math.PI / 2), M.S)); rod.position.set(0, -r * 1.2, 0.6); g.add(rod);
  g.userData = { barrel, rod };
  return g;
}

/* articulación: eje dorado con tapas y piloto */
function joint(r, M) {
  const g = new THREE.Group(), bag = new Bag();
  bag.add(cyl(r, r, r * 2.1, 18).rotateZ(Math.PI / 2), M.K);
  for (const x of [-1, 1]) {
    bag.add(cyl(r * 0.72, r * 0.82, r * 0.34, 18).rotateZ(Math.PI / 2), M.S, { x: x * r * 1.14 });
    bag.add(torus(r * 0.5, r * 0.1, 6, 20), M.G, { x: x * r * 1.33, ry: Math.PI / 2 });
    bag.add(ball(r * 0.26, 10, 8), M.LUZ, { x: x * r * 1.3, sx: 0.5 });
  }
  bag.add(torus(r * 1.02, r * 0.13, 6, 22), M.G, { ry: Math.PI / 2 });
  return bag.into(g);
}

/* modelo: base dorsal compacta + dos brazos articulados que asoman sobre los hombros, con pinza y cizalla intercambiables.
   `fit` = medidas del héroe: todo se construye a su tamaño, con la base pegada a la espalda (el módulo se ancla a `chest`). */
export function buildBrazos(fit) {
  const g = new THREE.Group();
  const M = { S: PAL.plata(), GR: PAL.grafito(), K: PAL.negro(), G: PAL.oro(), B: PAL.azul(), LUZ: PAL.eter() };
  const T = fit.torso, s = Math.max(0.62, Math.min(1.2, fit.hand)), r = 0.04 * s;
  const pack = new THREE.Group(); g.add(pack);
  const bag = new Bag(), h = (T.top - T.bottom);
  bag.add(rbox(T.w * 0.95, h * 0.5, 0.045 * s), M.K, { y: -h * 0.02, z: 0.012 * s });
  bag.add(rbox(T.w * 0.62, h * 0.4, 0.05 * s), M.GR, { y: -h * 0.02, z: -0.012 * s });
  for (let i = 0; i < 5; i++) bag.add(rbox(T.w * 0.26, h * 0.068, 0.028 * s), i % 2 ? M.S : M.B, { y: h * 0.17 - i * h * 0.09, z: -0.043 * s });   // vértebras
  for (const x of [-1, 1]) {
    bag.add(rbox(T.w * 0.34, h * 0.14, 0.055 * s), M.S, { x: x * T.w * 0.428, y: h * 0.16, z: -0.008 * s, rz: -x * 0.35 });            // torretas de hombro
    bag.add(cyl(0.014 * s, 0.014 * s, h * 0.3, 10), M.G, { x: x * T.w * 0.42, y: -h * 0.09, z: -0.032 * s });
    bag.add(torus(0.017 * s, 0.004 * s, 6, 16), M.S, { x: x * T.w * 0.42, y: -h * 0.02, z: -0.032 * s, rx: Math.PI / 2 });
  }
  bag.into(pack);
  const gauge = new THREE.Mesh(rbox(T.w * 0.16, 0.016 * s, 0.008), PAL.luz(0x2cff88, 1.2)); gauge.position.set(0, h * 0.02, -0.062 * s); pack.add(gauge);
  const heat = new THREE.Mesh(rbox(T.w * 0.16, 0.012 * s, 0.008), PAL.luz(0xff5a1a, 0.2)); heat.position.set(0, -h * 0.2, -0.062 * s); pack.add(heat);
  const arms = [], rest = [];
  const fuera = Math.max(T.w, fit.casco.w), techo = T.top * 0.55;            // T.top respecto al módulo
  for (const side of [-1, 1]) {
    const root = new THREE.Group(); root.position.set(side * T.w * 0.62, h * 0.18, -0.02 * s); g.add(root);
    root.add(joint(r * 1.5, M));
    const seg1 = segment(r, M), seg2 = segment(r * 0.86, M);
    root.add(seg1);
    const elbow = new THREE.Group(); g.add(elbow); elbow.add(seg2); elbow.add(joint(r * 1.2, M));
    // cabezal: muñeca, pinza de tres dedos y cizalla
    const head = new THREE.Group(), wrist = new THREE.Group(); wrist.add(head); g.add(wrist); wrist.add(joint(r * 0.8, M));
    const hb = new Bag();
    hb.add(cyl(r * 0.9, r * 1.2, r * 2, 14).rotateX(Math.PI / 2), M.GR, { z: r * 1.7 });
    hb.add(torus(r * 1.15, r * 0.2, 6, 22), M.G, { z: r * 2.5 });
    hb.add(ball(r * 0.42, 10, 8), M.LUZ, { z: r * 2.9, sz: 0.5 });
    hb.into(head);
    const claw = new THREE.Group(); head.add(claw);
    const finger = (parent, x, y) => {
      const fb = new Bag();
      fb.add(rbox(r * 0.55, r * 0.75, r * 2.5, r * 0.2), M.S, { x, y, z: r * 1.2, ry: (x / r) * 0.12 });
      fb.add(cyl(r * 0.36, r * 0.36, r * 0.75, 10), M.K, { x: x * 1.12, y, z: r * 2.45 });
      fb.add(rbox(r * 0.45, r * 0.6, r * 1.9, r * 0.15), M.GR, { x: x * 0.82, y, z: r * 3.3, ry: -(x / r) * 0.22 });
      fb.add(rbox(r * 0.3, r * 0.5, r * 0.6, r * 0.1), M.G, { x: x * 0.55, y, z: r * 4.3 });
      return fb.into(parent);
    };
    const jaws = [-1, 1].map((j) => { const p = new THREE.Group(); p.position.set(0, 0, r * 2.4); claw.add(p); finger(p, j * r * 1.0, 0); return p; });
    const cutter = new THREE.Group(); head.add(cutter); cutter.scale.setScalar(0);
    const blades = [-1, 1].map((j) => {
      const p = new THREE.Group(); p.position.set(0, 0, r * 2.4); cutter.add(p);
      const cb = new Bag();
      cb.add(rbox(r * 0.35, r * 1.5, r * 3.6, r * 0.1), M.S, { x: j * r * 0.5, z: r * 1.8 });
      cb.add(cyl(0.001, r * 0.72, r * 1.6, 4).rotateX(Math.PI / 2), M.S, { x: j * r * 0.5, z: r * 4.3, sx: 0.3 });
      cb.add(rbox(r * 0.4, r * 0.25, r * 3, r * 0.08), M.G, { x: j * r * 0.5, y: r * 0.72, z: r * 1.8 });
      cb.into(p);
      return p;
    });
    arms.push({ s: side, root, seg1, seg2, elbow, wrist, claw, jaws, cutter, blades });
    rest.push({ E: new THREE.Vector3(side * (fuera + 0.24 * s), techo + 0.23 * s, -0.09 * s), T: new THREE.Vector3(side * (fuera + 0.2 * s), techo + 0.32 * s, 0.13 * s) });
  }
  g.userData = { pack, arms, gauge, heat, rest, LUZ: M.LUZ };
  return fundir(g);
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
/* coloca los brazos: en reposo (ext = 0) asoman sobre los hombros con un leve movimiento mecánico; extendidos (ext = 1) cada punta llega a
   su objetivo (coordenadas locales del módulo) */
export function poseBrazos(model, tips, ext, tool, grip, t) {
  const U = model.userData, L = (0.42 + 0.62 * ext), e = ext * ext * (3 - 2 * ext);
  U.LUZ.emissiveIntensity = 1.2 + 0.4 * Math.sin(t * 2.6) + ext;
  U.arms.forEach((A, i) => {
    const R = A.root.position, Q = U.rest[i];
    const tip = tips[i];
    const to = _b.copy(tip).sub(R), dist = clamp(to.length(), 0.16, 2 * L - 0.02), dir = to.normalize();
    const cosA = (L * L + dist * dist - L * L) / (2 * L * dist), a = Math.acos(clamp(cosA, -1, 1));
    // el codo se dobla hacia arriba y hacia fuera
    const side = _c.copy(_up).addScaledVector(dir, -_up.dot(dir)); if (side.lengthSq() < 1e-4) side.set(0, 0, 1);
    side.normalize();
    const E = _d.copy(R).addScaledVector(dir, Math.cos(a) * L).addScaledVector(side, Math.sin(a) * L);
    const T = _a.copy(R).addScaledVector(dir, dist);
    // mezcla con la postura de reposo (con un balanceo suave, distinto en cada brazo)
    const idle = _e.set(0, Math.sin(t * 1.3 + i * 2.1) * 0.012, Math.sin(t * 0.9 + i) * 0.01);
    E.lerp(_f.copy(Q.E).addScaledVector(idle, 0.6), 1 - e);
    T.lerp(_f.copy(Q.T).add(idle), 1 - e);
    A.seg1.position.set(0, 0, 0); A.seg1.quaternion.setFromRotationMatrix(_m.lookAt(E, R, _up)); A.seg1.scale.set(1, 1, R.distanceTo(E));
    A.elbow.position.copy(E);
    const q2 = new THREE.Quaternion().setFromRotationMatrix(_m.lookAt(T, E, _up));
    A.seg2.position.set(0, 0, 0); A.seg2.quaternion.copy(q2); A.seg2.scale.set(1, 1, E.distanceTo(T));
    A.wrist.position.copy(T); A.wrist.quaternion.copy(q2);
    A.claw.scale.setScalar(tool === 'garra' ? 1 : 0); A.cutter.scale.setScalar(tool === 'cizalla' ? 1 : 0);
    const open = 0.55 * (1 - grip) * (0.35 + 0.65 * e);               // grip 1 = cerrada
    A.jaws.forEach((p, k) => { p.rotation.y = (k ? 1 : -1) * open; });
    const cut = 0.45 * (0.5 + 0.5 * Math.sin(t * 22)) * (grip > 0.5 ? 1 : 0.1);
    A.blades.forEach((p, k) => { p.rotation.y = (k ? 1 : -1) * (0.05 + cut); });
    // los pistones se alargan con la extensión
    for (const sg of [A.seg1, A.seg2]) sg.userData.rod.position.z = 0.55 + 0.2 * ext;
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
    if (!this.busy) { this.ext = Math.max(0, this.ext - dt * 3); this.grip = 0; this.pose(model, null); return; }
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
