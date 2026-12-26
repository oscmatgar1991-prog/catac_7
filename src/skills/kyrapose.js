/* ======================================================================
   KYRA — POSES DE PODER (solo animación: huesos encima de la animación del modelo, sin tocar el rig).
   Cada fase pide una pose con nombre y el cuerpo va hacia ella con suavidad (anticipación e inercia).
   Ejes del personaje: X = su izquierda · Y = arriba · Z = delante.
   ====================================================================== */
import * as THREE from 'three';

const CERO = {
  crouch: 0, lean: 0, twist: 0, side: 0, hx: 0, hy: 0, stance: 0,
  lf: 0, lo: 0, lb: 0, rf: 0, ro: 0, rb: 0,   // brazos: adelante, abrir/subir, codo
  up: 0, open: 0, arc: 0, vib: 0, sweep: 0, back: 0, // colas
};

export const POSES = {
  // HACHA (los brazos los lleva el arma)
  alzar:     { crouch: 0.35, lean: -0.28, twist: 0.35, hx: -0.1, stance: 0.12, up: 0.45, open: 0.15 },
  hachazo:   { crouch: 0.8, lean: 0.5, twist: -0.1, hx: -0.25, stance: 0.16, up: -0.25, back: 0.5, arc: 0.2 },
  lado:      { crouch: 0.4, lean: 0.08, twist: -0.6, side: -0.1, hy: 0.35, stance: 0.18, sweep: -0.45, up: 0.15 },
  barrido:   { crouch: 0.45, lean: 0.18, twist: 0.65, side: 0.08, hy: -0.3, stance: 0.18, sweep: 0.6, open: 0.3 },
  cargaGiro: { crouch: 0.85, lean: 0.25, twist: -0.45, hy: 0.25, stance: 0.2, sweep: -0.5, up: -0.1 },
  giro:      { crouch: 0.4, lean: 0.05, stance: 0.12, open: 0.75, up: 0.55, sweep: -0.35 },
  frenada:   { crouch: 0.75, lean: 0.22, twist: 0.3, hx: -0.2, stance: 0.24, open: 0.85, up: 0.3, sweep: 0.25 },
  // ESCUDO DE PRIMAVERA
  invocar:   { crouch: 0.55, lean: 0.25, hx: 0.1, stance: 0.14, lf: 0.45, lb: 0.7, rf: 0.45, rb: 0.7, lo: 0.2, ro: 0.2 },
  florecer:  { crouch: 0.3, lean: -0.15, hx: -0.15, stance: 0.18, lf: 0.55, lo: 1.15, lb: 0.25, rf: 0.55, ro: 1.15, rb: 0.25, open: 0.3, up: 0.2 },
  // SOLSTICIO
  canalizar: { crouch: 0.45, lean: -0.12, hx: -0.15, stance: 0.18, lf: 0.95, lo: 0.4, lb: 0.75, rf: 0.95, ro: 0.4, rb: 0.75, up: 0.6, open: 0.35, arc: 0.2 },
  apuntar:   { crouch: 0.5, lean: 0.14, twist: 0.3, hx: -0.05, hy: -0.2, stance: 0.22, lf: -0.25, lo: 0.45, lb: 0.4, rf: 1.5, ro: 0.1, up: 0.75, open: 0.4, arc: 0.35 },
  lanzar:    { crouch: 0.7, lean: 0.48, twist: -0.12, hx: -0.35, stance: 0.24, lf: 1.45, lo: 0.2, rf: 1.45, ro: 0.2, back: 1.1, up: 0.15 },
  liberar:   { crouch: 0.25, lean: -0.22, hx: -0.12, stance: 0.22, lf: 0.2, lo: 1.0, lb: 0.35, rf: 0.2, ro: 1.0, rb: 0.35, up: 0.55, open: 1.0 },
  // LAS CUATRO ESTACIONES: cuatro siluetas distintas
  concentrar: { crouch: 0.4, lean: 0.15, hx: 0.15, stance: 0.1, lf: 0.7, lb: 1.3, rf: 0.7, rb: 1.3 },
  // Aurora Polar: invocar el iceberg → alzarlo → tomar impulso → lanzarlo → dominio → cerrar
  invocarHielo: { crouch: 1, lean: 0.35, hx: 0.2, stance: 0.22, lf: 0.75, lo: 0.45, lb: 0.35, rf: 0.75, ro: 0.45, rb: 0.35, up: 0.15, open: 0.4 },
  alzarHielo:   { crouch: 0.25, lean: -0.3, hx: -0.4, stance: 0.18, lf: 1.5, lo: 0.6, lb: 0.5, rf: 1.5, ro: 0.6, rb: 0.5, up: 0.8, open: 1, vib: 0.5 },
  impulsoHielo: { crouch: 0.55, lean: -0.45, hx: -0.15, stance: 0.22, lf: -0.5, lo: 0.7, lb: 1.3, rf: -0.5, ro: 0.7, rb: 1.3, up: 0.9, open: 0.7, arc: 0.5 },
  lanzarHielo:  { crouch: 0.6, lean: 0.6, hx: -0.15, stance: 0.26, lf: 1.6, lo: 0.15, lb: 0.05, rf: 1.6, ro: 0.15, rb: 0.05, up: 0.1, open: 0.5, back: 1 },
  dominio:      { crouch: 0.1, lean: -0.22, hx: -0.45, stance: 0.14, lf: 0.35, lo: 1.15, lb: 0.35, rf: 0.35, ro: 1.15, rb: 0.35, up: 0.9, open: 1, arc: 0.25 },
  cerrarHielo:  { crouch: 0.2, lean: -0.15, hx: -0.2, stance: 0.18, lf: 1.35, lo: 1.1, lb: 0.6, rf: 1.35, ro: 1.1, rb: 0.6, up: 0.6, open: 0.3 },
  aurora:    { crouch: 0.1, lean: -0.25, hx: -0.35, stance: 0.14, lo: 1.5, lb: 0.2, ro: 1.5, rb: 0.2, up: 0.85, open: 0.7 },
  primavera: { crouch: 0.85, lean: 0.5, twist: 0.25, hx: -0.15, stance: 0.26, lf: 1.05, lo: 0.3, rf: -0.3, ro: 1.2, rb: 0.5, open: 0.9, up: 0.1, arc: -0.15 },
  verano:    { crouch: 0.15, lean: -0.3, hx: -0.4, stance: 0.2, lf: 0.25, lo: 2.35, lb: 0.25, rf: 0.25, ro: 2.35, rb: 0.25, up: 1.15, open: 0.25, arc: 0.3 },
  otono:     { crouch: 0.6, lean: 0.2, twist: 0.75, side: 0.18, hy: -0.45, stance: 0.28, lf: -0.6, lo: 0.8, lb: 0.6, rf: 1.5, ro: 0.55, sweep: 0.9, open: 0.35, up: 0.25 },
  invierno:  { crouch: 0.05, lean: -0.2, hx: -0.3, stance: 0.08, lf: 0.9, lo: 1.7, lb: 1.1, rf: 0.9, ro: 1.7, rb: 1.1, up: 0.95, open: 0.95, arc: 0.45 },
  golpeHielo: { crouch: 0.95, lean: 0.45, hx: -0.2, stance: 0.3, lf: 0.55, lo: 0.55, rf: 0.55, ro: 0.55, open: 0.7, up: -0.15, back: 0.4 },
  reunir:    { crouch: 0.35, lean: -0.1, hx: -0.25, stance: 0.16, lf: 0.8, lo: 1.1, lb: 0.9, rf: 0.8, ro: 1.1, rb: 0.9, up: 0.3 },
  estallar:  { crouch: 0.6, lean: -0.28, hx: -0.3, stance: 0.3, lf: 0.45, lo: 1.55, rf: 0.45, ro: 1.55, open: 1.2, up: 0.45 },
};

const COLAS = [['pink', -1, 0], ['blue', 1, 1], ['orange', -1, 2], ['red', 1, 3]];

/* brazos: false deja los brazos en manos del arma. colas: false no las toca (las lleva otra capa). */
export function poser(skill, { brazos = true, colas = true } = {}) {
  const m = skill.p.model;
  if (!m || !m.bones) return null;
  const cur = { ...CERO };
  let objetivo = CERO, ritmo = 9, peso = 1;
  const rigs = COLAS.map(([c, sg, i]) => {
    const chain = [];
    for (let k = 1; k <= 8; k++) if (m.bones[`tail_${c}_${k}`]) chain.push(m.bones[`tail_${c}_${k}`]);
    const dir = new THREE.Vector3();
    for (let n = 1; n < chain.length; n++) dir.add(chain[n].position);
    if (m.bones[`tail_${c}_end`]) dir.add(m.bones[`tail_${c}_end`].position);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0, -1);
    dir.normalize();
    const lift = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
    if (lift.lengthSq() < 0.05) lift.set(1, 0, 0);
    return { chain, sg, i, lift: lift.normalize() };
  });

  const fn = (B, dt, t, fx) => {
    const a = 1 - Math.exp(-ritmo * dt);
    for (const k in CERO) cur[k] += ((objetivo[k] || 0) - cur[k]) * a;
    // si camina o corre, las patas y el torso vuelven a su animación normal
    const P = skill.p, v = Math.hypot(P.vx || 0, P.vz || 0);
    const w = peso, q = w * Math.max(0, 1 - v / 4);
    const c = cur.crouch * q, st = cur.stance * q;
    fx.rot(B.spine, 1, 0, 0, cur.lean * q * 0.5); fx.rot(B.chest, 1, 0, 0, cur.lean * q * 0.5);
    fx.rot(B.spine, 0, 1, 0, cur.twist * w * 0.45); fx.rot(B.chest, 0, 1, 0, cur.twist * w * 0.55);
    fx.rot(B.spine, 0, 0, 1, cur.side * q);
    fx.rot(B.neck, 1, 0, 0, cur.hx * w * 0.4); fx.rot(B.head, 1, 0, 0, cur.hx * w * 0.6 - cur.lean * q * 0.45);
    fx.rot(B.head, 0, 1, 0, cur.hy * w - cur.twist * w * 0.35);
    for (const [S, sg, lead] of [['L', 1, 0.12], ['R', -1, -0.08]]) {
      const th = c * (0.5 + lead) + 0.0;
      fx.rot(B[`thigh_${S}`], 1, 0, 0, -th); fx.rot(B[`thigh_${S}`], 0, 0, 1, sg * st);
      fx.rot(B[`shin_${S}`], 1, 0, 0, c * 1.0); fx.rot(B[`foot_${S}`], 1, 0, 0, -c * 0.45); fx.rot(B[`foot_${S}`], 0, 0, 1, -sg * st);
      if (!brazos) continue;
      const f = cur[S === 'L' ? 'lf' : 'rf'] * w, o = cur[S === 'L' ? 'lo' : 'ro'] * w, b = cur[S === 'L' ? 'lb' : 'rb'] * w;
      fx.rot(B[`upper_arm_${S}`], 1, 0, 0, -f); fx.rot(B[`upper_arm_${S}`], 0, 0, 1, sg * o);
      fx.rot(B[`forearm_${S}`], 1, 0, 0, -b);
    }
    if (!colas) return;
    for (const R of rigs) {
      const n = R.chain.length; if (!n) continue;
      R.chain.forEach((bone, i) => {
        const u = 1 / n, onda = Math.sin(t * 22 - i * 0.9 + R.i * 1.7);
        fx.rot(bone, R.lift.x, R.lift.y, R.lift.z, (cur.up * 0.95 * u + cur.arc * u * (i / n) * 2 + cur.vib * onda * 0.05) * w);
        fx.rot(bone, 0, 0, 1, R.sg * cur.open * 0.55 * u * (R.i > 1 ? 0.6 : 1) * w);
        fx.rot(bone, 0, 1, 0, (cur.sweep * 0.7 * u - R.sg * cur.back * 0.4 * u + cur.vib * Math.cos(t * 19 - i + R.i) * 0.04) * w);
      });
    }
  };
  const antes = m.boneFx;
  m.boneFx = fn; skill._bones = true; void antes;
  return {
    /* pose por nombre; `extra` suma o sustituye valores (p. ej. la vibración según el tamaño del sol) */
    ir(nombre, rate = 9, extra) { objetivo = { ...(POSES[nombre] || CERO), ...(extra || {}) }; ritmo = rate; },
    soltar(rate = 7) { objetivo = CERO; ritmo = rate; },
    set peso(v) { peso = v; },
    // cuánto hay que bajar el cuerpo para que las patas sigan apoyadas al flexionarlas
    get baja() { const P = skill.p, v = Math.hypot(P.vx || 0, P.vz || 0); return -(skill.p.H || 1.75) * 0.075 * cur.crouch * cur.crouch * Math.max(0, 1 - v / 4) - (skill.p.H || 1.75) * 0.02 * cur.crouch; },
    fin() { if (m.boneFx === fn) m.boneFx = null; },
  };
}
