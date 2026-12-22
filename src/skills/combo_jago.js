/* ======================================================================
   JAGLION — COMBO DE OBSIDIANA
   1.º COLMILLO   tajo diagonal: estela que sigue la hoja y corte limpio
   2.º REVÉS      giro, estela ancha y tres hojas de obsidiana lanzadas
   3.º TORMENTA   las hojas se forman, apuntan, salen en ráfaga, se clavan,
                  estallan y se deshacen
   Daño, alcance, ángulo, empuje, coste y recarga: los de siempre (hitArc con
   los mismos valores, aplicado en el fotograma de contacto). No cambia
   modelo, cámara ni controles. Los efectos están en vfx_obsidiana.js.
   ====================================================================== */
import * as THREE from 'three';
import { hojas, astillas, particulas, estela, tajoArco, aura, corte, fogonazo, grietas, MOVIL, sat, out3 } from './vfx_obsidiana.js';
import { react } from './remates.js';
import { rnd, TAU } from './attack.js';
import { ease, lerp, V } from './base.js';
import { terrainH } from '../terrain.js';

const back = (k) => { const s = 1.4, t = k - 1; return t * t * ((s + 1) * t + s) + 1; };

/* ---------- COREOGRAFÍA: tronco, cabeza, brazo libre y piernas ----------
   Se suma DESPUÉS de la animación y de la capa del arma, con giros suaves
   (sin estirar ni escalar huesos). Si nadie la manda, vuelve a cero sola. */
const KEYS = ['twist', 'lean', 'side', 'head', 'off', 'offF', 'legF', 'legB', 'knee'];
function cuerpo(model) {
  let B = model.__combo;
  if (!B) B = model.__combo = { v: Object.fromEntries(KEYS.map((k) => [k, 0])), live: 0 };
  if (model.armFx !== B.wrap) {
    const base = model.armFx;
    B.wrap = (bones, dt, t, fx) => {
      if (base) base(bones, dt, t, fx);
      const v = B.v;
      if (B.live > 0) B.live -= dt; else for (const k of KEYS) v[k] *= Math.exp(-10 * dt);
      if (!KEYS.some((k) => Math.abs(v[k]) > 0.003)) return;
      fx.rot(bones.spine, 0, 1, 0, v.twist * 0.55); fx.rot(bones.chest, 0, 1, 0, v.twist * 0.45);
      fx.rot(bones.spine, 1, 0, 0, v.lean * 0.6); fx.rot(bones.chest, 1, 0, 0, v.lean * 0.4);
      fx.rot(bones.spine, 0, 0, 1, v.side);
      fx.rot(bones.head, 0, 1, 0, -v.twist * 0.6); fx.rot(bones.head, 1, 0, 0, v.head - v.lean * 0.4);
      fx.rot(bones.upper_arm_L, 0, 0, 1, -v.off); fx.rot(bones.upper_arm_L, 1, 0, 0, -v.off * 0.4); fx.rot(bones.forearm_L, 1, 0, 0, -v.offF);
      fx.rot(bones.thigh_L, 1, 0, 0, -v.legF); fx.rot(bones.shin_L, 1, 0, 0, v.legF * 0.8 + v.knee);
      fx.rot(bones.thigh_R, 1, 0, 0, v.legB - v.knee * 0.5); fx.rot(bones.shin_R, 1, 0, 0, v.knee);
    };
    model.armFx = B.wrap;
  }
  return B;
}
// envuelve una etapa del arma para que además mueva el cuerpo
function con(sk, st, to) {
  const e0 = st.enter, t0 = st.tick;
  let from;
  st.enter = () => { const B = cuerpo(sk.p.model); from = { ...B.v }; if (e0) e0(); };
  st.tick = (dt, k) => {
    if (t0) t0(dt, k);
    const B = cuerpo(sk.p.model), e = ease(sat(k * 1.15));
    B.live = 0.1;
    for (const key of KEYS) B.v[key] = lerp(from[key], to[key] || 0, e);
  };
  return st;
}

/* La estela antigua del arma guarda 0,7 s de recorrido y forma un abanico plano: mientras dura un
   golpe de este combo se apaga (la sustituyen las estelas de obsidiana) y después se restaura. */
function sinEstelaDelArma(sk, dur) {
  const inst = sk.W && sk.W.cur;
  if (!inst) return;
  const ts = [...inst.trails, ...(inst.auras || [])];
  for (const tr of ts) { if (tr.gain0 === undefined) tr.gain0 = tr.gain; tr.gain = 0; }
  const turno = (inst.turnoEstela = (inst.turnoEstela || 0) + 1);
  sk.vfx.add(new THREE.Group(), dur, (it) => {
    if (it.t >= dur - 0.001 && inst.turnoEstela === turno) for (const tr of ts) { tr.pts.length = 0; tr.gain = tr.gain0; }
  });
}

/* ---------- LA KATANA REAL: empuñadura y punta ---------- */
function ejes(sk, grip, tip) {
  const W = sk.W, pt = W && W.cur && W.cur.parts[0];
  if (!pt) return false;
  pt.holder.getWorldPosition(grip); W.partTip(0, tip);
  return true;
}
function estelaArma(sk, dur, ancho, opts) {
  const grip = V(0, 0, 0), tip = V(0, 0, 0);
  estela(sk, dur, (t, a, b) => {
    if (!ejes(sk, grip, tip)) return false;
    const d = tip.sub(grip);
    a.copy(grip).addScaledVector(d, 0.8); b.copy(grip).addScaledVector(d, 1.15 + 0.32 * ancho);
    return true;
  }, { ...opts, centro: (c) => c.set(sk.p.pos.x, sk.p.pos.y + 1.15, sk.p.pos.z) });
}
// estela fina que acompaña a una pieza en vuelo, de cara a la cámara
function estelaPieza(sk, q, dur, ancho) {
  const prev = V(0, 0, 0), lado = V(0, 0, 0), v = V(0, 0, 0);
  let hay = false;
  estela(sk, dur, (t, a, b) => {
    if (!q.vuela) { hay = false; return false; }
    v.subVectors(q.pos, prev); prev.copy(q.pos);
    if (!hay) { hay = true; return false; }
    lado.subVectors(sk.g.camera.position, q.pos).cross(v).normalize().multiplyScalar(ancho);
    a.copy(q.pos).sub(lado); b.copy(q.pos).add(lado);
    return true;
  }, { vida: 0.14, poder: 0.9 });
}

/* ---------- TAJOS DE LOS GOLPES 1 Y 2, siguiendo el recorrido real de la katana ----------
   ángulo: 0 delante, + hacia la izquierda de Jaglion. El 1.º cruza por arriba de derecha a
   izquierda; el 2.º vuelve de izquierda a derecha bajando en diagonal. */
const TAJOS = [
  { de: -2.15, a: 1.5, radio: 1.65, alto: (a) => 1.0 + 0.95 * Math.cos(a * 0.75), grosor: 1.2 },
  { de: 1.75, a: -2.25, radio: 2.0, alto: (a) => 1.3 + 0.42 * a, grosor: 1.4 },
];
function formaTajo(sk, c, radio, baja) {
  const p = sk.p.pos, f = sk.p.facing, x0 = p.x, y0 = p.y, z0 = p.z;
  return (s, punto, ancho) => {
    const a = lerp(c.de, c.a, s), dx = Math.sin(f + a), dz = Math.cos(f + a), r = radio * (0.9 + 0.16 * Math.sin(Math.PI * s));
    punto.set(x0 + dx * r, y0 + c.alto(a) - baja, z0 + dz * r);
    ancho.set(dx * 0.55, 0.83, dz * 0.55); // inclinado: se ve la cara desde detrás
  };
}

/* ---------- MATERIA: polvo, chispas y humo mineral ---------- */
function polvo(M, at, n, { radio = 0.4, v = 2.2, tam = 0.7, color = 0x8a7a78, alfa = 0.55, life = 0.7 } = {}) {
  for (let i = 0; i < (MOVIL ? Math.ceil(n * 0.6) : n); i++) {
    const a = rnd(0, TAU), r = rnd(0, radio);
    M.humo(V(at.x + Math.sin(a) * r, at.y + rnd(0.05, 0.3), at.z + Math.cos(a) * r), V(Math.sin(a) * rnd(0.3, v), rnd(0.1, 0.9), Math.cos(a) * rnd(0.3, v)), { tam: tam * rnd(0.6, 1.3), life: life * rnd(0.7, 1.3), color, alfa });
  }
}
function chispas(M, at, dir, n, { v = 7, abre = 0.9, color = 0xffa050, tam = 0.06, life = 0.35 } = {}) {
  for (let i = 0; i < (MOVIL ? Math.ceil(n * 0.6) : n); i++) {
    const d = V(dir.x + rnd(-abre, abre), rnd(-0.2, 1), dir.z + rnd(-abre, abre)).normalize().multiplyScalar(rnd(v * 0.4, v * 1.3));
    M.chispa(at, d, { color: i % 3 ? color : 0xb070ff, tam: tam * rnd(0.6, 1.4), life: life * rnd(0.6, 1.4) });
  }
}

/* ====================================================================== */
/*  El combo                                                               */
/* ====================================================================== */
export function installComboJago(KatanaSkill) {
  KatanaSkill.prototype.build = function () {
    const sk = this, d = this.def, extra = this.drawn ? 0.1 : 0;
    sinEstelaDelArma(sk, 1.6);
    const ctx = () => ({ g: sk.g, p: sk.p, vfx: sk.vfx });
    let hecho = false, M0 = null;
    const materia = () => (M0 = M0 || particulas(sk, 3.2));
    // golpe en el fotograma de contacto: mismo hitArc que antes (alcance, ángulo, daño y empuje)
    const golpe = (rango, arco, dmg, fuerza, alTocar) => {
      if (hecho) return 0;
      hecho = true;
      return sk.hitArc(rango, arco, dmg, fuerza, alTocar);
    };
    // impacto sobre un enemigo: corte marcado, astillas, chispas y polvo (sin esferas ni anillos)
    const choque = (t, k, reaccion, cruz) => {
      const at = V(t.pos.x, t.pos.y + (t.heavy ? t.S.height * 0.45 : 0.85), t.pos.z), f = sk.fwd, M = materia();
      corte(sk, at, 1.7 * k, rnd(0.5, 0.9), 0.24);
      if (cruz) corte(sk, at, 1.4 * k, rnd(-1.0, -0.6), 0.28);
      fogonazo(sk, at, 1.3 * k, 0.16);
      astillas(sk, at, f, Math.round(6 * k), { v: 6 * k, abre: 0.7, largo: 0.2 });
      chispas(M, at, f, Math.round(14 * k), { v: 8 });
      polvo(M, at, 3, { radio: 0.2, v: 1.4, tam: 0.6, color: 0x3a2c52, alfa: 0.6, life: 0.55 });
      react(ctx(), t, reaccion);
    };

    /* ---------- hojas lanzadas: se forman, vuelan en curva, se clavan y estallan ---------- */
    const lanza = (q, p0, p1, p2, k) => { // punto y dirección de la trayectoria
      const u = 1 - k;
      q.pos.set(u * u * p0.x + 2 * u * k * p1.x + k * k * p2.x, u * u * p0.y + 2 * u * k * p1.y + k * k * p2.y, u * u * p0.z + 2 * u * k * p1.z + k * k * p2.z);
      return V(2 * u * (p1.x - p0.x) + 2 * k * (p2.x - p1.x), 2 * u * (p1.y - p0.y) + 2 * k * (p2.y - p1.y), 2 * u * (p1.z - p0.z) + 2 * k * (p2.z - p1.z)).normalize();
    };
    const destino = (i, blancos) => {
      const p = sk.p, f = sk.fwd;
      const t = blancos.length && i % 4 !== 3 ? blancos[i % blancos.length] : null;
      if (t) return V(t.pos.x + rnd(-0.25, 0.25), t.pos.y + rnd(0.55, 1.15), t.pos.z + rnd(-0.25, 0.25));
      const l = rnd(-1.3, 1.3), r = d.range * rnd(0.7, 1.5), x = p.pos.x + f.x * r + f.z * l, z = p.pos.z + f.z * r - f.x * l;
      return V(x, terrainH(x, z) + 0.2, z);
    };
    const enCono = (rango, arco) => [...sk.combat.inCone(sk.p.pos.x, sk.p.pos.z, sk.p.facing, arco * Math.PI / 360, rango)].filter((t) => !t.dead && !t.prop);
    // 0 pegado a la cámara, 1 lejos: lo que queda muy por delante de Jaglion se deshace (la cámara no se toca)
    const lejos = (at) => { const c = sk.g.camera.position; return sat((c.distanceTo(at) - (c.distanceTo(V(sk.p.pos.x, sk.p.pos.y + 1, sk.p.pos.z)) - 3.6)) / 1.4); };
    const estallar = (at, f, k) => {
      const M = materia();
      astillas(sk, at, f, Math.round(5 * k), { v: 6, abre: 1, largo: 0.24, life: 0.75 });
      chispas(M, at, f, Math.round(9 * k), { v: 7 });
      polvo(M, at, 2, { radio: 0.15, v: 1.6, tam: 0.6, color: 0x34264e, alfa: 0.7, life: 0.6 });
    };

    /* ---------- 2.º: tres hojas que siguen el giro y salen hacia delante ---------- */
    const volea = () => {
      const p = sk.p, f = V(sk.fwd.x, 0, sk.fwd.z), blancos = enCono(d.range * 1.6, 110);
      hojas(sk, 3, 0.62, (q) => {
        const lado = (q.i - 1) * 0.95, alto = 1.25 + (q.i === 1 ? 0.55 : 0);
        q.p0 = V(p.pos.x + f.z * lado - f.x * 0.2, p.pos.y + alto, p.pos.z - f.x * lado - f.z * 0.2);
        q.p2 = destino(q.i, blancos);
        q.p1 = q.p0.clone().addScaledVector(f, 1.3); q.p1.x += f.z * lado * 0.9; q.p1.z -= f.x * lado * 0.9; q.p1.y += 0.5;
        q.sale = 0.1 + q.i * 0.03; q.pos.copy(q.p0); q.vuela = false;
        estelaPieza(sk, q, 0.4, 0.09);
      }, (q, t) => {
        const k = sat((t - q.sale) / 0.14);
        q.vuela = k > 0 && k < 1;
        if (k <= 0) { q.pos.copy(q.p0); q.dir.subVectors(q.p1, q.p0).normalize(); }
        else if (k < 1) q.dir.copy(lanza(q, q.p0, q.p1, q.p2, k * k * 0.4 + k * 0.6));
        else { q.pos.copy(q.p2); if (!q.roto) { q.roto = true; estallar(q.p2, f, 0.8); } }
        q.largo = 0.95; q.giro += q.vuela ? 0.5 : 0.02; q.calor = k;
        q.dis = k >= 1 ? sat((t - q.sale - 0.2) / 0.16) : 1 - sat(t / 0.11);
      });
    };

    const lunas = (paso, dur) => {
      const c = TAJOS[paso], M = materia();
      let n = 0;
      tajoArco(sk, formaTajo(sk, c, c.radio, 0), { barrido: dur * 0.95, resto: paso ? 0.22 : 0.18, grosor: c.grosor, alAvanzar: (at) => {
        const f = sk.fwd;
        chispas(M, at, V(f.x * 0.4, 0, f.z * 0.4), paso ? 5 : 4, { v: 3.5, abre: 0.6, tam: 0.05, life: 0.3 });
        M.humo(at.clone(), V(0, 0.2, 0), { tam: paso ? 0.55 : 0.4, crece: 1.3, life: 0.35, color: 0x2a1a44, alfa: 0.5 });
        if (n++ % 2 === 0) astillas(sk, at.clone(), V(f.x * 0.5, 0, f.z * 0.5), paso ? 4 : 3, { v: 3.5, abre: 0.8, largo: 0.12, life: 0.45, sube: 0.5 });
      } });
      // segunda hoja de aire, más fina y por dentro: da profundidad
      tajoArco(sk, formaTajo(sk, c, c.radio * 0.74, 0.22), { barrido: dur * 0.95, resto: 0.14, grosor: c.grosor * 0.42, retraso: 0.035 });
      const gr = V(0, 0, 0), tp = V(0, 0, 0);
      aura(sk, dur + 0.12, (a, b) => { if (!ejes(sk, gr, tp)) return false; const e = tp.sub(gr); a.copy(gr).addScaledVector(e, 0.2); b.copy(gr).addScaledVector(e, 1.2); return true; }, { ancho: paso ? 0.5 : 0.4 });
    };

    const tajo = (paso) => () => {
      if (hecho) return;
      const n = golpe(d.range, d.arcDeg, d.damage * sk.mul, d.force, (t) => choque(t, paso ? 1 : 0.8, paso ? { height: 0.55, spin: -0.6, dur: 0.45 } : { height: 0.18, dur: 0.3 }));
      const f = sk.fwd, p = sk.p, tip = sk.tipPos().clone(), M = materia();
      const lado = paso ? -0.8 : 0.8, dir = V(f.x + f.z * lado, 0, f.z - f.x * lado);
      astillas(sk, tip, dir, paso ? 14 : 7, { v: paso ? 7 : 5, abre: 0.45, largo: 0.13, life: 0.55, sube: 0.6 });
      chispas(M, tip, dir, paso ? 20 : 12, { v: 7, abre: 0.35 });
      const x = p.pos.x + f.x * 1.2, z = p.pos.z + f.z * 1.2;
      polvo(M, V(x, terrainH(x, z), z), paso ? 9 : 4, { radio: paso ? 1 : 0.5, v: paso ? 2.6 : 1.4, tam: paso ? 0.75 : 0.5, alfa: 0.4 });
      if (paso) grietas(sk, p.pos.x + f.x * 0.6, p.pos.z + f.z * 0.6, p.facing, d.range, 1.0, 0.7);
      if (n) { sk.shake(paso ? 0.16 : 0.1); sk.g.chase.fovKick = Math.max(sk.g.chase.fovKick || 0, 2); sk.g.slowT = Math.max(sk.g.slowT || 0, paso ? 0.05 : 0.03); }
    };
    // etapa de corte: estela desde el inicio y contacto a mitad del recorrido
    const corteEtapa = (nombre, dur, brazo, giro, paso) => {
      const hacer = tajo(paso);
      return sk.stage(nombre, dur, brazo, { ...giro, easeFn: back,
        enter: () => { hecho = false; sk.W.swing(d.swing + 0.16); sk.sfx('snap'); lunas(paso, dur); if (paso) volea(); },
        tick: (dt, k) => { sk.lunge(2.2 * (1 - k), dt); if (k >= 0.45) hacer(); },
        exit: hacer });
    };

    if (this.step === 0) return [
      con(sk, sk.stage('guardia', d.prep + 0.05 + extra, { x: -2.3, y: -0.8, f: -0.7, w: 0.4, r: 1.0 }, { spin: -0.45, rx: -0.04 }), { twist: -0.45, lean: -0.1, side: 0.08, off: 0.5, offF: 0.7, legF: 0.3, knee: 0.15 }),
      con(sk, corteEtapa('tajo', d.swing + 0.04, { x: -0.55, y: 1.25, f: -0.15, w: -0.4, r: 1.0 }, { spin: 0.7, rx: 0.18 }, 0), { twist: 0.55, lean: 0.3, side: -0.1, off: 0.95, offF: 0.2, legF: 0.55, legB: 0.3, knee: 0.2, head: 0.06 }),
      sk.recover(d.recover),
    ];

    if (this.step === 1) return [
      con(sk, sk.stage('giro', 0.13 + extra, { x: -1.3, y: 1.3, f: -0.9, w: 0, r: 0.3 }, { spin: 0.95, dy: -0.07, sy: 0.96 }), { twist: 0.75, lean: 0.12, off: 0.2, offF: 1.1, legB: 0.35, knee: 0.45 }),
      con(sk, corteEtapa('reves', d.swing + 0.05, { x: -1.45, y: -1.35, f: -0.1, w: 0.35, r: 0.3 }, { spin: -1.35, dy: 0.04, sy: 1.02 }, 1), { twist: -0.85, lean: 0.12, side: 0.12, off: 1.25, offF: 0.1, legF: 0.6, legB: 0.45, knee: 0.15 }),
      sk.recover(d.recover + 0.04),
    ];

    /* ---------- 3.º TORMENTA DE OBSIDIANA ---------- */
    const N = MOVIL ? 7 : 11;
    const CONVOCA = 0.28, ALZA = 0.12, CAE = 0.12; // contacto hacia los 0,47 s
    const contacto = CONVOCA + extra + ALZA + CAE * 0.55;
    const arrancar = () => {
      sk.sfx('warp'); sk.sfx('rumble');
      const p = sk.p, f = V(sk.fwd.x, 0, sk.fwd.z), M = materia(), px = p.pos.x, py = p.pos.y, pz = p.pos.z;
      const lado = V(f.z, 0, -f.x), blancos = enCono(d.range * 2.4, 40), suelo = terrainH(px, pz);
      // A) el suelo se agrieta y suelta polvo y esquirlas
      grietas(sk, px, pz, p.facing, 2.7, 3.3, 1.1);
      polvo(M, V(px, suelo, pz), 10, { radio: 2, v: 0.8, tam: 0.75, alfa: 0.4, life: 0.8 });
      astillas(sk, V(px, suelo + 0.1, pz), V(0, 0, 0), 16, { v: 4.5, abre: 1, largo: 0.17, life: 0.55, sube: 3 });
      const gr = V(0, 0, 0), tp = V(0, 0, 0);
      aura(sk, contacto + 0.05, (a, b) => { if (!ejes(sk, gr, tp)) return false; const e = tp.sub(gr); a.copy(gr).addScaledVector(e, 0.15); b.copy(gr).addScaledVector(e, 1.55); return true; }, { ancho: 0.75 });
      // las hojas: nacen en abanico sobre él, apuntan y salen en ráfaga
      hojas(sk, N, contacto + 0.75, (q) => {
        const u = N > 1 ? q.i / (N - 1) : 0.5, a = lerp(-1.75, 1.75, u);
        q.slot = V(px, py + 1.25 + Math.cos(a) * 1.35, pz).addScaledVector(lado, Math.sin(a) * 2.0).addScaledVector(f, 0.15);
        q.abre = V(0, Math.cos(a) * 0.9 + 0.2, 0).addScaledVector(lado, Math.sin(a)).normalize();
        q.nace = 0.02 + Math.abs(u - 0.5) * 0.16;
        q.tam = lerp(1.25, 0.8, Math.abs(u - 0.5) * 2) * rnd(0.9, 1.1);
        q.sale = contacto - 0.13 + rnd(0, 0.07) + Math.abs(u - 0.5) * 0.05;
        q.p2 = destino(q.i, blancos);
        q.p1 = q.slot.clone().lerp(q.p2, 0.35); q.p1.addScaledVector(lado, Math.sin(a) * 1.3); q.p1.y += 0.7;
        q.clava = contacto + 0.2 + rnd(0, 0.06);
        q.pos.copy(q.slot); q.vuela = false;
        estelaPieza(sk, q, contacto + 0.2, 0.11);
      }, (q, t) => {
        const forma = sat((t - q.nace) / 0.16), k = sat((t - q.sale) / 0.13);
        q.vuela = k > 0 && k < 1;
        q.largo = q.tam * (t < q.nace ? 0 : 1);
        if (k <= 0) {
          // B) suben desde abajo hasta su sitio y giran la punta hacia el blanco
          const s = out3((t - q.nace) / 0.2), apunta = ease(sat((t - (CONVOCA - 0.06)) / 0.14));
          q.pos.set(q.slot.x, lerp(py + 0.3, q.slot.y, s) + Math.sin(t * 19 + q.i) * 0.025, q.slot.z);
          const meta = V(q.p1.x - q.pos.x, q.p1.y - q.pos.y - 0.4, q.p1.z - q.pos.z).normalize();
          q.dir.copy(q.abre).lerp(meta, apunta).normalize();
          q.giro += 0.03;
        } else if (k < 1) { q.dir.copy(lanza(q, q.slot, q.p1, q.p2, k * k * 0.5 + k * 0.5)); q.giro += 0.45; }
        else {
          // C) clavadas, vibran y estallan
          q.pos.copy(q.p2);
          if (t >= q.clava && !q.roto) { q.roto = true; estallar(q.p2, f, 1); if (q.i % 3 === 0) fogonazo(sk, q.p2, 1.4, 0.18); }
          if (!q.roto) q.giro += Math.sin(t * 90) * 0.05;
        }
        q.calor = k >= 1 ? 1 : ease(sat((t - CONVOCA) / 0.16));
        const deshace = q.roto ? sat((t - q.clava) / 0.14) : 0;
        q.dis = Math.max(1 - forma, deshace, k < 1 ? 1 - lejos(q.pos) : 0);
      });
    };
    const impacto = () => {
      if (hecho) return;
      const p = sk.p, f = sk.fwd, M = materia();
      const n = golpe(d.range * 1.4, 40, d.damage * sk.mul, d.force * 1.6, (t) => choque(t, 1.45, { height: 1.7, spin: 2.6, dur: 0.95 }, true));
      const x = p.pos.x + f.x * d.range, z = p.pos.z + f.z * d.range, y = terrainH(x, z);
      const at = V(x, y + 0.7, z);
      fogonazo(sk, at, 4.2, 0.24);
      grietas(sk, p.pos.x + f.x * 0.7, p.pos.z + f.z * 0.7, p.facing, d.range * 2.2, 0.8, 1.5);
      astillas(sk, V(x, y + 0.2, z), f, 22, { v: 10, abre: 0.9, largo: 0.3, life: 1.1 });
      // onda: una corona de polvo que corre pegada al suelo
      const nOnda = MOVIL ? 14 : 24;
      for (let i = 0; i < nOnda; i++) {
        const a = (i / nOnda) * TAU + rnd(-0.1, 0.1), v = rnd(6, 8.5);
        M.humo(V(x + Math.sin(a) * 0.5, y + 0.2, z + Math.cos(a) * 0.5), V(Math.sin(a) * v, rnd(0, 0.5), Math.cos(a) * v), { tam: rnd(0.6, 1), crece: 1.5, life: rnd(0.5, 0.75), color: 0x9a8880, alfa: 0.55, sube: 0.6, freno: 4.5 });
      }
      polvo(M, V(x, y, z), 8, { radio: 0.8, v: 1.2, tam: 1.2, color: 0x2c1f45, alfa: 0.65, life: 1.1 });
      chispas(M, at, f, 46, { v: 12, abre: 1.2, life: 0.55 });
      for (let i = 0; i < (MOVIL ? 14 : 30); i++) M.chispa(V(x + rnd(-1.5, 1.5), y + rnd(0.1, 0.6), z + rnd(-1.5, 1.5)), V(rnd(-0.6, 0.6), rnd(1, 3), rnd(-0.6, 0.6)), { color: 0xff7a20, tam: rnd(0.04, 0.08), life: rnd(0.6, 1.3), grav: -0.6, freno: 1 }); // brasas que ascienden
      sk.sfx('boom'); sk.sfx('crack');
      sk.shake(n ? 0.3 : 0.18);
      sk.g.chase.fovKick = Math.max(sk.g.chase.fovKick || 0, 5);
      sk.g.slowT = Math.max(sk.g.slowT || 0, 0.12); // parón del remate
    };
    return [
      con(sk, sk.stage('convocar', CONVOCA + extra, { x: -0.35, y: -1.15, f: -1.25, w: 0.2, r: 0.9 }, { spin: -0.75, rx: 0.12, dy: -0.16, sy: 0.92, enter: () => { hecho = false; sk.lock(true); arrancar(); } }), { twist: -0.7, lean: 0.3, off: 1.1, offF: 0.9, legF: 0.75, legB: 0.45, knee: 0.75, head: 0.18 }),
      con(sk, sk.stage('alzar', ALZA, { x: -2.85, y: -0.15, f: -0.5, w: 0.1, r: 0.6 }, { spin: -0.2, rx: -0.3, dy: 0.55, sy: 1.06, easeFn: out3 }), { twist: -0.25, lean: -0.45, off: 1.35, offF: 0.5, legF: 0.5, legB: -0.15, knee: 0.9, head: -0.25 }),
      con(sk, sk.stage('descarga', CAE, { x: -0.45, y: 0.35, f: -0.05, w: -0.35, r: 0.8 }, { spin: 0.25, rx: 0.34, dy: -0.12, sy: 0.93, easeFn: (k) => k * k,
        enter: () => { sk.W.swing(0.35); sk.sfx('snap'); estelaArma(sk, CAE + 0.08, 2.4, { vida: 0.3, poder: 1.5 }); },
        tick: (dt, k) => { sk.lunge(6 * (1 - k), dt); if (k >= 0.55) impacto(); }, exit: impacto }), { twist: 0.35, lean: 0.65, off: 0.6, offF: 0.2, legF: 0.85, legB: 0.55, knee: 0.55, head: -0.2 }),
      con(sk, sk.stage('asentar', 0.07, { x: -0.5, y: 0.4, f: -0.15, w: -0.3, r: 0.8 }, { spin: 0.25, rx: 0.26, dy: -0.12, sy: 0.94, exit: () => sk.lock(false) }), { twist: 0.3, lean: 0.5, off: 0.55, legF: 0.8, legB: 0.5, knee: 0.55 }),
      con(sk, sk.recover(d.recover), {}),
    ];
  };
}
