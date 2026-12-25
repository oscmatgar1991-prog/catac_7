// EQUILIBRIO DE LOS COMBATES DE JEFE: vida de cada jefe y daño de poder, escudo y especial.
// Todas las cifras de las tablas del juego están aquí.

// Vida del jefe de zona en cada mundo (id de levels.js)
export const VIDA_JEFE = { campfire: 250, sandstorm: 200, quake: 200, rockslide: 220, hurricane: 250, flood: 280, fire: 260, ice: 250, extreme: 300 };
// Vida del jefe de soldados (Camp Fire y Earthquake no tienen: conservan el cálculo de siempre si apareciera)
export const VIDA_CAPITAN = { sandstorm: 60, rockslide: 50, hurricane: 50, flood: 60, fire: 60, ice: 60, extreme: 80 };

// Daño al JEFE DE ZONA en % de su vida máxima, por activación:
//   max = tope de esa activación · golpe = % por cada punto de daño base · continuo = lo mismo para el daño por segundo
// Los soldados y jefes de soldados siguen recibiendo los puntos de skills/config.js.
const R = (max, golpe, continuo = golpe) => ({ max, golpe, continuo });
export const DANO_JEFE = {
  // Jaglion
  obsidian: R(18, 18 / 36),
  giant: R(20, 12 / 24),          // 12 % (pisotón + golpe final) + 2 % por choque
  tail: R(10, 10 / 14),
  rockpillar: R(14, 14 / 30),     // Roca Emergente: el latigazo de cola desde lo alto
  // Kairo
  blacklava: R(20, 12 / 10, 2 / 4), // 12 % el golpe + 2 % por segundo dentro de la lava
  geyser: R(14, 14 / 14),
  tongue: R(8, 8 / 11),
  atrapacola: R(8, 8 / 20),
  // Ámbar
  estorm: R(20, 5 / 6),           // 5 % por rayo
  overload: R(0, 0),
  fusiondive: R(24, 24 / 22),     // el picado ya quita el 24 %; las cuchillas solo suman si falló
  // Bada
  haboob: R(15, 100),             // la tormenta pasa rápido: el 15 % entra al tocar al jefe
  mirage: R(10, 100),             // clon azul (Haboob combinado): 10 % al tocar al jefe
  ears: R(20, 20 / 14),           // solo golpea en Ojo del Desierto
  // Kyra
  fusion: R(20, 8 / 13),          // cuatro estaciones 8 % + estallido 12 % (8 % si está congelado: total 16 %)
  leafward: R(0, 0),
  seasons: R(0, 0),
  aurora: R(25, 25 / 8),
  auroraFinal: R(8, 8),           // culminación de Aurora Polar: un solo golpe aparte, al romperse el hielo
  // Dona
  bloodmoon: R(18, 16 / 22),      // 16 % la luna + 0,5 % por rayo
  umbra: R(10, 10 / 18),
  embestida: R(100, 1),           // cada choque de la cacería de Umbra: aparte del tope del eclipse
  penumbra: R(10, 10 / 7),
  // Nilo
  tsunami: R(18, 18 / 18),
  maelstrom: R(14, 14 / 20),
  blinkonda: R(10, 10 / 10),      // + 10 % de la burbuja = 20 %
  // Voya
  gravityrift: R(20, 20 / 30),
  trenzas: R(18, 18 / 22),
  saturncrown: R(30, 30 / 38.2),
};

// Puntos de daño al jefe para este golpe según la tabla, o null si la habilidad no está en ella (armas, velocidad…).
// `cast` es la activación concreta que golpea: en ella se lleva la cuenta del tope.
export function danoAlJefe(cast, jefe, n, { quiet, pct }) {
  if (!cast || !cast.def) return null;
  const regla = DANO_JEFE[cast.def.id === 'haboob' && cast.dmgMul === 2 ? 'mirage' : cast.def.id];
  if (!regla) return null;
  const pide = pct ?? n * (quiet ? regla.continuo : regla.golpe);
  const da = Math.max(0, Math.min(pide, regla.max - (cast._pctJefe || 0)));
  cast._pctJefe = (cast._pctJefe || 0) + da;
  return (da / 100) * jefe.hpMax;
}
