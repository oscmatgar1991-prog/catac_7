// CRÉDITOS CATAC = puntos ganados jugando (Save.data.score) menos lo gastado. Se guarda con la partida (y la nube).
import { Save } from '../save.js';
import { porId, casilla } from './catalogo.js';

const S = () => Save.shop;
// aspectos y diseños de arma retirados: lo que se pagó por ellos se devuelve (se calcula, no se borra nada)
const devuelto = () => S().log.reduce((t, c) => t + (/^(asp_[a-z]+_\d$|arm_)/.test(c.id) ? c.precio : 0), 0);
export const creditos = () => Math.max(0, Math.floor((Save.data.score || 0) - S().spent + devuelto()));
export const tiene = (id) => !!porId(id)?.incluido || S().owned.includes(id);
export const equipado = (slot) => { const id = S().equipped[slot]; return id && tiene(id) ? porId(id) : null; };
export const estaEquipado = (a) => S().equipped[casilla(a)] === a.id;

export function comprar(id) {
  const a = porId(id);
  if (!a) return { ok: false, motivo: 'Artículo no disponible' };
  if (tiene(id)) return { ok: false, motivo: 'Ya es tuyo' };
  if (creditos() < a.precio) return { ok: false, motivo: 'Créditos insuficientes' };
  S().spent += a.precio; S().owned.push(id); S().log.push({ id, precio: a.precio, t: Date.now() });
  Save.commit();
  return { ok: true };
}
export function equipar(id) { if (!tiene(id)) return; S().equipped[casilla(porId(id))] = id; Save.commit(); }
export function retirar(id) { const a = porId(id); if (a && estaEquipado(a)) { delete S().equipped[casilla(a)]; Save.commit(); } }
