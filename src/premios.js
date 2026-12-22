/* PREMIOS DE LOS MUNDOS (mochila · pestaña «Premios»)
   Un premio por mundo, en el orden de la campaña. Se desbloquean al completar su mundo, se guardan en la partida (Save.prizes)
   y no se vuelven a bloquear. Tres formas de uso, sin añadir botones a la pantalla:
     · pasivo      → se activa solo cuando se cumplen sus condiciones
     · contextual  → aparece un aviso (E / botón de interacción) solo cerca de algo compatible
     · manual      → se pulsa «USAR» en la mochila cuando el jugador quiera
   «Rescatar a Voya» (Apocalia) es un objetivo narrativo: sale en el panel como misión, no como objeto. */
import * as THREE from 'three';
import { Save } from './save.js';
import { Audio3D as audio } from './audio.js';
import { ui } from './ui.js';
import { terrainH } from './terrain.js';
import { PRIZE_OF_WORLD } from './premios_data.js';
import { ENERGY } from './energy.js';
import { CAP_ACT } from './gear/capsula.js';

const svg = (inner, a, b) => `<svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><defs><linearGradient id="g${a}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>${inner}</svg>`;
const G = (a) => `url(#g${a})`;

export const PRIZES = [
  {
    id: 'brujula', world: 'campfire', emoji: '🧭', name: 'Brújula mágica', kind: 'manual', color: '#ffb347', stars: 'Camp Fire',
    desc: 'Señala el huevo secreto del mundo: durante 25 s una flecha te indica hacia dónde ir y a cuántos metros está.',
    how: 'USAR en la mochila · dura 25 s · recarga 40 s.',
    icon: svg(`<circle cx="24" cy="24" r="19" fill="#1c2430" stroke="${G('#ffb347')}" stroke-width="3.5"/><circle cx="24" cy="24" r="14" fill="none" stroke="#ffffff33" stroke-width="1"/><path d="M24 8 L29 24 L24 40 L19 24 Z" fill="#6c7a8c"/><path d="M24 8 L29 24 L19 24 Z" fill="#ff5a4a"/><circle cx="24" cy="24" r="2.4" fill="#fff"/>`, '#ffb347', '#ff7a2a'),
  },
  {
    id: 'cantimplora', world: 'ice', emoji: '💧', name: 'Cantimplora de energía', kind: 'manual', color: '#4fc3ff', stars: 'Glacier',
    desc: 'Cantimplora tecnológica: recarga el 100 % de tu barra de energía de golpe. No cura la vida.',
    how: 'USAR en la mochila · sacas la cantimplora y bebes · recarga 90 s · no se gasta si la energía ya está al máximo.',
    icon: svg(`<rect x="15" y="6" width="18" height="7" rx="2.5" fill="#8a5a2c"/><path d="M17 13 h14 l5 7 v18 a6 6 0 0 1 -6 6 H18 a6 6 0 0 1 -6 -6 V20 z" fill="${G('#4fc3ff')}" stroke="#d9f3ff" stroke-width="1.6"/><path d="M24 22 c4 5 6 8 6 11 a6 6 0 0 1 -12 0 c0 -3 2 -6 6 -11 z" fill="#fff" opacity=".85"/>`, '#4fc3ff', '#1f7ae0'),
  },
  {
    id: 'paracaidas', world: 'sandstorm', emoji: '🛸', name: 'Dron de exploración', kind: 'manual', color: '#7fd4ff', stars: 'Arena',
    desc: 'Dron con cámara, visión térmica y foco LED. Explora lugares inaccesibles, detecta personas, criaturas y objetos ocultos por su calor e ilumina zonas oscuras.',
    how: 'USAR en la mochila · despega y recorre el mapa solo 40 s · cualquier control te da el mando · E cambia de modo · recarga 60 s al acoplarse.',
    icon: svg(`<rect x="15" y="20" width="18" height="8" rx="3" fill="#2b2f36" stroke="#9fd8ff" stroke-width="1.4"/><circle cx="24" cy="27" r="3" fill="#7fd4ff"/><path d="M15 21 L6 14 M33 21 L42 14 M15 27 L6 34 M33 27 L42 34" stroke="#9aa7b8" stroke-width="2"/><ellipse cx="6" cy="13" rx="5" ry="1.6" fill="#9fd8ff"/><ellipse cx="42" cy="13" rx="5" ry="1.6" fill="#9fd8ff"/><ellipse cx="6" cy="35" rx="5" ry="1.6" fill="#9fd8ff"/><ellipse cx="42" cy="35" rx="5" ry="1.6" fill="#9fd8ff"/>`, '#7fd4ff', '#2b6fa0'),
  },
  {
    id: 'casco', world: 'hurricane', emoji: '⛑️', name: 'Casco de minero', kind: 'manual', color: '#ffc23a', stars: 'Hurricane',
    desc: 'Casco de exploración y minería: mientras lo llevas, nada de lo que cae sobre tu cabeza te hace daño. Con luz frontal.',
    how: 'USAR en la mochila · te lo pones 60 s · recarga 90 s.',
    icon: svg(`<path d="M7 30 a17 17 0 0 1 34 0 z" fill="${G('#ffc23a')}" stroke="#fff0b0" stroke-width="1.6"/><rect x="4" y="29" width="40" height="6" rx="3" fill="#e0901a"/><rect x="21" y="9" width="6" height="14" rx="2" fill="#fff5c4" opacity=".8"/><circle cx="24" cy="14" r="4" fill="#fffbe0"/><path d="M24 14 l9 -8 M24 14 l-9 -8" stroke="#fffbe055" stroke-width="2.4" stroke-linecap="round"/>`, '#ffc23a', '#e8761a'),
  },
  {
    id: 'gato', world: 'rockslide', emoji: '🦾', name: 'Brazos hidráulicos', kind: 'manual', color: '#e8801a', stars: 'Roca',
    desc: 'Dos brazos mecánicos de rescate: levantan y apartan rocas y troncos, cortan ramas y estructuras y retiran los escombros que atrapan a una persona o un animal.',
    how: 'USAR en la mochila · los brazos salen de la espalda 45 s · junto a un obstáculo o a alguien atrapado pulsa E · presión y calor limitados · recarga 60 s.',
    icon: svg(`<rect x="8" y="37" width="32" height="6" rx="2" fill="#4b5563"/><path d="M13 37 L24 24 L35 37 z" fill="${G('#9aa7b8')}" stroke="#e6edf6" stroke-width="1.4"/><rect x="21" y="11" width="6" height="14" fill="#c4cfdc"/><rect x="11" y="6" width="26" height="7" rx="2" fill="#ff7a2a"/><path d="M16 9.5 h16" stroke="#fff" stroke-width="1.2" stroke-dasharray="3 2"/>`, '#9aa7b8', '#566273'),
  },
  {
    id: 'traje', world: 'quake', emoji: '🧯', name: 'Traje ignífugo', kind: 'manual', color: '#ff6a3a', stars: 'Tierra',
    desc: 'Traje de grafito negro con detalles rojos y bandas reflectantes (guantes, botas, hombreras y peto). Resiste el fuego y la lava hasta 14 s; cada golpe de calor gasta parte de la resistencia térmica. Pensado para el Volcán.',
    how: 'USAR en la mochila · te lo pones 14 s (baja más rápido si te golpea el calor) · recarga 60 s.',
    icon: svg(`<path d="M16 6 h16 l8 8 -5 6 -4 -3 v26 H17 V17 l-4 3 -5 -6 z" fill="${G('#ff6a3a')}" stroke="#ffd9c4" stroke-width="1.4"/><path d="M20 6 q4 6 8 0" fill="#fff4" /><path d="M24 22 c5 5 6 9 3 12 c-1 -2 -2 -3 -3 -3 c0 2 -1 3 -3 4 c-3 -4 -1 -8 3 -13 z" fill="#ffe27a"/>`, '#ff6a3a', '#c8201a'),
  },
  {
    id: 'salvavidas', world: 'fire', emoji: '🛟', name: 'Salvavidas tecnológico', kind: 'manual', color: '#ff5a5a', stars: 'Volcán',
    desc: 'Chaleco naranja y blanco con flotador de autoinflado y luces de emergencia: 12 s flotando, nadas más rápido y las olas no te dañan. Con el flotador inflado puedes lanzar una boya con cuerda a alguien a menos de 16 m y recuperarla (2 lanzamientos por mundo). Pensado para el Tsunami.',
    how: 'USAR en la mochila · se infla 20 s · con alguien cerca pulsa E para lanzar la boya (2 por uso) · recarga 45 s.',
    icon: svg(`<circle cx="24" cy="24" r="18" fill="none" stroke="#fff" stroke-width="11"/><circle cx="24" cy="24" r="18" fill="none" stroke="#ff4a4a" stroke-width="11" stroke-dasharray="14.1 14.1"/><circle cx="24" cy="24" r="23" fill="none" stroke="#0004" stroke-width="1"/><circle cx="24" cy="24" r="12.4" fill="none" stroke="#0004" stroke-width="1"/>`, '#ff5a5a', '#c01a2a'),
  },
  {
    id: 'capsula', world: 'flood', emoji: '💠', name: 'Cápsula de resurrección', kind: 'manual', color: '#7affc8', stars: 'Tsunami',
    desc: 'Cápsula portátil de recuperación. Mientras está desplegada te revive con la mitad de la vida si caes. En la misión final de Apocalia, además, proyecta un panel holográfico y reanima a una persona perdida.',
    how: 'USAR en la mochila · 40 s desplegada · te reanima una vez si caes · en Apocalia, E reanima a alguien perdido (1 vez por misión) · recarga 120 s.',
    icon: svg(`<rect x="13" y="5" width="22" height="38" rx="11" fill="${G('#7affc8')}" opacity=".9" stroke="#d6fff0" stroke-width="1.8"/><path d="M24 14 v20 M14 24 h20" stroke="#fff" stroke-width="4" stroke-linecap="round"/><ellipse cx="19" cy="14" rx="2.4" ry="5" fill="#fff" opacity=".55"/>`, '#7affc8', '#1aa88a'),
  },
];
export { PRIZE_OF_WORLD };
const BY_ID = Object.fromEntries(PRIZES.map((p) => [p.id, p]));
export const prizeOf = (id) => BY_ID[id] || null;

const FIRE_RE = /🔥|🌋|lava|llama|fuego|quem|ceniz/i;
const NOT_FIRE_RE = /grieta/i; // la grieta del terremoto no es fuego
/* TIEMPOS de cada premio (s): `dur` = lo que dura en uso · `cd` = recarga, que empieza al TERMINAR el uso. Equilibrados según su utilidad:
   la brújula es barata y de información; el traje y la cápsula protegen de verdad, así que recargan despacio; el dron dura más por ser exploración. */
export const TIMES = {
  brujula: { dur: 25, cd: 40 }, cantimplora: { dur: 3, cd: 90 }, paracaidas: { dur: 40, cd: 60 }, casco: { dur: 60, cd: 90 },
  gato: { dur: 45, cd: 60 }, traje: { dur: 14, cd: 60 }, salvavidas: { dur: 20, cd: 45 }, capsula: { dur: 40, cd: 120 },
};
const DUR = Object.fromEntries(Object.entries(TIMES).map(([k, v]) => [k, v.dur]));
const CD = Object.fromEntries(Object.entries(TIMES).map(([k, v]) => [k, v.cd]));
const VOLCAN = { dur: 20, cd: 40 }; // traje ignífugo dentro del Volcán
const TRAJE_HIT = 2.2;   // segundos de resistencia térmica que se pierden cada vez que el fuego o la lava golpean al traje

export class Premios {
  constructor(g) {
    this.g = g;
    // el juego se vuelve a crear al cargar cada mundo: el panel de la mochila (HTML) es único y debe usar siempre la partida actual
    const prev = Premios.current;
    Premios.current = this;
    if (prev) { this.box = prev.box; this.tabs = prev.tabs; this.bag = prev.bag; this._bound = prev._bound; this.panelOn = prev.panelOn; this._hud = prev._hud; }
    this.reset(null);
  }
  /* una partida nueva en un mundo: se recargan los usos (los premios conseguidos no se tocan) */
  reset(level) {
    this.level = level;
    this.used = {};
    // t = segundos de uso que quedan · cd = segundos de recarga que quedan. Una misión nueva (o reiniciada) empieza con todo guardado y disponible.
    this.t = Object.fromEntries(Object.keys(TIMES).map((k) => [k, 0]));
    this.cd = Object.fromEntries(Object.keys(TIMES).map((k) => [k, 0]));
    this._drink = 0; this._capsLeft = 1; this.healing = null;
    this.cap = { open: 0, shown: 0 };
    if (this.g.boya) this.g.boya.reset();
    if (this.g.dron) this.g.dron.reset();
    if (this.g.brazos) this.g.brazos.reset();
    if (this.g.equipo) this.g.equipo.clear();
    this.hud(false);
    clearTimeout(this._tipT);
    if (level && Save.prizes.length) this._tipT = setTimeout(() => this.startTip(), 14000);
  }
  // al empezar cada mundo, un recordatorio breve de los premios que ya tienes y cómo se usan
  startTip() {
    if (this.g.state !== 'playing' || this.g.ended) return;
    const own = PRIZES.filter((p) => this.has(p.id));
    if (!own.length) return;
    ui.banner('find', `🏆 Premios: ${own.map((p) => p.emoji).join(' ')}`, 'Abre la mochila 🎒 (B) → Premios y pulsa USAR cuando lo necesites');
  }
  has(id) { return Save.hasPrize(id); }

  puesto(id) { return this.t[id] > 0; }
  // en el Volcán el traje ignífugo protege 20 s y recarga 40 s (en el resto de mundos no cambia)
  volcan(id) { return id === 'traje' && !!(this.g.world && this.g.world.sc && this.g.world.sc.cenizara); }
  dur(id) { return this.volcan(id) ? VOLCAN.dur : DUR[id]; }
  cdur(id) { return this.volcan(id) ? VOLCAN.cd : CD[id]; }

  /* ---------- estado que se enseña en el panel ---------- */
  stateOf(id) {
    if (!this.has(id)) return { k: 'locked', txt: 'Bloqueado' };
    if (this.isActive(id)) return { k: 'active', txt: id === 'paracaidas' ? `En vuelo · ${Math.ceil(this.t[id])} s` : `En uso · ${Math.ceil(this.t[id])} s` };
    if (this.cd[id] > 0) return { k: 'wait', txt: `Recarga · ${Math.ceil(this.cd[id])} s` };
    return { k: 'ready', txt: 'Disponible' };
  }
  isActive(id) { return id === 'paracaidas' ? !!(this.g.dron && this.g.dron.active) : this.puesto(id); }
  /* fin del uso (por tiempo, por agotarse o por daño): el accesorio se retira y EMPIEZA la recarga */
  endUse(id) {
    if (this.cd[id] > 0 && this.t[id] <= 0 && !this.isActive(id)) return;
    this.t[id] = 0;
    this.cd[id] = this.cdur(id);
    if (id === 'capsula') this.cap.open = 0;
    if (this.g.equipo) this.g.equipo.retire(id);
  }
  stopEarly(id, msg) { if (msg) ui.banner('find', (PRIZES.find((p) => p.id === id) || {}).emoji || '🏆', msg); this.endUse(id); }

  /* ---------- manuales (botón USAR de la mochila) ---------- */
  useManual(id) {
    const g = this.g;
    if (g.ended || g.state === 'ending' || g.state === 'done') return { ok: false, msg: 'La misión ya ha terminado' };
    if (g.state === 'idle') return { ok: false, msg: 'Empieza una misión para usarlo' };
    if (!this.has(id)) return { ok: false, msg: 'Aún no lo has conseguido' };
    const st = this.stateOf(id);
    if (st.k === 'active') return { ok: false, msg: 'Ya está en uso' };
    if (st.k === 'wait') return { ok: false, msg: st.txt };
    const p = g.player;
    if (g.player.scripted || g.player.locked) return { ok: false, msg: 'Ahora no se puede usar' };
    const start = (extra = {}) => { this.t[id] = this.dur(id); this.cd[id] = 0; if (g.equipo) g.equipo.deploy(id); return { ok: true, ...extra }; };
    if (id === 'brujula') {
      if (!this.target()) return { ok: false, msg: 'No queda nada que señalar en este mundo' };
      if (g.equipo) g.equipo.activate('brujula');
      ui.banner('good', '🧭 Brújula mágica', `Un holograma señala el huevo secreto · ${DUR.brujula} s`);
      audio.found();
      return start();
    }
    if (id === 'cantimplora') {
      // recupera el 100 % de la barra de energía (no cura vida); nunca con la energía llena
      const en = g.energy;
      if (!en || en.v >= ENERGY.max - 0.01) return { ok: false, msg: 'Tu energía ya está al máximo' };
      this._drink = 1;                                      // la energía sube a mitad de la animación de beber (update)
      if (g.equipo) g.equipo.activate('cantimplora');
      return start({ closeBag: true });
    }
    if (id === 'paracaidas') {
      const r = g.dron.launch();
      if (!r.ok) return r;
      this.t.paracaidas = DUR.paracaidas; if (g.equipo) g.equipo.deploy(id);
      return r;
    }
    if (id === 'casco') {
      if (g.equipo) g.equipo.activate('casco');
      ui.banner('good', '⛑️ Casco minero', `Te proteges de lo que cae ${DUR.casco} s`);
      audio.tone(440, 0.1, 'triangle', 0.1);
      return start({ closeBag: true });
    }
    if (id === 'gato') {
      ui.banner('good', '🦾 Brazos hidráulicos', `Listos ${DUR.gato} s · acércate a un obstáculo o a alguien atrapado y pulsa E`);
      audio.tone(220, 0.12, 'square', 0.08);
      return start({ closeBag: true });
    }
    if (id === 'traje') {
      for (let i = 0; i < 30; i++) g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 1.4, p.pos.y + Math.random() * p.H, p.pos.z + (Math.random() - 0.5) * 1.4, 0xffb060, 2.8);
      ui.banner('good', '🧯 Traje ignífugo', this.volcan(id) ? `${VOLCAN.dur} s contra llamas y calor extremo · la lava sigue quemando` : `Inmune al fuego y a la lava hasta ${DUR.traje} s (baja más rápido si te golpea el calor)`);
      audio.power('surf');
      return start({ closeBag: true });
    }
    if (id === 'salvavidas') {
      if (g.boya) g.boya.throws = 2;
      ui.banner('good', '🛟 ¡Salvavidas inflado!', `Flotas y nadas más rápido ${DUR.salvavidas} s · las olas no te dañan · E cerca de alguien lanza la boya`);
      audio.splash();
      return start({ closeBag: true });
    }
    if (id === 'capsula') {
      this._capsLeft = 1;
      this.cap.open = 0;
      ui.banner('good', '💠 Cápsula desplegada', `Te reanima si caes (${DUR.capsula} s) · en Apocalia, E reanima a alguien perdido`);
      audio.tone(520, 0.12, 'sine', 0.07);
      return start({ closeBag: true });
    }
    return { ok: false, msg: 'Este premio no se usa a mano' };
  }

  egg() { const rt = this.g.levelRt; return rt ? rt.items.find((it) => it.kind === 'medal' && !it.taken && !it.decor) : null; }
  // la brújula funciona en todos los mundos: señala el huevo secreto y, si ya lo tienes, a quien aún espera rescate
  target() {
    const egg = this.egg();
    if (egg) return { x: egg.x, z: egg.z, label: '🥚 Huevo secreto' };
    const p = this.g.player.pos;
    let best = null, bd = 1e9;
    for (const v of this.g.victims) {
      if (v.state !== 'waiting') continue;
      const d = Math.hypot(v.wpos.x - p.x, v.wpos.z - p.z);
      if (d < bd) { bd = d; best = v; }
    }
    return best ? { x: best.wpos.x, z: best.wpos.z, label: '🆘 Rescate más cercano' } : null;
  }

  /* ---------- contextuales (tecla E / botón de interacción) ---------- */
  nearTrapped() {
    const g = this.g;
    if (!(this.t.gato > 0) || g.state !== 'playing') return null;
    const { v, d } = g.nearestRescuable();
    return v && d < 3.6 && g.isBlocked(v) ? v : null;
  }
  nearObstacle() { return this.t.gato > 0 && this.g.state === 'playing' && !this.g.brazos.busy ? this.g.brazos.nearestObstacle() : null; }
  canThrowBuoy() { return this.t.salvavidas > 0 && this.g.boya.canThrow() && !!this.g.boya.target(); }
  /* cápsula en la misión final: personas perdidas (no animales) que aún se pueden reanimar */
  /* APOCALIA: quien está en rojo (en peligro) necesita que la cápsula lo sane antes de poder rescatarlo. Sin la cápsula conseguida no se exige */
  needsHeal(v) { return !!(v && v.state === 'waiting' && !v.hidden && v.urgent && !v.healed && this.level && this.level.id === 'extreme' && this.has('capsula')); }
  nearWounded() {
    const p = this.g.player.pos;
    let best = null, bd = 3.6;
    for (const v of this.g.victims) { if (!this.needsHeal(v)) continue; const d = Math.hypot(v.wpos.x - p.x, v.wpos.z - p.z); if (d < bd && Math.abs(v.wpos.y - p.y) < 4) { bd = d; best = v; } }
    return best;
  }
  startHeal(v) {
    if (this.healing) return true;
    if (!(this.t.capsula > 0)) { ui.banner('find', '💠 Está herido', 'Despliega la Cápsula desde la mochila y pulsa E'); return true; }
    this.healing = { v, t: 0 };
    const p = this.g.player;
    p.facing = Math.atan2(v.wpos.x - p.pos.x, v.wpos.z - p.pos.z);
    if (this.g.equipo) this.g.equipo.pulse.capsula = 1.8;   // la cápsula hace su secuencia de activación
    audio.tone(520, 0.12, 'sine', 0.07);
    return true;
  }
  updateHeal(dt) {
    const h = this.healing;
    if (!h) return;
    const g = this.g, p = g.player, v = h.v;
    if (v.state !== 'waiting' || p.hurtAnim > 0 || Math.hypot(v.wpos.x - p.pos.x, v.wpos.z - p.pos.z) > 4.5) { this.healing = null; ui.banner('find', '💠 Sanación interrumpida', 'Acércate y vuelve a intentarlo'); return; }
    h.t += dt;
    const a = p.pos.clone(); a.y += p.H * 0.55;
    const b = v.wpos.clone(); b.y += (v.height || 1) * 0.5;
    h.beam = (h.beam || 0) - dt;
    if (h.beam <= 0) { h.beam = 0.22; g.vfx2.beam(a, b, { r: 0.05, color: 0x9a7bff, opacity: 0.8, life: 0.25 }); }
    for (let i = 0; i < 3; i++) g.fx.sparkle(v.wpos.x + (Math.random() - 0.5) * 0.9, v.wpos.y + Math.random() * (v.height || 1.4), v.wpos.z + (Math.random() - 0.5) * 0.9, i % 2 ? 0x7affc8 : 0x9ad8ff, 2.2);
    if (h.t < CAP_ACT) return;
    v.healed = true; v.urgent = false; this.healing = null;
    ui.banner('good', '💠 ¡Sanado!', `${v.info.label} se ha recuperado. Ahora puedes rescatarlo`);
    audio.success();
  }
  lostPeople() { return this.g.victims.filter((v) => !v.info.animal && v.state === 'lost'); }
  canRevivePerson() { return this.t.capsula > 0 && this.g.state === 'playing' && !this.g.ended && this.level && this.level.id === 'extreme' && !this.used.capsulaGente && this.lostPeople().length > 0; }
  revivePerson() {
    const g = this.g, p = g.player, list = this.lostPeople();
    if (!list.length) return false;
    if (!(this.cap.open > 0)) {                                   // 1.º E: abre el panel holográfico con la lista
      this.cap.open = 6; this.cap.names = list.slice(-3).reverse().map((v) => v.info.label);
      ui.banner('good', '💠 Cápsula desplegada', `Perdidos: ${this.cap.names.join(', ')} · pulsa E de nuevo para reanimar a ${this.cap.names[0]}`);
      audio.tone(520, 0.12, 'sine', 0.07);
      return true;
    }
    const v = list[list.length - 1];                              // 2.º E: reanima al último perdido
    this.used.capsulaGente = true; this.cap.open = 0; if (this.g.equipo) this.g.equipo.pulse.capsula = 1.5;
    const f = p.facing, x = p.pos.x + Math.sin(f) * 2.2, z = p.pos.z + Math.cos(f) * 2.2;
    v.state = 'waiting';                                          // vuelve a ser rescatable junto al héroe (zona segura: terreno firme delante de él)
    v.wpos.set(x, terrainH(x, z), z);
    if (v.root) { v.root.position.copy(v.wpos); v.root.visible = true; }
    if (v.marker) v.marker.visible = true;
    for (let i = 0; i < 46; i++) g.fx.sparkle(x + (Math.random() - 0.5) * 1.2, v.wpos.y + Math.random() * 1.8, z + (Math.random() - 0.5) * 1.2, i % 2 ? 0x7affc8 : 0xffffff, 3);
    ui.banner('good', '💠 ¡Reanimado!', `${v.info.label} vuelve a la vida junto a ti. ¡Llévalo al refugio!`);
    audio.found();
    g.evaluate();
    return true;
  }
  /* devuelve el texto del aviso (o null) */
  prompt(KEY) {
    if (this.g.brazos.busy && this.has('gato')) return null;
    if (this.nearTrapped()) return `${KEY('E', '🦾')} Brazos hidráulicos · liberar`;
    const herido = this.nearWounded();
    if (herido && !this.g.isBlocked(herido)) return this.healing ? '💠 Sanando…' : this.t.capsula > 0 ? `${KEY('E', '💠')} Sanar con la cápsula` : '🚑 Herido · despliega la 💠 Cápsula';
    const gp = this.g.chaleco && this.g.chaleco.prompt(KEY);
    if (gp) return gp;
    const ob = this.nearObstacle();
    if (ob) return `${KEY('E', '🦾')} Brazos hidráulicos · ${this.g.brazos.kindOf(ob) === 'cut' ? 'cortar' : 'levantar'}`;
    if (this.canRevivePerson()) return `${KEY('E', '💠')} ${this.cap.open > 0 ? 'Confirmar: reanimar' : 'Cápsula · reanimar a un perdido'}`;
    if (this.canThrowBuoy()) return `${KEY('E', '🛟')} Lanzar la boya de rescate (${this.g.boya.throws})`;
    return null;
  }
  /* E: devuelve true si ha gastado la pulsación */
  interact() {
    const g = this.g;
    const v = this.nearTrapped();
    if (v && g.brazos.start(v)) return true;
    const herido = this.nearWounded();
    if (herido && !g.isBlocked(herido)) return this.startHeal(herido);
    if (g.chaleco && g.chaleco.tryStart()) return true;
    const ob = this.nearObstacle();
    if (ob && g.brazos.start(null)) return true;
    if (this.canRevivePerson() && this.revivePerson()) return true;
    if (this.canThrowBuoy()) { const v = this.g.boya.target(); if (v && this.g.boya.throwAt(v)) return true; }
    return false;
  }

  /* ---------- daño: devuelve true si el premio lo anula ---------- */
  intercept(n, { dot = false, label = '', fire = false, lava = false } = {}) {
    const g = this.g;
    // Volcán: la lava no la para el traje; las llamas y el calor sí, sin recortar sus 20 s
    if (this.volcan('traje')) {
      if (lava || label.includes('Pisas la lava')) return false;
      if (this.t.traje > 0 && (fire || (FIRE_RE.test(label) && !NOT_FIRE_RE.test(label)))) { this._trajeHit = 0.5; return true; }
    }
    if (this.t.traje > 0 && (fire || (FIRE_RE.test(label) && !NOT_FIRE_RE.test(label)))) {
      this.t.traje = Math.max(0, this.t.traje - (dot ? TRAJE_HIT * 0.25 : TRAJE_HIT));   // expuesto al calor, la resistencia térmica baja más deprisa
      this._trajeHit = 0.5;
      if (this.t.traje <= 0) { ui.banner('find', '🧯 Traje agotado', 'La resistencia térmica se ha terminado'); this.endUse('traje'); }
      return true;
    }
    if (this.t.salvavidas > 0 && !dot && label.includes('🌊')) return true;
    return false;
  }
  /* casco minero: mientras está puesto, lo que cae sobre la cabeza hace 0 de daño (no se desgasta: dura todo su tiempo). Devuelve el daño final */
  mitigate(n, { dot = false, kind = '' } = {}) {
    if (dot || kind !== 'caida' || !(this.t.casco > 0)) return n;
    const g = this.g, p = g.player;
    const now = performance.now();
    if (now - (this._capHit || 0) > 500) {   // destello y golpe metálico (una vez por impacto, aunque la roca siga encima)
      this._capHit = now;
      for (let i = 0; i < 16; i++) g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 0.5, p.pos.y + p.H, p.pos.z + (Math.random() - 0.5) * 0.5, 0xffd24a, 3);
      if (g.equipo) g.equipo.activate('casco');
      audio.tone(520, 0.1, 'triangle', 0.1);
      ui.banner('good', '⛑️ ¡El casco te protege!', 'Sin daño');
    }
    return 0;
  }
  /* cápsula: devuelve true si ha revivido (el llamador cancela la derrota) */
  tryRevive(reviveFn) {
    if (!(this.t.capsula > 0) || !(this._capsLeft > 0)) return false;
    this._capsLeft = 0;
    reviveFn();
    if (this.g.equipo) this.g.equipo.pulse.capsula = 1.8;
    const g = this.g, p = g.player;
    g.hpDirty = true; g.saveHp(true);
    for (let i = 0; i < 50; i++) g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 1.6, p.pos.y + Math.random() * p.H, p.pos.z + (Math.random() - 0.5) * 1.6, i % 2 ? 0x7affc8 : 0xffffff, 3);
    ui.banner('good', '💠 ¡Cápsula de resurrección!', 'Vuelves con la mitad de la vida');
    this.endUse('capsula');
    audio.found();
    return true;
  }

  /* se agotó el tiempo de uso: avisa, retira el accesorio y empieza la recarga */
  finish(id) {
    const name = (PRIZES.find((p) => p.id === id) || {}).name || id;
    if (id !== 'cantimplora') ui.banner('find', (PRIZES.find((p) => p.id === id) || {}).emoji || '🏆', `${name}: tiempo agotado · recarga ${this.cdur(id)} s`);
    this.endUse(id);
  }

  /* ---------- por fotograma ---------- */
  update(dt) {
    const g = this.g, p = g.player;
    if (g.state === 'playing') {
      for (const k of Object.keys(TIMES)) {
        if (k === 'paracaidas') { // el dron lleva su propio ciclo (despegue, recorrido y acoplado): la recarga empieza al acoplarse
          if (g.dron.active) this.t[k] = Math.max(0, this.t[k] - dt);
          else if (this.cd[k] > 0) this.cd[k] = Math.max(0, this.cd[k] - dt);
          continue;
        }
        if (k === 'gato' && this.t[k] > 0 && g.brazos.busy && this.t[k] - dt <= 0) { this.t[k] = 0.01; continue; } // no se retiran a mitad de una maniobra
        if (this.t[k] > 0) { this.t[k] = Math.max(0, this.t[k] - dt); if (this.t[k] <= 0) this.finish(k); }
        else if (this.cd[k] > 0) this.cd[k] = Math.max(0, this.cd[k] - dt);
      }
      if (this._drink > 0 && ((g.equipo && g.equipo.drunk) || this.t.cantimplora < 0.1)) {   // la energía entra justo cuando bebe (una sola vez)
        this._drink = 0;
        const en = g.energy, before = en.v;
        en.gain(ENERGY.max);
        for (let i = 0; i < 26; i++) g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 1.2, p.pos.y + Math.random() * p.H, p.pos.z + (Math.random() - 0.5) * 1.2, 0x35f0e0, 2.6);
        ui.banner('good', '💧 Cantimplora de energía', `Energía al 100 % (+${Math.round(ENERGY.max - before)})`);
        audio.splash();
      }
    }
    if (g.state === 'playing') this.updateHeal(dt); else this.healing = null;
    this.gauges();
    if (g.state !== 'playing') { this.hud(false); return; }

    // 🧭 brújula: flecha con rumbo y distancia al huevo
    if (this.t.brujula > 0) {
      const egg = this.target();
      if (!egg) { this.endUse('brujula'); this.hud(false); }
      else {
        const dx = egg.x - p.pos.x, dz = egg.z - p.pos.z, d = Math.hypot(dx, dz);
        const yaw = g.chase ? g.chase.yaw : 0;
        // norte = -Z (arriba del minimapa); la cámara mira hacia (-sin yaw, -cos yaw), así que el rumbo de la cámara es -yaw
        const rel = Math.atan2(dx, -dz) + yaw;
        this.hud(true, rel, d, egg.label, yaw);
      }
    } else this.hud(false);

    // 🧯 traje y 🛟 salvavidas
    if (this._trajeHit > 0) this._trajeHit -= dt;
    if (this.cap && this.cap.open > 0) this.cap.open = Math.max(0, this.cap.open - dt);
    if (g.equipo && g.equipo.pulse.capsula > 0) g.equipo.pulse.capsula = Math.max(0, g.equipo.pulse.capsula - dt);
    if (this.t.traje > 0 && Math.random() < dt * 14) g.fx.ember(p.pos.x + (Math.random() - 0.5), p.pos.y + Math.random() * p.H, p.pos.z + (Math.random() - 0.5), 0.6);
    p.prizeMul = this.t.salvavidas > 0 && p.swimming ? 1.45 : 1;
    if (this.t.salvavidas > 0 && Math.random() < dt * 10) g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 1.5, p.pos.y + 0.3, p.pos.z + (Math.random() - 0.5) * 1.5, 0xff6a6a, 2);

    // el panel abierto se mantiene al día
    if (ui.bagIsOpen && this.panelOn) { this._rt = (this._rt || 0) + dt; if (this._rt > 0.25) { this._rt = 0; this.refresh(); } }
  }

  /* indicadores discretos de los premios con uso limitado (esquina inferior izquierda; solo aparecen cuando importan) */
  gauges() {
    const list = [];
    const COL = { brujula: '#ffb347', cantimplora: '#35f0e0', paracaidas: '#7fd4ff', casco: '#ffc23a', gato: '#e8a020', traje: '#ff9a3a', salvavidas: '#ff7a3a', capsula: '#7affc8' };
    const ICON = Object.fromEntries(PRIZES.map((p) => [p.id, p.emoji]));
    for (const id of Object.keys(TIMES)) {
      if (!this.has(id)) continue;
      if (this.isActive(id)) {
        let f = this.t[id] / this.dur(id), c = COL[id], txt = `${Math.ceil(this.t[id])} s`;
        if (id === 'gato') { const br = this.g.brazos; const hot = br.lock > 0 || br.heat > 70; txt = br.lock > 0 ? 'enfriando' : hot ? 'calor' : `presión ${Math.round(br.p)}`; f = hot ? Math.min(1, br.heat / 100) : br.p / 100; if (hot) c = '#ff5a2a'; }
        if (id === 'traje' && this.t.traje < 4) c = '#ff4a2a';
        if (id === 'salvavidas') txt = `${Math.ceil(this.t[id])} s · ${this.g.boya.throws} 🛟`;
        list.push({ id, icon: ICON[id], f, c, txt });
      } else if (this.cd[id] > 0) list.push({ id: id + 'c', icon: ICON[id], f: 1 - this.cd[id] / this.cdur(id), c: '#7b8594', txt: `recarga ${Math.ceil(this.cd[id])} s` });
    }
    const host = document.getElementById('hud');
    let el = this._gauges;
    if (!el) { if (!list.length || !host) return; el = this._gauges = document.createElement('div'); el.className = 'prem-gauges'; host.appendChild(el); }
    el.style.display = list.length && this.g.state === 'playing' ? 'flex' : 'none';
    const key = list.map((x) => x.id + Math.round(x.f * 50) + x.txt).join('|');
    if (key === this._gk) return;
    this._gk = key;
    el.innerHTML = list.map((x) => `<div class="pg" style="--c:${x.c}"><span class="pg-i">${x.icon}</span><span class="pg-b"><i style="width:${Math.round(x.f * 100)}%"></i></span><span class="pg-t">${x.txt}</span></div>`).join('');
  }

  /* brújula visual: esfera con aro, puntos cardinales que giran con la cámara (N = arriba del minimapa), aguja hacia el objetivo y distancia en metros */
  hud(on, rel = 0, d = 0, label = '🥚 Huevo secreto', yaw = 0) {
    let el = this._hud;
    if (!el) {
      if (!on) return;
      const host = document.getElementById('hud');
      if (!host) return;
      el = this._hud = document.createElement('div');
      el.id = 'prem-hud'; el.className = 'prem-hud';
      el.innerHTML = '<div class="pc-dial"><div class="pc-ticks"></div><div class="pc-rose"><i class="n">N</i><i class="e">E</i><i class="s">S</i><i class="o">O</i></div>'
        + '<div class="pc-needle"><svg viewBox="-20 -60 40 120"><path d="M0 -56 L9 0 L0 -8 L-9 0 Z" fill="#ffd36a" stroke="#fff4c8" stroke-width="1.4"/><path d="M0 56 L7 0 L0 8 L-7 0 Z" fill="#3a4658" stroke="#9fb4d0" stroke-width="1"/></svg></div><div class="pc-hub"></div></div>'
        + '<div class="pc-info"><b class="pc-d"></b><span class="pc-l"></span></div>';
      host.appendChild(el);
      this._pcRose = el.querySelector('.pc-rose'); this._pcNeedle = el.querySelector('.pc-needle'); this._pcD = el.querySelector('.pc-d'); this._pcL = el.querySelector('.pc-l');
    }
    el.classList.toggle('show', !!on);
    if (!on) return;
    this._pcRose.style.transform = `rotate(${yaw}rad)`;
    this._pcNeedle.style.transform = `rotate(${rel}rad)`;
    this._pcD.textContent = `${Math.round(d)} m`;
    this._pcL.textContent = label;
  }

  /* ---------- panel de la mochila ---------- */
  bindPanel() {
    const bag = document.getElementById('bag');
    if (!bag || this._bound) return;
    this._bound = true;
    const head = bag.querySelector('.bag-head');
    const tabs = document.createElement('div');
    tabs.className = 'bag-tabs';
    tabs.innerHTML = '<button type="button" data-tab="items" class="on">❤ Botiquín</button><button type="button" data-tab="prizes">🏆 Premios <b id="prize-n"></b></button>';
    head.after(tabs);
    const box = document.createElement('div');
    box.id = 'prize-list'; box.className = 'prize-list';
    box.style.display = 'none';
    bag.insertBefore(box, bag.querySelector('.bag-foot'));
    tabs.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('button[data-tab]');
      if (!b) return;
      e.preventDefault(); e.stopPropagation();
      Premios.current.showTab(b.dataset.tab);
    });
    box.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('button[data-use]');
      if (!b) return;
      e.preventDefault(); e.stopPropagation();
      const cur = Premios.current;
      const r = cur.useManual(b.dataset.use);
      if (!r.ok && r.msg) ui.bagMsg(r.msg);
      if (r.ok && r.closeBag) { ui.bagOpen(false); if (cur.g.input && cur.g.input.requestLock) cur.g.input.requestLock(); }
      cur.refresh();
    });
    this.box = box; this.tabs = tabs; this.bag = bag;
    this.refresh();
  }
  showTab(t) {
    this.panelOn = t === 'prizes';
    this.tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    for (const sel of ['.bag-hp', '#bag-list', '.bag-weapon']) { const e = this.bag.querySelector(sel); if (e) e.style.display = this.panelOn ? 'none' : ''; }
    this.box.style.display = this.panelOn ? '' : 'none';
    const foot = this.bag.querySelector('.bag-foot');
    if (foot) foot.textContent = this.panelOn ? 'Los premios se conservan siempre · tú decides cuándo usarlos · cada uno tiene su duración y su recarga' : 'Toca un objeto para usarlo · se guardan solos al recogerlos';
    this.refresh();
  }
  refresh() {
    if (!this.box) return;
    const n = PRIZES.filter((p) => this.has(p.id)).length;
    const cnt = document.getElementById('prize-n'); if (cnt) cnt.textContent = `${n}/${PRIZES.length}`;
    if (!this.panelOn) return;
    const KIND = { pasivo: 'PASIVO', contextual: 'CONTEXTUAL', manual: 'MANUAL' };
    const rows = PRIZES.map((p) => {
      const st = this.stateOf(p.id), lock = st.k === 'locked';
      const use = !lock && p.kind === 'manual' ? `<button type="button" class="pz-use${st.k === 'ready' ? '' : ' off'}" data-use="${p.id}">${st.k === 'active' ? 'EN USO' : st.k === 'wait' ? 'RECARGA' : 'USAR'}</button>` : '';
      return `<div class="pz ${st.k}" style="--pc:${p.color}">
        <div class="pz-ic">${lock ? '<span class="pz-lock">🔒</span>' : p.icon}</div>
        <div class="pz-tx"><div class="pz-nm">${lock ? '???' : p.name}<i>${KIND[p.kind]}</i></div>
          <div class="pz-ds">${lock ? `Completa ${p.stars} para conseguirlo` : this.volcan(p.id) ? 'Traje de grafito negro con detalles rojos y bandas reflectantes. Protege de las llamas y del calor extremo y permite cruzar los puentes calientes y subir al volcán. No protege de la lava.' : p.desc}</div>
          <div class="pz-hw">${lock ? '' : this.volcan(p.id) ? `USAR en la mochila · ${VOLCAN.dur} s contra llamas y calor (no contra la lava) · recarga ${VOLCAN.cd} s.` : p.how}</div></div>
        <div class="pz-st"><span class="pz-badge">${st.txt}</span>${use}</div></div>`;
    });
    const voya = Save.completed >= 9 || Save.bossDefeated('leviatan');
    rows.push(`<div class="pz quest ${voya ? 'ready' : 'locked'}"><div class="pz-ic"><span class="pz-lock">${voya ? '💜' : '🔒'}</span></div><div class="pz-tx"><div class="pz-nm">Rescatar a Voya<i>MISIÓN</i></div><div class="pz-ds">Objetivo final de Apocalia. No es un objeto: es la meta de la historia.</div></div><div class="pz-st"><span class="pz-badge">${voya ? 'Cumplida' : 'Pendiente'}</span></div></div>`);
    this.box.innerHTML = rows.join('');
  }
}
Premios.current = null;
