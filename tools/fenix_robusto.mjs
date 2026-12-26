// FÉNIX OSCURO v2: engorda la anatomía del MISMO modelo (torso, pecho, cuello, cabeza, patas, raíz de las alas).
// Deformación continua sobre la postura de enlace: no añade ni quita vértices y deja huesos, pesos, UV, texturas y
// animaciones como estaban. Los originales (fenix.glb) no se tocan; salida: fenix_v2.glb (y la copia de móvil).
// Uso: node tools/fenix_robusto.mjs
const R = 'file:///C:/Users/acero/AppData/Local/npm-cache/_npx/a6797f7ff67bb1f2/node_modules/';
const { NodeIO } = await import(R + '@gltf-transform/core/dist/index.js');
const { ALL_EXTENSIONS } = await import(R + '@gltf-transform/extensions/dist/index.js');
const { MeshoptDecoder, MeshoptEncoder } = await import(R + 'meshoptimizer/index.js');
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const suave = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const campana = (x, c, a) => Math.exp(-(((x - c) / a) ** 2));
const mezcla = (a, b, k) => a + (b - a) * k;

// --- matrices 4x4 en columnas ---
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const punto = (m, [x, y, z]) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);
const vector = (m, [x, y, z]) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z);
const inv3 = (a) => { // a: filas
  const [[p, q, r], [s, t, u], [v, w, x]] = a, A = t * x - u * w, B = u * v - s * x, C = s * w - t * v, det = p * A + q * B + r * C;
  return [[A, r * w - q * x, q * u - r * t], [B, p * x - r * v, r * s - p * u], [C, q * v - p * w, p * t - q * s]].map((f) => f.map((n) => n / det));
};
const inversaAfin = (m) => {
  const i = inv3([[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]]), t = [m[12], m[13], m[14]];
  const d = i.map((f) => -(f[0] * t[0] + f[1] * t[1] + f[2] * t[2]));
  return [i[0][0], i[1][0], i[2][0], 0, i[0][1], i[1][1], i[2][1], 0, i[0][2], i[1][2], i[2][2], 0, d[0], d[1], d[2], 1];
};

// --- anatomía (espacio del esqueleto: alto 0..1, x = envergadura, +z = frente) ---
function crearDeformacion(patas) {
  return ([x0, y0, z0]) => {
    let x = x0, y = y0, z = z0;
    const ax = Math.abs(x0), sg = Math.sign(x0);

    // patas: cada una se engrosa alrededor de su propio eje
    if (y0 < 0.45 && z0 > 0.02) {
      const P = patas(sg, y0);
      if (P) {
        const d = Math.hypot(x0 - P[0], z0 - P[1]);
        const k = (1 - suave(0.05, 0.09, d)) * (1 - suave(0.36, 0.45, y0)) * suave(0.02, 0.07, z0);
        const f = 1 + (y0 < 0.29 ? 0.55 : 0.75) * k;
        x = P[0] + (x0 - P[0]) * f; z = P[1] + (z0 - P[1]) * f;
        x += sg * 0.018 * k; // más separadas: base de apoyo
      }
    }

    // torso y pecho: ancho y profundo; fuera del cuerpo el empuje se desvanece a lo largo del ala (sin cortes)
    const talle = campana(y0, 0.53, 0.14) * (1 - suave(0.66, 0.73, y0));
    const c = 0.11;
    const empuje = ax < c ? ax : c * (1 - suave(c, 0.36, ax));
    x += sg * empuje * 0.95 * talle;
    const cerca = 1 - suave(0.08, 0.2, ax), zc = 0.07;
    z += (z0 - zc) * (z0 > zc ? 0.24 : 0.55) * talle * cerca * (y0 > 0.3 ? 1 : suave(0.2, 0.3, y0));
    z += 0.02 * campana(y0, 0.55, 0.08) * (1 - suave(0.04, 0.11, ax)) * suave(0.07, 0.13, z0); // quilla del pecho

    // hombros: la raíz del ala gana volumen y se funde con el torso
    const hombro = campana(ax, 0.11, 0.07) * campana(y0, 0.6, 0.09);
    z += (z0 - 0.02) * 0.8 * hombro; y += 0.025 * hombro;

    // alas: plumas más gruesas y con más cuerda por debajo del hueso
    const ala = suave(0.12, 0.22, ax);
    z += z0 * 0.4 * ala * (1 - suave(0.3, 0.5, ax));
    const linea = 0.58 + (ax - 0.06) * 0.88;
    y += Math.min(0, y0 - linea) * 0.16 * ala * (1 - suave(0.34, 0.5, ax));

    // cuello grueso
    const cuello = campana(y0, 0.665, 0.055) * (1 - suave(0.07, 0.13, ax));
    x += x0 * 0.85 * cuello; z += (z0 - 0.065) * 0.6 * cuello;

    // cabeza, pico y corona mayores (desde la base del cráneo)
    const cab = suave(0.67, 0.73, y0) * (1 - suave(0.09, 0.15, ax));
    x += x0 * 0.3 * cab; y += (y0 - 0.7) * 0.28 * cab; z += (z0 - 0.06) * 0.3 * cab;

    // cola algo más densa
    const cola = (1 - suave(0.2, 0.34, y0)) * (1 - suave(-0.02, 0.04, z0));
    z += (z0 + 0.1) * 0.3 * cola;
    return [x, y, z];
  };
}

for (const [entrada, salida] of [['public/models/fenix.glb', 'public/models/fenix_v2.glb'], ['public/models/m/fenix.glb', 'public/models/m/fenix_v2.glb']]) {
  const doc = await io.read(entrada), raiz = doc.getRoot();
  const skin = raiz.listSkins()[0];
  const ibm = skin.getInverseBindMatrices().getElement(0, []);
  const M = mul(skin.listJoints()[0].getWorldMatrix(), ibm), Mi = inversaAfin(M); // malla → esqueleto y vuelta
  for (const prim of raiz.listMeshes().flatMap((m) => m.listPrimitives())) {
    const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), n = P.getCount(), v = [];
    const W = []; for (let i = 0; i < n; i++) W.push(punto(M, P.getElement(i, v)));
    // eje de cada pata: centro por franjas de altura de los vértices delanteros bajo el vientre
    const franjas = new Map();
    for (const [x, y, z] of W) {
      if (!(y < 0.45 && z > 0.05 && Math.abs(x) < 0.14 && x !== 0)) continue;
      const k = Math.sign(x) + ':' + Math.round(y * 25), f = franjas.get(k) || [0, 0, 0]; f[0] += x; f[1] += z; f[2]++; franjas.set(k, f);
    }
    const eje = (sg, y) => {
      const t = y * 25, i = Math.floor(t), a = franjas.get(sg + ':' + i), b = franjas.get(sg + ':' + (i + 1));
      const p = a || b, q = b || a;
      return p ? [mezcla(p[0] / p[2], q[0] / q[2], t - i), mezcla(p[1] / p[2], q[1] / q[2], t - i)] : null;
    };
    const f = crearDeformacion(eje);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), h = 1e-3;
    for (let i = 0; i < n; i++) {
      const p = W[i], q = f(p);
      pos.set(punto(Mi, q), i * 3);
      // las normales siguen a la deformación (traspuesta inversa de su jacobiano)
      const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (let c = 0; c < 3; c++) { const a = p.slice(), b = p.slice(); a[c] += h; b[c] -= h; const fa = f(a), fb = f(b); for (let r = 0; r < 3; r++) J[r][c] = (fa[r] - fb[r]) / (2 * h); }
      const Ji = inv3(J), no = vector(M, N.getElement(i, v));
      const nw = [0, 1, 2].map((r) => Ji[0][r] * no[0] + Ji[1][r] * no[1] + Ji[2][r] * no[2]);
      const nm = vector(Mi, nw), l = Math.hypot(...nm) || 1;
      nor.set(nm.map((k) => k / l), i * 3);
    }
    P.setArray(pos).setNormalized(false); N.setArray(nor).setNormalized(false);
  }
  await io.write(salida, doc);
  console.log('escrito', salida);
}
