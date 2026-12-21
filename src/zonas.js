// ZONAS AMBIENTALES CON REQUISITO DE EQUIPAMIENTO (reutilizable en cualquier mundo).
// Cada zona: { id, requiere: <id de premio>, dentro(x, z) → bool, titulo, aviso }. Sin el equipo puesto la zona es una
// barrera física; con él se recorre con normalidad. Las zonas las declara el escenario; aquí solo está la regla.
import { ui } from './ui.js';

export class ZonasAmbientales {
  constructor(game, zonas = []) { this.g = game; this.zonas = zonas; this.libre = null; this.espera = 0; }
  en(x, z) { return this.zonas.find((q) => q.dentro(x, z)) || null; }
  // ¿se está dentro de una zona que exige este equipo? (para no dejar quitarlo allí)
  exige(id) { const p = this.g.player.pos, q = this.en(p.x, p.z); return !!q && q.requiere === id; }
  update(dt, playing) {
    this.espera -= dt;
    const P = this.g.player, p = P.pos;
    if (!playing || P.scripted) return;
    const q = this.en(p.x, p.z);
    if (!q) { this.libre = { x: p.x, z: p.z }; return; }
    if (this.g.prem.puesto(q.requiere) || !this.libre) return;
    const L = this.libre;
    // se devuelve solo el eje que entra en la zona, para poder deslizarse por su borde
    if (!this.en(p.x, L.z)) p.z = L.z;
    else if (!this.en(L.x, p.z)) p.x = L.x;
    else { p.x = L.x; p.z = L.z; }
    P.vx = P.vz = 0;
    if (this.espera <= 0) {
      this.espera = 6;
      const como = this.g.prem.has(q.requiere) ? ' · mochila (B) → Premios → USAR' : ' · se consigue completando el Mundo Tierra';
      ui.banner('find', q.titulo, q.aviso + como);
    }
  }
}
