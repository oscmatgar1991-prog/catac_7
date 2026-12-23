import * as THREE from 'three';
import { Nube } from './nube.js';
import { Cinta } from './dona_vfx.js';
import { espejismo } from '../mirage.js';

/* ======================================================================
   HABOOB AZUL DEL CLON · capa de dibujo que acompaña a su tormenta (y a la parte azul de la fusionada).
   Nubes de polvo azul en embudo revuelto, grandes corrientes de arena en espiral, estelas de energía que la
   atraviesan, ráfagas que se desprenden, ondas de presión, distorsión del aire y estallidos donde daña.
   No mueve ni daña nada: recibe posición, crecimiento y disipación de la habilidad.
   ====================================================================== */
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const sat = (v) => Math.max(0, Math.min(1, v));
const NUBES = 110;

export class TormentaAzul {
  constructor(g, ring) {
    this.g = g; this.ring = ring; this.t = 0; this.fin = false;
    this.p = new THREE.Vector3(); this.R = 2; this.H = 5; this.k = 0; this.a = 0;
    this.polvo = new Nube(NUBES, { c0: 0x123a9c, c1: 0x2f7bff, c2: 0x9ccfff, op: 0, maxPx: 300 });
    this.grano = new Nube(240, { c0: 0xe4f6ff, c1: 0x55b4ff, c2: 0x1546c8, op: 0.95, add: true, maxPx: 30 });
    this.rafaga = new Nube(140, { c0: 0x86c4ff, c1: 0x2a6ae0, c2: 0x0e2c80, op: 0.8, maxPx: 200 });
    this.semillas = Array.from({ length: NUBES }, () => ({ a: rnd(0, TAU), u: Math.random(), h: Math.random(), v: rnd(0.6, 1.5) }));
    this.arena = [0x2f7bff, 0x1650d0, 0x6ab8ff, 0x2462e6, 0x9cd4ff].map((c) => new Cinta(36, { c0: c, c1: 0xd8efff, op: 0.85 }));
    this.estelas = [0x8ad8ff, 0x4a9cff, 0xd8f4ff].map((c) => new Cinta(28, { c0: c, c1: 0xffffff, add: true, op: 0.95 }));
    this.cruce = this.estelas.map((_, i) => ({ a: i * 2.1, t: i / 3, y0: rnd(0.1, 0.5), y1: rnd(0.5, 1) }));
    this.group = new THREE.Group();
    this.group.add(this.polvo.points, this.rafaga.points, this.grano.points, ...this.arena.map((c) => c.mesh), ...this.estelas.map((c) => c.mesh));
    g.scene.add(this.group);
    this.ac = 0; this.acR = 0; this.ondaT = 0; this.lente = 0; this.golpes = new Map();
  }
  // pos: pie de la tormenta · radio/alto en metros · k: 0→1 formada · f: 1→0 disipándose
  update(dt, pos, { radio, alto, k = 1, f = 1 }) {
    const t = (this.t += dt), p = this.p.copy(pos);
    this.R = radio; this.H = alto; this.k = sat(k);
    const a = (this.a = sat(k * 2.2) * sat(f)), R = radio * (1 + (1 - sat(f)) * 0.7), H = alto * (0.3 + 0.7 * this.k);
    this.semillas.forEach((s, i) => {
      s.h += dt * 0.3 * s.v; if (s.h > 1) { s.h -= 1; s.a = rnd(0, TAU); }
      s.a += dt * (3.2 - 1.6 * s.u) * s.v;
      const lobulo = 1 + 0.24 * Math.sin(s.a * 3 + t * 2.3 + s.h * 7) + 0.12 * Math.sin(s.a * 7 - t * 4);
      const r = R * (0.25 + 0.6 * s.h + 0.3 * s.u) * lobulo;
      this.polvo.put(i, p.x + Math.cos(s.a) * r, p.y + 0.3 + s.h * H + Math.sin(t * 3 + s.a) * 0.2, p.z + Math.sin(s.a) * r, (0.8 + 1.5 * s.h) * (0.5 + s.u * 0.6) * radio * 0.34, 0.1 + 0.8 * s.h, s.a * 0.7 + s.u * 6);
    });
    this.polvo.flush();
    this.polvo.opacity = 0.62 * a;
    // corrientes de arena: hélices de radio y altura distintos, onduladas
    this.arena.forEach((c, i) => {
      const giro = t * (3.6 + i * 0.35) + i * (TAU / this.arena.length), base = 0.04 + i * 0.13;
      c.trazar((u, q) => {
        const an = giro - u * 3.9, r = R * (0.45 + 0.55 * (base + u * 0.45) + 0.16 * Math.sin(u * 8 + t * 4 + i));
        q.set(p.x + Math.cos(an) * r, p.y + H * (base + u * 0.34 + 0.06 * Math.sin(an * 2 + i)), p.z + Math.sin(an) * r);
      }, radio * (0.15 + 0.04 * (i % 2)), this.g.camera);
      c.mat.uniforms.uT.value = t; c.mat.uniforms.uA.value = 0.85 * a;
    });
    // estelas de energía que cruzan la nube de lado a lado
    this.estelas.forEach((c, i) => {
      const e = this.cruce[i];
      e.t += dt * 1.5; if (e.t > 1) { e.t -= 1; e.a = rnd(0, TAU); e.y0 = rnd(0.08, 0.6); e.y1 = rnd(0.4, 1); }
      c.trazar((u, q) => {
        const s = e.t * 1.6 - 0.45 + u * 0.55, x = (s - 0.5) * 2.5 * R, z = Math.sin(s * Math.PI) * R * 0.55;
        q.set(p.x + Math.cos(e.a) * x - Math.sin(e.a) * z, p.y + H * (e.y0 + (e.y1 - e.y0) * s) + Math.sin(s * 14 + t * 9) * 0.12, p.z + Math.sin(e.a) * x + Math.cos(e.a) * z);
      }, radio * 0.07, this.g.camera);
      c.mat.uniforms.uT.value = t; c.mat.uniforms.uA.value = 0.95 * a * Math.sin(Math.PI * e.t);
    });
    this.ac += dt * 110 * a;
    for (; this.ac >= 1; this.ac--) {
      const an = rnd(0, TAU), r = R * rnd(0.3, 1.15), v = rnd(4, 9);
      this.grano.emit(p.x + Math.cos(an) * r, p.y + rnd(0.05, H), p.z + Math.sin(an) * r, -Math.sin(an) * v, rnd(-0.3, 1.8), Math.cos(an) * v, rnd(0.25, 0.6), rnd(0.05, 0.17), 0.02);
    }
    this.acR += dt * 26 * a; // ráfagas que se desprenden de la nube principal
    for (; this.acR >= 1; this.acR--) {
      const an = rnd(0, TAU), y = p.y + rnd(0.2, H * 0.9), v = rnd(3, 6);
      this.rafaga.emit(p.x + Math.cos(an) * R, y, p.z + Math.sin(an) * R, Math.cos(an) * v - Math.sin(an) * v, rnd(-0.4, 0.9), Math.sin(an) * v + Math.cos(an) * v, rnd(0.45, 0.8), radio * 0.18, radio * 0.42);
    }
    this.ondaT -= dt;
    if (this.ondaT <= 0 && a > 0.5 && this.k > 0.6) { this.ondaT = 0.45; this.ring(p.x, null, p.z, { r0: R * 0.5, r1: R * 2.1, dur: 0.5, color: 0x2a78ff, opacity: 0.75, additive: false }); }
    this.lente -= dt;
    if (this.lente <= 0 && a > 0.3) { this.lente = 0.4; espejismo({ pos: this.p.clone().setY(p.y + H * 0.45), r: R * 0.9, crece: R * 1.4, fuerza: 0.75 * a, vida: 0.65 }); }
    this.pasos(dt);
  }
  pasos(dt) {
    this.grano.update(dt, { drag: 1 });
    this.rafaga.update(dt, { drag: 2 });
    for (const [e, v] of this.golpes) if ((v - dt) <= 0) this.golpes.delete(e); else this.golpes.set(e, v - dt);
  }
  // la tormenta está dañando a `e` en este fotograma: estallido azul (como mucho cada 0,35 s por enemigo)
  golpe(e) {
    if (this.golpes.has(e)) return;
    this.golpes.set(e, 0.35);
    const p = e.pos, y = p.y + Math.min(1.4, (e.height || 1.8) * 0.55);
    for (let i = 0; i < 18; i++) { const an = rnd(0, TAU), v = rnd(1.5, 5); this.grano.emit(p.x, y, p.z, Math.cos(an) * v, rnd(-0.5, 3), Math.sin(an) * v, rnd(0.25, 0.5), rnd(0.12, 0.24), 0.03); }
    for (let i = 0; i < 7; i++) { const an = rnd(0, TAU); this.rafaga.emit(p.x, y, p.z, Math.cos(an) * 2.5, rnd(0, 1.5), Math.sin(an) * 2.5, 0.45, 0.45, 1); }
    this.ring(p.x, p.y + 0.1, p.z, { r0: 0.2, r1: 1.8, dur: 0.35, color: 0x8ad0ff, opacity: 0.9, additive: false });
  }
  // fin: la tormenta se descompone en corrientes que se abren y se apagan; no queda nada
  soltar(vfx) {
    if (this.fin) return;
    this.fin = true;
    const pos = this.p.clone(), R = this.R, H = this.H, a0 = this.a, k = this.k, DUR = 0.9;
    if (a0 < 0.05) { this.dispose(); return; }
    const marca = new THREE.Group();
    marca.userData.alMorir = () => this.dispose();
    marca.userData.temp = true;
    vfx.add(marca, DUR, (it, dt) => {
      if (this.muerto) return;
      const u = sat(it.t / DUR);
      this.update(dt || 1 / 60, pos, { radio: R * (1 + u * 0.8), alto: H * (1 + u * 0.3), k, f: a0 * (1 - u) * (1 - u) });
    });
  }
  dispose() {
    if (this.muerto) return;
    this.muerto = true; this.fin = true;
    this.g.scene.remove(this.group);
    this.polvo.dispose(); this.grano.dispose(); this.rafaga.dispose();
    for (const c of this.arena) c.dispose();
    for (const c of this.estelas) c.dispose();
  }
}
