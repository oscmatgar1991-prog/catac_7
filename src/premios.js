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

const svg = (inner, a, b) => `<svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><defs><linearGradient id="g${a}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>${inner}</svg>`;
const G = (a) => `url(#g${a})`;

export const PRIZES = [
  {
    id: 'brujula', world: 'campfire', emoji: '🧭', name: 'Brújula mágica', kind: 'manual', color: '#ffb347', stars: 'Camp Fire',
    desc: 'Señala el huevo secreto del mundo: durante 25 s una flecha te indica hacia dónde ir y a cuántos metros está.',
    how: 'Manual · pulsa USAR en la mochila (recarga 40 s).',
    icon: svg(`<circle cx="24" cy="24" r="19" fill="#1c2430" stroke="${G('#ffb347')}" stroke-width="3.5"/><circle cx="24" cy="24" r="14" fill="none" stroke="#ffffff33" stroke-width="1"/><path d="M24 8 L29 24 L24 40 L19 24 Z" fill="#6c7a8c"/><path d="M24 8 L29 24 L19 24 Z" fill="#ff5a4a"/><circle cx="24" cy="24" r="2.4" fill="#fff"/>`, '#ffb347', '#ff7a2a'),
  },
  {
    id: 'cantimplora', world: 'ice', emoji: '💧', name: 'Cantimplora de energía', kind: 'manual', color: '#4fc3ff', stars: 'Glacier',
    desc: 'Cantimplora tecnológica: recarga el 100 % de tu barra de energía de golpe. No cura la vida.',
    how: 'Manual · pulsa USAR en la mochila (1 carga por mundo · no se gasta si la energía ya está al máximo).',
    icon: svg(`<rect x="15" y="6" width="18" height="7" rx="2.5" fill="#8a5a2c"/><path d="M17 13 h14 l5 7 v18 a6 6 0 0 1 -6 6 H18 a6 6 0 0 1 -6 -6 V20 z" fill="${G('#4fc3ff')}" stroke="#d9f3ff" stroke-width="1.6"/><path d="M24 22 c4 5 6 8 6 11 a6 6 0 0 1 -12 0 c0 -3 2 -6 6 -11 z" fill="#fff" opacity=".85"/>`, '#4fc3ff', '#1f7ae0'),
  },
  {
    id: 'paracaidas', world: 'sandstorm', emoji: '🛸', name: 'Dron de exploración', kind: 'manual', color: '#7fd4ff', stars: 'Arena',
    desc: 'Dron con cámara, visión térmica y foco LED. Explora lugares inaccesibles, detecta personas, criaturas y objetos ocultos por su calor e ilumina zonas oscuras.',
    how: 'Manual · USAR despliega el dron · E cambia de modo (cámara, térmica, foco, regresar) · batería limitada (60 s), se recarga acoplado.',
    icon: svg(`<rect x="15" y="20" width="18" height="8" rx="3" fill="#2b2f36" stroke="#9fd8ff" stroke-width="1.4"/><circle cx="24" cy="27" r="3" fill="#7fd4ff"/><path d="M15 21 L6 14 M33 21 L42 14 M15 27 L6 34 M33 27 L42 34" stroke="#9aa7b8" stroke-width="2"/><ellipse cx="6" cy="13" rx="5" ry="1.6" fill="#9fd8ff"/><ellipse cx="42" cy="13" rx="5" ry="1.6" fill="#9fd8ff"/><ellipse cx="6" cy="35" rx="5" ry="1.6" fill="#9fd8ff"/><ellipse cx="42" cy="35" rx="5" ry="1.6" fill="#9fd8ff"/>`, '#7fd4ff', '#2b6fa0'),
  },
  {
    id: 'casco', world: 'hurricane', emoji: '⛑️', name: 'Casco de minero', kind: 'pasivo', color: '#ffc23a', stars: 'Hurricane',
    desc: 'Casco reforzado: reduce un 70 % el daño de escombros, rocas y objetos que caen. Tiene resistencia limitada.',
    how: 'Pasivo · se activa solo; si se agota deja de proteger y se repara tras 40 s (resistencia completa en cada mundo).',
    icon: svg(`<path d="M7 30 a17 17 0 0 1 34 0 z" fill="${G('#ffc23a')}" stroke="#fff0b0" stroke-width="1.6"/><rect x="4" y="29" width="40" height="6" rx="3" fill="#e0901a"/><rect x="21" y="9" width="6" height="14" rx="2" fill="#fff5c4" opacity=".8"/><circle cx="24" cy="14" r="4" fill="#fffbe0"/><path d="M24 14 l9 -8 M24 14 l-9 -8" stroke="#fffbe055" stroke-width="2.4" stroke-linecap="round"/>`, '#ffc23a', '#e8761a'),
  },
  {
    id: 'gato', world: 'rockslide', emoji: '🦾', name: 'Brazos hidráulicos', kind: 'contextual', color: '#e8801a', stars: 'Roca',
    desc: 'Dos brazos mecánicos de rescate: levantan y apartan rocas y troncos, cortan ramas y estructuras y retiran los escombros que atrapan a una persona o un animal.',
    how: 'Contextual · junto a un obstáculo o a alguien atrapado aparece «E». Presión limitada y sobrecalentamiento si se encadenan maniobras.',
    icon: svg(`<rect x="8" y="37" width="32" height="6" rx="2" fill="#4b5563"/><path d="M13 37 L24 24 L35 37 z" fill="${G('#9aa7b8')}" stroke="#e6edf6" stroke-width="1.4"/><rect x="21" y="11" width="6" height="14" fill="#c4cfdc"/><rect x="11" y="6" width="26" height="7" rx="2" fill="#ff7a2a"/><path d="M16 9.5 h16" stroke="#fff" stroke-width="1.2" stroke-dasharray="3 2"/>`, '#9aa7b8', '#566273'),
  },
  {
    id: 'traje', world: 'quake', emoji: '🧯', name: 'Traje ignífugo', kind: 'manual', color: '#ff6a3a', stars: 'Tierra',
    desc: 'Traje de grafito negro con detalles rojos y bandas reflectantes (guantes, botas, hombreras y peto). Resiste el fuego y la lava hasta 14 s; cada golpe de calor gasta parte de la resistencia térmica. Pensado para el Volcán.',
    how: 'Manual · pulsa USAR en la mochila (1 vez por mundo). El indicador «térmico» baja mientras estás expuesto.',
    icon: svg(`<path d="M16 6 h16 l8 8 -5 6 -4 -3 v26 H17 V17 l-4 3 -5 -6 z" fill="${G('#ff6a3a')}" stroke="#ffd9c4" stroke-width="1.4"/><path d="M20 6 q4 6 8 0" fill="#fff4" /><path d="M24 22 c5 5 6 9 3 12 c-1 -2 -2 -3 -3 -3 c0 2 -1 3 -3 4 c-3 -4 -1 -8 3 -13 z" fill="#ffe27a"/>`, '#ff6a3a', '#c8201a'),
  },
  {
    id: 'salvavidas', world: 'fire', emoji: '🛟', name: 'Salvavidas tecnológico', kind: 'contextual', color: '#ff5a5a', stars: 'Volcán',
    desc: 'Chaleco naranja y blanco con flotador de autoinflado y luces de emergencia: 12 s flotando, nadas más rápido y las olas no te dañan. Con el flotador inflado puedes lanzar una boya con cuerda a alguien a menos de 16 m y recuperarla (2 lanzamientos por mundo). Pensado para el Tsunami.',
    how: 'Contextual · al nadar en agua profunda aparece «E» para inflarlo; ya inflado, «E» cerca de alguien lanza la boya.',
    icon: svg(`<circle cx="24" cy="24" r="18" fill="none" stroke="#fff" stroke-width="11"/><circle cx="24" cy="24" r="18" fill="none" stroke="#ff4a4a" stroke-width="11" stroke-dasharray="14.1 14.1"/><circle cx="24" cy="24" r="23" fill="none" stroke="#0004" stroke-width="1"/><circle cx="24" cy="24" r="12.4" fill="none" stroke="#0004" stroke-width="1"/>`, '#ff5a5a', '#c01a2a'),
  },
  {
    id: 'capsula', world: 'flood', emoji: '💠', name: 'Cápsula de resurrección', kind: 'pasivo', color: '#7affc8', stars: 'Tsunami',
    desc: 'Dispositivo portátil a la espalda. Si caes derrotado te revive con la mitad de la vida (1 vez por mundo). En la misión final de Apocalia, además, proyecta un panel holográfico y reanima a una persona que se haya perdido.',
    how: 'Pasivo para ti · en Apocalia, con alguien perdido, aparece «E» para reanimarlo (1 vez por misión final).',
    icon: svg(`<rect x="13" y="5" width="22" height="38" rx="11" fill="${G('#7affc8')}" opacity=".9" stroke="#d6fff0" stroke-width="1.8"/><path d="M24 14 v20 M14 24 h20" stroke="#fff" stroke-width="4" stroke-linecap="round"/><ellipse cx="19" cy="14" rx="2.4" ry="5" fill="#fff" opacity=".55"/>`, '#7affc8', '#1aa88a'),
  },
];
export { PRIZE_OF_WORLD };
const BY_ID = Object.fromEntries(PRIZES.map((p) => [p.id, p]));
export const prizeOf = (id) => BY_ID[id] || null;

const FIRE_RE = /🔥|🌋|lava|llama|fuego|quem|ceniz/i;
const NOT_FIRE_RE = /grieta/i; // la grieta del terremoto no es fuego
const CD = { brujula: 40, salvavidas: 15 };
const DUR = { brujula: 25, traje: 14, salvavidas: 12 };
const TRAJE_HIT = 2.2;   // segundos de resistencia térmica que se pierden cada vez que el fuego o la lava golpean al traje
const CASCO = { max: 100, cut: 0.7, wear: 2.5, repair: 40, repaired: 60 };   // protege el 70 %; cada golpe gasta 2,5× el daño que habría hecho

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
    this.used = {};          // id → true (gastado en este mundo)
    this.t = { brujula: 0, traje: 0, salvavidas: 0 };    // tiempo restante de efecto
    this.cd = { brujula: 0, salvavidas: 0 };             // recarga
    this.air = 0;
    this.cap = { open: 0, shown: 0 };
    if (this.g.boya) this.g.boya.reset();
    this.casco = { hp: CASCO.max, broken: 0 };   // resistencia del casco minero (se recarga en cada mundo)
    this.hud(false);
    clearTimeout(this._tipT);
    if (level && Save.prizes.length) this._tipT = setTimeout(() => this.startTip(), 14000);
  }
  // al empezar cada mundo, un recordatorio breve de los premios que ya tienes y cómo se usan
  startTip() {
    if (this.g.state !== 'playing' || this.g.ended) return;
    const own = PRIZES.filter((p) => this.has(p.id));
    if (!own.length) return;
    ui.banner('find', `🏆 Premios: ${own.map((p) => p.emoji).join(' ')}`, 'Abre la mochila 🎒 (B) → Premios · los pasivos actúan solos');
  }
  has(id) { return Save.hasPrize(id); }

  /* ---------- estado que se enseña en el panel ---------- */
  stateOf(id) {
    if (!this.has(id)) return { k: 'locked', txt: 'Bloqueado' };
    if (id === 'casco') return this.casco.broken > 0 ? { k: 'wait', txt: `Reparando · ${Math.ceil(this.casco.broken)} s` } : { k: 'ready', txt: `Resistencia ${Math.round(this.casco.hp)} %` };
    if (id === 'paracaidas') return this.g.dron.active ? { k: 'active', txt: 'En vuelo' } : { k: 'ready', txt: `Batería ${Math.round(this.g.dron.batt)} %` };
    if (this.t[id] > 0) return { k: 'active', txt: `En uso · ${Math.ceil(this.t[id])} s` };
    if (this.cd[id] > 0) return { k: 'wait', txt: `Recarga · ${Math.ceil(this.cd[id])} s` };
    if (this.used[id]) return { k: 'used', txt: 'Utilizado en este mundo' };
    return { k: 'ready', txt: id === 'casco' || id === 'capsula' ? 'Activo (automático)' : 'Disponible' };
  }

  /* ---------- manuales (botón USAR de la mochila) ---------- */
  useManual(id) {
    const g = this.g;
    if (g.ended || g.state === 'ending' || g.state === 'done') return { ok: false, msg: 'La misión ya ha terminado' };
    if (g.state === 'idle') return { ok: false, msg: 'Empieza una misión para usarlo' };
    if (!this.has(id)) return { ok: false, msg: 'Aún no lo has conseguido' };
    const st = this.stateOf(id);
    if (st.k === 'active') return { ok: false, msg: 'Ya está en uso' };
    if (st.k === 'wait') return { ok: false, msg: st.txt };
    if (st.k === 'used') return { ok: false, msg: 'Ya lo usaste en este mundo' };
    const p = g.player;
    if (id === 'brujula') {
      if (!this.target()) return { ok: false, msg: 'No queda nada que señalar en este mundo' };
      this.t.brujula = DUR.brujula; this.cd.brujula = CD.brujula + DUR.brujula;
      if (g.equipo) g.equipo.activate('brujula');
      ui.banner('good', '🧭 Brújula mágica', 'Un holograma señala el huevo secreto');
      audio.found();
      return { ok: true };
    }
    if (id === 'cantimplora') {
      // NUEVA FUNCIÓN: recupera el 100 % de la barra de energía (ya no cura vida). Una carga por mundo y nunca con la energía llena.
      const en = g.energy;
      if (!en || en.v >= ENERGY.max - 0.01) return { ok: false, msg: 'Tu energía ya está al máximo' };
      this.used.cantimplora = true;
      if (g.equipo) g.equipo.activate('cantimplora');
      const before = en.v;
      en.gain(ENERGY.max);                                  // sube hasta el máximo establecido (energy.js lo recorta)
      for (let i = 0; i < 26; i++) g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 1.2, p.pos.y + Math.random() * p.H, p.pos.z + (Math.random() - 0.5) * 1.2, 0x35f0e0, 2.6);
      ui.banner('good', '💧 Cantimplora de energía', `Energía al 100 % (+${Math.round(ENERGY.max - before)})`);
      audio.splash();
      return { ok: true };
    }
    if (id === 'paracaidas') {
      const r = g.dron.launch();
      return r;
    }
    if (id === 'traje') {
      this.t.traje = DUR.traje; this.used.traje = true;
      for (let i = 0; i < 30; i++) g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 1.4, p.pos.y + Math.random() * p.H, p.pos.z + (Math.random() - 0.5) * 1.4, 0xffb060, 2.8);
      ui.banner('good', '🧯 Traje ignífugo', `Inmune al fuego y a la lava durante ${DUR.traje} s`);
      audio.power('surf');
      return { ok: true };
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
    if (!this.has('gato') || g.state !== 'playing') return null;
    const { v, d } = g.nearestRescuable();
    return v && d < 3.6 && g.isBlocked(v) ? v : null;
  }
  nearObstacle() { return this.has('gato') && this.g.state === 'playing' && !this.g.brazos.busy ? this.g.brazos.nearestObstacle() : null; }
  canThrowBuoy() { return this.has('salvavidas') && this.t.salvavidas > 0 && this.g.boya.canThrow() && !!this.g.boya.target(); }
  /* cápsula en la misión final: personas perdidas (no animales) que aún se pueden reanimar */
  lostPeople() { return this.g.victims.filter((v) => !v.info.animal && v.state === 'lost'); }
  canRevivePerson() { return this.has('capsula') && this.g.state === 'playing' && !this.g.ended && this.level && this.level.id === 'extreme' && !this.used.capsulaGente && this.lostPeople().length > 0; }
  revivePerson() {
    const g = this.g, p = g.player, list = this.lostPeople();
    if (!list.length) return false;
    if (!(this.cap.open > 0)) {                                   // 1.º E: despliega el panel holográfico con la lista
      this.cap.open = 6; this.cap.names = list.slice(-3).reverse().map((v) => v.info.label);
      ui.banner('good', '💠 Cápsula desplegada', `Perdidos: ${this.cap.names.join(', ')} · pulsa E de nuevo para reanimar a ${this.cap.names[0]}`);
      audio.tone(520, 0.12, 'sine', 0.07);
      return true;
    }
    const v = list[list.length - 1];                              // 2.º E: reanima al último perdido
    this.used.capsulaGente = true; this.cap.open = 0;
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
  canBuoy() {
    const p = this.g.player;
    return this.has('salvavidas') && this.g.state === 'playing' && p.swimming && !(this.t.salvavidas > 0) && !(this.cd.salvavidas > 0);
  }
  /* devuelve el texto del aviso (o null) */
  prompt(KEY) {
    if (this.g.brazos.busy && this.has('gato')) return null;
    if (this.nearTrapped()) return `${KEY('E', '🦾')} Brazos hidráulicos · liberar`;
    const ob = this.nearObstacle();
    if (ob) return `${KEY('E', '🦾')} Brazos hidráulicos · ${this.g.brazos.kindOf(ob) === 'cut' ? 'cortar' : 'levantar'}`;
    if (this.canRevivePerson()) return `${KEY('E', '💠')} ${this.cap.open > 0 ? 'Confirmar: reanimar' : 'Cápsula · reanimar a un perdido'}`;
    if (this.canThrowBuoy()) return `${KEY('E', '🛟')} Lanzar la boya de rescate (${this.g.boya.throws})`;
    if (this.canBuoy()) return `${KEY('E', '🛟')} Inflar el salvavidas`;
    return null;
  }
  /* E: devuelve true si ha gastado la pulsación */
  interact() {
    const g = this.g;
    const v = this.nearTrapped();
    if (v && g.brazos.start(v)) return true;
    const ob = this.nearObstacle();
    if (ob && g.brazos.start(null)) return true;
    if (this.canRevivePerson() && this.revivePerson()) return true;
    if (this.canThrowBuoy()) { const v = this.g.boya.target(); if (v && this.g.boya.throwAt(v)) return true; }
    if (this.canBuoy()) {
      this.t.salvavidas = DUR.salvavidas; this.cd.salvavidas = CD.salvavidas + DUR.salvavidas;
      ui.banner('good', '🛟 ¡Salvavidas inflado!', `Flotas y nadas más rápido ${DUR.salvavidas} s · las olas no te dañan`);
      audio.splash();
      return true;
    }
    return false;
  }

  /* ---------- daño: devuelve true si el premio lo anula ---------- */
  intercept(n, { dot = false, label = '', fire = false } = {}) {
    const g = this.g;
    if (this.t.traje > 0 && (fire || (FIRE_RE.test(label) && !NOT_FIRE_RE.test(label)))) {
      this.t.traje = Math.max(0, this.t.traje - (dot ? TRAJE_HIT * 0.25 : TRAJE_HIT));   // expuesto al calor, la resistencia térmica baja más deprisa
      this._trajeHit = 0.5;
      if (this.t.traje <= 0) ui.banner('find', '🧯 Traje agotado', 'La resistencia térmica se ha terminado');
      return true;
    }
    if (this.t.salvavidas > 0 && !dot && label.includes('🌊')) return true;
    return false;
  }
  /* casco minero: reduce el daño de objetos que caen (escombros, rocas, fragmentos) y se desgasta con cada golpe. Devuelve el daño final */
  cascoBroken() { return this.casco.broken > 0; }
  mitigate(n, { dot = false, kind = '' } = {}) {
    if (dot || kind !== 'caida' || !this.has('casco') || this.casco.broken > 0) return n;
    const g = this.g, p = g.player, c = this.casco;
    const saved = n * CASCO.cut;
    c.hp = Math.max(0, c.hp - n * CASCO.wear);
    for (let i = 0; i < 16; i++) g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 0.5, p.pos.y + p.H, p.pos.z + (Math.random() - 0.5) * 0.5, 0xffd24a, 3);
    if (g.equipo) g.equipo.activate('casco');
    audio.tone(520, 0.1, 'triangle', 0.1);
    if (c.hp <= 0) { c.broken = CASCO.repair; ui.banner('find', '⛑️ ¡El casco se ha roto!', `Sin protección ${CASCO.repair} s mientras se repara`); }
    else ui.banner('good', '⛑️ El casco amortigua el golpe', `−${Math.round(saved)} de daño evitado · resistencia ${Math.round(c.hp)} %`);
    return Math.max(1, n - saved);
  }
  /* cápsula: devuelve true si ha revivido (el llamador cancela la derrota) */
  tryRevive(reviveFn) {
    if (!this.has('capsula') || this.used.capsula) return false;
    this.used.capsula = true;
    reviveFn();
    const g = this.g, p = g.player;
    g.hpDirty = true; g.saveHp(true);
    for (let i = 0; i < 50; i++) g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 1.6, p.pos.y + Math.random() * p.H, p.pos.z + (Math.random() - 0.5) * 1.6, i % 2 ? 0x7affc8 : 0xffffff, 3);
    ui.banner('good', '💠 ¡Cápsula de resurrección!', 'Vuelves con la mitad de la vida');
    audio.found();
    return true;
  }

  /* ---------- por fotograma ---------- */
  update(dt) {
    const g = this.g, p = g.player;
    for (const k of Object.keys(this.t)) if (this.t[k] > 0) this.t[k] = Math.max(0, this.t[k] - dt);
    for (const k of Object.keys(this.cd)) if (this.cd[k] > 0) this.cd[k] = Math.max(0, this.cd[k] - dt);
    if (this.casco.broken > 0 && g.state === 'playing') { this.casco.broken = Math.max(0, this.casco.broken - dt); if (this.casco.broken <= 0) { this.casco.hp = CASCO.repaired; ui.banner('good', '⛑️ Casco reparado', `Resistencia ${CASCO.repaired} %`); } }
    this.gauges();
    if (g.state !== 'playing') { this.hud(false); return; }

    // 🧭 brújula: flecha con rumbo y distancia al huevo
    if (this.t.brujula > 0) {
      const egg = this.target();
      if (!egg) { this.t.brujula = 0; this.hud(false); }
      else {
        const dx = egg.x - p.pos.x, dz = egg.z - p.pos.z, d = Math.hypot(dx, dz);
        const yaw = g.chase ? g.chase.yaw : 0;
        // rumbo del huevo respecto a donde mira la cámara (la cámara mira hacia -sin(yaw), -cos(yaw))
        let ang = Math.atan2(dx, dz) - (yaw + Math.PI);
        ang = Math.atan2(Math.sin(ang), Math.cos(ang));
        this.hud(true, ang, d, egg.label);
      }
    } else this.hud(false);

    // 🧯 traje y 🛟 salvavidas
    if (this._trajeHit > 0) this._trajeHit -= dt;
    if (this.cap && this.cap.open > 0) this.cap.open = Math.max(0, this.cap.open - dt);
    if (this.t.traje > 0 && Math.random() < dt * 14) g.fx.ember(p.pos.x + (Math.random() - 0.5), p.pos.y + Math.random() * p.H, p.pos.z + (Math.random() - 0.5), 0.6);
    p.prizeMul = this.t.salvavidas > 0 && p.swimming ? 1.45 : 1;
    if (this.t.salvavidas > 0 && Math.random() < dt * 10) g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 1.5, p.pos.y + 0.3, p.pos.z + (Math.random() - 0.5) * 1.5, 0xff6a6a, 2);

    // el panel abierto se mantiene al día
    if (ui.bagIsOpen && this.panelOn) { this._rt = (this._rt || 0) + dt; if (this._rt > 0.25) { this._rt = 0; this.refresh(); } }
  }

  /* indicadores discretos de los premios con uso limitado (esquina inferior izquierda; solo aparecen cuando importan) */
  gauges() {
    const list = [];
    if (this.has('casco') && (this.casco.broken > 0 || this.casco.hp < CASCO.max)) list.push({ id: 'casco', icon: '⛑️', f: this.casco.broken > 0 ? 1 - this.casco.broken / CASCO.repair : this.casco.hp / CASCO.max, c: this.casco.broken > 0 ? '#9aa0aa' : '#ffc23a', txt: this.casco.broken > 0 ? 'reparando' : `${Math.round(this.casco.hp)} %` });
    const dr = this.g.dron;
    if (this.has('paracaidas') && dr && dr.batt < 99.5) list.push({ id: 'dron', icon: '🛸', f: dr.batt / 100, c: dr.batt < 15 ? '#ff6a4a' : '#7fd4ff', txt: dr.active ? 'vuelo' : 'carga' });
    const br = this.g.brazos;
    if (this.has('gato') && (br.p < 99 || br.heat > 1)) { const hot = br.lock > 0 || br.heat > 70; list.push({ id: 'brazos', icon: '🦾', f: hot ? Math.min(1, br.heat / 100) : br.p / 100, c: hot ? '#ff5a2a' : '#e8a020', txt: br.lock > 0 ? 'enfriando' : hot ? 'calor' : 'presión' }); }
    if (this.has('traje') && this.t.traje > 0) list.push({ id: 'traje', icon: '🧯', f: this.t.traje / DUR.traje, c: this.t.traje < 4 ? '#ff4a2a' : '#ff9a3a', txt: 'térmico' });
    if (this.has('salvavidas') && (this.t.salvavidas > 0 || this.g.boya.throws < 2)) list.push({ id: 'flota', icon: '🛟', f: this.t.salvavidas > 0 ? this.t.salvavidas / DUR.salvavidas : 0, c: '#ff7a3a', txt: `flota · ${this.g.boya.throws} boya${this.g.boya.throws === 1 ? '' : 's'}` });
    if (this.has('cantimplora') && !this.used.cantimplora && this.g.state === 'playing') list.push({ id: 'cantimplora', icon: '💧', f: 1, c: '#35f0e0', txt: '1 carga' });
    const host = document.getElementById('hud');
    let el = this._gauges;
    if (!el) { if (!list.length || !host) return; el = this._gauges = document.createElement('div'); el.className = 'prem-gauges'; host.appendChild(el); }
    el.style.display = list.length && this.g.state === 'playing' ? 'flex' : 'none';
    const key = list.map((x) => x.id + Math.round(x.f * 50) + x.txt).join('|');
    if (key === this._gk) return;
    this._gk = key;
    el.innerHTML = list.map((x) => `<div class="pg" style="--c:${x.c}"><span class="pg-i">${x.icon}</span><span class="pg-b"><i style="width:${Math.round(x.f * 100)}%"></i></span><span class="pg-t">${x.txt}</span></div>`).join('');
  }

  hud(on, ang = 0, d = 0, label = '🥚 Huevo secreto') {
    let el = this._hud;
    if (!el) {
      if (!on) return;
      const host = document.getElementById('hud');
      if (!host) return;
      el = this._hud = document.createElement('div');
      el.id = 'prem-hud'; el.className = 'prem-hud';
      el.innerHTML = '<span class="ph-arrow">▲</span><span class="ph-txt"></span>';
      host.appendChild(el);
    }
    el.classList.toggle('show', !!on);
    if (!on) return;
    el.firstChild.style.transform = `rotate(${-ang}rad)`;
    el.lastChild.textContent = `${label} · ${Math.round(d)} m`;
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
    if (foot) foot.textContent = this.panelOn ? 'Los premios se conservan para siempre · se recargan en cada mundo' : 'Toca un objeto para usarlo · se guardan solos al recogerlos';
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
      const use = !lock && p.kind === 'manual' ? `<button type="button" class="pz-use${st.k === 'ready' ? '' : ' off'}" data-use="${p.id}">USAR</button>` : '';
      return `<div class="pz ${st.k}" style="--pc:${p.color}">
        <div class="pz-ic">${lock ? '<span class="pz-lock">🔒</span>' : p.icon}</div>
        <div class="pz-tx"><div class="pz-nm">${lock ? '???' : p.name}<i>${KIND[p.kind]}</i></div>
          <div class="pz-ds">${lock ? `Completa ${p.stars} para conseguirlo` : p.desc}</div>
          <div class="pz-hw">${lock ? '' : p.how}</div></div>
        <div class="pz-st"><span class="pz-badge">${st.txt}</span>${use}</div></div>`;
    });
    const voya = Save.completed >= 9 || Save.bossDefeated('leviatan');
    rows.push(`<div class="pz quest ${voya ? 'ready' : 'locked'}"><div class="pz-ic"><span class="pz-lock">${voya ? '💜' : '🔒'}</span></div><div class="pz-tx"><div class="pz-nm">Rescatar a Voya<i>MISIÓN</i></div><div class="pz-ds">Objetivo final de Apocalia. No es un objeto: es la meta de la historia.</div></div><div class="pz-st"><span class="pz-badge">${voya ? 'Cumplida' : 'Pendiente'}</span></div></div>`);
    this.box.innerHTML = rows.join('');
  }
}
Premios.current = null;
