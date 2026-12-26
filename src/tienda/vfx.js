// AURAS, ESTELAS, MASCOTAS Y DESTELLOS. Solo adorno: no colisionan, no dañan y son independientes de los poderes.
import * as THREE from 'three';
import { pieza, liberar } from './modelos.js';

const PI2 = Math.PI * 2;
const texturas = new Map();
function textura(forma, w = 64, h = 64) {
  if (texturas.has(forma)) return texturas.get(forma);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), m = w / 2;
  g.fillStyle = g.strokeStyle = '#fff';
  const halo = (r, a = 1) => { const q = g.createRadialGradient(m, m, 0, m, m, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; };
  if (forma === 'punto') { halo(m); halo(m * 0.4); }
  else if (forma === 'estrella') { halo(m * 0.55, 0.7); g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 5 : 31, a = (i / 8) * PI2; g.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r); } g.fill(); }
  else if (forma === 'cristal') { g.beginPath(); g.moveTo(m, 2); g.lineTo(m + 17, m); g.lineTo(m, h - 2); g.lineTo(m - 17, m); g.fill(); g.globalAlpha = 0.45; g.fillStyle = '#668'; g.beginPath(); g.moveTo(m, 2); g.lineTo(m, h - 2); g.lineTo(m - 17, m); g.fill(); }
  else if (forma === 'hoja') { g.beginPath(); g.moveTo(6, h - 6); g.quadraticCurveTo(4, 8, w - 6, 6); g.quadraticCurveTo(w - 8, h - 4, 6, h - 6); g.fill(); g.strokeStyle = 'rgba(40,60,40,.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(8, h - 8); g.lineTo(w - 10, 10); g.stroke(); }
  else if (forma === 'burbuja') { g.lineWidth = 4; g.beginPath(); g.arc(m, m, m - 5, 0, PI2); g.stroke(); g.globalAlpha = 0.18; g.beginPath(); g.arc(m, m, m - 7, 0, PI2); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(m - 10, m - 11, 6, 0, PI2); g.fill(); }
  else if (forma === 'llama') { const q = g.createRadialGradient(m, h * 0.68, 0, m, h * 0.68, m); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(m, 0); g.bezierCurveTo(w - 4, h * 0.45, w - 6, h - 4, m, h - 2); g.bezierCurveTo(6, h - 4, 4, h * 0.45, m, 0); g.fill(); }
  else if (forma === 'grano') { halo(m * 0.5); g.beginPath(); g.arc(m, m, 9, 0, PI2); g.fill(); }
  else if (forma === 'runas') { g.lineWidth = 5; for (const r of [m - 6, m - 40]) { g.beginPath(); g.arc(m, m, r, 0, PI2); g.stroke(); } g.lineWidth = 4; for (let i = 0; i < 24; i++) { const a = (i / 24) * PI2, r1 = m - 34, r2 = i % 3 ? m - 20 : m - 12; g.beginPath(); g.moveTo(m + Math.cos(a) * r1, m + Math.sin(a) * r1); g.lineTo(m + Math.cos(a + 0.09) * r2, m + Math.sin(a + 0.09) * r2); g.stroke(); } }
  else if (forma === 'velo') { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,.95)'); g.fillStyle = q; for (let x = 0; x < w; x += 4) { g.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(x * 0.11) * Math.sin(x * 0.037 + 1)); g.fillRect(x, h * (0.3 * Math.abs(Math.sin(x * 0.07))), 4, h); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texturas.set(forma, t); return t;
}
const sprite = (forma, color, suma = true) => new THREE.Sprite(new THREE.SpriteMaterial({ map: textura(forma), color, transparent: true, depthWrite: false, blending: suma ? THREE.AdditiveBlending : THREE.NormalBlending }));
const luz = (map, color, opacity, side = THREE.DoubleSide) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity, side, depthWrite: false, blending: THREE.AdditiveBlending });
const soltar = (g) => { g.removeFromParent(); g.traverse((o) => { if (o.userData.nxPieza || !o.userData.propio) return; o.geometry?.dispose?.(); o.material.dispose(); }); };

/* ---------- AURAS: suelo de runas, velo trasero, partículas y núcleos (esferas) en órbita ---------- */
export class Aura {
  constructor(fx) {
    this.fx = fx; this.g = new THREE.Group(); this.t = 0;
    const propio = (o) => { o.userData.propio = true; this.g.add(o); return o; };
    this.suelo = propio(new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), luz(textura('runas', 256, 256), fx.color, 0.7)));
    this.suelo.rotation.x = -Math.PI / 2; this.suelo.position.y = 0.04;
    // solo la cara de atrás: el velo nunca pasa por delante del héroe
    this.velo = propio(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.6, 1, 40, 1, true), luz(textura('velo', 256, 128), fx.color, 0.38, THREE.BackSide)));
    const n = { orbita: 14, ascenso: 30, espiral: 34, corona: 18, galaxia: 46 }[fx.tipo] || 24;
    this.p = Array.from({ length: n }, (_, i) => propio(sprite(fx.forma || 'punto', i % 3 ? fx.color : fx.color2)));
    const orbita = fx.frutas ? fx.frutas.map((n) => [n, 0.27]) : (fx.esferas || []).map((e) => [`esfera_${e}`, 0.17]);
    this.nucleos = orbita.map(([n, lado]) => { const o = pieza(n, lado); this.g.add(o); return o; });
  }
  update(dt, pos, alto = 1.8) {
    const t = (this.t += dt), n = this.p.length;
    this.g.position.copy(pos);
    this.suelo.rotation.z = t * 0.5; this.suelo.scale.setScalar(1 + 0.05 * Math.sin(t * 3));
    const hv = alto * 0.72; this.velo.scale.y = hv; this.velo.position.y = hv / 2 + 0.02; this.velo.rotation.y = t * 0.7;
    this.p.forEach((s, i) => {
      const k = i / n;
      let x, y, z, e = 0.1;
      switch (this.fx.tipo) {
        case 'orbita': { const a = t * 1.6 + k * PI2; x = Math.cos(a) * 0.85; z = Math.sin(a) * 0.85; y = alto * 0.42 + Math.sin(a * 2 + i) * 0.3; e = i % 3 ? 0.08 : 0.15; break; }
        case 'ascenso': { const v = (t * 0.45 + k * 7.3) % 1, a = i * 2.4, r = 0.45 + (i % 5) * 0.09; x = Math.cos(a) * r; z = Math.sin(a) * r; y = v * alto * 0.95; e = 0.13 * (1 - v) + 0.02; break; }
        case 'espiral': { const v = (t * 0.28 + k) % 1, a = v * Math.PI * 6 + (i % 2) * Math.PI; x = Math.cos(a) * 0.75 * (1 - v * 0.3); z = Math.sin(a) * 0.75 * (1 - v * 0.3); y = v * alto; e = 0.12 * Math.sin(v * Math.PI) + 0.02; break; }
        case 'corona': { const a = t * 0.9 + k * PI2; x = Math.cos(a) * 0.42; z = Math.sin(a) * 0.42; y = alto * 1.16 + Math.sin(t * 2 + i) * 0.03; e = i % 3 ? 0.09 : 0.17; break; }
        default: { const br = i % 2 ? Math.PI : 0, r = 0.45 + k * 0.7, a = br + r * 3.2 + t * 1.1; x = Math.cos(a) * r; z = Math.sin(a) * r; y = alto * 0.34 + Math.sin(a) * r * 0.25; e = 0.05 + (i % 7 === 0 ? 0.08 : 0.02); }
      }
      s.position.set(x, y, z); s.scale.setScalar(e);
    });
    this.nucleos.forEach((o, i) => { // por debajo de la cara
      const a = -t * 0.9 + (i / this.nucleos.length) * PI2;
      o.position.set(Math.cos(a) * 0.82, alto * (0.34 + 0.16 * (i % 2)) + Math.sin(t * 2 + i * 2) * 0.07, Math.sin(a) * 0.82);
      o.rotation.y = t * 1.5 + i; o.rotation.x = Math.sin(t + i) * 0.3;
    });
  }
  dispose() { soltar(this.g); }
}

/* ---------- ESTELAS: solo al moverse y se apagan solas ---------- */
const ESTELAS = { // forma, ritmo (por segundo), duración, tamaño, caída, suma de luz
  chispas: ['estrella', 34, 0.7, 0.2, 0.2, true], hojas: ['hoja', 26, 0.9, 0.2, -0.3, false], cristal: ['cristal', 26, 0.85, 0.2, -0.35, false],
  burbujas: ['burbuja', 22, 1.0, 0.2, 0.45, true], fuego: ['llama', 36, 0.55, 0.3, 0.6, true], arena: ['grano', 60, 0.7, 0.1, -0.5, false],
  cometa: ['punto', 40, 0.65, 0.3, 0.1, true], arcoiris: ['estrella', 40, 0.75, 0.24, 0.1, true], esferas: ['punto', 14, 0.9, 0.12, 0.1, true],
};
export class Estela {
  constructor(fx) {
    this.fx = fx; this.g = new THREE.Group(); this.i = 0; this.acc = 0; this.hue = 0;
    this.def = ESTELAS[fx.tipo] || ESTELAS.chispas;
    const [forma, , , , , suma] = this.def;
    this.p = Array.from({ length: 48 }, () => { const s = sprite(forma, fx.color, suma); s.visible = false; s.userData = { propio: true, vida: 0, dur: 1, v: new THREE.Vector3(), e: 0.2 }; this.g.add(s); return s; });
    this.bolas = (fx.esferas ? Array.from({ length: 10 }, (_, i) => pieza(`esfera_${fx.esferas[i % fx.esferas.length]}`, 0.14)) : []);
    this.bolas.forEach((b) => { b.visible = false; b.userData.vida = 0; this.g.add(b); });
    this.j = 0; this.cadaBola = 0;
  }
  update(dt, pos, velocidad, alto = 1.8) {
    const [, ritmo, dur, tam, subida] = this.def, { tipo, color, color2 } = this.fx;
    if (velocidad > 2.2) {
      this.acc += dt * ritmo;
      while (this.acc >= 1) {
        this.acc -= 1;
        const s = this.p[this.i++ % this.p.length], u = s.userData;
        s.visible = true;
        s.position.set(pos.x + (Math.random() - 0.5) * 0.3, pos.y + 0.12 + Math.random() * alto * 0.34, pos.z + (Math.random() - 0.5) * 0.3);
        u.dur = u.vida = dur * (0.8 + Math.random() * 0.4);
        u.e = tam * (0.7 + Math.random() * 0.6);
        u.v.set((Math.random() - 0.5) * 0.6, subida * (0.5 + Math.random()), (Math.random() - 0.5) * 0.6);
        s.material.rotation = tipo === 'fuego' || tipo === 'burbujas' ? 0 : Math.random() * PI2;
        if (tipo === 'arcoiris') s.material.color.setHSL((this.hue += 0.045) % 1, 0.95, 0.6);
        else s.material.color.set(Math.random() < 0.35 ? color2 : color);
      }
      if (this.bolas.length && (this.cadaBola -= dt) <= 0) {
        this.cadaBola = 0.12;
        const b = this.bolas[this.j++ % this.bolas.length];
        b.visible = true; b.userData.vida = 1;
        b.position.set(pos.x + (Math.random() - 0.5) * 0.3, pos.y + 0.3 + Math.random() * 0.45, pos.z + (Math.random() - 0.5) * 0.3);
      }
    }
    for (const s of this.p) {
      const u = s.userData;
      if (!s.visible) continue;
      u.vida -= dt;
      if (u.vida <= 0) { s.visible = false; continue; }
      const k = u.vida / u.dur;
      s.position.addScaledVector(u.v, dt);
      if (tipo === 'hojas') { s.position.x += Math.sin(u.vida * 9) * dt * 0.7; s.material.rotation += dt * 3; }
      s.material.opacity = Math.min(1, k * 1.6); s.scale.setScalar(u.e * (0.35 + 0.65 * k));
    }
    for (const b of this.bolas) {
      if (!b.visible) continue;
      b.userData.vida -= dt * 1.2;
      if (b.userData.vida <= 0) { b.visible = false; continue; }
      b.scale.setScalar(Math.min(1, b.userData.vida * 1.8)); b.position.y += dt * 0.15; b.rotation.y += dt * 4;
    }
  }
  dispose() { soltar(this.g); }
}

// la categoría Auras reúne auras y efectos de partículas
const EFECTOS = ['destellos', 'explosion', 'portal', 'fragmentos'];
export const crearAura = (fx) => (EFECTOS.includes(fx.tipo) ? new Vfx(fx) : new Aura(fx));

/* ---------- VFX: mascotas blob y efectos de destellos ---------- */
export class Vfx {
  constructor(fx) {
    this.fx = fx; this.g = new THREE.Group(); this.t = 0; this.pos = null;
    const propio = (o) => { o.userData.propio = true; this.g.add(o); return o; };
    if (fx.tipo === 'mascota') { this.mascota = pieza(fx.modelo, fx.alto || 0.46); this.g.add(this.mascota); this.sombra = propio(new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), luz(textura('punto'), fx.color, 0.45))); this.sombra.rotation.x = -Math.PI / 2; }
    const n = fx.tipo === 'mascota' ? 12 : fx.tipo === 'fragmentos' ? 16 : 40;
    this.p = Array.from({ length: n }, (_, i) => propio(sprite(fx.forma || 'estrella', i % 2 ? fx.color : fx.color2, fx.tipo !== 'fragmentos')));
    if (fx.tipo === 'portal') this.aros = [0, 1, 2].map(() => { const a = propio(new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.018, 6, 48), luz(null, fx.color, 0.8))); a.rotation.x = Math.PI / 2; return a; });
  }
  // en partida: `yaw` = hacia dónde mira el héroe; en la tienda la mascota se queda a la vista, a un lado
  update(dt, pos, alto = 1.8, yaw = 0, escaparate = false) {
    const t = (this.t += dt), tipo = this.fx.tipo;
    this.g.position.set(0, 0, 0);
    if (tipo === 'mascota' && this.fx.alto) { // miniatura de jefe: de pie en el suelo, detrás y a un lado
      const lx = escaparate ? -0.95 : -1.5, lz = escaparate ? -1.1 : -0.8, m = this.mascota;
      const dx = pos.x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, dz = pos.z - Math.sin(yaw) * lx + Math.cos(yaw) * lz;
      const d = { x: dx, y: pos.y + this.fx.alto / 2 + 0.02, z: dz };
      if (!this.pos || this.pos.distanceToSquared(d) > 36) this.pos = new THREE.Vector3(d.x, d.y, d.z);
      else this.pos.lerp(d, Math.min(1, dt * 5));
      m.userData.mixer?.update(dt);
      m.position.copy(this.pos); m.scale.setScalar(Math.min(1, t / 0.6)); m.rotation.set(0, escaparate ? 0.45 : yaw, 0);
      this.sombra.position.set(this.pos.x, pos.y + 0.03, this.pos.z); this.sombra.scale.setScalar(2);
      this.p.forEach((s, i) => { const v = (t * 0.5 + i / this.p.length) % 1, a = i * 2.4; s.position.set(this.pos.x + Math.cos(a) * 0.5, pos.y + v * this.fx.alto, this.pos.z + Math.sin(a) * 0.5); s.scale.setScalar(0.09 * Math.sin(v * Math.PI)); });
      return;
    }
    if (tipo === 'mascota') {
      const lado = this.fx.lado || 1; // los huevos van al otro lado
      const lx = (escaparate ? 0.92 : -0.75) * lado, lz = escaparate ? 0.15 : -0.45;
      const dx = pos.x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, dz = pos.z - Math.sin(yaw) * lx + Math.cos(yaw) * lz;
      const dy = pos.y + alto * 0.62 + Math.sin(t * 2.4) * 0.09;
      if (!this.pos || this.pos.distanceToSquared({ x: dx, y: dy, z: dz }) > 36) this.pos = new THREE.Vector3(dx, dy, dz);
      else this.pos.lerp({ x: dx, y: dy, z: dz }, Math.min(1, dt * 6));
      const nace = Math.min(1, t / 0.6), bote = Math.sin(t * 4.8) * 0.06, m = this.mascota;
      m.position.copy(this.pos); m.scale.set(nace * (1 + bote), nace * (1 - bote), nace * (1 + bote));
      m.rotation.set(0, (escaparate ? -0.35 : yaw) + Math.sin(t * 0.9) * 0.25, Math.sin(t * 1.7) * 0.07);
      this.sombra.position.set(this.pos.x, pos.y + 0.03, this.pos.z);
      this.p.forEach((s, i) => {
        if (t < 0.8) { const a = i / this.p.length * PI2, r = t * 1.1; s.position.set(this.pos.x + Math.cos(a) * r, this.pos.y + Math.sin(a) * r, this.pos.z); s.scale.setScalar(0.16 * (1 - t / 0.8)); return; }
        const v = (t * 0.8 + i / this.p.length) % 1;
        s.position.set(this.pos.x + Math.sin(i * 2.4 + t) * 0.18, this.pos.y - 0.1 - v * 0.45, this.pos.z + Math.cos(i * 2.4 + t) * 0.18); s.scale.setScalar(0.07 * (1 - v));
      });
      return;
    }
    this.p.forEach((s, i) => {
      const k = i / this.p.length;
      if (tipo === 'destellos') { const a = i * 2.39996, r = 0.55 + ((i * 7) % 10) * 0.055, f = Math.max(0, Math.sin(t * 2.2 + i * 1.7)); s.position.set(pos.x + Math.cos(a) * r, pos.y + ((i * 13) % 20) / 20 * alto * 1.15, pos.z + Math.sin(a) * r); s.scale.setScalar(0.2 * f * f * f + 0.01); }
      else if (tipo === 'explosion') { const grupo = i % 4, v = (t * 0.7 + grupo * 0.25) % 1, c = Math.floor(t * 0.7 + grupo * 0.25) * 2.1 + grupo * 1.6, a = (Math.floor(i / 4) / 10) * PI2, r = v * 0.42; s.position.set(pos.x + Math.cos(c) * 0.8 + Math.cos(a) * r, pos.y + alto * (0.2 + 0.2 * grupo) + Math.sin(a) * r, pos.z + Math.sin(c) * 0.8); s.scale.setScalar(0.17 * (1 - v)); s.material.opacity = 1 - v; }
      else if (tipo === 'portal') { const v = (t * 0.55 + k) % 1, a = i * 2.4; s.position.set(pos.x + Math.cos(a) * 0.7, pos.y + v * alto * 1.1, pos.z + Math.sin(a) * 0.7); s.scale.setScalar(0.11 * Math.sin(v * Math.PI)); }
      else { const a = t * 0.7 + k * PI2, r = 0.78 + (i % 3) * 0.08; s.position.set(pos.x + Math.cos(a) * r, pos.y + alto * (0.14 + 0.5 * ((i * 5) % 8) / 8) + Math.sin(t * 1.8 + i) * 0.06, pos.z + Math.sin(a) * r); s.scale.setScalar(0.09 + (i % 4) * 0.028); s.material.rotation = t + i; }
    });
    this.aros?.forEach((a, i) => { const v = (t * 0.55 + i / 3) % 1; a.position.set(pos.x, pos.y + v * alto * 1.1, pos.z); a.scale.setScalar(1 - 0.3 * v); a.material.opacity = 0.7 * Math.sin(v * Math.PI); });
  }
  dispose() { soltar(this.g); if (this.fx.alto) liberar(this.fx.modelo); }
}
