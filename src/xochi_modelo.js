import * as THREE from 'three';
import { loadGLB } from './glb.js';
import { modelUrl } from './scale.js';

/* ======================================================================
   XOCHI · MODELO AXO (AXO.GLB del usuario) CON ESQUELETO Y ANIMACIONES
   · La malla (Tripo, 2 M de triángulos y 89 MB) se usa en una COPIA aligerada de ~24 000 triángulos (public/models/axo.glb);
     el original no se toca y el diseño (cara, casco, collar, brazaletes, branquias, cola y anillo) es el del archivo.
   · La malla no traía esqueleto: aquí se le crea uno (raíz, cadera, columna, cuello, cabeza, 4 patas, cola de 6 huesos y 9 huesos
     de branquias por lado) y se calculan los pesos de piel automáticamente por cercanía a cada hueso. El anillo mágico queda fijo al cuerpo.
   · Animaciones: AnimationClip reales (idle, walk, run, jump, fall, land, fly, hover, talk, celebrate, react, wave, sit, perch,
     takeoff, point) muestreadas del esqueleto a 30 fps; el juego las mezcla con AnimationMixer.
   Orientación: mira hacia +Z, arriba +Y; las patas apoyan en y = -0,30.
   ====================================================================== */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ESC = 0.85, DY = -0.3; // del modelo original (0,75 m de alto) a las unidades de Xochi

// anatomía en coordenadas del modelo original (medida sobre la propia malla)
const ANAT = {
  root: [null, 0, 0.3, 0], hips: ['root', 0, 0.22, -0.1], spine: ['hips', 0, 0.28, 0.05], chest: ['spine', 0, 0.3, 0.18], neck: ['chest', 0, 0.38, 0.2], head: ['neck', 0, 0.45, 0.17],
  tail1: ['hips', -0.02, 0.19, -0.2], tail2: ['tail1', -0.08, 0.19, -0.28], tail3: ['tail2', -0.17, 0.21, -0.35], tail4: ['tail3', -0.28, 0.25, -0.41], tail5: ['tail4', -0.4, 0.28, -0.47], tail6: ['tail5', -0.5, 0.31, -0.52],
  arm_L: ['chest', 0.15, 0.2, 0.2], forearm_L: ['arm_L', 0.16, 0.11, 0.26], paw_L: ['forearm_L', 0.17, 0.04, 0.29],
  arm_R: ['chest', -0.12, 0.2, 0.2], forearm_R: ['arm_R', -0.09, 0.11, 0.28], paw_R: ['forearm_R', -0.06, 0.04, 0.33],
  leg_L: ['hips', 0.12, 0.2, -0.1], shin_L: ['leg_L', 0.1, 0.11, -0.11], foot_L: ['shin_L', 0.09, 0.04, -0.12],
  leg_R: ['hips', -0.12, 0.2, -0.07], shin_R: ['leg_R', -0.14, 0.11, -0.05], foot_R: ['shin_R', -0.15, 0.04, -0.04],
  ring: ['root', 0, 0.3, 0],
};
const GILL_Y = { 1: [0.62, 0.06], 2: [0.53, 0.02], 3: [0.45, -0.03] }; // altura de la base y subida de la punta de cada branquia
for (const [s, L] of [[1, 'L'], [-1, 'R']]) for (const k of [1, 2, 3]) for (let i = 0; i < 3; i++) {
  const [y, dy] = GILL_Y[k]; ANAT[`gill_${L}${k}_${i}`] = [i === 0 ? 'head' : `gill_${L}${k}_${i - 1}`, s * (0.2 + i * 0.12), y + dy * i, 0.1];
}

export async function crearXochi() {
  const gltf = await loadGLB(modelUrl('axo.glb'));
  return construir(gltf);
}

// Devuelve, por vértice, si pertenece al anillo: la segunda pieza conexa de la malla (soldando vértices repetidos por las costuras de UV)
function detectarAnillo(geo) {
  const P = geo.attributes.position, I = geo.index.array, n = P.count, key = new Map(), rep = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 2000) + ',' + Math.round(P.getY(i) * 2000) + ',' + Math.round(P.getZ(i) * 2000); if (key.has(k)) rep[i] = key.get(k); else { key.set(k, i); rep[i] = i; } }
  const par = new Int32Array(n).map((_, i) => i); const f = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < I.length; i += 3) { const a = f(rep[I[i]]), b = f(rep[I[i + 1]]), c = f(rep[I[i + 2]]); par[b] = a; par[c] = a; }
  const comp = new Map();
  for (let i = 0; i < n; i++) { const r = f(rep[i]); let c = comp.get(r); if (!c) comp.set(r, c = { n: 0, x0: 9, x1: -9, z0: 9, z1: -9 }); c.n++; c.x0 = Math.min(c.x0, P.getX(i)); c.x1 = Math.max(c.x1, P.getX(i)); c.z0 = Math.min(c.z0, P.getZ(i)); c.z1 = Math.max(c.z1, P.getZ(i)); }
  // el anillo es la pieza más grande que NO es el cuerpo y que rodea su centro (ancha en x y en z)
  const piezas = [...comp.entries()].sort((a, b) => b[1].n - a[1].n);
  const anillo = piezas.slice(1).find(([, c]) => c.x1 - c.x0 > 0.55 && c.z1 - c.z0 > 0.55);
  const out = new Uint8Array(n);
  if (anillo) for (let i = 0; i < n; i++) if (f(rep[i]) === anillo[0]) out[i] = 1;
  return out;
}

function construir(gltf) {
  let src = null; gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
  src.updateWorldMatrix(true, false);
  // --- geometría en unidades finales (se hornean la escala del nodo, la escala de Xochi y la altura de los pies)
  const gs = src.geometry, P = gs.attributes.position, N = gs.attributes.normal, n = P.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const v = V(0, 0, 0), nm = new THREE.Matrix3().getNormalMatrix(src.matrixWorld);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(src.matrixWorld); pos[i * 3] = v.x * ESC; pos[i * 3 + 1] = v.y * ESC + DY; pos[i * 3 + 2] = v.z * ESC;
    v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[i * 3] = v.x; nor[i * 3 + 1] = v.y; nor[i * 3 + 2] = v.z;
    uv[i * 2] = gs.attributes.uv.getX(i); uv[i * 2 + 1] = gs.attributes.uv.getY(i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(gs.index.array), 1));

  // --- esqueleto
  const root = new THREE.Group(); root.name = 'xochi';
  const bones = {}, lista = [], W = {};
  for (const [name, [par, x, y, z]] of Object.entries(ANAT)) {
    const b = new THREE.Bone(); b.name = name; const wp = V(x * ESC, y * ESC + DY, z * ESC); W[name] = wp;
    if (par) { b.position.copy(wp).sub(W[par]); bones[par].add(b); } else { b.position.copy(wp); root.add(b); }
    bones[name] = b; lista.push(b);
  }
  // huesos auxiliares que el sistema de animación espera (sin malla propia)
  for (const [name, par] of [['jaw', 'head'], ['eye_L', 'head'], ['eye_R', 'head']]) { const b = new THREE.Bone(); b.name = name; bones[par].add(b); bones[name] = b; lista.push(b); W[name] = W[par].clone(); }
  root.updateMatrixWorld(true);

  // --- pesos de piel por cercanía a los segmentos de cada hueso
  const segs = []; // [nombre, A, B]
  const hijoDe = {}; for (const [name, [par]] of Object.entries(ANAT)) if (par) (hijoDe[par] = hijoDe[par] || []).push(name);
  for (const name of Object.keys(ANAT)) {
    if (name === 'ring' || name === 'root' || name.startsWith('gill_')) continue;
    const hs = (hijoDe[name] || []).filter((h) => h !== 'ring' && !h.startsWith('gill_') && !/^(arm|leg)_/.test(h) && !/^tail1$/.test(h) || (name === 'hips' && h === 'spine'));
    let B = hs.length ? W[hs[0]] : null;
    if (name === 'head') B = V(0, 0.64 * ESC + DY, 0.14 * ESC);
    if (name === 'hips') B = W.spine; if (name === 'spine') B = W.chest; if (name === 'chest') B = W.neck; if (name === 'neck') B = W.head;
    if (!B) B = W[name].clone().add(V(0, -0.02, 0));
    segs.push([name, W[name], B]);
  }
  const gillSegs = Object.keys(ANAT).filter((k) => k.startsWith('gill_')).map((name) => { const par = ANAT[name][0]; return [name, W[par.startsWith('gill_') ? par : 'head'], W[name]]; });
  const dSeg = (p, A, B) => { const ab = B.clone().sub(A), t = clamp(p.clone().sub(A).dot(ab) / Math.max(ab.lengthSq(), 1e-9), 0, 1); return p.distanceTo(A.clone().addScaledVector(ab, t)); };
  const idx = lista.reduce((m, b, i) => (m[b.name] = i, m), {});
  const esAnillo = detectarAnillo(geo);
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const p = V(0, 0, 0);
  for (let i = 0; i < n; i++) {
    p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const ox = pos[i * 3] / ESC, oy = (pos[i * 3 + 1] - DY) / ESC, oz = pos[i * 3 + 2] / ESC; // coordenadas originales
    // anillo mágico: es una pieza suelta de la malla (no toca el cuerpo), así que sigue entera al hueso 'ring'
    if (esAnillo[i]) { si[i * 4] = idx.ring; sw[i * 4] = 1; continue; }
    const cand = []; // [hueso, distancia]
    for (const [name, A, B] of segs) cand.push([name, dSeg(p, A, B)]);
    cand.sort((a, b) => a[1] - b[1]);
    // branquias: a los lados de la cabeza y por encima del cuerpo. Se mezclan suavemente las tres de cada lado según la altura
    if (Math.abs(ox) > 0.235 && oy > 0.37) {
      const L = ox > 0 ? 'L' : 'R', t = clamp((Math.abs(ox) - 0.2) / 0.3, 0, 1) * 2; // 0..2 a lo largo de la branquia
      const i0 = Math.min(2, Math.floor(t)), f = (t - i0) * 0.9, i1 = Math.min(2, i0 + 1);
      const g1 = smooth(0.54, 0.66, oy), g3 = 1 - smooth(0.42, 0.53, oy), g2 = Math.max(0, 1 - g1 - g3), cab = 1 - smooth(0.235, 0.3, Math.abs(ox));
      const inf = [['head', cab]];
      for (const [k, gw] of [[1, g1], [2, g2], [3, g3]]) if (gw > 0.01) { inf.push([`gill_${L}${k}_${i0}`, gw * (1 - f)]); if (f > 0.01) inf.push([`gill_${L}${k}_${i1}`, gw * f]); }
      inf.sort((a, b) => b[1] - a[1]); const top = inf.slice(0, 4), tt = top.reduce((a, b) => a + b[1], 0) || 1;
      top.forEach(([nme, ww], j) => { si[i * 4 + j] = idx[nme]; sw[i * 4 + j] = ww / tt; }); continue;
    }
    // cuerpo: los tres huesos más cercanos con peso 1/d^4; la cabeza domina por encima del cuello
    const use = cand.slice(0, 3).map(([nme, d]) => [nme, 1 / Math.pow(d + 0.012, 4)]);
    const hw = smooth(0.38, 0.47, oy) * (Math.abs(ox) < 0.3 ? 1 : 0); // pertenencia a la cabeza
    let tot = use.reduce((a, b) => a + b[1], 0);
    const w = use.map(([nme, ww]) => [nme, ww / tot * (1 - hw)]); if (hw > 0) { const j = w.findIndex(([nme]) => nme === 'head'); if (j >= 0) w[j][1] += hw; else w.push(['head', hw]); }
    w.sort((a, b) => b[1] - a[1]); const top = w.slice(0, 4), tt = top.reduce((a, b) => a + b[1], 0);
    top.forEach(([nme, ww], j) => { si[i * 4 + j] = idx[nme]; sw[i * 4 + j] = ww / tt; });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  const mat = src.material.clone(); mat.envMapIntensity = 0.6; mat.metalness = Math.min(mat.metalness, 0.25);
  const mesh = new THREE.SkinnedMesh(geo, mat); mesh.name = 'axo'; mesh.frustumCulled = false; root.add(mesh);
  const skeleton = new THREE.Skeleton(lista); mesh.bind(skeleton, new THREE.Matrix4());
  for (const b of lista) b.userData.rest = { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() };
  const modelo = { root, bones, lista, skeleton, aros: [], eyeL: bones.eye_L, eyeR: bones.eye_R, jaw: bones.jaw, cabeza: bones.head, malla: mesh };
  modelo.clips = crearClips(modelo);
  return modelo;
}

// ---------------------------------------------------------------- animaciones (AnimationClip reales, muestreadas del esqueleto)
function crearClips(mo) {
  const { bones, lista } = mo, tau = Math.PI * 2;
  const reset = () => { for (const b of lista) { b.position.copy(b.userData.rest.p); b.quaternion.copy(b.userData.rest.q); b.scale.copy(b.userData.rest.s); } };
  const E = new THREE.Euler(), Q = new THREE.Quaternion();
  const rot = (n, x = 0, y = 0, z = 0) => { const b = bones[n]; if (!b) return; E.set(x, y, z); Q.setFromEuler(E); b.quaternion.multiply(Q); };
  const mov = (n, x = 0, y = 0, z = 0) => { const b = bones[n]; if (b) b.position.add(V(x, y, z)); };
  const esc = (n, x = 1, y = 1, z = 1) => { const b = bones[n]; if (b) b.scale.multiply(V(x, y, z)); };
  const sin = Math.sin, cos = Math.cos;
  const cadena = (pre, n, fn) => { for (let i = 0; i < n; i++) fn(pre + i, i); };
  const cola = (t, amp, vel, lag = 0.55, arriba = 0) => { for (let i = 1; i <= 6; i++) { rot('tail' + i, arriba * 0.05, sin(t * vel - i * lag) * amp * (0.55 + i * 0.16), 0); } };
  const branquias = (t, amp, vel, abre = 0) => { // las branquias salen hacia los lados (±x): subir/bajar es el giro en z, adelante/atrás el giro en y
    for (const L of ['L', 'R']) { const s = L === 'L' ? 1 : -1;
      for (let k = 1; k <= 3; k++) for (let i = 0; i < 3; i++) {
        const ph = t * vel - i * 0.7 - k * 0.9 + (L === 'R' ? 0.6 : 0), f = (0.5 + i * 0.35) * 0.65;
        rot(`gill_${L}${k}_${i}`, 0, sin(ph * 0.8 + 1) * amp * f * 0.7 * s, (sin(ph) * amp * f + (abre * (k === 1 ? 1 : k === 2 ? 0.5 : -0.4)) * (i === 0 ? 1 : 0.4)) * s);
      } }
  };
  // patas: u = brazo/pierna, f = antebrazo/espinilla, p = zarpa. a: ángulo de balanceo (+ hacia atrás), d: flexión
  const pata = (L, delante, a, d, p = 0) => { const [u, f, z] = delante ? [`arm_${L}`, `forearm_${L}`, `paw_${L}`] : [`leg_${L}`, `shin_${L}`, `foot_${L}`]; rot(u, a, 0, 0); rot(f, d, 0, 0); rot(z, p, 0, 0); };
  const defs = {};
  const def = (name, dur, loop, fn, fps = 30) => { defs[name] = { dur, loop, fn, fps }; };

  def('idle', 2.4, true, (t) => {
    const w = tau / 2.4;
    rot('chest', sin(t * w) * 0.025, 0, 0); mov('chest', 0, sin(t * w) * 0.004, 0);
    rot('head', sin(t * w - 0.8) * 0.04 - 0.02, sin(t * w * 0.5) * 0.12, sin(t * w * 0.5 + 1) * 0.05);
    cola(t, 0.16, w, 0.6); branquias(t, 0.12, w * 2); rot('ring', 0, t * w * 0.6, 0);
    pata('L', true, 0.03 * sin(t * w), 0.02); pata('R', true, -0.03 * sin(t * w), 0.02);
  });
  def('walk', 0.9, true, (t) => {
    const w = tau / 0.9, s = sin(t * w), c = cos(t * w);
    pata('L', true, s * 0.55, Math.max(0, c) * 0.55, 0); pata('R', true, -s * 0.55, Math.max(0, -c) * 0.55, 0);
    pata('L', false, -s * 0.5, Math.max(0, -c) * 0.55, 0); pata('R', false, s * 0.5, Math.max(0, c) * 0.55, 0);
    mov('root', 0, Math.abs(s) * 0.012, 0); rot('spine', 0, s * 0.1, 0); rot('hips', 0, -s * 0.12, 0); rot('head', 0, -s * 0.06, 0);
    cola(t, 0.25, w, 0.7); branquias(t, 0.16, w * 2); rot('ring', 0, t * w * 0.4, 0);
  });
  def('run', 0.55, true, (t) => {
    const w = tau / 0.55, s = sin(t * w), c = cos(t * w);
    pata('L', true, s * 0.8, 0.4 + c * 0.4); pata('R', true, s * 0.8 + 0.2, 0.4 + c * 0.4);
    pata('L', false, -s * 0.8, 0.5 - c * 0.4); pata('R', false, -s * 0.8 - 0.2, 0.5 - c * 0.4);
    mov('root', 0, Math.abs(c) * 0.03, 0); rot('root', -0.12 + s * 0.06, 0, 0); rot('head', 0.1 - s * 0.05, 0, 0);
    cola(t, 0.22, w, 0.9, 1); branquias(t, 0.3, w, 0.3); rot('ring', 0, t * w * 0.3, 0);
  });
  def('jump', 0.8, false, (t) => {
    const u = t / 0.8, a = u < 0.25 ? u / 0.25 : 1 - (u - 0.25) / 0.75 * 0.4;
    rot('root', u < 0.25 ? 0.25 * (u / 0.25) : -0.2 * Math.min(1, (u - 0.25) / 0.2), 0, 0);
    for (const L of ['L', 'R']) { pata(L, true, u < 0.25 ? 0.3 : -0.9, 0.6); pata(L, false, u < 0.25 ? -0.5 : 0.7, u < 0.25 ? 0.9 : 0.3); }
    branquias(t, 0.08, 6, u < 0.25 ? -0.3 : 0.5 * a); cola(t, 0.1, 5, 0.5, 1); rot('head', u < 0.25 ? 0.15 : -0.2, 0, 0);
  });
  def('fall', 0.8, true, (t) => {
    const w = tau / 0.8;
    for (const L of ['L', 'R']) { pata(L, true, -1.0 + sin(t * w) * 0.15, 0.2); pata(L, false, 0.5 + sin(t * w + 1) * 0.15, 0.3); }
    branquias(t, 0.3, w * 2, 0.7); cola(t, 0.2, w * 2, 0.7, 1); rot('head', -0.2, 0, 0); rot('root', 0.1, 0, 0);
  });
  def('land', 0.5, false, (t) => {
    const u = t / 0.5, k = sin(Math.min(1, u * 1.4) * Math.PI) * (1 - u * 0.4);
    mov('root', 0, -0.045 * k, 0); rot('spine', 0.2 * k, 0, 0); esc('root', 1 + 0.08 * k, 1 - 0.14 * k, 1 + 0.08 * k);
    for (const L of ['L', 'R']) { pata(L, true, -0.2 * k, 0.8 * k); pata(L, false, 0.3 * k, 0.9 * k); }
    branquias(t, 0.05, 6, -0.5 * k); cola(t, 0.1, 4);
  });
  def('fly', 1.2, true, (t) => {
    const w = tau / 1.2, s = sin(t * w);
    rot('root', -0.22 + s * 0.04, 0, 0); mov('root', 0, s * 0.012, 0);
    for (const L of ['L', 'R']) { pata(L, true, -0.9 + s * 0.12, 0.7); pata(L, false, 0.75 - s * 0.1, 0.9); }
    branquias(t, 0.45, w * 2, 0.55); cola(t, 0.4, w * 2, 0.7, 1); rot('head', 0.2 - s * 0.03, 0, 0); rot('ring', 0, t * w * 2, 0);
  });
  def('hover', 1.6, true, (t) => {
    const w = tau / 1.6, s = sin(t * w);
    rot('root', -0.06 + s * 0.03, 0, 0); mov('root', 0, s * 0.02, 0);
    for (const L of ['L', 'R']) { pata(L, true, -0.35 + sin(t * w + (L === 'R' ? 1 : 0)) * 0.12, 0.45); pata(L, false, 0.3 + sin(t * w + 2) * 0.12, 0.5); }
    branquias(t, 0.3, w * 2, 0.35); cola(t, 0.3, w * 2, 0.7); rot('head', sin(t * w - 1) * 0.05, sin(t * w * 0.5) * 0.14, 0); rot('ring', 0, t * w * 1.4, 0);
  });
  def('talk', 1.0, true, (t) => {
    const w = tau / 1.0;
    rot('head', sin(t * w * 2) * 0.07, sin(t * w) * 0.16, sin(t * w + 1) * 0.06); rot('neck', sin(t * w * 2 + 1) * 0.04, 0, 0);
    rot('arm_R', -0.9 - sin(t * w * 2) * 0.35, 0, -0.25); rot('forearm_R', 0.8 + sin(t * w * 2 + 1) * 0.4, 0, 0);
    rot('chest', sin(t * w * 2) * 0.03, 0, 0);
  });
  def('celebrate', 1.0, true, (t) => {
    const w = tau / 1.0, s = sin(t * w), b = Math.abs(s);
    mov('root', 0, b * 0.11, 0); rot('root', 0, sin(t * w * 0.5) * 0.4, 0); esc('root', 1 - b * 0.03, 1 + b * 0.06, 1 - b * 0.03);
    for (const L of ['L', 'R']) { pata(L, true, -2.4 + (L === 'L' ? s : -s) * 0.7, 0.4); pata(L, false, 0.4 - b * 0.4, 0.5); }
    branquias(t, 0.4, w * 3, 0.8); cola(t, 0.5, w * 3, 0.5, 1); rot('head', -0.15 + s * 0.12, 0, s * 0.22); rot('ring', 0, t * w * 5, 0);
  });
  def('react', 0.8, false, (t) => {
    const u = t / 0.8, k = sin(Math.min(1, u * 1.2) * Math.PI);
    rot('root', -0.35 * k, 0, 0); mov('root', 0, 0.04 * k, 0); esc('root', 1 - 0.05 * k, 1 + 0.1 * k, 1 - 0.05 * k);
    for (const L of ['L', 'R']) { pata(L, true, -1.2 * k, 0.5 * k); pata(L, false, 0.6 * k, 0.6 * k); }
    branquias(t, 0.1, 14, 0.9 * k); rot('head', -0.25 * k, 0, 0); esc('eye_L', 1.25 * k + 1 - k, 1.25 * k + 1 - k, 1); esc('eye_R', 1.25 * k + 1 - k, 1.25 * k + 1 - k, 1); cola(t, 0.1, 18, 0.4, 1);
  });
  def('wave', 1.2, false, (t) => {
    const u = t / 1.2, k = sin(Math.min(1, u) * Math.PI), w = tau * 2.5;
    rot('arm_R', -2.6 * Math.min(1, k * 2), 0, -0.3); rot('forearm_R', 0.3 + sin(t * w) * 0.5 * k, 0, 0); rot('head', 0, 0, 0.12 * k); rot('chest', 0, -0.15 * k, 0);
    branquias(t, 0.16, 8, 0.2 * k); cola(t, 0.3, 6); mov('root', 0, 0.015 * k, 0);
  });
  def('point', 1.4, true, (t) => { // señala hacia delante (el cuerpo gira hacia el objetivo): brazo estirado, mirada al frente y rebote suave
    const w = tau / 1.4, s = sin(t * w), r = tau * 2 / 1.4;
    rot('arm_R', -1.5 - sin(t * r) * 0.06, 0, -0.08); rot('forearm_R', 0.08, 0, 0); rot('paw_R', -0.2 + sin(t * r + 1) * 0.12, 0, 0);
    rot('arm_L', -0.35, 0, 0.1); rot('forearm_L', 0.5, 0, 0);
    rot('root', -0.1 + s * 0.03, 0, 0); mov('root', 0, s * 0.018, 0); rot('chest', 0, -0.12, 0); rot('head', -0.04 + sin(t * w * 2) * 0.03, 0.1, 0.06);
    for (const L of ['L', 'R']) pata(L, false, 0.3 + s * 0.08, 0.6);
    branquias(t, 0.26, w * 2, 0.3); cola(t, 0.3, w * 2, 0.7); rot('ring', 0, t * w * 1.4, 0);
  });
  def('appear', 0.9, false, (t) => { // se materializa: sale encogida, abre brazos y branquias de golpe y se asienta con un saludito
    const u = t / 0.9, k = sin(Math.min(1, u * 1.15) * Math.PI), s = 1 - u;
    rot('root', 0.3 * s - 0.12 * k, 0, 0); mov('root', 0, 0.03 * k, 0); esc('root', 1 + 0.08 * k, 1 + 0.1 * k, 1 + 0.08 * k);
    for (const L of ['L', 'R']) { pata(L, true, -2.1 * k - 0.3, 0.2); pata(L, false, 0.6 * k, 0.9 * k); }
    branquias(t, 0.22, 10, 1.0 * k); cola(t, 0.4, 9, 0.5, 1); rot('head', -0.18 * k, 0, sin(u * 6.283) * 0.18 * s); rot('ring', 0, t * 12 * s, 0);
  });
  def('bye', 0.9, false, (t) => { // despedida: dos vaivenes de mano y una pequeña reverencia
    const u = t / 0.9, w = tau * 2.5, k = sin(Math.min(1, u * 1.6) * Math.PI / 2) * (u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1), bow = sin(Math.max(0, (u - 0.55) / 0.45) * Math.PI);
    rot('arm_R', -2.6 * k, 0, -0.3); rot('forearm_R', 0.3 + sin(t * w) * 0.55 * k, 0, 0); rot('spine', 0.32 * bow, 0, 0); rot('head', 0.25 * bow, 0, 0.1 * k * (1 - bow));
    rot('arm_L', -0.3 * k, 0, 0.1); branquias(t, 0.2, 8, 0.2 * k - 0.4 * bow); cola(t, 0.35, 7, 0.6); mov('root', 0, 0.02 * k, 0);
  });
  def('sit', 2.4, true, (t) => { // sentada en la palma: cuerpo erguido, patas traseras al frente, cola enroscada
    const w = tau / 2.4;
    rot('root', -0.75, 0, 0); mov('root', 0, 0.02, -0.05);
    for (const L of ['L', 'R']) { pata(L, false, -1.2, 1.5); rot(`foot_${L}`, 0.5, 0, 0); pata(L, true, -0.5 + sin(t * w) * 0.04, 0.9); rot('arm_' + L, 0, 0, L === 'L' ? -0.18 : 0.18); }
    for (let i = 1; i <= 6; i++) rot('tail' + i, -0.1, 0.18 + sin(t * w - i * 0.5) * 0.05, 0);
    rot('chest', sin(t * w) * 0.02, 0, 0); rot('head', 0.55 + sin(t * w - 0.8) * 0.03, sin(t * w * 0.5) * 0.1, 0); branquias(t, 0.12, w * 2, 0.1); rot('ring', 0, t * w, 0);
  });
  def('perch', 2.4, true, (t) => { // posada en el hombro: agachada, agarrada, con la cola y las branquias para equilibrarse
    const w = tau / 2.4;
    mov('root', 0, -0.03, 0); rot('spine', 0.14, 0, 0); rot('root', 0.02, sin(t * w) * 0.04, sin(t * w) * 0.04);
    for (const L of ['L', 'R']) { pata(L, true, -0.25, 0.85); pata(L, false, -0.55, 1.05); }
    for (let i = 1; i <= 6; i++) rot('tail' + i, 0.08 + sin(t * w * 2 - i * 0.6) * 0.03, sin(t * w - i * 0.6) * 0.3, 0);
    rot('head', -0.05 + sin(t * w * 2) * 0.03, sin(t * w * 0.5) * 0.12, sin(t * w * 0.5) * 0.04); branquias(t, 0.1, w * 2, 0.0); rot('ring', 0, t * w, 0);
  });
  def('takeoff', 0.6, false, (t) => {
    const u = t / 0.6, k = u < 0.4 ? u / 0.4 : 1 - (u - 0.4) / 0.6;
    const ag = u < 0.4 ? sin((u / 0.4) * Math.PI / 2) : 0;
    mov('root', 0, -0.04 * ag + (u > 0.4 ? 0.04 * (1 - k) : 0), 0); rot('spine', 0.2 * ag, 0, 0); rot('root', u > 0.4 ? -0.3 * (1 - k) : 0, 0, 0);
    for (const L of ['L', 'R']) { pata(L, true, -0.3 * ag - (u > 0.4 ? 0.8 : 0), 0.7); pata(L, false, -0.4 * ag, 0.9 * ag + 0.4 * (u > 0.4 ? 1 : 0)); }
    branquias(t, 0.15, 10, u < 0.4 ? -0.6 * ag : 0.8 * (1 - k * 0.4)); cola(t, 0.2, 8, 0.6, 1);
  });

  // muestreo del esqueleto → AnimationClip
  const clips = {};
  for (const [name, d] of Object.entries(defs)) {
    const n = Math.max(2, Math.round(d.dur * d.fps)), times = [], qv = {}, pv = {}, sv = {}, cambia = {};
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * d.dur; times.push(t); reset(); d.fn(t);
      for (const b of lista) {
        const r = b.userData.rest;
        (qv[b.name] = qv[b.name] || []).push(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        (pv[b.name] = pv[b.name] || []).push(b.position.x, b.position.y, b.position.z);
        (sv[b.name] = sv[b.name] || []).push(b.scale.x, b.scale.y, b.scale.z);
        if (b.quaternion.angleTo(r.q) > 1e-4) cambia[b.name + '.q'] = 1; if (b.position.distanceTo(r.p) > 1e-5) cambia[b.name + '.p'] = 1; if (b.scale.distanceTo(r.s) > 1e-4) cambia[b.name + '.s'] = 1;
      }
    }
    const tracks = [];
    for (const b of lista) {
      if (cambia[b.name + '.q']) tracks.push(new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, qv[b.name]));
      if (cambia[b.name + '.p']) tracks.push(new THREE.VectorKeyframeTrack(b.name + '.position', times, pv[b.name]));
      if (cambia[b.name + '.s']) tracks.push(new THREE.VectorKeyframeTrack(b.name + '.scale', times, sv[b.name]));
    }
    clips[name] = new THREE.AnimationClip(name, d.dur, tracks);
    clips[name].userData = { loop: d.loop };
  }
  reset();
  return clips;
}
