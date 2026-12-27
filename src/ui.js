import { iconoDe, estrellaGrande, particulas, contar } from './res_iconos.js';
import { abilityIcon, miniIcon, itemIcon } from './icons.js';
import * as THREE from 'three';
import { HEROES, ELEMENTS } from './heroes.js';
import { makeCanvas } from './utils.js';
import { ITEMS } from './items.js';
import { LEVELS, RECOMMENDED } from './levels.js';
import { Save } from './save.js';
import { IS_TOUCH } from './platform.js';
import { HERO_SCALE } from './scale.js';
import { fichaHabilidades } from './skills/ficha.js';
import { pintaNombre } from './nombre.js';
import { TEAM, HEAL_ITEMS, HEAL_ORDER, HERO_SKILLS, HERO_BUTTONS, BUTTON_TIMES } from './skills/config.js';
import { heroTheme } from './herothemes.js';
import { hpTier } from './health.js';
import { prizeShow } from './premios_data.js';

const $ = (id) => document.getElementById(id);
export const HERO_ICON = { jago: '🐆', kairo: '🦎', lira: '🐈', halley: '🦊', nilo: '🦦', kyra: '❄️', ambar: '🦅', voya: '🦁' };
const fmtH = (id) => `${HERO_SCALE[id].height.toFixed(2).replace('.', ',')} m`;
export const HERO_ART = (id) => `/img/select/${id}.webp?v=s4`;
// orden de la galería de selección (de izquierda a derecha y de arriba abajo)
export const SELECT_ORDER = ['jago', 'kairo', 'ambar', 'halley', 'kyra', 'lira', 'nilo', 'voya'];
export const selectOrder = () => [...SELECT_ORDER.map((id) => HEROES.findIndex((h) => h.id === id)).filter((i) => i >= 0), ...HEROES.map((h, i) => i).filter((i) => !SELECT_ORDER.includes(HEROES[i].id))]; // ilustración de cuerpo entero para la galería de selección
export const HERO_FACE = (id) => `/img/heroes/${id}.jpg?v=h30`; // ?v: los retratos nuevos sustituyen a los guardados en caché
// retratos circulares solo para la partida (HUD, equipo y victoria); los menús siguen con HERO_FACE
export const HUD_FACE = (id) => `/img/avatar/${id}.jpg?v=a1`;

const SCREENS = ['loading', 'title', 'missions', 'select', 'team', 'pause', 'how', 'end', 'reveal', 'inventory', 'levelintro', 'nexus'];

class TipManager {
  constructor() {
    this.el = $('tip');
    this.text = $('tip-text');
    this.bar = $('tip-progress');
    this.queue = [];
    this.current = null;
    this.timer = 0;
    this.dur = 8;
    this.gap = 0;
    this.shown = new Map();
    this.onShow = null;
    // ✕: cierra el consejo actual (sin que el toque llegue a la cámara ni a los controles)
    const x = $('tip-x');
    if (x) {
      const stop = (e) => { e.stopPropagation(); };
      ['pointerdown', 'touchstart', 'mousedown'].forEach((t) => x.addEventListener(t, stop, { passive: true }));
      x.addEventListener('click', (e) => { e.stopPropagation(); if (this.current) this.timer = 0; });
    }
  }
  // en el móvil los consejos duran menos (tapan parte de una pantalla pequeña)
  durFor(text) { return IS_TOUCH ? Math.max(4.5, 2.5 + text.length * 0.04) : Math.max(6.5, 3.5 + text.length * 0.055); }
  reset() {
    this.queue.length = 0;
    this.current = null;
    this.timer = 0;
    this.gap = 0;
    this.shown = new Map();
    this.el.classList.remove('show');
  }
  push(id, text, { force = false } = {}) {
    if (this.shown.has(id) && !force) return false;
    if (this.queue.some((q) => q.id === id)) return false;
    if (this.current && this.current.id === id) return false;
    this.queue.push({ id, text });
    if (this.queue.length > 3) this.queue.shift();
    return true;
  }
  showNow(id, text) {
    this.queue = this.queue.filter((q) => q.id !== id);
    this.current = { id, text };
    this.text.textContent = text;
    this.timer = this.dur = this.durFor(text);
    this.el.classList.add('show');
    this.shown.set(id, text);
  }
  update(dt) {
    if (this.current) {
      this.timer -= dt;
      this.bar.style.transform = `scaleX(${Math.max(0, this.timer / this.dur)})`;
      if (this.timer <= 0) {
        this.el.classList.remove('show');
        this.current = null;
        this.gap = 1.0;
      }
    } else {
      this.gap -= dt;
      if (this.queue.length && this.gap <= 0) {
        this.current = this.queue.shift();
        this.text.textContent = this.current.text;
        this.timer = this.dur = this.durFor(this.current.text);
        this.el.classList.add('show');
        this.shown.set(this.current.id, this.current.text);
        if (this.onShow) this.onShow(this.current);
      }
    }
  }
}

class Minimap {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.size = 176;
    this.cx = 0;
    this.cz = -15;
    this.half = 95;
    this.base = makeCanvas(352);
    this.waterC = makeCanvas(128);
    this.waterG = this.waterC.getContext('2d');
    this.acc = 99;
  }
  init(world) {
    this.world = world;
    const mv = world.mapView;
    this.cx = mv.cx;
    this.cz = mv.cz;
    this.half = mv.half;
    const g = this.base.getContext('2d');
    const gc = world.groundCanvas;
    const k = gc.width / 256;
    const sx = (this.cx - this.half + 128) * k, sy = (this.cz - this.half + 128) * k, sw = this.half * 2 * k;
    g.drawImage(gc, sx, sy, sw, sw, 0, 0, 352, 352);
    const f = 352 / (this.half * 2);
    g.fillStyle = 'rgba(40,44,54,.92)';
    for (const b of world.city.buildings) {
      g.fillRect((b.x - b.w / 2 - (this.cx - this.half)) * f, (b.z - b.d / 2 - (this.cz - this.half)) * f, b.w * f, b.d * f);
    }
    g.fillStyle = 'rgba(70,200,140,.9)';
    const S = world.safe;
    g.beginPath();
    g.arc((S.x - (this.cx - this.half)) * f, (S.z - (this.cz - this.half)) * f, 8 * f, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 26px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('+', (S.x - (this.cx - this.half)) * f, (S.z - (this.cz - this.half)) * f + 1);
  }
  toPx(x, z) {
    const f = this.size / (this.half * 2);
    return [(x - (this.cx - this.half)) * f, (z - (this.cz - this.half)) * f];
  }
  updateWater(waterY) {
    const w = this.world;
    const img = this.waterG.createImageData(128, 128);
    const H = w.heightData;
    for (let j = 0; j < 128; j++) {
      for (let i = 0; i < 128; i++) {
        const wx = this.cx - this.half + ((i + 0.5) / 128) * this.half * 2;
        const wz = this.cz - this.half + ((j + 0.5) / 128) * this.half * 2;
        const ii = Math.floor(wx + 128), jj = Math.floor(wz + 128);
        const h = ii >= 0 && jj >= 0 && ii < 256 && jj < 256 ? H[jj * 256 + ii] : 99;
        const k = (j * 128 + i) * 4;
        if (h < waterY) {
          img.data[k] = 40; img.data[k + 1] = 140; img.data[k + 2] = 230; img.data[k + 3] = 140;
        }
      }
    }
    this.waterG.putImageData(img, 0, 0);
  }
  draw(dt, st) {
    this.acc += dt;
    if (this.acc > 0.5 && st.waterY > -40) {
      this.acc = 0;
      this.updateWater(st.waterY);
    }
    const g = this.g, S = this.size;
    g.clearRect(0, 0, S, S);
    g.drawImage(this.base, 0, 0, S, S);
    g.imageSmoothingEnabled = true;
    if (st.waterY > -40) g.drawImage(this.waterC, 0, 0, S, S);
    const t = performance.now() / 1000;
    for (const v of st.victims) {
      if (v.state === 'delivered') continue;
      const [x, y] = this.toPx(v.wx, v.wz);
      if (v.state === 'carried') continue;
      const pulse = 1 + 0.35 * Math.sin(t * (v.urgent ? 9 : 4) + v.id);
      g.fillStyle = v.urgent ? '#ff3030' : '#ffb020';
      g.strokeStyle = '#fff';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x, y, 4.2 * pulse, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    // vehículos aparcados (coche, lancha)
    for (const v of st.vehicles || []) {
      const [x, y] = this.toPx(v.wx, v.wz);
      g.fillStyle = 'rgba(10,20,32,0.85)'; g.strokeStyle = '#ffd34a'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); g.stroke();
      g.font = '10px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(v.icon, x, y + 0.5);
    }
    const [px, py] = this.toPx(st.px, st.pz);
    g.save();
    g.translate(px, py);
    g.rotate(-st.facing + Math.PI);
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#0a1420';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 8);
    g.lineTo(-6, -6);
    g.lineTo(0, -3);
    g.lineTo(6, -6);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
  }
}

export const ui = {
  tips: null,
  minimap: null,
  edges: {},
  selected: 0,
  onPick: null,

  init() {
    this.tips = new TipManager();
    this.minimap = new Minimap($('minimap'));
    this.tickEl = $('gauge-ticks');
  },

  showScreen(name) {
    for (const s of SCREENS) $(s)?.classList.toggle('show', s === name); // (la tienda se crea al abrirla)
    if (name !== 'levelintro' && this._liTimer) { clearInterval(this._liTimer); this._liTimer = null; }
  },
  showOverlay(name, on) {
    $(name).classList.toggle('show', on);
  },
  hud(on) {
    $('hud').classList.toggle('show', on);
    if (!on) { this.bagOpen(false); this.npcBars([]); }
    $('touch').classList.toggle('show', on && IS_TOUCH);
  },
  loadingMsg(t) {
    $('loading-msg').textContent = t;
  },
  setElementColor(css) {
    document.documentElement.style.setProperty('--el', css);
  },

  /* ---------- selección ---------- */
  // Galería de la selección: tarjetas con la ilustración de cuerpo entero de cada héroe (img/select, copias
  // reducidas de las ilustraciones de la intro; la de Voya es un render de su modelo 3D)
  buildSelect(onPick) {
    this.onPick = onPick;
    const box = $('hero-cards');
    box.innerHTML = '';
    selectOrder().forEach((i, pos) => {
      const h = HEROES[i];
      const el = ELEMENTS[h.element], th = heroTheme(h.id);
      const c = document.createElement('button');
      c.dataset.idx = String(i);
      c.type = 'button';
      c.className = 'hs-card';
      c.dataset.hid = h.id;
      c.style.setProperty('--cel', th.c);
      c.style.setProperty('--cel2', th.c2);
      c.style.setProperty('--i', pos);
      c.innerHTML = `<span class="hs-in"><span class="hs-art"><img src="${HERO_ART(h.id)}" alt="${h.name}" loading="lazy" decoding="async" /></span><span class="hs-shine"></span><span class="hs-num">${String(pos + 1).padStart(2, '0')}</span>${h.leader ? '<span class="hs-crown">👑</span>' : ''}<span class="hs-plate"><b>${h.name}</b><i>${el.icon} ${el.name}</i></span><span class="hs-lock" hidden></span></span><span class="hs-rec">★ RECOMENDADO</span>`;
      c.addEventListener('click', () => { if (!Save.heroUnlocked(h.id)) { c.classList.remove('nope'); void c.offsetWidth; c.classList.add('nope'); return; } onPick(i); });
      box.appendChild(c);
    });
    this.refreshHeroLocks();
  },
  // Voya sale en la selección desde el principio, pero bloqueada hasta rescatarla en Apocalia
  refreshHeroLocks() {
    let n = 0;
    for (const c of $('hero-cards').children) {
      const lock = !Save.heroUnlocked(c.dataset.hid);
      c.classList.toggle('locked', lock);
      const l = c.querySelector('.hs-lock');
      if (l) { l.hidden = !lock; l.innerHTML = lock ? '<span>🔒</span><small>Se rescata en Apocalia</small>' : ''; }
      c.title = lock ? 'Bloqueada: rescátala en Apocalia (mundo 9)' : '';
      if (!lock) n++;
    }
    $('hs-count').textContent = String(n);
  },
  // ATRIBUTOS de la ficha, todos sacados de los datos del juego (no hay valores inventados):
  //  · Velocidad, Salto y Natación: stats de heroes.js · Poder: mayor daño de un golpe entre sus habilidades
  //    (skills/config.js) · Defensa: protección total de su botón ESCUDO (BUTTON_TIMES.escudo, igual para todos)
  //  · Tipo de combate: su arma (cuerpo a cuerpo si golpea de cerca; a distancia si lanza proyectiles)
  heroSheet(h) {
    const btns = HERO_BUTTONS[h.id] || [], defs = HERO_SKILLS[h.id] || {};
    let dmg = 0;
    for (const [k] of btns) { const d = defs[k]; if (d && typeof d.damage === 'number') dmg = Math.max(dmg, d.damage); }
    const wk = (btns.find(([, r]) => r === 'arma') || [])[0], wd = wk && defs[wk];
    let combat = 'Cuerpo a cuerpo';
    if (wd) { const near = wd.reach || (wd.range && wd.range <= 4 && !wd.speed); const far = wd.speed || wd.dist; combat = near && far ? 'Cuerpo a cuerpo y a distancia' : far ? 'A distancia' : 'Cuerpo a cuerpo'; }
    const sk = (btns.find(([, r]) => r === 'especial') || [])[0], sd = sk && defs[sk];
    const shK = (btns.find(([, r]) => r === 'escudo') || [])[0], shd = shK && defs[shK];
    return { dmg, combat, weapon: wd, special: sd, shield: shd, shieldT: (BUTTON_TIMES.escudo && BUTTON_TIMES.escudo.act) || 0 };
  },
  fillSelect(i) {
    const ROLE_FICHA = { velocidad: 'Velocidad', poder: 'Poder', escudo: 'Escudo', arma: 'Arma', especial: 'Especial' };
    this.selected = i;
    const h = HEROES[i];
    const el = ELEMENTS[h.element], th = heroTheme(h.id);
    this.setElementColor(th.c);
    document.documentElement.style.setProperty('--el2', th.c2);
    [...$('hero-cards').children].forEach((c) => c.classList.toggle('sel', Number(c.dataset.idx) === i));
    pintaNombre($('sel-name'), h.id, h.name);
    $('hs-ghost').textContent = h.name;
    $('sel-species').textContent = h.species;
    $('sel-element').textContent = `${el.icon} ${el.name}`;
    $('hs-class').textContent = (HERO_SCALE[h.id] && HERO_SCALE[h.id].tipo) || 'Héroe';
    $('hs-lead').hidden = !h.leader;
    $('sel-bio').textContent = h.bio;
    const sh = this.heroSheet(h);
    $('hs-combat').innerHTML = `<span>TIPO DE COMBATE</span><b>${sh.combat}</b>${sh.weapon ? `<em>${sh.weapon.icon || '⚔'} ${sh.weapon.name}</em>` : ''}`;
    // habilidades: TODAS las de la partida, agrupadas por botón (skills/ficha.js)
    $('hs-skills').innerHTML = fichaHabilidades(h).map((b) => `<div class="hs-btngroup"><div class="hs-rol">${ROLE_FICHA[b.rol] || b.rol}${b.acciones.length > 1 ? ' · este botón tiene ' + b.acciones.length + ' poderes' : ''}</div>`
      + b.acciones.map((a) => `<div class="hs-skill${a.como === '1 clic' ? '' : ' doble'}"><span class="ic">${a.icon}</span><span class="tx"><b>${a.name}</b><em>${a.info}</em></span><span class="como">${a.como}</span></div>`).join('') + '</div>').join('');
    const f1 = (v) => v.toFixed(1).replace('.', ',');
    const stats = [
      ['Velocidad', (h.stats.speed - 5.5) / 2.4, f1(h.stats.speed)],
      ['Poder', sh.dmg / 24, String(sh.dmg)],
      ['Defensa', sh.shieldT / 5, `${sh.shieldT} s`],
      ['Salto', (h.stats.jump - 7.8) / 1.8, f1(h.stats.jump)],
      ['Natación', (h.stats.swim - 3) / 2.4, f1(h.stats.swim)],
    ];
    $('sel-stats').innerHTML = stats
      .map(([n, v, txt]) => { const p = Math.round(Math.max(0.12, Math.min(1, v)) * 100); return `<div class="stat"><span>${n}</span><div class="bar"><i style="width:${p}%"></i></div><b>${txt}</b></div>`; })
      .join('');
    $('sel-stats').title = 'Poder: mayor daño de un golpe entre sus habilidades · Defensa: protección total de su botón Escudo';
    // animación de entrada de la ficha y del nombre gigante
    const info = document.querySelector('#select .hs-info');
    if (info) { info.classList.remove('swap'); void info.offsetWidth; info.classList.add('swap'); }
    const gh = $('hs-ghost'); gh.classList.remove('swap'); void gh.offsetWidth; gh.classList.add('swap');
  },

  /* ---------- preparación del jefe: selección y formación del equipo ---------- */
  buildTeamScreen(boss, onToggle) {
    this.teamToggle = onToggle;
    $('tm-boss-icon').textContent = boss.icon || '👹';
    $('tm-boss-name').textContent = boss.name;
    $('tm-boss-sub').textContent = boss.sub || '';
    const box = $('tm-roster');
    box.innerHTML = '';
    HEROES.forEach((h) => {
      if (!Save.heroUnlocked(h.id)) return; // Voya no puede entrar en el equipo hasta rescatarla
      const el = ELEMENTS[h.element];
      const c = document.createElement('div');
      c.className = 'tm-card';
      c.dataset.id = h.id;
      c.style.setProperty('--cel', el.css);
      c.innerHTML = `${h.leader ? '<span class="lead">👑</span>' : ''}<div class="em"><img src="${HERO_FACE(h.id)}" alt="${h.name}" /></div><div class="nm">${h.name}</div><div class="el">${el.icon} ${el.name}</div><div class="ht">${fmtH(h.id)}</div>`;
      c.addEventListener('click', () => onToggle(h.id));
      box.appendChild(c);
    });
  },
  // ids: héroes elegidos en orden (el primero sale al campo)
  renderTeamScreen(ids) {
    [...$('tm-roster').children].forEach((c) => {
      const picked = ids.includes(c.dataset.id);
      c.classList.toggle('picked', picked);
      c.classList.toggle('full', !picked && ids.length >= TEAM.size);
    });
    const slots = $('tm-slots');
    slots.innerHTML = '';
    for (let i = 0; i < TEAM.size; i++) {
      const d = document.createElement('div');
      const id = ids[i];
      if (id) {
        const h = HEROES.find((x) => x.id === id), el = ELEMENTS[h.element];
        d.className = 'tm-slot full';
        d.style.setProperty('--cel', el.css);
        d.innerHTML = `<span class="num">${i === 0 ? '★ INICIA' : i + 1}</span><span class="rm">✕</span><div class="face"><img src="${HERO_FACE(id)}" alt="" /></div><div class="nm">${h.name}</div><div class="ht">${fmtH(id)}</div>`;
        d.title = 'Quitar del equipo';
        d.addEventListener('click', () => this.teamToggle(id));
      } else {
        d.className = 'tm-slot';
        d.innerHTML = `<span class="num">${i + 1}</span>Libre<br>elige un héroe`;
      }
      slots.appendChild(d);
    }
    $('tm-count').textContent = `${ids.length}/${TEAM.size}`;
    $('btn-team-ok').disabled = ids.length === 0;
  },

  /* ---------- combate de jefe: barra del jefe, equipo, registro, números ---------- */
  bossFight(on) {
    document.body.classList.toggle('bossfight', on);
    $('bossbar').classList.toggle('show', on);
    if (!on) { $('teamhud').innerHTML = ''; this._teamKey = ''; }
  },
  setBossBar(b) {
    $('bb-icon').textContent = b.icon;
    $('bb-name').textContent = b.name.toUpperCase();
    const pct = Math.max(0, Math.min(1, b.hp / b.max));
    $('bb-fill').style.width = `${pct * 100}%`;
    $('bb-ghost').style.width = `${pct * 100}%`;
    $('bb-text').textContent = `${Math.ceil(b.hp)} / ${b.max}  ·  ${Math.ceil(pct * 100)}%`;
    $('bb-phase').innerHTML = [1, 2, 3].map((k) => `<i class="${k <= b.phase ? 'on' : ''}"></i>`).join('');
    $('bb-fill').style.filter = b.hurt ? 'brightness(1.6)' : '';
    if ($('bb-title').textContent !== (b.title || '')) $('bb-title').textContent = b.title || '';
    if (b.hurt && !this._bbHurt) { const bb = $('bossbar'); bb.classList.remove('hit'); void bb.offsetWidth; bb.classList.add('hit'); }
    this._bbHurt = b.hurt;
    const st = [];
    // enemigos que siguen activos: el jefe y cada soldado (la victoria exige derrotarlos a todos)
    if (b.soldiers != null) st.push(`<span class="chip foes">⚔️ ${b.soldiers ? `Soldados: ${b.soldiers}` : 'Soldados derrotados'}${b.hp <= 0 ? ' · jefe derrotado' : ''}</span>`);
    if (b.slow) st.push('<span class="chip slow">🐢 Ralentizado</span>');
    if (b.root) st.push('<span class="chip root">🌿 Inmovilizado</span>');
    if (b.blind) st.push('<span class="chip blind">🌫️ Cegado</span>');
    if (b.mark) st.push('<span class="chip mark">🎯 Marcado</span>');
    const html = st.join('');
    if (html !== this._bbStatus) { this._bbStatus = html; $('bb-status').innerHTML = html; }
  },
  bossAction(text) {
    const el = $('bb-action');
    if (el.textContent !== text) el.textContent = text;
  },
  // members: [{ id, hp, max, ko }]; active: índice; onPick(i)
  setTeamHud(members, active, onPick) {
    const box = $('teamhud');
    const key = members.map((m) => m.id).join(',');
    if (this._teamKey !== key) {
      this._teamKey = key;
      box.innerHTML = '';
      members.forEach((m, i) => {
        const h = HEROES.find((x) => x.id === m.id), el = ELEMENTS[h.element];
        const c = document.createElement('div');
        c.className = 'tcard';
        c.style.setProperty('--cel', el.css);
        c.innerHTML = `<div class="face"><img src="${HUD_FACE(m.id)}" alt="" /></div><div><div class="row1"><span class="nm">${h.name}</span><span class="key">${i === 0 && !IS_TOUCH ? '<kbd>Z</kbd> ◂ ▸ <kbd>X</kbd>' : ''}</span></div><div class="hpbar"><div class="hpfill"></div><div class="hptxt"></div></div></div><span class="ko-tag"></span>`;
        c.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); onPick(i); });
        box.appendChild(c);
      });
    }
    members.forEach((m, i) => {
      const c = box.children[i];
      if (!c) return;
      c.classList.toggle('active', i === active);
      c.classList.toggle('ko', m.ko);
      const pct = m.hp / m.max;
      const f = c.querySelector('.hpfill');
      f.style.width = `${pct * 100}%`;
      f.className = 'hpfill' + (pct < 0.3 ? ' low' : pct <= 0.6 ? ' mid' : '');
      c.querySelector('.hptxt').textContent = `${Math.ceil(m.hp)} / ${m.max}`;
      c.querySelector('.ko-tag').textContent = m.ko ? 'FUERA DE COMBATE' : '';
    });
  },
  hurtTeamCard(i) {
    const c = $('teamhud').children[i];
    if (!c) return;
    c.classList.remove('hurt');
    void c.offsetWidth;
    c.classList.add('hurt');
  },
  battleLog(text, kind = '') {
    const box = $('battlelog');
    const d = document.createElement('div');
    d.className = kind;
    d.textContent = text;
    box.appendChild(d);
    while (box.children.length > 5) box.removeChild(box.firstChild);
    setTimeout(() => d.remove(), 5200);
  },
  /* ---------- energía de las habilidades ---------- */
  setEnergy(v, max) {
    // la energía es el anillo del círculo del héroe (mismo color y símbolo): se vacía al gastar y se rellena con los Blobs
    const ring = $('power-ring');
    ring.style.strokeDashoffset = String(119.4 * (1 - v / max));
    ring.style.opacity = v > 0 ? '1' : '0';
    $('power-btn').title = `Energía: ${Math.round(v)} / ${max}`;
  },
  _energyFx(cls, ms) { const el = $('power-btn'); el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); clearTimeout(this['_en' + cls]); this['_en' + cls] = setTimeout(() => el.classList.remove(cls), ms); },
  energyGain(n, full) {
    $('en-pop').textContent = `+${n}`; this._energyFx('gain', 900); if (full) this._energyFx('charged', 900);
  },
  energyDenied(cost) { $('en-pop').textContent = `Falta energía (${cost})`; this._energyFx('denied', 700); },
  // personas pendientes, animales y huevo bajo el contador principal
  setMission({ remaining, lost, animals, animalTotal, egg }) {
    this._obj('animals', animals, animalTotal);
    const ea = $('obj-animals'); if (ea) ea.style.display = animalTotal > 0 ? '' : 'none';
    this._obj('egg', egg ? 1 : 0, 1);
    const l = $('obj-people-lost'); if (l) l.innerHTML = lost ? `<svg class="ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.409 5.824c-.702.792-1.15 1.496-1.415 2.166l2.153 2.156a.5.5 0 0 1 0 .707l-2.293 2.293a.5.5 0 0 0 0 .707L12 15" /> <path d="M13.508 20.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5a5.5 5.5 0 0 1 9.591-3.677.6.6 0 0 0 .818.001A5.5 5.5 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5z" /></svg> ${lost}` : '';
  },
  // una de las tres tarjetas de objetivo (personas / animales / huevo): cifra, barra de progreso y marca de completado
  _obj(k, n, total) {
    const card = $('obj-' + k), val = $(k === 'people' ? 'hud-rescued' : 'hud-' + k), bar = $('obj-' + k + '-bar');
    if (!card || !val) return;
    const done = total > 0 && n >= total;
    val.innerHTML = done ? `<svg class="ic-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg><span>${n}/${total}</span>` : `${n}<span>/${total}</span>`;
    if (bar) bar.style.width = `${total ? Math.round((Math.min(n, total) / total) * 100) : 0}%`;
    card.classList.toggle('done', done);
  },
  /* ---------- vida del héroe ---------- */
  setHeroHp(hp, max) {
    const v = Math.max(0, Math.ceil(hp)), key = `${v}/${max}`;
    if (key === this._hpKey) return;
    this._hpKey = key;
    const pct = Math.max(0, Math.min(1, hp / max));
    $('hp-fill').style.width = `${pct * 100}%`;
    $('hp-ghost').style.width = `${pct * 100}%`;
    $('hp-val').textContent = v;
    $('hp-max').textContent = max;
    const el = $('hp');
    el.classList.remove('ok', 'mid', 'low');
    el.classList.add(hpTier(pct));
    if ($('bag').classList.contains('show')) $('bag-hp').textContent = `${v} / ${max}`;
  },
  _hpFlash(cls, ms) {
    const el = $('hp');
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    clearTimeout(this['_t' + cls]);
    this['_t' + cls] = setTimeout(() => el.classList.remove(cls), ms);
  },
  hpHurt(soft = false) {
    if (soft) { if (!this._softT || performance.now() - this._softT > 400) { this._softT = performance.now(); this._hpFlash('hurt', 350); } return; }
    this._hpFlash('hurt', 350);
    const h = $('hud'); h.classList.add('hurt-edge'); clearTimeout(this._edgeT); this._edgeT = setTimeout(() => h.classList.remove('hurt-edge'), 260);
  },
  hpHeal() { this._hpFlash('heal', 900); },
  hpBlock() { this._hpFlash('block', 500); },

  /* ---------- barras de vida de NPC y escombros (sobre la cabeza, en pantalla) ---------- */
  npcBars(list) {
    const box = $('npcbars');
    this._npc = this._npc || new Map();
    const seen = new Set();
    for (const b of list) {
      let el = this._npc.get(b.t);
      if (!el) {
        el = document.createElement('div');
        el.className = `npcbar${b.prop ? ' prop' : ''}${b.big ? ' big' : ''}${b.ally ? ' ally' : ''}`;
        el.innerHTML = `<div class="nm"></div><div class="bar"><i></i></div>`;
        el.querySelector('.nm').textContent = b.label;
        box.appendChild(el);
        this._npc.set(b.t, el);
      }
      seen.add(b.t);
      el.style.left = `${b.x}px`;
      el.style.top = `${b.y}px`;
      el.querySelector('i').style.width = `${Math.max(0, b.pct) * 100}%`;
    }
    for (const [t, el] of this._npc) if (!seen.has(t)) { el.remove(); this._npc.delete(t); }
  },

  /* ---------- mochila ---------- */
  // onUse(type) → { ok, msg, amt }
  buildBag(bag, onUse, onClose) {
    this._bag = bag;
    const list = $('bag-list');
    list.innerHTML = '';
    for (const type of HEAL_ORDER) {
      const it = HEAL_ITEMS[type];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bag-item';
      b.dataset.type = type;
      b.style.setProperty('--ic', it.color);
      const ico = `<span class="ico">${itemIcon(type)}</span>`;
      const fx = it.flat != null ? `+${it.flat} vida` : `+${Math.round(it.pct * 100)} % vida`;
      b.innerHTML = `${ico}<span class="nm">${it.name}</span><span class="fx">${fx}</span><span class="qty"></span>`;
      b.title = `${it.name}: recupera ${fx} · capacidad ${it.cap}`;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        const r = onUse(type);
        if (r && r.ok) { b.classList.remove('used'); void b.offsetWidth; b.classList.add('used'); }
        else if (r && r.msg) this.bagMsg(r.msg);
        this.bagCounts(this._bag);
      });
      list.appendChild(b);
    }
    $('bag-close').onclick = (e) => { e.preventDefault(); onClose(); };
    $('bag-btn').onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); if (this.onBagToggle) this.onBagToggle(); };
    this.bagCounts(bag);
  },
  bagMsg(text) {
    let m = $('bag').querySelector('.bag-msg');
    if (!m) { m = document.createElement('div'); m.className = 'bag-msg'; $('bag').appendChild(m); }
    m.textContent = text;
    clearTimeout(this._bagMsgT);
    this._bagMsgT = setTimeout(() => { m.textContent = ''; }, 1800);
  },
  bagCounts(bag) {
    if (!bag) return;
    this._bag = bag;
    let total = 0;
    for (const b of $('bag-list').children) {
      const type = b.dataset.type, n = bag.count(type), cap = bag.cap(type);
      total += n;
      const q = b.querySelector('.qty');
      q.textContent = `${n}/${cap}`;
      q.classList.toggle('full', n >= cap);
      b.classList.toggle('empty', n <= 0);
    }
    const t = $('bag-total');
    if (t.textContent !== String(total)) {
      t.textContent = total;
      const btn = $('bag-btn'); btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump');
    }
    t.classList.toggle('zero', total === 0);
  },
  bagOpen(on, hp, max) {
    $('bag').classList.toggle('show', on);
    $('bag').setAttribute('aria-hidden', on ? 'false' : 'true');
    $('bag-btn').classList.toggle('open', on);
    if (on) { $('bag-hp').textContent = `${Math.ceil(hp)} / ${max}`; this.bagCounts(this._bag); }
  },
  get bagIsOpen() { return $('bag').classList.contains('show'); },
  bossDefeatedFx() {
    const b = $('bossbar'); b.classList.add('down');
    setTimeout(() => b.classList.remove('down'), 1600);
  },

  // Número flotante en pantalla (x, y en píxeles)
  floatText(x, y, text, kind = 'dmg') {
    const d = document.createElement('div');
    d.className = `floater ${kind}`;
    d.textContent = text;
    d.style.left = `${x}px`;
    d.style.top = `${y}px`;
    $('floaters').appendChild(d);
    setTimeout(() => d.remove(), 1000);
  },
  bossIntro(name, sub) {
    const el = $('bossintro');
    $('bi-name').textContent = name.toUpperCase();
    $('bi-sub').textContent = sub || '';
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  },
  fade(on) { $('fade').classList.toggle('on', on); },

  // PANTALLA DE VICTORIA ante un jefe de zona: título, jefe derrotado, el equipo y las recompensas (una a una)
  // RESCATE TERMINADO → COMBATE FINAL: pantalla de transición entre la fase de rescate y la arena del jefe
  bossTransition(m, on) {
    let el = document.getElementById('bosstrans');
    if (!el) { el = document.createElement('div'); el.id = 'bosstrans'; (document.getElementById('app') || document.body).appendChild(el); }
    if (on) {
      el.innerHTML = `<div class="bt-card"><div class="bt-k">✔ MISIÓN DE RESCATE COMPLETADA</div><div class="bt-t">COMIENZA EL COMBATE FINAL</div><div class="bt-b">${m.bossName || 'Jefe de zona'}</div><div class="bt-s">${m.bossTitle || ''}</div></div>`;
      el.style.setProperty('--wc', m.color || '#ffd45a');
    }
    el.classList.toggle('show', !!on);
  },
  bossVictory(d, onContinue) {
    let el = document.getElementById('bossvictory');
    if (!el) { el = document.createElement('div'); el.id = 'bossvictory'; document.getElementById('app')?.appendChild(el) || document.body.appendChild(el); }
    const team = d.team.map((m) => {
      const h = HEROES.find((x) => x.id === m.id), pct = Math.max(0, Math.round((m.hp / (m.max || 100)) * 100)), el2 = ELEMENTS[h.element];
      return `<div class="bv-hero${m.ko ? ' ko' : ''}" style="--ec:${el2.css}"><div class="bv-retrato"><img src="${HUD_FACE(m.id)}" alt="${h.name}"/></div><b>${h.name}</b><em>${el2.icon} ${el2.name}</em><span class="bv-hp"><i style="width:${pct}%"></i></span><small>${m.ko ? 'K.O.' : `${Math.round(m.hp)} / ${m.max || 100}`}</small></div>`;
    }).join('');
    const rw = d.rewards.map((r, i) => `<li class="${i === 0 ? 'legend' : ''}" style="animation-delay:${0.7 + i * 0.22}s"><span class="ic">${iconoDe(r.icon)}</span><span class="tx">${r.text}</span><b>${r.value || ''}</b></li>`).join('');
    el.innerHTML = `<div class="res-fx">${particulas(26)}</div><div class="bv-card">
      <div class="bv-rays"></div>
      <div class="bv-kicker"><span>¡VICTORIA!</span></div>
      <h2>JEFE DE ZONA DERROTADO</h2>
      <div class="bv-cuerpo">
        <div class="bv-quien">
          <div class="bv-boss"><span class="bv-bicon">${d.icon}</span><div><b>${d.name}</b><small>${d.title || ''}</small></div></div>
          <div class="bv-team">${team}</div>
        </div>
        <div class="bv-botin">
          <div class="bv-rtitle">RECOMPENSAS</div>
          <ul class="bv-rewards">${rw}</ul>
        </div>
      </div>
      <button class="btn primary bv-go" style="animation-delay:${0.9 + d.rewards.length * 0.22}s">CONTINUAR ▶</button>
    </div>`;
    el.querySelectorAll('.bv-rewards b').forEach((n, i) => { const m = /^\+(\d+)$/.exec(n.textContent); if (m) contar(n, +m[1], (v) => '+' + v, 900 + i * 220, 700); });
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    const go = el.querySelector('.bv-go');
    let done = false;
    const finish = () => { if (done) return; done = true; el.classList.remove('show'); window.removeEventListener('keydown', onKey); onContinue && onContinue(); };
    const onKey = (e) => { if ((e.code === 'Enter' || e.code === 'Space') && performance.now() - t0 > 1500) finish(); };
    const t0 = performance.now();
    go.addEventListener('click', finish);
    window.addEventListener('keydown', onKey);
  },

  /* ---------- misiones ---------- */
  buildMissions(onPick) {
    const box = $('mission-cards');
    box.innerHTML = '';
    const done = Save.completed;
    $('progress-line').innerHTML = `Progreso <b>${done}/${LEVELS.length}</b> · Herramientas: ${Save.items.map((id) => ITEMS[id].icon).join(' ') || '—'}`;
    LEVELS.forEach((m, i) => {
      const unlocked = Save.isUnlocked(m.n);
      const st = Save.stars(m.id);
      const c = document.createElement('div');
      c.className = 'mcard' + (unlocked ? '' : ' locked') + (unlocked && done >= m.n ? ' done' : '');
      const rec = m.best.map((e) => ELEMENTS[e].icon).join(' ');
      const rw = prizeShow(m);
      c.innerHTML = `<div class="m-kicker">${unlocked ? '🔓' : '🔒'} ${m.kicker}</div><div class="m-icon">${m.icon}</div><div class="m-name">${m.name}</div><div class="m-place">${m.place}</div><p>${m.desc}</p>
        <div class="m-meta"><span>Dificultad ${'🔥'.repeat(Math.ceil((m.d ?? m.n) / 2))}</span><span class="m-stars">${[0, 1, 2].map((k) => (k < st ? '⭐' : '☆')).join('')}</span></div>
        <div class="m-meta"><span>Ideal: ${rec}</span><span>Premio: ${rw ? rw.icon : ''}</span></div>
        ${unlocked ? '<button class="btn primary small-play">JUGAR</button>' : `<div class="m-lock">Completa el nivel ${m.n - 1} para desbloquearlo</div>`}`;
      if (unlocked) c.addEventListener('click', () => onPick(i));
      box.appendChild(c);
    });
  },
  markRecommended(mission) {
    [...$('hero-cards').children].forEach((c) => {
      const h = HEROES[Number(c.dataset.idx)];
      c.classList.toggle('rec', !!mission && Save.heroUnlocked(h.id) && (RECOMMENDED[mission.id] || []).includes(h.id));
    });
    $('sel-mission').textContent = mission ? `${mission.icon} ${mission.name}` : '';
  },
  setOverlay(kind, v) {
    const el = $('ov-' + kind);
    if (el) el.style.opacity = String(Math.max(0, Math.min(1, v)));
  },
  setGaugeMode(mission) {
    this.gaugeMission = mission;
    $('gauge-title').textContent = mission ? mission.gauge : 'AGUA';
    $('gauge-fill').style.background = '';
    $('gauge-fill').style.boxShadow = '';
    this.tickEl.innerHTML = '';
  },
  setGauge(g) {
    $('gauge-title').textContent = g.label;
    $('gauge-fill').style.height = `${Math.round(g.pct * 100)}%`;
    $('gauge-fill').style.background = g.danger ? 'linear-gradient(0deg, #b91c1c, #ff6a3a)' : `linear-gradient(0deg, ${g.color}55, ${g.color})`;
    $('gauge-fill').style.boxShadow = `0 0 12px ${g.color}`;
    $('gauge-val').textContent = g.text;
    this.tickEl.innerHTML = '';
  },

  /* ---------- HUD ---------- */
  setHero(h) {
    const el = ELEMENTS[h.element];
    this.setElementColor(el.css);
    $('hud-icon').innerHTML = `<img src="${HUD_FACE(h.id)}" alt="${h.name}" />`;
    $('hud-name').textContent = h.name;
    $('hud-el').textContent = `${el.icon} ${el.name}`;
    $('hud-power-name').textContent = `Q · ${h.power.name}`;
  },
  setPower(ratio, ability) {
    // ratio: 0 = listo, 1 = recién usado
    // (el anillo muestra la ENERGÍA; la recarga de cada habilidad se ve en su casilla de la barra)
    $('power-btn').classList.toggle('ready', ratio <= 0.001);
    if (ability && this._abKey !== ability.id) {
      this._abKey = ability.id;
      $('power-key').textContent = ability.icon;
      $('hud-power-name').textContent = `Q · ${ability.name}`;
      const tp = document.querySelector('.t-power');
      if (tp) tp.textContent = ability.icon;
    }
  },
  setAbilityHero(id, color) { this._abHero = id; this._abColor = color; },
  // primera pulsación de un botón doble: marca breve mientras se espera la segunda
  tapWait(i) { const b = $('skillbar').querySelectorAll('.skill')[i]; if (!b) return; b.classList.remove('wait2'); void b.offsetWidth; b.classList.add('wait2'); },
  setAbilityStates(list) {
    const btns = $('skillbar').querySelectorAll('.skill');
    list.forEach((s, i) => { const b = btns[i]; if (!b) return; b.classList.toggle('noen', s.noen); b.classList.toggle('alt-cd', s.altCd); b.classList.toggle('alt-live', s.altLive); });
  },
  setAbilities(list, index, onPick, onHold) {
    const bar = $('skillbar');
    bar.innerHTML = '';
    this._abKey = null;
    const ROLE = { velocidad: 'VEL', poder: 'PODER', escudo: 'ESCUDO', arma: 'ARMA', especial: 'ESPECIAL' };
    list.forEach((a, i) => {
      if (a.tool && !(list[i - 1] && list[i - 1].tool)) { const sep = document.createElement('i'); sep.className = 'sk-sep'; sep.title = 'Herramientas'; bar.appendChild(sep); } // herramientas: grupo aparte
      const b = document.createElement('button');
      b.className = 'skill' + (i === index ? ' sel' : '') + (a.tool ? ' tool' : '');
      const role = a.role ? `<em class="rl rl-${a.role}">${ROLE[a.role] || ''}</em>` : '';
      const art = a.role && !a.tool ? abilityIcon(this._abHero, a.role, this._abColor) : a.icon;
      const dbl = a.dbl ? `<span class="dbl" title="Doble clic: ${a.dbl.name}">${miniIcon(a.dbl.key)}<small>×2</small></span>` : '';
      b.innerHTML = `<span class="sk">${i < 9 ? i + 1 : i === 9 ? 0 : ''}</span><span class="ic">${art}</span>${role}<i class="cdo"></i><b class="cdt"></b>${dbl}`;
      b.title = `${i < 9 ? i + 1 : i === 9 ? 0 : ''} · ${a.name}${a.dbl ? ' · doble clic: ' + a.dbl.name : ''}${a.role ? ' (' + a.role + ')' : a.tool ? ' (herramienta)' : ''}`;
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); onPick(i); });
      if (a.role === 'arma') {
        // botón ARMA: pulsar = sacarla y atacar · mantener pulsado = guardarla
        b.dataset.role = 'arma';
        b.title += ' · mantener pulsado (o G): guardar el arma';
        let holdT = null;
        const cancel = () => { clearTimeout(holdT); holdT = null; };
        b.addEventListener('pointerdown', () => { cancel(); holdT = setTimeout(() => { holdT = null; if (onHold) onHold(i); }, 550); });
        for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, cancel);
        b.classList.toggle('armed', !!this._weaponOut);
      }
      bar.appendChild(b);
    });
    bar.style.display = list.length > 1 ? 'flex' : 'none';
  },
  // el botón ARMA se ilumina mientras el arma está fuera
  setWeaponOut(on, name) {
    this._weaponOut = on;
    if (name) this._weaponName = name;
    const b = $('skillbar') && $('skillbar').querySelector('.skill[data-role="arma"]');
    if (b) b.classList.toggle('armed', on);
    // EQUIPAMIENTO: botón en pantalla y fila en la mochila para sacar o guardar el arma cuando se quiera
    const nm = this._weaponName || 'Arma';
    let chip = document.getElementById('weaponchip');
    if (!chip && $('hud')) {
      chip = document.createElement('button');
      chip.id = 'weaponchip'; chip.type = 'button'; chip.className = 'weaponchip';
      chip.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.onWeaponToggle) this.onWeaponToggle(); });
      $('hud').appendChild(chip);
    }
    if (chip) {
      chip.classList.toggle('out', on);
      chip.innerHTML = `<span class="wi">${on ? '⚔️' : '🎒'}</span><span class="wt"><b>${nm}</b><small>${on ? 'En la mano' : nm === 'Dos discos' ? 'En la cintura' : 'Guardada en la espalda'}</small></span><span class="wa">${on ? 'Guardar' : 'Equipar'}${IS_TOUCH ? '' : ' <kbd>G</kbd>'}</span>`;
    }
    let row = document.getElementById('bag-weapon');
    if (!row && $('bag-list')) {
      row = document.createElement('div');
      row.id = 'bag-weapon'; row.className = 'bag-weapon';
      $('bag-list').parentNode.insertBefore(row, $('bag-list'));
    }
    if (row) {
      row.innerHTML = `<span class="ico">${abilityIcon(this._abHero, 'arma', this._abColor)}</span><span class="nm">${nm}<small>${on ? 'Equipada' : 'Guardada · siempre en tu equipo'}</small></span><button type="button" class="btn small">${on ? 'Guardar' : 'Equipar'}</button>`;
      row.querySelector('button').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.onWeaponToggle) this.onWeaponToggle(); });
      row.classList.toggle('out', on);
    }
  },
  selectAbilityUI(i) {
    [...$('skillbar').querySelectorAll('.skill')].forEach((b, k) => b.classList.toggle('sel', k === i));
    this._abKey = null;
  },
  // r: fracción de recarga (1 = recién usado) · secs: segundos que faltan · live: poder activo que admite otra pulsación
  setAbilityCds(arr, secs = [], live = [], act = []) {
    const btns = $('skillbar').querySelectorAll('.skill');
    arr.forEach((r, i) => {
      const b = btns[i];
      if (!b) return;
      const el = b.querySelector('.cdo'), tx = b.querySelector('.cdt');
      if (el) el.style.height = `${Math.round(Math.max(0, Math.min(1, r)) * 100)}%`;
      const s = secs[i] || 0;
      if (tx) tx.textContent = s > 0.05 ? (s < 9.95 ? s.toFixed(1) : String(Math.ceil(s))) : '';
      const cooling = s > 0.05;
      if (b._cool && !cooling) { b.classList.remove('ready-flash'); void b.offsetWidth; b.classList.add('ready-flash'); } // ¡listo otra vez!
      b._cool = cooling;
      b.classList.toggle('cooling', cooling);
      b.classList.toggle('live', !!live[i]);
      // ACTIVA: borde luminoso y una barra que se vacía con el tiempo que le queda
      const a = act[i] || 0;
      b.classList.toggle('active', a > 0);
      let bar = b.querySelector('.actb');
      if (a > 0 && !bar) { bar = document.createElement('i'); bar.className = 'actb'; b.appendChild(bar); }
      if (bar) bar.style.width = `${Math.round(Math.min(1, a) * 100)}%`;
    });
  },
  setRescued(n, total) {
    this._obj('people', n, total);
  },
  // contadores separados de personas y animales salvados
  setRescueKinds(p, pt, a, at) {
    this._obj('people', p, pt); this._obj('animals', a, at);
  },
  setTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const el = $('hud-time');
    el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    el.classList.toggle('low', s <= 30);
  },
  // cronómetro detenido (visión del Lince): se queda quieto y se tiñe de verde-dorado con ⏸
  timeFrozen(on) {
    const el = $('hud-time');
    if (el) el.classList.toggle('frozen', !!on);
  },
  setScore(v) {
    $('score-val').textContent = v.toLocaleString('es-ES');
  },
  setCarry(list, cap) {
    const row = $('carry-row');
    row.innerHTML = '';
    for (let i = 0; i < cap; i++) {
      const d = document.createElement('div');
      d.className = 'carry-slot' + (list[i] ? ' full' : '');
      d.textContent = list[i] ? list[i].info.icon : '';
      row.appendChild(d);
    }
    if (list.length) {
      const e = document.createElement('div');
      e.className = 'escort-pill';
      e.textContent = `ESCOLTA ${list.length} · CÁPSULAS ${Math.min(3, list.length)}`;
      row.appendChild(e);
    }
  },
  setWater(level, maxLevel, victims) {
    const pct = Math.min(1, level / maxLevel);
    $('gauge-fill').style.height = `${pct * 100}%`;
    $('gauge-val').textContent = `${level.toFixed(1)} m`;
    // marcas de altura de las personas que faltan por rescatar
    this.tickEl.innerHTML = '';
    for (const v of victims) {
      if (v.state === 'delivered' || v.state === 'carried') continue;
      const t = document.createElement('div');
      t.className = 'tick' + (level > v.platformY - 0.8 ? ' danger' : '');
      t.style.bottom = `${Math.min(1, Math.max(0, v.platformY / maxLevel)) * 100}%`;
      this.tickEl.appendChild(t);
    }
  },
  prompt(html) {
    const el = $('prompt');
    if (!html) {
      el.classList.remove('show');
      return;
    }
    if (el.dataset.k !== html) {
      el.innerHTML = html;
      el.dataset.k = html;
    }
    el.classList.add('show');
  },
  banner(cls, title, sub = '') {
    const el = $('banner');
    el.className = `banner ${cls}`;
    el.innerHTML = `<div class="b1">${title}</div><div class="b2">${sub}</div>`;
    void el.offsetWidth;
    el.classList.add('show');
  },
  alert(text, ms = 4500) {
    const el = $('alert');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this._alertT);
    this._alertT = setTimeout(() => el.classList.remove('show'), ms);
  },
  alertOff() {
    clearTimeout(this._alertT);
    $('alert').classList.remove('show');
  },
  clickHint(on) {
    $('click-hint').style.display = on ? 'block' : 'none';
  },
  lightning(v) {
    $('lightning').style.opacity = String(v);
  },

  updateEdges(camera, items) {
    const box = $('edge-markers');
    const W = box.clientWidth, H = box.clientHeight;
    const used = new Set();
    const v = new THREE.Vector3();
    for (const it of items) {
      used.add(it.id);
      let e = this.edges[it.id];
      if (!e) {
        e = document.createElement('div');
        e.className = 'edge' + (it.safe ? ' safe' : '');
        e.innerHTML = '<div class="arrow">➤</div><div class="dist"></div>';
        box.appendChild(e);
        this.edges[it.id] = e;
      }
      v.set(it.x, it.y, it.z).project(camera);
      let nx = v.x, ny = v.y;
      const behind = v.z > 1;
      if (behind) { nx = -nx; ny = -ny; }
      const on = !behind && Math.abs(nx) < 0.9 && Math.abs(ny) < 0.86;
      if (on) {
        e.style.display = 'none';
        continue;
      }
      e.style.display = 'grid';
      let dx = nx * (W / 2), dy = -ny * (H / 2);
      const m = 62;
      const k = Math.min((W / 2 - m) / Math.max(1e-3, Math.abs(dx)), (H / 2 - m) / Math.max(1e-3, Math.abs(dy)));
      dx *= k; dy *= k;
      e.style.left = `${W / 2 + dx}px`;
      e.style.top = `${H / 2 + dy}px`;
      e.firstChild.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      e.lastChild.textContent = `${Math.round(it.dist)} m`;
      e.lastChild.style.color = it.urgent ? '#ff6a6a' : '#fff';
    }
    for (const id in this.edges) {
      if (!used.has(Number(id)) && !used.has(id)) this.edges[id].style.display = 'none';
    }
  },
  clearEdges() {
    for (const id in this.edges) this.edges[id].remove();
    this.edges = {};
  },

  /* ---------- CAÍDA AL VACÍO: oscurecimiento progresivo y pantalla de derrota propia ---------- */
  voidEl() {
    if (this._void) return this._void;
    const st = document.createElement('style');
    st.textContent = `
#void-fall{position:fixed;inset:0;z-index:70;pointer-events:none;display:none;font-family:inherit}
#void-fall.on{display:block}
#void-fall .vf-dark{position:absolute;inset:0;background:#000;opacity:0;animation:vfDark 2.9s ease-in forwards}
#void-fall .vf-vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 20%,rgba(0,0,0,.65) 62%,#000 95%);opacity:0;animation:vfVig 2.2s ease-in forwards}
#void-fall .vf-flash{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(255,235,220,.9),rgba(255,70,50,.5) 45%,rgba(0,0,0,0) 75%);opacity:0;animation:vfFlash .9s ease-out 1.65s both}
#void-fall .vf-bar{position:absolute;left:0;right:0;height:11vh;background:#000;transform:scaleY(0);animation:vfBar .9s ease-out forwards}
#void-fall .vf-bar.t{top:0;transform-origin:top}#void-fall .vf-bar.b{bottom:0;transform-origin:bottom}
#void-fall .vf-box{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;gap:16px;pointer-events:auto;background:#000}
#void-fall.done .vf-dark{animation:none;opacity:1}
#void-fall.done .vf-vig,#void-fall.done .vf-flash,#void-fall.done .vf-bar{display:none}
#void-fall.done .vf-box{display:flex}
#void-fall h1{margin:0;font-size:clamp(28px,6.4vw,66px);letter-spacing:.18em;color:#f2ede6;text-shadow:0 0 30px rgba(255,70,50,.6);animation:vfTitle 1.6s cubic-bezier(.2,.7,.2,1) both}
#void-fall h2{margin:0;font-size:clamp(16px,3vw,30px);letter-spacing:.5em;color:#ff5a48;font-weight:800;opacity:0;animation:vfSub 1.1s ease-out 1.05s both}
#void-fall .vf-row{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:14px;opacity:0;animation:vfSub .9s ease-out 1.9s both}
@keyframes vfDark{0%{opacity:0}30%{opacity:.25}75%{opacity:.8}100%{opacity:1}}
@keyframes vfVig{from{opacity:0}to{opacity:1}}
@keyframes vfFlash{0%{opacity:0}12%{opacity:1}100%{opacity:0}}
@keyframes vfBar{to{transform:scaleY(1)}}
@keyframes vfTitle{0%{opacity:0;letter-spacing:.7em;filter:blur(8px)}100%{opacity:1;letter-spacing:.18em;filter:none}}
@keyframes vfSub{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}`;
    document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'void-fall';
    el.innerHTML = `<div class="vf-dark"></div><div class="vf-vig"></div><div class="vf-flash"></div><div class="vf-bar t"></div><div class="vf-bar b"></div>
<div class="vf-box"><h1>HAS CAÍDO AL VACÍO</h1><h2>MISIÓN FALLIDA</h2>
<div class="vf-row"><button id="vf-retry" class="btn primary">↻ VOLVER A INTENTAR</button><button id="vf-menu" class="btn">Menú</button></div></div>`;
    document.body.appendChild(el);
    return (this._void = el);
  },
  voidFallStart() {
    const el = this.voidEl(); el.classList.remove('on', 'done'); void el.offsetWidth; el.classList.add('on');
    el.querySelectorAll('.vf-dark,.vf-vig,.vf-flash,.vf-bar').forEach((n) => { n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; }); // reinicia las animaciones en cada caída
  },
  showVoidDefeat() {
    const el = this.voidEl();
    el.classList.add('on', 'done');
    const box = el.querySelector('.vf-box');
    box.querySelectorAll('h1,h2,.vf-row').forEach((n) => { n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; }); // el título entra y, tras el silencio, «MISIÓN FALLIDA»
    const go = (id) => { this.hideVoid(); const b = document.getElementById(id); if (b) b.click(); };
    el.querySelector('#vf-retry').onclick = () => go('btn-again');
    el.querySelector('#vf-menu').onclick = () => go('btn-menu2');
  },
  hideVoid() { if (this._void) this._void.classList.remove('on', 'done'); },

  /* ---------- resultados, recompensa e inventario ---------- */
  showResults(d) {
    $('end-mission').textContent = d.level ? `${d.level.icon} ${d.level.name}` : '';
    $('end-kicker').textContent = d.success ? 'MISIÓN COMPLETADA' : d.teamLost ? 'DERROTA' : d.failReason ? 'MISIÓN FALLIDA' : 'SE ACABÓ EL TIEMPO';
    $('end-kicker').classList.toggle('fail', !d.success);
    $('end-title').textContent = d.success
      ? (d.rescued >= d.total ? `¡Increíble, ${d.heroName}! Has salvado a todos.` : `¡Bien hecho, ${d.heroName}! Misión superada.`)
      : d.teamLost ? 'Los tres héroes han caído ante el Jefe de Zona. ¡Inténtalo de nuevo!' : d.failReason || `${d.level ? d.level.failTitle : 'El tiempo se agotó'}. Necesitas 2 estrellas para superar el mundo.`;
    $('end-stars').innerHTML = [0, 1, 2].map((i) => estrellaGrande(i < d.stars, i)).join('');
    const fin = $('end');
    fin.dataset.estrellas = String(d.stars);
    fin.classList.toggle('derrota', !d.success);
    fin.querySelector('.res-fx').innerHTML = d.success ? particulas(d.stars >= 3 ? 34 : 18) : '';
    const pct = d.total ? Math.floor((d.rescued * 100) / d.total) : 0;
    $('end-goal').innerHTML = `<span class="g ${pct >= 100 ? 'ok' : ''}"><b>${pct} %</b> de personas rescatadas (${d.rescued}/${d.total})</span> <span class="g ${d.egg ? 'oro' : ''}">Huevo: <b>${d.egg ? '🥚 conseguido' : 'no conseguido'}</b></span>${d.success ? '' : ' <span class="g">Hacen falta 2 estrellas</span>'}`;
    $('end-people').textContent = String(d.people);
    $('end-animals').textContent = String(d.animals);
    $('end-score').textContent = d.score.toLocaleString('es-ES');
    $('end-eco').textContent = String(d.eco);
    const sec = Math.round(d.time);
    $('end-time').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    $('end-rescued').textContent = `${d.rescued}/${d.total}`;
    $('end-tips').textContent = String(d.learned.length);
    $('end-reward').innerHTML = d.reward
      ? `<div class="rw-card"><div class="rw-ic">${d.reward.icon}</div><div><div class="rw-k">🎁 NUEVA RECOMPENSA</div><b>${d.reward.name}</b><p>${d.reward.func}</p><small>No sustituye a tu poder: es una habilidad adicional (teclas 1, 2, 3…)</small></div></div>`
      : '';
    if (d.prize) $('end-reward').innerHTML += `<div class="rw-card prize" style="--pc:${d.prize.color}"><div class="rw-ic">${d.prize.icon}</div><div><div class="rw-k">🏆 PREMIO DESBLOQUEADO</div><b>${d.prize.name}</b><p>${d.prize.desc}</p><small>${d.prize.how} Lo encuentras en 🎒 Mochila → Premios.</small></div></div>`;
    $('end-unlock').innerHTML = (d.unlockedNext && d.nextLevel
      ? `<div class="un-card">🔓 <b>¡NUEVO NIVEL DESBLOQUEADO!</b><span>${d.nextLevel.icon} ${d.nextLevel.name}</span></div>`
      : '') + (d.newHero ? `<div class="un-card">🦁 <b>¡HAS RESCATADO A VOYA!</b><span>Ya puedes elegirla en la selección de héroes</span></div>` : '');
    $('end-badges').innerHTML = (d.newBadges || []).map((b) => `<span class="badge new">${b.icon} ${b.name}</span>`).join('');
    $('end-learn').innerHTML = d.learned.length ? d.learned.slice(0, 8).map((t) => `<li>${t}</li>`).join('') : '<li>Lee los carteles y presta atención a los consejos durante la misión.</li>';
    const nb = $('btn-next');
    nb.style.display = d.hasNext ? '' : 'none';
    nb.textContent = 'CONTINUAR AL SIGUIENTE NIVEL ▶';
    $('end').scrollTop = 0;
    const celebrar = () => {
      this.showScreen('end');
      [['end-people', d.people], ['end-animals', d.animals], ['end-score', d.score], ['end-eco', d.eco]].forEach(([id, v], i) => contar($(id), v, (x) => (id === 'end-score' ? x.toLocaleString('es-ES') : String(x)), 900 + i * 180));
    };
    if (d.reward) this.showReveal(d.reward, d.nextLevel && d.unlockedNext ? d.nextLevel : null, celebrar);
    else celebrar();
  },
  showReveal(item, nextLevel, done) {
    $('reveal-icon').textContent = item.icon;
    $('reveal-name').textContent = item.name;
    $('reveal-func').textContent = item.func;
    $('reveal-unlock').textContent = nextLevel ? `🔓 ¡Nuevo nivel desbloqueado! ${nextLevel.icon} ${nextLevel.name}` : '';
    this.showScreen('reveal');
    $('btn-reveal').onclick = () => done();
  },
  showLevelIntro(level) {
    const [num, ...rest] = String(level.kicker || '').split(' · ');
    $('li-kicker').textContent = rest.length ? num : level.kicker;
    $('li-icon').textContent = level.icon;
    $('li-name').textContent = level.name;
    $('li-name').dataset.name = level.name;
    $('li-place').textContent = level.place;
    $('li-desc').textContent = level.desc;
    $('li-mech').innerHTML = `<b>PELIGRO</b>${level.mechanic}`;
    const rw = prizeShow(level), lvl = Math.ceil((level.d ?? level.n) / 2);
    $('li-diff').innerHTML = `<b>DIFICULTAD</b><span class="li-pips">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= lvl ? 'on' : ''}"></i>`).join('')}</span>${rw ? `<span class="li-premio"><b>PREMIO</b>${rw.icon} ${rw.name}</span>` : ''}`;
    $('li-progress').style.width = '4%';
    $('li-progress').parentNode.dataset.p = '4%';
    $('li-msg').textContent = 'Cargando el escenario 3D…';
    const scr = $('levelintro');
    // color oficial del mundo; si es casi negro (Apocalia), el acento se aclara mezclándolo con blanco para que se lea
    const lc = new THREE.Color(level.color || '#ffb347'), lum = 0.2126 * lc.r + 0.7152 * lc.g + 0.0722 * lc.b;
    if (lum < 0.12) lc.lerp(new THREE.Color(0xffffff), 0.55);
    scr.style.setProperty('--lc', '#' + lc.getHexString());
    // fondo: las capturas reales del mundo (img/worlds/<id>_1..3) se suceden con un movimiento lento de cámara
    const bg = $('li-bg');
    bg.className = 'li-bg ' + level.scenario;
    const shots = [...bg.querySelectorAll('.li-shot')];
    let k = 0;
    const show = () => { const a = shots[k % 2], b = shots[(k + 1) % 2]; a.src = `/img/worlds/${level.id}_${(k % 3) + 1}.jpg`; a.classList.remove('on'); void a.offsetWidth; a.classList.add('on'); b.classList.remove('on'); k++; };
    clearInterval(this._liTimer);
    shots.forEach((im) => { im.classList.remove('on'); im.onerror = () => { im.style.visibility = 'hidden'; }; im.style.visibility = ''; });
    show();
    this._liTimer = setInterval(show, 3600);
    // su isla en 3D, flotando
    const art = $('li-art');
    art.style.visibility = '';
    art.onerror = () => { art.style.visibility = 'hidden'; };
    art.src = `/img/islands/${level.id}.webp`;
    scr.classList.remove('play'); void scr.offsetWidth; scr.classList.add('play');
    this.showScreen('levelintro');
    ajustarFicha();
  },
  levelIntroProgress(p, msg) {
    $('li-progress').style.width = `${Math.round(p * 100)}%`;
    $('li-progress').parentNode.dataset.p = `${Math.round(p * 100)}%`;
    if (msg) $('li-msg').textContent = msg;
  },
};

/* Ficha de entrada a un mundo: si el panel es más alto que su zona (ventanas muy bajas), se reduce entero,
   nunca invade la barra de carga. En vertical la columna ya se reparte sola. */
function ajustarFicha() {
  const scr = document.getElementById('levelintro'), box = scr && scr.querySelector('.li-box'), art = document.getElementById('li-art');
  if (!box || !art || !scr.classList.contains('show')) return;
  box.style.removeProperty('--fit');
  if (window.innerWidth < window.innerHeight) return;
  const k = Math.min(1, art.offsetHeight / box.offsetHeight);
  if (k < 1) box.style.setProperty('--fit', k.toFixed(3));
}
if (typeof window !== 'undefined') { window.addEventListener('resize', ajustarFicha); document.fonts?.ready.then(ajustarFicha); }

/* Ajuste proporcional de la columna superior central: si entre el panel del héroe y el minimapa no cabe, se reduce el
   bloque entero (nunca se solapa). Se recalcula al cambiar el tamaño de la ventana o el contenido de los paneles. */
function fitHudCenter() {
  const c = document.getElementById('hud-center'), top = c && c.querySelector('.hud-top');
  const reset = () => { document.documentElement.style.removeProperty('--hud-bottom'); if (c) { c.style.removeProperty('--hk'); c.style.removeProperty('left'); c.style.removeProperty('top'); } };
  if (!c || !top || !c.offsetWidth) return reset();
  const hero = document.getElementById('hud-hero'), map = document.querySelector('.minimap-wrap');
  const W = window.innerWidth, H = window.innerHeight, w = top.offsetWidth;
  const hr = hero && hero.offsetWidth ? hero.getBoundingClientRect() : null, mr = map && map.offsetWidth ? map.getBoundingClientRect() : null;
  const hl = hr ? hr.right : 0, ml = mr ? mr.left : W, M = 14;
  let k = 1, cx = W / 2, y = 16;
  const half = Math.min(W / 2 - hl, ml - W / 2) - M;            // centrada en pantalla
  if (half * 2 >= w) { /* cabe: tamaño completo, centrada */ }
  else {
    const free = ml - hl - 2 * M;                                  // entre el panel del héroe y el minimapa
    if (free / w >= 0.8 || H < 600) { k = free / w; cx = (hl + ml) / 2; }   // se desplaza al hueco y se reduce un poco
    else {                                                         // pantalla estrecha y alta: la columna baja bajo el panel del héroe
      y = (hr ? hr.bottom : 16) + 10;
      const free2 = ml - M - 2 * M; k = free2 / w; cx = M + free2 / 2 + M / 2;
    }
  }
  k = Math.max(0.55, Math.min(1, k));
  c.style.setProperty('--hk', k.toFixed(3)); c.style.left = `${Math.round(cx)}px`; c.style.top = `${Math.round(y)}px`;
  document.documentElement.style.setProperty('--hud-bottom', `${Math.round(c.getBoundingClientRect().bottom)}px`);   // los avisos de evento salen justo debajo de la columna
}
function initHudFit() {
  fitHudCenter();
  window.addEventListener('resize', fitHudCenter);
  if (window.ResizeObserver) { const ro = new ResizeObserver(fitHudCenter); for (const q of ['#hud-hero', '.hud-top', '.minimap-wrap', '#skillbar', '#hud-center']) { const e = document.querySelector(q); if (e) ro.observe(e); } }
}
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHudFit); else initHudFit(); }
