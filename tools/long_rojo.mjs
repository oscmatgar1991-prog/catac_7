// Acentos ROJOS de Long, pintados sobre la textura (no cambia la forma): las puntas de la melena, las aletas, los
// mechones y la cola pasan de jade a carmesí, y las puntas de los cuernos se tiñen de rojo. Escamas, cara y oro, igual.
// Uso: node long_rojo.mjs ENTRADA.glb SALIDA.glb   (ENTRADA riggeada, sin comprimir; necesita sharp)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';

const [, , input, output] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input), root = doc.getRoot();
const joints = root.listSkins()[0].listJoints();
const at = Object.fromEntries(joints.map((j) => [j.getName(), j.getWorldTranslation()]));
// eje del cuerpo: [desde, hasta, grosor]. Lo que sobresale del grosor es pelo, aleta o pluma
const AXIS = [['head', 'head_end', 0.085], ['neck2', 'head', 0.055], ['neck', 'neck2', 0.05], ['chest', 'neck', 0.07], ['spine2', 'chest', 0.065], ['spine', 'spine2', 0.06],
  ['root', 'spine', 0.06], ['hips', 'root', 0.06], ['rear', 'hips', 0.055], ['tail_1', 'rear', 0.045], ['tail_1', 'tail_2', 0.035], ['tail_2', 'tail_3', 0.03], ['tail_3', 'tail_4', 0.03], ['tail_4', 'tail_5', 0.03], ['tail_5', 'tail_6', 0.028], ['tail_6', 'tail_end', 0.025],
  ...['L', 'R'].flatMap((s) => [[`upper_arm_${s}`, `forearm_${s}`, 0.035], [`forearm_${s}`, `hand_${s}`, 0.03], [`hand_${s}`, `hand_end_${s}`, 0.04], [`thigh_${s}`, `shin_${s}`, 0.038], [`shin_${s}`, `foot_${s}`, 0.03], [`foot_${s}`, `toe_${s}`, 0.035], [`toe_${s}`, `toe_end_${s}`, 0.035]])];
const out = (p) => { let best = 1e9; for (const [a, b, r] of AXIS) { const A = at[a], B = at[b]; const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9; const t = Math.max(0, Math.min(1, ((p[0] - A[0]) * d[0] + (p[1] - A[1]) * d[1] + (p[2] - A[2]) * d[2]) / l)); best = Math.min(best, Math.hypot(p[0] - A[0] - d[0] * t, p[1] - A[1] - d[1] * t, p[2] - A[2] - d[2] * t) - r); } return best; };
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const prim = root.listMeshes()[0].listPrimitives()[0], tex = prim.getMaterial().getBaseColorTexture();
const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, P = prim.getAttribute('POSITION'), U = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices().getArray();
const pos = new Float32Array(W * H * 3), has = new Uint8Array(W * H);
for (let t = 0; t < I.length; t += 3) {
  const p = [0, 1, 2].map((k) => P.getElement(I[t + k], [])), u = [0, 1, 2].map((k) => { const e = U.getElement(I[t + k], []); return [e[0] * W, e[1] * H]; });
  const det = (u[1][1] - u[2][1]) * (u[0][0] - u[2][0]) + (u[2][0] - u[1][0]) * (u[0][1] - u[2][1]);
  if (Math.abs(det) < 1e-9) continue;
  const pad = 2;   // unos píxeles de margen para que no queden costuras sin pintar
  for (let y = Math.max(0, Math.floor(Math.min(u[0][1], u[1][1], u[2][1]) - pad)); y <= Math.min(H - 1, Math.ceil(Math.max(u[0][1], u[1][1], u[2][1]) + pad)); y++)
    for (let x = Math.max(0, Math.floor(Math.min(u[0][0], u[1][0], u[2][0]) - pad)); x <= Math.min(W - 1, Math.ceil(Math.max(u[0][0], u[1][0], u[2][0]) + pad)); x++) {
      let a = ((u[1][1] - u[2][1]) * (x + 0.5 - u[2][0]) + (u[2][0] - u[1][0]) * (y + 0.5 - u[2][1])) / det;
      let b = ((u[2][1] - u[0][1]) * (x + 0.5 - u[2][0]) + (u[0][0] - u[2][0]) * (y + 0.5 - u[2][1])) / det;
      let c = 1 - a - b;
      const inside = a >= -0.01 && b >= -0.01 && c >= -0.01, i = y * W + x;
      if (!inside && (has[i] || Math.min(a, b, c) < -0.6)) continue;
      a = Math.max(0, a); b = Math.max(0, b); c = Math.max(0, c); const s = a + b + c;
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = (a * p[0][k] + b * p[1][k] + c * p[2][k]) / s;
      has[i] = inside ? 2 : 1;
    }
}
let painted = 0;
for (let i = 0; i < W * H; i++) {
  if (!has[i]) continue;
  const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
  const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const gold = ss(18, 40, r - b) * ss(0, 14, g - b);          // oro y piel cálida
  const jade = ss(6, 22, g - r);                               // plumas jade
  const face = p[2] > 0.385 && p[1] < 0.5 && p[1] > 0.3 && Math.abs(p[0] - 0.02) < 0.085;   // cara: intacta
  let f = 0;
  if (!face) {
    const d = out(p);
    f = Math.max(ss(0.018, 0.062, d) * (0.45 + 0.55 * jade), jade * ss(0.0, 0.045, d) * 0.65) * (1 - gold);
  }
  f = Math.max(f, gold * ss(0.505, 0.545, p[1]) * ss(0.45, 0.40, p[2]));   // puntas de los cuernos
  f = ss(0.12, 0.72, f);   // transición corta: rojo limpio, sin zonas rosadas
  if (f < 0.01) continue;
  const L = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
  const red = [Math.min(255, 40 + L * 200), 6 + L * L * 40, 14 + L * L * 42];   // carmesí que conserva el detalle pintado
  for (let k = 0; k < 3; k++) data[i * 3 + k] = Math.round(data[i * 3 + k] * (1 - f) + red[k] * f);
  painted++;
}
tex.setImage(new Uint8Array(await sharp(data, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 90 }).toBuffer())).setMimeType('image/webp');
await io.write(output, doc);
console.log('textura', W, 'x', H, '· píxeles teñidos', (painted / (W * H) * 100).toFixed(1) + '%');
