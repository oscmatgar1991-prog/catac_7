// JUGAR COMO JEFE DE ZONA: el jefe ocupa el lugar del héroe en pantalla. Controles, poderes, colisiones y
// estadísticas siguen siendo los del héroe elegido; aquí solo cambia lo que se ve.
import { pieza, liberar } from './modelos.js';

export class JefeJugable {
  constructor(art, model, escena) {
    this.id = art.id; this.modelo = art.fx.modelo; this.model = model;
    this.g = pieza(this.modelo, (model.height || 1.8) * 1.1); // algo más alto que el héroe, sin tapar la cámara
    this.g.visible = false; escena.add(this.g);
    // las mallas del héroe (incluida su arma) al empezar: los efectos que aparezcan después no se tocan
    this.mallas = []; model.root.traverse((o) => { if (o.isMesh) this.mallas.push(o); });
    this.ocultas = new Set(); this.accion = null; this.nombre = 'idle';
  }
  // se ocultan por capa: no se toca `visible`, que el juego sigue usando
  ocultar(o) { if (o.layers.isEnabled(0)) { o.layers.disable(0); this.ocultas.add(o); } }
  update(dt, game, visible) {
    const g = this.g, m = this.model, p = game.player, u = g.userData;
    if (!g.children.length) return; // mientras carga se sigue viendo el héroe
    if (p.driving) { g.visible = false; this.mostrarHeroe(); return; } // al volante o a los mandos va el héroe
    for (const o of this.mallas) this.ocultar(o);
    const arma = game.weapons?.inst.get(m); // el arma del héroe tampoco se ve
    for (const pt of arma?.parts || []) pt.w.group.traverse((o) => { if (o.isMesh) this.ocultar(o); });
    g.visible = !!visible;
    if (!visible) return;
    g.position.copy(m.root.position); g.position.y += u.alto / 2;
    g.rotation.y = m.root.rotation.y;
    this.animar(this.clipPara(game, m, p));
    u.mixer?.update(dt);
  }
  clipPara(game, m, p) {
    if (game.state === 'ending') return game.success ? 'cele' : 'death';
    if (p.hurtAnim > 0) return 'hit';
    if (p.swingT > 0 || p.powerAnim > 0.2 || game.weapons?.swingT > 0 || p.skillRole === 'especial') return 'attack';
    const a = m.actionName;
    if (a === 'run' || a === 'sprint' || a === 'jump' || a === 'fall' || a === 'dodge') return 'run';
    if (a === 'walk' || a === 'wade' || a === 'swim') return 'walk';
    return 'idle';
  }
  animar(nombre) {
    const u = this.g.userData;
    if (!u.mixer || (this.accion && nombre === this.nombre)) return;
    const clip = u.clips.find((c) => c.name === nombre) || u.clips.find((c) => c.name === 'idle');
    if (!clip) return;
    const antes = this.accion || u.mixer.existingAction(u.clips.find((c) => c.name === 'idle'));
    const sig = u.mixer.clipAction(clip);
    if (antes && antes !== sig) antes.fadeOut(0.18);
    if (antes !== sig) sig.reset().fadeIn(0.18).play();
    this.accion = sig; this.nombre = nombre;
  }
  mostrarHeroe() { for (const o of this.ocultas) o.layers.enable(0); this.ocultas.clear(); }
  dispose() {
    this.mostrarHeroe(); this.g.removeFromParent(); liberar(this.modelo);
  }
}
