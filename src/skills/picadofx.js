/* ======================================================================
   ÁMBAR — PICADO DE GARRAS DEL TRUENO: colores del efecto (solo dibujo).
   Oro y ámbar con rayo azul-violeta, en mezcla normal para que se vean sobre cielos claros. La habilidad no
   cambia: este «pintor» sustituye a vfx SOLO durante este lanzamiento y recolorea/engrosa lo que ya dibujaba.
   ====================================================================== */
import * as THREE from 'three';
import { rnd, TAU } from './attack.js';

export const ORO = 0xffb300, AMBAR = 0xff7a00, AZUL = 0x2563ff, VIOLETA = 0x7b2fff;
const ANILLO = { 0xffffff: ORO, 0x6ad0ff: AZUL, 0x9fd0ff: VIOLETA, 0xe8f8ff: ORO };

// rayo grueso: dos cintas cruzadas por tramo (una sola malla por capa), con halo de color y núcleo claro
function cinta(pts, w) {
  const pos = [], up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), s = new THREE.Vector3(), s2 = new THREE.Vector3();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    d.subVectors(b, a).normalize();
    s.crossVectors(d, up); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize();
    s2.crossVectors(d, s).normalize();
    const w0 = w * (1 - (i / pts.length) * 0.6), w1 = w * (1 - ((i + 1) / pts.length) * 0.6);
    for (const n of [s, s2]) {
      const p = [a.x + n.x * w0, a.y + n.y * w0, a.z + n.z * w0], q = [a.x - n.x * w0, a.y - n.y * w0, a.z - n.z * w0];
      const r = [b.x + n.x * w1, b.y + n.y * w1, b.z + n.z * w1], t = [b.x - n.x * w1, b.y - n.y * w1, b.z - n.z * w1];
      pos.push(...p, ...q, ...r, ...r, ...q, ...t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
const plano = (color, opacity, additive) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });

export function rayo(vfx, a, b, { color = ORO, w = 0.055, life = 0.14, jag = 0.5, segs = 9 } = {}) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const p = new THREE.Vector3().lerpVectors(a, b, i / segs);
    if (i && i < segs) p.add(new THREE.Vector3(rnd(-jag, jag), rnd(-jag, jag) * 0.6, rnd(-jag, jag)));
    pts.push(p);
  }
  const g = new THREE.Group(), capas = [[cinta(pts, w), plano(color, 0.9, false)], [cinta(pts, w * 0.35), plano(0xfff7d6, 0.95, true)]];
  for (const [geo, mat] of capas) { const m = new THREE.Mesh(geo, mat); m.userData.own = true; mat.userData.own = true; m.renderOrder = 6; g.add(m); }
  return vfx.add(g, life, (it) => {
    const k = it.t / life;
    capas[0][1].opacity = 0.9 * (1 - k * k); capas[1][1].opacity = 0.95 * (1 - k);
    if (it.t >= life - 0.02) for (const [geo, mat] of capas) { geo.dispose(); mat.dispose(); }
  });
}

// anillo ancho a ras de suelo (onda de choque)
export function onda(vfx, x, y, z, { r0 = 0.5, r1 = 6, dur = 0.5, color = ORO, ancho = 0.3, opacity = 0.85 } = {}) {
  const geo = new THREE.RingGeometry(1 - ancho, 1, 48); geo.rotateX(-Math.PI / 2);
  const mat = plano(color, opacity, false), m = new THREE.Mesh(geo, mat); m.userData.own = mat.userData.own = true;
  m.position.set(x, y, z); m.renderOrder = 5;
  return vfx.add(m, dur, (it) => {
    const k = it.t / dur;
    m.scale.setScalar(r0 + (r1 - r0) * (1 - (1 - k) * (1 - k)));
    mat.opacity = opacity * (1 - k);
    if (it.t >= dur - 0.02) { geo.dispose(); mat.dispose(); }
  });
}

/* el mismo vfx del juego, repintado: rayos gruesos oro/azul, anillos saturados y orbes dorados translúcidos */
export function pintorPicado(vfx) {
  const P = Object.create(vfx);
  let n = 0;
  P.bolt = (a, b, o = {}) => rayo(vfx, a, b, { ...o, color: o.color === 0xcfe6ff ? VIOLETA : [ORO, AZUL, AMBAR][n++ % 3], w: o.color === 0xcfe6ff ? 0.11 : o.color === undefined ? 0.13 : 0.05, life: (o.life || 0.14) * 1.25 });
  P.ring = (x, y, z, o = {}) => {
    const color = ANILLO[o.color ?? 0xffffff] ?? o.color;
    onda(vfx, x, y ?? vfx.ground(x, z) + 0.06, z, { r0: o.r0, r1: o.r1, dur: o.dur, color, ancho: 0.14, opacity: Math.min(0.9, (o.opacity ?? 0.8) * 1.15) });
    return vfx.ring(x, y, z, { ...o, color });
  };
  // orbes: antes eran esferas blancas que tapaban a Ámbar; ahora son un resplandor ámbar que la deja ver
  P.orb = (pos, o = {}) => vfx.orb(pos, { ...o, r: (o.r || 0.2) * 0.85, color: AMBAR, opacity: (o.opacity ?? 0.95) * 0.3 });
  P.telegraph = (forma, o = {}) => vfx.telegraph(forma, { ...o, color: AMBAR, opacity: 0.55 });
  return P;
}

// chispas doradas y azules que giran subiendo alrededor de Ámbar
export function aura(fx, p, k = 1) {
  for (let i = 0; i < 3; i++) {
    if (Math.random() > k) continue;
    const a = rnd(0, TAU), r = rnd(0.45, 1), oro = Math.random() < 0.65;
    fx.spark.emit(p.pos.x + Math.cos(a) * r, p.pos.y + rnd(0, p.H * 1.2), p.pos.z + Math.sin(a) * r, -Math.sin(a) * 3, rnd(0.6, 2.2), Math.cos(a) * 3, rnd(0.25, 0.45), 0.11, 0.02, oro ? 0xfff2a0 : 0xbfd8ff, oro ? AMBAR : AZUL, 1, 0, 0, 1.5);
  }
}

// estela del picado: llamarada dorada y filamentos azules que quedan detrás
export function estela(fx, p) {
  for (let i = 0; i < 9; i++) {
    const oro = i % 3 !== 0;
    fx.spark.emit(p.pos.x + rnd(-0.45, 0.45), p.pos.y + rnd(0.1, p.H), p.pos.z + rnd(-0.45, 0.45), rnd(-0.6, 0.6), rnd(1, 4), rnd(-0.6, 0.6), rnd(0.25, 0.5), oro ? 0.2 : 0.11, 0.02, oro ? 0xfff2a0 : 0xbfd8ff, oro ? AMBAR : VIOLETA, 1, 0, 0, 2);
  }
}

// impacto: tres ondas, grietas de rayo sobre el suelo y un estallido de chispas
export function estallido(vfx, fx, l, R) {
  onda(vfx, l.x, l.y + 0.1, l.z, { r0: 0.4, r1: R * 1.05, dur: 0.6, color: ORO, ancho: 0.34 });
  onda(vfx, l.x, l.y + 0.12, l.z, { r0: 0.2, r1: R * 0.8, dur: 0.5, color: AZUL, ancho: 0.22 });
  onda(vfx, l.x, l.y + 0.14, l.z, { r0: 0.1, r1: R * 0.45, dur: 0.4, color: 0xfff0a0, ancho: 0.75, opacity: 0.7 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rnd(-0.2, 0.2), r = R * rnd(0.6, 0.95);
    rayo(vfx, new THREE.Vector3(l.x, l.y + 0.09, l.z), new THREE.Vector3(l.x + Math.cos(a) * r, l.y + 0.09, l.z + Math.sin(a) * r), { color: i % 2 ? AZUL : AMBAR, w: 0.11, life: 0.5, jag: 0.45, segs: 7 });
  }
  for (let i = 0; i < 46; i++) {
    const a = rnd(0, TAU), s = rnd(3, 11), oro = i % 4 !== 0;
    fx.spark.emit(l.x, l.y + 0.3, l.z, Math.cos(a) * s, rnd(1, 7), Math.sin(a) * s, rnd(0.45, 0.85), 0.14, 0.02, oro ? 0xfff2a0 : 0xbfd8ff, oro ? AMBAR : AZUL, 1, 0, -9, 1);
  }
}
