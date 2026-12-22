/* 🧯 TRAJE IGNÍFUGO MODULAR: placas térmicas naranjas sobre negro técnico, filos dorados, conductos compactos, depósitos integrados en la
   espalda y protecciones de hombro, antebrazo y pierna. Las luces térmicas solo suben cuando el calor golpea. */
import * as THREE from 'three';
import { V, PAL, Bag, plate, rbox, cyl, ball, torus, tube, DEG } from './kit.js';
import { torsoOf, at3 } from './torso.js';

const mats = () => ({
  OR: PAL.ceramica(), BK: PAL.negro(), GR: PAL.grafito(), RD: PAL.ceramica(), GO: PAL.oro(), SV: PAL.plata(),
  HEAT: PAL.luz(0xff6a18, 0.7),
});
function paint(m) { m.OR.color.set(0xf26a10); m.OR.metalness = 0.5; m.OR.roughness = 0.34; m.RD.color.set(0xb51d17); m.RD.metalness = 0.55; return m; }
const done = (g, m) => { g.userData.tick = (t, hot) => { m.HEAT.emissiveIntensity = hot ? 2.2 + 0.6 * Math.sin(t * 12) : 0.6 + 0.2 * Math.sin(t * 2.5); }; return g; };

export function buildTrajeTorso(fit) {
  const T = torsoOf(fit, 1.04), u = T.u, m = paint(mats());
  const g = new THREE.Group(), bag = new Bag();
  const th = 0.018 * u;
  for (const s of [-1, 1]) {
    const P = (mat, a0, a1, v0, v1, o) => T.panel(bag, mat, s * a0, s * a1, v0, v1, o);
    P(m.OR, 7, 58, 0.62, 0.95, { thick: th * 1.3, shrink: 0.06 });        // pectorales
    P(m.BK, 14, 46, 0.69, 0.87, { lift: th * 1.25, thick: 0.007 * u });
    P(m.HEAT, 20, 40, 0.765, 0.79, { lift: th * 1.9, thick: 0.003, nv: 2 });
    T.belt(bag, m.GO, 0.62, 0.0042 * u, th * 1.25, s * 8, s * 57);
    T.belt(bag, m.GO, 0.955, 0.0042 * u, th, s * 7, s * 52);
    P(m.BK, 62, 112, 0.16, 0.56, { thick: th * 0.7 });                    // costados
    P(m.OR, 72, 104, 0.3, 0.5, { lift: th * 0.6, thick: 0.008 * u });
  }
  P0(T, bag, m.RD, -6, 6, 0.6, 0.93, th * 1.5);                            // quilla central
  // abdomen en láminas
  [[0.47, 0.585], [0.345, 0.455], [0.22, 0.33]].forEach(([a, b], i) => {
    T.panel(bag, m.GR, -46 + i * 3, 46 - i * 3, a, b, { thick: th * 1.05, nu: 14, nv: 4 });
    T.belt(bag, m.OR, a + 0.012, 0.0045 * u, th * 1.15, -42 + i * 3, 42 - i * 3);
  });
  // cinturón con módulo
  T.panel(bag, m.BK, -180, 180, 0.08, 0.19, { nu: 40, nv: 2, lift: 0.004, thick: 0.012 * u, bevel: 0.3 });
  const bp = T.at(0, 0.135, 0.026 * u);
  bag.add(cyl(0.028 * u, 0.032 * u, 0.018 * u, 8).rotateX(Math.PI / 2), m.GO, at3(bp, T.face(0)));
  bag.add(cyl(0.015 * u, 0.015 * u, 0.026 * u, 8).rotateX(Math.PI / 2), m.HEAT, at3(bp, T.face(0)));
  for (const s of [-1, 1]) for (const a of [38, 70]) bag.add(rbox(0.042 * u, 0.05 * u, 0.028 * u), m.GR, at3(T.at(s * a, 0.13, 0.025 * u), T.face(s * a)));
  // cuello protector (abierto por delante, bajo la barbilla)
  T.panel(bag, m.OR, 62, 298, 0.94, 1.07, { nu: 30, nv: 3, lift: -0.006, thick: 0.012 * u, bevel: 0.25 });
  // espalda: placa y depósitos integrados
  T.panel(bag, m.BK, 120, 240, 0.2, 0.93, { thick: th, nu: 18, nv: 10 });
  const r = Math.min(0.048 * u, T.w * 0.34), L = T.H * 0.4;
  for (const s of [-1, 1]) {
    const az = 180 - s * 27, c = T.at(az, 0.58, r * 0.55), q = new THREE.Quaternion();
    const Y = (dy) => ({ x: c.x, y: c.y + dy, z: c.z });
    bag.add(cyl(r, r, L, 20), m.BK, Y(0));
    bag.add(ball(r, 16, 10), m.GR, { ...Y(L / 2), sy: 0.6 });
    bag.add(ball(r, 16, 10), m.GR, { ...Y(-L / 2), sy: 0.6 });
    for (const dy of [L * 0.3, -L * 0.3]) bag.add(cyl(r * 1.07, r * 1.07, L * 0.11, 20), m.RD, Y(dy));
    bag.add(torus(r * 1.08, 0.004 * u, 6, 24), m.GO, { ...Y(L * 0.42), rx: Math.PI / 2 });
    // válvula e indicador
    bag.add(cyl(r * 0.3, r * 0.34, r * 0.6, 8), m.SV, Y(L / 2 + r * 0.7));
    bag.add(torus(r * 0.34, r * 0.09, 6, 14), m.GO, { ...Y(L / 2 + r * 1.05), rx: Math.PI / 2 });
    bag.add(rbox(r * 0.34, L * 0.3, 0.012 * u), m.HEAT, { x: c.x, y: c.y, z: c.z - r * 1.0, q });
    // conducto térmico: del depósito, por el costado, hasta el cinturón
    T.pipe(bag, m.SV, [[180 - s * 30, 0.34], [180 - s * 62, 0.24], [s * 90, 0.24], [s * 56, 0.19]], 0.0085 * u, th + 0.006);
    T.pipe(bag, m.GO, [[180 - s * 46, 0.82], [180 - s * 82, 0.68], [s * 84, 0.56], [s * 52, 0.6]], 0.0065 * u, th + 0.002);
    for (const [a, v] of [[s * 90, 0.24], [s * 56, 0.19], [s * 52, 0.6]]) bag.add(cyl(0.015 * u, 0.015 * u, 0.02 * u, 10).rotateX(Math.PI / 2), m.GR, at3(T.at(a, v, th + 0.006), T.face(a)));
  }
  bag.add(rbox(T.w * 0.24, L * 0.62, 0.028 * u), m.GR, at3(T.at(180, 0.56, th), T.face(180)));
  for (let i = 0; i < 3; i++) bag.add(rbox(T.w * 0.14, 0.012 * u, 0.008 * u), m.HEAT, at3(T.at(180, 0.66 - i * 0.09, th + 0.016 * u), T.face(180)));
  bag.into(g);
  return done(g, m);
}
function P0(T, bag, mat, a0, a1, v0, v1, lift) { T.panel(bag, mat, a0, a1, v0, v1, { nu: 3, nv: 8, lift: lift * 0.2, thick: lift * 0.8 }); }

/* manguito protector a lo largo de un tramo del cuerpo (eje Y, centrado). `az` 0 = frente */
function cuff(bag, mat, r0, r1, y0, y1, az0, az1, lift, thick) {
  const surf = (s, t) => { const a = THREE.MathUtils.lerp(az0, az1, s) * DEG, r = THREE.MathUtils.lerp(r0, r1, t) + lift; return V(Math.sin(a) * r, THREE.MathUtils.lerp(y0, y1, t), Math.cos(a) * r); };
  const nrm = (s) => { const a = THREE.MathUtils.lerp(az0, az1, s) * DEG; return V(Math.sin(a), 0, Math.cos(a)); };
  bag.add(plate(surf, nrm, { nu: Math.max(6, Math.round((az1 - az0) / 18)), nv: 4, lift: 0, thick, bevel: 0.2 }), mat);
}
const ring = (bag, mat, r, t, y) => bag.add(torus(r, t, 6, 24), mat, { y, rx: Math.PI / 2 });

/* brazal (antebrazo), greba (espinilla), guante (muñeca), bota: `len` = longitud del tramo. El eje +Y va hacia la mano/pie */
export function buildTrajePieza(kind, fit, len) {
  const m = paint(mats()), g = new THREE.Group(), bag = new Bag();
  if (kind === 'brazal') {
    const r = fit.limb.arm, L = len * 0.62, t = r * 0.2;
    cuff(bag, m.BK, r * 1.12, r * 0.98, -L / 2, L / 2, -180, 180, 0, t * 0.5);
    cuff(bag, m.OR, r * 1.15, r * 1.0, -L * 0.42, L * 0.36, -70, 70, t * 0.4, t);
    cuff(bag, m.OR, r * 1.14, r * 1.0, -L * 0.34, L * 0.26, 110, 250, t * 0.4, t * 0.8);
    ring(bag, m.GO, r * 1.2, r * 0.07, -L / 2); ring(bag, m.GR, r * 1.1, r * 0.13, L / 2);
    bag.add(rbox(r * 0.36, L * 0.4, r * 0.2), m.HEAT, { z: r * 1.36, y: -L * 0.03 });
  } else if (kind === 'greba') {
    const r = fit.limb.shin, L = len * 0.62, t = r * 0.2;
    cuff(bag, m.BK, r * 1.1, r * 0.95, -L / 2, L / 2, -180, 180, 0, t * 0.45);
    cuff(bag, m.OR, r * 1.14, r * 0.98, -L * 0.46, L * 0.42, -62, 62, t * 0.4, t);
    cuff(bag, m.GR, r * 1.14, r * 0.98, -L * 0.36, L * 0.36, 128, 232, t * 0.3, t * 0.7);
    ring(bag, m.GO, r * 1.17, r * 0.06, -L / 2); ring(bag, m.GR, r * 1.06, r * 0.12, L / 2);
    bag.add(ball(r * 0.52, 14, 8), m.OR, { y: -L * 0.56, z: r * 0.86, sy: 1.15, sz: 0.55 });
    bag.add(rbox(r * 0.2, L * 0.42, r * 0.14), m.HEAT, { z: r * 1.33, y: 0.0 });
  } else if (kind === 'guante') {
    const r = fit.limb.arm * 0.92, L = r * 0.9;
    cuff(bag, m.GR, r * 1.05, r * 1.1, -L / 2, L / 2, -180, 180, 0, r * 0.14);
    ring(bag, m.OR, r * 1.22, r * 0.1, -L / 2); ring(bag, m.GO, r * 1.24, r * 0.05, L / 2);
    bag.add(rbox(r * 0.5, r * 0.5, r * 0.22), m.HEAT, { z: r * 1.22 });
  } else if (kind === 'bota') {
    const r = fit.limb.shin * 0.96, L = r * 0.95;
    cuff(bag, m.BK, r * 1.12, r * 1.22, -L / 2, L / 2, -180, 180, 0, r * 0.18);
    cuff(bag, m.OR, r * 1.2, r * 1.3, -L * 0.3, L * 0.5, -55, 55, r * 0.12, r * 0.18);
    ring(bag, m.GO, r * 1.28, r * 0.07, -L / 2);
  }
  bag.into(g);
  return done(g, m);
}

/* hombrera: cúpula en capas con el eje +Y apuntando hacia fuera del hombro */
export function buildHombrera(fit) {
  const m = paint(mats()), g = new THREE.Group(), bag = new Bag(), r = fit.limb.shoulder;
  const dome = (mat, rad, a0, a1, lift, thick) => {
    const surf = (s, t) => { const az = s * Math.PI * 2, el = THREE.MathUtils.lerp(a0, a1, t) * DEG; return V(Math.sin(az) * Math.cos(el) * rad, Math.sin(el) * rad, Math.cos(az) * Math.cos(el) * rad); };
    bag.add(plate(surf, (s, t) => surf(s, t).normalize(), { nu: 24, nv: 4, lift, thick, bevel: 0.2 }), mat);
  };
  dome(m.BK, r, 8, 89, 0, r * 0.1);
  dome(m.OR, r, 38, 89, r * 0.12, r * 0.14);
  dome(m.OR, r, 14, 30, r * 0.08, r * 0.1);
  ring(bag, m.GO, r * 1.05, r * 0.055, r * 0.56);
  bag.add(cyl(r * 0.2, r * 0.26, r * 0.14, 8), m.GR, { y: r * 1.26 });
  bag.add(ball(r * 0.13, 10, 8), m.HEAT, { y: r * 1.34, sy: 0.6 });
  bag.into(g);
  return done(g, m);
}
