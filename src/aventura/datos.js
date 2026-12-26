// INVENTARIO DE AVENTURA: qué se muestra en cada categoría. Solo LEE la partida (no crea, gasta ni duplica nada):
// cada dato vive en un único sitio (Save) y aquí se presenta. Para añadir un recurso o coleccionable basta con añadir su ficha.
import { Save, BADGES } from '../save.js';
import { LEVELS } from '../levels.js';
import { PRIZES } from '../premios.js';
import { PRIZE_OF_WORLD } from '../premios_data.js';
import { Bag } from '../health.js';
import { HEAL_ITEMS, HEAL_ORDER, POTION_BY_LEVEL } from '../skills/config.js';
import { FRUIT_BY_LEVEL, FRUIT_INFO } from '../fruits.js';
import { itemIcon } from '../icons.js';
import { creditos, gastado, historial } from '../tienda/inventario.js';

const fmt = (n) => Math.round(n).toLocaleString('es-ES');
const mundo = (id) => LEVELS.find((l) => l.id === id);
const foto = (src) => `<img src="${src}" alt="" loading="lazy">`;
const huevo = (color) => `<svg viewBox="0 0 48 56" aria-hidden="true"><path d="M24 3C13 3 6 24 6 35a18 18 0 0 0 36 0C42 24 35 3 24 3z" fill="${color}" stroke="#fff" stroke-width="2"/><path d="M10 34l7-6 7 7 7-7 7 6" fill="none" stroke="#ffffffaa" stroke-width="2.4"/></svg>`;
const emoji = (e) => `<span class="av-emoji">${e}</span>`;

// ficha: { id, nombre, desc, arte, cifra?, donde?, estado?, clase? }  (clase: 'si' conseguido · 'no' pendiente · 'nd' sin dato)
function recursos() {
  const d = Save.data, mochila = new Bag();
  const suministros = HEAL_ORDER.map((t) => {
    const it = HEAL_ITEMS[t], n = mochila.count(t), mundos = it.potion ? LEVELS.filter((l) => POTION_BY_LEVEL[l.id] === t).map((l) => l.name) : null;
    return {
      id: t, nombre: it.name, arte: itemIcon(t), cifra: `${n} / ${it.cap}`, clase: n ? 'si' : 'no',
      desc: `Recupera un ${Math.round(it.pct * 100)} % de la vida. Se usa desde la mochila durante la misión.`,
      donde: mundos ? mundos.join(' · ') : 'Todos los mundos', estado: n >= it.cap ? 'Mochila llena' : n ? 'En la mochila' : 'Sin unidades',
    };
  });
  const eter = LEVELS.filter((l) => FRUIT_BY_LEVEL[l.id]).map((l) => {
    const f = FRUIT_BY_LEVEL[l.id], n = d.blobs?.[l.id] || 0;
    return {
      id: f, nombre: FRUIT_INFO[f].name, arte: foto(`/img/nexus/vfx_${l.id}.webp`), cifra: fmt(n), clase: n ? 'si' : 'no',
      desc: 'Éter vivo: al recogerlo recarga al momento la energía de tus poderes. Aquí se cuenta cuántos llevas recogidos.',
      donde: l.name, estado: n ? 'Recogidos en total' : 'Aún sin recoger',
    };
  });
  return [
    { titulo: 'Suministros de la mochila', fichas: suministros },
    { titulo: 'Éter · Blobs de cada mundo', nota: 'La recogida de Blobs se cuenta a partir de esta actualización.', fichas: eter },
  ];
}

function equipamiento() {
  return [{
    titulo: 'Dispositivos de misión', nota: 'Se activan en la misión desde la mochila 🎒 → Premios.',
    fichas: PRIZES.map((p) => {
      const si = Save.hasPrize(p.id), w = mundo(p.world);
      return { id: p.id, nombre: p.name, arte: p.icon, desc: p.desc, donde: `Se consigue al completar ${w?.name || p.stars}`, estado: si ? 'Adquirido · disponible en misión' : 'Bloqueado', cifra: si ? '✔' : '🔒', clase: si ? 'si' : 'no', extra: p.how };
    }),
  }];
}

function mision() {
  const d = Save.data;
  const huevos = LEVELS.map((l) => {
    const si = d.eggs?.includes(l.id) || d.stars[l.id] >= 3, superado = l.n <= d.completed;
    return {
      id: `huevo_${l.id}`, nombre: `Huevo de ${l.name}`, arte: huevo(l.color), donde: l.name, desc: 'Huevo secreto del mundo: hay que encontrarlo para completar la misión con todo.',
      estado: si ? 'Encontrado' : superado ? 'Sin registro' : 'Pendiente', cifra: si ? '✔' : superado ? '?' : '—', clase: si ? 'si' : superado ? 'nd' : 'no',
    };
  });
  return [{ titulo: 'Huevos secretos', nota: '«Sin registro»: el mundo se superó antes de que el inventario anotara los huevos.', fichas: huevos }];
}

function coleccionables() {
  const d = Save.data;
  const insignias = Object.values(BADGES).map((b) => ({ id: b.id, nombre: b.name, arte: emoji(b.icon), desc: 'Insignia de guardián.', estado: d.badges.includes(b.id) ? 'Conseguida' : 'Falta', cifra: d.badges.includes(b.id) ? '✔' : '—', clase: d.badges.includes(b.id) ? 'si' : 'no' }));
  const jefes = LEVELS.filter((l) => l.boss).map((l) => {
    const si = Save.bossDefeated(l.boss);
    return { id: l.boss, nombre: l.bossName, arte: foto(`/img/nexus/jefe_${l.boss}.webp`), desc: l.bossTitle, donde: l.name, estado: si ? 'Derrotado' : 'Falta', cifra: si ? '✔' : '—', clase: si ? 'si' : 'no' };
  });
  const voya = { id: 'voya', nombre: 'Voya', arte: emoji('💜'), desc: 'La guardiana a la que se rescata en Apocalia.', donde: mundo('extreme')?.name, estado: d.voya ? 'Rescatada' : 'Falta', cifra: d.voya ? '✔' : '—', clase: d.voya ? 'si' : 'no' };
  return [
    { titulo: 'Jefes de zona derrotados', fichas: jefes },
    { titulo: 'Insignias', fichas: insignias },
    { titulo: 'Rescates especiales', fichas: [voya] },
  ];
}

export const CATEGORIAS = [
  { id: 'recursos', nombre: 'Recursos', icono: '🧪', grupos: recursos },
  { id: 'monedas', nombre: 'Monedas', icono: '◈', grupos: null },
  { id: 'equipo', nombre: 'Equipamiento', icono: '🧰', grupos: equipamiento },
  { id: 'mision', nombre: 'Objetos de misión', icono: '🥚', grupos: mision },
  { id: 'colec', nombre: 'Coleccionables', icono: '🏅', grupos: coleccionables },
];

export const monedas = () => ({ saldo: creditos(), ganados: Save.data.score || 0, gastados: gastado(), compras: historial().slice(-12).reverse() });
export const rescates = () => ({ personas: Save.data.people, animales: Save.data.animals, eco: Save.data.eco, mundos: Math.min(Save.data.completed, LEVELS.length), total: LEVELS.length });
export { fmt };
