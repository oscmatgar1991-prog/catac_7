import * as THREE from 'three';
import { FORMA as F } from './particulas.js';
import { MARCA } from './piezas.js';

// CAPA VISUAL de los ATAQUES DE FIRMA: lee las etapas y posiciones del ataque (skills/bossatk.js) sin tocarlas.
const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const _p = new THREE.Vector3(), _q = new THREE.Vector3();

// chorro cónico desde una cabeza hasta el suelo (alientos y miradas)
function chorro(f, x, y, z, ang, medio, alcance, n, c0, c1, { forma = F.llama, s0 = 0.35, s1 = 1.7, k = 1.5, humo = null } = {}) {
  for (let i = 0; i < f.veces(n); i++) {
    const a = ang + rnd(-medio, medio), d = alcance * rnd(0.6, 1.05), vida = rnd(0.35, 0.55);
    const vy = (f.gy(x + Math.sin(a) * d, z + Math.cos(a) * d) + rnd(0.2, 1.4) - y) / vida;
    f.luz({ x, y, z, vx: Math.sin(a) * d / vida, vy, vz: Math.cos(a) * d / vida, vida, s0, s1, forma, giro: rnd(-4, 4), estira: forma === F.chispa ? 2.5 : 0, c0, c1, k });
    if (humo !== null && Math.random() < 0.18) f.mate({ x, y, z, vx: Math.sin(a) * d * 0.9, vy: vy * 0.3 + rnd(0.5, 1.5), vz: Math.cos(a) * d * 0.9, freno: 1.6, vida: rnd(0.9, 1.4), s0: 0.6, s1: 2.4, forma: F.humo, c0: humo, c1: humo, a: 0.35 });
  }
}
// medialuna de un zarpazo (tres cortes paralelos)
function zarpazo(f, x, z, ang, medio, alcance, color) {
  const y = f.gy(x, z);
  for (let g = 0; g < 3; g++) {
    const d = alcance * (0.55 + g * 0.18);
    for (let i = 0; i < f.veces(26); i++) {
      const u = i / f.veces(26), a = ang - medio + u * medio * 2, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      f.luz({ x: px, y: y + 1.9 - u * 1.2, z: pz, vx: Math.cos(a) * 7, vz: -Math.sin(a) * 7, freno: 5, vida: 0.34, s0: 0.5 * Math.sin(u * Math.PI) + 0.08, s1: 0.04, forma: F.chispa, estira: 3, c0: 0xffffff, c1: color, k: 2.2, espera: u * 0.07 });
    }
  }
}

export const firmas = {
  minotauro(f, s, dt, etapa, nueva, tic) {
    const b = f.b;
    if (etapa === 'telegrafiado' && tic) { f.boca(_p); f.absorbe(_p, 3, 6, 0xff5a10); f.luz({ x: _p.x, y: _p.y, z: _p.z, vida: 0.12, s0: 0.8 + s.stageK * 2, forma: F.brillo, c0: 0xff5a10, c1: 0x6a0800, a: 0.6 }); }
    if (etapa === 'golpe' && nueva) f.golpe(b.pos.x, b.pos.z, s.cfg.slamRadius);
    if (etapa === 'muros' && nueva) for (const w of s.walls) {
      const m = w.group.position;
      f.marca(m.x, m.z, 3.2, MARCA.grietas, 0xff5a10, 0x6a1000, 2.4);
      f.polvo(m.x, m.z, 3, 10, 6);
      f.lluviaEscombros(m.x, m.z, 2.4, 6, 9);
    }
    if (etapa === 'embestida') {
      if (nueva) { f.memo.x = 1e9; f.destello(b.pos.x, f.gy(b.pos.x, b.pos.z) + 3, b.pos.z, 0xff5a10, 50, 0.5); }
      if (tic) {
        f.boca(_p);
        for (let i = 0; i < f.veces(6); i++) f.luz({ x: _p.x + rnd(-0.5, 0.5), y: _p.y + rnd(-0.6, 0.4), z: _p.z + rnd(-0.5, 0.5), vy: rnd(0.5, 2), vida: rnd(0.3, 0.6), s0: rnd(0.7, 1.2), s1: 0.2, forma: F.llama, c0: 0xffa030, c1: 0x6a0800, k: 1.6 });
        if (Math.hypot(b.pos.x - f.memo.x, b.pos.z - (f.memo.z ?? 0)) > 1.8) { f.memo.x = b.pos.x; f.memo.z = b.pos.z; f.marca(b.pos.x, b.pos.z, 2.2, MARCA.grietas, 0xff5a10, 0x6a1000, 1.6); f.lluviaEscombros(b.pos.x, b.pos.z, 1.4, 3, 6); }
      }
    }
    if (etapa === 'aturdido' && nueva && s.stunned) f.impacto(b.pos.x, b.pos.z, 5, 1);
  },

  kraken(f, s, dt, etapa, nueva, tic) {
    if (etapa === 'sombras') {
      if (nueva) for (const z of s.zones) f.marca(z.x, z.z, s.cfg.zoneRadius * 1.15, MARCA.espiral, 0x40d0ff, 0x1a0a60, s.cfg.telegraph + 0.3);
      if (tic) for (const z of s.zones) {
        const a = Math.random() * TAU, r = Math.random() * s.cfg.zoneRadius;
        f.luz({ x: z.x + Math.cos(a) * r, y: f.gy(z.x, z.z) + 0.1, z: z.z + Math.sin(a) * r, vy: rnd(0.8, 2.6), vida: rnd(0.5, 1), s0: rnd(0.12, 0.3), forma: F.burbuja, c0: 0x8af4ff, c1: 0x6a3aff, k: 1.5 });
      }
    }
    if (etapa === 'tentaculos') {
      if (nueva) f.memo.hecho = false;
      if (!f.memo.hecho && s.hitDone) {
        f.memo.hecho = true;
        for (const z of s.zones) {
          const R = s.cfg.zoneRadius;
          f.columna(z.x, z.z, R * 0.55, 6, 0.8, 0xd8fbff, 0x1a80d0);
          f.marca(z.x, z.z, R * 1.5, MARCA.choque, 0xe0fbff, 0x1a90d0, 0.55);
          f.marca(z.x, z.z, R * 1.2, MARCA.ondas, 0x9af0ff, 0x1a40a0, 1.6);
          f.anillo(z.x, z.z, R * 0.7, 10, (x, y, zz) => f.geiser(x, zz, 0.9, rnd(0, 0.08)));
          f.destello(z.x, f.gy(z.x, z.z) + 2, z.z, 0x20c8ff, 45, 0.5);
          f.onda(z.x, f.gy(z.x, z.z) + 1, z.z, 0.6, R * 1.8, 1);
        }
      }
    }
    if (etapa === 'remolino') {
      const R = s.cfg.whirl.radius;
      if (nueva) { f.marca(s.cx, s.cz, R, MARCA.espiral, 0xbfefff, 0x1040a0, s.cfg.whirl.duration + 0.4, { alto: 0.2 }); f.columna(s.cx, s.cz, s.cfg.whirl.coreRadius * 0.8, 4, s.cfg.whirl.duration, 0x9af0ff, 0x2a20a0); }
      if (tic) for (let i = 0; i < f.veces(9); i++) {
        const a = Math.random() * TAU, r = rnd(0.25, 1) * R;
        const p = { x: s.cx + Math.cos(a) * r, y: f.gy(s.cx, s.cz) + rnd(0.2, 0.7), z: s.cz + Math.sin(a) * r, vx: -Math.cos(a) * 2.4, vz: -Math.sin(a) * 2.4, vy: rnd(0, 0.8), cx: s.cx, cz: s.cz, w: -1.4 - 2 * (1 - r / R), vida: rnd(0.7, 1.3), s0: rnd(0.18, 0.4), c0: 0xe8fbff, c1: 0x2a80d0 };
        if (i % 3 === 0) f.mate({ ...p, s0: 0.7, s1: 1.6, forma: F.humo, a: 0.4 }); else f.luz({ ...p, forma: i % 2 ? F.gota : F.burbuja, k: 1.2 });
      }
    }
  },

  kerberos(f, s, dt, etapa, nueva, tic) {
    const C = { fire: [0xffc050, 0x8a1400, 0x2a1008, F.llama], ice: [0x8ad8ff, 0x1a5ac0, 0x6a98c8, F.cristal], ghost: [0xe0b0ff, 0x4a10a0, 0x1a0830, F.llama] };
    const lado = { fire: -1, ghost: 0, ice: 1 };
    if (etapa.startsWith('aviso-') && tic) {
      const key = etapa.slice(6), h = s.headPos(lado[key]), c = C[key];
      f.absorbe(h, 2.6, 8, c[0]);
      f.luz({ x: h.x, y: h.y, z: h.z, vida: 0.12, s0: 0.6 + s.stageK * 1.8, forma: F.brillo, c0: c[0], c1: c[1], a: 0.7, k: 1.4 });
      f.destello(h.x, h.y, h.z, c[0], 8 + 24 * s.stageK, 0.12);
    }
    if (etapa.startsWith('aliento-')) {
      const key = etapa.slice(8), h = s.headPos(lado[key]), c = C[key], sp = s.spec(key);
      if (nueva) { f.destello(h.x, h.y, h.z, c[0], 55, 0.7); f.onda(h.x, h.y, h.z, 0.5, 6, 1); }
      if (key === 'ghost') { if (tic) f.absorbe(h, 1.6, 4, c[0]); return; }
      if (tic) chorro(f, h.x, h.y, h.z, s.aim, sp.coneDeg * Math.PI / 180 * 0.85, sp.range, 20, c[0], c[1], { forma: c[3], humo: c[2], k: key === 'ice' ? 1 : 1.5 });
      if (nueva) for (let i = 1; i <= 3; i++) { const d = sp.range * i / 3.4; f.marca(h.x + Math.sin(s.aim) * d, h.z + Math.cos(s.aim) * d, 1.2 + i * 0.6, MARCA.mancha, c[0], c[2], 2.2); }
    }
    if (etapa === 'triple-aviso' && tic) for (const c of s.cones) f.absorbe(c.h, 2.2, 5, C[c.key][0]);
    if (etapa === 'triple-aliento') {
      if (nueva) { const b = f.b; f.columna(b.pos.x, b.pos.z, b.S.radius * 1.1, 8, 1, 0xffd0a0, 0x7a20c0); f.onda(b.pos.x, f.gy(b.pos.x, b.pos.z) + 2, b.pos.z, 1, 11, 1.2); }
      if (tic) for (const c of s.cones) { const k = C[c.key]; chorro(f, c.h.x, c.h.y, c.h.z, c.a, c.half * 0.85, c.range, 14, k[0], k[1], { forma: k[3], humo: k[2] }); }
    }
  },

  grifo(f, s, dt, etapa, nueva, tic) {
    const e = s.eyes();
    if (etapa === 'ojos' && tic) {
      f.absorbe(e, 3.4, 9, 0xffd040);
      f.luz({ x: e.x, y: e.y, z: e.z, vida: 0.12, s0: 0.5 + s.stageK * 2.4, forma: F.brillo, c0: 0xffe890, c1: 0x3a6ae0, a: 0.75, k: 1.5 });
      if (Math.random() < 0.35 * s.stageK) f.chispazo(e.x, e.y, e.z, 0x6ab0ff);
      f.destello(e.x, e.y, e.z, 0xffd040, 8 + 30 * s.stageK, 0.12);
    }
    if (etapa === 'mirada') {
      const g = s.gaze;
      if (nueva) { f.onda(e.x, e.y, e.z, 0.5, 9, 1.2); f.destello(e.x, e.y, e.z, 0xfff0a0, 80, 0.8); }
      if (tic) {
        chorro(f, e.x, e.y, e.z, g.facing, g.half * 0.9, s.cfg.range, 22, 0xffd850, 0xc06a00, { forma: F.chispa, s0: 0.12, s1: 0.26, k: 1.3 });
        chorro(f, e.x, e.y, e.z, g.facing, g.half * 0.5, s.cfg.range * 0.8, 3, 0xffd860, 0x6a4a00, { forma: F.brillo, s0: 0.35, s1: 1.4, k: 0.55 });
        if (Math.random() < 0.3) { const a = g.facing + rnd(-1, 1) * g.half, d = rnd(3, s.cfg.range); _q.set(f.b.pos.x + Math.sin(a) * d, f.gy(f.b.pos.x, f.b.pos.z) + 0.2, f.b.pos.z + Math.cos(a) * d); f.rayo(e, _q, 0x6ab0ff, { ancho: 0.18, jag: 0.5, vida: 0.12 }); }
      }
    }
  },

  long(f, s, dt, etapa, nueva, tic) {
    const b = f.b;
    if (etapa === 'danza') {
      if (nueva) f.memo.rayos = new Set();
      for (const st of s.strikes) {
        if (!st.visto) { st.visto = true; f.marca(st.x, st.z, s.cfg.strikeRadius, MARCA.circulo, 0x6ad0ff, 0x1a30b0, s.cfg.strikeTelegraph + 0.1); f.memo.rayos.add(st); }
        if (tic) { const y = f.gy(st.x, st.z); f.absorbe(_p.set(st.x, y + 0.4, st.z), 2, 3, 0x8ae0ff); }
      }
      for (const st of f.memo.rayos) if (!s.strikes.includes(st)) { // ha caído
        f.memo.rayos.delete(st);
        const R = s.cfg.strikeRadius, y = f.gy(st.x, st.z);
        f.rayoCielo(st.x, st.z, 0x3ab0ff); f.rayoCielo(st.x + rnd(-0.6, 0.6), st.z + rnd(-0.6, 0.6), 0x9a80ff, 0.05);
        f.columna(st.x, st.z, R * 0.45, 8, 0.45, 0xffffff, 0x2a90ff);
        f.impacto(st.x, st.z, R + 0.6, 0.7);
        f.destello(st.x, y + 3, st.z, 0x9ad8ff, 90, 0.4);
      }
      if (tic) for (const c of s.clouds) if (Math.random() < 0.18) { const y = f.gy(c.x, c.z) + s.cfg.cloudH; f.chispazo(c.x + rnd(-2, 2), y + rnd(-0.6, 0.6), c.z + rnd(-2, 2), 0x8ac8ff); }
    }
    if (etapa === 'barrido' && tic) {
      const y = f.gy(b.pos.x, b.pos.z) + 1.4;
      for (let i = 0; i < 2; i++) f.chispazo(b.pos.x + rnd(-1, 1), y + rnd(-0.5, 1), b.pos.z + rnd(-1, 1), 0x6ad0ff);
      for (let i = 0; i < f.veces(10); i++) f.luz({ x: b.pos.x + rnd(-2, 2), y: y + rnd(-1, 1.4), z: b.pos.z + rnd(-2, 2), vx: rnd(-3, 3), vy: rnd(0, 3), vz: rnd(-3, 3), freno: 2, vida: rnd(0.4, 0.9), s0: rnd(0.15, 0.35), forma: F.burbuja, c0: 0xe0fbff, c1: 0x2a60ff, k: 1.6 });
      f.polvo(b.pos.x, b.pos.z, 2.6, 4, 7);
      if (Math.hypot(b.pos.x - (f.memo.x ?? 1e9), b.pos.z - (f.memo.z ?? 1e9)) > 2.2) { f.memo.x = b.pos.x; f.memo.z = b.pos.z; f.marca(b.pos.x, b.pos.z, s.cfg.sweepHit, MARCA.ondas, 0xbfe8ff, 0x2a50d0, 1.4); }
      f.destello(b.pos.x, y + 1, b.pos.z, 0x6ad0ff, 34, 0.2);
    }
  },

  medusa(f, s, dt, etapa, nueva, tic) {
    const b = f.b;
    if ((etapa === 'serpientes' || etapa === 'salva') && tic) for (const sn of s.snakes) {
      const p = sn.group.position;
      f.luz({ x: p.x, y: p.y, z: p.z, vida: 0.22, s0: 0.4 + (etapa === 'salva' ? 0.3 : s.stageK * 0.7), s1: 0.1, forma: F.brillo, c0: 0x9aff70, c1: 0x0a6a30, a: 0.65, k: 1.4 });
      if (Math.random() < 0.35) f.luz({ x: p.x, y: p.y, z: p.z, vy: -0.5, vida: 0.8, s0: 0.14, s1: 0.04, forma: F.gota, estira: 0.8, grav: 4, c0: 0xb0ff60, c1: 0x0a5020 });
    }
    if (etapa === 'mirada-aviso' && tic) {
      const h = s.headPos();
      f.absorbe(h, 3.2, 9, 0x6aff6a);
      f.luz({ x: h.x, y: h.y, z: h.z, vida: 0.12, s0: 0.4 + s.stageK * 2.2, forma: F.brillo, c0: 0xc0ff90, c1: 0x0a7a30, a: 0.75, k: 1.4 });
      f.destello(h.x, h.y, h.z, 0x40ff70, 8 + 30 * s.stageK, 0.12);
    }
    if (etapa === 'mirada') {
      const h = s.headPos(), g = s.gaze, R = s.cfg.gaze.range;
      if (nueva) { f.onda(h.x, h.y, h.z, 0.5, 8, 1.2); f.destello(h.x, h.y, h.z, 0x80ff80, 80, 0.8); }
      if (tic) {
        chorro(f, h.x, h.y, h.z, g.facing, g.half * 0.9, R, 18, 0xd8ffb0, 0x0a8a40, { forma: F.chispa, s0: 0.13, s1: 0.3, k: 2 });
        chorro(f, h.x, h.y, h.z, g.facing, g.half * 0.55, R * 0.85, 3, 0x6aff6a, 0x063a18, { forma: F.brillo, s0: 0.5, s1: 2.3, k: 0.8 });
        const a = g.facing + rnd(-1, 1) * g.half, d = rnd(2, R), x = b.pos.x + Math.sin(a) * d, z = b.pos.z + Math.cos(a) * d;
        f.rocas.lanza(x, f.gy(x, z) + 0.1, z, 0, rnd(2, 4), 0, rnd(0.06, 0.16), 0.9);
        if (Math.random() < 0.25) f.marca(x, z, rnd(1, 1.8), MARCA.grietas, 0x40ff70, 0x0a4a20, 1.2);
      }
    }
  },

  fenrir(f, s, dt, etapa, nueva, tic) {
    const b = f.b, medio = s.cfg.solar.swipeArc * 0.5 * Math.PI / 180;
    if (etapa === 'invocacion' && nueva) { f.columna(b.pos.x, b.pos.z, b.S.radius * 1.2, 7, 0.9, 0xc0d0ff, 0x3a20a0); f.marca(b.pos.x, b.pos.z, b.S.radius * 2.6, MARCA.circulo, 0x8a9aff, 0x3a1470, 1.6); }
    if (etapa === 'eclipse' && nueva) { f.furia(); f.marca(b.pos.x, b.pos.z, b.arena.r * 0.8, MARCA.mancha, 0x6a40d0, 0x04020a, 4, { aditiva: false, alto: 0.07 }); }
    if (etapa === 'garra-aviso' && tic) { f.boca(_p); f.absorbe(_p, 2.8, 7, 0x8ac8ff); }
    if (etapa === 'garra-salto' && tic) {
      const y = f.gy(b.pos.x, b.pos.z);
      for (let i = 0; i < f.veces(8); i++) f.mate({ x: b.pos.x + rnd(-1, 1), y: y + rnd(0.3, b.S.height * 0.8), z: b.pos.z + rnd(-1, 1), vida: rnd(0.3, 0.6), s0: 0.9, s1: 1.7, forma: F.humo, c0: 0x2a1a5a, c1: 0x04030a, a: 0.55 });
      f.luz({ x: b.pos.x, y: y + 1.2, z: b.pos.z, vida: 0.2, s0: 2.6, forma: F.brillo, c0: 0x6a90ff, c1: 0x2a0a60, a: 0.5 });
    }
    if (etapa === 'garra' && nueva) {
      zarpazo(f, b.pos.x, b.pos.z, s.f, medio, s.cfg.solar.swipeRange, 0x4aa8ff);
      const d = s.cfg.solar.swipeRange * 0.6, x = b.pos.x + Math.sin(s.f) * d, z = b.pos.z + Math.cos(s.f) * d;
      f.marca(x, z, 3, MARCA.grietas, 0x8ad8ff, 0x1a3a90, 1.6);
      f.lluviaEscombros(x, z, 2.2, 8, 7);
      f.polvo(x, z, 3, 8, 6);
      f.destello(x, f.gy(x, z) + 2, z, 0x6ac0ff, 45, 0.4);
      f.onda(x, f.gy(x, z) + 1, z, 0.5, 6, 0.9);
    }
    for (const c of s.copies) if (tic && c.alpha > 0.05 && Math.random() < 0.6) {
      const p = c.root.position;
      f.mate({ x: p.x + rnd(-1, 1), y: p.y + rnd(0.2, 2.6), z: p.z + rnd(-1, 1), vy: rnd(0.3, 0.9), vida: 0.9, s0: 0.6, s1: 1.5, forma: F.humo, c0: 0x3a3a8a, c1: 0x08061a, a: 0.3 });
    }
  },

  fenix(f, s, dt, etapa, nueva, tic) {
    const b = f.b;
    if (etapa === 'elevarse') {
      if (nueva) { f.marca(b.pos.x, b.pos.z, 5, MARCA.circulo, 0xff5a10, 0x6a0800, 1.6); f.polvo(b.pos.x, b.pos.z, 4, 22, 10); f.onda(b.pos.x, f.gy(b.pos.x, b.pos.z) + 3, b.pos.z, 1, 9, 1); }
      if (tic) f.tornado(b.pos.x, b.pos.z, 2.6, 4, 8, F.chispa, 0xffd080, 0xc02000, true);
    }
    if (etapa === 'lluvia') for (const z of s.zones) {
      const o = z.ball && z.ball.obj;
      if (o && !z.done && tic) { // cometa de fuego negro
        const p = o.position;
        for (let i = 0; i < f.veces(4); i++) f.luz({ x: p.x + rnd(-0.3, 0.3), y: p.y + rnd(-0.3, 0.3), z: p.z + rnd(-0.3, 0.3), vy: rnd(0.3, 1.4), vida: rnd(0.3, 0.55), s0: rnd(0.9, 1.4), s1: 0.2, forma: F.llama, c0: 0xffb040, c1: 0x5a0400, k: 1.7 });
        f.mate({ x: p.x, y: p.y, z: p.z, vy: 0.5, vida: 0.9, s0: 0.7, s1: 1.8, forma: F.humo, c0: 0x2a0e08, c1: 0x080404, a: 0.5 });
      }
      if (z.done && !z.visto) {
        z.visto = true;
        f.columna(z.x, z.z, s.cfg.zoneRadius * 0.6, 5.5, 0.7);
        f.impacto(z.x, z.z, s.cfg.zoneRadius + 0.5, 0.6);
      }
    }
    if (etapa === 'picado-aviso' && tic) { f.boca(_p); f.absorbe(_p, 4, 10, 0xff5a10); f.destello(_p.x, _p.y, _p.z, 0xff4a10, 10 + 30 * s.stageK, 0.12); }
    if (etapa === 'picado' && tic) {
      const y = f.gy(b.pos.x, b.pos.z) + Math.max(0.6, b.flyHeight + b.anim.dy);
      for (let i = 0; i < f.veces(16); i++) f.luz({ x: b.pos.x + rnd(-1.6, 1.6), y: y + rnd(-0.6, 2), z: b.pos.z + rnd(-1.6, 1.6), vy: rnd(0.5, 2.5), freno: 1, vida: rnd(0.35, 0.8), s0: rnd(1, 2), s1: 0.3, forma: F.llama, c0: 0xffc050, c1: 0x6a0600, k: 1.7 });
      f.marca(b.pos.x, b.pos.z, s.cfg.diveWidth, MARCA.mancha, 0xff5a10, 0x140604, 1.8);
      f.destello(b.pos.x, y + 1, b.pos.z, 0xff5a10, 50, 0.25);
    }
    if (etapa === 'recuperacion' && nueva) { f.golpe(b.pos.x, b.pos.z, s.cfg.blastRadius); f.columna(b.pos.x, b.pos.z, 2.2, 10, 1.2); b.ctx.chase.shake(0.2); }
  },
};
