// REGLAS DE MISIÓN (una sola fuente): estrellas y final de partida. Las comparaciones usan enteros, sin redondear porcentajes.
export const PASS_STARS = 2; // mínimo para superar un mundo

// ¿Al menos el 85 % de las personas? (8→7, 9→8, 10→9, 11→10, 14→12)
export const enough85 = (saved, total) => saved * 100 >= total * 85;
export const need85 = (total) => Math.ceil((total * 85) / 100);

export function starsFor(saved, total, egg) {
  if (total > 0 && saved >= total) return egg ? 3 : 2;
  if (egg && enough85(saved, total)) return 2;
  return 1;
}

// Estado de la misión a partir de las personas salvadas, las que aún se pueden salvar y el huevo:
//  'win'      → ya no hay más que hacer y se supera (todas salvadas o sin nadie disponible, con ≥85 % y huevo)
//  'need_egg' → no queda nadie disponible, hay ≥85 % pero falta el huevo: se sigue explorando
//  'fail'     → no queda nadie disponible y no se llegó al 85 %
//  'play'     → la misión continúa
export function missionState({ saved, total, available, egg }) {
  if (available > 0) return 'play';
  if (!enough85(saved, total)) return 'fail';
  return egg ? 'win' : 'need_egg';
}
