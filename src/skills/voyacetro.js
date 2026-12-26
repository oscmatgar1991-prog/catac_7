/* ======================================================================
   VOYA — CETRO COMO ARMA: manejo de bastón (giros de muñeca, cambio de mano, molinete y lanzamiento con
   recogida) sobre los mismos tres golpes. Daño, alcance, tiempos y combo no cambian: solo se mueve el dibujo del
   arma respecto a la mano, el torso y las estelas.
   ====================================================================== */
import * as THREE from 'three';
import { V, ease, clamp } from './base.js';
import { rnd, TAU } from './attack.js';
import { Trail } from '../weapons/system.js';
import { WEAPONS } from '../weapons/models.js';

const c01 = (x) => clamp(x, 0, 1);
const VIOLETA = 0x8a3dff, ETER = 0x4a7aff, FRIO = 0xdfe8ff, ORO = 0xffc85a;
const CENTRO = 0.14; // del puño al centro del cetro (unidades del modelo)
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

/* Lo que manda el golpe en curso: k = cuánto se aparta del agarre normal · tumba = lo acuesta (rad) ·
   eje/ang = giro · mano = 0 derecha … 1 izquierda · alto = lanzamiento (m) */
const mando = { p: null, k: 0, tumba: 0, eje: Z, ang: 0, mano: 0, alto: 0, grupo: null };

WEAPONS.voya.anima = (g) => {
  const holder = g.parent, p = mando.p;
  mando.grupo = g;
  if (!p || mando.k <= 0.001 || !holder || !holder.visible || !p.model || !p.model.bones) { g.quaternion.identity(); g.position.set(0, 0, 0); return; }
  holder.updateWorldMatrix(true, false);
  const pos = new THREE.Vector3(), qh = new THREE.Quaternion(), esc = new THREE.Vector3();
  holder.matrixWorld.decompose(pos, qh, esc);
  const giraY = p.facing + (p.pose ? p.pose.spin || 0 : 0), qc = new THREE.Quaternion().setFromAxisAngle(Y, giraY);
  const local = (v) => v.clone().applyQuaternion(qc); // ejes del héroe: X su izquierda, Z delante
  const R = new THREE.Quaternion().setFromAxisAngle(local(mando.eje), mando.ang)
    .multiply(new THREE.Quaternion().setFromAxisAngle(local(Z), mando.tumba));
  const q = new THREE.Quaternion().slerp(R, mando.k); // en el mundo, respecto al agarre
  g.quaternion.copy(qh).invert().multiply(q).multiply(qh);
  // gira sobre su centro, un poco apartado del cuerpo (hacia fuera y delante)
  const centro = new THREE.Vector3(0, CENTRO * g.scale.y * esc.y, 0).applyQuaternion(qh);
  const off = centro.clone().applyQuaternion(q).multiplyScalar(-mando.k);
  off.add(local(new THREE.Vector3(-0.2, 0, 0.28)).multiplyScalar(mando.k * (1 - mando.mano)));
  const L = p.model.bones.hand_L, D = p.model.bones.hand_R;
  if (mando.mano > 0 && L && D) off.addScaledVector(L.getWorldPosition(new THREE.Vector3()).sub(D.getWorldPosition(new THREE.Vector3())).add(local(new THREE.Vector3(0, 0, 0.3))), mando.mano);
  off.y += mando.alto;
  g.position.copy(off.applyQuaternion(qh.clone().invert()).divide(esc));
};

export const cetro = (Base) => class CetroVoya extends Base {
  build() {
    const etapas = super.build(), self = this, paso = this.step;
    mando.p = this.p; mando.k = 0; mando.tumba = 0; mando.ang = 0; mando.mano = 0; mando.alto = 0;
    this.torso = { giro: 0, cadera: 0, flex: 0, pecho: 0 };
    this.estelas = [[VIOLETA, ETER], [ORO, VIOLETA]].map(([a, b]) => { const tr = new Trail(this.g.scene, a, b, 18, 0.8); this.track({ kill: () => tr.dispose() }); return tr; });
    this.vuelo = 0; this.atrapado = false;
    this.setBones((B, dt, t, fx) => {
      const T = this.torso, quieta = 1 - c01(Math.hypot(this.p.vx || 0, this.p.vz || 0) / 4);
      fx.rot(B.spine, 0, 1, 0, T.giro * 0.45); fx.rot(B.chest, 0, 1, 0, T.giro * 0.55); fx.rot(B.head, 0, 1, 0, -T.giro * 0.6);
      fx.rot(B.chest, 1, 0, 0, T.pecho); fx.rot(B.head, 1, 0, 0, -T.pecho * 0.6);
      for (const [n, sg] of [['L', 1], ['R', -1]]) {
        const c = T.flex * quieta, pz = T.cadera * sg * 0.35 * quieta;
        fx.rot(B['thigh_' + n], 1, 0, 0, -0.55 * c + pz); fx.rot(B['shin_' + n], 1, 0, 0, 0.95 * c); fx.rot(B['foot_' + n], 1, 0, 0, -0.4 * c - pz);
      }
      // melena (cabeza) y cola reaccionan a la aceleración del golpe
      for (let i = 1; i <= 5; i++) fx.rot(B['tail_' + i], 0, 1, 0, -T.giro * 0.16 * (i / 3));
      for (const n of ['L', 'R']) fx.rot(B['ear_' + n + '_1'], 1, 0, 0, -0.25 * Math.abs(T.giro));
    });
    return etapas.map((s) => ({ ...s, tick(dt, k) { s.tick.call(this, dt, k); self.manejo(s.name, k, paso, dt, s.dur); } }));
  }
  manejo(nombre, k, paso, dt, dur) {
    const T = this.torso, m = mando, e = ease(k);
    let brilla = true;
    if (nombre === 'preparar') { // molinete de muñeca
      m.k = c01(k * 2.5); m.eje = Z; m.ang = TAU * e; m.tumba = 0; T.giro = -0.45 * e; T.flex = 0.25 * e; T.cadera = e;
    } else if (nombre === 'barrido') { // barrido horizontal y paso a la otra mano
      m.k = 1; m.eje = Y; m.ang = TAU * 0.5 * e; m.tumba = 1.45 * c01(k * 3); m.mano = ease(c01((k - 0.25) / 0.6)); T.giro = -0.45 + 1.0 * e; T.cadera = 1 - 2 * e;
    } else if (nombre === 'girar') {
      m.k = c01(k * 2.5); m.eje = X; m.ang = TAU * e; m.tumba = 0; T.giro = 0.4 * e; T.flex = 0.3 * e;
    } else if (nombre === 'giro') { // molinete horizontal pasando de mano en mano mientras gira el cuerpo
      m.k = 1; m.eje = Y; m.ang = TAU * 2 * k; m.tumba = Math.PI / 2 * c01(k * 4) * c01((1 - k) * 3); m.mano = Math.sin(Math.PI * k);
      T.giro = 0.4 - 0.8 * e; T.cadera = Math.sin(Math.PI * k); T.flex = 0.3;
    } else if (nombre === 'alzar' || nombre === 'golpe') { // lanzamiento, giro en el aire, recogida y golpe
      const total = (nombre === 'alzar' ? dur : this.alzarDur) + this.def.swing * 0.7;
      if (nombre === 'alzar') this.alzarDur = dur;
      this.vuelo += dt;
      const u = c01(this.vuelo / total);
      m.k = u < 1 ? c01(u * 6) : Math.max(0, m.k - dt * 14); m.eje = X; m.ang = -TAU * 2 * u; m.tumba = 0; m.alto = 0.95 * Math.sin(Math.PI * u);
      if (nombre === 'alzar') { T.pecho = -0.22 * e; T.flex = 0.4 * Math.sin(Math.PI * k); }
      else { T.pecho = -0.22 + 0.62 * e; T.flex = 0.8 * e; }
      if (u >= 1 && !this.atrapado) { this.atrapado = true; this.destello(0.36, ORO); this.sfx('chime'); }
    } else { // recuperación: vuelve al agarre con un último giro corto
      m.k = paso === 2 ? 0 : Math.min(m.k, 1 - e);
      m.mano = Math.max(0, m.mano - dt * 7); m.alto = 0;
      T.giro *= 1 - Math.min(1, dt * 12); T.cadera *= 1 - Math.min(1, dt * 12); T.pecho *= 1 - Math.min(1, dt * 7); T.flex *= 1 - Math.min(1, dt * 7);
      brilla = k < 0.4;
    }
    if (brilla && this.W) this.W.swing(0.1);
    this.rastro(dt, brilla);
  }
  punta(y) { const g = mando.grupo; if (!g) return null; g.updateWorldMatrix(true, false); return new THREE.Vector3(0, y, 0).applyMatrix4(g.matrixWorld); }
  rastro(dt, on) {
    const a = this.punta(-0.34), b = this.punta(-0.18), h = this.punta(0.62), fx = this.g.fx;
    if (on && a) { this.estelas[0].push(a, b); this.estelas[1].push(this.punta(0.5), h); }
    for (const t of this.estelas) t.update(dt, on);
    if (on && a && Math.random() < 0.7) for (const q of [a, h]) fx.spark.emit(q.x, q.y, q.z, rnd(-0.6, 0.6), rnd(-0.2, 0.8), rnd(-0.6, 0.6), rnd(0.2, 0.4), 0.07, 0.01, ORO, VIOLETA, 1, 0, 2, 1);
  }
  destello(r, color) { const q = this.punta(0.1); if (q) this.vfx.orb(q, { r, color, opacity: 0.6, life: 0.18, grow: 1.6 }); }
  // onda gravitatoria en el punto de contacto
  impactAt(t, k = 1) {
    super.impactAt(t, k);
    this.vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.2, r1: 1.7 * k, dur: 0.35, color: VIOLETA, opacity: 0.7 });
    this.vfx.ring(t.pos.x, t.pos.y + 0.8, t.pos.z, { r0: 0.15, r1: 1.0 * k, dur: 0.25, color: FRIO, opacity: 0.7 });
  }
  cleanup() {
    super.cleanup(); mando.k = 0; mando.mano = 0; mando.alto = 0;
    if (mando.grupo) { mando.grupo.quaternion.identity(); mando.grupo.position.set(0, 0, 0); }
    this.pose.spin = 0; this.pose.rx = 0; this.pose.dy = 0; this.pose.sy = 1;
  }
};
