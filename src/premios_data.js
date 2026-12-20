// Premio que da cada mundo al completarse (orden de la campaña: Camp Fire → Glacier → Arena → Hurricane → Roca → Tierra → Volcán → Tsunami → Apocalia)
// Apocalia no da objeto: su meta es narrativa (rescatar a Voya).
export const PRIZE_OF_WORLD = {
  campfire: 'brujula', ice: 'cantimplora', sandstorm: 'paracaidas', hurricane: 'casco',
  rockslide: 'gato', quake: 'traje', fire: 'salvavidas', flood: 'capsula',
};

export const PRIZE_LABEL = {
  brujula: { icon: '🧭', name: 'Brújula mágica' }, cantimplora: { icon: '💧', name: 'Cantimplora de energía' },
  paracaidas: { icon: '🛸', name: 'Dron de exploración' }, casco: { icon: '⛑️', name: 'Casco minero' },
  gato: { icon: '🦾', name: 'Brazos hidráulicos' }, traje: { icon: '🧯', name: 'Traje ignífugo' },
  salvavidas: { icon: '🛟', name: 'Salvavidas tecnológico' }, capsula: { icon: '💠', name: 'Cápsula de resurrección' },
};
// premio del mundo para mostrarlo en listas (Apocalia: su meta es rescatar a Voya)
export const prizeShow = (level) => PRIZE_LABEL[PRIZE_OF_WORLD[level.id]] || (level.id === 'extreme' ? { icon: '💜', name: 'Rescatar a Voya' } : null);
