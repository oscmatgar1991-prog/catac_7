/* 💧 CANTIMPLORA DE ENERGÍA: modelo y animación de beber.
   Dos «sockets» ligados al esqueleto: uno en la cadera (donde se guarda) y otro en la palma de la mano derecha. La cantimplora siempre es
   hija lógica de uno de los dos, así que sigue los movimientos reales del personaje. El brazo se mueve con cinemática inversa sobre los
   huesos que ya existen (no cambia el modelo ni las animaciones: solo se añade una capa mientras se bebe). */
import * as THREE from 'three';
import { addExtra } from '../skills/animesp.js';
import { V, PAL, Bag, rbox, cyl, torus, gem, clamp01, smooth } from './kit.js';

export const FLASK_T = 3.0;                 // duración de la animación (s)
const SIP = 0.56;                           // momento (0..1) en que la energía entra
const size = (fit) => ({ h: 0.23 * fit.hand, w: 0.112 * fit.hand, d: 0.068 * fit.hand });

export function buildCantimplora(fit) {
  const { h, w, d } = size(fit), r = w / 2, k = d / w;
  const g = new THREE.Group();
  const W = PAL.ceramica(), S = PAL.plata(), B = PAL.azul(), K = PAL.negro(), G = PAL.oro(), E = PAL.eter();
  const bag = new Bag();
  // cuerpo torneado y achatado
  const perfil = [[0, -0.5], [0.72, -0.5], [0.94, -0.45], [1, -0.34], [0.9, -0.12], [0.88, 0.08], [1, 0.24], [0.9, 0.33], [0.5, 0.39], [0.34, 0.41], [0, 0.41]].map(([x, y]) => new THREE.Vector2(x * r, y * h));
  bag.add(new THREE.LatheGeometry(perfil, 28), W, { sz: k });
  // blindaje azul: hombro y base
  bag.add(cyl(r * 0.93, r * 1.035, h * 0.075, 28, true), B, { y: h * 0.27, sz: k });
  bag.add(cyl(r * 1.035, r * 0.82, h * 0.085, 28, true), B, { y: -h * 0.43, sz: k });
  // empuñadura antideslizante donde se cierran los dedos
  bag.add(cyl(r * 0.925, r * 0.945, h * 0.2, 28, true), K, { y: -h * 0.03, sz: k });
  for (let i = 0; i < 4; i++) bag.add(torus(r * 0.945, h * 0.006, 5, 32), S, { y: -h * 0.105 + i * h * 0.05, rx: Math.PI / 2, sy: k });
  for (const y of [0.215, -0.355]) bag.add(torus(r * 1.0, h * 0.014, 8, 32), G, { y: h * y, rx: Math.PI / 2, sy: k });
  // nervios laterales
  for (const s of [-1, 1]) {
    bag.add(rbox(w * 0.1, h * 0.62, d * 0.42), S, { x: s * r * 0.96, y: -h * 0.06 });
    bag.add(rbox(w * 0.06, h * 0.2, d * 0.2), B, { x: s * r * 1.04, y: -h * 0.02 });
  }
  // cuello, collar y tapón con cristal
  bag.add(cyl(r * 0.3, r * 0.34, h * 0.07, 20), S, { y: h * 0.44 });
  bag.add(torus(r * 0.34, h * 0.012, 8, 24), G, { y: h * 0.455, rx: Math.PI / 2 });
  bag.add(cyl(r * 0.36, r * 0.36, h * 0.055, 8), B, { y: h * 0.5 });
  bag.add(cyl(r * 0.22, r * 0.3, h * 0.022, 8), G, { y: h * 0.537 });
  // ventanas de energía en las dos caras, con marco
  for (const s of [-1, 1]) {
    bag.add(rbox(w * 0.42, h * 0.27, d * 0.07), G, { y: -h * 0.245, z: s * d * 0.485 });
    bag.add(rbox(w * 0.33, h * 0.235, d * 0.08), K, { y: -h * 0.245, z: s * d * 0.5 });
    bag.add(gem(w * 0.1), E, { y: h * 0.145, z: s * d * 0.47, sz: 0.4, sy: 1.25 });
    bag.add(torus(w * 0.13, w * 0.016, 6, 20), S, { y: h * 0.145, z: s * d * 0.47 });
  }
  bag.into(g);
  // líquido de éter visible (baja al beber)
  const liq = new THREE.Group(); liq.position.y = -h * 0.35; g.add(liq);
  const lm = PAL.luz(0x38f0ff, 1.5);
  for (const s of [-1, 1]) { const m = new THREE.Mesh(rbox(w * 0.25, h * 0.2, d * 0.04), lm); m.position.set(0, h * 0.1, s * d * 0.54); liq.add(m); }
  const gemTop = new THREE.Mesh(gem(r * 0.19), E); gemTop.position.y = h * 0.57; g.add(gemTop);
  g.userData = {
    size: { h, w, d },
    tick(t, sip = 0) {
      E.emissiveIntensity = 1.2 + 0.4 * Math.sin(t * 3) + (sip > 0 && sip < 1 ? 1.2 : 0);
      lm.emissiveIntensity = 1.3 + 0.3 * Math.sin(t * 4);
      liq.scale.y = Math.max(0.12, 1 - sip * 0.88);
      gemTop.rotation.y = t * 1.6;
    },
  };
  return g;
}

/* ---------- cinemática inversa de dos huesos ---------- */
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _dq = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _id = new THREE.Quaternion();
function aimBone(bone, child, target, w) {
  bone.updateWorldMatrix(true, false); child.updateWorldMatrix(true, false);
  bone.getWorldPosition(_A); child.getWorldPosition(_B);
  const cur = _B.sub(_A).normalize(), des = _C.copy(target).sub(_A).normalize();
  _dq.setFromUnitVectors(cur, des); _dq.slerp(_id.identity(), 1 - w);
  bone.getWorldQuaternion(_bq); _bq.premultiply(_dq);
  if (bone.parent) { bone.parent.getWorldQuaternion(_pq); _pq.invert(); _bq.premultiply(_pq); }
  bone.quaternion.copy(_bq); bone.updateMatrixWorld(true);
}
export function twoBoneIK(upper, fore, hand, T, w, pole) {
  upper.updateWorldMatrix(true, false);
  const S = upper.getWorldPosition(new THREE.Vector3()), E = fore.getWorldPosition(new THREE.Vector3()), W = hand.getWorldPosition(new THREE.Vector3());
  const L1 = S.distanceTo(E), L2 = E.distanceTo(W);
  const to = T.clone().sub(S), d = Math.max(Math.abs(L1 - L2) * 1.05, Math.min(to.length(), (L1 + L2) * 0.995)), dir = to.normalize();
  const a = Math.acos(THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const pp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  aimBone(upper, fore, S.clone().addScaledVector(dir, Math.cos(a) * L1).addScaledVector(pp, Math.sin(a) * L1), w);
  aimBone(fore, hand, S.clone().addScaledVector(dir, d), w);
}

// base ortonormal → cuaternión: `up` manda y `front` se ajusta
function basis(up, front) {
  const y = up.clone().normalize(), z = front.clone().addScaledVector(y, -front.dot(y)).normalize(), x = y.clone().cross(z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

export class Trago {
  /* model = héroe · fit = su perfil · rest(bone) = orientación de reposo del hueso respecto al cuerpo */
  constructor(model, fit, rest) {
    this.m = model; this.fit = fit;
    this.u = 1; this.active = false;
    this.saved = new Map();                 // huesos que se tocan: se devuelven a su sitio si la animación base no los mueve
    const B = model.bones, T = fit.torso, dim = size(fit);
    const hipBone = B.spine || B.chest, hand = B.hand_R;
    model.root.updateMatrixWorld(true);
    // SOCKET DE CADERA (lado derecho del héroe, algo por delante)
    const bq = model.body.getWorldQuaternion(new THREE.Quaternion());
    const chest = (B.chest || hipBone).getWorldPosition(new THREE.Vector3());
    const hip = chest.clone().add(V(-(T.w + dim.d * 0.5), T.bottom + dim.h * 0.35, 0.03 * fit.hand).applyQuaternion(bq));
    this.hipSocket = new THREE.Object3D(); this.hipSocket.name = 'socket_cantimplora_cadera';
    hipBone.add(this.hipSocket); this.hipSocket.position.copy(hipBone.worldToLocal(hip.clone()));
    this.hipSocket.quaternion.copy(rest(hipBone).invert()).multiply(basis(V(0, 1, 0), V(1, 0, 0)));
    // SOCKET DE MANO: en la palma, con el eje de la cantimplora hacia el pulgar
    this.handSocket = new THREE.Object3D(); this.handSocket.name = 'socket_cantimplora_mano';
    hand.add(this.handSocket);
    const w = (b, alt) => (b || alt).getWorldPosition(new THREE.Vector3());
    const hp = w(hand), mid = w(B.falange_proximal_corazon_R, B.hand_end_R), idx = w(B.falange_proximal_indice_R, B.hand_end_R), pin = w(B.falange_proximal_menique_R, hand);
    const dir = mid.clone().sub(hp), side = idx.clone().sub(pin);
    if (side.lengthSq() < 1e-8) side.set(0, 0, 1).applyQuaternion(bq);
    side.normalize();
    const palm = side.clone().cross(dir).normalize();
    // se sujeta por la mitad baja: el cuello y el tapón asoman por encima del puño
    const centre = hp.clone().addScaledVector(dir, 0.95).addScaledVector(palm, dim.d * 0.6 + 0.02 * fit.hand).addScaledVector(side, dim.h * 0.2);
    this.handSocket.position.copy(hand.worldToLocal(centre));
    this.handSocket.quaternion.copy(hand.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(basis(side, palm));
    this.off = addExtra(model, () => this.pose());
  }
  start() { this.u = 0; this.active = true; this.drunk = false; }
  stop() { this.active = false; this.u = 1; this.restore(); if (this.m.handPose) this.m.handPose.gripR = 0; }
  dispose() { this.stop(); this.off(); this.hipSocket.removeFromParent(); this.handSocket.removeFromParent(); }
  restore() { for (const [b, s] of this.saved) if (b.quaternion.angleTo(s.set) < 1e-4) b.quaternion.copy(s.was); this.saved.clear(); }
  keep(b) { if (!this.saved.has(b)) this.saved.set(b, { was: b.quaternion.clone(), set: b.quaternion.clone() }); }
  done(b) { this.saved.get(b).set.copy(b.quaternion); }

  /* capa de animación (se ejecuta después de la animación normal del héroe) */
  pose() {
    if (!this.active) return;
    this.restore();
    const m = this.m, B = m.bones, u = this.u, up = B.upper_arm_R, fo = B.forearm_R, hand = B.hand_R;
    if (!up || !fo || !hand) return;
    m.root.updateMatrixWorld(true);
    const bq = m.body.getWorldQuaternion(new THREE.Quaternion());
    const dir = (x, y, z) => V(x, y, z).applyQuaternion(bq);
    const tilt = smooth((u - 0.46) / 0.2) * (1 - smooth((u - 0.74) / 0.1));
    // cabeza: se echa un poco hacia atrás mientras bebe
    const head = B.head;
    if (head) {
      this.keep(head);
      const nod = smooth((u - 0.38) / 0.18) * (1 - smooth((u - 0.74) / 0.14));
      const q = head.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(dir(1, 0, 0), -(0.1 * nod + 0.14 * tilt)));
      head.quaternion.copy(head.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); head.updateMatrixWorld(true);
      this.done(head);
    }
    const dim = size(this.fit);
    // pose en la cadera
    this.hipSocket.updateWorldMatrix(true, false);
    const pHip = this.hipSocket.getWorldPosition(new THREE.Vector3()), qHip = this.hipSocket.getWorldQuaternion(new THREE.Quaternion());
    // pose en la boca: la boquilla toca los labios y la base sube según bebe
    const th = -0.12 + 0.5 * tilt;
    const qMouth = basis(dir(-0.12, -Math.sin(th), -Math.cos(th)), dir(1, 0, 0));
    const neckOut = V(0, 1, 0).applyQuaternion(qMouth).multiplyScalar(dim.h * 0.55 + 0.004);
    const mouthNow = () => {
      const hq = head ? head.getWorldQuaternion(new THREE.Quaternion()) : bq.clone();
      const headRot = this.headRest ? hq.multiply(this.headRest.clone().invert()) : bq;
      return (head || up).getWorldPosition(new THREE.Vector3()).add(V(0, this.fit.mouth.y, this.fit.mouth.z).applyQuaternion(headRot));
    };
    // recorrido: cadera → boca → cadera, con un arco hacia fuera
    const go = smooth((u - 0.27) / 0.21) * (1 - smooth((u - 0.76) / 0.15));
    const arc = Math.sin(go * Math.PI);
    const q = qHip.clone().slerp(qMouth, go);
    const w = smooth(u / 0.2) * (1 - smooth((u - 0.91) / 0.09));
    // la mano adopta la orientación que deja la cantimplora justo así, y el brazo la lleva hasta allí
    const hQ = q.clone().multiply(this.handSocket.quaternion.clone().invert());
    const sc = hand.getWorldScale(new THREE.Vector3());
    const grip = this.handSocket.position.clone().multiply(sc).applyQuaternion(hQ);
    let mouth = mouthNow();
    const wristFor = () => pHip.clone().lerp(mouth.clone().sub(neckOut), go)
      .addScaledVector(dir(-1, 0, 0), arc * 0.09 * this.fit.hand).addScaledVector(dir(0, 0, 1), arc * 0.12 * this.fit.hand).sub(grip);
    let wrist = wristFor();
    const L = () => { const S = up.getWorldPosition(new THREE.Vector3()), E = fo.getWorldPosition(new THREE.Vector3()), W = hand.getWorldPosition(new THREE.Vector3()); return { S, len: (S.distanceTo(E) + E.distanceTo(W)) * 0.99 }; };
    // brazos cortos y cabezas grandes: primero acompaña el hombro (clavícula) y, lo que falte, la cabeza se inclina hacia la boquilla
    const clav = B.clavicle_R;
    if (clav) {
      this.keep(clav);
      const { S, len } = L(), short = S.distanceTo(wrist) - len;
      if (short > 0 && go > 0) {
        const C = clav.getWorldPosition(new THREE.Vector3()), a0 = S.clone().sub(C).normalize(), a1 = wrist.clone().sub(C).normalize();
        const full = new THREE.Quaternion().setFromUnitVectors(a0, a1), ang = a0.angleTo(a1);
        const part = new THREE.Quaternion().slerp(full, ang > 1e-4 ? Math.min(1, 0.7 / ang) * clamp01(short / 0.12) * go : 0);
        const wq = clav.getWorldQuaternion(new THREE.Quaternion()).premultiply(part);
        clav.quaternion.copy(clav.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq)); clav.updateMatrixWorld(true);
      }
      this.done(clav);
    }
    const neck = B.neck || head;
    if (neck && head && go > 0) {
      this.keep(neck);
      let used = 0;
      for (let i = 0; i < 2; i++) {
        const { S, len } = L(), to = wrist.clone().sub(S), short = to.length() - len;
        if (short < 0.004 || used > 0.55) break;
        const N = neck.getWorldPosition(new THREE.Vector3()), m0 = mouth.clone().sub(N), m1 = mouth.clone().addScaledVector(to.normalize(), -short * go).sub(N);
        const full = new THREE.Quaternion().setFromUnitVectors(m0.clone().normalize(), m1.clone().normalize()), ang = m0.angleTo(m1), k = ang > 1e-4 ? Math.min(1, (0.55 - used) / ang) : 0;
        used += ang * k;
        const wq = neck.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().slerp(full, k));
        neck.quaternion.copy(neck.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq)); neck.updateMatrixWorld(true);
        mouth = mouthNow(); wrist = wristFor();
      }
      this.done(neck);
    }
    this.mouthP = mouth;
    this.keep(up); this.keep(fo); this.keep(hand);
    twoBoneIK(up, fo, hand, wrist, w, dir(-0.75, -1, -0.15).normalize());
    const local = hand.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(hQ);
    hand.quaternion.slerp(local, w); hand.updateMatrixWorld(true);
    this.done(up); this.done(fo); this.done(hand);
  }

  /* avanza la animación y coloca la cantimplora en el socket que toca */
  update(dt, obj, t) {
    const u = this.u = Math.min(1, this.u + dt / FLASK_T);
    if (u >= SIP) this.drunk = true;
    const held = smooth((u - 0.25) / 0.05) * (1 - smooth((u - 0.89) / 0.04));   // 0 = en la cadera · 1 = en la mano
    this.hipSocket.updateWorldMatrix(true, false); this.handSocket.updateWorldMatrix(true, false);
    const a = this.hipSocket.getWorldPosition(new THREE.Vector3()), b = this.handSocket.getWorldPosition(new THREE.Vector3());
    const qa = this.hipSocket.getWorldQuaternion(new THREE.Quaternion()), qb = this.handSocket.getWorldQuaternion(new THREE.Quaternion());
    obj.position.copy(a).lerp(b, held); obj.quaternion.copy(qa).slerp(qb, held);
    obj.scale.setScalar(Math.max(0.001, smooth(u / 0.07) * (1 - smooth((u - 0.95) / 0.05))));
    obj.visible = true;
    obj.userData.tick(t, clamp01((u - 0.48) / 0.26));
    if (this.m.handPose) this.m.handPose.gripR = smooth((u - 0.19) / 0.08) * (1 - smooth((u - 0.89) / 0.07));
    if (u >= 1) this.stop();
  }
}
