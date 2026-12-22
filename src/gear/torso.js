/* SUPERFICIE DEL TORSO de cada héroe (cilindro superelíptico según fit.torso, en metros respecto al hueso `chest`).
   Chaleco y traje se modelan sobre ella, así que envuelven el cuerpo real de cada uno sin aros ni mangueras flotantes. */
import * as THREE from 'three';
import { V, plate, tube, DEG } from './kit.js';

export function torsoOf(fit, grow = 1) {
  const T = fit.torso;
  const top = T.top, bottom = T.bottom, H = top - bottom, cz = (T.front + T.back) / 2, dz = (T.front - T.back) / 2 * grow, w = T.w * grow;
  const u = Math.sqrt((w + dz) / 0.25);                                         // grosor de los detalles según el cuerpo
  const se = (c, n = 2.6) => Math.sign(c) * Math.abs(c) ** (2 / n);
  const taper = (y) => 0.86 + 0.14 * THREE.MathUtils.clamp((y - bottom) / H, 0, 1);   // cintura algo más estrecha
  /* az: 0 = frente, 90° = costado izquierdo, 180° = espalda */
  const P = (az, y, off = 0) => {
    const k = taper(y), p = V(se(Math.sin(az)) * w * k, y, cz + se(Math.cos(az)) * dz * (0.94 + 0.06 * k));
    return off ? p.addScaledVector(N(az), off) : p;
  };
  const N = (az) => V(Math.sin(az) / w, 0, Math.cos(az) / dz).normalize();
  const lerp = THREE.MathUtils.lerp;
  /* placa acolchada entre dos ángulos y dos alturas (0 = cintura, 1 = hombros) */
  const panel = (bag, mat, az0, az1, v0, v1, o = {}) => {
    const y = (v) => bottom + H * v;
    const az = (s, t) => lerp(az0, az1, s) * DEG * (o.shrink ? 1 - o.shrink * t : 1);
    bag.add(plate((s, t) => P(az(s, t), y(lerp(v0, v1, t))), (s, t) => N(az(s, t)), { nu: o.nu || 10, nv: o.nv || 6, lift: o.lift || 0, thick: o.thick || 0.014, bevel: o.bevel || 0.2 }), mat);
  };
  /* cinta que rodea el torso */
  const belt = (bag, mat, v, r, off = 0.012, az0 = 0, az1 = 360) => {
    const n = 40, pts = Array.from({ length: n + 1 }, (_, i) => P(lerp(az0, az1, i / n) * DEG, bottom + H * v, off));
    bag.add(tube(pts, r, n * 2, 6), mat);
  };
  /* conducto que recorre la superficie por los puntos [az, v] */
  const pipe = (bag, mat, list, r, off = 0.02) => bag.add(tube(list.map(([az, v]) => P(az * DEG, bottom + H * v, off)), r, list.length * 8, 6), mat);
  const at = (az, v, off = 0) => P(az * DEG, bottom + H * v, off);
  const face = (az) => new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), N(az * DEG));
  return { P, N, panel, belt, pipe, at, face, top, bottom, H, w, dz, cz, u };
}
export const at3 = (p, q) => ({ x: p.x, y: p.y, z: p.z, q });
