/* ======================================================================
   POSES DE PODER Y DE ESCUDO — coreografía corporal por héroe (solo giros de hueso, encima de su animación).
   Cada poder lee la ETAPA real de su habilidad (anticipación → ejecución → impacto → recuperación), así que no
   cambia tiempos, daño, alcance ni energía. Las piernas solo se flexionan estando casi quieto: al caminar
   mandan la locomoción y el torso y los brazos conservan la intención.
   ====================================================================== */
import * as THREE from 'three';

const sat = (v) => Math.min(1, Math.max(0, v));
const suave = (v) => { v = sat(v); return v * v * (3 - 2 * v); };
const golpe = (v) => 1 - (1 - sat(v)) ** 3; // sale rápido y frena: contundencia
const mezcla = (a, b, k) => { const o = {}; for (const c of new Set([...Object.keys(a), ...Object.keys(b)])) o[c] = (a[c] || 0) + ((b[c] || 0) - (a[c] || 0)) * k; return o; };

/* Canales (radianes; positivo = …):  giro torso a su izquierda · incl torso adelante · lado · cab baja la cabeza · cabY
   por lado (R, L): f brazo adelante/arriba · o brazo abierto · c brazo cruzado al centro · e codo doblado · ec codo hacia el centro
   h cadera adelante · r rodilla doblada · s piernas separadas */
const P = (o) => o;
const brazos = (f, o, c, e, ec = 0) => ({ fR: f, oR: o, cR: c, eR: e, ecR: ec, fL: f, oL: o, cL: c, eL: e, ecL: ec });
const R = (f, o, c, e, ec = 0) => ({ fR: f, oR: o, cR: c, eR: e, ecR: ec });
const L = (f, o, c, e, ec = 0) => ({ fL: f, oL: o, cL: c, eL: e, ecL: ec });
const piernas = (h, r, s, hL = h, rL = r) => ({ hR: h, rR: r, hL, rL, s });

/* ---------------- un guion por poder: (etapa, k, t, sk) → postura o null ---------------- */
const G = {
  // BADA · HABOOB: postura baja, carga el torso hacia atrás y dirige la tormenta con un giro circular de brazos
  'halley:skill': (et, k, t) => {
    // pierna derecha adelantada (carga el peso), izquierda atrás lista para impulsar; el brazo izquierdo cruza por
    // delante del pecho, a media altura, y el derecho queda atrás y bajo; la cola hace de contrapeso
    const cargada = P({ ...piernas(0.72, 0.95, 0.32, -0.22, 0.55), giro: -0.6, incl: 0.14, lado: 0.06, cabY: 0.48, cab: -0.22, ...R(-0.9, 0.6, 0, 0.8), ...L(1.3, 0.15, 0.9, 1.3), orejas: -0.65, cola: 0.7, atras: 0.6 });
    if (et === 'carga' || et === 'preparacion') { // anticipación: se abre un instante hacia el otro lado y cae en la pose
      const antes = P({ ...piernas(0.25, 0.4, 0.22), giro: 0.22, incl: -0.04, ...brazos(0.45, 0.55, 0, 0.5), orejas: 0.15, cola: -0.25 });
      return k < 0.22 ? mezcla({}, antes, suave(k / 0.22)) : mezcla(antes, cargada, golpe((k - 0.22) / 0.6));
    }
    if (et === 'tormenta') {
      const a = t * 6.2, s = Math.sin(a), c = Math.cos(a);
      const gira = P({ ...piernas(0.62 + 0.1 * c, 0.95 + 0.14 * c, 0.4), giro: -0.45 * c, lado: 0.2 * s, incl: 0.2 + 0.08 * s, cab: -0.12, cabY: 0.2 * c,
        ...R(1.45 + 0.75 * s, 0.25, 0.75 * c, 0.45), ...L(1.45 - 0.55 * s, 0.25, -0.75 * c, 0.45), orejas: 0.25 * Math.sin(t * 22) });
      const suelta = P({ ...piernas(0.85, 1.1, 0.42, 0.2, 0.5), giro: 0.7, incl: 0.45, cabY: -0.35, ...brazos(1.6, 0.3, 0.15, 0.1), orejas: 0.45 });
      return t < 0.28 ? mezcla(cargada, suelta, golpe(t / 0.16)) : mezcla(suelta, gira, suave((t - 0.28) / 0.3));
    }
    return null;
  },

  // DONA · LUNA DE SANGRE: firme; recoge la energía, alza un brazo a la luna y extiende el otro; descarga al suelo
  'lira:blood': (et, k, t) => {
    const recoge = P({ ...piernas(0.55, 0.95, 0.3), incl: 0.3, cab: 0.3, ...brazos(0.8, 0.1, 0.9, 1.7) });
    const invoca = P({ ...piernas(0.2, 0.35, 0.36, -0.1, 0.2), incl: -0.22, lado: 0.14, giro: 0.3, cab: -0.45, ...R(2.75, 0.3, 0, 0.15), ...L(1.25, 0.85, -0.1, 0.25) });
    if (et === 'luna-roja') return k < 0.3 ? mezcla({}, recoge, suave(k / 0.3)) : mezcla(recoge, invoca, golpe((k - 0.3) / 0.55));
    if (et === 'contener') return { ...invoca, incl: -0.22 + 0.025 * Math.sin(t * 3), fR: 2.75 + 0.06 * Math.sin(t * 9), eR: 0.15 + 0.08 * Math.sin(t * 13), oL: 0.85 + 0.05 * Math.sin(t * 2) };
    const alza = P({ ...piernas(0.15, 0.25, 0.36), incl: -0.34, cab: -0.4, ...brazos(2.85, 0.35, 0, 0.5) });
    const descarga = P({ ...piernas(1.05, 1.5, 0.45, 0.75, 1.25), incl: 0.62, cab: -0.35, ...brazos(0.75, 0.55, 0, 0.05) });
    if (et === 'onda-carmesi') return t < 0.14 ? mezcla(invoca, alza, golpe(t / 0.14)) : mezcla(alza, descarga, golpe((t - 0.14) / 0.14));
    return null;
  },

  // KAIRO · GÉISER: se yergue y concentra el magma sobre su cabeza, golpea la tierra y ruge (encima del guardián)
  'kairo:geyser': (et, k, t) => {
    const alto = P({ incl: -0.42, cab: -0.25, ...brazos(2.5, 0.35, 0.35, 1.25) });
    const tierra = P({ ...piernas(0.3, 0.45, 0.1), incl: 0.55, cab: 0.1, ...brazos(0.95, 0.15, 0.25, 0.1) });
    if (et === 'preparacion') return mezcla({}, alto, suave(k));
    if (et === 'golpe-y-grietas') return mezcla(alto, tierra, golpe(t / 0.13));
    if (et === 'erupcion') {
      const ruge = P({ incl: -0.3, cab: -0.5, ...brazos(0.55, 1.15, 0, 0.55) });
      return t < 0.7 ? mezcla(tierra, ruge, golpe(t / 0.18)) : mezcla(ruge, {}, suave((t - 0.7) / 0.5));
    }
    return null;
  },

  // DONA · UMBRA: acecho bajo y agresivo, garras recogidas; estalla hacia delante y queda en guardia agazapada
  'lira:umbra': (et, k, t) => {
    const acecho = P({ ...piernas(1.0, 1.45, 0.48, 0.55, 1.1), incl: 0.55, cab: -0.55, giro: -0.3, cabY: 0.2, ...R(-0.35, 0.8, 0, 1.35), ...L(0.9, 0.55, 0.3, 1.35) });
    const condensa = P({ ...piernas(1.1, 1.6, 0.45, 0.7, 1.3), incl: 0.68, cab: -0.4, giro: -0.55, ...brazos(0.9, 0, 1.05, 2.0) });
    if (et === 'oscurecer') return k < 0.55 ? mezcla({}, acecho, suave(k / 0.55)) : mezcla(acecho, condensa, suave((k - 0.55) / 0.45));
    const zarpazo = P({ ...piernas(0.9, 0.9, 0.4, -0.35, 0.3), incl: 0.45, giro: 0.6, cab: -0.35, ...R(1.75, 0.25, 0.35, 0.05), ...L(-0.6, 0.85, 0, 0.35) });
    const guarda = P({ ...piernas(0.85, 1.3, 0.45), incl: 0.4, cab: -0.35, ...R(1.25, 0.1, 0.85, 1.55), ...L(0.95, 0.15, 0.95, 1.75) });
    if (et === 'energia-oscura') {
      if (t < 0.34) return mezcla(condensa, zarpazo, golpe(t / 0.13));
      const q = mezcla(zarpazo, guarda, suave((t - 0.34) / 0.3));
      return { ...q, lado: 0.07 * Math.sin(t * 2.6), giro: (q.giro || 0) + 0.12 * Math.sin(t * 1.9) };
    }
    return null;
  },

  // DONA · PENUMBRA: erguida y elegante; los brazos suben en arco y sostienen la luna, una mano arriba y otra delante
  'lira:penumbra': (et, k, t, sk) => {
    const abre = P({ ...piernas(0.3, 0.45, 0.14, -0.15, 0.1), incl: 0.12, cab: 0.3, ...brazos(0.35, 0.75, 0, 0.2) });
    const sostiene = P({ ...piernas(-0.05, 0.08, 0.1, 0.3, 0.4), incl: -0.14, giro: -0.22, lado: -0.07, cab: -0.3, cabY: 0.2, ...R(0.55, 2.3, 0, 0.3), ...L(0.6, 0.95, 0, 0.3) });
    // tras la carrera felina: las dos patas delanteras suben en arco, como recibiendo la luna, con la cabeza alzada
    const arco = P({ ...piernas(0.08, 0.16, 0.14, 0.14, 0.24), incl: -0.16, cab: -0.55, ...brazos(1.75, 0.8, 0, 0.6, 0.35) });
    if (et === 'luna') return mezcla({}, arco, suave(k / 0.75));
    if (et === 'invocar') return sk.fel ? mezcla(arco, sostiene, suave(k)) : k < 0.35 ? mezcla({}, abre, suave(k / 0.35)) : mezcla(abre, sostiene, suave((k - 0.35) / 0.6));
    if (et === 'esfera-lunar') { const o = Math.sin(t * 1.7); return { ...sostiene, giro: -0.22 + 0.24 * o, lado: -0.07 + 0.09 * o, oR: 2.3 + 0.22 * o, oL: 0.95 - 0.22 * o }; }
    if (et === 'disolver') return mezcla(sostiene, P({ incl: 0.05, ...brazos(0.3, 1.0, 0, 0.1) }), suave(k * 1.5));
    return null;
  },

  // BADA · ESCUDO (Fata Morgana): de perfil, escurridiza; un antebrazo como velo ante la cara y la otra mano atrás
  'halley:mirage': (et, k, t, sk) => {
    const velo = P({ ...piernas(0.7, 0.95, 0.26, -0.15, 0.55), giro: 0.62, incl: 0.16, cabY: -0.5, cab: 0.1, ...R(1.55, 0.15, 1.05, 1.7), ...L(-0.55, 0.6, 0, 0.45), orejas: -0.45 });
    if (et === 'calor') return k < 0.35 ? mezcla({}, P({ ...piernas(0.4, 0.7, 0.2), giro: -0.4, ...brazos(0.5, 0.9, 0, 0.4) }), suave(k / 0.35)) : mezcla(P({ ...piernas(0.4, 0.7, 0.2), giro: -0.4, ...brazos(0.5, 0.9, 0, 0.4) }), velo, golpe((k - 0.35) / 0.5));
    if (et === 'fata-morgana' && sk.p.shieldT > 0) return { ...velo, giro: 0.62 + 0.07 * Math.sin(t * 2.3), lado: 0.05 * Math.sin(t * 1.6) };
    return null;
  },

  // NILO · ESCUDO (Remolino): recoge el agua con un círculo amplio y se planta como sobre una tabla, fluyendo
  'nilo:maelstrom': (et, k, t) => {
    const guarda = (o) => P({ ...piernas(0.72, 1.05, 0.5, 0.45, 0.8), incl: 0.22 + 0.05 * o, giro: 0.3 * o, lado: 0.1 * o, cab: -0.15, ...R(0.85 + 0.25 * o, 0.75, 0.1, 0.55), ...L(0.85 - 0.25 * o, 0.75, 0.1, 0.55) });
    if (et === 'formar') { const a = suave(k) * Math.PI * 2; return mezcla(P({ ...piernas(0.4, 0.6, 0.35), giro: -0.8 * Math.cos(a), incl: 0.1, ...R(1.3 - 1.3 * Math.cos(a), 0.6, Math.sin(a) * 0.9, 0.3), ...L(1.3 + 1.0 * Math.cos(a), 0.6, -Math.sin(a) * 0.9, 0.3) }), guarda(0), suave((k - 0.7) / 0.3)); }
    if (et === 'escudo') return guarda(Math.sin(t * 2.4));
    if (et === 'romper') { const empuja = P({ ...piernas(0.5, 0.7, 0.45), incl: 0.3, ...brazos(1.5, 0.75, 0, 0.05) }); return k < 0.5 ? mezcla(guarda(0), empuja, golpe(k / 0.3)) : empuja; }
    return null;
  },

  // KYRA · ESCUDO (Vórtice de Hojas): paso cruzado y brazos en espiral, como una danza; se cierra con gracia
  'kyra:leafward': (et, k, t) => {
    const espiral = P({ ...piernas(0.5, 0.55, -0.06, -0.3, 0.3), giro: 0.55, incl: -0.05, lado: 0.14, cab: -0.2, cabY: -0.25, ...R(2.5, 0.45, 0.3, 0.55), ...L(0.55, 0.95, -0.2, 0.3), orejas: 0.2 });
    const abraza = P({ ...piernas(0.28, 0.5, 0.05, -0.05, 0.3), incl: 0.12, cab: 0.22, ...R(0.95, 0.05, 1.05, 1.85), ...L(0.65, 0.05, 1.1, 1.65) });
    if (et === 'alzar') return mezcla(P({ giro: -0.6, ...piernas(0.35, 0.6, 0.1), ...brazos(0.4, 0.7, 0, 0.5) }), espiral, golpe(k));
    if (et === 'escudo') { const q = mezcla(espiral, abraza, suave(t / 0.6)); return { ...q, giro: (q.giro || 0) + 0.1 * Math.sin(t * 1.8), lado: (q.lado || 0) + 0.05 * Math.sin(t * 2.2) }; }
    if (et === 'dispersar') return mezcla(abraza, P({ incl: -0.18, cab: -0.25, ...brazos(1.0, 1.35, 0, 0.1) }), golpe(k * 2));
    return null;
  },

  // KYRA · 2.º ESCUDO (Primavera): se arrodilla casi, cruza los brazos como un capullo y florece
  'kyra:spring': (et, k) => {
    const capullo = P({ ...piernas(1.15, 1.75, 0.12, 0.25, 1.4), incl: 0.45, cab: 0.45, ...brazos(0.85, 0, 1.15, 1.9), orejas: -0.3 });
    const flor = P({ ...piernas(0.1, 0.2, 0.22), incl: -0.26, cab: -0.4, ...brazos(2.25, 0.95, -0.15, 0.2), orejas: 0.35 });
    if (et === 'preparacion') return mezcla({}, capullo, golpe(k));
    if (et === 'ejecucion') return mezcla(capullo, flor, golpe(k * 1.6));
    if (et === 'recuperacion') return mezcla(flor, {}, suave(k));
    return null;
  },

  // ÁMBAR · ESCUDO (Sobrecarga): antebrazos en X y rodillas firmes; guardia alta de rapaz
  'ambar:overload': (et, k, t) => {
    const equis = P({ ...piernas(0.6, 0.95, 0.3, 0.35, 0.75), incl: 0.28, cab: 0.15, ...brazos(1.5, 0.05, 1.0, 1.55) });
    const guarda = P({ ...piernas(0.45, 0.72, 0.34, 0.2, 0.55), incl: 0.12, giro: 0.28, cab: -0.12, cabY: -0.22, ...R(1.35, 0.35, 0.75, 1.5), ...L(0.45, 0.9, 0, 0.7) });
    if (et === 'activacion') return mezcla({}, equis, golpe(k * 1.3));
    if (et === 'escudo') { const q = mezcla(equis, guarda, suave((t - 0.25) / 0.45)); return { ...q, incl: (q.incl || 0) + 0.025 * Math.sin(t * 3.2) }; }
    if (et === 'desaparicion') return mezcla(guarda, P({ incl: -0.15, ...brazos(0.5, 1.3, 0, 0.15) }), golpe(k * 1.5));
    return null;
  },

  // VOYA · ESCUDO (Regeneración): paso de león, puños a los costados; une las manos al pecho y ruge al terminar
  'voya:regen': (et, k, t) => {
    const leon = P({ ...piernas(0.6, 0.9, 0.52), incl: -0.08, cab: -0.22, ...brazos(-0.15, 0.45, 0, 1.7, 0.2) });
    const centro = P({ ...piernas(0.42, 0.66, 0.46), incl: 0.06, cab: 0.18, ...brazos(0.8, 0.25, 0.85, 1.75) });
    if (et === 'activar') return mezcla({}, leon, golpe(k * 1.2));
    if (et === 'regenerar') { const q = mezcla(leon, centro, suave(t / 0.55)), b = Math.sin(t * 2.3); return { ...q, incl: (q.incl || 0) - 0.05 * b, oR: (q.oR || 0) + 0.05 * b, oL: (q.oL || 0) + 0.05 * b }; }
    if (et === 'completar') return mezcla(centro, P({ ...piernas(0.3, 0.5, 0.5), incl: -0.32, cab: -0.55, ...brazos(0.45, 1.35, 0, 0.5) }), golpe(k * 1.6));
    return null;
  },

  // JAGLION · ESCUDO (Gigante de Roca): se planta, comprime los puños y saca pecho mientras crece
  'jago:giant': (et, k) => {
    const comprime = P({ ...piernas(0.85, 1.25, 0.48), incl: 0.42, cab: 0.25, ...brazos(0.55, 0.3, 0.55, 1.9) });
    const pecho = P({ ...piernas(0.35, 0.55, 0.45), incl: -0.3, cab: -0.45, ...brazos(-0.2, 0.95, 0, 1.25) });
    if (et === 'transformacion') return k < 0.55 ? mezcla({}, comprime, suave(k / 0.55)) : mezcla(comprime, pecho, golpe((k - 0.55) / 0.35));
    return null;
  },
  // NILO · TSUNAMI: recoge el agua desde atrás como una brazada, la levanta por encima y la lanza con todo el cuerpo
  'nilo:tsunami': (et, k, t) => {
    const recoge = P({ ...piernas(0.9, 1.35, 0.36), incl: 0.45, cab: -0.2, ...brazos(-0.75, 0.55, 0, 0.3) });
    const ola = P({ ...piernas(0.25, 0.4, 0.3, -0.05, 0.2), incl: -0.35, cab: -0.35, ...brazos(2.75, 0.45, 0, 0.25) });
    const lanza = P({ ...piernas(1.0, 1.25, 0.34, -0.1, 0.35), incl: 0.55, cab: -0.4, ...brazos(1.35, 0.25, 0, 0.05) });
    if (et === 'acumulacion') return mezcla({}, recoge, suave(k * 1.2));
    if (et === 'formacion') return mezcla(recoge, ola, golpe(k * 1.15));
    if (et === 'avance') return mezcla(ola, lanza, golpe(t / 0.16));
    if (et === 'rompiente') { const s = Math.sin(t * 5); return { ...lanza, giro: 0.22 * s, fR: 1.35 + 0.3 * s, fL: 1.35 - 0.3 * s }; }
    if (et === 'recuperacion') return mezcla(lanza, {}, suave(k));
    return null;
  },

  // KYRA · SOLSTICIO: danza de sol; abraza la luz, la eleva sobre la cabeza y la arroja girando sobre su cadera
  'kyra:solstice': (et, k, t) => {
    const abraza = P({ ...piernas(0.5, 0.85, -0.04, 0.1, 0.4), incl: 0.3, cab: 0.3, giro: 0.3, ...brazos(0.95, 0.1, 1.0, 1.5), orejas: -0.25 });
    const eleva = P({ ...piernas(0.1, 0.2, 0.2, 0.45, 0.85), incl: -0.3, cab: -0.45, lado: 0.12, ...brazos(2.7, 0.55, 0, 0.35), orejas: 0.3 });
    const atras = P({ ...piernas(0.3, 0.55, 0.25, 0.6, 0.9), giro: -0.9, incl: -0.2, cabY: 0.55, ...R(2.3, 0.7, 0, 0.6), ...L(1.3, 0.25, 0.5, 0.4) });
    const arroja = P({ ...piernas(0.9, 1.1, 0.3, -0.15, 0.3), giro: 0.75, incl: 0.45, cabY: -0.4, ...R(1.2, 0.1, 0.6, 0.05), ...L(0.2, 1.2, 0, 0.2), orejas: 0.45 });
    if (et === 'aura-solar') return mezcla(mezcla({}, abraza, suave(k / 0.35)), eleva, golpe((k - 0.4) / 0.6));
    if (et === 'contener') return { ...eleva, lado: 0.12 * Math.sin(t * 3.4), giro: 0.18 * Math.sin(t * 2.2), orejas: 0.3 + 0.1 * Math.sin(t * 14) };
    if (et === 'lanzamiento') return k < 0.55 ? mezcla(eleva, atras, suave(k / 0.55)) : mezcla(atras, arroja, golpe((k - 0.55) / 0.35));
    if (et === 'expansion') return mezcla(arroja, P({ ...piernas(0.2, 0.3, 0.2), incl: -0.22, cab: -0.3, ...brazos(1.2, 1.35, 0, 0.15), orejas: 0.3 }), suave(k * 2));
    if (et === 'recuperacion') return mezcla(P({ incl: -0.2, ...brazos(1.0, 1.2, 0, 0.15) }), {}, suave(k));
    return null;
  },

  // KYRA · AURORA POLAR: serena; una mano dibuja la aurora en el cielo y luego ambas la sostienen en abanico
  'kyra:aurora': (et, k, t) => {
    const recogida = P({ ...piernas(0.3, 0.55, -0.05), incl: 0.2, cab: 0.3, ...brazos(0.8, 0, 1.05, 1.85), orejas: -0.2 });
    const abanico = P({ ...piernas(0.05, 0.1, -0.08, 0.3, 0.7), incl: -0.24, cab: -0.42, ...brazos(1.75, 1.25, 0, 0.1), orejas: 0.3 });
    if (et === 'canalizar') { const trazo = P({ ...piernas(0.2, 0.3, 0.05), incl: -0.2, lado: -0.2, giro: -0.4, cab: -0.4, cabY: -0.3, ...R(2.8, 0.55, 0, 0.1), ...L(0.6, 0.5, 0.3, 1.0) }); return k < 0.4 ? mezcla({}, recogida, suave(k / 0.4)) : mezcla(recogida, trazo, golpe((k - 0.4) / 0.6)); }
    if (et === 'zona-polar') { const s = Math.sin(t * 1.9); return mezcla(P({ cab: -0.4, ...R(2.8, 0.55, 0, 0.1) }), { ...abanico, lado: 0.14 * s, giro: 0.25 * s, oR: 1.25 + 0.15 * s, oL: 1.25 - 0.15 * s }, suave(t / 0.5)); }
    if (et === 'recuperacion') return mezcla(abanico, {}, suave(k));
    return null;
  },

  // DONA · TAPETUM: la cazadora baja el cuerpo sobre las patas delanteras y vigila (la cabeza la mueve su mirada)
  'lira:vision': (et, k) => {
    // 1) concentración: baja el centro de gravedad, las manos por delante como patas y la cabeza gacha
    const concentra = P({ ...piernas(0.95, 1.45, 0.24, 0.6, 1.1), incl: 0.55, cab: 0.34, ...brazos(0.5, 0.42, 0, 0.4), orejas: 0.32, cola: 0.35 });
    // 2) despierta: sigue agazapada, pero alza la cabeza y fija la mirada
    const acecha = P({ ...piernas(0.8, 1.25, 0.24, 0.42, 0.85), incl: 0.38, cab: -0.26, ...brazos(0.22, 0.42, 0, 0.35), orejas: 0.3, cola: 0.45 });
    if (et === 'activar-ojos') return mezcla({}, concentra, suave(k));
    if (et === 'vision') return mezcla(concentra, acecha, suave((k - 0.04) / 0.2));
    if (et === 'recuperacion') return mezcla(acecha, {}, suave(k));
    return null;
  },

  // ÁMBAR · TORMENTA ELÉCTRICA: se encoge como un ave antes de alzar el vuelo, abre pecho al cielo y abate
  'ambar:storm': (et, k, t) => {
    const encoge = P({ ...piernas(0.95, 1.4, 0.26), incl: 0.5, cab: 0.3, ...brazos(0.6, 0, 1.15, 1.7) });
    const cielo = P({ ...piernas(0.12, 0.2, 0.34), incl: -0.42, cab: -0.55, ...brazos(1.9, 1.3, 0, 0.1) });
    const abate = P({ ...piernas(0.7, 1.05, 0.42), incl: 0.35, cab: -0.3, ...brazos(0.5, 1.0, 0, 0.3) });
    if (et === 'acumular') return k < 0.55 ? mezcla({}, encoge, suave(k / 0.55)) : mezcla(encoge, cielo, golpe((k - 0.55) / 0.4));
    if (et === 'tormenta') { const c = (t * 1.5) % 1, q = c < 0.6 ? mezcla(abate, cielo, suave(c / 0.6)) : mezcla(cielo, abate, golpe((c - 0.6) / 0.18)); return { ...q, giro: 0.25 * Math.sin(t * 1.7) }; }
    if (et === 'disipar') return mezcla(abate, {}, suave(k));
    return null;
  },

  // VOYA · GRIETA GRAVITATORIA: paso ancho, empuja el espacio con las dos manos, lo estruja contra el pecho y lo suelta
  'voya:rift': (et, k, t) => {
    const extiende = P({ ...piernas(0.75, 0.95, 0.46, -0.05, 0.25), giro: -0.25, incl: 0.2, ...brazos(1.55, 0.25, 0, 0.15) });
    const sostiene = P({ ...piernas(0.6, 0.9, 0.55), incl: -0.06, cab: -0.15, ...brazos(1.7, 0.75, 0, 0.55, 0.3) });
    const estruja = P({ ...piernas(0.95, 1.4, 0.52), incl: 0.42, cab: 0.15, ...brazos(1.15, 0.05, 1.0, 1.7) });
    const suelta = P({ ...piernas(0.2, 0.35, 0.55), incl: -0.38, cab: -0.45, ...brazos(0.6, 1.4, 0, 0.05) });
    if (et === 'extender') return mezcla({}, extiende, golpe(k));
    if (et === 'gravedad') { const s = Math.sin(t * 2.6); return { ...mezcla(extiende, sostiene, suave(t / 0.45)), lado: 0.08 * s, giro: 0.2 * s }; }
    if (et === 'comprimir') { const q = mezcla(sostiene, estruja, suave(k)); return { ...q, incl: q.incl + 0.035 * Math.sin(t * 34) * k }; }
    if (et === 'onda') return t < 0.45 ? mezcla(estruja, suelta, golpe(t / 0.13)) : mezcla(suelta, {}, suave((t - 0.45) / 0.45));
    return null;
  },

};

const PIES = ['toe_L', 'toe_R', 'foot_L', 'foot_R'];
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _qp = new THREE.Quaternion(), _qm = new THREE.Quaternion();

/* Director: mira las habilidades en marcha, toma la del guion más reciente y mezcla la postura sin saltos. */
export class Poses {
  constructor() { this.q = {}; this.w = 0; this.rec = 0; this.model = null; this.caida = false; }
  update(dt, p, hero, lista) {
    const m = p.model;
    if (!m || !m.bones || !m.bones.thigh_L) return;
    if (this.model !== m) { this.soltar(); this.model = m; this.q = {}; this.w = 0; }
    let meta = null;
    for (let i = lista.length - 1; i >= 0 && !meta; i--) {
      const sk = lista[i], g = G[`${hero}:${sk.key}`];
      if (m.felina && !sk.fel) continue; // carrera felina: ninguna otra habilidad en marcha le cambia la postura
      if (m.felina) break;
      if (g) meta = g(sk.stageName, sk.stageK, sk.t, sk);
    }
    // peso: entra deprisa, sale suave (recuperación); en el aire o nadando la postura se retira
    const libre = !p.swimming && !p.fly && !p.scripted;
    this.w += ((meta && libre ? 1 : 0) - this.w) * (1 - Math.exp(-(meta ? 16 : 7) * dt));
    if (meta) { const k = 1 - Math.exp(-18 * dt); this.q = mezcla(this.q, meta, k); }
    // golpe bloqueado por el escudo: se encoge y cede un paso de torso
    if (p.blockT > 0) { p.blockT = 0; this.rec = 1; }
    this.rec = Math.max(0, this.rec - dt * 3.5);
    this.anda = sat(Math.hypot(p.vx, p.vz) / 2.5);
    this.suelo = p.grounded ? 1 : 0;
    if (this.w < 0.004) { if (m.poseFx) this.soltar(); return; }
    m.poseFx = this.aplicar;
  }
  soltar() {
    const m = this.model;
    if (!m) return;
    m.poseFx = null; this.q = {};
    this.restituir();
    this.fundaAtras(0);
  }
  // lo que lleva a la espalda no se le echa encima al agacharse: se endereza mientras dura la postura
  fundaAtras(ang) {
    if (!ang && !this.fundas) return;
    if (!this.fundas) { this.fundas = []; this.model.root.traverse((o) => { if (o.name.startsWith('funda_')) this.fundas.push([o, o.quaternion.clone()]); }); }
    for (const [o, q0] of this.fundas) {
      o.quaternion.copy(q0);
      if (!ang) continue;
      o.parent.updateWorldMatrix(true, false);
      const lateral = _a.set(1, 0, 0).applyQuaternion(this.model.root.getWorldQuaternion(_qm));
      const pq = o.parent.getWorldQuaternion(_qp);
      o.quaternion.premultiply(pq).premultiply(_qm.setFromAxisAngle(lateral, -ang)).premultiply(pq.invert());
    }
    if (!ang) this.fundas = null;
  }
  restituir() { const r = this.model && this.model.bones.root; if (r && this.caida) r.position.copy(r.userData.p0); this.caida = false; }
  aplicar = (B, dt, t, fx) => {
    const q = this.q, w = this.w, g = this.rec * this.rec * w, pie = w * this.suelo * (1 - 0.85 * this.anda);
    const v = (c) => (q[c] || 0) * w;
    const altura = () => { let y = Infinity; for (const n of PIES) if (B[n]) { B[n].updateWorldMatrix(true, false); y = Math.min(y, B[n].getWorldPosition(_v).y); } return y; };
    const antes = altura();
    for (const [l, s] of [['R', -1], ['L', 1]]) {
      const h = (q[`h${l}`] || 0) * pie + g * 0.25, r = (q[`r${l}`] || 0) * pie + g * 0.45;
      fx.rot(B[`thigh_${l}`], 0, 0, 1, s * (q.s || 0) * pie);
      fx.rot(B[`thigh_${l}`], 1, 0, 0, -h);
      fx.rot(B[`shin_${l}`], 1, 0, 0, r);
      fx.rot(B[`foot_${l}`], 1, 0, 0, -(r - h)); // la planta sigue plana
      fx.rot(B[`foot_${l}`], 0, 0, 1, -s * (q.s || 0) * pie);
    }
    // el torso reparte el giro entre columna y pecho; la cabeza compensa para seguir mirando
    fx.rot(B.spine, 0, 1, 0, v('giro') * 0.45); fx.rot(B.chest, 0, 1, 0, v('giro') * 0.55);
    fx.rot(B.spine, 1, 0, 0, v('incl') * 0.6 - g * 0.16); fx.rot(B.chest, 1, 0, 0, v('incl') * 0.4 - g * 0.1);
    fx.rot(B.spine, 0, 0, 1, v('lado') * 0.5); fx.rot(B.chest, 0, 0, 1, v('lado') * 0.5);
    fx.rot(B.neck, 1, 0, 0, v('cab') * 0.4); fx.rot(B.head, 1, 0, 0, v('cab') * 0.6 + g * 0.3);
    fx.rot(B.head, 0, 1, 0, v('cabY') - v('giro') * 0.4);
    for (const [l, s] of [['R', -1], ['L', 1]]) {
      const ua = B[`upper_arm_${l}`], fa = B[`forearm_${l}`];
      for (const b of [B[`clavicle_${l}`], ua, fa]) if (b && b.userData.qa) { b.quaternion.slerp(b.userData.qa, w); this.model._touched.add(b); }
      fx.rot(B[`clavicle_${l}`], 0, 0, 1, s * Math.max(0, (q[`f${l}`] || 0) - 1.4) * 0.22 * w); // el hombro acompaña al alzar
      fx.rot(ua, 0, 0, 1, s * v(`o${l}`));
      fx.rot(ua, 1, 0, 0, -v(`f${l}`) - g * 0.2);
      fx.rot(ua, 0, 1, 0, -s * v(`c${l}`));
      fx.rot(fa, 1, 0, 0, -v(`e${l}`) - g * 0.35);
      fx.rot(fa, 0, 1, 0, -s * (v(`ec${l}`) + v(`c${l}`) * 0.35));
      for (const n of [`ear_${l}_1`, `ear_${l}_2`]) fx.rot(B[n], 1, 0, 0, -v('orejas') * 0.6);
    }
    this.fundaAtras(v('atras'));
    const c = v('cola'); // cola de contrapeso: se curva hacia un lado, repartido en sus segmentos
    if (c) { fx.rot(B.tail_1, 0, 1, 0, c * 0.45); fx.rot(B.tail_2, 0, 1, 0, c * 0.35); fx.rot(B.tail_3, 0, 1, 0, c * 0.3); }
    // con las rodillas dobladas, la cadera baja lo que se hayan levantado los pies (nada flota ni se hunde)
    const root = B.root;
    if (root && antes < Infinity) {
      const d = altura() - antes;
      if (Math.abs(d) > 0.001) {
        root.updateWorldMatrix(true, false);
        root.getWorldPosition(_a); _b.copy(_a); _b.y -= d;
        root.parent.worldToLocal(_a); root.parent.worldToLocal(_b);
        root.position.add(_b.sub(_a));
        this.caida = true;
      }
    }
  };
}
