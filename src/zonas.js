// ZONAS AMBIENTALES CON REQUISITO DE EQUIPAMIENTO (reutilizable en cualquier mundo).
// Cada zona: { id, requiere: <id de premio>, dentro(x, z, y) → bool, titulo, aviso, subida }. Sin el equipo activo la zona
// es una barrera física. Si la protección se acaba estando dentro, el calor hace daño y se puede salir (con `subida`,
// solo hacia abajo). Las zonas las declara el escenario; aquí solo está la regla.
import { ui } from './ui.js';
import { HEALTH } from './skills/config.js';
import { terrainH } from './terrain.js';

export class ZonasAmbientales {
  constructor(game, zonas = []) { this.g = game; this.zonas = zonas; this.libre = null; this.dentro = null; this.espera = 0; }
  en(x, z, y) { return this.zonas.find((q) => q.dentro(x, z, y)) || null; }
  avisar(q) {
    if (this.espera > 0) return;
    this.espera = 6;
    const pr = this.g.prem, id = q.requiere;
    const como = !pr.has(id) ? ' · se consigue completando el Mundo Tierra' : pr.cd[id] > 0 ? ` · recargando (${Math.ceil(pr.cd[id])} s)` : ' · mochila (B) → Premios → USAR';
    ui.banner('find', q.titulo, q.aviso + como);
  }
  update(dt, playing) {
    this.espera -= dt;
    const g = this.g, P = g.player, p = P.pos;
    if (!playing || P.scripted) return;
    const q = this.en(p.x, p.z, p.y);
    if (!q) { this.libre = { x: p.x, z: p.z }; this.dentro = null; return; }
    if (g.prem.puesto(q.requiere)) { this.dentro = { x: p.x, z: p.z }; return; }
    if (this.dentro) {
      // la protección se ha acabado estando dentro
      this.avisar(q);
      g.hurtHero(HEALTH.fireDps * dt, { dot: true, fire: true });
      if (q.subida && terrainH(p.x, p.z) > terrainH(this.dentro.x, this.dentro.z) + 0.02) { p.x = this.dentro.x; p.z = this.dentro.z; P.vx = P.vz = 0; if (P.vy > 0) P.vy = 0; }
      else this.dentro = { x: p.x, z: p.z };
      return;
    }
    if (!this.libre) return;
    const L = this.libre;
    // se devuelve solo el eje que entra en la zona, para poder deslizarse por su borde
    if (!this.en(p.x, L.z, p.y)) p.z = L.z;
    else if (!this.en(L.x, p.z, p.y)) p.x = L.x;
    else { p.x = L.x; p.z = L.z; }
    P.vx = P.vz = 0;
    this.avisar(q);
  }
}
