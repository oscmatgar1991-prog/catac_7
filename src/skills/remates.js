/* ======================================================================
   REMATES DEL COMBO (3.er golpe de arma)
   No cambia el combate: los golpes 1 y 2 quedan como estaban y el 3.º
   conserva sus mismos impactos, daños, coste y recarga. Encima se añade:
     · ANTICIPACIÓN: pose de carga y energía que se reúne en el héroe
     · REMATE propio de cada héroe (sustituye a la onda genérica)
     · REACCIÓN del enemigo alcanzado (sale por los aires, gira, queda
       derribado…); solo se mueve el modelo, nunca su posición de juego
     · desvanecimiento de todo (no queda nada en la escena)
   ====================================================================== */
import * as THREE from 'three';
import { V } from './base.js';
import { rnd, TAU } from './attack.js';
import { terrainH } from '../terrain.js';

/* ---------- geometrías compartidas (se crean una sola vez) ---------- */
let GEO = null;
function geos() {
  if (GEO) return GEO;
  const spike = new THREE.ConeGeometry(0.5, 1, 5); spike.translate(0, 0.5, 0);
  const pillar = new THREE.CylinderGeometry(0.6, 1, 1, 16, 1, true); pillar.translate(0, 0.5, 0);
  return (GEO = {
    spike, pillar,
    slab: new THREE.DodecahedronGeometry(0.5, 0),
    crystal: new THREE.OctahedronGeometry(0.5, 0),
    sphere: new THREE.SphereGeometry(1, 16, 12),
    torus: new THREE.TorusGeometry(1, 0.05, 6, 36),
    disc: new THREE.CircleGeometry(1, 32),
  });
}
const glow = (color, opacity = 0.8, k = 1.6) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k * 0.72), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
const rock = (color, emissive, e = 0.6) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: e, roughness: 0.45, metalness: 0.35, flatShading: true, transparent: true });

// malla suelta que se anima y se retira sola
function mesh(c, geo, mat, x, y, z, life, upd) {
  const m = new THREE.Mesh(geo, mat);
  m.userData.own = true;
  m.position.set(x, y, z);
  m.renderOrder = 5;
  c.vfx.add(m, life, (it, dt) => upd(m, it.t / life, it.t, dt));
  return m;
}
// temporizador ligado a la escena (se cancela si se cambia de mundo, al limpiar los efectos)
function later(c, secs, fn) { let done = false; c.vfx.add(new THREE.Group(), secs + 0.05, (it) => { if (!done && it.t >= secs) { done = true; fn(); } }); }
const out = (k) => 1 - Math.pow(1 - Math.min(1, k), 3);
const fade = (k, from = 0.6) => (k < from ? 1 : Math.max(0, 1 - (k - from) / (1 - from)));
const floor = (c, x, z) => (c.p.floorY ? c.p.floorY(x, z, c.p.pos.y + 0.8) : terrainH(x, z));

/* ---------- energía que se reúne antes de golpear ---------- */
function gather(c, at, color, color2, n) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), h = rnd(-0.4, 0.8), r = rnd(0.9, 1.6), life = 0.26;
    const sx = at.x + Math.cos(a) * r, sy = at.y + h, sz = at.z + Math.sin(a) * r;
    mesh(c, geos().crystal, glow(i % 2 ? color : color2, 0.9, 1.8), sx, sy, sz, life, (m, k) => {
      const e = k * k;
      m.position.set(sx + (at.x - sx) * e, sy + (at.y - sy) * e, sz + (at.z - sz) * e);
      m.scale.set(0.05, 0.05 + 0.18 * e, 0.05);
      m.lookAt(at); m.rotateX(Math.PI / 2);
      m.material.opacity = Math.min(1, k * 3) * 0.9;
    });
  }
}
// anillo en el suelo que SE CIERRA hacia el héroe: aviso de que viene el golpe grande
function focusRing(c, color, dur, r = 2.4) {
  const p = c.p;
  mesh(c, geos().torus, glow(color, 0, 1.6), p.pos.x, floor(c, p.pos.x, p.pos.z) + 0.08, p.pos.z, dur, (m, k) => {
    m.rotation.x = Math.PI / 2; m.position.x = p.pos.x; m.position.z = p.pos.z;
    m.scale.setScalar(0.5 + (r - 0.5) * (1 - k));
    m.material.opacity = 0.85 * Math.min(1, k * 2.5);
  });
}

/* ---------- reacción del enemigo ---------- */
// Solo toca valores visuales que el juego ya usa (liftY, liftSpin, punch, animación de golpe).
export function react(c, t, { height = 1.2, spin = 0, dur = 0.75, shake = 0 } = {}) {
  if (!t || t.prop || t.dead) return;
  t.punch = 1;
  const dx = t.pos.x - c.p.pos.x, dz = t.pos.z - c.p.pos.z, l = Math.hypot(dx, dz) || 1;
  t.punchDx = dx / l; t.punchDz = dz / l;
  if (t.heavy) { // el jefe no sale volando: encaja el golpe y se estremece
    if (t.state === 'idle' || t.state === 'recover') t.hitAnimT = 0.6;
    later(c, 0.14, () => { if (!t.dead) t.punch = 0.8; });
    return;
  }
  if (t.soldier && t.state !== 'down' && t.state !== 'getup' && t.setState) t.setState('down'); // cae derribado y se levanta
  c.vfx.add(new THREE.Group(), dur, (it) => {
    if (t.dead) return;
    const k = Math.min(1, it.t / dur), end = it.t >= dur - 0.02;
    t.liftY = end ? 0 : Math.sin(Math.min(1, k * 1.15) * Math.PI) * height * (k < 0.87 ? 1 : 0);
    if (spin) t.liftSpin = end ? 0 : spin * out(k);
    if (shake && !end) t.punch = Math.max(t.punch || 0, shake * (1 - k));
  });
}

/* ====================================================================== */
/*  Los ocho remates. charge: durante la anticipación · burst: una vez en  */
/*  el punto del golpe · hit: en cada enemigo alcanzado                    */
/* ====================================================================== */
export const R = {
  /* JAGLION — OBSIDIANA: una falla de cuchillas de obsidiana con vetas de lava revienta el suelo delante de la estocada */
  jago: {
    dur: 0.34, color: 0xff7a1a, color2: 0x4aa8ff, reach: 3.2, delay: 0.3,
    pose: { x: -0.9, y: -0.55, f: -1.7, w: 0.1, r: 0.3 }, body: { spin: -0.55, rx: -0.16, sy: 0.93, dy: -0.04 },
    charge(c, k) { // fragmentos minerales que orbitan y se pegan a la hoja
      const t = c.tipPos();
      if (Math.random() < 0.55) { const a = rnd(0, TAU); mesh(c, geos().slab, rock(0x17121c, 0xff5a10, 0.5), t.x, t.y, t.z, 0.24, (m, u) => { m.position.set(t.x + Math.cos(a + u * 5) * 0.7 * (1 - u), t.y + 0.35 * (1 - u), t.z + Math.sin(a + u * 5) * 0.7 * (1 - u)); m.scale.setScalar(0.17 * (1 - u * 0.5)); m.rotation.set(u * 9, u * 7, 0); }); }
    },
    burst(c, P) {
      const p = c.p, f = c.fwd, n = 9, len = Math.max(3.4, Math.hypot(P.x - p.pos.x, P.z - p.pos.z) + 1.4);
      for (let i = 0; i < n; i++) {
        const d = 0.9 + (len - 0.9) * (i / (n - 1)), side = (i % 2 ? 1 : -1) * rnd(0.05, 0.4);
        const x = p.pos.x + f.x * d + f.z * side, z = p.pos.z + f.z * d - f.x * side;
        later(c, i * 0.028, () => {
          const y = floor(c, x, z), h = 0.7 + 1.7 * (i / n) + rnd(0, 0.35), w = 0.34 + 0.3 * (i / n);
          const tx = side * 0.5 + rnd(-0.15, 0.15), tz = rnd(-0.3, 0.05);
          mesh(c, geos().spike, rock(0x140f1a, 0x5a1c08, 0.9), x, y - 0.05, z, 1.15, (m, k, t) => { m.rotation.set(tz + f.z * 0.25, rnd(0, 0.01), tx - f.x * 0.25); m.scale.set(w, h * out(t / 0.1) * (k > 0.75 ? 1 - (k - 0.75) * 4 : 1) + 0.001, w); m.material.opacity = fade(k, 0.75); });
          mesh(c, geos().spike, glow(0xff6a12, 0.8, 1.7), x, y - 0.05, z, 0.5, (m, k, t) => { m.rotation.set(tz + f.z * 0.25, 0, tx - f.x * 0.25); m.scale.set(w * 0.55, h * 1.12 * out(t / 0.1) + 0.001, w * 0.55); m.material.opacity = 0.8 * (1 - k); });
          for (let j = 0; j < 3; j++) { c.g.fx.rock(x, y + 0.3, z); c.g.fx.ember(x, y + 0.4, z, 1.5); }
          c.g.fx.dustPuff(x, y + 0.1, z, 1.2);
          if (i % 3 === 0) c.track(c.v2.crack(x, z, 1.6, p.facing + (i % 2 ? 1.2 : -1.2), { life: 1.1, width: 0.16, color: 0xff7a1a }));
        });
      }
      later(c, 0.24, () => { const y = floor(c, P.x, P.z); c.vfx.ring(P.x, y + 0.1, P.z, { r0: 0.3, r1: 3.4, dur: 0.45, color: 0xff7a1a, opacity: 0.85 }); c.vfx.ring(P.x, y + 0.12, P.z, { r0: 0.2, r1: 2.4, dur: 0.35, color: 0x6ac8ff, opacity: 0.6 }); c.sfx('boom'); });
    },
    hit: { height: 1.5, spin: 0.8 },
  },

  /* KAIRO — MAGMA: el martillazo abre un cráter incandescente y estalla una columna de fuego con bombas de lava */
  kairo: {
    dur: 0.32, color: 0xff5a12, color2: 0xffc040, reach: 2.2, delay: 0.55,
    pose: { x: -2.5, y: -0.35, f: -0.9, w: 0, r: 0.2 }, body: { spin: -0.3, rx: -0.22, sy: 0.9, dy: -0.06 },
    charge(c, k) { const t = c.tipPos(); for (let i = 0; i < 2; i++) c.g.fx.flame(t.x + rnd(-0.15, 0.15), t.y, t.z + rnd(-0.15, 0.15), 0.5 + k, 0.15); if (Math.random() < 0.6) c.g.fx.ember(c.p.pos.x + rnd(-0.8, 0.8), c.p.pos.y + 0.15, c.p.pos.z + rnd(-0.8, 0.8), 1.4); },
    burst(c, P) {
      const y = floor(c, P.x, P.z);
      mesh(c, geos().disc, glow(0xff4a08, 0.9, 1.5), P.x, y + 0.07, P.z, 1.4, (m, k, t) => { m.rotation.x = -Math.PI / 2; m.scale.setScalar(2.3 * out(t / 0.18)); m.material.opacity = (0.8 + 0.2 * Math.sin(t * 22)) * fade(k, 0.45) * 0.75; });
      for (const [r, h, col, o] of [[0.95, 4.6, 0xff3a06, 0.5], [0.6, 5.4, 0xff8a14, 0.6], [0.26, 6, 0xffe08a, 0.8]]) {
        mesh(c, geos().pillar, glow(col, o, 1.5), P.x, y, P.z, 0.75, (m, k, t) => { const g = out(t / 0.16); m.scale.set(r * (0.6 + 0.6 * g) * (1 - 0.6 * k), h * g, r * (0.6 + 0.6 * g) * (1 - 0.6 * k)); m.rotation.y = t * 9 * (r + 0.3); m.material.opacity = o * fade(k, 0.35); });
      }
      for (let i = 0; i < 9; i++) { // bombas de lava en parábola
        const a = (i / 9) * TAU + rnd(-0.2, 0.2), v = rnd(2.2, 4.2), vy = rnd(3.5, 6.5);
        mesh(c, geos().slab, rock(0x2a0f06, 0xff5a10, 1.6), P.x, y + 0.4, P.z, 0.95, (m, k, t) => { const h = y + 0.4 + vy * t - 7 * t * t; m.position.set(P.x + Math.cos(a) * v * t, Math.max(y + 0.08, h), P.z + Math.sin(a) * v * t); m.scale.setScalar(0.26); m.rotation.set(t * 8, t * 6, 0); m.material.opacity = fade(k, 0.7); if (h > y + 0.1 && Math.random() < 0.5) c.g.fx.flame(m.position.x, m.position.y, m.position.z, 0.4, 0.05); });
      }
      for (let i = 0; i < 22; i++) { const a = rnd(0, TAU), r = rnd(0.4, 2); c.g.fx.flame(P.x + Math.cos(a) * r, y + 0.2, P.z + Math.sin(a) * r, rnd(0.8, 1.6), 0.25); }
      for (let i = 0; i < 8; i++) c.g.fx.smokePuff(P.x + rnd(-1, 1), y + rnd(1, 3), P.z + rnd(-1, 1), 1.4, 0x2a2220);
      c.vfx.ring(P.x, y + 0.12, P.z, { r0: 0.5, r1: 5, dur: 0.55, color: 0xff7a1a, opacity: 0.8 });
    },
    hit: { height: 2, spin: 2.4, dur: 0.85 },
  },

  /* KYRA — POLAR: flor de cristales de hielo a su alrededor, cortina de aurora y escarcha que encierra a los golpeados */
  kyra: {
    dur: 0.3, color: 0x9ae8ff, color2: 0xc06aff, reach: 0, delay: 0.5,
    pose: { x: -1.7, y: -1.15, f: -0.5, w: 0, r: 0.8 }, body: { spin: -0.9, rx: -0.08, sy: 0.92, dy: -0.03 },
    charge(c, k) { const p = c.p; for (let i = 0; i < 2; i++) { const a = k * 9 + i * Math.PI, r = 1.5 * (1 - k * 0.6); c.g.fx.snow(p.pos.x + Math.cos(a) * r, p.pos.y + 0.3 + k * 1.2, p.pos.z + Math.sin(a) * r); c.g.fx.sparkle(p.pos.x + Math.cos(a) * r, p.pos.y + 0.3 + k * 1.2, p.pos.z + Math.sin(a) * r, i ? 0xc06aff : 0x9ae8ff, 0.4); } },
    burst(c) {
      const p = c.p, cx = p.pos.x, cz = p.pos.z;
      for (const [n, rr, h, w, wait] of [[8, 1.7, 1.1, 0.32, 0], [12, 3, 1.7, 0.42, 0.09]]) {
        later(c, wait, () => {
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + wait * 3, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, y = floor(c, x, z);
            mesh(c, geos().crystal, rock(0xbfeeff, i % 3 ? 0x3aa8ff : 0xa050ff, 0.9), x, y, z, 1.1, (m, k, t) => { const g = out(t / 0.14); m.rotation.set(Math.sin(a) * 0.5, a, -Math.cos(a) * 0.5); m.scale.set(w, h * 1.6 * g + 0.001, w); m.position.y = y + h * 0.45 * g; m.material.opacity = 0.88 * fade(k, 0.7); });
          }
          c.sfx('crack');
        });
      }
      const y = floor(c, cx, cz);
      for (const [r, col, sp] of [[2.2, 0x55ffc0, 1.6], [2.9, 0x6aa8ff, -1.2], [3.5, 0xc06aff, 0.9]]) { // velos de aurora
        mesh(c, geos().pillar, glow(col, 0.3, 1.2), cx, y, cz, 1.2, (m, k, t) => { m.scale.set(r, (2.2 + Math.sin(t * 5 + r) * 0.5) * out(t / 0.35), r); m.rotation.y = t * sp; m.material.opacity = 0.26 * fade(k, 0.4); });
      }
      c.vfx.ring(cx, y + 0.1, cz, { r0: 0.4, r1: 5, dur: 0.6, color: 0xbff0ff, opacity: 0.8 });
      c.vfx.ice(cx, p.pos.y + 0.4, cz, 14);
    },
    onHit(c, t) { // bloque de escarcha que envuelve al enemigo y se rompe
      const h = t.heavy && t.S ? t.S.height * 0.8 : (t.barH || 1.5) * 0.9, r = (t.radius || 0.6) * 1.25, y = t.pos.y;
      mesh(c, geos().crystal, rock(0xcff4ff, 0x4ab8ff, 0.55), t.pos.x, y + h * 0.5, t.pos.z, 0.85, (m, k, tt) => { const g = out(tt / 0.12); m.position.set(t.pos.x, t.pos.y + h * 0.5 + (t.liftY || 0), t.pos.z); m.scale.set(r * 2 * g, h * 1.35 * g, r * 2 * g); m.material.opacity = 0.42 * fade(k, 0.75); });
      later(c, 0.66, () => c.vfx.ice(t.pos.x, t.pos.y + h * 0.5, t.pos.z, 8));
    },
    hit: { height: 0.7, shake: 0.5 },
  },

  /* DONA — TIERRA: la siega hunde la hoja y tres anillos sísmicos levantan losas de tierra uno tras otro */
  lira: {
    dur: 0.34, color: 0x3ddc84, color2: 0xc29a68, reach: 0, delay: 0.55,
    pose: { x: -2.5, y: -0.5, f: -0.4, w: 0, r: 0.4 }, body: { spin: -0.7, rx: -0.14, sy: 0.9, dy: -0.08 },
    charge(c, k) { const p = c.p; if (Math.random() < 0.8) { const a = rnd(0, TAU), r = rnd(0.6, 1.8), x = p.pos.x + Math.cos(a) * r, z = p.pos.z + Math.sin(a) * r, y = floor(c, x, z); mesh(c, geos().slab, rock(0x6a4a2c, 0x2a7a3a, 0.35), x, y, z, 0.3, (m, u) => { m.position.y = y + 1.3 * u * u; m.scale.setScalar(0.18 * (1 - u * 0.4)); m.rotation.set(u * 4, u * 5, 0); }); } if (k > 0.5) c.g.fx.dustPuff(p.pos.x + rnd(-1, 1), p.pos.y + 0.05, p.pos.z + rnd(-1, 1), 0.8); },
    burst(c) {
      const p = c.p, cx = p.pos.x, cz = p.pos.z;
      for (let w = 0; w < 3; w++) {
        later(c, w * 0.12, () => {
          const rr = 1.5 + w * 1.35, n = 8 + w * 4;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + w * 0.4, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, y = floor(c, x, z), s = rnd(0.5, 0.75) + w * 0.12;
            mesh(c, geos().slab, rock(i % 3 ? 0x7a5432 : 0x55603a, 0x2a1a0a, 0.5), x, y, z, 0.75, (m, k) => { const u = Math.sin(Math.min(1, k * 1.5) * Math.PI); m.position.y = y - 0.3 + 0.95 * u; m.rotation.set(-Math.sin(a) * 0.55 * u, a, Math.cos(a) * 0.55 * u); m.scale.set(s, s * 1.2, s); m.material.opacity = fade(k, 0.75); });
            if (i % 2 === 0) c.g.fx.dustPuff(x, y + 0.1, z, 1.3);
          }
          c.vfx.ring(cx, floor(c, cx, cz) + 0.1, cz, { r0: rr * 0.6, r1: rr * 1.5, dur: 0.35, color: w % 2 ? 0x3ddc84 : 0xc29a68, opacity: 0.8 });
          c.sfx(w === 2 ? 'boom' : 'rumble');
        });
      }
      for (let i = 0; i < 7; i++) c.track(c.v2.crack(cx, cz, rnd(2.5, 4.6), (i / 7) * TAU + rnd(-0.2, 0.2), { life: 1.3, width: 0.17, color: 0x3ddc84 }));
    },
    hit: { height: 1.7, spin: -1.2, dur: 0.8 },
  },

  /* BADA — ESPEJISMO: la embestida deja un remolino de luz rosa-violeta que atrapa y hace girar (su dibujo: vfx_elementos.js) */
  halley: {
    dur: 0.3, color: 0xc070e0, color2: 0xffe6cc, reach: 4.5, delay: 0.55,
    pose: { x: -0.8, y: -0.6, f: -1.6, w: 0, r: 0.3 }, body: { spin: -1.1, rx: 0.1, sy: 0.9, dy: -0.05 },
    charge(c, k) { const p = c.p; for (let i = 0; i < 3; i++) { const a = k * 14 + i * 2.1, r = 1.3 * (1 - k * 0.5), y = p.pos.y + 0.15 + k * 0.9 + i * 0.12; c.g.fx.sparkle(p.pos.x + Math.cos(a) * r, y, p.pos.z + Math.sin(a) * r, i % 2 ? 0xffe9a0 : 0xd8a860, 0.3); if (i === 0) c.g.fx.dustPuff(p.pos.x + Math.cos(a) * r, p.pos.y + 0.1, p.pos.z + Math.sin(a) * r, 0.7); } },
    burst(c, P) {
      const y = floor(c, P.x, P.z);
      for (let i = 0; i < 7; i++) {
        const h = 0.2 + i * 0.5, r = 0.55 + i * 0.27;
        mesh(c, geos().torus, glow(i % 2 ? 0xffd880 : 0xc89048, 0.6, 1.3), P.x, y + h, P.z, 1.1, (m, k, t) => { const g = out(t / 0.2); m.position.set(P.x + Math.cos(t * 9 + i) * 0.18, y + h * g * (k > 0.7 ? 1 - (k - 0.7) * 2.8 : 1), P.z + Math.sin(t * 9 + i) * 0.18); m.rotation.set(Math.PI / 2 + Math.sin(t * 7 + i) * 0.16, 0, t * 11 + i); m.scale.set(r * g, r * g, 2.4); m.material.opacity = 0.55 * fade(k, 0.55); });
      }
      c.vfx.add(new THREE.Group(), 0.9, (it) => { const t = it.t, k = t / 0.9; for (let j = 0; j < 4; j++) { const h = rnd(0, 3.2), r = 0.4 + h * 0.5, a = t * 13 + j * 1.57 + h; c.g.fx.sparkle(P.x + Math.cos(a) * r, y + h * (1 - k * k * 0.6), P.z + Math.sin(a) * r, j % 2 ? 0xffe9a0 : 0xd8a860, 0.5); } if (Math.random() < 0.35) c.g.fx.dustPuff(P.x + rnd(-1.4, 1.4), y + 0.1, P.z + rnd(-1.4, 1.4), 1.2); });
      c.vfx.ring(P.x, y + 0.1, P.z, { r0: 3.6, r1: 0.4, dur: 0.4, color: 0xe8c078, opacity: 0.7 });
      later(c, 0.8, () => { c.vfx.ring(P.x, y + 0.1, P.z, { r0: 0.3, r1: 4, dur: 0.45, color: 0xffe9a0, opacity: 0.8 }); c.vfx.sparks(P.x, y + 0.6, P.z, 0xffe9a0, 16, 3.4); });
      c.sfx('wind');
    },
    hit: { height: 1.6, spin: TAU * 2, dur: 0.9 },
  },

  /* VOYA — ÉTER: nace una singularidad con anillos, levanta a los enemigos (gravedad) y colapsa en una nova */
  voya: {
    dur: 0.32, color: 0x6aa8ff, color2: 0xffe2a8, reach: 1.2, delay: 0.5,
    pose: { x: -2.6, y: 0.15, f: -0.3, w: 0, r: 0.2 }, body: { rx: -0.2, sy: 1.07, dy: 0.22 },
    charge(c, k) { const t = c.tipPos(); if (Math.random() < 0.7) gather(c, V(t.x, t.y + 0.2, t.z), 0x9ac8ff, 0xffe2a8, 1); c.g.fx.sparkle(c.p.pos.x + rnd(-1.2, 1.2), c.p.pos.y + rnd(0, 0.4) + k, c.p.pos.z + rnd(-1.2, 1.2), 0x9ac8ff, 0.3); },
    burst(c, P) {
      const y = floor(c, P.x, P.z), cy = y + 2.1;
      mesh(c, geos().sphere, new THREE.MeshBasicMaterial({ color: 0x0a0620, transparent: true, opacity: 0.9, depthWrite: false }), P.x, cy, P.z, 0.62, (m, k) => { m.scale.setScalar(0.65 * out(k * 2.5) * (k > 0.8 ? (1 - k) * 5 : 1) + 0.001); });
      mesh(c, geos().sphere, glow(0x6a7aff, 0.45, 1.4), P.x, cy, P.z, 0.62, (m, k) => { m.scale.setScalar(0.95 * out(k * 2.5) * (k > 0.8 ? (1 - k) * 5 : 1) + 0.001); });
      for (const [r, tx, col] of [[1.5, 0.4, 0xffe2a8], [2.1, -0.7, 0x6aa8ff], [2.7, 1.2, 0xb080ff]]) {
        mesh(c, geos().torus, glow(col, 0.9, 1.7), P.x, cy, P.z, 0.62, (m, k, t) => { m.rotation.set(Math.PI / 2 + tx, t * 3, t * 5); m.scale.setScalar(r * (1 - k * k * 0.92)); m.material.opacity = 0.9 * Math.min(1, k * 5); });
      }
      c.vfx.add(new THREE.Group(), 0.55, (it) => { for (let j = 0; j < 3; j++) { const a = rnd(0, TAU), r = 3 * (1 - it.t / 0.55); c.g.fx.sparkle(P.x + Math.cos(a) * r, y + rnd(0.1, 0.5), P.z + Math.sin(a) * r, j % 2 ? 0x9ac8ff : 0xffe2a8, 0.3); } });
      c.sfx('warp');
      later(c, 0.62, () => { // nova: la gravedad se libera
        mesh(c, geos().sphere, glow(0xbfd4ff, 0.7, 1.6), P.x, cy, P.z, 0.4, (m, k) => { m.scale.setScalar(0.4 + 3 * out(k)); m.material.opacity = 0.7 * (1 - k) * (1 - k); });
        mesh(c, geos().pillar, glow(0x8ab4ff, 0.6, 1.5), P.x, y, P.z, 0.45, (m, k) => { m.scale.set(0.7 * (1 - k) + 0.02, 6, 0.7 * (1 - k) + 0.02); m.material.opacity = 0.6 * (1 - k); });
        c.vfx.ring(P.x, y + 0.1, P.z, { r0: 0.4, r1: 5.2, dur: 0.5, color: 0x8ab4ff, opacity: 0.85 });
        c.vfx.ring(P.x, y + 0.12, P.z, { r0: 0.3, r1: 3.8, dur: 0.4, color: 0xffe2a8, opacity: 0.6 });
        for (let i = 0; i < 28; i++) c.g.fx.sparkle(P.x, cy, P.z, i % 2 ? 0x9ac8ff : 0xffe2a8, 4.5);
        c.sfx('boom');
      });
    },
    hit: { height: 2.2, spin: 3.4, dur: 0.95 },
  },

  /* NILO — AGUA: donde golpea el bumerán brota un géiser a presión con burbujas que levanta al enemigo y cae en corona */
  nilo: {
    dur: 0.28, color: 0x3ad8ff, color2: 0xbff4ff, reach: 7, delay: 0.75,
    pose: { x: -2.6, y: -1.0, f: -0.9, w: 0, r: 0.5 }, body: { spin: -1.15, rx: -0.14, sy: 0.93, dy: -0.04 },
    charge(c, k) { const t = c.tipPos(); for (let i = 0; i < 2; i++) { const a = k * 16 + i * Math.PI, r = 0.6 * (1 - k * 0.6); c.g.fx.splash(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r, t.z, 1, 0.3); } if (Math.random() < 0.5) mesh(c, geos().sphere, glow(0xbff4ff, 0.4, 1.3), t.x + rnd(-0.5, 0.5), t.y - 0.4, t.z + rnd(-0.5, 0.5), 0.35, (m, u, tt, dt) => { m.position.y += dt * 1.8; m.scale.setScalar(0.07); m.material.opacity = 0.4 * (1 - u); }); },
    burst(c, P) {
      const y = floor(c, P.x, P.z);
      for (const [r, h, col, o] of [[1.1, 3.4, 0x1a8aff, 0.42], [0.7, 4.3, 0x4ad8ff, 0.5], [0.3, 5, 0xdffaff, 0.65]]) {
        mesh(c, geos().pillar, glow(col, o, 1.25), P.x, y, P.z, 0.85, (m, k, t) => { const g = out(t / 0.18), s = r * (1 + 0.12 * Math.sin(t * 26 + h)) * (1 - 0.45 * k); m.scale.set(s, h * g * (k > 0.6 ? 1 - (k - 0.6) * 2 : 1) + 0.001, s); m.rotation.y = t * 7; m.material.opacity = o * fade(k, 0.5); });
      }
      for (let i = 0; i < 16; i++) { // burbujas que suben girando
        const a = rnd(0, TAU), r = rnd(0.3, 1.4), v = rnd(1.6, 3.6), s = rnd(0.07, 0.2);
        mesh(c, geos().sphere, glow(0xbff4ff, 0.45, 1.3), P.x, y, P.z, rnd(0.7, 1.1), (m, k, t) => { m.position.set(P.x + Math.cos(a + t * 3) * r, y + 0.2 + v * t, P.z + Math.sin(a + t * 3) * r); m.scale.setScalar(s); m.material.opacity = 0.45 * fade(k, 0.6); });
      }
      c.g.fx.splash(P.x, y + 0.3, P.z, 30, 1.8);
      c.g.fx.waterRing(P.x, y + 0.2, P.z, 30);
      c.vfx.ring(P.x, y + 0.1, P.z, { r0: 0.3, r1: 4.2, dur: 0.55, color: 0x3ad8ff, opacity: 0.85 });
      later(c, 0.55, () => { c.g.fx.splash(P.x, y + 3.2, P.z, 26, 1.2); c.vfx.ring(P.x, y + 0.14, P.z, { r0: 0.5, r1: 3, dur: 0.4, color: 0xbff4ff, opacity: 0.7 }); });
      c.sfx('boom');
    },
    hit: { height: 2.3, spin: 1.6, dur: 0.95 },
  },

  /* ÁMBAR — TORMENTA: las alas reúnen aire y electricidad; donde pegan los discos, un ciclón de viento llama a un rayo */
  ambar: {
    dur: 0.3, color: 0x9ad8ff, color2: 0xffc020, reach: 8, delay: 0.55,
    pose: { x: 1.3, y: -0.75, f: -0.4, w: 0.2 }, body: { rx: -0.2, sy: 1.06, dy: 0.2 },
    charge(c, k) { const p = c.p, cy = p.pos.y + p.H * 0.55; for (const s of [-1, 1]) { const w = V(p.pos.x + Math.cos(p.facing) * s * 0.9, cy + 0.3, p.pos.z - Math.sin(p.facing) * s * 0.9); c.g.fx.mist(w.x, w.y, w.z, 0xf0f8ff, 0.5 + k * 0.5); if (Math.random() < 0.45) c.vfx.bolt(w, V(p.pos.x + rnd(-0.2, 0.2), cy + rnd(-0.2, 0.3), p.pos.z + rnd(-0.2, 0.2)), { color: 0x9ad8ff, life: 0.07, jag: 0.25, segs: 6 }); } },
    burst(c, P) {
      const y = floor(c, P.x, P.z);
      for (let i = 0; i < 6; i++) {
        const h = 0.25 + i * 0.55, r = 0.5 + i * 0.3;
        mesh(c, geos().torus, glow(i % 2 ? 0xdff4ff : 0x7ac0ff, 0.45, 1.3), P.x, y + h, P.z, 0.9, (m, k, t) => { m.rotation.set(Math.PI / 2 + Math.sin(t * 12 + i) * 0.22, 0, -t * 16 - i); m.scale.set(r * out(t / 0.15), r * out(t / 0.15), 0.8); m.material.opacity = 0.45 * fade(k, 0.5); });
      }
      const strike = () => {
        const top = V(P.x + rnd(-0.6, 0.6), y + 11, P.z + rnd(-0.6, 0.6)), foot = V(P.x, y + 0.1, P.z);
        for (let i = 0; i < 3; i++) c.vfx.bolt(top.clone(), foot.clone(), { color: i ? 0x9ad8ff : 0xffffff, life: 0.16, jag: 0.7, segs: 11 });
        mesh(c, geos().pillar, glow(0xbfe4ff, 0.6, 1.8), P.x, y, P.z, 0.2, (m, k) => { m.scale.set(0.3 * (1 - k) + 0.02, 9, 0.3 * (1 - k) + 0.02); m.material.opacity = 0.6 * (1 - k); });
        c.vfx.ring(P.x, y + 0.1, P.z, { r0: 0.3, r1: 4, dur: 0.4, color: 0x9ad8ff, opacity: 0.85 });
        for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + rnd(-0.4, 0.4); c.vfx.bolt(foot.clone(), V(P.x + Math.cos(a) * rnd(1.8, 3), y + 0.15, P.z + Math.sin(a) * rnd(1.8, 3)), { color: 0xffd860, life: 0.18, jag: 0.4, segs: 7 }); }
        c.sfx('zap');
      };
      later(c, 0.12, strike);
      later(c, 0.34, strike);
      c.sfx('wind');
    },
    hit: { height: 1.4, spin: TAU, dur: 0.8, shake: 0.9 },
  },
};

/* ---------------------------------------------------------------------- */
/*  Montaje sobre las habilidades de arma (sin tocar su código)            */
/* ---------------------------------------------------------------------- */
// Estado del remate en curso: lo alimenta cada impacto del arma (weapons/system.js · impact)
function arm(sk, def) {
  const c = { // contexto propio: sigue vivo aunque la habilidad termine (bumerán, discos, hilos de efectos)
    g: sk.g, p: sk.p, vfx: sk.vfx, v2: sk.v2,
    fwd: sk.fwd,
    sfx: (n) => sk.sfx(n),
    tipPos: () => sk.tipPos(),
    track: () => {},
  };
  const W = sk.W, seen = new Set();
  let fired = false;
  const fire = (x, y, z) => {
    if (fired) return;
    fired = true;
    def.burst(c, V(x, y, z));
    c.g.chase.fovKick = Math.max(c.g.chase.fovKick || 0, 4);
    c.g.slowT = Math.max(c.g.slowT || 0, 0.1); // parón del remate
  };
  W.remate = {
    until: W.t + 3.5,
    release() { // si no ha tocado a nadie, el remate sale igualmente delante del héroe
      c.fwd = sk.fwd;
      const f = c.fwd, p = c.p;
      fire(p.pos.x + f.x * def.reach, p.pos.y, p.pos.z + f.z * def.reach);
    },
    onImpact(x, y, z) {
      c.fwd = sk.fwd;
      for (const t of sk.combat.inCircle(x, z, 0.9)) {
        if (t.prop || seen.has(t)) continue;
        seen.add(t);
        fire(t.pos.x, t.pos.y, t.pos.z);
        react(c, t, def.hit);
        if (def.onHit) def.onHit(c, t);
      }
    },
  };
  return c;
}

export function installRemates(classes) {
  for (const Cls of classes) {
    const P = Cls.prototype, build0 = P.build, draw0 = P.draw, fin0 = P.finisher;
    P.draw = function () { const r = draw0.call(this); if (this.W) this.W.remate = null; return r; };
    P.build = function () {
      const stages = build0.call(this);
      const def = this.step === 2 && this.W && R[this.g.hero.id];
      if (!def) return stages;
      let c = null;
      return [
        this.stage('anticipacion', def.dur, def.pose, {
          ...def.body,
          enter: () => {
            c = arm(this, def);
            this._remate = true;
            this.sfx('warp');
            focusRing(c, def.color, def.dur);
            const rem = this.W.remate;
            later(c, def.dur + def.delay, () => { if (this.W.remate === rem) rem.release(); });
          },
          tick: (dt, k) => {
            def.charge(c, k);
            const t = this.tipPos();
            if (Math.random() < 0.55) gather(c, t, def.color, def.color2, 1);
            this.vfx.orb(t, { r: 0.05 + 0.13 * k, color: def.color, opacity: 0.5, life: 0.06 });
          },
        }),
        ...stages,
      ];
    };
    // la onda genérica del 3.er golpe se sustituye por el remate propio
    P.finisher = function (color, color2) {
      if (!this._remate) return fin0.call(this, color, color2);
      this.shake(0.12);
    };
  }
}
