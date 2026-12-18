import { LEVELS, WORLD_ORDER, OLD_WORLD_ORDER } from './levels.js';
import { PRIZE_OF_WORLD } from './premios_data.js';

// Progresión obligatoria Camp Fire → … → Apocalia. Poner UNLOCK_ALL a true solo para pruebas (la progresión se guarda igual)
export const UNLOCK_ALL = false;

const KEY = 'gs_save_v2';

const DEFAULT = () => ({
  version: 2,
  completed: 0, // niveles completados en orden (0..9)
  stars: {}, // estrellas por nivel
  items: [], // ids de herramientas obtenidas (en orden de desbloqueo)
  voya: false, // Voya se desbloquea al rescatarla en Apocalia (permanente)
  prizes: [], // premios de los mundos conseguidos (ver premios.js)
  order: 2, // 2 = orden actual de la campaña (WORLD_ORDER); sin él, la partida es del orden antiguo
  hero: 'jago',
  team: [], // último equipo elegido para los jefes
  score: 0,
  people: 0,
  animals: 0,
  eco: 0,
  badges: [],
  bestScore: {},
  health: {}, // vida actual de cada héroe (id → puntos)
  bag: {}, // mochila: bebidas y botiquines (tipo → unidades)
  picked: {}, // objetos ya recogidos de cada nivel (nivel → ids) para no duplicarlos
  bosses: [], // jefes derrotados (ids)
  guide: { off: false, plays: 0, taught: {}, tools: [], skips: 0 }, // Xochi, la ajolote guía: ayudas ya enseñadas
});

const BADGES = {
  first: { id: 'first', icon: '🥇', name: 'Primer rescate', test: (s) => s.people + s.animals >= 1 },
  animals10: { id: 'animals10', icon: '🐾', name: 'Amigo de los animales', test: (s) => s.animals >= 10 },
  people20: { id: 'people20', icon: '❤️', name: 'Corazón valiente', test: (s) => s.people >= 20 },
  eco100: { id: 'eco100', icon: '🌱', name: 'Guardián ecológico', test: (s) => s.eco >= 100 },
  levels5: { id: 'levels5', icon: '🏅', name: 'Héroe veterano', test: (s) => s.completed >= 5 },
  master: { id: 'master', icon: '🏆', name: 'Maestro del rescate', test: (s) => s.completed >= 9 },
  stars: { id: 'stars', icon: '⭐', name: 'Tres estrellas', test: (s) => Object.values(s.stars).some((v) => v >= 3) },
};
export { BADGES };

let data = DEFAULT();
// Partidas del orden antiguo de mundos: se conserva qué mundos estaban superados y se recalcula el contador;
// los premios de los mundos ya superados se entregan.
function migrateOrder() {
  if (data.order !== 2) {
    const done = new Set(OLD_WORLD_ORDER.slice(0, Math.min(data.completed || 0, OLD_WORLD_ORDER.length)));
    let n = 0;
    while (n < WORLD_ORDER.length && done.has(WORLD_ORDER[n])) n++;
    data.completed = n;
    data.prizes = [];
    for (const id of done) if (PRIZE_OF_WORLD[id] && !data.prizes.includes(PRIZE_OF_WORLD[id])) data.prizes.push(PRIZE_OF_WORLD[id]);
    if (done.has('extreme')) data.voya = true;
    data.order = 2;
    persist();
  }
  if (data.completed >= WORLD_ORDER.length) data.voya = true;
  if (!Array.isArray(data.prizes)) data.prizes = [];
}
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* sin almacenamiento */ }
}

export const Save = {
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const o = JSON.parse(raw); data = { ...DEFAULT(), ...o, order: o.order === 2 ? 2 : 1 }; } // sin `order`: partida del orden antiguo
      // saneado: la mochila nunca supera su capacidad ni tiene cantidades negativas
      for (const k of Object.keys(data.bag || {})) data.bag[k] = Math.max(0, Math.min(3, Math.floor(data.bag[k] || 0)));
      migrateOrder();
    } catch (e) { data = DEFAULT(); }
    return data;
  },
  get data() { return data; },
  get completed() { return data.completed; },
  // PRUEBAS: todos los mundos abiertos (UNLOCK_ALL). Para volver a la progresión normal, ponerlo a false.
  isUnlocked(n) { return UNLOCK_ALL || n <= 1 || data.completed >= n - 1; },
  // Herramientas antiguas (hacha, cuerda, piolet...): retiradas; los premios de los mundos las sustituyen. Los datos guardados no se borran.
  hasItem() { return false; },
  // Voya empieza bloqueada: se rescata en Apocalia. Los demás héroes están disponibles desde el principio.
  heroUnlocked(id) { return id !== 'voya' || UNLOCK_ALL || !!data.voya; },
  hasPrize(id) { return data.prizes.includes(id); },
  get prizes() { return data.prizes; },
  get items() { return []; },
  get hero() { return data.hero; },
  setHero(id) { data.hero = id; persist(); },
  get team() { return data.team || []; },
  setTeam(ids) { data.team = ids.slice(); persist(); },
  stars(levelId) { return data.stars[levelId] || 0; },
  // vida del héroe (si estaba a 0 vuelve con la vida completa)
  heroHp(id, max) { const v = data.health?.[id]; return v > 0 ? Math.min(max, v) : max; },
  setHeroHp(id, hp) { data.health = data.health || {}; data.health[id] = Math.max(0, Math.round(hp * 10) / 10); persist(); },
  get bag() { return { ...(data.bag || {}) }; },
  setBag(bag) { data.bag = { ...bag }; persist(); },
  pickedIn(levelId) { return new Set((data.picked && data.picked[levelId]) || []); },
  markPicked(levelId, pid) {
    data.picked = data.picked || {};
    const l = data.picked[levelId] || (data.picked[levelId] = []);
    if (!l.includes(pid)) { l.push(pid); persist(); }
  },
  bossDefeated(id) { return (data.bosses || []).includes(id); },
  markBoss(id) { data.bosses = data.bosses || []; if (!data.bosses.includes(id)) { data.bosses.push(id); persist(); } },
  toolSet() { return new Set(); },
  // Xochi (guía): qué ha enseñado ya, si las ayudas están desactivadas y cuántas partidas lleva el jugador
  get guide() { return (data.guide = { off: false, plays: 0, taught: {}, tools: [], skips: 0, ...(data.guide || {}) }); },
  saveGuide() { persist(); },

  // Devuelve { newReward, unlockedNext, newBadges }
  completeLevel(level, stats) {
    const res = { newReward: false, newPrize: false, prize: PRIZE_OF_WORLD[level.id] || null, unlockedNext: false, newBadges: [], reward: level.reward };
    if (stats.stars > (data.stars[level.id] || 0)) data.stars[level.id] = stats.stars;
    data.score += stats.score;
    data.people += stats.people;
    data.animals += stats.animals;
    data.eco += stats.eco;
    data.bestScore[level.id] = Math.max(data.bestScore[level.id] || 0, stats.score);
    if (stats.success) {
      if (level.n > data.completed) {
        data.completed = level.n;
        res.unlockedNext = level.n < LEVELS.length;
      }
      if (level.id === 'extreme' && !data.voya) { data.voya = true; res.newHero = 'voya'; }
      if (res.prize && !data.prizes.includes(res.prize)) { data.prizes.push(res.prize); res.newPrize = true; }
      if (level.reward && !data.items.includes(level.reward)) {
        data.items.push(level.reward);
        res.newReward = true;
      }
    }
    for (const b of Object.values(BADGES)) {
      if (!data.badges.includes(b.id) && b.test(data)) {
        data.badges.push(b.id);
        res.newBadges.push(b);
      }
    }
    persist();
    return res;
  },
  reset() {
    data = DEFAULT();
    persist();
  },
  // atajo para pruebas: desbloquea todo
  unlockAll() {
    data.completed = LEVELS.length;
    data.items = LEVELS.map((l) => l.reward).filter(Boolean);
    data.prizes = Object.values(PRIZE_OF_WORLD);
    data.voya = true;
    persist();
  },
};
Save.load();
