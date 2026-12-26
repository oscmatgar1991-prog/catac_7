import { FORMA as F } from './particulas.js';
import { MARCA } from './piezas.js';

// IDENTIDAD VISUAL de cada jefe de zona: colores, materia de sus efectos, qué huesos dejan estela y sus remates propios.
const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

export const TEMAS = {
  /* FÉNIX OSCURO — fuego negro y carmesí, brasas, ceniza y plumas ardiendo */
  fenix: {
    brillo: 0xffd9a0, vivo: 0xff5a12, hondo: 0x8a0f04, humo: 0x1c100e,
    escombro: { color: 0x241310, emisivo: 0x7a1e04 }, suelo: MARCA.mancha,
    estelas: [['wing_L_end', 1.3], ['wing_R_end', 1.3], ['tail_c_end', 0.9], ['tail_la_end', 0.7], ['tail_ra_end', 0.7]], siempre: true,
    aura(f, x, y, z) {
      f.luz({ x, y, z, vy: rnd(0.8, 2.2), vida: rnd(0.5, 1), s0: rnd(0.6, 1.1), s1: 0.2, forma: F.llama, c0: 0xff7a1a, c1: 0x6a0802, a: 0.75, k: 1.4 });
      if (Math.random() < 0.6) f.luz({ x, y, z, vx: rnd(-1, 1), vy: rnd(0.5, 2.5), vz: rnd(-1, 1), vida: rnd(1, 2), s0: 0.13, s1: 0.03, forma: F.brillo, c0: 0xffc060, c1: 0xff2a00, k: 2 });
      if (Math.random() < 0.08) f.mate({ x, y, z, vy: rnd(-0.6, 0.2), vx: rnd(-1, 1), vz: rnd(-1, 1), vida: 2.2, s0: 0.45, s1: 0.4, forma: F.pluma, giro: rnd(-3, 3), c0: 0x1a0a08, c1: 0x3a0a04, a: 0.95 });
    },
    golpe(f, x, z, R) {
      f.columna(x, z, R * 0.34, 7, 1.1);
      f.anillo(x, z, R * 0.75, 26, (px, py, pz) => f.luz({ x: px, y: py, z: pz, vy: rnd(3, 7), freno: 1.6, vida: rnd(0.6, 1.1), s0: rnd(1, 1.8), s1: 0.3, forma: F.llama, c0: 0xffa030, c1: 0x5a0400, k: 1.6, espera: rnd(0, 0.15) }));
      f.estallido(x, f.gy(x, z) + 1.5, z, 14, { forma: F.pluma, s: 0.7, v: 7, grav: 4, c0: 0xff5a12, c1: 0x200604, vida: 1.6, giro: 6 });
    },
  },
  /* GRIFO — viento dorado, arena, relámpago azul y plumas de luz */
  grifo: {
    brillo: 0xfff4cc, vivo: 0xffc23a, hondo: 0x2a62e0, humo: 0xb89058,
    escombro: { color: 0xb08a58, emisivo: 0x000000 }, suelo: MARCA.espiral,
    estelas: [['wing_L_end', 1.1], ['wing_R_end', 1.1], ['hand_L', 0.45], ['hand_R', 0.45], ['tail_end', 0.4]],
    aura(f, x, y, z) {
      f.luz({ x, y, z, vida: rnd(0.8, 1.4), s0: 0.14, s1: 0.04, forma: F.brillo, c0: 0xffe080, c1: 0x4a80ff, k: 1.8, cx: f.b.pos.x, cz: f.b.pos.z, w: 3, vy: rnd(0.2, 1.4) });
      if (Math.random() < 0.07) f.luz({ x, y, z, vy: -0.4, vida: 1.8, s0: 0.42, forma: F.pluma, giro: rnd(-2, 2), c0: 0xffd870, c1: 0x80b0ff, a: 0.9 });
    },
    golpe(f, x, z, R) {
      f.tornado(x, z, R * 0.55, 6.5, 90, F.humo, 0xd8b070, 0x8a6a40, false);
      f.tornado(x, z, R * 0.45, 5.5, 50, F.chispa, 0xfff0b0, 0x3a7aff, true);
      for (let i = 0; i < 3; i++) f.rayoCielo(x + rnd(-R, R) * 0.6, z + rnd(-R, R) * 0.6, 0x5aa0ff, i * 0.09);
      f.estallido(x, f.gy(x, z) + 2, z, 22, { forma: F.pluma, s: 0.6, v: 9, grav: 3, c0: 0xffe8a0, c1: 0x4a70d0, vida: 1.8, giro: 5 });
    },
  },
  /* MINOTAURO — tierra del terremoto: suelo partido, terrones, polvo y roca (sin fuego ni lava) */
  minotauro: {
    brillo: 0xe8d0a0, vivo: 0xa8702c, hondo: 0x4a2e16, humo: 0x7a5c3e, tierra: true,
    escombro: { color: 0x6e5236, emisivo: 0x000000 }, suelo: MARCA.tierra,
    estelas: [['hand_L', 0.85], ['hand_R', 0.85], ['head_end', 0.45]],
    aura(f, x, y, z) {
      if (Math.random() < 0.55) f.mate({ x, y: f.gy(x, z) + 0.2, z, vy: rnd(0.2, 0.7), vida: rnd(0.8, 1.4), s0: 0.5, s1: 1.5, forma: F.humo, c0: 0x8a6a48, c1: 0x5a4430, a: 0.38 });
      if (Math.random() < 0.1 * f.b.phase) f.mate({ x, y: f.gy(x, z) + 0.2, z, vy: rnd(1.5, 3.5), grav: 9, vida: 0.8, s0: rnd(0.1, 0.18), forma: F.esquirla, giro: rnd(-6, 6), c0: 0x8a6438, c1: 0x4a3018 });
    },
    golpe(f, x, z, R) {
      f.puas(x, z, R * 0.82, 2.4, 16, 0x7a5c3c, 0x000000, 1.5);
      f.puas(x, z, R * 0.45, 1.4, 9, 0x5e442a, 0x000000, 1.2);
      f.lluviaEscombros(x, z, R * 0.7, 30, 9);
      f.surtidorTierra(x, z, R * 0.3, 34);
    },
  },
  /* MEDUSA — verde esmeralda y veneno, oro antiguo, piedra y serpientes */
  medusa: {
    brillo: 0xe8ffc0, vivo: 0x2aff6a, hondo: 0x0a5a2a, humo: 0x14301c,
    escombro: { color: 0x6a6c68, emisivo: 0x042a10 }, suelo: MARCA.circulo,
    estelas: [['hand_L', 0.6], ['hand_R', 0.6], ['tail_end', 0.55], ['snake_arriba', 0.25], ['snake_lado_L', 0.25], ['snake_lado_R', 0.25]],
    aura(f, x, y, z) {
      f.luz({ x, y, z, vy: rnd(0.4, 1.4), vida: rnd(0.9, 1.6), s0: 0.13, s1: 0.03, forma: F.brillo, c0: 0x9aff70, c1: 0x0a8a40, k: 1.9, cx: f.b.pos.x, cz: f.b.pos.z, w: rnd(1, 2) });
      if (Math.random() < 0.3) f.mate({ x, y: f.gy(x, z) + 0.3, z, vy: rnd(0.1, 0.4), vida: rnd(1.4, 2.2), s0: 0.7, s1: 1.8, forma: F.humo, c0: 0x2a7a3a, c1: 0x081a10, a: 0.4 });
      if (Math.random() < 0.05) f.luz({ x, y, z, vy: 0.5, vida: 1.5, s0: 0.4, forma: F.runa, giro: 1.5, c0: 0xffd870, c1: 0x6a8a20, a: 0.8 });
    },
    golpe(f, x, z, R) {
      f.marca(x, z, R, MARCA.circulo, 0x2aff6a, 0xd8b040, 1.6);
      f.anillo(x, z, R * 0.6, 30, (px, py, pz) => f.mate({ x: px, y: py + 0.3, z: pz, vx: (px - x) * 0.7, vz: (pz - z) * 0.7, vy: rnd(0.4, 2), freno: 1.8, vida: rnd(1.2, 2), s0: 1, s1: 2.8, forma: F.humo, c0: 0x3a9a4a, c1: 0x081a10, a: 0.55 }));
      f.puas(x, z, R * 0.75, 2.6, 11, 0x74766f, 0x063a16, 1.6);
      f.columna(x, z, R * 0.24, 6, 0.9);
    },
  },
  /* LONG — nubes, rayos celestes, perlas de agua y luz de jade */
  long: {
    brillo: 0xf0fcff, vivo: 0x4ac8ff, hondo: 0x1a3ad0, humo: 0x8aa0b8,
    escombro: { color: 0x8a9ab0, emisivo: 0x08243a }, suelo: MARCA.ondas,
    estelas: [['tail_6', 1.2], ['tail_end', 0.8], ['mane_2', 0.6], ['hand_L', 0.4], ['hand_R', 0.4], ['head_end', 0.4]], siempre: true,
    aura(f, x, y, z) {
      if (Math.random() < 0.55) f.mate({ x, y, z, vy: rnd(-0.2, 0.2), vida: rnd(1, 1.8), s0: 0.6, s1: 1.7, forma: F.humo, c0: 0xd8ecff, c1: 0x6a88a8, a: 0.28 });
      f.luz({ x, y, z, vida: rnd(0.6, 1.2), s0: 0.2, s1: 0.05, forma: F.burbuja, c0: 0xbff0ff, c1: 0x3a70ff, k: 1.6, cx: f.b.pos.x, cz: f.b.pos.z, w: 1.8 });
    },
    golpe(f, x, z, R) {
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + rnd(-0.3, 0.3), r = i ? rnd(0.3, 0.95) * R : 0; f.rayoCielo(x + Math.cos(a) * r, z + Math.sin(a) * r, 0x4ab8ff, i * 0.045); }
      f.tornado(x, z, R * 0.6, 5, 60, F.humo, 0xe0f0ff, 0x56708c, false);
    },
  },
  /* KRAKEN — abismo bioluminiscente, agua, espuma, burbujas y tinta */
  kraken: {
    brillo: 0xd0fff4, vivo: 0x14c8ff, hondo: 0x3a1a9a, humo: 0x0a0c20,
    escombro: { color: 0x25405a, emisivo: 0x04283a }, suelo: MARCA.ondas,
    estelas: [['wing_L_end', 0.8], ['wing_R_end', 0.8], ['tail_l_end', 0.7], ['tail_r_end', 0.7], ['hand_L', 0.6], ['hand_R', 0.6]],
    aura(f, x, y, z) {
      f.luz({ x, y, z, vy: rnd(0.3, 1.1), vida: rnd(1, 2), s0: rnd(0.12, 0.28), forma: F.burbuja, c0: 0x70f0ff, c1: 0x5a3aff, k: 1.3 });
      if (Math.random() < 0.45) f.mate({ x, y: y + 1, z, vy: rnd(-3, -1), vida: 0.9, s0: 0.14, forma: F.gota, estira: 1, grav: 7, c0: 0xbfeaff, c1: 0x4a90c0, a: 0.85 });
      if (Math.random() < 0.15) f.mate({ x, y: f.gy(x, z) + 0.3, z, vy: 0.3, vida: 1.8, s0: 0.8, s1: 2, forma: F.humo, c0: 0x1a1a48, c1: 0x04040c, a: 0.55 });
    },
    golpe(f, x, z, R) {
      f.marca(x, z, R * 1.05, MARCA.ondas, 0x9af0ff, 0x1a40a0, 2);
      f.anillo(x, z, R * 0.82, 34, (px, py, pz) => f.geiser(px, pz, 1, rnd(0, 0.12)));
      f.columna(x, z, R * 0.3, 6.5, 1);
      f.estallido(x, f.gy(x, z) + 1, z, 40, { forma: F.burbuja, s: 0.35, v: 6, grav: -1, c0: 0x80f0ff, c1: 0x6a3aff, vida: 1.6 });
    },
  },
  /* KERBEROS — fuego infernal, almas violetas y escarcha: tres cabezas */
  kerberos: {
    brillo: 0xffe0a0, vivo: 0xff520a, hondo: 0x6a12a0, humo: 0x1a0e14,
    escombro: { color: 0x2a1a16, emisivo: 0x8a2200 }, suelo: MARCA.grietas,
    estelas: [['hand_L', 0.7], ['hand_R', 0.7], ['foot_L', 0.45], ['foot_R', 0.45], ['tail_end', 0.6]],
    cabezas: [['head', 0xff6a1a], ['head_L', 0x9a5aff], ['head_R', 0x6ad8ff]],
    aura(f, x, y, z) {
      f.luz({ x, y, z, vy: rnd(0.7, 1.8), vida: rnd(0.4, 0.8), s0: rnd(0.45, 0.85), s1: 0.15, forma: F.llama, c0: 0xff6a10, c1: 0x4a0660, a: 0.7, k: 1.3 });
      if (Math.random() < 0.3) f.mate({ x, y, z, vy: rnd(0.4, 1), vida: 1.6, s0: 0.5, s1: 1.6, forma: F.humo, c0: 0x2a161c, c1: 0x0a0608, a: 0.45 });
      if (Math.random() < 0.25) f.luz({ x, y: f.gy(x, z) + 0.2, z, vy: rnd(1, 2.6), vida: 1.4, s0: 0.12, s1: 0.03, forma: F.brillo, c0: 0xffb040, c1: 0xd02000, k: 2 });
    },
    golpe(f, x, z, R) {
      [0xff5a0a, 0x9a4aff, 0x5ac8ff].forEach((c, i) => {
        const a = f.b.facing + (i - 1) * 2.1, px = x + Math.sin(a) * R * 0.55, pz = z + Math.cos(a) * R * 0.55;
        f.columna(px, pz, R * 0.17, 6, 1, c, c);
        f.estallido(px, f.gy(px, pz) + 0.6, pz, 26, { forma: F.llama, s: 1.1, v: 5, grav: -2, c0: c, c1: 0x1a0410, vida: 0.9, k: 1.6 });
      });
      f.puas(x, z, R * 0.85, 1.8, 14, 0x1e1210, 0x8a2400, 1.4);
    },
  },
  /* FENRIR — hielo azul, sombra violeta y escarcha */
  fenrir: {
    brillo: 0xf0fbff, vivo: 0x5ac8ff, hondo: 0x3a1470, humo: 0x0c0a1c,
    escombro: { color: 0xa8d8f0, emisivo: 0x0a3a5a, rugoso: 0.2 }, suelo: MARCA.mancha,
    estelas: [['hand_L', 0.75], ['hand_R', 0.75], ['head_end', 0.55], ['tail_end', 0.8], ['foot_L', 0.4], ['foot_R', 0.4]],
    aura(f, x, y, z) {
      f.mate({ x, y, z, vy: rnd(0.3, 0.9), vida: rnd(0.8, 1.4), s0: 0.5, s1: 1.3, forma: F.humo, c0: 0x2a1c50, c1: 0x06040e, a: 0.42 });
      if (Math.random() < 0.6) f.luz({ x, y, z, vx: rnd(-0.5, 0.5), vy: rnd(-0.8, 0.3), vida: rnd(1, 1.8), s0: 0.18, s1: 0.06, forma: F.cristal, giro: rnd(-3, 3), c0: 0xd8f6ff, c1: 0x4a70e0, k: 1.5 });
    },
    golpe(f, x, z, R) {
      f.puas(x, z, R * 0.86, 3.2, 20, 0xb8e8ff, 0x0a4a7a, 1.7);
      f.puas(x, z, R * 0.48, 1.9, 10, 0x8ac8f0, 0x1a2a80, 1.4);
      f.estallido(x, f.gy(x, z) + 1, z, 46, { forma: F.cristal, s: 0.4, v: 10, grav: 9, c0: 0xf0fbff, c1: 0x4a90ff, vida: 1.3, giro: 6, k: 1.5 });
      f.anillo(x, z, R * 0.5, 24, (px, py, pz) => f.mate({ x: px, y: py + 0.4, z: pz, vx: (px - x) * 1.4, vz: (pz - z) * 1.4, vy: rnd(0.3, 1.5), freno: 2.2, vida: rnd(1, 1.7), s0: 1.1, s1: 3, forma: F.humo, c0: 0x3a2a70, c1: 0x04030a, a: 0.6 }));
    },
  },
  /* LEVIATÁN — mareas, presión abisal, violeta eléctrico */
  leviatan: {
    brillo: 0xe0e8ff, vivo: 0x3a7aff, hondo: 0x5a14b0, humo: 0x0c1430,
    escombro: { color: 0x1e3050, emisivo: 0x10105a }, suelo: MARCA.espiral,
    estelas: [['wing_L_end', 1.2], ['wing_R_end', 1.2], ['tail_end', 1.1], ['hand_L', 0.6], ['hand_R', 0.6], ['head_end', 0.5]],
    aura(f, x, y, z) {
      f.luz({ x, y, z, vy: rnd(0.2, 0.9), vida: rnd(1.2, 2.2), s0: rnd(0.1, 0.24), forma: Math.random() < 0.5 ? F.burbuja : F.brillo, c0: 0x70c0ff, c1: 0x8a2aff, k: 1.6, cx: f.b.pos.x, cz: f.b.pos.z, w: 1.1 });
      if (Math.random() < 0.25) f.mate({ x, y: f.gy(x, z) + 0.3, z, vy: 0.4, vida: 1.8, s0: 1, s1: 2.6, forma: F.humo, c0: 0x1c2a60, c1: 0x05060f, a: 0.45 });
      if (f.b.phase > 1 && Math.random() < 0.05) f.chispazo(x, y, z, 0x8a6aff);
    },
    golpe(f, x, z, R) {
      f.marca(x, z, R * 1.15, MARCA.espiral, 0xb0c8ff, 0x3a10a0, 1.8);
      f.anillo(x, z, R * 0.9, 40, (px, py, pz) => f.geiser(px, pz, 1.35, rnd(0, 0.1)));
      f.anillo(x, z, R * 0.5, 16, (px, py, pz) => f.geiser(px, pz, 1, rnd(0.12, 0.22)));
      for (let i = 0; i < 4; i++) f.rayoCielo(x + rnd(-R, R) * 0.7, z + rnd(-R, R) * 0.7, 0x7a6aff, i * 0.07);
      f.columna(x, z, R * 0.32, 8, 1.2);
    },
  },
};
TEMAS.cataclismo = TEMAS.leviatan;
