/* COLETAZO DE KAIRO, capa de fuego (su mundo: Cenizara): llamas que recorren la cola, anillo y torbellino de fuego
   al atrapar, y en el azote columna, onda, grietas encendidas, humo y ascuas. Solo dibujo: ni daño ni colisión. */
import * as THREE from 'three';
import { espejismo } from '../mirage.js';
import { Particulas, FORMA } from '../jefes/particulas.js';
import { marca, columna, cupula, MARCA } from '../jefes/piezas.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

export function fuegoKairo(skill) {
  const scene = skill.g.scene, movil = navigator.maxTouchPoints > 0, C = movil ? 0.5 : 1;
  const llamas = new Particulas(scene, Math.round(500 * C), false); // mezcla normal: conserva el color sobre fondos claros
  const ascuas = new Particulas(scene, Math.round(400 * C), true);
  const piezas = [];
  let suelo = skill.p.pos.y, resto = 0, chorro = null;
  const luz = new THREE.PointLight(0xff7a20, 0, 16, 2); scene.add(luz);
  const gota = (x, y, z, o = {}) => llamas.emite({ x, y, z, vx: rnd(-2, 2), vy: rnd(3, 8), vz: rnd(-2, 2), grav: 16, vida: rnd(0.6, 1.1), s0: rnd(0.14, 0.28), s1: 0.06, forma: FORMA.gota, estira: 1.4, c0: 0xffa020, c1: 0xb01800, a: 0.95, k: 1.4, ...o });
  const quitaChorro = () => { if (!chorro) return; scene.remove(chorro.haz); chorro.haz.material.dispose(); chorro = null; };
  // GÉISER: chorro vivo de fuego y lava líquida que oscila; no es una columna sólida
  const mana = (dt) => {
    const G = chorro; G.t += dt;
    if (G.fin >= 0) G.fin += dt;
    const f = G.fin < 0 ? 1 : Math.max(0, 1 - G.fin / 0.55);
    if (!f) return quitaChorro();
    const h = G.h * (0.25 + 0.75 * f), ola = (y) => Math.sin(G.t * 11 + y * 1.7) * 0.06 * y;
    for (let i = 0; i < veces(12 * f); i++) {
      const y = rnd(0, h);
      llama(G.x + ola(y) + rnd(-0.22, 0.22), G.base + y, G.z + rnd(-0.22, 0.22), { vy: rnd(3, 8), vida: rnd(0.16, 0.3), s0: rnd(0.45, 0.85), s1: 0.2 });
    }
    for (let i = 0; i < veces(3 * f); i++) { const y = rnd(0, h); ascua(G.x + ola(y), G.base + y, G.z, { vx: rnd(-0.4, 0.4), vy: rnd(6, 11), vz: rnd(-0.4, 0.4), vida: 0.25, s0: rnd(0.3, 0.5), s1: 0.05 }); }
    for (let i = 0; i < veces(2 * f); i++) { gota(G.x + ola(h), G.base + h, G.z); gota(G.x, G.base + 0.2, G.z, { vy: rnd(2, 5) }); }
    G.haz.position.set(G.x + ola(h) * 0.4, G.base, G.z); G.haz.scale.set(0.55 * f, h, 0.55 * f);
    G.haz.material.uniforms.uT.value = G.t; G.haz.material.uniforms.uA.value = 0.75 * f;
    G.calor -= dt;
    if (G.calor <= 0) { G.calor = 0.22; espejismo({ pos: new THREE.Vector3(G.x, G.base + h * 0.6, G.z), r: 1.6, crece: 1.2, fuerza: 0.6, vida: 0.35, onda: true, tinte: 0 }); }
    luz.position.set(G.x, G.base + h * 0.7, G.z); luz.intensity = 26 * f;
  };

  const veces = (n) => { const x = n * C + resto, k = Math.floor(x); resto = x - k; return k; };
  const llama = (x, y, z, o = {}) => llamas.emite({ x, y, z, vx: rnd(-0.3, 0.3), vy: rnd(0.8, 2), vz: rnd(-0.3, 0.3), vida: rnd(0.25, 0.5), s0: rnd(0.35, 0.6), s1: 0.12, forma: FORMA.llama, c0: 0xffb030, c1: 0xc81e00, a: 0.92, k: 1.25, ...o });
  const ascua = (x, y, z, o = {}) => ascuas.emite({ x, y, z, vx: rnd(-1, 1), vy: rnd(1, 3.5), vz: rnd(-1, 1), vida: rnd(0.4, 0.9), freno: 1.2, s0: rnd(0.06, 0.13), s1: 0.02, forma: FORMA.brillo, c0: 0xffd070, c1: 0xff3a00, k: 2, ...o });
  const humo = (x, y, z, o = {}) => llamas.emite({ x, y, z, vx: rnd(-0.6, 0.6), vy: rnd(0.6, 1.8), vz: rnd(-0.6, 0.6), freno: 1, vida: rnd(0.8, 1.5), s0: 0.6, s1: rnd(1.6, 2.4), forma: FORMA.humo, c0: 0x3a2a24, c1: 0x140c0a, a: 0.5, ...o });
  const pieza = (m, dur, paso) => { m.position.y = suelo; scene.add(m); piezas.push({ m, t: 0, dur, paso }); paso(m, 0, 0); return m; };

  skill.linger({
    life: 9,
    update: (dt) => {
      luz.intensity *= Math.exp(-6 * dt);
      if (chorro) mana(dt);
      for (let i = piezas.length - 1; i >= 0; i--) {
        const q = piezas[i]; q.t += dt;
        const k = q.t / q.dur;
        if (k >= 1) { scene.remove(q.m); q.m.material.dispose(); piezas.splice(i, 1); continue; }
        q.m.material.uniforms.uT.value = q.t;
        q.paso(q.m, k, q.t);
      }
      llamas.update(dt, suelo); ascuas.update(dt, suelo);
    },
    end: () => { quitaChorro(); scene.remove(luz); luz.dispose(); for (const q of piezas) { scene.remove(q.m); q.m.material.dispose(); } piezas.length = 0; llamas.dispose(); ascuas.dispose(); },
  });

  return {
    // cada fotograma con la cola alargada: llamas a lo largo de ella, más vivas donde pasa la onda
    cola(pts, pulso, fuerza = 1) {
      const N = pts.length;
      for (let i = 0; i < veces(7 * fuerza); i++) {
        const p = pts[Math.floor(Math.random() * N)];
        llama(p.x + rnd(-0.1, 0.1), p.y + rnd(0.05, 0.2), p.z + rnd(-0.1, 0.1), { s0: rnd(0.25, 0.45), vy: rnd(0.4, 1.4) });
        if (Math.random() < 0.35) ascua(p.x, p.y, p.z);
      }
      if (pulso >= 0 && pulso <= 1) {
        const p = pts[Math.round(pulso * (N - 1))];
        for (let i = 0; i < veces(5); i++) llama(p.x + rnd(-0.2, 0.2), p.y + rnd(0, 0.3), p.z + rnd(-0.2, 0.2), { s0: rnd(0.6, 0.9) });
        ascua(p.x, p.y, p.z, { vy: rnd(2, 5) });
      }
    },
    // PRESIÓN: el suelo se hincha y se agrieta, sale vapor
    presion(c) {
      suelo = c.y;
      const x = c.x, z = c.z, y = c.y;
      pieza(marca(MARCA.grietas, 0xff7a10, 0xa01a00, { aditiva: false }), 3.6, (m, k, t) => { m.position.set(x, y + 0.07, z); m.scale.setScalar(2.6); m.material.uniforms.uK.value = Math.min(1, t * 2.4); m.material.uniforms.uA.value = Math.min(1, (1 - k) * 2.2); });
      pieza(cupula(0xffb040, 0xb02000), 0.45, (m, k) => { m.position.set(x, y - 0.1, z); m.scale.set(0.5 + 1.1 * k, 0.55 * k, 0.5 + 1.1 * k); m.material.uniforms.uA.value = 0.9 * k; });
    },
    vapor(c) {
      for (let i = 0; i < veces(3); i++) { const a = rnd(0, TAU), r = rnd(0.4, 1.8); humo(c.x + Math.cos(a) * r, c.y + 0.15, c.z + Math.sin(a) * r, { vy: rnd(1.5, 3), vida: rnd(0.4, 0.8), s0: 0.3, s1: 1.1, c0: 0xf0e4d8, c1: 0x9a8a80, a: 0.4 }); gota(c.x, c.y + 0.15, c.z, { vy: rnd(1.5, 3.5), s0: 0.12 }); }
    },
    // ESTALLIDO: revienta el géiser; devuelve el control de su altura y de su apagado
    geiser(c) {
      quitaChorro(); suelo = c.y;
      const haz = columna(0xffd050, 0xd02800); scene.add(haz);
      const G = chorro = { haz, x: c.x, z: c.z, base: c.y, h: 0.5, t: 0, fin: -1, calor: 0 };
      pieza(marca(MARCA.choque, 0xfff0c0, 0xff5000), 0.45, (m, k) => { m.position.set(c.x, c.y + 0.1, c.z); m.scale.setScalar(4.5); m.material.uniforms.uK.value = k; });
      for (let i = 0; i < veces(40); i++) { const a = rnd(0, TAU), v = rnd(2, 6); llama(c.x, c.y + 0.2, c.z, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(1, 7), freno: 2, s0: rnd(0.6, 1.1) }); gota(c.x, c.y + 0.3, c.z, { vx: Math.cos(a) * v * 0.7, vz: Math.sin(a) * v * 0.7, vy: rnd(5, 11) }); }
      for (let i = 0; i < veces(16); i++) { const a = rnd(0, TAU); humo(c.x + Math.cos(a) * 1.4, c.y + 0.3, c.z + Math.sin(a) * 1.4); }
      return { altura: (h) => { G.h = Math.max(0.5, h); }, apaga: () => { if (G.fin < 0) G.fin = 0; } };
    },
    // estela de cometa alrededor de Kairo
    cometa(c, fuerza = 1) {
      for (let i = 0; i < veces(6 * fuerza); i++) llama(c.x + rnd(-0.45, 0.45), c.y + rnd(0, 1), c.z + rnd(-0.45, 0.45), { vx: rnd(-0.2, 0.2), vy: rnd(0.2, 1), vz: rnd(-0.2, 0.2), vida: rnd(0.2, 0.4), s0: rnd(0.4, 0.75) });
      for (let i = 0; i < veces(2 * fuerza); i++) ascua(c.x, c.y + 0.5, c.z);
      luz.position.set(c.x, c.y + 0.8, c.z); luz.intensity = Math.max(luz.intensity, 22);
    },
    // aro de fuego que deja la cola al girar con la presa
    aro(c, r, ang, y) {
      for (let i = 0; i < veces(5); i++) {
        const a = ang - rnd(0, 0.7);
        llama(c.x + Math.sin(a) * r, y + rnd(-0.1, 0.25), c.z + Math.cos(a) * r, { vx: 0, vz: 0, vy: rnd(0.2, 0.9), vida: rnd(0.45, 0.65), s0: rnd(0.4, 0.65) });
      }
    },
    // se agazapa: el calor    // se agazapa: el calor se concentra a sus pies
    carga(c) {
      suelo = c.y;
      for (let i = 0; i < veces(4); i++) {
        const a = rnd(0, TAU), r = rnd(0.5, 1.5), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        ascua(x, c.y + 0.1, z, { vx: -Math.cos(a) * r * 1.6, vz: -Math.sin(a) * r * 1.6, vy: rnd(0.3, 1.5) });
        if (Math.random() < 0.4) llama(x, c.y + 0.15, z, { s0: rnd(0.25, 0.4) });
      }
    },
    // torbellino de fuego que gira alrededor de la presa mientras está sujeta
    torbellino(c, r, h, fuerza = 1) {
      for (let i = 0; i < veces(4 * fuerza); i++) {
        const a = rnd(0, TAU), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, y = c.y + rnd(0, h);
        llama(x, y, z, { cx: c.x, cz: c.z, w: 7, vx: 0, vz: 0, s0: rnd(0.3, 0.55), vy: rnd(0.8, 2.2) });
        if (Math.random() < 0.5) ascua(x, y, z, { cx: c.x, cz: c.z, w: 9, vx: 0, vz: 0 });
      }
    },
    atrapa(c, y) {
      suelo = c.y;
      for (let i = 0; i < veces(46); i++) { const a = rnd(0, TAU), v = rnd(2, 5.5); llama(c.x, y, c.z, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(-0.5, 2.5), freno: 3, s0: rnd(0.45, 0.75) }); ascua(c.x, y, c.z, { vx: Math.cos(a) * v * 1.4, vz: Math.sin(a) * v * 1.4 }); }
      pieza(marca(MARCA.choque, 0xffe0a0, 0xff4a00), 0.35, (m, k) => { m.material.uniforms.uK.value = k; m.scale.setScalar(2.8); m.position.y = suelo + 0.08; });
    },
    azote(c, R) {
      suelo = c.y;
      luz.position.set(c.x, c.y + 1.2, c.z); luz.intensity = 60;
      espejismo({ pos: new THREE.Vector3(c.x, c.y + 0.6, c.z), r: R * 0.6, crece: R * 1.4, fuerza: 1.2, vida: 0.45, onda: true, tinte: 0 });
      for (let i = 0; i < veces(46); i++) { const a = rnd(0, TAU), v = rnd(2, 8); gota(c.x, c.y + 0.3, c.z, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(3, 10) }); }
      pieza(marca(MARCA.grietas, 0xff6a10, 0x9a1600, { aditiva: false }), 2.6, (m, k, t) => { m.position.set(c.x, c.y + 0.07, c.z); m.scale.setScalar(R * 1.05); m.material.uniforms.uK.value = Math.min(1, t * 3); m.material.uniforms.uA.value = Math.min(1, (1 - k) * 2.2); });
      pieza(marca(MARCA.choque, 0xfff0c0, 0xff5000), 0.5, (m, k) => { m.position.set(c.x, c.y + 0.1, c.z); m.scale.setScalar(R * 1.5); m.material.uniforms.uK.value = k; });
      pieza(columna(0xffc040, 0xc82000), 0.75, (m, k) => { m.position.set(c.x, c.y, c.z); const r = R * (0.22 + 0.2 * k); m.scale.set(r, 4.4 * Math.min(1, k * 4), r); m.material.uniforms.uA.value = 1 - k * k; });
      pieza(cupula(0xffd070, 0xd83000), 0.45, (m, k) => { m.position.set(c.x, c.y, c.z); const r = R * (0.25 + 0.95 * (1 - (1 - k) * (1 - k))); m.scale.set(r, r * 0.55, r); m.material.uniforms.uA.value = 1 - k; });
      for (let i = 0; i < veces(90); i++) { // corona de llamaradas que se abre
        const a = rnd(0, TAU), v = rnd(3, 9);
        llama(c.x + Math.cos(a) * 0.6, c.y + 0.25, c.z + Math.sin(a) * 0.6, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(0.3, 3), freno: 2.6, vida: rnd(0.35, 0.75), s0: rnd(0.6, 1.1) });
      }
      for (let i = 0; i < veces(70); i++) { const a = rnd(0, TAU), v = rnd(1, 7); ascua(c.x, c.y + 0.3, c.z, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(3, 9), grav: 11, freno: 0.4, vida: rnd(0.8, 1.5) }); }
      for (let i = 0; i < veces(26); i++) { const a = rnd(0, TAU), r = rnd(0, R * 0.8); humo(c.x + Math.cos(a) * r, c.y + 0.3, c.z + Math.sin(a) * r, { espera: rnd(0.05, 0.4) }); }
    },
  };
}
