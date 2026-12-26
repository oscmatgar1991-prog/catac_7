/* KYRA — GUARDIANA DE PRIMAVERA: mientras el escudo está activo camina y corre erguida, con el pecho alto, una
   mano adelantada canalizando, la otra junto al torso y las cuatro colas abiertas como una corona. Es una capa
   sobre su caminar y correr de siempre: no cambia velocidad, controles ni nada del escudo. */
import * as THREE from 'three';
import { vivo, chispa } from './kyrafx.js';
import { BUTTON_TIMES } from './config.js';

const c01 = (x) => Math.max(0, Math.min(1, x));

export function guardiana(skill, dur = BUTTON_TIMES.escudo.act) {
  const p = skill.p, m = p.model;
  if (!m || !m.bones) return { kill() {} };
  const B = m.bones, orejas = Object.keys(B).filter((n) => /^ear/i.test(n)).map((n) => B[n]);
  const colas = ['pink', 'blue', 'orange', 'red'].map((c, i) => {
    const chain = [];
    for (let n = 1; B[`tail_${c}_${n}`]; n++) chain.push(B[`tail_${c}_${n}`]);
    const dir = new THREE.Vector3();
    for (let n = 1; n < chain.length; n++) dir.add(chain[n].position);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0, -1);
    const lift = new THREE.Vector3().crossVectors(dir.normalize(), new THREE.Vector3(0, 1, 0));
    if (lift.lengthSq() < 0.05) lift.set(1, 0, 0);
    return { chain, i, sg: c === 'pink' || c === 'blue' ? 1 : -1, lift: lift.normalize() };
  });
  let w = 0, run = 0, giro = 0, rumbo = p.facing;

  const fn = (bones, dt, t, fx) => {
    const k = w * (p.grounded === false ? 0.4 : 1);
    if (k <= 0.01) return;
    const v = Math.hypot(p.vx || 0, p.vz || 0);
    run += (c01((v - 1) / 5) - run) * Math.min(1, dt * 6);
    const d = Math.atan2(Math.sin(p.facing - rumbo), Math.cos(p.facing - rumbo)); rumbo = p.facing;
    giro += (Math.max(-1, Math.min(1, d / Math.max(dt, 0.001) / 5)) - giro) * Math.min(1, dt * 5);
    // torso erguido, pecho elevado; al correr se inclina un poco, sin bajar a cuatro patas; gira antes que las piernas
    fx.rot(B.spine, 1, 0, 0, (-0.08 + 0.2 * run) * k); fx.rot(B.chest, 1, 0, 0, (-0.14 + 0.12 * run) * k);
    fx.rot(B.spine, 0, 1, 0, giro * 0.18 * k); fx.rot(B.chest, 0, 1, 0, (giro * 0.22 + Math.sin(m.phase || 0) * 0.07 * (v > 0.5 ? 1 : 0)) * k);
    fx.rot(B.neck, 1, 0, 0, -0.04 * k); fx.rot(B.head, 1, 0, 0, (-0.04 - 0.18 * run) * k);
    for (const o of orejas) fx.rot(o, 1, 0, 0, -0.12 * k);
    if (!m.armFx) { // con el hacha en la mano, los brazos son del arma
      const g = Math.sin(t * 2.3), h = Math.sin(t * 1.6 + 1);
      // mano izquierda adelantada: canaliza el escudo con pequeños gestos
      const L = B.upper_arm_L, La = B.forearm_L;
      if (L && La) {
        L.quaternion.slerp(L.userData.q0, 0.8 * k); La.quaternion.slerp(La.userData.q0, 0.8 * k);
        fx.rot(L, 1, 0, 0, -(1.05 + 0.1 * g) * k); fx.rot(L, 0, 0, 1, (0.18 + 0.08 * h) * k);
        fx.rot(La, 1, 0, 0, -(0.55 + 0.2 * h) * k);
      }
      // mano derecha junto al torso; al correr acompaña la carrera
      const R = B.upper_arm_R, Ra = B.forearm_R, q = k * (1 - 0.8 * run);
      if (R && Ra) {
        R.quaternion.slerp(R.userData.q0, 0.7 * q); Ra.quaternion.slerp(Ra.userData.q0, 0.7 * q);
        fx.rot(R, 1, 0, 0, -0.3 * q); fx.rot(R, 0, 0, 1, -0.12 * q);
        fx.rot(Ra, 1, 0, 0, -1.55 * q);
      }
    }
    // cuatro colas en corona; al correr se tienden hacia atrás y ondulan; en los giros describen una curva amplia
    for (const c of colas) {
      const n = c.chain.length || 1, alta = c.i % 2 === 0; // en cada lado, una cola alta y otra abierta: corona
      c.chain.forEach((bone, i) => {
        const onda = Math.sin(t * (2 + 6 * run) - i * 0.8 + c.i * 1.6);
        fx.rot(bone, c.lift.x, c.lift.y, c.lift.z, ((alta ? 1.45 : 0.55) * (1 - 0.65 * run) / n + onda * 0.03 * (0.5 + run)) * k);
        fx.rot(bone, 0, 0, 1, c.sg * (alta ? 0.45 : 1.25) * (1 - 0.6 * run) / n * k);
        fx.rot(bone, 0, 1, 0, (giro * 0.9 / n + Math.cos(t * 1.7 - i + c.i) * 0.035) * k);
      });
    }
  };

  const marca = new THREE.Group();
  const item = vivo(skill.vfx, marca, dur, (k, t) => {
    // dura lo mismo que su protección (la burbuja del escudo), no solo lo que dura el jardín
    w = Math.min(c01(t / 0.45), c01((p.shieldT || 0) / 0.6), c01((dur - t) / 0.6));
    m.guardiana = w > 0;
    if (!m.boneFx) m.boneFx = fn; // cede el cuerpo a cualquier otra habilidad y lo recupera al terminar esta
    const tip = B.tail_pink_end;
    if (tip && Math.random() < 0.5 * w) { const q = tip.getWorldPosition(new THREE.Vector3()); chispa(skill.g.fx, q, new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.3, (Math.random() - 0.5) * 0.4), 0xfff0f8, 0xff3d9e, 0.55, 0.16); }
    if (k >= 0.999 || (t > 0.6 && !(p.shieldT > 0))) skill.vfx.kill(item);
  });
  const quitar = () => { m.guardiana = false; if (m.boneFx === fn) m.boneFx = null; };
  marca.userData.alMorir = quitar;
  return { kill() { quitar(); if (item && item.kill) item.kill(); else skill.vfx.kill(item); } };
}
