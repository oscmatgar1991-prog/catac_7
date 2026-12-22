/* ======================================================================
   KAIRO — POSTURA DE GUARDIÁN VOLCÁNICO (Escudo Géiser)
   Solo animación corporal y unas brasas que recorren su lomo. No cambia el
   géiser, su duración, protección, daño ni el modelo (solo giros de hueso).
     activación → se agacha, adelanta el torso y planta las garras
     erupción   → «aguanta el golpe» justo cuando brotan los géiseres
     activo     → respira, vigila, mueve la cola, energía por las placas
     final      → vuelve con suavidad a su animación normal
   ====================================================================== */
import * as THREE from 'three';
import { V } from './base.js';
import { rnd } from './attack.js';

const sat = (v) => Math.min(1, Math.max(0, v));
const ease = (k) => k * k * (3 - 2 * k);
const PIES = ['toe_L', 'toe_R', 'foot_L', 'foot_R'];
const LOMO = ['tail_5', 'tail_4', 'tail_3', 'tail_2', 'tail_1', 'spine', 'chest', 'neck', 'head'];
const _v = new THREE.Vector3();

export function guardianKairo(sk) {
  const p = sk.p, d = sk.def;
  if (!p.model || !p.model.bones || !p.model.bones.thigh_L) return null;
  const S = { t: 0, w: 0, golpe: 0, fuera: -1, dy: 0, pulso: 0 };
  const activacion = d.prep + Math.min(0.22, d.crackT * 0.45);

  const altura = (B) => { let m = Infinity; for (const n of PIES) if (B[n]) { B[n].updateWorldMatrix(true, false); m = Math.min(m, B[n].getWorldPosition(_v).y); } return m; };

  sk.setBones((B, dt, _t, fx) => {
    S.t += dt;
    // peso de la postura: entra durante la activación y sale en la recuperación
    const entra = ease(sat(S.t / activacion));
    const sale = S.fuera < 0 ? 1 : 1 - ease(sat((S.t - S.fuera) / Math.max(0.3, d.recover)));
    const w = (S.w = entra * sale);
    S.golpe = Math.max(0, S.golpe - dt * 2.6);
    if (w < 0.002) { S.dy = 0; return; }
    // puede seguir caminando con el escudo: entonces las piernas apenas se flexionan y dejan andar
    const andando = sat(Math.hypot(p.vx, p.vz) / 3), pie = w * (1 - 0.8 * andando);
    const t = S.t, g = S.golpe * w;
    const resp = Math.sin(t * 4.2) * w, peso = Math.sin(t * 1.7) * w, vigila = Math.sin(t * 2.1) * Math.sin(t * 0.8 + 1) * w;
    const tension = (Math.sin(t * 31) * 0.012 + Math.sin(t * 47) * 0.008) * w * (0.4 + S.golpe * 2); // músculos en tensión

    const antes = altura(B);
    // piernas: separadas y flexionadas
    for (const [l, s] of [['L', 1], ['R', -1]]) {
      const extra = s * peso * 0.05;
      fx.rot(B[`thigh_${l}`], 1, 0, 0, -(0.78 + extra + g * 0.2) * pie - resp * 0.02);
      fx.rot(B[`thigh_${l}`], 0, 0, 1, s * 0.34 * pie);
      fx.rot(B[`shin_${l}`], 1, 0, 0, (1.3 + extra * 2 + g * 0.35) * pie);
      fx.rot(B[`foot_${l}`], 1, 0, 0, -(0.52 + extra + g * 0.15) * pie);
      fx.rot(B[`foot_${l}`], 0, 0, 1, -s * 0.3 * pie);
    }
    // torso adelantado, como resistiendo un empuje
    fx.rot(B.spine, 1, 0, 0, (0.34 + g * 0.16) * w + resp * 0.035 + tension);
    fx.rot(B.spine, 0, 0, 1, peso * 0.05);
    fx.rot(B.chest, 1, 0, 0, (0.2 + g * 0.1) * w - resp * 0.05);
    // cabeza alta y desafiante, vigilando a los lados
    fx.rot(B.neck, 1, 0, 0, -0.42 * w - g * 0.1);
    fx.rot(B.neck, 0, 1, 0, vigila * 0.22);
    fx.rot(B.head, 1, 0, 0, -0.26 * w + resp * 0.03 + g * 0.3);
    fx.rot(B.head, 0, 1, 0, vigila * 0.2);
    // brazos delanteros abiertos, codos doblados y garras al frente
    for (const [l, s] of [['L', 1], ['R', -1]]) {
      fx.rot(B[`upper_arm_${l}`], 1, 0, 0, -(0.75 + g * 0.3) * w + resp * 0.06);
      fx.rot(B[`upper_arm_${l}`], 0, 0, 1, -s * (0.78 + g * 0.22 + resp * 0.04) * w);
      fx.rot(B[`forearm_${l}`], 1, 0, 0, -(0.95 - g * 0.3) * w + tension * 2);
      fx.rot(B[`forearm_${l}`], 0, 1, 0, -s * 0.45 * w);
      fx.rot(B[`hand_${l}`], 1, 0, 0, -0.4 * w);
    }
    // cola extendida hacia atrás haciendo de contrapeso
    for (let i = 1; i <= 6; i++) {
      const b = B[`tail_${i}`]; if (!b) continue;
      fx.rot(b, 1, 0, 0, (i === 1 ? 0.2 : i > 3 ? -0.04 : 0) * w);
      fx.rot(b, 0, 1, 0, Math.sin(t * 2.6 - i * 0.65) * (0.05 + i * 0.022) * w);
    }
    // las garras siguen en el suelo: se baja el cuerpo justo lo que la flexión levantó los pies
    const despues = altura(B);
    if (Number.isFinite(antes) && Number.isFinite(despues)) S.dy = -(despues - antes);
  });

  // energía volcánica que sube desde la cola hasta la cabeza por las placas del lomo
  const energia = (dt) => {
    const B = p.model && p.model.bones; if (!B || S.w < 0.4) return;
    S.pulso += dt * 1.9;
    const i = Math.floor((S.pulso % 1) * LOMO.length), b = B[LOMO[i]];
    if (!b) return;
    b.getWorldPosition(_v);
    const atras = i > 4 ? 0.16 : 0.04, f = sk.fwd;
    const x = _v.x - f.x * atras * p.H, y = _v.y + 0.05 * p.H, z = _v.z - f.z * atras * p.H;
    sk.vfx.orb(V(x, y, z), { r: 0.065 * p.H, color: i % 2 ? 0xffb030 : 0xff5a10, opacity: 0.75 * S.w, life: 0.16, grow: 1.3 });
    if (Math.random() < 0.7) sk.g.fx.ember(x + rnd(-0.08, 0.08), y, z + rnd(-0.08, 0.08), 0.8);
  };

  return {
    // se llama en cada etapa del géiser (dibujo del cuerpo)
    tick(dt) { energia(dt); sk.pose.dy = S.dy; sk.pose.rx = 0; sk.pose.sy = 1; },
    golpe() { S.golpe = 1; },
    salir() { if (S.fuera < 0) S.fuera = S.t; },
    fin() { sk.clearBones(); sk.pose.dy = 0; sk.pose.rx = 0; sk.pose.sy = 1; },
  };
}
