import * as THREE from 'three';
import { makeBlink } from '../blink.js';
import { addExtra } from '../skills/animesp.js';

/* ======================================================================
   PRESENTACIÓN DE CADA HÉROE (tras el sobrevuelo del mapa) — «Character Reveal» + «Hero Shot»
   Sustituye el antiguo «de espaldas → giro → plano frontal» por una entrada propia de cada héroe:
     · Voya  → órbita con revelado por luz (silueta oscura que se enciende) y pose heroica en contrapicado
     · Dona  → sale de las sombras: sus ojos (tapetum lucidum) se encienden, cámara lenta a la mirada
     · Ámbar → desciende del cielo y aterriza (la cámara baja con ella)
     · Bada  → planos rápidos con cortes (orejas, botas, cuerpo) y retrato final
     · Kyra  → las cuatro colas se abren en abanico entre nieve
     · Kairo → brasas y llamarada, órbita baja
     · Nilo  → emerge del suelo
     · Jaglion → el suelo tiembla, lanza roca y polvo, contrapicado fuerte
   No toca modelos, huesos, poderes ni animaciones: solo cámara, luces/oscurecido temporal de los materiales,
   efectos de partículas y la posición/giro del héroe mientras el control está bloqueado (state 'intro').
   Se puede saltar tocando una tecla de movimiento (como el sobrevuelo).
   Cámara: az 0 = de frente al héroe (lado del portal), π = de espaldas; dist y alturas en múltiplos de su estatura.
   ====================================================================== */
const sm = (u) => u * u * (3 - 2 * u);
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const BACK = 0.9;        // tramo final: la cámara vuelve a la de juego y el héroe se gira hacia el recorrido
const POSE_YAW = { voya: -0.6 }; // Voya posa de medio lado en reposo: en los planos frontales se compensa (solo aquí)

// shot: d (s) · from/to [az, dist, y, lookY] · cut: corte seco · track: la cámara acompaña la altura del héroe
const CFG = {
  voya: {
    face: [[0, Math.PI], [1.2, Math.PI], [3.4, 0]], title: 3.2,
    shots: [
      { d: 1.9, from: [2.7, 2.2, 0.15, 0.55], to: [2.2, 1.9, 0.2, 0.6] },
      { d: 2.0, from: [2.2, 1.9, 0.2, 0.6], to: [0.7, 1.5, 0.5, 0.65] },
      { d: 1.5, from: [0.5, 1.1, 0.8, 0.85], to: [0.3, 0.85, 0.88, 0.88] },
      { d: 1.6, from: [0.1, 1.8, 0.15, 0.7], to: [0, 1.45, 0.2, 0.72] },
    ],
  },
  lira: {
    face: [[0, Math.PI], [1.8, Math.PI], [3.6, 0]], title: 3.6, eyes: [3.2, 6.4],
    shots: [
      { d: 2.2, from: [3.0, 2.4, 0.1, 0.5], to: [2.6, 2.1, 0.12, 0.55] },
      { d: 1.8, from: [1.0, 1.6, 0.5, 0.75], to: [0.4, 1.2, 0.75, 0.82] },
      { d: 1.6, from: [0.15, 0.9, 0.82, 0.85], to: [0.05, 0.7, 0.84, 0.86] },
      { d: 1.5, from: [0, 2.0, 0.3, 0.65], to: [0, 1.6, 0.3, 0.7] },
    ],
  },
  ambar: {
    drop: { t0: 0, t1: 3.1, h: 7, flare: 0.7 }, hideFirst: true, face: [[0, 0]], title: 3.3,
    shots: [
      { d: 3.2, from: [0.5, 3.2, 0.9, 0.55], to: [0.2, 2.3, 0.45, 0.6], track: true, cut: true },
      { d: 1.6, from: [0.3, 1.6, 0.35, 0.6], to: [-0.3, 1.4, 0.5, 0.7] },
      { d: 1.8, from: [0.1, 1.8, 0.1, 0.7], to: [0, 1.5, 0.15, 0.75] },
    ],
  },
  halley: {
    face: [[0, Math.PI], [0.02, Math.PI], [0.04, 0]], title: 3.4, sparks: [0, 1.1, 2.1, 3.4],
    shots: [
      { d: 1.1, from: [1.3, 0.85, 0.88, 0.88], to: [1.0, 0.75, 0.9, 0.9], cut: true },
      { d: 1.0, from: [-0.9, 1.1, 0.25, 0.35], to: [-0.6, 1.0, 0.3, 0.4], cut: true },
      { d: 1.3, from: [0.5, 1.5, 0.55, 0.6], to: [0.3, 1.3, 0.6, 0.62], cut: true },
      { d: 1.6, from: [0, 1.9, 0.5, 0.7], to: [0, 1.5, 0.55, 0.72], cut: true },
    ],
  },
  kyra: {
    tails: { t0: 0.8, t1: 3.2, off: 6.4 }, snow: [0.5, 5.8], face: [[0, Math.PI], [1.0, Math.PI], [2.8, 0]], title: 3.4,
    shots: [
      { d: 1.8, from: [2.9, 2.6, 0.2, 0.6], to: [2.3, 2.2, 0.25, 0.65] },
      { d: 2.2, from: [2.0, 2.2, 0.3, 0.65], to: [0.6, 2.0, 0.45, 0.7] },
      { d: 1.4, from: [0.2, 1.4, 0.7, 0.8], to: [0, 1.1, 0.8, 0.85] },
      { d: 1.7, from: [0, 2.4, 0.3, 0.7], to: [0, 1.9, 0.35, 0.72] },
    ],
  },
  kairo: {
    flames: [0.9, 2.3], embers: [0.9, 5.4], face: [[0, Math.PI], [1.4, Math.PI], [2.4, 0]], title: 3.0,
    shots: [
      { d: 1.4, from: [2.9, 2.0, 0.1, 0.5], to: [2.8, 1.8, 0.12, 0.55] },
      { d: 2.0, from: [2.5, 1.7, 0.12, 0.6], to: [0.6, 1.5, 0.2, 0.65] },
      { d: 1.6, from: [0.3, 1.3, 0.4, 0.75], to: [0, 1.1, 0.5, 0.8] },
      { d: 1.3, from: [0, 1.9, 0.12, 0.7], to: [0, 1.6, 0.15, 0.72] },
    ],
  },
  nilo: {
    // aparece de pie entre gotas pequeñas; sin giro de cuerpo ni órbita (los ángulos de tres cuartos deformaban su cara): plano entero de frente con grúa
    // que baja y se acerca, Nilo mira de lado y vuelve la mirada a cámara; primer plano de la cara (pica UN ojo) → retrato de póster
    hideFirst: true, look: true, wink: 3.6, drops: [0.05, 3.0], face: [[0, 0]], title: 3.2,
    shots: [
      { d: 3.0, from: [0.3, 3.0, 0.9, 0.5], to: [0, 2.1, 0.32, 0.5] },
      { d: 1.6, from: [0, 1.7, 0.75, 0.8], to: [0, 0.95, 0.85, 0.85] },
      { d: 1.5, from: [0, 1.8, 0.45, 0.65], to: [0, 1.5, 0.5, 0.68] },
    ],
  },
  jago: {
    quake: [0.3, 3.2], rocks: [0.6, 2.8], face: [[0, Math.PI], [1.8, Math.PI], [3.0, 0]], title: 3.2,
    shots: [
      { d: 1.8, from: [2.8, 2.2, 0.15, 0.5], to: [2.4, 2.0, 0.17, 0.55] },
      { d: 2.0, from: [2.2, 2.0, 0.2, 0.6], to: [0.5, 1.6, 0.24, 0.7] },
      { d: 1.6, from: [0.3, 1.5, 0.22, 0.8], to: [0, 1.2, 0.24, 0.85] },
      { d: 1.4, from: [0, 1.9, 0.22, 0.7], to: [0, 1.6, 0.25, 0.72] },
    ],
  },
};
const ELEM = { fire: 'Fuego', ice: 'Hielo', water: 'Agua', earth: 'Tierra', air: 'Aire', sand: 'Arena', rock: 'Roca', ether: 'Éter', hielo: 'Hielo', fuego: 'Fuego', agua: 'Agua', tierra: 'Tierra', aire: 'Aire', arena: 'Arena', roca: 'Roca', eter: 'Éter', éter: 'Éter' };

export const hasReveal = (id) => !!CFG[id];

export class HeroReveal {
  constructor(game, id) {
    this.g = game; this.id = id; this.cfg = CFG[id];
    this.shotsT = this.cfg.shots.reduce((a, s) => a + s.d, 0);
    this.dur = this.shotsT + BACK;
    this.mats = null; this.saved = null; this.title = null; this.acc = {}; this.once = new Set();
    this.skipCam = null; this.lastK = 0; this.prevTailFuse = undefined; this.started = false;
  }

  /* ---------- preparación y limpieza ---------- */
  // se llama al empezar la presentación general: Ámbar permanece oculta hasta que empieza su picado (no aparece antes)
  prepare() {
    if (!this.cfg.hideFirst || this.started) return;
    const m = this.g.player.model; if (!m) return;
    if (!this.hidHero) this.hidHero = []; // (se repite cada fotograma antes de empezar: el arma guardada se vuelve a mostrar sola)
    m.root.traverse((o) => { if (o !== m.root && !o.isLight && o.visible && (o.isMesh || o.isSprite || o.isLine || o.isPoints)) { o.visible = false; this.hidHero.push(o); } });
  }
  showHero() { if (this.hidHero) { for (const o of this.hidHero) o.visible = true; this.hidHero = null; } }
  begin() {
    if (this.started) return; this.started = true;
    this.showHero();
    const m = this.g.player.model;
    if (this.cfg.dark && m) {
      this.mats = [];
      m.root.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        for (const mt of [].concat(o.material)) if (mt && mt.color && !this.mats.some((q) => q.mt === mt)) this.mats.push({ mt, col: mt.color.clone(), ei: mt.emissiveIntensity });
      });
    }
    if (this.cfg.tails && m) { this.prevTailFuse = m.tailFuse; m.tailFuse = { rise: { pink: 0, blue: 0, orange: 0, red: 0 }, conv: 0, spin: 0, dance: 0, core: null, clock: 0, helix: 0 }; }
    // las nubes del portal del aire (decorado pegado al héroe) tapaban los planos frontales: se ocultan solo durante la presentación
    this.hid = [];
    const P = this.g.player.pos;
    this.g.scene.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      let q = o, inAir = false; for (let i = 0; i < 6 && q; i++, q = q.parent) if (q.name === 'portal-aire') { inAir = true; break; }
      if (!inAir) return;
      const mt = [].concat(o.material)[0];
      if (mt && mt.isMeshToonMaterial && mt.color.getHexString() === 'f2f6fa') { o.getWorldPosition(this._v || (this._v = new THREE.Vector3())); if (Math.hypot(this._v.x - P.x, this._v.z - P.z) < 3.5) { o.visible = false; this.hid.push(o); } }
    });
    // piezas del portal que la cámara atraviesa (Ámbar: la cámara sube al aire): se ocultan solo mientras la rodean
    this.camHid = [];
    if (this.cfg.drop) {
      this.portal = [];
      const P0 = this.g.player.pos, root = this.g.player.model && this.g.player.model.root, sz = new THREE.Vector3();
      this.g.scene.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        for (let q = o; q; q = q.parent) if (q === root) return; // nunca el héroe
        o.updateWorldMatrix(true, false); o.geometry.computeBoundingBox();
        const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
        b.getSize(sz); if (Math.max(sz.x, sz.z) > 12 || Math.hypot((b.min.x + b.max.x) / 2 - P0.x, (b.min.z + b.max.z) / 2 - P0.z) > 14) return; // ni suelo/terreno ni lo lejano
        this.portal.push({ o, b: b.expandByScalar(3.2) });
      });
    }
    this.buildTitle();
    // NILO: cola que se menea durante el giro, párpados solo para el guiño (un único ojo) y la cabeza se ladea al guiñar
    if ((this.cfg.spin || this.cfg.wink || this.cfg.look) && m && m.bones) {
      const c = this.cfg, Bn = m.bones, tail = Object.keys(Bn).filter((n) => /^tail_\d+$/.test(n)).sort((a, b) => Number(a.slice(5)) - Number(b.slice(5))).map((n) => Bn[n]);
      if (c.wink && Bn.head) this.blink = makeBlink(this.id, Bn.head, { autoWink: false, autoBlink: false });
      const L = (n) => Bn[n];
      this.offExtra = addExtra(m, (B, dt, t, fx) => {
        const k = this.lastK;
        if (c.spin) {
          const pr = c.prep, S0 = c.spin[0], S1 = c.spin[1];
          const a = k < S0 ? sm(cl((k - pr) / (S0 - pr))) : 0;                        // preparación (0 → 1)
          const u = cl((k - S0) / (S1 - S0)), sp = k >= S0 && k <= S1 ? Math.sin(Math.PI * u) : 0; // durante el giro (0 → 1 → 0)
          const v = cl((k - S1) / 0.5), lnd = k > S1 ? Math.sin(Math.PI * v) * (1 - 0.4 * v) : 0;   // amortiguación al caer
          const flex = a * 0.5 + sp * 0.35 + lnd * 0.45;                                // flexión de patas
          for (const sd of ['L', 'R']) {
            const sg = sd === 'L' ? 1 : -1, ph = Math.sin(u * Math.PI * 2) * sp;       // las patas se cruzan un poco al girar
            fx.rot(L('thigh_' + sd), 1, 0, 0, flex * 0.7 + 0.28 * ph * sg);
            fx.rot(L('shin_' + sd), 1, 0, 0, -flex * 1.1 - 0.2 * ph * sg);
            fx.rot(L('foot_' + sd), 1, 0, 0, flex * 0.45);
          }
          // el cuerpo se inclina hacia un lado al tomar impulso y vuelve al enderezarse; la cabeza se adelanta al cuerpo y la cola lo sigue
          const lean = 0.15 * a * (1 - cl(u / 0.5)) * (k < S1 ? 1 : 0);
          fx.rot(L('spine'), 0, 0, 1, lean); fx.rot(L('chest'), 0, 0, 1, lean * 0.6);
          fx.rot(L('spine'), 1, 0, 0, 0.05 * a + 0.06 * lnd);
          fx.rot(L('head'), 0, 1, 0, 0.5 * sp * Math.cos(Math.PI * u));
          fx.rot(L('head'), 0, 0, 1, -lean * 0.7);
          const nT = tail.length;
          tail.forEach((b, i) => {
            const w = (i + 1) / nT;
            const lag = k >= S0 - 0.05 && k <= S1 + 0.05 ? this.offAt(k - 0.05 * (i + 1)) - this.offAt(k) : 0; // la cola se queda atrás (inercia)
            const settle = k > S1 ? 0.28 * Math.exp(-5 * (k - S1)) * Math.sin((k - S1) * 15 - i * 0.6) : 0;     // y oscila al detenerse
            fx.rot(b, 0, 1, 0, -0.35 * a * w + 0.72 * lag + settle * w);
            fx.rot(b, 1, 0, 0, 0.16 * Math.sin(k * 10 - i * 0.8) * (sp + 0.5 * a) * w);
          });
        }
        if (c.look) { // NILO: mira un momento hacia un lado (poco, para no deformar la cara) y vuelve la mirada a cámara
          const tgt = -0.12 * sm(cl((k - 0.5) / 0.5)) * (1 - sm(cl((k - 1.9) / 0.7)));
          this.hy = (this.hy || 0) + (tgt - (this.hy || 0)) * (1 - Math.exp(-Math.min(dt, 0.05) * 6));
          fx.rot(Bn.head, 0, 1, 0, this.hy * 0.6); fx.rot(Bn.neck, 0, 1, 0, this.hy * 0.25); fx.rot(Bn.chest, 0, 1, 0, this.hy * 0.15);
        }
        if (this.blink && this.blink.wink && Bn.head) fx.rot(Bn.head, 0, 0, 1, this.blink.winkSide * 0.13 * this.blink.wink);
      });
    }
  }
  clearCam() { if (this.camHid) { for (const o of this.camHid) o.visible = true; this.camHid.length = 0; } }
  finish() {
    this.clearCam();
    if (this.blink) { this.blink.dispose(); this.blink = null; }
    if (this.offExtra) { this.offExtra(); this.offExtra = null; }
    this.hy = 0;
    if (this.happyOn) { this.happyOn = false; this.g.player.celebrate = false; this.g.player.celebrateTimer = 0; }
    this.showHero();
    if (this.hid) { for (const o of this.hid) o.visible = true; this.hid = null; }
    const g = this.g, p = g.player, m = p.model;
    if (this.mats) { for (const q of this.mats) { q.mt.color.copy(q.col); if (q.ei !== undefined) q.mt.emissiveIntensity = q.ei; } this.mats = null; }
    if (this.cfg.tails && m && this.started) m.tailFuse = this.prevTailFuse;
    p.introDy = 0; p.introAir = false; p.introFlare = false;
    if (this.title) { this.title.remove(); this.title = null; }
    this.started = false;
  }
  buildTitle() {
    const h = this.g.hero || {}, el = document.createElement('div');
    el.id = 'reveal-title';
    el.dataset.hero = this.id; // acabado tipográfico de cada héroe (style.css, «identidad tipográfica»)
    const elem = ELEM[String(h.element || '').toLowerCase()] || h.element || '', name = h.name || '';
    el.innerHTML = `<div class="rv-name" data-t="${name}">${name}</div>`
      + `<div class="rv-sub">${h.species || ''}${elem ? ' · ' + elem : ''}</div>`;
    document.body.appendChild(el); this.title = el;
    this.fitTitle();
  }
  // si una línea no cabe (pantallas estrechas), reduce su cuerpo de letra; la posición no cambia
  fitTitle() {
    const max = window.innerWidth * 0.9;
    for (const n of this.title.children) {
      n.style.fontSize = '';
      const w = n.offsetWidth;
      if (w > max) n.style.fontSize = (parseFloat(getComputedStyle(n).fontSize) * max / w) + 'px';
    }
  }

  /* ---------- hero: giro, altura, oscurecido, efectos ---------- */
  update(k, dt) {
    this.begin();
    const g = this.g, p = g.player, c = this.cfg, H = p.H || 1.8, route = g.introRoute;
    this.lastK = k;
    // giro del cuerpo: claves [t, desvío] (0 = de frente a la cámara, π = de espaldas) y, al final, vuelve a mirar al recorrido
    const keys = c.face.slice();
    const last = keys[keys.length - 1];
    let off = last[1];
    for (let i = 0; i < keys.length - 1; i++) if (k >= keys[i][0] && k < keys[i + 1][0]) { off = lerp(keys[i][1], keys[i + 1][1], sm((k - keys[i][0]) / (keys[i + 1][0] - keys[i][0]))); break; }
    if (k < keys[0][0]) off = keys[0][1];
    p.introWalk = 0; g.introLead = 0;
    const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; }; // (con un giro completo el desvío llega a 2π)
    const bk = k - (this.dur - BACK);
    if (bk > 0) { const u = sm(cl(bk / BACK)); off = lerp(wrap(last[1]), Math.PI, u); p.introWalk = u > 0.08 && u < 0.9 ? 0.34 : 0; }
    const front = 1 - cl(Math.abs(wrap(off)) / Math.PI);
    p.facing = route + Math.PI + off + (POSE_YAW[this.id] || 0) * front;
    // título
    if (this.title) { const on = k > c.title && k < this.dur - 1.1; this.title.style.opacity = on ? '1' : '0'; if (on && !this.title.classList.contains('on')) { this.fitTitle(); this.title.classList.add('on'); } }
    // descenso (Ámbar) y emerger (Nilo)
    p.introDy = 0; p.introAir = false; p.introFlare = false;
    if (c.drop) {
      // picado en dos tiempos: cae rápido y, en el tramo final, frena (alas batiendo, casi suspendida) y se posa sin golpe
      const u = cl((k - c.drop.t0) / (c.drop.t1 - c.drop.t0)), uf = 1 - c.drop.flare / (c.drop.t1 - c.drop.t0), hov = 0.45 * H;
      p.introDy = u < uf ? hov + (H * c.drop.h - hov) * Math.pow(1 - u / uf, 1.7) : hov * (1 - sm((u - uf) / (1 - uf)));
      p.introAir = u < 1; p.introFlare = u >= uf && u < 1;
      if (p.introFlare && this.tick('flare', dt, 0.045)) { const a = Math.random() * 6.283, r = 0.5 + Math.random() * 0.9; g.fx.sparkle(p.pos.x + Math.cos(a) * r, p.pos.y + 0.08, p.pos.z + Math.sin(a) * r, 0xf3ead2, 2.2); }
      if (u >= 1) this.once.has('land') || this.landing();
    }
    if (c.spin) { // altura del cuerpo: se agacha al coger impulso, salta al empezar el giro, recoge las patas y amortigua al caer
      const pr = c.prep, S0 = c.spin[0], S1 = c.spin[1], u = cl((k - S0) / (S1 - S0)), v = (k - S1) / 0.5;
      let dy = 0; // en múltiplos de su estatura
      if (k < S0) dy = -0.055 * sm(cl((k - pr) / (S0 - pr)));
      else if (k < S1) dy = -0.055 * (1 - cl(u / 0.22)) + 0.075 * Math.sin(Math.PI * cl((u - 0.05) / 0.95));
      else if (v < 1) dy = -0.05 * Math.sin(Math.PI * v) * (1 - 0.4 * v);
      p.introDy = dy * H;
    }
    if (c.emerge) { const u = sm(cl((k - c.emerge.t0) / (c.emerge.t1 - c.emerge.t0))); p.introDy = -H * 1.2 * (1 - u); }
    // oscurecido temporal (siluetas): se enciende con un barrido de luz que sube por el cuerpo
    if (this.mats) {
      const d = c.dark, v = d ? lerp(0.05, 1, sm(cl((k - d.until) / d.rise))) : 1;
      for (const q of this.mats) { q.mt.color.copy(q.col).multiplyScalar(v); if (q.ei !== undefined) q.mt.emissiveIntensity = q.ei * v; }
      if (d && k > d.until && k < d.until + d.rise) {
        this.acc.scan = (this.acc.scan || 0) - dt;
        if (this.acc.scan <= 0) {
          this.acc.scan = 0.12; const u = (k - d.until) / d.rise;
          g.vfx.ring(p.pos.x, p.pos.y + H * u, p.pos.z, { r0: 0.35, r1: 0.9 * (H / 1.8) + 0.4, dur: 0.5, color: 0xcfe8ff, opacity: 0.55 });
          g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 0.6, p.pos.y + H * u, p.pos.z + (Math.random() - 0.5) * 0.6, 0xcfe8ff, 1.2);
        }
      }
    }
    if (this.portal) {
      const cp = this.g.camera.position;
      for (const q of this.portal) {
        const near = q.b.containsPoint(cp);
        if (near && q.o.visible) { q.o.visible = false; this.camHid.push(q.o); }
        else if (!near && !q.o.visible && this.camHid.includes(q.o)) { q.o.visible = true; this.camHid.splice(this.camHid.indexOf(q.o), 1); }
      }
    }
    if (this.blink) { this.blink.update(dt); if (this.cfg.wink && k >= this.cfg.wink && !this.once.has('wink')) { this.once.add('wink'); this.blink.doWink(); } }
    this.effects(k, dt, H);
  }
  azAt(k) { // acimut de la cámara en el instante k (para que la mirada de Nilo la siga)
    const sh = this.cfg.shots; let t0 = 0, i = 0;
    while (i < sh.length - 1 && k >= t0 + sh[i].d) { t0 += sh[i].d; i++; }
    return lerp(sh[i].from[0], sh[i].to[0], sm(cl((k - t0) / sh[i].d)));
  }
  offAt(k) { // desvío del giro del cuerpo en el instante k (solo las claves de face)
    const keys = this.cfg.face; let off = keys[keys.length - 1][1];
    if (k < keys[0][0]) return keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) if (k >= keys[i][0] && k < keys[i + 1][0]) { off = lerp(keys[i][1], keys[i + 1][1], sm((k - keys[i][0]) / (keys[i + 1][0] - keys[i][0]))); break; }
    return off;
  }
  tick(name, dt, every) { this.acc[name] = (this.acc[name] || 0) - dt; if (this.acc[name] <= 0) { this.acc[name] = every; return true; } return false; }
  landing() {
    const g = this.g, p = g.player; this.once.add('land');
    g.vfx.ring(p.pos.x, p.pos.y + 0.05, p.pos.z, { r0: 0.4, r1: 2.4, dur: 0.8, color: 0xf3ead2, opacity: 0.4 });
    for (let i = 0; i < 14; i++) g.fx.sparkle(p.pos.x + (Math.random() - 0.5) * 1.2, p.pos.y + 0.1, p.pos.z + (Math.random() - 0.5) * 1.2, 0xfff0c0, 2.5);
    g.chase.shake(0.035);
  }
  effects(k, dt, H) {
    const g = this.g, p = g.player, c = this.cfg, m = p.model, fx = g.fx, x = p.pos.x, y = p.pos.y, z = p.pos.z;
    const win = (w) => w && k >= w[0] && k <= w[1];
    // NILO: gotas pequeñas a su alrededor, aparición con un destello de gotas y gesto de alegría (giro + cola) con el poder de agua
    if (c.drops) {
      const gota = (n, v, kk) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = 0.3 + Math.random() * 0.5; fx.spray(x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r, Math.cos(a) * v, 1.2 + Math.random() * 1.2, Math.sin(a) * v, kk); } };
      if (k >= 0.02 && !this.once.has('nb')) { this.once.add('nb'); gota(14, 1.0, 1.0); }
      if ((c.spin || c.happy) && k >= (c.spin || c.happy)[0] && !this.once.has('ns')) { this.once.add('ns'); gota(10, 1.2, 1.0); }
      if (win(c.drops) && this.tick('drops', dt, 0.09)) {
        const a = Math.random() * 6.283, r = 0.35 + Math.random() * 0.7;
        fx.spray(x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r, Math.cos(a) * 0.5, 1.4 + Math.random() * 1.0, Math.sin(a) * 0.5, 0.9);
        if (Math.random() < 0.5) fx.sparkle(x + Math.cos(a) * r, y + 0.3 + Math.random() * H * 0.8, z + Math.sin(a) * r, 0xa6e0ff, 1.6);
      }
    }
    if (c.spin && m && m.bones && k >= c.spin[0] + 0.05 && k <= c.spin[1] + 0.1 && this.tick('trail', dt, 0.075)) { // estela de gotas pequeñas en la punta de la cola
      const tb = m.bones.tail_end || m.bones.tail_5;
      if (tb) {
        tb.getWorldPosition(this._tp || (this._tp = new THREE.Vector3()));
        const q = this._tp;
        fx.spray(q.x, q.y, q.z, (Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.5, 0.7);
        if (Math.random() < 0.6) fx.sparkle(q.x, q.y, q.z, 0xa6e0ff, 1.2);
      }
    }
    if (c.happy) { // el gesto de alegría del héroe (el mismo de la victoria): giro completo, brazos arriba y cola moviéndose
      const on = win(c.happy);
      if (on) { p.celebrate = true; p.celebrateTimer = 0.3; this.happyOn = true; }
      else if (this.happyOn) { this.happyOn = false; p.celebrate = false; p.celebrateTimer = 0; }
    }
    // KYRA: abanico de colas (una a una) y nieve
    if (c.tails && m && m.tailFuse) {
      const T = c.tails, F = m.tailFuse, order = ['blue', 'pink', 'red', 'orange'];
      order.forEach((n, i) => {
        const up = sm(cl((k - T.t0 - i * 0.25) / (T.t1 - T.t0)));
        const down = sm(cl((k - T.off) / 1.4));
        F.rise[n] = 0.55 * up * (1 - down);
      });
      F.clock = k;
    }
    if (win(c.snow) && this.tick('snow', dt, 0.03)) {
      const a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * 1.3;
      fx.sparkle(x + Math.cos(a) * r, y + Math.random() * H * 1.2, z + Math.sin(a) * r, Math.random() < 0.5 ? 0xffffff : 0xbfe6ff, 0.5);
    }
    // KAIRO: llamarada y brasas
    if (c.flames) for (const t of c.flames) if (k >= t && !this.once.has('f' + t)) { this.once.add('f' + t); fx.flameRing(x, y + 0.1, z, 30); g.vfx.ring(x, y + 0.06, z, { r0: 0.3, r1: 3.6, dur: 0.6, color: 0xff7a20, opacity: 0.8 }); g.chase.shake(0.1); }
    if (win(c.embers) && this.tick('emb', dt, 0.02)) {
      const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 0.9;
      fx.fire.emit(x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r, 0, 1 + Math.random() * 1.5, 0, 0.8 + Math.random() * 0.7, 0.3, 0.04, 0xffd060, 0xff3a00, 1, 0, 0, 1);
    }
    // JAGLION: temblor, roca y polvo
    if (win(c.quake) && this.tick('shake', dt, 0.12)) g.chase.shake(0.05 + 0.05 * Math.sin(k * 3));
    if (win(c.rocks) && this.tick('rock', dt, 0.22)) { const a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * 1.4; fx.rock(x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r); }
    if (c.rocks && k >= c.rocks[0] + 1.0 && !this.once.has('r1')) { this.once.add('r1'); g.vfx.ring(x, y + 0.06, z, { r0: 0.3, r1: 4.2, dur: 0.7, color: 0xb08a58, opacity: 0.7 }); g.chase.shake(0.18); }
    // BADA: destello en cada corte de cámara
    if (c.sparks) c.sparks.forEach((t, i) => { if (k >= t && !this.once.has('p' + i)) { this.once.add('p' + i); for (let j = 0; j < 6; j++) fx.sparkle(x + (Math.random() - 0.5) * 0.8, y + Math.random() * H, z + (Math.random() - 0.5) * 0.8, 0xffd070, 2); } });
    // DONA: los ojos se encienden
    if (c.eyes && win(c.eyes) && m && m.bones && m.bones.head && this.tick('eyes', dt, 0.04)) {
      const hb = new THREE.Vector3(); m.bones.head.getWorldPosition(hb);
      const f = p.facing, fwx = Math.sin(f), fwz = Math.cos(f), sx = fwz, sz = -fwx, s = H / 1.8;
      const I = sm(cl((k - c.eyes[0]) / 0.8)) * (1 - sm(cl((k - (c.eyes[1] - 0.8)) / 0.8)));
      for (const sg of [-1, 1]) g.vfx.orb(new THREE.Vector3(hb.x + fwx * 0.1 * s + sx * sg * 0.045 * s, hb.y + 0.04 * s, hb.z + fwz * 0.1 * s + sz * sg * 0.045 * s), { r: 0.011 * s + 0.012 * s * I, color: 0x8affc8, opacity: 0.55 * I, life: 0.1 });
    }
  }

  /* ---------- cámara ---------- */
  pose(shot, u, out, look, H) {
    const g = this.g, p = g.player, fx = Math.sin(g.introRoute), fz = Math.cos(g.introRoute), e = sm(u);
    const az = lerp(shot.from[0], shot.to[0], e), dist = lerp(shot.from[1], shot.to[1], e) * H, y = lerp(shot.from[2], shot.to[2], e) * H, ly = lerp(shot.from[3], shot.to[3], e) * H;
    const ax = -fx, azv = -fz, sx = fz, sz = -fx, ca = Math.cos(az), sa = Math.sin(az), dy = shot.track ? (p.introDy || 0) : 0;
    out.set(p.pos.x + (ax * ca + sx * sa) * dist, p.pos.y + y + dy, p.pos.z + (azv * ca + sz * sa) * dist);
    look.set(p.pos.x, p.pos.y + ly + dy, p.pos.z);
  }
  camera(k, pos, look, chase) {
    const H = this.g.player.H || 1.8, shots = this.cfg.shots;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), LA = new THREE.Vector3(), LB = new THREE.Vector3();
    if (k >= this.shotsT) { // vuelta a la cámara de juego
      const e = sm(cl((k - this.shotsT) / BACK));
      if (this.skipCam) { pos.lerpVectors(this.skipCam.pos, chase.pos, e); look.lerpVectors(this.skipCam.look, chase.look, e); return; }
      const s = shots[shots.length - 1]; this.pose(s, 1, A, LA, H);
      pos.lerpVectors(A, chase.pos, e); look.lerpVectors(LA, chase.look, e); return;
    }
    let t0 = 0, i = 0;
    while (i < shots.length - 1 && k >= t0 + shots[i].d) { t0 += shots[i].d; i++; }
    const s = shots[i], u = cl((k - t0) / s.d);
    this.pose(s, u, pos, look, H);
    const bl = s.cut ? 0 : 0.5;
    if (bl > 0 && k - t0 < bl) { // enlace suave con el plano anterior (o con la cámara de seguimiento en el primero)
      const w = sm((k - t0) / bl);
      if (i === 0) { pos.lerpVectors(chase.pos, pos, w); look.lerpVectors(chase.look, look, w); }
      else { this.pose(shots[i - 1], 1, A, LA, H); pos.lerpVectors(A, pos, w); look.lerpVectors(LA, look, w); }
    }
    this.lastPos = pos.clone(); this.lastLook = look.clone();
  }
  // saltar: salta al tramo final enlazando desde la cámara actual
  skip() {
    if (this.skipCam || !this.lastPos) return false;
    this.skipCam = { pos: this.lastPos.clone(), look: this.lastLook.clone() };
    return true;
  }
}
