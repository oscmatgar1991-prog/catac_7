// CRÉDITOS CATAC = puntos ganados jugando (Save.data.score) menos lo gastado. Se guarda con la partida (y la nube).
import { Save } from '../save.js';
import { porId, casilla } from './catalogo.js';
import { HEROES } from '../heroes.js';

// GESTOS: se compran y se equipan por héroe (owned: «ges_giro@kairo», casilla «gesto:kairo»). Lo demás no cambia.
const esGesto = (a) => a?.cat === 'gesto';
const clave = (a, hero) => (esGesto(a) ? `${a.id}@${hero}` : a.id);
const ranura = (a, hero) => (esGesto(a) ? `gesto:${hero}` : casilla(a));

// Gestos comprados cuando eran para todos: pasan al héroe que estaba elegido (no se cobra de nuevo ni se pierde nada)
function repartirGestos(s) {
  const viejos = s.owned.filter((id) => esGesto(porId(id)));
  if (!viejos.length && !s.equipped.gesto) return;
  const hero = Save.hero || 'jago';
  s.owned = s.owned.map((id) => (viejos.includes(id) ? `${id}@${hero}` : id));
  s.log.forEach((c) => { if (viejos.includes(c.id) && !c.hero) c.hero = hero; });
  if (s.equipped.gesto) { s.equipped[`gesto:${hero}`] = s.equipped.gesto; delete s.equipped.gesto; }
}
// los efectos visuales tienen casilla propia (antes compartían la de las auras): lo que ya estaba equipado se traslada
const S = () => {
  const s = Save.shop, a = s.equipped.aura && porId(s.equipped.aura);
  if (a && a.cat !== 'aura') { s.equipped[casilla(a)] = a.id; delete s.equipped.aura; }
  repartirGestos(s);
  return s;
};
export const gastado = () => Math.max(0, S().spent - devuelto());
export const historial = () => S().log.filter((c) => porId(c.id)).map((c) => ({ ...c, nombre: porId(c.id).nombre + (c.hero ? ` (${HEROES.find((h) => h.id === c.hero)?.name || c.hero})` : '') }));
// aspectos y diseños de arma retirados: lo que se pagó por ellos se devuelve (se calcula, no se borra nada)
const devuelto = () => S().log.reduce((t, c) => t + (/^(asp_[a-z]+_\d$|arm_)/.test(c.id) ? c.precio : 0), 0);
export const creditos = () => Math.max(0, Math.floor((Save.data.score || 0) - S().spent + devuelto()));
// `hero` solo importa en los gestos
export const tiene = (id, hero) => { const a = porId(id); return !!a?.incluido || S().owned.includes(a ? clave(a, hero) : id); };
export const equipado = (slot) => { const id = S().equipped[slot]; return id && tiene(id, slot.split(':')[1]) && !porId(id)?.oculto ? porId(id) : null; };
export const estaEquipado = (a, hero) => S().equipped[ranura(a, hero)] === a.id;

export function comprar(id, hero) {
  const a = porId(id);
  if (!a || (esGesto(a) && !hero)) return { ok: false, motivo: 'Artículo no disponible' };
  if (tiene(id, hero)) return { ok: false, motivo: 'Ya es tuyo' };
  if (creditos() < a.precio) return { ok: false, motivo: 'Créditos insuficientes' };
  S().spent += a.precio; S().owned.push(clave(a, hero)); S().log.push({ id, precio: a.precio, t: Date.now(), ...(esGesto(a) ? { hero } : {}) });
  Save.commit();
  return { ok: true };
}
export function equipar(id, hero) { if (!tiene(id, hero)) return; S().equipped[ranura(porId(id), hero)] = id; Save.commit(); }
export function retirar(id, hero) { const a = porId(id); if (a && estaEquipado(a, hero)) { delete S().equipped[ranura(a, hero)]; Save.commit(); } }
