import * as THREE from 'three';
import { WEAPONS } from './models.js';

/* ======================================================================
   ARMA EN EL MENÚ DE SELECCIÓN
   Muestra el arma propia de cada héroe (la misma de la partida: WEAPONS[id].build()) sostenida en su mano, pero como
   un elemento VISUAL INDEPENDIENTE:
   · no engancha nada en los huesos del esqueleto (el modelo compartido con la partida no se toca);
   · no usa el sistema de armas ni sus animaciones: es un grupo aparte, colgado de la raíz del héroe;
   · la posición sale del mismo cálculo de agarre que usa la partida (metacarpo/palma real del esqueleto), medido
     una sola vez con el héroe en su pose de reposo; el brazo no se mueve ni se deforma.
   Al salir de la pantalla se retira y se libera (dispose).
   ====================================================================== */
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

// copia la transformación MUNDIAL de un soporte temporal (colgado de un hueso solo para medir) a un grupo estático
function bake(holder, bone, root, out) {
  bone.add(holder);
  bone.updateWorldMatrix(true, false);
  holder.updateWorldMatrix(true, false);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m = new THREE.Matrix4().multiplyMatrices(inv, holder.matrixWorld);
  m.decompose(out.position, out.quaternion, out.scale);
  bone.remove(holder);
}

export function mountMenuWeapon(model) {
  const W = model && model.def && WEAPONS[model.def.id];
  if (!W || !model.root) return null;
  const root = model.root, frame = model.body || root;
  root.updateMatrixWorld(true);
  const B = model.bones || {};
  const wrap = new THREE.Group();
  wrap.name = 'arma_menu';
  const parts = [];
  const sides = W.dual ? ['R', 'L'] : [W.hand];
  for (const side of sides) {
    let built = null;
    try {
      if (W.holdBy === 'wing') built = wing(model, W, side, frame, root);
      else built = handWeapon(model, W, side, frame, root);
    } catch (e) { console.warn('Arma del menú:', e); }
    if (built) { wrap.add(built.holder); parts.push(built); }
  }
  if (!parts.length) return null;
  root.add(wrap);
  return {
    group: wrap,
    update(t) { for (const p of parts) { const f = p.w && p.w.anim; if (typeof f === 'function') { try { f(t, 0); } catch (e) { /* adorno */ } } } },
    dispose() {
      if (wrap.parent) wrap.parent.remove(wrap);
      wrap.traverse((o) => { if (o.geometry && !o.userData.shared) o.geometry.dispose && o.geometry.dispose(); });
    },
  };
}

function handWeapon(model, W, side, frame, root) {
  const hand = B(model, `hand_${side}`);
  if (!hand) return null;
  const w = W.build();
  const holder = new THREE.Group(), tmp = new THREE.Group();
  const an = model.anatomy && model.anatomy.hands[side];
  if (an) {
    const Yv = an.axis.w.clone().normalize();
    const X = an.axis.a.clone().multiplyScalar(W.axisX || 1);
    X.addScaledVector(Yv, -X.dot(Yv)).normalize();
    const Zv = new THREE.Vector3().crossVectors(X, Yv).normalize();
    _m.makeBasis(X, Yv, Zv);
    tmp.quaternion.setFromRotationMatrix(_m);
    tmp.position.copy(an.gripLocal);
    if (W.tilt) tmp.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Z, W.tilt));
    an.metacarpo.getWorldScale(_s);
    const bs = _s.x || 1;
    if (W.gripOffset) tmp.position.add(new THREE.Vector3(...W.gripOffset).applyQuaternion(tmp.quaternion).multiplyScalar(1 / bs));
    tmp.scale.setScalar(1 / bs);
    tmp.add(w.group);
    an.metacarpo.add(tmp);
    if (W.restDir) {
      root.updateMatrixWorld(true);
      const qf = frame.getWorldQuaternion(new THREE.Quaternion());
      tmp.updateWorldMatrix(true, false);
      const qh = tmp.getWorldQuaternion(new THREE.Quaternion());
      const want = new THREE.Vector3(...W.restDir).applyQuaternion(qf).normalize();
      const q1 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0).applyQuaternion(qh), want).multiply(qh);
      if (W.restSide) {
        const xw = new THREE.Vector3(1, 0, 0).applyQuaternion(q1), sd = new THREE.Vector3(...W.restSide).applyQuaternion(qf);
        sd.addScaledVector(want, -sd.dot(want)).normalize();
        const ang = Math.atan2(new THREE.Vector3().crossVectors(xw, sd).dot(want), xw.dot(sd));
        q1.premultiply(new THREE.Quaternion().setFromAxisAngle(want, ang));
      }
      tmp.quaternion.copy(an.metacarpo.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q1));
    }
    an.metacarpo.remove(tmp);
    // se mide con el soporte colgado del metacarpo y se deja fijo
    an.metacarpo.add(tmp);
    tmp.updateWorldMatrix(true, false);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    new THREE.Matrix4().multiplyMatrices(inv, tmp.matrixWorld).decompose(holder.position, holder.quaternion, holder.scale);
    an.metacarpo.remove(tmp);
    holder.add(w.group);
    return { w, holder };
  }
  // sin anatomía (modelos sin dedos): centro del puño entre la mano y su punta
  hand.getWorldPosition(_a);
  const end = B(model, `hand_end_${side}`);
  if (end) { end.getWorldPosition(_b); _a.lerp(_b, 0.55); }
  frame.worldToLocal(_c.copy(_a));
  const sx = Math.sign(_c.x) || (side === 'R' ? -1 : 1);
  frame.localToWorld(_a.copy(_c));
  const dir = new THREE.Vector3(...W.dir).normalize();
  const fc = new THREE.Vector3(...W.face);
  if (fc.x !== 0) fc.x *= -sx;
  fc.addScaledVector(dir, -fc.dot(dir)).normalize();
  const xx = new THREE.Vector3().crossVectors(dir, fc).normalize();
  _m.makeBasis(xx, dir, fc);
  frame.getWorldQuaternion(_q);
  _q.multiply(new THREE.Quaternion().setFromRotationMatrix(_m));
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  new THREE.Matrix4().multiplyMatrices(inv, new THREE.Matrix4().compose(_a, _q, new THREE.Vector3(1, 1, 1))).decompose(holder.position, holder.quaternion, holder.scale);
  holder.add(w.group);
  return { w, holder };
}

// Ámbar: cada disco flota junto a la punta de su ala (como en la partida)
function wing(model, W, side, frame, root) {
  const w1 = B(model, `wing_${side}_1`), w3 = B(model, `wing_${side}_3`), w4 = B(model, `wing_${side}_4`);
  if (!w1 || !w3 || !w4) return handWeapon(model, { ...W, holdBy: null }, side, frame, root);
  const w = W.build();
  const H = model.height || 1.6;
  w3.getWorldPosition(_a); w4.getWorldPosition(_b);
  _a.lerp(_b, W.wingAt ?? 0.4);
  frame.worldToLocal(_c.copy(_a));
  const sx = Math.sign(_c.x) || (side === 'R' ? -1 : 1);
  const off = W.wingOffset || [0.06, 0, 0.05];
  _c.x += sx * off[0] * H; _c.y += off[1] * H; _c.z += off[2] * H;
  frame.localToWorld(_a.copy(_c));
  const dir = new THREE.Vector3(0, 1, 0), fc = new THREE.Vector3(sx, 0, 0.2).normalize();
  const xx = new THREE.Vector3().crossVectors(dir, fc).normalize();
  _m.makeBasis(xx, dir, fc);
  frame.getWorldQuaternion(_q);
  _q.multiply(new THREE.Quaternion().setFromRotationMatrix(_m));
  const holder = new THREE.Group();
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  new THREE.Matrix4().multiplyMatrices(inv, new THREE.Matrix4().compose(_a, _q, new THREE.Vector3(1, 1, 1))).decompose(holder.position, holder.quaternion, holder.scale);
  holder.add(w.group);
  return { w, holder };
}

function B(model, name) { return model.bones && model.bones[name] ? model.bones[name] : null; }
void bake; void _q2; void Y;
