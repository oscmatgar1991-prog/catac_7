/* ======================================================================
   KAIRO — LANZAMIENTO DE LAVA NEGRA (solo animación del cuerpo)
   No cambia la lava, sus tiempos, daño ni alcance: solo giros de hueso.
     preparación → se asienta, gira el torso y arma el brazo izquierdo atrás
     lanzamiento → cadera, torso y hombros disparan el brazo hacia delante
     propagación → sostiene el empuje, con los músculos en tensión
     recuperación → se incorpora con el peso del golpe
   El brazo derecho (el del martillo) hace de contrapeso.
   Direcciones en espacio del cuerpo: X = su izquierda, Y arriba, Z delante.
   ====================================================================== */
import * as THREE from 'three';

const sat = (v) => Math.min(1, Math.max(0, v));
const ease = (k) => k * k * (3 - 2 * k);
const PIES = ['toe_L', 'toe_R', 'foot_L', 'foot_R'];
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qb = new THREE.Quaternion();
const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();

// direcciones de cada tramo del brazo en los dos momentos clave
const ARMAR = { // anticipación
  L: [V(0.62, 0.22, -0.76), V(0.25, 0.94, -0.25), V(0.1, 0.9, 0.42)],
  R: [V(-0.55, -0.45, 0.7), V(-0.15, 0.05, 0.99), null],
};
const LANZAR = { // brazo proyectado, casi estirado
  L: [V(0.16, -0.36, 0.92), V(0.01, -0.4, 0.92), V(0, -0.05, 1)],
  R: [V(-0.68, -0.55, -0.49), V(-0.55, -0.72, -0.1), null],
};

export function lanzamientoKairo(sk) {
  const p = sk.p, d = sk.def;
  if (!p.model || !p.model.bones || !p.model.bones.thigh_L) return null;
  const S = { t: 0, fuera: -1, dy: 0, w: 0 };
  const altura = (B) => { let m = Infinity; for (const n of PIES) if (B[n]) { B[n].updateWorldMatrix(true, false); m = Math.min(m, B[n].getWorldPosition(_v).y); } return m; };

  // lleva el tramo hueso→hijo hacia la dirección pedida (espacio del cuerpo), con peso w
  const apunta = (fx, hueso, hijo, dir, w) => {
    if (!hueso || !hijo || w < 0.002) return;
    hueso.updateWorldMatrix(true, true);
    hueso.getWorldPosition(_a); hijo.getWorldPosition(_b);
    (p.model.body || p.model.root).getWorldQuaternion(_qb);
    _b.sub(_a).normalize().applyQuaternion(_qb.invert()); // dirección actual, en espacio del cuerpo
    _q.setFromUnitVectors(_b, dir);
    const s = Math.sqrt(1 - Math.min(1, _q.w * _q.w));
    if (s < 1e-4) return;
    fx.rot(hueso, _q.x / s, _q.y / s, _q.z / s, 2 * Math.acos(Math.min(1, _q.w)) * w);
  };

  sk.setBones((B, dt, _t, fx) => {
    S.t += dt;
    const T = S.t;
    const entra = ease(sat(T / (d.prep * 0.75)));                       // cargar
    const x = sat((T - d.prep * 0.86) / 0.11), golpe = 1 - (1 - x) ** 4; // liberar: explosivo, frena al final
    const latigo = Math.sin(sat((T - d.prep * 0.86) / 0.42) * Math.PI);  // se pasa un poco y vuelve
    const sale = S.fuera < 0 ? 1 : 1 - ease(sat((T - S.fuera) / Math.max(0.3, d.recover)));
    const w = (S.w = entra * sale);
    if (w < 0.002) { S.dy = 0; return; }
    const andando = sat(Math.hypot(p.vx, p.vz) / 3), pie = w * (1 - 0.82 * andando); // si camina, las piernas siguen andando
    const tension = (Math.sin(T * 33) * 0.014 + Math.sin(T * 51) * 0.008) * golpe * w;
    const empuje = Math.sin(T * 5.5) * 0.035 * golpe * w;
    const mez = (a, b) => a + (b - a) * golpe;
    const antes = altura(B);

    // cadera: rota con el lanzamiento y los muslos la compensan para que los pies no patinen
    const cadera = mez(0.34, -0.3) * w;
    fx.rot(B.root, 0, 1, 0, cadera * (1 - andando));
    // piernas: base ancha y flexionada, pie derecho adelantado; al soltar, el peso pasa delante
    fx.rot(B.thigh_L, 0, 1, 0, -cadera * (1 - andando)); fx.rot(B.thigh_R, 0, 1, 0, -cadera * (1 - andando));
    fx.rot(B.thigh_R, 1, 0, 0, mez(-0.55, -1.05) * pie);
    fx.rot(B.shin_R, 1, 0, 0, mez(0.85, 1.08) * pie);
    fx.rot(B.foot_R, 1, 0, 0, mez(-0.25, -0.3) * pie);
    fx.rot(B.thigh_L, 1, 0, 0, mez(-0.4, 0.34) * pie);
    fx.rot(B.shin_L, 1, 0, 0, mez(0.85, 0.72) * pie);
    fx.rot(B.foot_L, 1, 0, 0, mez(-0.55, -0.85) * pie);
    for (const [l, s] of [['L', 1], ['R', -1]]) { fx.rot(B[`thigh_${l}`], 0, 0, 1, s * 0.36 * pie); fx.rot(B[`foot_${l}`], 0, 0, 1, -s * 0.31 * pie); }

    // torso: se echa atrás girado y descarga hacia delante
    fx.rot(B.spine, 0, 1, 0, mez(0.46, -0.4) * w);
    fx.rot(B.spine, 1, 0, 0, (mez(-0.3, 0.62) + latigo * 0.24) * w + empuje + tension);
    fx.rot(B.chest, 0, 1, 0, mez(0.5, -0.46) * w);
    fx.rot(B.chest, 1, 0, 0, (mez(-0.22, 0.34) + latigo * 0.14) * w);
    // la cabeza no aparta la vista del objetivo
    fx.rot(B.neck, 0, 1, 0, mez(-0.55, 0.46) * w);
    fx.rot(B.neck, 1, 0, 0, mez(0.14, -0.55) * w);
    fx.rot(B.head, 0, 1, 0, mez(-0.4, 0.34) * w);
    fx.rot(B.head, 1, 0, 0, (mez(0.05, -0.2) + latigo * 0.14) * w);

    // brazos
    for (const l of ['L', 'R']) {
      const huesos = [B[`upper_arm_${l}`], B[`forearm_${l}`], B[`hand_${l}`], B[`hand_end_${l}`]];
      for (let i = 0; i < 3; i++) {
        const a = ARMAR[l][i], b = LANZAR[l][i];
        if (!a) continue;
        _d.copy(a).lerp(b, golpe);
        if (l === 'L' && i < 2) _d.y += Math.sin(golpe * Math.PI) * 0.45; // el brazo pasa por arriba, no en línea recta
        apunta(fx, huesos[i], huesos[i + 1], _d.normalize(), w);
      }
    }
    // cola de contrapeso: baja al armar y latiguea al soltar
    for (let i = 1; i <= 6; i++) {
      const b = B[`tail_${i}`]; if (!b) continue;
      fx.rot(b, 0, 1, 0, (mez(-0.09, 0.11) + Math.sin(T * 9 - i * 0.7) * 0.03 * golpe) * w);
      fx.rot(b, 1, 0, 0, latigo * (i > 2 ? 0.07 : 0.02) * w);
    }
    // garra izquierda: cerrada al cargar, abierta al lanzar
    if (p.model.handPose) p.model.handPose.fistL = mez(0.9, 0) * w;

    const despues = altura(B);
    if (Number.isFinite(antes) && Number.isFinite(despues)) S.dy = -(despues - antes);
  });

  const limpiar = () => { sk.pose.dy = 0; sk.pose.rx = 0; sk.pose.sy = 1; if (p.model && p.model.handPose) p.model.handPose.fistL = 0; };
  return {
    tick() { sk.pose.dy = S.dy; sk.pose.rx = 0; sk.pose.sy = 1; },
    salir() { if (S.fuera < 0) S.fuera = S.t; },
    fin() { sk.clearBones(); limpiar(); },
    limpiar,
  };
}
