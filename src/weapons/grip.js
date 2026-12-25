/* ======================================================================
   AGARRE Y POSTURA CON ARMA — sistema común, con ficha propia por héroe
   El arma ya cuelga de la palma (metacarpo), así que no puede resbalar.
   Aquí se coloca el brazo por cinemática inversa (dónde va la mano y hacia
   dónde apunta el arma) y, en las armas pesadas, la segunda mano se apoya
   en el asta. Solo actúa en reposo / movimiento: al atacar, defender o
   usar una habilidad se retira y mandan las animaciones de siempre.
   Medidas en espacio del personaje: [hacia fuera, arriba, delante];
   la mano, en longitudes de brazo desde el hombro.
   ====================================================================== */
import * as THREE from 'three';

export const STANCES = {
  // Jaglion: líder espadachín, hoja por delante y algo cruzada, peso adelantado
  jago:   { hand: [0.22, -0.72, 0.48], dir: [-0.42, 0.38, 0.82], side: [1, 0.2, 0.3], pole: [0.7, -0.5, -0.6], lean: 0.05, twist: 0.12, breath: 2.1 },
  // Kairo: guardián. Martillo a una mano al costado (sus brazos cortos no llegan a dos sin forzarlos),
  // muñeca recta (neutral), puño cerrado sobre el mango (wrap) y el otro puño preparado; vale también en el aire
  kairo:  { hand: [0.42, -0.66, 0.4], dir: [0.62, 0.76, 0.18], pole: [0.75, -0.25, -0.6], lean: 0.06, twist: -0.1, breath: 1.5, neutral: true, wrap: 0.28, fist: 0.75, air: true },
  // Kyra: hacha a una mano, baja y suelta, lista para girar
  kyra:   { hand: [0.46, -0.66, 0.42], dir: [0.55, 0.55, 0.62], pole: [0.72, -0.25, -0.65], lean: 0.03, twist: -0.14, breath: 2.4, neutral: true, wrap: 0.3, fist: 0.5, air: true },
  // Bada: cañón a dos manos, apuntando al frente
  halley: { hand: [0.14, -0.68, 0.45], dir: [0.15, 0.28, 0.92], side: [1, 0, 0.3], pole: [0.8, -0.4, -0.5], lean: 0.02, twist: 0.2, breath: 2.0, two: 0.36 },
  // Bada con el cañón desplegado: artillería pesada, arma a la cadera apuntando recto al frente, la otra mano en el
  // asa delantera, cuerpo echado sobre el arma y piernas abiertas para aguantar el peso
  halleyCannon: { aim: true, hand: [0, -0.45, 0.3], pole: [1, -0.3, -0.45], lean: 0.12, twist: -0.65, breath: 3.2, two: 0.2, twoZ: -0.19, brace: 0.3 },
  // Dona: dalle cruzado ante el cuerpo, a dos manos
  lira:   { hand: [-0.42, -0.68, 0.42], dir: [0.9, 0.35, 0.25], turn: 3.14, pole: [0.8, -0.45, -0.4], lean: 0.04, twist: 0.1, breath: 2.2, neutral: true, wrap: 0.28, two: -0.24, passes: 4, air: true },
  // Nilo: bumerán junto a la cadera, relajado y listo para lanzar
  // muñeca recta (neutral) y antebrazo que gira como mucho `roll` radianes: al orientar la mano, su muñeca se veía quebrada
  nilo:   { hand: [0.45, -0.76, 0.2], dir: [0.45, 0.62, 0.64], side: [0, 0, 1], pole: [0.6, -0.2, -0.8], lean: -0.02, twist: -0.18, breath: 2.6, neutral: true, roll: 0.5 },
  // Voya: cetro erguido al costado, porte solemne
  voya:   { hand: [0.42, -0.65, 0.36], dir: [0.42, 1, 0.15], pole: [0.65, -0.55, -0.5], lean: -0.03, twist: 0.06, breath: 1.4, neutral: true, wrap: 0.3, fist: 0.55, air: true },
  // Ámbar: los discos los sujetan sus alas; solo porte del cuerpo
  ambar:  { body: true, lean: -0.02, twist: 0, breath: 1.8 },
};

const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion();
const S = v(), E = v(), H = v(), T = v(), d = v(), perp = v(), pole = v(), t1 = v(), t2 = v(), axis = v();
const qa = q(), qp = q(), qh = q(), qw = q(), qd = q(), qt = q(), body = q(), ID = q();
const m4 = new THREE.Matrix4();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// gira un hueso en el espacio del mundo (y lo apunta para que vuelva a su reposo en el siguiente fotograma)
function turn(model, b, qWorld) {
  b.parent.getWorldQuaternion(qp);
  b.quaternion.premultiply(qp).premultiply(qWorld).premultiply(qp.invert());
  b.updateWorldMatrix(false, true);
  model._touched.add(b);
}
function aim(model, b, child, target) {
  b.getWorldPosition(t1); child.getWorldPosition(t2);
  t2.sub(t1).normalize();
  const to = v().subVectors(target, t1).normalize();
  turn(model, b, qa.setFromUnitVectors(t2, to));
}
function limit(quat, max) {
  if (quat.w < 0) quat.set(-quat.x, -quat.y, -quat.z, -quat.w);
  const ang = 2 * Math.acos(Math.min(1, quat.w));
  return ang > max ? quat.slerp(ID, 1 - max / ang) : quat;
}

// hombro y codo: lleva la mano a `target` con el codo hacia `poleW`
function reach(model, hb, target, poleW, w) {
  hb.upper.getWorldPosition(S); hb.fore.getWorldPosition(E); hb.hand.getWorldPosition(H);
  const a = S.distanceTo(E), c = E.distanceTo(H);
  T.copy(H).lerp(target, w);
  d.subVectors(T, S);
  const len = clamp(d.length(), Math.abs(a - c) + 0.01, (a + c) * 0.98);
  d.normalize();
  // codo: se mezcla el que ya tenía con el de la postura
  pole.subVectors(E, S).normalize().lerp(poleW, w);
  perp.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
  const cos = clamp((a * a + len * len - c * c) / (2 * a * len), -1, 1);
  const elbow = v().copy(S).addScaledVector(d, a * cos).addScaledVector(perp, a * Math.sqrt(1 - cos * cos));
  const wrist = v().copy(S).addScaledVector(d, len);
  aim(model, hb.upper, hb.fore, elbow);
  aim(model, hb.fore, hb.hand, wrist);
}

// muñeca: gira la mano hacia `wanted` repartiendo el giro con el antebrazo (sin doblar la muñeca de más)
function orient(model, hb, wanted, w) {
  hb.hand.getWorldQuaternion(qh);
  qd.copy(wanted).multiply(qw.copy(qh).invert()); // giro que falta (mundo)
  if (qd.w < 0) qd.set(-qd.x, -qd.y, -qd.z, -qd.w);
  hb.hand.getWorldPosition(H); hb.fore.getWorldPosition(E);
  axis.subVectors(H, E).normalize();
  const p = qd.x * axis.x + qd.y * axis.y + qd.z * axis.z;
  qt.set(axis.x * p, axis.y * p, axis.z * p, qd.w).normalize();
  limit(qt, 1.7); qt.slerp(ID, 1 - w);
  turn(model, hb.fore, qt); // giro del antebrazo sobre su eje
  hb.hand.getWorldQuaternion(qh);
  qd.copy(wanted).multiply(qw.copy(qh).invert());
  limit(qd, 1.15).slerp(ID, 1 - w);
  turn(model, hb.hand, qd);
}

const dirW = (out, a, sx) => out.set(a[0] * sx, a[1], a[2]).normalize().applyQuaternion(body);

export function applyStance(inst, dt, fx) {
  const cannon = inst.cannonW || 0;
  const c = cannon > 0.01 ? STANCES[`${inst.heroId}Cannon`] : STANCES[inst.heroId], model = inst.model, B = model.bones;
  if (!c || !B) return;
  if (c.wrap && model.handPose) model.handPose[`wrap${inst.parts[0].S}`] = c.wrap; // dedos cerrados también al atacar
  // peso de la postura: entra suave y se retira deprisa (ataque, defensa, habilidad)
  const goal = inst.stanceOn ? 1 : 0;
  inst.sw = (inst.sw || 0) + (goal - (inst.sw || 0)) * (1 - Math.exp(-(goal ? 7 : 22) * dt));
  const w = cannon > 0.01 ? cannon : inst.sw; // el cañón manda aunque se esté atacando
  // turn: giro del arma sobre su propio mango (dentro del puño) para lucir el filo; solo en la postura
  if (c.turn) inst.parts[0].w.group.rotation.y = c.turn * (w < 0.01 ? 0 : w);
  if (inst.aiming && (w < 0.01 || !c.aim)) { inst.parts[0].w.group.quaternion.identity(); inst.aiming = false; }
  if (w < 0.01) return;
  inst.st = (inst.st || 0) + dt;
  const t = inst.st, mv = clamp((inst.speed || 0) / 4, 0, 1), still = w * (1 - mv);
  const br = Math.sin(t * c.breath), sway = Math.sin(t * c.breath * 0.47);

  // porte del cuerpo: cada uno el suyo; al moverse manda la animación de andar
  if (B.spine) { fx.rot(B.spine, 1, 0, 0, (c.lean + br * 0.012) * still); fx.rot(B.spine, 0, 0, 1, sway * 0.018 * still); }
  if (B.chest) { fx.rot(B.chest, 0, 1, 0, c.twist * still); fx.rot(B.chest, 1, 0, 0, br * 0.022 * still); }
  if (B.head) { fx.rot(B.head, 0, 1, 0, -c.twist * still + sway * 0.06 * still); fx.rot(B.head, 1, 0, 0, -c.lean * still); }
  if (c.brace) { // piernas abiertas y una adelantada
    for (const [n, k] of [['L', 1], ['R', -1]]) {
      if (B[`thigh_${n}`]) { fx.rot(B[`thigh_${n}`], 0, 0, 1, k * c.brace * 0.35 * w); fx.rot(B[`thigh_${n}`], 1, 0, 0, -k * c.brace * 0.7 * w * (1 - mv)); }
      if (B[`foot_${n}`]) { fx.rot(B[`foot_${n}`], 0, 0, 1, -k * c.brace * 0.35 * w); fx.rot(B[`foot_${n}`], 1, 0, 0, k * c.brace * 0.7 * w * (1 - mv)); }
    }
  }
  model.root.updateMatrixWorld(true);
  if (c.body) return;

  (model.body || model.root).getWorldQuaternion(body);
  const pt = inst.parts[0], hb = pt.bones;
  if (!pt.home || !pt.holder.visible || !hb.upper || !hb.fore) return;
  const sx = pt.side;
  hb.upper.getWorldPosition(S); hb.fore.getWorldPosition(E); hb.hand.getWorldPosition(H);
  const L = S.distanceTo(E) + E.distanceTo(H);
  const step = Math.sin((inst.phase || 0)) * mv;
  const off = v().set(c.hand[0] * sx, c.hand[1] + br * 0.015 + Math.abs(step) * 0.03, c.hand[2] + step * 0.07)
    .multiplyScalar(L).applyQuaternion(body);
  const target = v().copy(S).add(off);
  reach(model, hb, target, dirW(v(), c.pole, sx), w);

  // CAÑÓN: muñeca recta y el arma fija al frente, horizontal y con la mira arriba (nunca pierde la alineación)
  if (c.aim) {
    neutral(inst, pt, { dir: [0, 0, 1] }, w);
    pt.holder.updateWorldMatrix(true, false);
    const front = model.root.getWorldQuaternion(q()); // siempre hacia donde mira Bada (hacia el enemigo)
    const fw = v().set(0, 0, 1).applyQuaternion(front), up = v().set(0, 1, 0).applyQuaternion(front);
    const want = q().setFromRotationMatrix(m4.makeBasis(v().crossVectors(fw, up), fw, up));
    pt.w.group.quaternion.identity().slerp(pt.holder.getWorldQuaternion(q()).invert().multiply(want), w);
    pt.w.group.updateMatrixWorld(true);
    inst.aiming = true;
    two(inst, pt, c, w);
    return;
  }
  if (c.neutral) { neutral(inst, pt, c, w); return; }
  // orientación: eje del mango (Y del arma) y cara de la hoja (X)
  const Y = dirW(v(), c.dir, sx), X = dirW(v(), c.side, sx);
  X.addScaledVector(Y, -X.dot(Y)).normalize();
  const Z = v().crossVectors(X, Y);
  qw.setFromRotationMatrix(m4.makeBasis(X, Y, Z));
  hb.hand.getWorldQuaternion(qh);
  const rel = qh.invert().multiply(pt.holder.getWorldQuaternion(q())); // mano → empuñadura (fijo)
  orient(model, hb, qw.clone().multiply(rel.invert()), w);

  // segunda mano sobre el asta
  if (c.two) two(inst, pt, c, w);
}

// MUÑECA RECTA: la mano sigue la línea del antebrazo y el mango se orienta girando el antebrazo sobre su eje
// (como al empuñar de verdad), nunca doblando la muñeca.
function neutral(inst, pt, c, w) {
  const model = inst.model, hb = pt.bones, an = model.anatomy && model.anatomy.hands[pt.S];
  if (!an) return;
  const fingers = () => v().copy(an.axis.a).applyQuaternion(an.metacarpo.getWorldQuaternion(q())).normalize();
  hb.hand.getWorldPosition(H); hb.fore.getWorldPosition(E);
  const f = v().subVectors(H, E).normalize();
  turn(model, hb.hand, q().setFromUnitVectors(fingers(), f).slerp(ID, 1 - w));
  const s = v().set(0, 1, 0).applyQuaternion(pt.holder.getWorldQuaternion(q()));
  const want = dirW(v(), c.dir, pt.side);
  s.addScaledVector(f, -s.dot(f)).normalize(); want.addScaledVector(f, -want.dot(f)).normalize();
  const max = c.roll ?? 2.4; // giro máximo del antebrazo sobre su eje
  const ang = clamp(Math.atan2(v().crossVectors(s, want).dot(f), s.dot(want)), -max, max);
  turn(model, hb.fore, q().setFromAxisAngle(f, ang * w));
  const other = pt.S === 'R' ? 'L' : 'R';
  if (c.fist && model.handPose) model.handPose[`grip${other}`] = c.fist * w;
  if (c.two) two(inst, pt, c, w); // segunda mano sobre el asta
}

function two(inst, pt, c, w) {
  const model = inst.model, B = model.bones, other = pt.S === 'R' ? 'L' : 'R';
  const hb = { upper: B[`upper_arm_${other}`], fore: B[`forearm_${other}`], hand: B[`hand_${other}`] };
  const an = model.anatomy && model.anatomy.hands[other];
  if (!hb.upper || !hb.fore || !hb.hand || !an) return;
  const base = c.twoZ ? pt.w.group : pt.holder; // el asa del cañón está en coordenadas del arma
  base.updateWorldMatrix(true, false);
  const point = base.localToWorld(v().set(0, c.two, c.twoZ || 0));
  const shaft = v().set(0, c.twoZ ? 0 : 1, c.twoZ ? 1 : 0).applyQuaternion(base.getWorldQuaternion(q()));
  const pl = dirW(v(), c.pole, -pt.side);
  // dos pasadas: al girar la mano cambia dónde queda el centro del puño
  const n = c.passes || 2;
  for (let i = 0; i < n; i++) {
    hb.hand.getWorldPosition(H);
    const grip = an.metacarpo.localToWorld(an.gripLocal.clone());
    reach(model, hb, point.clone().sub(grip.sub(H)), pl, i ? 1 : w);
    if (i === n - 1) break;
    hb.hand.getWorldQuaternion(qh);
    const wid = an.axis.w.clone().applyQuaternion(an.metacarpo.getWorldQuaternion(q())).normalize();
    const to = wid.dot(shaft) < 0 ? shaft.clone().negate() : shaft;
    orient(model, hb, q().setFromUnitVectors(wid, to).multiply(qh), i ? 1 : w);
  }
  if (model.handPose) model.handPose[`grip${other}`] = w;
}
