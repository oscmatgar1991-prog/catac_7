import { dialogo } from './voces/director.js';
import * as THREE from 'three';
import { IS_TOUCH } from './platform.js';
import { Save } from './save.js';
import { Audio3D as audio } from './audio.js';
import { ui } from './ui.js';
import { ITEMS } from './items.js';
import { Xochi, NOMBRE } from './xochi.js';
import { expandir, elementoDe } from './guia_controles.js';
import { Centinela } from './guia_alertas.js';
import { LECCIONES, ATASCOS, CELEBRA, ENTREGA, HERIDO, ANIMO, CHISTES } from './guia_lecciones.js';
import { Curso, BASICAS, PASOS } from './guia_curso.js';
import { botonesHeroe } from './guia_manual.js';
import { retratoDe } from './guia_retrato.js';

/* ======================================================================
   XOCHI · GUÍA INTERACTIVA
   Una ajolote mágica que aparece justo antes de que el jugador necesite una mecánica, la explica con los controles REALES de
   su plataforma, espera a que la haga, celebra con él y se va. Nunca se queda en pantalla ni repite lo que ya se sabe.
   · Progreso guardado (Save.guide): qué ya ha enseñado, si las ayudas están desactivadas, partidas jugadas.
   · Primeros pasos: va más seguida (intensivo). Cuando ya domina lo básico solo aparece ante mecánicas nuevas, si se
     atasca varias veces o para celebrar (discreto).
   · Se omite con la tecla H (ordenador) o tocando «Omitir» (móvil). Tres omisiones seguidas la apagan; también se
     desactiva desde Pausa → «Ayudas de Emra».
   · Reacciones propias: celebra cada entrega, se asusta si te hieren, bosteza si pasa mucho tiempo y suelta alguna broma.
   No cambia poderes, físicas ni cámara: solo observa el estado del juego y dibuja su tarjeta y su modelo.
   ====================================================================== */
const MARGEN = 0.25;                       // cada cuánto se evalúa qué enseñar (s)
// Emra está oculta por defecto: tras decir su mensaje solo espera un instante a que el jugador lo haga y se despide
const ESPERA_MAX = 6;
const RITMO = { intensivo: 30, discreto: 75 }; // pausa mínima entre apariciones
const CHISTE = { intensivo: 150, discreto: 480 };
const MAX_OFERTAS = 3;

// separa un texto con iconos en piezas (letra a letra o icono entero) para escribirlo poco a poco
function piezas(html) {
  const out = [], re = /<kbd[^>]*>.*?<\/kbd>|<span class="gt">.*?<\/span>|<span class="gi">.*?<\/span>|<b class="gn">.*?<\/b>|./gs;
  for (const m of html.matchAll(re)) out.push(m[0]);
  return out;
}
const elegir = (l) => l[Math.floor(Math.random() * l.length)];

export class Guia {
  constructor(game) {
    if (Guia.actual) Guia.actual.dispose(); // main.js crea un Game por mundo: solo puede haber una guía (una tarjeta, una tecla H)
    Guia.actual = this;
    this.g = game;
    this.x = new Xochi(game);
    this.n = this.contadores();
    this.cur = null;
    this.t = 0; this.eval = 0; this.finT = -99; this.apareT = 0; this.reacT = -99; this.chisteT = 0;
    this.ofertas = {}; this.fallos = {}; this.cola = [];
    this.sesion = new Set();
    this.curso = new Curso(); this.ultimo = null; this.sinMover = 0;
    this.v3 = new THREE.Vector3(); this.v4 = new THREE.Vector3(); this.ax = null; this.ay = 0; this.cw = 300; this.ch = 80; this.cT = 0; this.vel = 0;
    this.hp = 1; this.hpT = 0; this.herT = -99;
    this.crearTarjeta(); this.crearFoco();
    this.alT = {}; this.alN = {}; this.alLast = -99;
    this.cent = new Centinela(this);   // vigila peligros, enemigos, huevos y pistas (solo observa)
    // H: omitir lo que está diciendo (ordenador). Tecla libre: no la usa ninguna otra acción del juego.
    // Enter: «Entendido» en las explicaciones · J: repetir · H: omitir el paso. Ninguna de las tres la usa otra acción en partida.
    this.onKey = (e) => {
      if (e.repeat || this.g.state !== 'playing' || document.getElementById('pause')?.classList.contains('show')) return;
      if (e.code === 'KeyH' && this.cur) this.omitir();
      else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && this.cur) this.entendido();
      else if (e.code === 'KeyJ') this.repetirUltimo();
    };
    // sin energía: se explica por qué no ha salido (se engancha una sola vez al aviso que ya da el juego)
    if (!ui.__sinEnergia) { const o = ui.energyDenied.bind(ui); ui.energyDenied = (cost) => { o(cost); Guia.actual?.sinEnergia(cost); }; ui.__sinEnergia = true; }
    window.addEventListener('keydown', this.onKey);
    // el sonido de recoger un Blob avisa aquí (sin tocar cada mundo)
    audio.onBlob = () => this.evento('blob');
    // cada vez que el jugador usa una habilidad se anota (solo observa; no altera el uso)
    const usar = game.useAbility.bind(game);
    game.useAbility = (...a) => {
      const ab = game._forced || game.abilities[game.abIndex]; // la habilidad seleccionada (la 1 es la velocidad)
      const e0 = game.energy ? game.energy.v : 0;
      const r = usar(...a);
      // solo cuenta como «hecho» si la habilidad salió de verdad (gastó energía). Sacar el arma, por ejemplo, no es atacar.
      const salio = r && ab && (ab.tool || ab.key === 'mirage' || (game.energy && game.energy.v < e0));
      if (salio) {
        this.cent.notaHabilidad(ab);
        this.n.habilidades++;
        if (ab.role === 'velocidad') this.n.velocidad++;
        else if (ab.role === 'poder') this.n.poderes++;
        else if (ab.role === 'escudo') this.n.escudos++;
        else if (ab.role === 'especial') this.n.especiales++;
        else if (ab.role === 'arma') { this.n.ataques++; if (game.weapons && game.weapons.comboStep === 2) this.n.remates++; }
      }
      return r;
    };
  }

  sinEnergia(cost) {
    const v = this.g.energy ? Math.floor(this.g.energy.v) : 0;
    this.alerta('sin_energia', [`Te falta energía: eso cuesta ${cost} y tienes ${v}. Recoge Blobs (+20) para recargar.`], { gesto: 'duda', voz: 'duda', prio: 4, cd: 25, senala: 'css:#power-btn' });
  }
  entendido() { const cu = this.cur; if (!cu || !cu.L.curso || !cu.L.info) return; if (cu.fase !== 'espera') { cu.i = cu.piezas.length; return; } this.celebrar(cu); }
  repetirUltimo() {
    const cu = this.cur;
    if (cu) { cu.i = 0; cu.tt = 0; cu.ft = 0; if (cu.fase === 'espera') cu.fase = 'escribe'; return; }
    if (this.ultimo) { if (this.ultimo.paso) this.curso.repetir(this.ultimo.paso); else this.decir('repite', this.ultimo.html, { gesto: 'asentir' }); this.finT = -99; }
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    if (this.cent) this.cent.dispose();
    this.x.desmontar();
    if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
    if (this.foco && this.foco.parentNode) this.foco.parentNode.removeChild(this.foco);
  }

  get save() { return Save.guide; }
  get off() { return !!this.save.off; }
  get modo() { return Object.keys(this.save.taught).length < 5 ? 'intensivo' : 'discreto'; }

  contadores() { return { dist: 0, yaw: 0, saltos: 0, corre: 0, ataques: 0, remates: 0, buceos: 0, blobs: 0, rescates: 0, entregas: 0, escombros: 0, habilidades: 0, velocidad: 0, poderes: 0, escudos: 0, especiales: 0, conduce: 0 }; }

  /* ---------- ciclo de vida ---------- */
  // nueva misión: se limpia el estado de la partida (lo aprendido se conserva)
  reset() {
    this.x.desmontar(); this.senalar(null);
    this.ocultar(true);
    this.cur = null; this.cola = [];
    this.n = this.contadores();
    this.t = 0; this.eval = 0; this.finT = -99; this.apareT = 0; this.reacT = -99; this.chisteT = 0;
    this.ofertas = {}; this.fallos = {}; this.sesion = new Set();
    this.alT = {}; this.alN = {}; this.alLast = -99; this.cent.vistos.clear(); this.cent.golpes = []; this.cent.t = 0; this.cent.progT = 0; this.cent.pistaT = 0;
    this.last = null; this.hp = 1; this.sinMover = 0; this.ultimo = null;
    this.curso.migrar(); this.curso.nuevaMision();
    if (this.save.plays === 0) for (const id of Save.items) if (ITEMS[id] && !ITEMS[id].passive && !this.save.tools.includes(id)) this.save.tools.push(id); // las herramientas que ya tenía no se anuncian como nuevas
    this.save.plays++; Save.saveGuide();
    if (!this.off) this.x.cargar();
  }

  setOff(v) {
    this.save.off = !!v; this.save.skips = 0; Save.saveGuide();
    if (v) this.cerrar(true);
    else if (this.g.state === 'playing') this.decir('vuelta', '¡Hola otra vez! Aquí me tienes para lo que necesites.', { gesto: 'saludo', voz: 'hola' });
  }

  /* ---------- eventos del juego ---------- */
  evento(id) {
    const n = this.n;
    if (id === 'rescate') n.rescates++;
    else if (id === 'entrega') {
      n.entregas++;
      if (!this.off && !this.cur && this.t - this.reacT > (this.modo === 'intensivo' ? 8 : 25)) this.decir('entrega', elegir(ENTREGA), { gesto: 'alegria', voz: 'alegria', alegre: true });
    } else if (id === 'escombros') n.escombros++;
    else if (id === 'blob') {
      n.blobs++;
      if (this.curso.activo) return;
      if (!this.off && !this.sesion.has('blob') && !this.save.taught.blob && !this.cur) {
        this.sesion.add('blob'); this.save.taught.blob = 1; Save.saveGuide();
        this.decir('blob', '¡Un Blob! Se recogen solos al pasar por encima. ¡Colecciónalos todos!', { gesto: 'salto', voz: 'alegria' });
      }
    } else if (id === 'jefe_vencido') {
      if (!this.off) this.decir('jefe', '¡Lo lograste! ¡Qué héroe tan increíble!', { gesto: 'alegria', voz: 'alegria', alegre: true, fuerza: true });
    }
  }
  // el jugador falla repetidamente al hacer algo: se le vuelve a ofrecer ayuda
  fallo(clave) {
    const now = this.t, f = (this.fallos[clave] ||= []);
    f.push(now);
    while (f.length && now - f[0] > 60) f.shift();
    if (f.length >= 3 && !this.off) { const id = ATASCOS[clave]; if (id && !this.cola.includes(id)) this.cola.push(id); f.length = 0; }
  }

  /* ---------- observación del estado ---------- */
  sentir(dt) {
    const g = this.g, p = g.player, n = this.n, now = performance.now();
    if (!p) return;
    const L = this.last;
    if (L) {
      const mv = Math.hypot(p.pos.x - L.x, p.pos.z - L.z);
      this.vel += (mv / Math.max(dt, 0.001) - this.vel) * Math.min(1, dt * 6);
      n.dist += mv;
      n.yaw += Math.abs(Math.atan2(Math.sin(g.chase.yaw - L.yaw), Math.cos(g.chase.yaw - L.yaw)));
      if (L.grounded && !p.grounded && p.vy > 2.5) n.saltos++;
      const k = g.input.keys, tc = g.input.touch;
      if (k.has('ShiftLeft') || k.has('ShiftRight') || g.input.pad.sprint || tc.sprint || tc.run) n.corre += Math.min(mv, 1);
      if (g.player.swimming && g.player.pos.y < L.y - 0.02 && (k.has('KeyV') || k.has('ControlLeft') || g.input.downPressed || document.querySelector('#dive-btn.down'))) n.buceos++;
      if (g.vehicles.driving) n.conduce += dt;
      // mucho rato quieto sin nada entre manos: una pista
      this.sinMover = mv > 0.02 || this.cur || g.state !== 'playing' ? 0 : this.sinMover + dt;
      if (this.sinMover > 30 && !this.off) { this.sinMover = 0; this.alerta('quieto', ['¿No sabes por dónde seguir? Las flechas del borde de la pantalla señalan a quien necesita ayuda.'], { gesto: 'duda', voz: 'duda', prio: 1, cd: 90, max: 3 }); }
    }
    this.last = { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: g.chase.yaw, grounded: p.grounded };
    // herida fuerte: reacción
    const r = g.hpRef; if (r && r.max) { const f = r.hp / r.max; if (this.hp - f > 0.18 && now - this.hpT > 0) { this.herido = true; } if (f >= this.hp) this.hp = f; else this.hp = Math.max(f, this.hp - dt * 0.1); }
  }

  // contexto para decidir qué lección toca (se calcula pocas veces por segundo)
  contexto() {
    const g = this.g, p = g.player;
    const c = { g, t: this.t, cerca: {}, ya: (id) => !!this.save.taught[id] || this.sesion.has('hecho:' + id), hueco: (s) => this.t - this.finT >= s,
      tiene: (id) => g.abilities.some((a) => a.id === id) };
    c.llevo = p.carrying.length;
    c.blobs = g.blobDrops ? g.blobDrops.list.length : 0;
    for (const v of g.victims) {
      if (v.state !== 'waiting' || v.hidden) continue;
      const d = Math.hypot(v.wpos.x - p.pos.x, v.wpos.z - p.pos.z);
      if (d > 14 || Math.abs(v.wpos.y - p.pos.y) > 4) continue;
      const k = g.isBlocked(v) ? 'bloqueado' : v.thirsty ? 'sed' : 'rescatable';
      if (!c.cerca[k] || d < c.cerca[k]._d) { c.cerca[k] = v; v._d = d; }
    }
    const veh = g.vehicles;
    c.conduce = veh.driving || null;
    c.cerca.vehiculo = c.conduce ? null : veh.nearest();
    c.alto = c.conduce ? c.conduce.pos.y - g.world.groundY(c.conduce.pos.x, c.conduce.pos.z) : 0;
    const r = g.hpRef; c.vida = r && r.max ? r.hp / r.max : 1;
    c.bolsa = g.bag ? Object.values(g.bag.n).reduce((a, b) => a + b, 0) : 0;
    c.bolsaAbierta = ui.bagIsOpen;
    c.jefe = !!g.boss && g.state === 'playing' && !(g.bossIntroT > 0);
    return c;
  }

  // ¿puede interrumpir ahora? (nunca en pausa, intro, mochila abierta, inconsciente…)
  puede() {
    const g = this.g, p = g.player;
    return g.state === 'playing' && !g.ended && !ui.bagIsOpen && !p.locked && !(g.life && g.life.ko) && !(g.arena && g.arena.active && !g.boss);
  }

  /* ---------- decidir y arrancar ---------- */
  elegirLeccion(c) {
    // 1) ayudas pedidas por atascos repetidos
    while (this.cola.length) {
      const id = this.cola.shift(), L = LECCIONES.find((l) => l.id === id);
      if (L && this.t - (this.ofertaT?.[id] ?? -999) > 40) return { L, reofrece: true };
    }
    // 2) herramientas recién desbloqueadas
    for (const a of c.g.abilities) {
      if (!a.tool || this.save.tools.includes(a.id) || !ITEMS[a.id]) continue;
      return { L: this.leccionHerramienta(a) };
    }
    // 3) la primera lección pendiente cuya condición se cumple
    for (const L of LECCIONES) {
      if (BASICAS.has(L.id) || this.save.taught[L.id] || (this.ofertas[L.id] || 0) >= MAX_OFERTAS) continue;
      if (this.ofertaT && this.t - (this.ofertaT[L.id] ?? -999) < 30) continue;
      let ok = false; try { ok = L.cuando(c); } catch (e) { ok = false; }
      if (!ok) continue;
      if (expandir(c.g, L.texto(c)) === null) continue; // le falta un control (p. ej. no tiene esa herramienta)
      return { L };
    }
    return null;
  }
  leccionHerramienta(a) {
    const it = ITEMS[a.id];
    return { id: 'herr:' + a.id, orden: 5, gesto: 'alegria', voz: 'alegria', info: true, perch: 'mano', herramienta: a.id,
      texto: () => `¡Genial! Has desbloqueado ${it.name} ${a.icon}. ${it.func} La tienes en {tool:${a.id}}.` };
  }

  empezar(L, reofrece = false) {
    const c = this.contexto();
    const html = expandir(this.g, L.texto(c));
    if (html === null) return false;
    this.x.montar(this.g.scene);
    this.cur = { L, html, piezas: piezas(html), i: 0, tt: 0, fase: 'entra', ft: 0, base: { ...this.n }, espera: Math.min(L.espera || 25, ESPERA_MAX), carga: 0, apunta: L.apunta || null, reofrece };
    this.ofertaT = this.ofertaT || {}; this.ofertaT[L.id] = this.t; this.ofertas[L.id] = (this.ofertas[L.id] || 0) + 1;
    this.llegar(L.voz || 'hola', L.gesto || 'saludo');
    return true;
  }
  // frase suelta sin lección (celebraciones, bromas, avisos)
  decir(id, texto, { gesto = 'salto', voz = 'animo', alegre = false, fuerza = false } = {}) {
    if (this.cur || (this.off && !fuerza) || !this.puede() && !fuerza) return false;
    const L = { id: 'r:' + id, info: true, gesto, voz, texto: () => texto };
    this.x.montar(this.g.scene);
    const html = texto;
    this.cur = { L, html, piezas: piezas(html), i: 0, tt: 0, fase: 'entra', ft: 0, base: { ...this.n }, espera: 3, carga: 0, reaccion: true, alegre };
    this.reacT = this.t;
    this.llegar(voz, gesto); this.x.alegre(alegre);
    return true;
  }

  // AVISO CON PRIORIDAD (peligros, enemigos, huevos, pistas). Lo manda el Centinela. Los urgentes (prio 3) interrumpen lo que esté diciendo
  // y salen sin esperar; cada aviso tiene su propio enfriamiento para no repetirse. `textos`: versiones de la frase, de más a menos completa.
  alerta(id, textos, { gesto = 'sorpresa', voz = 'sorpresa', prio = 2, cd = 30, max = 99, senala = null, donde = null, alegre = false } = {}) {
    const g = this.g;
    if (this.off || !this.x.model || !this.puede()) return false;
    if (this.t - (this.alT[id] ?? -999) < cd || (this.alN[id] || 0) >= max) return false;
    if (prio < 3 && this.t - this.alLast < 8) return false;
    let html = null;
    for (const tx of textos) { html = expandir(g, tx); if (html !== null) break; }
    if (html === null) return false;
    if (this.cur) {
      // una lección en curso solo la interrumpe un aviso urgente
      if ((this.cur.prio ?? 2) >= prio) { if (prio >= 3 && (!this.pend || this.pend.opts.prio < prio)) this.pend = { id, textos, opts: { gesto, voz, prio, cd, max, senala, donde, alegre }, t: this.t }; return false; }   // un peligro que llega mientras habla otro se dice justo después
      this.interrumpir();
    }
    if (donde && donde.d < 40 && prio >= 3) html += ` Mira ${donde.txt}.`;
    this.alT[id] = this.t; this.alN[id] = (this.alN[id] || 0) + 1; this.alLast = this.t;
    const L = { id: 'a:' + id, info: true, gesto, voz, senala, texto: () => html };
    this.ultimo = { html };
    this.x.montar(g.scene);
    this.cur = { L, html, piezas: piezas(html), i: 0, tt: 0, fase: 'entra', ft: 0, base: { ...this.n }, espera: 3, carga: 0, reaccion: true, prio, urgente: prio >= 3 };
    this.reacT = this.t;
    this.llegar(voz, gesto); this.x.alegre(alegre);
    return true;
  }
  interrumpir() { this.cur = null; this.senalar(null); this.ocultar(false); this.x.alegre(false); }

  // Xochi vuela hasta la cara del héroe (llama su atención) y después se posa en su hombro o su mano
  heroe() {
    const p = this.g.player;
    return { pos: p.pos, H: p.H || 1.7, model: p.model, speed: this.vel };
  }
  llegar(voz, gesto) {
    if (this.x.estado === 'presente' || this.x.estado === 'entrando') { this.x.visita(2.2, gesto); audio.voz(voz); return; }  // ya acompaña: solo se acerca un momento
    this.x.modo = 'cara'; this.x.lado = -1;
    this.x.aparecer(this.heroe(), this.g.camera);
    audio.voz(voz); this.x.gesto(gesto);
  }

  /* ---------- tarjeta de diálogo (HTML) ---------- */
  crearTarjeta() {
    const d = document.createElement('div');
    d.id = 'guia'; d.className = 'guia';
    d.innerHTML = `<div class="g-head"><span class="g-face">✿</span><b>${NOMBRE.toUpperCase()}</b><small>tu guía</small><em class="g-emo"></em></div><div class="g-txt"></div>
      <div class="g-prog"></div>
      <div class="g-foot"><i class="g-bar"><u></u></i><button type="button" class="g-rep">Repetir ${IS_TOUCH ? '' : '<kbd class="gk">J</kbd>'}</button><button type="button" class="g-skip">Omitir</button><button type="button" class="g-ok">Entendido</button></div>`;
    (document.getElementById('hud') || document.body).appendChild(d);
    this.el = d; this.txt = d.querySelector('.g-txt'); this.bar = d.querySelector('.g-bar u'); this.emo = d.querySelector('.g-emo');
    for (const [sel, fn] of [['.g-skip', () => this.omitir()], ['.g-rep', () => this.repetirUltimo()], ['.g-ok', () => this.entendido()]]) {
      const b = d.querySelector(sel);
      for (const ev of ['pointerdown', 'touchstart', 'mousedown']) b.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    }
  }
  // anillo + flecha sobre el control real de la pantalla que Xochi está señalando (se coloca cada fotograma sobre el propio elemento)
  crearFoco() {
    const d = document.createElement('div'); d.id = 'guia-foco'; d.className = 'guia-foco';
    d.innerHTML = '<i class="gf-ring"></i><i class="gf-arrow">➤</i>';
    (document.getElementById('hud') || document.body).appendChild(d);
    this.foco = d; this.focoEl = null;
  }
  // empieza un paso del curso (sin límite de tiempo: espera a que el jugador lo haga)
  empezarPaso(p) {
    const c = this.contexto();
    let html = null; try { html = expandir(this.g, p.texto(c)); } catch (e) { html = null; }
    if (html === null) { this.curso.hecho(p.id); return false; } // este héroe o plataforma no tiene ese control
    const L = { ...p, id: 'c:' + p.id, paso: p.id, curso: true, perch: p.perch || 'hombro' };
    this.x.montar(this.g.scene);
    const base = (this.curso.base[p.id] ||= { ...this.n });
    if (this.curso.cola === p.id) { this.curso.cola = null; Object.assign(base, this.n); }
    this.cur = { L, html, piezas: piezas(html), i: 0, tt: 0, fase: 'entra', ft: 0, base, espera: 0, carga: 0, apunta: p.apunta || null, prio: 2 };
    this.ultimo = { paso: p.id };
    this.llegar(p.voz || 'animo', p.gesto || 'senalar');
    return true;
  }
  // presentación de los botones de un héroe la primera vez que se juega con él
  presentarHeroe() {
    const g = this.g, id = g.hero.id, d = this.curso.datos;
    if (d.saltado || d.pausado || !this.curso.terminado || d.heroes[id]) return false;
    const html = `${g.hero.name} tiene estos botones: <ul class="mn-hab">${botonesHeroe(g)}</ul>`;
    const L = { id: 'c:heroe', curso: true, info: true, heroe: id, gesto: 'saludo', voz: 'hola', texto: () => html };
    this.x.montar(g.scene);
    this.cur = { L, html, piezas: [html], i: 0, tt: 0, fase: 'entra', ft: 0, base: { ...this.n }, espera: 0, carga: 0, prio: 2 };
    this.llegar('hola', 'saludo');
    return true;
  }
  senalar(el) {
    this.focoEl = el || null; this.x.senalar(el);
    this.foco.classList.toggle('on', !!el);
  }
  colocarFoco() {
    const el = this.focoEl; if (!el) return;
    if (!el.isConnected) return this.senalar(null);
    const r = el.getBoundingClientRect(); if (!r.width) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, rad = Math.max(r.width, r.height) / 2 + 8;
    this.v3.copy(this.x.pos).project(this.g.camera);
    const xs = (this.v3.x + 1) / 2 * innerWidth, ys = (1 - this.v3.y) / 2 * innerHeight;
    const ang = Math.atan2(cy - ys, cx - xs);             // de Xochi hacia el botón
    const s = this.foco.style;
    s.setProperty('--cx', cx + 'px'); s.setProperty('--cy', cy + 'px'); s.setProperty('--r', rad * 2 + 'px');
    s.setProperty('--ax', (cx - Math.cos(ang) * (rad + 14)) + 'px'); s.setProperty('--ay', (cy - Math.sin(ang) * (rad + 14)) + 'px'); s.setProperty('--ang', ang + 'rad');
  }
  mostrar() { this.el.classList.add('show'); }
  // pie de la tarjeta: progreso del curso y botones según el tipo de mensaje
  pie(cu) {
    const L = cu.L, el = this.el;
    el.classList.toggle('curso', !!L.curso);
    el.classList.toggle('info', !!(L.curso && L.info));
    el.classList.toggle('bienvenida', !!L.bienvenida);
    el.classList.toggle('heroe', !!L.heroe);
    const prog = el.querySelector('.g-prog');
    if (L.curso && L.paso && !L.bienvenida) { const p = this.curso.progreso(PASOS.find((q) => q.id === L.paso)); prog.innerHTML = `${p.etapa} <span>${Array.from({ length: p.total }, (_, i) => `<i class="${i < p.n - 1 ? 'ok' : i === p.n - 1 ? 'ya' : ''}"></i>`).join('')}</span>`; }
    else prog.innerHTML = '';
    el.querySelector('.g-ok').innerHTML = (L.bienvenida ? 'Enséñame' : 'Entendido') + (IS_TOUCH ? '' : ' <kbd class="gk">Enter</kbd>');
    el.querySelector('.g-skip').innerHTML = (L.bienvenida ? 'Ya sé jugar' : 'Omitir') + (IS_TOUCH ? '' : ' <kbd class="gk">H</kbd>');
    retratoDe(this.g, this.x, el.querySelector('.g-face'));
  }
  ocultar(ya = false) { this.el.classList.remove('show'); if (ya) this.txt.innerHTML = ''; }
  // la tarjeta se coloca junto a Xochi (por fuera, hacia el borde de la pantalla), sin pasar por los menús de arriba
  colocar(dt) {
    const W = innerWidth, H = innerHeight, cam = this.g.camera;
    this.cT -= dt;
    if (this.cT <= 0) { this.cT = 0.2; const r = this.el.getBoundingClientRect(); if (r.width) { this.cw = r.width; this.ch = r.height; } }
    // móvil: la tarjeta del curso se queda quieta (con botones para tocar no puede seguir a Emra ni tapar los controles)
    const fija = IS_TOUCH && !!this.cur?.L.curso;
    this.el.classList.toggle('fija', fija);
    if (fija) {
      this.el.style.left = 'max(62px, calc(env(safe-area-inset-left) + 56px))';
      this.el.style.top = Math.max(76, Math.min(150, H - this.ch - 8)) + 'px';
      return;
    }
    this.v3.copy(this.x.pos).project(cam);
    let sx = (this.v3.x + 1) / 2 * W, sy = (1 - this.v3.y) / 2 * H; const lado = this.x.lado;
    // la tarjeta sigue a Xochi con calma (así sus visitas y su deriva no la sacuden)
    if (this.ax === null || dt >= 0.29) { this.ax = sx; this.ay = sy; } else { const k = Math.min(1, dt * 5); this.ax += (sx - this.ax) * k; this.ay += (sy - this.ay) * k; sx = this.ax; sy = this.ay; }
    const gap = IS_TOUCH ? 78 : 70, safe = IS_TOUCH ? 138 : 142;
    const dentro = (l) => Math.min(W - this.cw - 8, Math.max(8, l));
    const fuera = (t) => Math.min(H - this.ch - 12, Math.max(safe, t));
    // la tarjeta nunca debe tapar al héroe ni a Xochi: se prueban varios sitios (a cada lado, centrada, arriba o abajo) y se elige el mejor
    this.cardT = (this.cardT || 0) - dt;
    if (this.cardT <= 0 || !this.cardSel) {
      this.cardT = 0.3;
      const p = this.g.player, Hp = p.H || 1.7, a = this.v3.set(p.pos.x, p.pos.y + Hp, p.pos.z).project(cam), b = this.v4.set(p.pos.x, p.pos.y, p.pos.z).project(cam);
      const hy0 = (1 - a.y) / 2 * H, hy1 = (1 - b.y) / 2 * H, alto = Math.abs(hy1 - hy0), hx = (a.x + b.x + 2) / 4 * W;
      const hero = { l: hx - alto * 0.3, r: hx + alto * 0.3, t: Math.min(hy0, hy1) - alto * 0.04, b: Math.max(hy0, hy1) };
      const solape = (l, t, r2, b2, q) => Math.max(0, Math.min(r2, q.r) - Math.max(l, q.l)) * Math.max(0, Math.min(b2, q.b) - Math.max(t, q.t));
      const xo = { l: sx - 46, r: sx + 46, t: sy - 46, b: sy + 46 };
      let mejor = null, mejorC = 1e12;
      for (const [si, L] of [[0, lado < 0 ? sx - gap - this.cw : sx + gap], [1, lado < 0 ? sx + gap : sx - gap - this.cw]]) {
        for (const [ti, T] of [[0, sy - this.ch * 0.62], [1, safe], [2, sy - this.ch - 14], [3, sy + 30]]) {
          const l = dentro(L), t = fuera(T);
          const c = solape(l, t, l + this.cw, t + this.ch, hero) * 4 + solape(l, t, l + this.cw, t + this.ch, xo) * 12 + si * 2500 + ti * 1500 + Math.abs(t - fuera(sy - this.ch * 0.62)) * 6;
          if (c < mejorC) { mejorC = c; mejor = [si, ti]; }
        }
      }
      this.cardSel = mejor;
    }
    const [si, ti] = this.cardSel;
    const left = dentro(si === 0 ? (lado < 0 ? sx - gap - this.cw : sx + gap) : (lado < 0 ? sx + gap : sx - gap - this.cw));
    const top = fuera([sy - this.ch * 0.62, safe, sy - this.ch - 14, sy + 30][ti]);
    const izq = left + this.cw / 2 < sx;
    this.el.style.left = left + 'px'; this.el.style.top = top + 'px';
    this.el.style.setProperty('--ty', Math.min(this.ch - 18, Math.max(18, sy - top)) + 'px');
    this.el.classList.toggle('izq', izq); this.el.classList.toggle('der', !izq);
  }
  emocion(e) { this.emo.textContent = e || ''; }

  /* ---------- omitir / cerrar ---------- */
  omitir() {
    const cu = this.cur; if (!cu) return;
    if (cu.L.curso) { // omitir en la bienvenida = «ya sé jugar»; en un paso = pasar al siguiente
      if (cu.L.bienvenida) this.curso.saltar();
      else if (cu.L.heroe) { this.curso.datos.heroes[cu.L.heroe] = 1; Save.saveGuide(); }
      else this.curso.hecho(cu.L.paso);
      this.curso.cola = null; return this.cerrar(false);
    }
    if (!cu.reaccion && !cu.L.herramienta) { this.save.taught[cu.L.id] = 1; this.sesion.add('hecho:' + cu.L.id); }
    if (cu.L.herramienta) this.marcarHerramienta(cu.L.herramienta);
    if (!cu.reaccion) {
      this.save.skips++;
      if (this.save.skips >= 3 && !this.off) { // tres omisiones seguidas: se calla y avisa de cómo volver
        Save.saveGuide(); this.cerrar(false);
        this.save.off = true; this.save.skips = 0; Save.saveGuide();
        setTimeout(() => this.decir('silencio', `¡Entendido, me callo! Si me echas de menos: ${IS_TOUCH ? 'pausa' : 'Esc'} → «Ayudas de ${NOMBRE}».`, { gesto: 'asentir', voz: 'adios', fuerza: true }), 900);
        return;
      }
    }
    Save.saveGuide();
    this.cerrar(false);
  }
  marcarHerramienta(id) { if (!this.save.tools.includes(id)) { this.save.tools.push(id); Save.saveGuide(); } }
  // se retira con un gesto de despedida (inmediato si `ya`)
  cerrar(ya) {
    if (!this.cur) { if (ya) { this.x.desaparecer(); this.ocultar(true); } return; }
    this.cur = null; this.finT = this.t; this.senalar(null);
    this.ocultar(false); this.x.alegre(false);
    if (ya) { this.x.desmontar(); } else { audio.voz('adios'); this.x.desaparecer(); }   // al terminar de hablar se desvanece con su magia; vuelve cuando haya algo que decir
  }

  /* ---------- bucle ---------- */
  update(dt) {
    const g = this.g;
    if (!g.player) return;
    if (g.state === 'playing') this.t += dt;
    this.sentir(dt);
    const cu = this.cur;
    // Xochi (modelo) se anima siempre mientras exista
    this.x.dialogo = !!cu;
    if (this.x.visible) { this.x.update(dt, g.camera, this.heroe()); if (this.el.classList.contains('show')) this.colocar(dt); this.colocarFoco(); }
    if (!this.off) {
      if (this.pend && !cu) { const q = this.pend; this.pend = null; if (this.t - q.t < 7) this.alerta(q.id, q.textos, q.opts); }
      this.cent.update(dt);
      // aparece solo cuando hay algo que decir (lecciones y avisos); se oculta durante escenas, mochila o pausas
      if (this.x.estado === 'presente') this.x.root.visible = !!cu || this.puede();
    }
    if (this.off && !cu) return;
    if (g.state !== 'playing' && !(cu && cu.L.id === 'r:silencio')) { if (cu && g.state !== 'prep') { this.cerrar(true); } return; }
    if (!this.x.model) return;                 // el modelo aún no se ha cargado
    if (cu) return this.hablar(dt, cu);
    if (!this.puede()) return;
    this.eval -= dt; if (this.eval > 0) return;
    this.eval = MARGEN;
    const m = this.modo, c = this.contexto();
    // detecta jefe vencido (reacción) sin tocar el flujo de combate
    if (g.bossDone && !this.bossVisto) { this.bossVisto = true; this.evento('jefe_vencido'); return; }
    if (!g.bossDone) this.bossVisto = false;
    if (this.t < 2.5) return;
    // EL CURSO manda sobre los consejos sueltos (nunca durante un jefe ni mientras se conduce)
    if (!c.jefe && !c.conduce && this.t - this.finT >= 2.5) {
      const p = this.curso.siguiente(c);
      if (p) { this.empezarPaso(p); return; }
      if (this.presentarHeroe()) return;
    }
    if (this.t - this.finT < 6) return;
    const e = this.elegirLeccion(c);
    // las lecciones de una necesidad inmediata (llevar al refugio, vehículo, jefe…) salen enseguida; el resto, con el ritmo del modo
    if (e && (e.L.urgente || e.reofrece || this.t - this.finT >= RITMO[m])) { this.empezar(e.L, e.reofrece); return; }
    if (e) return;
  }

  // escribe el texto poco a poco con su voz, espera a que el jugador lo haga y celebra
  hablar(dt, cu) {
    const L = cu.L, g = this.g;
    cu.ft += dt;
    if (cu.fase === 'entra') {                 // primero llama la atención junto a su cara, luego se posa y empieza a hablar
      if (cu.ft > (cu.urgente ? 0.2 : 1.0)) this.x.ir(L.perch || 'hombro');
      if (cu.urgente ? cu.ft < 0.3 : (!(this.x.posada && cu.ft > 1.2) && cu.ft < 3.5)) return;
      cu.fase = 'escribe'; cu.ft = 0;
      cu.grabada = dialogo.narrar('emra', cu.html); // con voz grabada no suenan las «burbujitas»
      this.pie(cu);
      const el = L.senala ? elementoDe(g, L.senala) : null;   // lección sobre un control: tras llamar la atención, se coloca junto a él y lo señala
      if (el) this.senalar(el);
      this.ax = null; this.cardSel = null; this.colocar(0.3); this.mostrar();
      this.emocion(L.voz === 'sorpresa' ? '❗' : L.voz === 'duda' ? '❓' : L.voz === 'alegria' ? '💖' : '✨');
    }
    if (cu.fase === 'escribe') {
      if (cu.urgente && cu.i < cu.piezas.length) { cu.i = cu.piezas.length; this.x.habla(); }   // un peligro se lee de golpe
      cu.tt -= dt;
      let guard = 0;
      while (cu.tt <= 0 && cu.i < cu.piezas.length && guard++ < 6) {
        const p = cu.piezas[cu.i++];
        const letra = p.length === 1 ? p : '';
        const pausa = /[.!?¡¿]/.test(letra) ? 0.2 : /[,:;]/.test(letra) ? 0.1 : 0;
        cu.tt += (letra ? (IS_TOUCH ? 0.026 : 0.03) : 0.12) + pausa;
        if (letra && /[a-záéíóúñü]/i.test(letra)) { cu.carga++; if (cu.carga % 2 === 0) { if (!cu.grabada) audio.vozLetra(letra.charCodeAt(0), cu.html.includes('?') ? 1 : cu.html.includes('!') ? 2 : 0); this.x.habla(); } }
        if (pausa >= 0.2) this.x.gesto('asentir');
      }
      this.txt.innerHTML = cu.piezas.slice(0, cu.i).join('');
      if (cu.i >= cu.piezas.length) { cu.fase = 'espera'; cu.ft = 0; }
      return;
    }
    if (cu.fase === 'espera' && L.curso) {
      // ya no se ofrece lo que ahora no se puede practicar (se retomará más tarde)
      if (L.cond && !L.info) { let ok = true; try { ok = L.cond(this.contexto()); } catch (e) { ok = false; } if (!ok && cu.ft > 2 && !(L.hecho && L.hecho(this.n, cu.base))) return this.cerrar(false); }
      if (L.hecho) { let h = false; try { h = L.hecho(this.n, cu.base, this.contexto()); } catch (e) { h = false; } if (h) return this.celebrar(cu); }
      // si no le sale: explicación adicional (una vez), sin avanzar
      if (L.ayuda && !cu.ayudado && cu.ft > 12) { cu.ayudado = true; const t = expandir(this.g, L.ayuda(this.contexto())); if (t) { this.txt.innerHTML = cu.html + `<span class="g-help">💡 ${t}</span>`; this.x.gesto('senalar'); audio.voz('duda'); this.cardSel = null; } }
      if (cu.ft > 20 && Math.floor(cu.ft / 20) !== cu.visitas) { cu.visitas = Math.floor(cu.ft / 20); this.x.visita(2, 'senalar'); }
      return;
    }
    if (cu.fase === 'espera') {
      const sinHecho = !L.hecho;
      const lim = sinHecho ? Math.max(3.2, cu.html.length * 0.04) : cu.espera;
      this.bar.style.transform = `scaleX(${Math.max(0, 1 - cu.ft / lim)})`;
      // el que mira hacia lo importante: Xochi señala de vez en cuando
      // espera larga sin señalar nada: de vez en cuando se acerca un momento a llamar la atención y vuelve
      if (!this.focoEl && cu.ft > 9 && Math.floor(cu.ft / 9) !== cu.visitas) { cu.visitas = Math.floor(cu.ft / 9); this.x.visita(2, 'senalar'); }
      if (cu.apunta && cu.ft > 2 && Math.floor(cu.ft) % 4 === 2 && !cu.seNalo) { cu.seNalo = true; this.x.gesto('senalar'); } else if (Math.floor(cu.ft) % 4 !== 2) cu.seNalo = false;
      let hecho = false;
      if (L.hecho) { try { hecho = L.hecho(this.n, cu.base, this.contexto()); } catch (e) { hecho = false; } }
      if (hecho) return this.celebrar(cu);
      if (cu.ft >= lim) {
        if (L.herramienta) this.marcarHerramienta(L.herramienta);
        if (sinHecho && !cu.reaccion) { this.save.taught[L.id] = 1; Save.saveGuide(); }
        return this.cerrar(false);
      }
      return;
    }
    if (cu.fase === 'celebra') { if (cu.ft > 2.6) this.cerrar(false); }
  }

  celebrar(cu) {
    const L = cu.L;
    if (L.curso) {
      if (L.heroe) { this.curso.datos.heroes[L.heroe] = 1; Save.saveGuide(); }
      else { this.curso.hecho(L.paso); this.save.taught[L.paso] = 1; if (L.bienvenida) this.curso.datos.heroes[this.g.hero.id] = 1; }
      Save.saveGuide();
      if (L.info && L.paso !== 'fin') { this.cerrar(false); this.finT = this.t - 1.5; return; } // explicación leída: sin fiesta
    } else this.save.taught[L.id] = 1;
    this.save.skips = 0; Save.saveGuide(); this.sesion.add('hecho:' + L.id);
    cu.fase = 'celebra'; cu.ft = 0;
    const t = elegir(CELEBRA);
    this.txt.innerHTML = t; this.bar.style.transform = 'scaleX(0)';
    this.emocion('💖'); this.senalar(null); this.x.ir('flota'); this.x.gesto('alegria'); this.x.alegre(true); audio.voz('alegria');
    const p = this.x.root.position, f = this.g.fx;
    if (f) for (let i = 0; i < 18; i++) f.sparkle(p.x + (Math.random() - 0.5) * 0.9, p.y + Math.random() * 0.6, p.z + (Math.random() - 0.5) * 0.9, i % 2 ? 0xff9ad5 : 0xffe070, 1.8);
  }
}
