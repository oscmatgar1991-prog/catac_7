// ARTE de la mina de Rockslide (mina.js): roca facetada con relieve, entibado, raíles, lámparas industriales, cristales,
// derrumbes, polvo y desprendimientos. Todo lo quieto va en UNA sola malla y su luz (lámparas, cristales, oclusión) se
// calcula una vez y se guarda en los vértices: en juego solo se calculan el dron, el huevo y el escaneo (barato en móvil).
import * as THREE from 'three';
import { brillo } from './interiores.js';

const VERT = `
attribute vec3 color; attribute vec4 horneada; attribute float tipo;
varying vec3 vC; varying vec3 vP; varying vec4 vL; varying float vM;
void main() { vC = color; vL = horneada; vM = tipo; vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const FRAG = `
uniform vec3 uDron, uDir, uBoca, uFondo, uEgg, uScanO; uniform float uT, uScanR, uRev; uniform sampler2D uGrano;
varying vec3 vC; varying vec3 vP; varying vec4 vL; varying float vM;
float grano(vec3 p, vec3 a) {
  vec2 q = a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy;
  if (vM > 0.5 && vM < 1.5) q *= a.y > 0.6 ? vec2(2.6, 0.22) : vec2(0.22, 2.6); // veta de la madera
  return texture2D(uGrano, q * 0.23).r * 0.65 + texture2D(uGrano, q * 0.91).g * 0.35;
}
void main() {
  vec3 dx = dFdx(vP), dy = dFdy(vP);
  vec3 n = normalize(cross(dx, dy));
  float g = grano(vP, abs(n));
  float relieve = vM > 1.5 && vM < 2.5 ? 0.02 : vM > 0.5 && vM < 1.5 ? 0.05 : 0.16;
  float hx = dFdx(g), hy = dFdy(g);
  vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1);
  n = normalize(abs(det) * n - sign(det) * relieve * (hx * r1 + hy * r2));
  vec3 base = vC * (0.55 + 0.9 * g);
  float w = dot(vP - uBoca, uFondo);
  vec3 luz = vec3(0.030, 0.038, 0.062) + vec3(0.020, 0.012, 0.004) * (0.5 - 0.5 * n.y);
  luz += vec3(1.0, 0.95, 0.85) * (1.1 * (1.0 - smoothstep(0.0, 14.0, w)));
  luz += vL.rgb * mix(1.0, 0.22 + 0.78 * uRev, vL.a) * (0.82 + 0.18 * abs(n.y) + 0.12 * n.x);
  vec3 d = uDron - vP; float l = length(d); vec3 L = d / max(l, 0.001);
  float haz = mix(0.28, 1.0, smoothstep(0.55, 0.95, dot(-L, uDir)));
  float alc = 1.0 - smoothstep(1.0, 13.0, l);
  float nl = abs(dot(n, L));
  luz += vec3(1.0, 0.92, 0.76) * (1.35 * alc * sqrt(alc) * haz * (0.18 + 0.82 * nl) * smoothstep(1.0, 9.0, w));
  float e = 1.0 - smoothstep(0.0, 9.0, distance(uEgg, vP));
  luz += vec3(0.55, 0.45, 1.0) * e * e * (0.55 + 0.45 * uRev) * (0.92 + 0.12 * sin(uT * 2.0));
  vec3 col = base * luz;
  if (vM > 1.5 && vM < 2.5) col += vec3(1.0, 0.9, 0.7) * pow(nl, 14.0) * alc * 0.5; // brillo del hierro
  // escaneo del dron: un anillo de luz que recorre las superficies y deja ver su relieve
  float ds = distance(vP, uScanO) - uScanR;
  float anillo = (1.0 - smoothstep(0.0, 0.22, abs(ds))) + 0.28 * (1.0 - smoothstep(0.0, 2.2, -ds)) * step(ds, 0.0);
  float rejilla = 0.55 + 0.45 * step(0.82, fract(vP.y * 3.0));
  col += vec3(0.10, 0.75, 1.0) * anillo * rejilla * (1.0 - smoothstep(4.0, 17.0, uScanR)) * 0.55;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const azar = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s) - 0.5; };
// ruido suave 3D (-0.5 … 0.5): la roca ondula sin dientes de sierra
function suave(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const t = (v) => v * v * (3 - 2 * v), fx = t(x - xi), fy = t(y - yi), fz = t(z - zi), L = (a, b, k) => a + (b - a) * k;
  const c = (i, j, k) => azar(xi + i, yi + j, zi + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), fx), L(c(0, 1, 0), c(1, 1, 0), fx), fy), L(L(c(0, 0, 1), c(1, 0, 1), fx), L(c(0, 1, 1), c(1, 1, 1), fx), fy), fz);
}
function texGrano() {
  const N = 256, data = new Uint8Array(N * N * 4);
  const lat = (x, y, p, s) => azar((x % p) + s, (y % p) + s * 3, s);
  const tile = (x, y, p, s) => {
    const u = (x / N) * p, v = (y / N) * p, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = lat(i, j, p, s), b = lat(i + 1, j, p, s), c = lat(i, j + 1, p, s), d = lat(i + 1, j + 1, p, s);
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4;
    const a = tile(x, y, 6, 1) * 0.55 + tile(x, y, 14, 2) * 0.3 + tile(x, y, 34, 3) * 0.15;
    const grietas = Math.min(1, Math.abs(tile(x, y, 8, 7) + tile(x, y, 19, 8) * 0.45) * 7);
    data[k] = Math.max(0, Math.min(255, (0.5 + a * 0.9) * (0.55 + 0.45 * grietas) * 255));
    data[k + 1] = Math.max(0, Math.min(255, (0.5 + tile(x, y, 18, 4) * 0.7 + tile(x, y, 40, 5) * 0.35) * 255));
    data[k + 2] = 128; data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const ROCA = 0, MADERA = 1, HIERRO = 2, TIERRA = 3;
const C_ROCA = [0x9a8674, 0x7d6a5c, 0x8b7a70, 0x6e625c], C_TIERRA = 0x6b5440, C_TECHO = 0x655850;

/* M = la mina: enMina(u, w, h), suelo(w). Devuelve las piezas vivas (material, polvo, desprendimientos…) */
export function construirArte(M, plan) {
  const { ZONAS, OBJETOS, MARCOS, CRISTALES, LAMPARAS, ALTAR, altoEn, suelo } = plan;
  const g = M.grupo;
  const pos = [], col = [], tipo = [], coord = [];
  const tmp = new THREE.Color();
  const punta = (u, w, h, hex, mat, tono = 1) => {
    const p = M.enMina(u, w, h);
    pos.push(p.x, p.y, p.z); coord.push(u, w, h);
    tmp.set(hex).multiplyScalar(tono);
    col.push(tmp.r, tmp.g, tmp.b); tipo.push(mat);
  };
  const tri = (a, b, c, hex, mat, tono) => { for (const q of [a, b, c]) punta(q[0], q[1], q[2], hex, mat, tono); };
  // roca: la deformación depende SOLO de la posición, así las caras vecinas no dejan rendijas
  const onda = (u, w, h) => {
    if (h <= 0.02) return [u, w, h];
    const k = Math.min(1, h / 0.6);
    return [
      u + (suave(u * 0.9, h * 1.1, w * 0.9) * 0.34 + suave(u * 2.3, h * 2.6, w * 2.3) * 0.12) * k,
      w + (suave(w * 0.9 + 7, u * 0.9, h * 1.1) * 0.34 + suave(w * 2.3 + 7, u * 2.3, h * 2.6) * 0.12) * k,
      h + suave(h * 1.3 + 3, w * 0.8, u * 0.8) * 0.3 * k,
    ];
  };
  const roca = (a, b, c, d, hex) => { // cara de roca: dos triángulos con su propio matiz (facetas visibles)
    const A = onda(...a), B = onda(...b), C = onda(...c), D = onda(...d);
    const t1 = 1 + azar(a[0] + c[0], a[1] + c[1], a[2] + c[2]) * 0.3, t2 = 1 + azar(b[0] + d[0], b[1] + d[1], b[2] + d[2]) * 0.3;
    tri(A, B, C, hex, ROCA, t1); tri(A, C, D, hex, ROCA, t2);
  };

  /* ---------- galerías ---------- */
  const us = ZONAS.map((z) => z[0]), ue = ZONAS.map((z) => z[1]), we = ZONAS.map((z) => z[3]);
  const P = 0.5; // malla de medio metro
  for (let u = Math.min(...us); u < Math.max(...ue); u++) for (let w = 0; w < Math.max(...we); w++) {
    const h = altoEn(u, w); if (!h) continue;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const a = u + i * P, b = w + j * P;
      const t = 1 + suave(a * 0.7, 1, b * 0.7) * 0.5 + azar(a, 2, b) * 0.12;
      tri([a, b, 0], [a + P, b, 0], [a + P, b + P, 0], C_TIERRA, TIERRA, t); tri([a, b, 0], [a + P, b + P, 0], [a, b + P, 0], C_TIERRA, TIERRA, t);
      roca([a, b, h], [a, b + P, h], [a + P, b + P, h], [a + P, b, h], C_TECHO);
    }
    for (const [nu, nw, a0, b0, a1, b1] of [[u - 1, w, u, w, u, w + 1], [u + 1, w, u + 1, w + 1, u + 1, w], [u, w - 1, u + 1, w, u, w], [u, w + 1, u, w + 1, u + 1, w + 1]]) {
      if (nw < 0) continue; // la boca queda abierta a la luz del día
      const nh = altoEn(nu, nw);
      if (nh >= h) continue;
      const cortes = [nh]; for (let y = Math.floor(nh / P) * P + P; y < h - 0.05; y += P) cortes.push(y); cortes.push(h);
      for (let s = 0; s < 2; s++) {
        const p0 = [a0 + (a1 - a0) * s * 0.5, b0 + (b1 - b0) * s * 0.5], p1 = [a0 + (a1 - a0) * (s + 1) * 0.5, b0 + (b1 - b0) * (s + 1) * 0.5];
        for (let k = 0; k + 1 < cortes.length; k++) {
          const y0 = cortes[k], y1 = cortes[k + 1];
          roca([p0[0], p0[1], y0], [p1[0], p1[1], y0], [p1[0], p1[1], y1], [p0[0], p0[1], y1], C_ROCA[Math.floor((y0 + 0.02) / 0.9) % C_ROCA.length]); // estratos
        }
      }
    }
  }

  /* ---------- piezas sueltas ---------- */
  const caja = (u, w, h, a, b, alto, hex, mat = ROCA) => {
    const p = [[u - a, w - b], [u + a, w - b], [u + a, w + b], [u - a, w + b]];
    const cara = (q0, q1, q2, q3, t) => { tri(q0, q1, q2, hex, mat, t); tri(q0, q2, q3, hex, mat, t); };
    const t = 1 + azar(u, h, w) * 0.18;
    for (let i = 0; i < 4; i++) { const q = p[i], r = p[(i + 1) % 4]; cara([...q, h], [...r, h], [...r, h + alto], [...q, h + alto], t); }
    cara([...p[0], h + alto], [...p[1], h + alto], [...p[2], h + alto], [...p[3], h + alto], t * 1.08);
    if (h > 0.2) cara([...p[0], h], [...p[1], h], [...p[2], h], [...p[3], h], t * 0.8);
  };
  // viga inclinada entre dos puntos (tornapuntas)
  const viga = (a, b, r, hex, eje) => {
    const off = eje === 'w' ? [[0, -r, 0], [0, r, 0]] : [[-r, 0, 0], [r, 0, 0]];
    const q = (p, o, dh) => [p[0] + o[0], p[1] + o[1], p[2] + dh];
    const caras = [[off[0], 0, off[1], 0], [off[1], 0, off[1], r * 2.2], [off[1], r * 2.2, off[0], r * 2.2], [off[0], r * 2.2, off[0], 0]];
    for (const [o0, h0, o1, h1] of caras) { const A = q(a, o0, h0), B = q(b, o0, h0), C = q(b, o1, h1), D = q(a, o1, h1); tri(A, B, C, hex, MADERA, 1); tri(A, C, D, hex, MADERA, 1); }
  };
  const PIEDRA = new THREE.IcosahedronGeometry(1, 0).toNonIndexed().attributes.position;
  const piedra = (u, w, a, b, alto, hex, h0 = 0, mat = ROCA) => { // roca irregular dentro de su caja
    const s = azar(u, alto, w) * 9;
    for (let i = 0; i < PIEDRA.count; i += 3) {
      const t = 1 + azar(u + i, s, w) * 0.34;
      for (let k = 0; k < 3; k++) {
        const x = PIEDRA.getX(i + k), y = PIEDRA.getY(i + k), z = PIEDRA.getZ(i + k);
        const def = 1 + azar(x + s, y, z) * 0.45;
        punta(u + clampU(x * def) * a, w + clampU(z * def) * b, Math.max(0, h0 + alto * 0.4 + clampU(y * def) * alto * 0.62), hex, mat, t);
      }
    }
  };
  const clampU = (v) => Math.max(-1.05, Math.min(1.05, v));

  // ENTIBADO: postes con zapata, cabecero grueso, tornapuntas y herrajes
  const M1 = 0x7a5536, M2 = 0x60422a, HRR = 0x4a4f5a;
  for (const [u, w, a, eje] of MARCOS) {
    const alto = 3.55, e = 0.17;
    const en = (s, dy = 0) => (eje === 'w' ? [u + s, w + dy] : [u + dy, w + s]);
    for (const s of [-1, 1]) {
      const [x, z] = en(s * (a - 0.19));
      caja(x, z, 0, e + 0.08, e + 0.08, 0.16, C_ROCA[1]);
      caja(x, z, 0.16, e, e, alto - 0.16, M1, MADERA);
      caja(x, z, alto - 0.34, e + 0.025, e + 0.025, 0.09, HRR, HIERRO);
      const [ix, iz] = en(s * (a - 0.95));
      viga([x, z, alto - 0.85], [ix, iz, alto - 0.14], 0.075, M2, eje);
    }
    caja(u, w, alto, eje === 'w' ? a + 0.02 : 0.22, eje === 'w' ? 0.22 : a + 0.02, 0.34, M2, MADERA);
    for (let k = -2; k <= 2; k++) { const [x, z] = en(k * (a * 0.38)); caja(x, z, alto + 0.34, eje === 'w' ? 0.12 : 0.55, eje === 'w' ? 0.55 : 0.12, 0.09, M1, MADERA); }
  }

  // RAÍLES: traviesas, dos carriles y remates en los finales de vía
  const via = (u0, w0, u1, w1, fin) => {
    const largo = Math.hypot(u1 - u0, w1 - w0), enW = Math.abs(w1 - w0) > Math.abs(u1 - u0), n = Math.ceil(largo / 0.62);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, u = u0 + (u1 - u0) * t, w = w0 + (w1 - w0) * t;
      caja(u, w, 0.0, enW ? 0.72 : 0.13, enW ? 0.13 : 0.72, 0.055, i % 3 ? 0x5d3f26 : 0x4c331f, MADERA);
      for (const s of [-0.44, 0.44]) {
        const x = u + (enW ? s : 0), z = w + (enW ? 0 : s), m = largo / n / 2;
        caja(x, z, 0.055, enW ? 0.065 : m, enW ? m : 0.065, 0.02, 0x555b66, HIERRO);
        caja(x, z, 0.075, enW ? 0.032 : m, enW ? m : 0.032, 0.05, 0x8b929e, HIERRO);
      }
    }
    if (fin) { caja(u1, w1, 0.05, enW ? 0.66 : 0.14, enW ? 0.14 : 0.66, 0.34, M2, MADERA); }
  };
  via(0, 0, 0, 16); via(0, 16, -14, 16); via(-14, 16, -14, 33, true); via(0, 16, 0, 32); via(0, 32, 8, 32); via(8, 32, 8, 49.5, true);
  via(0, 16, 5.2, 16, true); via(5.2, 15.5, 13.5, 15.5); via(13.5, 15.5, 13.5, 7, true); via(-14, 33, -17.5, 33, true);

  /* ---------- obstáculos (mismas cajas que las colisiones) ---------- */
  for (const [t, u, w, a, b, alto] of OBJETOS) {
    if (t === 'carro') {
      caja(u, w, 0.34, a * 0.78, b * 0.82, 0.14, HRR, HIERRO);
      for (const s of [-1, 1]) { caja(u + s * a * 0.86, w, 0.46, a * 0.12, b, alto - 0.46, 0x7a4f34, MADERA); caja(u, w + s * b * 0.9, 0.46, a * 0.74, b * 0.1, alto - 0.46, 0x6b442c, MADERA); }
      for (const s of [-1, 1]) caja(u, w + s * b * 0.5, alto - 0.1, a + 0.02, 0.06, 0.14, HRR, HIERRO);
      for (const s of [-1, 1]) for (const k of [-0.6, 0.6]) piedra(u + s * (a - 0.13), w + k * b, 0.09, 0.24, 0.46, 0x3c4048, 0, HIERRO);
      for (let i = 0; i < 7; i++) piedra(u + azar(u, i, w) * a, w + azar(w, i, u) * b * 1.3, 0.27, 0.27, 0.36, i % 3 ? 0x4a4038 : 0xd9a93c, alto - 0.28, i % 3 ? ROCA : HIERRO);
    } else if (t === 'derrumbe') { // derrumbe parcial: queda un paso libre a un lado (y el atajo de la galería oeste)
      for (let k = -a + 0.45; k <= a - 0.3; k += 0.65) piedra(u + k, w, 0.42, b, alto * (0.75 + azar(k, 2, w) * 0.5 + (k < 0 ? 0.35 : 0)), C_ROCA[1]);
      for (let i = 0; i < 16; i++) piedra(u + azar(i, 1, 2) * a * 1.9, w + azar(i, 3, 4) * 1.5, 0.16, 0.16, 0.16 + Math.abs(azar(i, 5, 6)) * 0.2, C_ROCA[i % 4]);
      viga([u - a, w + 0.3, 0.05], [u + a * 0.7, w - 0.35, 0.55], 0.09, M2, 'w');
    } else if (t === 'pilar') {
      for (let y = 0, i = 0; y < alto - 0.4; y += 1.1, i++) piedra(u + azar(u, i, 1) * 0.12, w + azar(w, i, 2) * 0.12, a * 0.9, b * 0.9, 1.45, C_ROCA[i % 4], y);
      caja(u, w, 0, a, b, 0.4, C_ROCA[3]); caja(u, w, alto - 0.5, a, b, 0.5, C_ROCA[3]);
    } else if (t === 'altar') { // grada de piedra: el anillo de fantasía y el huevo van encima (mina.js)
      caja(u, w, 0, a * 1.5, b * 1.5, 0.05, 0x4a4560); caja(u, w, 0.05, a * 1.25, b * 1.25, 0.03, 0x6a5a8a);
    } else {
      piedra(u, w, a, b, alto, t === 'mineral' ? 0x55505e : C_ROCA[0]);
      piedra(u + a * 0.55, w - b * 0.5, a * 0.45, b * 0.45, alto * 0.45, C_ROCA[1]);
      if (t === 'mineral') for (let k = 0; k < 7; k++) piedra(u + azar(u, k, w) * a * 1.4, w + azar(w, k, u) * b * 1.4, 0.14, 0.14, 0.24, 0xe0b040, alto * 0.62, HIERRO);
    }
  }

  // ESCOMBROS al pie de las paredes (bajos: no estorban el paso)
  for (let u = -22; u < 18; u++) for (let w = 3; w < 61; w++) {
    if (!altoEn(u, w) || azar(u, 3, w) < 0.17) continue;
    const lado = !altoEn(u - 1, w) ? [0.16, 0.5, 1, 0] : !altoEn(u + 1, w) ? [0.84, 0.5, -1, 0] : !altoEn(u, w + 1) ? [0.5, 0.84, 0, -1] : null;
    if (!lado) continue;
    const grande = azar(u, 9, w) > 0.3;
    const [du, dw, iu, iw] = lado;
    piedra(u + du, w + dw, 0.2 + (grande ? 0.1 : 0), 0.3, grande ? 0.46 : 0.22, C_ROCA[(u + w + 64) % 4]);
    for (let i = 0; i < (grande ? 4 : 2); i++) piedra(u + du + iu * Math.abs(azar(u, i, w)) * 0.5 + azar(w, i, u) * 0.2, w + dw + iw * Math.abs(azar(u, i, w)) * 0.5 + azar(i, u, w) * 0.6, 0.08, 0.09, 0.1, C_ROCA[i % 4]);
  }
  // ESTALACTITAS en la cámara del huevo (muy por encima de la cabeza)
  const cam = ZONAS[ZONAS.length - 1];
  for (let i = 0; i < 46; i++) {
    const u = cam[0] + 0.8 + (azar(i, 1, 1) + 0.5) * (cam[1] - cam[0] - 1.6), w = cam[2] + 1 + (azar(i, 2, 2) + 0.5) * (cam[3] - cam[2] - 2);
    if (Math.hypot(u - ALTAR[0], w - ALTAR[1]) < 3.4) continue;
    const largo = 0.5 + Math.abs(azar(i, 3, 3)) * 3, r = 0.1 + Math.abs(azar(i, 4, 4)) * 0.4, top = cam[4];
    for (let k = 0; k < 5; k++) {
      const a0 = (k / 5) * 6.283, a1 = ((k + 1) / 5) * 6.283;
      tri([u + Math.cos(a0) * r, w + Math.sin(a0) * r, top], [u + Math.cos(a1) * r, w + Math.sin(a1) * r, top], [u, w, top - largo], C_ROCA[k % 4], ROCA, 0.9 + k * 0.06);
    }
  }
  // MEDALLÓN del santuario: anillos de piedra grabada en el suelo alrededor del altar
  for (const [r0, r1, hex] of [[1.7, 2.0, 0x7a68a8], [3.0, 3.15, 0x58508a], [4.1, 4.5, 0x4c4668]]) for (let k = 0; k < 40; k++) {
    const a0 = (k / 40) * 6.283, a1 = ((k + 0.86) / 40) * 6.283, q = (r, a) => [ALTAR[0] + Math.cos(a) * r, ALTAR[1] + Math.sin(a) * r, 0.022];
    tri(q(r0, a0), q(r1, a0), q(r1, a1), hex, ROCA, 1); tri(q(r0, a0), q(r1, a1), q(r0, a1), hex, ROCA, 1);
  }

  // LÁMPARAS industriales colgadas junto a un poste o una pared
  const bombillas = [];
  for (const [u, w, h] of LAMPARAS) {
    caja(u, w, h + 0.2, 0.012, 0.012, 0.42, 0x25272c, HIERRO);
    caja(u, w, h + 0.14, 0.2, 0.2, 0.07, HRR, HIERRO); caja(u, w, h - 0.22, 0.13, 0.13, 0.05, HRR, HIERRO);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) caja(u + a * 0.12, w + b * 0.12, h - 0.18, 0.012, 0.012, 0.33, HRR, HIERRO);
    bombillas.push([u, w, h - 0.03]);
  }

  /* ---------- luz horneada: lámparas, cristales y oclusión en los rincones ---------- */
  const luces = [
    ...LAMPARAS.map(([u, w, h]) => ({ u, w, h: h - 0.05, r: 7.5, c: new THREE.Color(1.0, 0.6, 0.3).multiplyScalar(1.15), cam: w > 45 })),
    ...CRISTALES.map(([u, w, h, c]) => ({ u, w, h, r: 4.6, c: new THREE.Color(c).multiplyScalar(0.8), cam: w > 45 })),
  ];
  const horneada = new Float32Array((pos.length / 3) * 4);
  for (let i = 0; i < pos.length / 3; i++) {
    // el punto que se ilumina es el centro del triángulo (luz plana por faceta, como el resto de la roca)
    const t = i - (i % 3);
    const u = (coord[t * 3] + coord[t * 3 + 3] + coord[t * 3 + 6]) / 3, w = (coord[t * 3 + 1] + coord[t * 3 + 4] + coord[t * 3 + 7]) / 3, h = (coord[t * 3 + 2] + coord[t * 3 + 5] + coord[t * 3 + 8]) / 3;
    const vu = coord[i * 3], vw = coord[i * 3 + 1], vh = coord[i * 3 + 2];
    let r = 0, gg = 0, b = 0, deCamara = 0;
    for (const L of luces) {
      if (Math.abs(vu - L.u) > L.r || Math.abs(vw - L.w) > L.r) continue;
      const d = Math.hypot(vu - L.u, vw - L.w, vh - L.h);
      if (d >= L.r) continue;
      const k = (1 - d / L.r) ** 2;
      r += L.c.r * k; gg += L.c.g * k; b += L.c.b * k;
      if (L.cam) deCamara = 1;
    }
    // oclusión: más oscuro donde la pared se junta con el suelo y el techo
    let oc = 1;
    const alto = altoEn(u, w) || 3.8;
    if (h < 0.03 && (!altoEn(vu - 0.6, vw) || !altoEn(vu + 0.6, vw) || !altoEn(vu, vw + 0.6))) oc = 0.55;
    else if (vh < 0.1) oc = 0.68; else if (vh > alto - 0.3) oc = 0.72;
    horneada.set([r * oc, gg * oc, b * oc, w > 45 || deCamara ? 1 : 0], i * 4);
    if (oc < 1) { col[i * 3] *= oc; col[i * 3 + 1] *= oc; col[i * 3 + 2] *= oc; }
  }

  const uni = {
    uDron: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, -1, 0) }, uBoca: { value: M.punto(0, 0) },
    uFondo: { value: new THREE.Vector3(M.d.x, 0, M.d.z) }, uEgg: { value: M.enMina(ALTAR[0], ALTAR[1], 1.6) },
    uScanO: { value: new THREE.Vector3() }, uScanR: { value: 99 }, uRev: { value: 0 }, uT: { value: 0 }, uGrano: { value: texGrano() },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('tipo', new THREE.Float32BufferAttribute(tipo, 1));
  geo.setAttribute('horneada', new THREE.BufferAttribute(horneada, 4));
  g.add(new THREE.Mesh(geo, mat));

  /* ---------- cristales facetados (una sola malla instanciada) y su resplandor ---------- */
  const prisma = new THREE.LatheGeometry([[0, 0], [0.62, 0.05], [1, 0.3], [0.82, 0.78], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 6).toNonIndexed();
  prisma.computeVertexNormals();
  { // sombreado por cara horneado en los colores
    const n = prisma.attributes.normal, c = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) { const t = 0.55 + 0.45 * Math.abs(n.getX(i) * 0.8 + n.getY(i) * 0.35) + 0.25 * Math.max(0, n.getZ(i)); c.set([t, t, t], i * 3); }
    prisma.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const porGrupo = 11;
  const cris = new THREE.InstancedMesh(prisma, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), CRISTALES.length * porGrupo);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s3 = new THREE.Vector3(), c3 = new THREE.Color();
  let n = 0;
  CRISTALES.forEach(([u, w, h, c], i) => {
    for (let k = 0; k < porGrupo; k++) {
      const p = M.enMina(u + azar(i, k, 1) * 1.1, w + azar(k, i, 2) * 1.1, Math.max(0.05, h - 0.25 + azar(i, 2, k) * 0.8));
      const grande = k < 3 ? 1.7 : 0.8, largo = (0.18 + Math.abs(azar(k, 5, i)) * 0.5) * grande;
      q.setFromEuler(e.set(azar(k, i, 3) * 2, k * 1.3, azar(i, k, 4) * 2));
      cris.setMatrixAt(n, m4.compose(p, q, s3.set(largo * 0.17, largo, largo * 0.17)));
      cris.setColorAt(n, c3.set(c).multiplyScalar(0.75 + Math.abs(azar(i, k, 8)) * 0.9));
      n++;
    }
    const halo = brillo(c, 2.2); halo.position.copy(M.enMina(u, w, h)); halo.material.opacity = 0.3; g.add(halo);
  });
  cris.computeBoundingSphere(); g.add(cris);

  /* ---------- bombillas encendidas ---------- */
  const bulbo = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd58a, fog: false }), bombillas.length);
  const halos = bombillas.map(([u, w, h], i) => {
    const p = M.enMina(u, w, h);
    bulbo.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z));
    const b = brillo(0xff9a32, 1.15); b.position.copy(p); b.material.opacity = 0.6; g.add(b); return b;
  });
  bulbo.computeBoundingSphere(); g.add(bulbo);

  /* ---------- polvo en el aire y desprendimientos de piedrecitas ---------- */
  const NP = 240, polvo = new Float32Array(NP * 3);
  for (let i = 0; i < NP; i++) polvo.set([azar(i, 1, 0) * 9, (azar(i, 2, 0) + 0.5) * 3.4, azar(i, 3, 0) * 9], i * 3);
  const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.BufferAttribute(polvo.slice(), 3));
  const motas = new THREE.Points(gp, new THREE.PointsMaterial({ color: 0xffe3bd, map: brillo(0xffffff, 1).material.map, size: 0.055, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  motas.frustumCulled = false; g.add(motas);
  const NC = 14, chinas = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.055, 0), new THREE.MeshBasicMaterial({ color: 0x8f7b69, fog: false }), NC);
  chinas.frustumCulled = false; g.add(chinas);
  const caen = []; let espera = 2.5;

  return {
    uni, mat, halos, motas,
    animar(t, dt, heroe, fx) {
      halos.forEach((b, i) => { b.material.opacity = 0.55 + 0.07 * Math.sin(t * 7 + i * 2.1) + 0.04 * Math.sin(t * 17 + i); });
      const a = gp.attributes.position.array, l = M.local(heroe.x, heroe.z), y = M.base + suelo(l.w);
      for (let i = 0; i < NP; i++) { // las motas envuelven al héroe: se reutilizan las mismas
        const env = (v, c) => c + ((((v - c) % 9) + 13.5) % 9) - 4.5;
        a[i * 3] = env(polvo[i * 3] + Math.sin(t * 0.21 + i) * 0.5, heroe.x);
        a[i * 3 + 2] = env(polvo[i * 3 + 2] + Math.cos(t * 0.17 + i * 2) * 0.5, heroe.z);
        a[i * 3 + 1] = y + ((polvo[i * 3 + 1] - t * 0.04 * (1 + (i % 3))) % 3.4 + 3.4) % 3.4;
      }
      gp.attributes.position.needsUpdate = true;
      espera -= dt;
      if (espera <= 0) { // un hilo de tierra y unas chinas que caen del techo, junto a la pared y delante del héroe
        espera = 3 + Math.random() * 5;
        const u = l.u + (Math.random() - 0.5) * 6, w = l.w + 1 + Math.random() * 6, h = altoEn(u, w);
        if (h && w > 3) {
          for (let k = 0; k < 6 && caen.length < NC; k++) caen.push({ p: M.enMina(u + (Math.random() - 0.5) * 0.5, w + (Math.random() - 0.5) * 0.5, h - 0.15 - Math.random() * 0.3), v: 0, suelo: M.base + suelo(w) + 0.04, r: 0.5 + Math.random() });
          const p = M.enMina(u, w, h - 0.4);
          if (fx) fx.mist(p.x, p.y, p.z, 0xc9ab88, 0.7);
        }
      }
      for (let i = caen.length - 1; i >= 0; i--) { const c = caen[i]; c.v += 9 * dt; c.p.y -= c.v * dt; if (c.p.y < c.suelo) caen.splice(i, 1); }
      for (let i = 0; i < NC; i++) {
        const c = caen[i];
        if (c) m4.compose(c.p, q.setFromEuler(e.set(c.p.y * 5, c.p.y * 3, 0)), s3.setScalar(c.r)); else m4.makeScale(0, 0, 0);
        chinas.setMatrixAt(i, m4);
      }
      chinas.instanceMatrix.needsUpdate = true;
    },
  };
}
