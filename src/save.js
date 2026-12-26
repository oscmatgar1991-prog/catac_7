import { LEVELS, WORLD_ORDER, OLD_WORLD_ORDER } from './levels.js';
import { PRIZE_OF_WORLD } from './premios_data.js';
import { Perfiles } from './perfiles.js';
import { Nube } from './nube.js';

// Progresión obligatoria Camp Fire → … → Apocalia. Poner UNLOCK_ALL a true solo para pruebas (la progresión se guarda igual)
export const UNLOCK_ALL = false;
// PRUEBAS: Voya disponible desde el principio (sin rescatarla en Apocalia). Poner a false para volver al bloqueo normal.
export const VOYA_TEST = false;

// PERFIL ACTIVO: cada perfil tiene su propia partida (claves y base IndexedDB propias). Cambiar de perfil recarga la página.
// Sin perfil activo (p. ej. aún no se ha elegido) se usa la partida local de siempre.
const PERFIL = (typeof localStorage !== 'undefined' && Perfiles.activo) || null;
const KEY = Perfiles.claveSave(PERFIL && PERFIL.clave);
const KEY_BAK = KEY + '_bak'; // copia de seguridad: la última partida válida anterior a la actual
const IDB_NOMBRE = PERFIL ? `guardianes_salvajes_${PERFIL.clave}` : 'guardianes_salvajes';
const FORMAT = 3; // versión del formato de guardado (3 = envoltorio con fecha + copia en IndexedDB)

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
  shop: { spent: 0, owned: [], equipped: {}, log: [] }, // Estación Nexus: cosméticos
  blobs: {}, // Inventario de Aventura: Blobs de éter recogidos en total (mundo → unidades)
  eggs: [], // mundos cuyo huevo secreto se ha encontrado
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
/* ---------- GUARDADO PERSISTENTE ----------
   · localStorage (síncrono, se escribe al instante en cada cambio) = copia principal + copia de seguridad (la anterior válida).
   · IndexedDB (asíncrono) = espejo con dos ranuras (A/B alternas): si se corta la escritura, la otra sigue intacta.
   · Al abrir: si la principal falta o está corrupta se usa la de seguridad, y si IndexedDB tiene una partida más reciente
     (p. ej. el navegador borró localStorage) se recupera de ahí. Nunca se sobrescribe una partida buena con una vacía. */
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
// valida y sanea una partida leída (devuelve null si no es utilizable)
function validar(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const d = { ...DEFAULT(), ...o };
  d.completed = Math.max(0, Math.min(LEVELS.length, Math.floor(num(d.completed))));
  for (const k of ['score', 'people', 'animals', 'eco']) d[k] = Math.max(0, num(d[k]));
  for (const k of ['stars', 'bestScore', 'health', 'bag', 'picked', 'blobs']) if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = {};
  for (const k of ['items', 'prizes', 'badges', 'bosses', 'team', 'eggs']) if (!Array.isArray(d[k])) d[k] = [];
  if (typeof d.hero !== 'string') d.hero = 'jago';
  d.shop = sanearTienda(d.shop);
  d.order = o.order === 2 ? 2 : 1; // sin `order`: partida del orden antiguo (se migra después)
  return d;
}
function sanearTienda(s) {
  const o = s && typeof s === 'object' ? s : {};
  return { spent: Math.max(0, num(o.spent)), owned: Array.isArray(o.owned) ? [...new Set(o.owned)] : [], equipped: o.equipped && typeof o.equipped === 'object' ? { ...o.equipped } : {}, log: Array.isArray(o.log) ? o.log : [] };
}
function leer(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const o = JSON.parse(raw);
    const d = validar(o && o.d ? o.d : o); // acepta el formato nuevo (envoltorio) y el antiguo (datos directos)
    return d ? { d, t: num(o && o.t, 0) } : null;
  } catch (e) { return null; }
}
let idbSlot = 0, idbDb = null;
function abrirIDB() {
  return new Promise((res) => {
    try {
      const rq = indexedDB.open(IDB_NOMBRE, 1);
      rq.onupgradeneeded = () => { rq.result.createObjectStore('saves'); };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
      rq.onblocked = () => res(null);
    } catch (e) { res(null); }
  });
}
function espejoIDB(env) {
  if (typeof indexedDB === 'undefined') return;
  (idbDb ? Promise.resolve(idbDb) : abrirIDB().then((db) => (idbDb = db))).then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction('saves', 'readwrite');
      tx.objectStore('saves').put(env, idbSlot ? 'slotB' : 'slotA'); // alterna ranuras
      idbSlot ^= 1;
    } catch (e) { /* sin IndexedDB */ }
  });
}
let lastD = '';
function persist() {
  try {
    const s = JSON.stringify(data);
    if (s === lastD) return; // sin cambios: no se reescribe (así la copia de seguridad conserva la versión anterior distinta)
    lastD = s;
    const env = { f: FORMAT, t: Date.now(), d: data };
    const prev = localStorage.getItem(KEY);
    if (prev && leer(KEY)) localStorage.setItem(KEY_BAK, prev); // la anterior (válida) pasa a ser la copia de seguridad
    localStorage.setItem(KEY, JSON.stringify(env));
    espejoIDB(JSON.parse(JSON.stringify(env)));
    if (PERFIL) { nubeSucia = env; programarNube(); resumenPerfil(); }
  } catch (e) { /* sin almacenamiento */ }
}
/* ---------- SINCRONIZACIÓN CON LA NUBE (Supabase) ----------
   Cada guardado marca la partida como «pendiente de subir»; se sube unos segundos después (agrupando cambios) y se reintenta
   si no hay conexión. El juego nunca espera a la red: la copia local manda hasta que la nube confirma. */
let nubeSucia = null, nubeTimer = 0, nubeBusy = false;
export const NubeEstado = { estado: PERFIL ? 'espera' : 'sin_perfil', ultima: 0, error: '' }; // espera | subiendo | ok | sin_red
function resumenPerfil() {
  try { Perfiles.resumen(PERFIL.clave, { completed: data.completed, score: data.score, hero: data.hero, people: data.people, animals: data.animals }); } catch (e) { /* ok */ }
}
function programarNube(ms = 4000) { clearTimeout(nubeTimer); nubeTimer = setTimeout(subirNube, ms); }
async function subirNube() {
  if (!PERFIL || !nubeSucia || nubeBusy) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { NubeEstado.estado = 'sin_red'; programarNube(15000); return; }
  nubeBusy = true; NubeEstado.estado = 'subiendo';
  const env = nubeSucia;
  try {
    await Nube.guardar(PERFIL.clave, PERFIL.nombre, env);
    if (nubeSucia === env) nubeSucia = null;
    NubeEstado.estado = 'ok'; NubeEstado.ultima = Date.now(); NubeEstado.error = '';
  } catch (e) {
    NubeEstado.estado = 'sin_red'; NubeEstado.error = String(e && e.message || e);
    if (/datos_antiguos/.test(NubeEstado.error)) { nubeSucia = null; NubeEstado.estado = 'ok'; recuperarNube().then((a) => { if (a) location.reload(); }); } // la nube tiene algo más reciente: se trae
    else if (/clave_invalida|nombre_invalido|datos_grandes/.test(NubeEstado.error)) { nubeSucia = null; } // no se puede subir: no insistir
    else programarNube(20000);
  } finally { nubeBusy = false; if (nubeSucia && NubeEstado.estado !== 'sin_red') programarNube(1000); }
}
// al abrir: si la nube tiene una partida más reciente que la local (p. ej. se jugó en otro equipo), se adopta y se recarga una vez
async function recuperarNube() {
  if (!PERFIL) return false;
  try {
    const r = await Nube.entrar(PERFIL.clave);
    if (!r) return false;
    const env = r.datos, cd = env && validar(env.d || env);
    const ct = num(env && env.t, 0), local = leer(KEY) || leer(KEY_BAK);
    if (cd && (ct > (local ? local.t : 0) + 1)) { data = cd; migrateOrder(); persist(); NubeEstado.estado = 'ok'; return true; }
    if (local && (!cd || local.t > ct + 1)) { nubeSucia = { f: FORMAT, t: local.t || Date.now(), d: data }; programarNube(500); } // la local es más nueva: se sube
    else NubeEstado.estado = 'ok';
  } catch (e) { NubeEstado.estado = 'sin_red'; NubeEstado.error = String(e && e.message || e); }
  return false;
}
// recuperación asíncrona al abrir: si IndexedDB guarda una partida más reciente que la local, se adopta y se recarga una vez
function recuperarIDB() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(false);
  return abrirIDB().then((db) => {
    if (!db) return false;
    idbDb = db;
    return new Promise((res) => {
      try {
        const st = db.transaction('saves', 'readonly').objectStore('saves'), out = {};
        const a = st.get('slotA'), b = st.get('slotB');
        a.onsuccess = () => { out.a = a.result; };
        b.onsuccess = () => { out.b = b.result; };
        st.transaction.oncomplete = () => {
          const cand = [out.a, out.b].map((e) => (e && validar(e.d) ? { d: validar(e.d), t: num(e.t) } : null)).filter(Boolean).sort((x, y) => y.t - x.t)[0];
          const local = leer(KEY) || leer(KEY_BAK);
          if (cand && (!local || cand.t > local.t + 1)) {
            data = cand.d; migrateOrder(); persist();
            res(true);
          } else { // la local manda: se alinea el espejo
            if (local) espejoIDB({ f: FORMAT, t: local.t || Date.now(), d: data });
            res(false);
          }
        };
        st.transaction.onerror = () => res(false);
      } catch (e) { res(false); }
    });
  }).catch(() => false);
}

export const Save = {
  load() {
    try {
      const L = leer(KEY) || leer(KEY_BAK); // principal; si está corrupta, la copia de seguridad
      if (L) data = L.d;
      // saneado: la mochila nunca supera su capacidad ni tiene cantidades negativas
      for (const k of Object.keys(data.bag || {})) data.bag[k] = Math.max(0, Math.min(3, Math.floor(data.bag[k] || 0)));
      migrateOrder();
    } catch (e) { data = DEFAULT(); }
    return data;
  },
  get data() { return data; },
  get shop() { return data.shop || (data.shop = sanearTienda()); },
  commit() { persist(); },
  get completed() { return data.completed; },
  // PRUEBAS: todos los mundos abiertos (UNLOCK_ALL). Para volver a la progresión normal, ponerlo a false.
  isUnlocked(n) { return UNLOCK_ALL || n <= 1 || data.completed >= n - 1; },
  // Herramientas antiguas (hacha, cuerda, piolet...): retiradas; los premios de los mundos las sustituyen. Los datos guardados no se borran.
  hasItem() { return false; },
  // Voya empieza bloqueada: se rescata en Apocalia. Los demás héroes están disponibles desde el principio.
  heroUnlocked(id) { return id !== 'voya' || UNLOCK_ALL || VOYA_TEST || !!data.voya; },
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
  // solo anotan para el inventario (no dan nada). El Blob no escribe al momento: lo guarda el autoguardado o el final del nivel.
  countBlob(levelId) { data.blobs = data.blobs || {}; data.blobs[levelId] = (data.blobs[levelId] || 0) + 1; },
  markEgg(levelId) { data.eggs = data.eggs || []; if (!data.eggs.includes(levelId)) { data.eggs.push(levelId); persist(); } },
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
// Guardado automático: al ocultar/cerrar la pestaña y cada 20 s se reescribe la partida (la memoria nunca va por delante del disco)
if (typeof window !== 'undefined') {
  const flush = () => persist();
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  setInterval(flush, 20000);
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ok */ } // pide que el navegador no la borre
  Save.ready = recuperarIDB().then(async (adopt) => {
    if (!adopt) adopt = await recuperarNube();
    if (adopt && !sessionStorage.getItem('gs_recovered')) { sessionStorage.setItem('gs_recovered', '1'); location.reload(); }
    return adopt;
  });
  window.addEventListener('online', () => { if (nubeSucia) programarNube(500); });
  window.addEventListener('pagehide', () => { // último intento al cerrar: keepalive deja terminar la subida aunque se cierre la pestaña
    if (PERFIL && nubeSucia) { try { Nube.guardarAlCerrar(PERFIL.clave, PERFIL.nombre, nubeSucia); } catch (e) { /* ok */ } }
  });
}
