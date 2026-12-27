// COSMÉTICOS EN PARTIDA. Se apoya desde fuera: antes() deshace lo del fotograma anterior, el juego actualiza
// normal y despues() pinta los adornos encima. game.js no cambia.
import { CLIPS, Coreografia, avanzarReloj } from './efectos.js';
import { Estela, Vfx, crearAura } from './vfx.js';
import { equipado } from './inventario.js';
import { JefeJugable } from './jefe.js';

export class CosmeticosPartida {
  constructor({ getModel }) {
    this.getModel = getModel;
    this.coreo = new Coreografia();
    this.aura = null; this.efecto = null; this.estela = null; this.vfx = null; this.huevo = null; this.jefe = null; this.destello = null; this.prev = null; this.estado = '';
    this.quiereGesto = false;
    this.boton = document.createElement('button');
    this.boton.id = 'nx-gesto'; this.boton.type = 'button'; this.boton.textContent = '👋'; this.boton.title = 'Gesto (Y)';
    this.boton.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.quiereGesto = true; });
    document.body.appendChild(this.boton);
    addEventListener('keydown', (e) => { if (e.code === 'KeyY' && !e.repeat) this.quiereGesto = true; });
  }
  antes() { this.coreo.restaurar(); }

  despues(dt, game) {
    avanzarReloj(dt);
    const p = game.player, m = p && p.model;
    if (!m || !game.hero) return;
    const id = game.hero.id;
    const visible = m.root.visible && m.root.parent && game.state !== 'done' && !p.driving;
    const escena = m.root.parent;
    this.aura = this.cambiar(this.aura, equipado('aura'), crearAura, escena);
    this.efecto = this.cambiar(this.efecto, equipado('efecto'), crearAura, escena);
    if (this.efecto) { this.efecto.g.visible = !!visible; if (visible) this.efecto.update(dt, m.root.position, m.height || 1.8); }
    this.estela = this.cambiar(this.estela, equipado('estela'), (fx) => new Estela(fx), escena);
    const vel = this.prev && dt > 0 ? Math.min(40, Math.hypot(p.pos.x - this.prev.x, p.pos.z - this.prev.z) / dt) : 0;
    this.prev = { x: p.pos.x, z: p.pos.z };
    if (this.aura) { this.aura.g.visible = !!visible; if (visible) this.aura.update(dt, m.root.position, m.height || 1.8); }
    if (this.estela) { this.estela.g.visible = !!visible; if (visible) this.estela.update(dt, m.root.position, vel < 39 ? vel : 0, m.height || 1.8); }
    this.vfx = this.cambiar(this.vfx, equipado('vfx'), (fx) => new Vfx(fx), escena);
    if (this.vfx) { this.vfx.g.visible = !!visible; if (visible) this.vfx.update(dt, m.root.position, m.height || 1.8, m.root.rotation.y); }

    this.huevo = this.cambiar(this.huevo, equipado('huevo'), (fx) => new Vfx(fx), escena);
    if (this.huevo) { this.huevo.g.visible = !!visible; if (visible) this.huevo.update(dt, m.root.position, m.height || 1.8, m.root.rotation.y); }

    const jefe = equipado('jefe'); // el jugador se ve como el jefe equipado
    if (this.jefe && (!jefe || jefe.id !== this.jefe.id || this.jefe.model !== m || this.jefe.g.parent !== escena)) { this.jefe.dispose(); this.jefe = null; }
    if (!this.jefe && jefe && escena) this.jefe = new JefeJugable(jefe, m, escena);
    this.jefe?.update(dt, game, m.root.visible && m.root.parent);

    // presentación al empezar, pose de victoria y gestos
    const gesto = equipado(`gesto:${id}`), pose = equipado(`pose:${id}`);
    this.boton.classList.toggle('on', !!gesto && game.state === 'playing');
    // POSE DE VICTORIA: en la celebración del jefe de zona (antes de las recompensas) y al cerrar la misión ganada
    const estado = game.bossPhase === 'VICTORIA' && !game.bossDone ? 'jefe' : game.state === 'ending' && game.success ? 'victoria' : game.state;
    const celebra = estado === 'jefe' || estado === 'victoria';
    if (estado !== this.estado) {
      if (celebra && pose) this.celebrar(game, m, pose, estado);
      else if (estado === 'playing' && this.estado === 'intro' && pose) this.coreo.iniciar(m, pose.clip);
      else if (estado !== 'playing') this.coreo.parar();
      this.estado = estado;
    }
    // con pose equipada, esta sustituye a la celebración normal (que gira sobre sí misma) y el héroe mira a la cámara
    if (celebra && pose) { p.celebrate = false; const c = game.camera.position; m.root.rotation.y = Math.atan2(c.x - m.root.position.x, c.z - m.root.position.z); }
    if (this.quiereGesto) { this.quiereGesto = false; if (gesto && estado === 'playing' && vel < 1.5 && !p.driving) this.coreo.iniciar(m, gesto.clip); }
    if (this.coreo.activa && estado === 'playing' && vel > 2.2) this.coreo.parar(); // moverse siempre manda
    this.coreo.aplicar(dt);
    // destello del color del héroe mientras dura su pose
    const brilla = pose && this.coreo.activa && this.coreo.clip === CLIPS[pose.clip];
    this.destello = this.cambiar(this.destello, brilla && visible ? { id: pose.id, fx: { tipo: 'explosion', color: pose.destello, color2: '#ffffff' } } : null, (fx) => new Vfx(fx), escena);
    this.destello?.update(dt, m.root.position, m.height || 1.8);
  }
  // inicia la pose del héroe y alarga la celebración solo lo justo para verla entera
  celebrar(game, m, pose, estado) {
    this.coreo.iniciar(m, pose.clip);
    const dur = (CLIPS[pose.clip]?.dur || 0) + 0.3;
    if (estado === 'jefe') game.victoryT = Math.max(game.victoryT, dur);
    else game.endT = Math.min(game.endT, 3.4 - dur);
  }
  cambiar(actual, art, crear, escena) {
    if (actual && (!art || actual.id !== art.id || actual.g.parent !== escena)) { actual.dispose(); actual = null; }
    if (!actual && art && escena) { actual = crear(art.fx); actual.id = art.id; escena.add(actual.g); }
    return actual;
  }
  // al salir de la partida: los héroes vuelven al menú tal como son (con su aspecto equipado)
  salir() {
    this.coreo.parar(); this.estado = ''; this.prev = null;
    if (this.aura) { this.aura.dispose(); this.aura = null; }
    if (this.efecto) { this.efecto.dispose(); this.efecto = null; }
    if (this.estela) { this.estela.dispose(); this.estela = null; }
    if (this.vfx) { this.vfx.dispose(); this.vfx = null; }
    if (this.destello) { this.destello.dispose(); this.destello = null; }
    if (this.huevo) { this.huevo.dispose(); this.huevo = null; }
    if (this.jefe) { this.jefe.dispose(); this.jefe = null; }
    this.boton.classList.remove('on');
  }
}

// panel del héroe: avatar, insignia, marco y título (solo adornos de interfaz)
export function identidadHUD(heroe) {
  const panel = document.getElementById('hud-hero');
  if (!panel) return;
  const ico = document.getElementById('hud-icon'), av = (heroe && equipado(`avatar:${heroe}`)) || equipado('avatar'), ins = (heroe && equipado(`insignia:${heroe}`)) || equipado('insignia'), mar = equipado('marco'), tit = equipado('titulo');
  let e = document.getElementById('nx-avatar'); // encima del retrato, sin sustituirlo
  if (!e && ico) { e = document.createElement('span'); e.id = 'nx-avatar'; ico.parentElement.appendChild(e); }
  if (e) { const v = av ? av.emblema || av.img : ''; if (e.dataset.v !== v) { e.dataset.v = v; if (av && !av.emblema) { const i = new Image(); i.src = av.img; e.replaceChildren(i); } else e.textContent = v; } e.style.display = av ? '' : 'none'; }
  panel.classList.toggle('nx-marco', !!mar);
  if (mar) panel.style.setProperty('--nx-marco', mar.color);
  let t = document.getElementById('nx-titulo');
  if (!t) { t = document.createElement('div'); t.id = 'nx-titulo'; document.getElementById('hud-el')?.after(t); }
  const sello = ins && !ins.emblema ? ins.img : '', texto = [ins && ins.emblema, tit && tit.nombre].filter(Boolean).join(' ');
  if (t.dataset.v !== sello + texto) { t.dataset.v = sello + texto; t.textContent = texto; if (sello) { const i = new Image(); i.src = sello; t.prepend(i); } }
  t.style.display = sello || texto ? '' : 'none';
}
