import * as THREE from 'three';
import { Nube } from './nube.js';
import { Cinta } from './dona_vfx.js';
import { espejismo } from '../mirage.js';
import { glowSprite } from '../blobfx.js';

/* ======================================================================
   ARENA MOVEDIZA · capa de dibujo (no decide nada: quién queda atrapado, cuánto y cuándo lo dice fenecclones.js).
   Ola de arena desde el clon · estallido al atrapar · corrientes que giran alrededor del cuerpo · corona de arena
   sobre la cabeza mientras está inmovilizado · ondas de presión · liberación en tonos claros.
   ====================================================================== */
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const sat = (v) => Math.max(0, Math.min(1, v));
const CORONA = 5;

export class ArenaViva {
  constructor(g, { origen, centro, R, suelo }) {
    this.g = g; this.o = origen.clone(); this.c = centro.clone(); this.R = R; this.suelo = suelo;
    this.t = 0; this.presas = new Map(); this.libres = [];
    this.arena = new Nube(360, { c0: 0xe9c476, c1: 0xc8953f, c2: 0x7a5424, op: 0.92, maxPx: 120 });
    this.luz = new Nube(220, { c0: 0xfff2c4, c1: 0xffc445, c2: 0xc87820, op: 0.95, add: true, maxPx: 34 });
    this.group = new THREE.Group();
    this.group.add(this.arena.points, this.luz.points);
    g.scene.add(this.group);
    this.ondaD = Math.max(0.001, Math.hypot(centro.x - origen.x, centro.z - origen.z));
  }
  // OLA DORADA por el suelo, del clon al centro del remolino
  ola(dt) {
    const dur = 0.45;
    if (this.t > dur) return;
    const k = this.t / dur, dx = (this.c.x - this.o.x) / this.ondaD, dz = (this.c.z - this.o.z) / this.ondaD;
    for (let i = 0; i < 9; i++) {
      const l = rnd(-1, 1) * (0.5 + k * 1.3), d = this.ondaD * k - Math.abs(l) * 0.35;
      const x = this.o.x + dx * d - dz * l, z = this.o.z + dz * d + dx * l, y = this.suelo(x, z);
      this.arena.emit(x, y + 0.15, z, dx * 2, rnd(0.8, 2.4), dz * 2, rnd(0.35, 0.65), rnd(0.35, 0.7), 0.15);
      if (i < 3) this.luz.emit(x, y + 0.25, z, dx * 3, rnd(0.5, 2), dz * 3, rnd(0.25, 0.5), 0.12, 0.03);
    }
  }
  // QUEDA ATRAPADO: salpicadura hacia arriba, onda y corrientes que lo envuelven
  atrapar(e) {
    if (this.presas.has(e)) return;
    const r = Math.max(0.6, Math.min(2.4, (e.radius || 0.6) * 1.35)), p = e.pos;
    const cintas = this.presas.size < 8 ? [[0x9a6420, 0xf0bc52], [0x6e4416, 0xc8892c], [0xb47c2c, 0xffd878]].map(([c0, c1]) => new Cinta(26, { c0, c1, op: 0.9 })) : [];
    for (const c of cintas) this.group.add(c.mesh);
    // CORONA DE ARENA: señal de «inmovilizado» (aro dorado con cuentas de luz que giran sobre la cabeza)
    const aro = new Cinta(40, { c0: 0x8a4c08, c1: 0xffd23c, op: 1 });
    const cuentas = Array.from({ length: CORONA }, () => glowSprite(0xffd860));
    aro.mesh.renderOrder = 8; this.group.add(aro.mesh, ...cuentas);
    this.presas.set(e, { r, cintas, aro, cuentas, t: 0, onda: 0, ac: 0 });
    for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), v = rnd(0.5, 2.6); this.arena.emit(p.x + Math.cos(a) * r * 0.5, p.y + 0.1, p.z + Math.sin(a) * r * 0.5, Math.cos(a) * v, rnd(2, 5), Math.sin(a) * v, rnd(0.4, 0.8), rnd(0.25, 0.55), 0.12); }
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; this.luz.emit(p.x, p.y + 0.3, p.z, Math.cos(a) * 5, rnd(0, 1), Math.sin(a) * 5, 0.35, 0.16, 0.04); }
    this.g.vfx && this.g.vfx.ring && this.onda(p, r * 0.4, r * 2.6, 0.4, 0xffd860, 0.95);
    espejismo({ pos: new THREE.Vector3(p.x, p.y + 0.6, p.z), r: r * 0.5, crece: r * 2, fuerza: 1, vida: 0.35, onda: true });
  }
  onda(p, r0, r1, dur, color, opacity) { if (this.ring) this.ring(p.x, p.y + 0.09, p.z, { r0, r1, dur, color, opacity, additive: false }); }
  // LIBERADO: la arena sale despedida y cae; aro claro que se abre (distinto del de captura, que es dorado y sube)
  soltar(e) {
    const s = this.presas.get(e);
    if (!s) return;
    this.presas.delete(e);
    const p = e.pos;
    for (let i = 0; i < 30; i++) { const a = rnd(0, TAU), v = rnd(2.5, 5); this.arena.emit(p.x + Math.cos(a) * s.r * 0.6, p.y + rnd(0.1, 0.9), p.z + Math.sin(a) * s.r * 0.6, Math.cos(a) * v, rnd(0.5, 2.5), Math.sin(a) * v, rnd(0.5, 0.9), rnd(0.3, 0.55), 0.1); }
    for (let i = 0; i < 16; i++) this.luz.emit(p.x + rnd(-0.4, 0.4), p.y + rnd(0.3, 1.2), p.z + rnd(-0.4, 0.4), rnd(-0.5, 0.5), rnd(1.5, 3.5), rnd(-0.5, 0.5), rnd(0.5, 0.9), 0.1, 0.02);
    this.onda(p, s.r * 0.5, s.r * 3.2, 0.55, 0xfff4d8, 0.85);
    this.quitarCorona(s);
    this.libres.push({ s, p: new THREE.Vector3(p.x, p.y, p.z), a: 1 });
  }
  // altura de la cabeza que asoma (sigue al hundimiento) para colocar la corona: se mide desde la profundidad de
  // hundimiento (bajo la barbilla), no desde la caja del modelo, que incluye lanzas levantadas
  cabeza(e, feet, lvl) {
    if (!feet || !feet.depth) return 1.8;
    const k = lvl * lvl * (3 - 2 * lvl);
    return Math.max(0.55, feet.depth / 0.86 + 0.4 - feet.depth * k);
  }
  corrientes(s, p, alto, fuerza) {
    s.cintas.forEach((c, i) => {
      const giro = s.t * (4.2 - i * 0.5) + i * (TAU / 3);
      c.trazar((u, q) => {
        const an = giro - u * 4.2, rr = s.r * (1.15 - 0.45 * u + 0.08 * Math.sin(u * 9 + s.t * 6));
        q.set(p.x + Math.cos(an) * rr, p.y + 0.08 + u * alto * (0.3 + 0.14 * i), p.z + Math.sin(an) * rr);
      }, (0.24 - i * 0.04) * s.r, this.g.camera);
      c.mat.uniforms.uT.value = s.t; c.mat.uniforms.uA.value = 0.92 * fuerza;
    });
  }
  // estado: (enemigo) → { feet, lvl } del sistema de inmovilización
  update(dt, estado) {
    this.t += dt;
    this.ola(dt);
    for (const [e, s] of this.presas) {
      s.t += dt; s.onda -= dt;
      const v = estado(e), p = e.pos, alto = this.cabeza(e, v && v.feet, v ? v.lvl : 1);
      const k = sat(s.t * 3);
      this.corrientes(s, p, Math.max(0.6, Math.min(1.4, alto)), k);
      if (s.onda <= 0) { s.onda = 0.55; this.onda(p, s.r * 0.6, s.r * 2.1, 0.55, 0xe2ac48, 0.8); } // presión sobre la superficie
      s.ac += dt * 22;
      for (; s.ac >= 1; s.ac--) {
        const a = rnd(0, TAU), rr = s.r * rnd(0.5, 1.3), x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
        if (Math.random() < 0.6) this.arena.emit(x, p.y + 0.1, z, -Math.sin(a) * 2.2, rnd(0.2, 1), Math.cos(a) * 2.2, rnd(0.4, 0.7), rnd(0.2, 0.42), 0.1);
        else this.luz.emit(x, p.y + 0.15, z, -Math.sin(a) * 0.8, rnd(0.9, 2.2), Math.cos(a) * 0.8, rnd(0.6, 1.1), 0.09, 0.02); // asciende y se dispersa
      }
      const y = p.y + alto + 0.22 + Math.sin(s.t * 3) * 0.05, rc = 0.5 * (1 + 0.9 * (1 - k));
      s.aro.trazar((u, q) => { const an = s.t * 3.4 - u * TAU * 0.88; q.set(p.x + Math.cos(an) * rc, y, p.z + Math.sin(an) * rc); }, 0.19, this.g.camera);
      s.aro.mat.uniforms.uT.value = s.t * 0.4; s.aro.mat.uniforms.uA.value = k;
      s.cuentas.forEach((c, i) => {
        const an = s.t * 3.4 + (i / CORONA) * TAU;
        c.position.set(p.x + Math.cos(an) * rc, y + Math.sin(an * 2) * 0.05, p.z + Math.sin(an) * rc);
        c.scale.setScalar(0.34 * k); c.material.opacity = 0.9;
      });
    }
    for (let i = this.libres.length - 1; i >= 0; i--) {
      const l = this.libres[i];
      l.a -= dt * 2.4; l.s.t += dt; l.s.r *= 1 + dt * 1.6;
      if (l.a <= 0) { this.fuera(l.s); this.libres.splice(i, 1); } else this.corrientes(l.s, l.p, 1, l.a);
    }
    this.arena.update(dt, { grav: 6, drag: 1.2 });
    this.luz.update(dt, { drag: 1.4 });
  }
  quitarCorona(s) {
    if (!s.aro) return;
    this.group.remove(s.aro.mesh, ...s.cuentas); s.aro.dispose();
    for (const c of s.cuentas) c.material.dispose();
    s.aro = null; s.cuentas = null;
  }
  fuera(s) { this.quitarCorona(s); for (const c of s.cintas) { this.group.remove(c.mesh); c.dispose(); } s.cintas.length = 0; }
  dispose() {
    for (const s of this.presas.values()) this.fuera(s);
    for (const l of this.libres) this.fuera(l.s);
    this.presas.clear(); this.libres.length = 0;
    this.g.scene.remove(this.group);
    this.arena.dispose(); this.luz.dispose();
  }
}
