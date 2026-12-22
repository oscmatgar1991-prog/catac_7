/* 🛟 CHALECO SALVAVIDAS TECNOLÓGICO: paneles de flotación acolchados (naranja y amarillo), tejido impermeable con costuras, correas negras
   con hebillas, bandas reflectantes, módulos e indicadores. Envuelve el torso de cada héroe; se hincha un poco al activarse. */
import * as THREE from 'three';
import { V, PAL, Bag, rbox, cyl, tube, plate, smooth } from './kit.js';
import { torsoOf, at3 } from './torso.js';

export function buildChaleco(fit) {
  const T = torsoOf(fit, 1.06), u = T.u;
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const OR = PAL.tela(0xff6512), YE = PAL.tela(0xd8f21c), BK = PAL.negro(), ST = PAL.tela(0x14161b), SV = PAL.plata(), RF = PAL.luz(0x8d949c, 0.45);
  RF.color.set(0xe6ebf2); RF.metalness = 0.9; RF.roughness = 0.18;
  const LED = PAL.luz(0x35e8ff, 1.5), SOS = PAL.luz(0xffe27a, 0.2);
  const bag = new Bag();
  const th = 0.024 * u;
  for (const s of [-1, 1]) {
    const P = (m, a0, a1, v0, v1, o) => T.panel(bag, m, s * a0, s * a1, v0, v1, o);
    P(OR, 6, 62, 0.2, 0.5, { thick: th * 1.25, nu: 9 });                 // cámara frontal baja
    P(OR, 6, 58, 0.525, 0.8, { thick: th * 1.35, nu: 9 });               // cámara pectoral
    P(YE, 9, 52, 0.825, 0.99, { thick: th, nu: 8 });                     // refuerzo superior de alta visibilidad
    P(RF, 10, 54, 0.475, 0.55, { lift: th * 1.05, thick: 0.004, nv: 2 });   // banda reflectante
    P(OR, 66, 112, 0.2, 0.47, { thick: th * 0.8 });                      // flotadores de costado (bajo el brazo)
    P(ST, 110, 132, 0.22, 0.42, { thick: 0.008 });                       // elástico lateral
    P(YE, 66, 112, 0.49, 0.55, { thick: th * 0.45, nv: 2 });
    // costuras acolchadas
    for (const v of [0.35, 0.66]) T.belt(bag, BK, v, 0.0022 * u, th * 1.5, s * 9, s * 56);
    // tirante acolchado sobre el hombro, con hebilla y reflectante
    const x = s * T.w * 0.56, y1 = T.bottom + T.H * 0.95, zf = T.at(s * 30, 0.95).z, zb = T.at(s * 150, 0.95).z;
    const curve = new THREE.CubicBezierCurve3(V(x, y1, zf + th * 0.4), V(x, y1 + 0.085 * u, zf - 0.01), V(x, y1 + 0.085 * u, zb + 0.01), V(x, y1, zb - th * 0.4));
    const nrm = (t) => { const d = curve.getTangent(t); return V(0, -d.z, d.y).normalize().multiplyScalar(d.z < 0 ? 1 : -1); };
    const strap = (mat, half, lift, thick) => bag.add(plate((a, t) => curve.getPoint(t).add(V((a - 0.5) * half * 2, 0, 0)), (a, t) => nrm(t), { nu: 3, nv: 16, lift, thick, bevel: 0.2 }), mat);
    strap(OR, T.w * 0.17, 0, 0.018 * u);
    strap(ST, T.w * 0.07, 0.018 * u, 0.005 * u);
    // hebillas de las correas pectorales
    for (const v of [0.34, 0.66]) {
      const p = T.at(s * 9, v, th * 1.6), q = T.face(s * 9);
      bag.add(rbox(0.028 * u, 0.034 * u, 0.012 * u), SV, at3(p, q));
      bag.add(rbox(0.012 * u, 0.02 * u, 0.016 * u), BK, at3(p, q));
    }
    // luz de emergencia de hombro
    const lp = T.at(s * 34, 0.9, th * 1.35);
    bag.add(cyl(0.015 * u, 0.018 * u, 0.012 * u, 14).rotateX(Math.PI / 2), BK, at3(lp, T.face(s * 34)));
    bag.add(cyl(0.01 * u, 0.012 * u, 0.018 * u, 14).rotateX(Math.PI / 2), SOS, at3(lp, T.face(s * 34)));
  }
  // cierre central: correas negras técnicas
  T.panel(bag, BK, -5.5, 5.5, 0.18, 0.8, { thick: 0.011 * u, nu: 3 });
  for (const v of [0.34, 0.66]) T.belt(bag, ST, v, 0.011 * u, th * 1.25, -30, 30);
  // cinturón ancho alrededor de la cintura
  T.panel(bag, ST, -180, 180, 0.115, 0.215, { nu: 40, nv: 2, lift: 0.004, thick: 0.012 * u, bevel: 0.3 });
  const bp = T.at(0, 0.165, 0.027 * u);
  bag.add(rbox(0.07 * u, 0.045 * u, 0.016 * u), SV, at3(bp, T.face(0)));
  bag.add(rbox(0.042 * u, 0.024 * u, 0.022 * u), BK, at3(bp, T.face(0)));
  // espalda: cámara acolchada con franja y módulo de autoinflado
  T.panel(bag, OR, 126, 234, 0.2, 0.72, { thick: th, nu: 16, nv: 8 });
  T.panel(bag, YE, 128, 232, 0.745, 0.96, { thick: th, nu: 16 });
  T.panel(bag, RF, 130, 230, 0.66, 0.73, { lift: th * 0.9, thick: 0.004, nu: 16, nv: 2 });
  const mp = T.at(180, 0.45, th * 1.3), mq = T.face(180);
  bag.add(rbox(0.1 * u, 0.11 * u, 0.035 * u), BK, at3(mp, mq));
  bag.add(rbox(0.075 * u, 0.02 * u, 0.042 * u), SV, at3(T.at(180, 0.38, th * 1.3), mq));
  bag.add(rbox(0.05 * u, 0.012 * u, 0.042 * u), LED, at3(T.at(180, 0.53, th * 1.3), mq));
  // módulo de control frontal con indicadores azul y cian
  const cp = T.at(26, 0.66, th * 1.55), cq = T.face(26);
  bag.add(rbox(0.055 * u, 0.04 * u, 0.018 * u), BK, at3(cp, cq));
  for (let i = -1; i <= 1; i++) bag.add(rbox(0.01 * u, 0.018 * u, 0.006 * u), LED, at3(cp.clone().add(V(i * 0.015 * u, 0, 0.011 * u).applyQuaternion(cq)), cq));
  bag.into(body);
  g.userData = {
    /* infl: 0 plegado … 1 hinchado · on: flotador activo (parpadea la baliza) */
    tick(t, infl, on) {
      const k = smooth(infl);
      body.scale.set(0.97 + 0.06 * k, 1, 0.96 + 0.08 * k);
      LED.emissiveIntensity = 1.1 + 0.5 * Math.sin(t * 3);
      SOS.emissiveIntensity = on ? 0.2 + 2.4 * Math.max(0, Math.sin(t * 7)) : 0.1;
    },
  };
  return g;
}
