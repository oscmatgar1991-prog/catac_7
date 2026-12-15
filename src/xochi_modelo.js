import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ======================================================================
   XOCHI · MODELO 3D CON ESQUELETO Y ANIMACIONES  (diseño de la imagen de referencia del usuario)
   Se construye con código (no hay archivo de malla): así el esqueleto, los pesos y las animaciones son exactos.
   · Esqueleto único de ~75 huesos: raíz, cadera, columna, pecho, cuello, cabeza, mandíbula, ojos, 4 patas (brazo/antebrazo/zarpa),
     cola de 6 segmentos, 6 branquias de plumas con 3 huesos cada una, 3 plumas de aleta de cola con 3 huesos y el anillo mágico.
   · Cuerpo y cola: una malla con piel (SkinnedMesh) con pesos entre huesos vecinos. Branquias y aleta: plumas con piel.
   · Casco, ojos, collar de oro con gema azul, brazaletes con gemas y patas: piezas rígidas pegadas a su hueso, así que
     las joyas nunca se deforman ni se desplazan durante las animaciones.
   · Animaciones: AnimationClip reales (idle, walk, run, jump, fall, land, fly, hover, talk, celebrate, react, wave, sit,
     perch, takeoff) generadas muestreando el esqueleto a 30 fps; el juego las mezcla con AnimationMixer (fundidos suaves).
   Orientación: mira hacia +Z, arriba +Y; las patas apoyan en y = -0,30 y la envergadura de las branquias es ~1 m.
   ====================================================================== */

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

// ---------------------------------------------------------------- texturas (dibujadas con canvas)
function lienzo(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const mix = (a, b, t) => { const A = new THREE.Color(a), B = new THREE.Color(b); return '#' + A.lerp(B, clamp(t, 0, 1)).getHexString(); };

// pluma: base morada → centro rosa fucsia → puntas rosa claro, con barbas visibles y borde dentado
function texPluma(cBase, cMid, cTip) {
  const W = 128, H = 256, c = lienzo(W, H), g = c.getContext('2d');
  const N = 30;
  const ancho = (t) => W * 0.47 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(t, 1), 0.72)), 0.9);
  const col = (t) => (t < 0.5 ? mix(cBase, cMid, t / 0.5) : mix(cMid, cTip, (t - 0.5) / 0.5));
  // relleno base (evita huecos entre barbas)
  g.beginPath(); g.moveTo(W / 2, H);
  for (let i = 0; i <= 40; i++) { const t = i / 40; g.lineTo(W / 2 - ancho(t) * 0.82, H - t * H * 0.97); }
  for (let i = 40; i >= 0; i--) { const t = i / 40; g.lineTo(W / 2 + ancho(t) * 0.82, H - t * H * 0.97); }
  g.closePath(); const gr = g.createLinearGradient(0, H, 0, 0); gr.addColorStop(0, cBase); gr.addColorStop(0.5, cMid); gr.addColorStop(1, cTip); g.fillStyle = gr; g.fill();
  g.lineCap = 'round';
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), y = H - t * H * 0.97, w = ancho(Math.min(1, t + 0.05)), dy = H * 0.07;
    for (const s of [-1, 1]) {
      g.strokeStyle = col(t); g.lineWidth = 9; g.beginPath(); g.moveTo(W / 2, y); g.lineTo(W / 2 + s * w, y - dy); g.stroke();
      g.strokeStyle = mix(col(t), '#ffffff', 0.35); g.lineWidth = 2.4; g.beginPath(); g.moveTo(W / 2, y - 2); g.lineTo(W / 2 + s * w * 0.9, y - dy - 2); g.stroke();
    }
  }
  g.strokeStyle = 'rgba(255,235,250,.9)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, H * 0.04); g.stroke();
  return tex(c);
}
// iris de los ojos: violeta oscuro con galaxia y reflejos
function texIris() {
  const S = 128, c = lienzo(S, S), g = c.getContext('2d');
  const r = g.createRadialGradient(S / 2, S * 0.56, 4, S / 2, S / 2, S / 2);
  r.addColorStop(0, '#8a4dff'); r.addColorStop(0.35, '#4a1fb5'); r.addColorStop(0.75, '#1c0a55'); r.addColorStop(1, '#0a0322');
  g.fillStyle = r; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${180 + Math.random() * 70},${120 + Math.random() * 90},255,${0.25 + Math.random() * 0.5})`; g.beginPath(); g.arc(S * (0.25 + Math.random() * 0.5), S * (0.4 + Math.random() * 0.5), 0.8 + Math.random() * 1.6, 0, 7); g.fill(); }
  const rim = g.createRadialGradient(S / 2, S / 2, S * 0.38, S / 2, S / 2, S / 2); rim.addColorStop(0, 'rgba(255,90,220,0)'); rim.addColorStop(1, 'rgba(255,90,220,.65)'); g.fillStyle = rim; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, 7); g.fill();
  return tex(c);
}
function texSuave(rgb) { // disco con borde difuso (mejillas, destellos)
  const S = 64, c = lienzo(S, S), g = c.getContext('2d'), r = g.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  r.addColorStop(0, `rgba(${rgb},.9)`); r.addColorStop(0.6, `rgba(${rgb},.45)`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, S, S); return tex(c);
}

// ---------------------------------------------------------------- materiales
const M = {
  piel: () => new THREE.MeshStandardMaterial({ color: 0xf4cfec, roughness: 0.5, metalness: 0, emissive: 0x9a3a88, emissiveIntensity: 0.34 }),
  cuerpo: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, emissive: 0x9a3a88, emissiveIntensity: 0.3 }),
  oro: () => new THREE.MeshStandardMaterial({ color: 0xf6bc3c, roughness: 0.22, metalness: 0.95, emissive: 0x6a3d00, emissiveIntensity: 0.35 }),
  gemaAzul: () => new THREE.MeshStandardMaterial({ color: 0x3fbcff, roughness: 0.1, metalness: 0.2, emissive: 0x1596ff, emissiveIntensity: 1.1 }),
  gemaCian: () => new THREE.MeshStandardMaterial({ color: 0x69e8ff, roughness: 0.1, metalness: 0.2, emissive: 0x20c8ee, emissiveIntensity: 1.0 }),
  casco: () => new THREE.MeshStandardMaterial({ color: 0xf3efff, roughness: 0.22, metalness: 0.15, emissive: 0x3b2a78, emissiveIntensity: 0.15 }),
  morado: () => new THREE.MeshStandardMaterial({ color: 0x5f35d2, roughness: 0.25, metalness: 0.35, emissive: 0x3a1aa8, emissiveIntensity: 0.45 }),
  rosa: () => new THREE.MeshStandardMaterial({ color: 0xff9ec8, roughness: 0.5, emissive: 0xff5a9a, emissiveIntensity: 0.15 }),
};

// los materiales son únicos por tipo (así las piezas rígidas de un mismo hueso se pueden fundir en una sola malla)
for (const k of Object.keys(M)) { const f = M[k]; let c = null; M[k] = () => (c = c || f()); }

// ---------------------------------------------------------------- construcción
export function crearXochi() {
  const root = new THREE.Group(); root.name = 'xochi';
  const bones = {}; const lista = []; const W = {}; // W: posición de reposo en el mundo del modelo
  const hueso = (name, parent, x, y, z, q) => {
    const b = new THREE.Bone(); b.name = name;
    const wp = V(x, y, z); W[name] = wp;
    if (parent) { const off = wp.clone().sub(W[parent.name]); if (parent.userData.qw) off.applyQuaternion(parent.userData.qw.clone().invert()); b.position.copy(off); if (q) b.quaternion.copy(q); parent.add(b); }
    else { b.position.copy(wp); root.add(b); }
    if (q && !parent) b.quaternion.copy(q);
    bones[name] = b; lista.push(b); return b;
  };
  // hueso con orientación mundial q cuyo padre ya tiene orientación mundial qp (se guarda la relativa)
  const huesoQ = (name, parent, p, qWorld, qParentWorld) => {
    const q = qParentWorld ? qParentWorld.clone().invert().multiply(qWorld) : qWorld.clone();
    const b = hueso(name, parent, p.x, p.y, p.z, q); b.userData.qw = qWorld.clone();
    return b;
  };

  // --- esqueleto principal
  const rootB = hueso('root', null, 0, -0.09, 0);
  const hips = hueso('hips', rootB, 0, -0.09, -0.12);
  const spine = hueso('spine', hips, 0, -0.09, 0.02);
  const chest = hueso('chest', spine, 0, -0.08, 0.15);
  const neck = hueso('neck', chest, 0, -0.04, 0.24);
  const head = hueso('head', neck, 0, 0.05, 0.34);   // centro de la esfera de la cabeza: 0,07 por encima
  const jaw = hueso('jaw', head, 0, 0.03, 0.54);
  const eyeL = hueso('eye_L', head, 0.098, 0.1, 0.51);
  const eyeR = hueso('eye_R', head, -0.098, 0.1, 0.51);
  const anillo = hueso('ring', rootB, 0, -0.03, -0.02);
  // cola (6 segmentos)
  const colaZ = [-0.2, -0.32, -0.44, -0.56, -0.68, -0.78], colaY = [-0.1, -0.1, -0.09, -0.08, -0.07, -0.06];
  let prev = hips; const cola = [];
  colaZ.forEach((z, i) => { prev = hueso('tail' + (i + 1), prev, 0, colaY[i], z); cola.push(prev); });
  // patas: lado L = +x (izquierda del héroe mirando al frente es +x en este modelo)
  const patas = {};
  for (const [s, L] of [[1, 'L'], [-1, 'R']]) {
    const a = hueso('arm_' + L, chest, s * 0.12, -0.14, 0.15);
    const f = hueso('forearm_' + L, a, s * 0.14, -0.22, 0.17);
    const p = hueso('paw_' + L, f, s * 0.14, -0.28, 0.2);
    const l = hueso('leg_' + L, hips, s * 0.13, -0.15, -0.12);
    const sh = hueso('shin_' + L, l, s * 0.15, -0.23, -0.1);
    const ft = hueso('foot_' + L, sh, s * 0.15, -0.29, -0.07);
    patas[L] = { a, f, p, l, sh, ft };
  }

  // --- plumas con piel (branquias y aleta de cola)
  const meshesPiel = [];
  const matPluma = (t) => new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.38, roughness: 0.6, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.35, transparent: false });
  const plumaTex = texPluma('#6a3bdc', '#ff2fb4', '#ffb0ea');
  const plumaTexCola = texPluma('#5a38cf', '#b24cf0', '#ff9be0');
  function pluma(nombre, parent, P, d, nHint, len, wid, textura, cuenco = 0.05) {
    const Y = d.clone().normalize(); const X = new THREE.Vector3().crossVectors(Y, nHint).normalize(); const Z = new THREE.Vector3().crossVectors(X, Y).normalize();
    const mat4 = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(P);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    const qp = parent.userData.qw || new THREE.Quaternion();
    // cadena de 3 huesos a lo largo de la pluma
    const ys = [0, len * 0.36, len * 0.7]; const cad = []; let pa = parent;
    ys.forEach((y, i) => {
      const pw = P.clone().addScaledVector(Y, y);
      const b = huesoQ(`${nombre}_${i}`, pa, pw, q, i === 0 ? parentWorldQ(parent) : q);
      cad.push(b); pa = b;
    });
    // malla
    const seg = 8, g = new THREE.PlaneGeometry(wid, len, 4, seg); g.translate(0, len / 2, 0);
    const pos = g.attributes.position, n = pos.count; const idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
    const v = V(0, 0, 0), baseIdx = lista.indexOf(cad[0]);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, (x / (wid / 2)) ** 2 * cuenco * len * 0.5);
      let i0, i1, w1;
      if (y <= ys[1]) { i0 = 0; i1 = 1; w1 = y / ys[1]; } else if (y <= ys[2]) { i0 = 1; i1 = 2; w1 = (y - ys[1]) / (ys[2] - ys[1]); } else { i0 = 2; i1 = 2; w1 = 0; }
      w1 = w1 * w1 * (3 - 2 * w1);
      idx[i * 4] = baseIdx + i0; idx[i * 4 + 1] = baseIdx + i1; wt[i * 4] = 1 - w1; wt[i * 4 + 1] = w1;
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
    g.applyMatrix4(mat4); g.computeVertexNormals();
    const m = new THREE.SkinnedMesh(g, matPluma(textura)); m.name = nombre + '_malla'; m.frustumCulled = false; meshesPiel.push(m); root.add(m);
    return cad;
  }
  function parentWorldQ(b) { return b.userData.qw || new THREE.Quaternion(); }
  // branquias: 3 por lado, abanico en el plano frontal
  const gillCfg = [
    { id: 1, ang: 62, len: 0.32, wid: 0.2, dy: 0.06 }, { id: 2, ang: 14, len: 0.4, wid: 0.22, dy: 0.02 }, { id: 3, ang: -34, len: 0.32, wid: 0.19, dy: -0.03 },
  ];
  const gills = {};
  for (const [s, L] of [[1, 'L'], [-1, 'R']]) {
    for (const c of gillCfg) {
      const a = (c.ang * Math.PI) / 180;
      const d = V(s * Math.cos(a), Math.sin(a), -0.2);
      const P = V(s * 0.185, 0.125 + c.dy, 0.305);
      gills[`${L}${c.id}`] = pluma(`gill_${L}${c.id}`, head, P, d, V(s * 0.22, 0, 1), c.len, c.wid, plumaTex, 0.07);
    }
  }
  // aleta de cola: 3 plumas en abanico vertical
  const fin = [];
  [[36, 0.52, 0.3], [0, 0.66, 0.36], [-36, 0.52, 0.3]].forEach(([ang, len, wid], i) => {
    const a = (ang * Math.PI) / 180, d = V(0, Math.sin(a), -Math.cos(a));
    fin.push(pluma('fin' + (i + 1), cola[4], V(0, -0.07, -0.68), d, V(1, 0, 0), len, wid, plumaTexCola, 0.05));
  });

  // --- cuerpo y cola: tubo con piel
  {
    const ctrl = [ // z, y, radio
      [0.31, -0.0, 0.095], [0.24, -0.04, 0.11], [0.15, -0.08, 0.135], [0.02, -0.09, 0.145], [-0.12, -0.09, 0.13], [-0.2, -0.1, 0.105],
      [-0.32, -0.1, 0.078], [-0.44, -0.09, 0.058], [-0.56, -0.08, 0.044], [-0.68, -0.07, 0.034], [-0.78, -0.06, 0.02],
    ];
    const at = (z, k) => { for (let i = 0; i < ctrl.length - 1; i++) { const a = ctrl[i], b = ctrl[i + 1]; if (z <= a[0] && z >= b[0]) { const t = (a[0] - z) / (a[0] - b[0]); const s = t * t * (3 - 2 * t); return lerp(a[k], b[k], lerp(t, s, 0.5)); } } return ctrl[ctrl.length - 1][k]; };
    const NR = 60, NA = 18; const pos = [], col = [], si = [], sw = [], ind = [];
    const sk = ['neck', 'chest', 'spine', 'hips', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'];
    const skZ = sk.map((n) => W[n].z);
    const piel = new THREE.Color(0xeac3ee), vientre = new THREE.Color(0xfbe0f2), morado = new THREE.Color(0x9468e0), tmp = new THREE.Color();
    for (let j = 0; j <= NR; j++) {
      const z = lerp(0.31, -0.79, j / NR), y0 = at(z, 1), r = at(z, 2);
      for (let k = 0; k < NA; k++) {
        const a = (k / NA) * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a);
        pos.push(ca * r, y0 + sa * r * (sa > 0 ? 0.96 : 0.84), z);
        const top = clamp(sa * 0.5 + 0.5, 0, 1); tmp.copy(vientre).lerp(piel, top); tmp.lerp(morado, clamp((-0.12 - z) / 0.6, 0, 1) * 0.85); col.push(tmp.r, tmp.g, tmp.b);
        // pesos entre los dos huesos que rodean la z
        let b0 = 0; while (b0 < sk.length - 2 && z < skZ[b0 + 1]) b0++;
        const t = clamp((skZ[b0] - z) / (skZ[b0] - skZ[b0 + 1]), 0, 1), s = t * t * (3 - 2 * t);
        si.push(lista.indexOf(bones[sk[b0]]), lista.indexOf(bones[sk[b0 + 1]]), 0, 0); sw.push(1 - s, s, 0, 0);
      }
    }
    for (let j = 0; j < NR; j++) for (let k = 0; k < NA; k++) {
      const a = j * NA + k, b = j * NA + (k + 1) % NA, c = (j + 1) * NA + k, d = (j + 1) * NA + (k + 1) % NA; ind.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(ind); g.computeVertexNormals();
    const m = new THREE.SkinnedMesh(g, M.cuerpo()); m.name = 'cuerpo'; m.frustumCulled = false; meshesPiel.push(m); root.add(m);
    // placas moradas del lomo (rígidas, sobre cada hueso)
    [[chest, 0.12], [spine, 0.04], [spine, -0.04], [hips, -0.1], [hips, -0.17]].forEach(([b, z], i) => {
      const y = at(z, 1) + at(z, 2) * 0.96 - 0.005, p = new THREE.Mesh(new THREE.ConeGeometry(0.04 - i * 0.004, 0.075, 4), M.morado());
      p.scale.set(0.45, 1, 1); p.position.set(0, y, z).sub(W[b.name]); p.rotation.x = -0.35; b.add(p);
    });
  }

  // --- patas rígidas con brazaletes
  const sPiel = M.piel(), sRosa = M.rosa(), sOro = M.oro(), sCian = M.gemaCian();
  const cap = (b, A, B, r, mat) => {
    const dir = B.clone().sub(A), L = dir.length(), g = new THREE.CapsuleGeometry(r, Math.max(0.001, L), 5, 10), m = new THREE.Mesh(g, mat);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize()); m.position.copy(A).add(B).multiplyScalar(0.5).sub(W[b.name]); b.add(m); return m;
  };
  const junta = (b, P, r, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat); m.position.copy(P).sub(W[b.name]); b.add(m); return m; };
  for (const [s, L] of [[1, 'L'], [-1, 'R']]) {
    const { a, f, p, l, sh, ft } = patas[L];
    const pasos = [[a, f, p, 0.052, 0.046], [l, sh, ft, 0.058, 0.05]];
    pasos.forEach(([u, lo, pa, r1, r2], q) => {
      cap(u, W[u.name], W[lo.name], r1, sPiel); junta(u, W[u.name], r1 * 1.05, sPiel);
      cap(lo, W[lo.name], W[pa.name], r2, sPiel); junta(lo, W[lo.name], r2 * 1.05, sPiel);
      // zarpa: elipsoide con 3 almohadillas rosas
      const z = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), sPiel); z.scale.set(1, 0.62, 1.35); z.position.copy(W[pa.name]).add(V(0, -0.012, 0.025)).sub(W[pa.name]); pa.add(z);
      for (let i = -1; i <= 1; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), sRosa); d.position.set(i * 0.034 - s * 0.0, -0.03, 0.075 - Math.abs(i) * 0.012); pa.add(d); }
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), sRosa); pad.scale.set(1.2, 0.5, 1); pad.position.set(0, -0.034, 0.02); pa.add(pad);
      // brazalete de oro con gema cian, sobre el antebrazo / la espinilla
      const c = W[lo.name].clone().lerp(W[pa.name], 0.55), dirv = W[pa.name].clone().sub(W[lo.name]).normalize();
      const br = new THREE.Mesh(new THREE.TorusGeometry(r2 + 0.012, 0.013, 8, 22), sOro); br.quaternion.setFromUnitVectors(V(0, 0, 1), dirv); br.position.copy(c).sub(W[lo.name]); lo.add(br);
      const br2 = br.clone(); br2.scale.setScalar(0.92); br2.position.add(dirv.clone().multiplyScalar(0.022)); lo.add(br2);
      const gm = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), sCian); gm.scale.set(0.7, 1.15, 0.7); gm.position.copy(c).add(V(s * (r2 + 0.026), 0.004, 0)).sub(W[lo.name]); lo.add(gm);
      const mar = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.005, 6, 12), sOro); mar.position.copy(gm.position); mar.rotation.y = Math.PI / 2; lo.add(mar);
    });
  }

  // --- cabeza
  const cx = W.head.clone().add(V(0, 0.07, 0)); // centro de la esfera de la cabeza
  const rel = (P) => P.clone().sub(W.head);
  const cab = new THREE.Mesh(new THREE.SphereGeometry(0.21, 40, 28), M.piel()); cab.scale.set(1.06, 0.93, 1); cab.position.copy(rel(cx)); head.add(cab);
  // casco blanco con diamante y bandas moradas
  const casco = new THREE.Mesh(new THREE.SphereGeometry(0.228, 40, 22, 0, Math.PI * 2, 0, 1.2), M.casco()); casco.scale.set(1.07, 0.95, 1.02); casco.position.copy(rel(cx)); casco.rotation.x = -0.02; head.add(casco);
  const polar = (th, ph, r, sc = [1.07, 0.95, 1.02]) => V(r * Math.sin(th) * Math.sin(ph) * sc[0], r * Math.cos(th) * sc[1], r * Math.sin(th) * Math.cos(ph) * sc[2]); // th desde arriba, ph desde +z
  const surf = (th, ph, r = 0.232) => polar(th, ph, r).add(cx);
  const alinea = (m, P, dirv) => { m.position.copy(rel(P)); m.quaternion.setFromUnitVectors(V(0, 0, 1), dirv.clone().normalize()); head.add(m); return m; };
  // diamante frontal
  { const sh = new THREE.Shape(); sh.moveTo(0, 0.05); sh.lineTo(0.034, 0); sh.lineTo(0, -0.05); sh.lineTo(-0.034, 0); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }); const m = new THREE.Mesh(g, M.morado());
    const P = surf(0.62, 0, 0.226); alinea(m, P, P.clone().sub(cx).multiply(V(1, 1.4, 1))); m.rotateZ(0); }
  // bandas moradas del casco (arcos)
  for (const s of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(surf(0.55 + t * 0.62, s * (0.55 + t * 0.12), 0.231).sub(cx)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.011, 6), M.morado()); m.position.copy(rel(cx)); head.add(m);
  }
  { const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(polar(0.18 + t * 0.9, Math.PI * (t < 0.5 ? 0 : 0) + (t > 0.62 ? Math.PI : 0), 0.231).setX(0)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.008, 6), M.morado()); m.position.copy(rel(cx)); head.add(m); }
  // orejeras (auriculares) moradas con brillo
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.copy(rel(cx.clone().add(V(s * 0.215, -0.005, 0.0)))); g.rotation.z = Math.PI / 2;
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 28), M.morado()); g.add(a);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.056, 24), new THREE.MeshStandardMaterial({ color: 0xcdbaff, emissive: 0x9a7bff, emissiveIntensity: 0.9, roughness: 0.2 })); g.add(b);
    const c = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.008, 8, 28), sOro); c.rotation.x = Math.PI / 2; c.position.y = s * 0.027; g.add(c);
    head.add(g);
    // banda que une la orejera con el casco
    const pts = [V(s * 0.215, 0.03, 0.0), V(s * 0.2, 0.1, 0.0), V(s * 0.14, 0.18, 0.0)].map((p) => p.add(cx).sub(W.head));
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.012, 6), M.morado()); head.add(t);
  }
  // ojos grandes
  const irisT = texIris(), mejT = texSuave('255,140,190'), bri = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const [s, eb] of [[1, eyeL], [-1, eyeR]]) {
    const g = new THREE.Group(); const Pw = W[eb.name], n = Pw.clone().sub(cx).setX(Pw.x - cx.x).normalize();
    const bola = new THREE.Mesh(new THREE.SphereGeometry(0.074, 24, 18), new THREE.MeshStandardMaterial({ color: 0x3a1a96, roughness: 0.08, metalness: 0.3 })); g.add(bola);
    const ir = new THREE.Mesh(new THREE.CircleGeometry(0.066, 28), new THREE.MeshBasicMaterial({ map: irisT, transparent: true })); ir.position.z = 0.0725; g.add(ir);
    const r1 = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 10, 8), bri); r1.position.set(-0.023, 0.03, 0.078); g.add(r1);
    const r2 = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), bri); r2.position.set(0.026, -0.028, 0.076); g.add(r2);
    // pestañas
    const pes = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.004, 5, 20, Math.PI * 0.8), new THREE.MeshBasicMaterial({ color: 0x1a0a40 })); pes.rotation.z = Math.PI * 0.1; pes.position.z = 0.003; g.add(pes);
    g.quaternion.setFromUnitVectors(V(0, 0, 1), n); eb.add(g);
    // mejilla rosa debajo del ojo
    const mej = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.085), new THREE.MeshBasicMaterial({ map: mejT, transparent: true, depthWrite: false }));
    const Pm = cx.clone().add(V(s * 0.125, -0.045, 0.155)); mej.position.copy(rel(Pm)); mej.quaternion.setFromUnitVectors(V(0, 0, 1), Pm.clone().sub(cx).normalize()); head.add(mej);
  }
  // nariz y boca sonriente (la mandíbula es un hueso: al hablar se abre)
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 5), new THREE.MeshBasicMaterial({ color: 0xb98ac0 })); m.position.copy(rel(cx.clone().add(V(s * 0.016, -0.012, 0.215)))); head.add(m); }
  {
    const sh = new THREE.Shape(); sh.moveTo(-0.062, 0.0); sh.quadraticCurveTo(0, 0.012, 0.062, 0.0); sh.quadraticCurveTo(0.05, -0.062, 0, -0.064); sh.quadraticCurveTo(-0.05, -0.062, -0.062, 0.0);
    const boca = new THREE.Mesh(new THREE.ShapeGeometry(sh, 12), new THREE.MeshBasicMaterial({ color: 0x8a1c50, side: THREE.DoubleSide })); jaw.add(boca);
    const sl = new THREE.Shape(); sl.absellipse(0, -0.046, 0.035, 0.019, 0, Math.PI * 2);
    const len = new THREE.Mesh(new THREE.ShapeGeometry(sl, 14), new THREE.MeshBasicMaterial({ color: 0xff7aa6 })); len.position.z = 0.0008; jaw.add(len);
    const labio = new THREE.Mesh(new THREE.TorusGeometry(0.063, 0.0045, 5, 24, Math.PI), new THREE.MeshBasicMaterial({ color: 0xc86a98 })); labio.rotation.z = Math.PI; labio.scale.set(1, 1.0, 1); labio.position.y = -0.0; labio.position.z = 0.001; jaw.add(labio);
    jaw.userData.boca = boca;
    // la boca está sobre la superficie frontal de la cabeza: se coloca y orienta en el hueso de la mandíbula
    const Pb = cx.clone().add(V(0, -0.052, 0.198)); jaw.position.copy(Pb).sub(W.head); W.jaw.copy(Pb);
    jaw.quaternion.setFromUnitVectors(V(0, 0, 1), Pb.clone().sub(cx).multiply(V(0.5, 1, 1)).normalize()); jaw.userData.q0 = jaw.quaternion.clone();
  }

  // --- collar de oro con gema azul central (pegado al cuello/pecho)
  {
    const g = new THREE.Group(); const C = V(0, -0.045, 0.285);
    const t1 = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.021, 10, 44), sOro), t2 = new THREE.Mesh(new THREE.TorusGeometry(0.113, 0.011, 8, 44), sOro);
    t2.position.z = 0.012; g.add(t1, t2);
    for (let i = 0; i < 11; i++) { const a = Math.PI * (1.12 + i * 0.076), e = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0045, 5, 10), sOro); e.position.set(Math.cos(a) * 0.125, Math.sin(a) * 0.125, 0.014); e.rotation.z = a; g.add(e); }
    // colgante en rombo con gema azul, colgado de la parte baja del collar
    const sh = new THREE.Shape(); sh.moveTo(0, 0.062); sh.lineTo(0.05, 0); sh.lineTo(0, -0.062); sh.lineTo(-0.05, 0); sh.closePath();
    const marco = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), sOro);
    const gema = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), M.gemaAzul()); gema.scale.set(0.82, 1.2, 0.5); gema.position.z = 0.016;
    const col = new THREE.Group(); col.add(marco, gema); col.position.set(0, -0.148, 0.022); g.add(col);
    g.position.copy(C).sub(W.neck); g.rotation.x = -0.45; neck.add(g);
  }

  // --- anillo mágico (dos aros aditivos que giran; no recibe luz ni toca nada)
  const aros = [];
  { const a = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.007, 6, 80), new THREE.MeshBasicMaterial({ color: 0xd48cff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const b = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.005, 6, 80), new THREE.MeshBasicMaterial({ color: 0xff9be8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const c = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.022, 6, 80), new THREE.MeshBasicMaterial({ color: 0xb36bff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    for (const m of [a, b, c]) { m.rotation.x = Math.PI / 2; m.renderOrder = 7; anillo.add(m); aros.push(m); }
    b.rotation.x = Math.PI / 2 + 0.14; b.rotation.y = 0.1; }

  // --- esqueleto y enlace de las mallas con piel
  // el juego ilumina fuerte: se oscurece un poco la piel y el casco para que no se quemen a blanco y se vea el color
  root.updateMatrixWorld(true);
  fundirRigidas(lista, aros);
  const vistos = new Set();
  root.traverse((o) => { const m = o.material; if (!m || m.envMapIntensity === undefined || vistos.has(m)) return; vistos.add(m); m.envMapIntensity = 0.4; if (!m.map && m.metalness < 0.9 && (m.emissiveIntensity || 0) < 0.9) m.color.multiplyScalar(0.7); }); // menos reflejo del cielo: se mantiene el color
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(lista);
  for (const m of meshesPiel) m.bind(skeleton, new THREE.Matrix4());
  // guarda la pose de reposo de cada hueso (las animaciones se calculan respecto a ella)
  for (const b of lista) b.userData.rest = { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() };

  const modelo = { root, bones, lista, skeleton, aros, eyeL, eyeR, jaw, cabeza: head };
  modelo.clips = crearClips(modelo);
  return modelo;
}

// Une las piezas rígidas (joyas, ojos, patas, casco…) de cada hueso en una malla por material: pasa de ~110 a ~25 dibujos
// sin cambiar nada de lo que se ve ni de cómo se mueve (siguen colgando de su hueso).
function fundirRigidas(lista, excluir) {
  const inv = new THREE.Matrix4();
  for (const bone of lista) {
    const piezas = [];
    const rec = (o) => { for (const c of o.children) { if (c.isBone) continue; if (c.isMesh && !c.isSkinnedMesh && !excluir.includes(c)) piezas.push(c); rec(c); } };
    rec(bone);
    if (piezas.length < 2) continue;
    inv.copy(bone.matrixWorld).invert();
    const grupos = new Map();
    for (const p of piezas) {
      let g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, p.matrixWorld));
      (grupos.get(p.material) || grupos.set(p.material, []).get(p.material)).push(g);
    }
    for (const p of piezas) { p.parent.remove(p); p.geometry.dispose(); }
    // grupos vacíos (p. ej. el Group de un ojo) se quedan inofensivos
    for (const [mat, gs] of grupos) { const m = new THREE.Mesh(mergeGeometries(gs, false), mat); m.name = bone.name + '_piezas'; bone.add(m); gs.forEach((g) => g.dispose()); }
  }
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
  const branquias = (t, amp, vel, abre = 0) => {
    for (const L of ['L', 'R']) { const s = L === 'L' ? 1 : -1;
      for (let k = 1; k <= 3; k++) for (let i = 0; i < 3; i++) {
        const ph = t * vel - i * 0.7 - k * 0.9 + (L === 'R' ? 0.6 : 0);
        rot(`gill_${L}${k}_${i}`, sin(ph) * amp * (0.5 + i * 0.35), 0, (sin(ph * 0.7 + 1) * 0.5 * amp + abre * (k === 1 ? 1 : k === 2 ? 0.6 : -0.6)) * (i === 0 ? 1 : 0.4) * s);
      } }
    for (let k = 1; k <= 3; k++) for (let i = 0; i < 3; i++) { const ph = t * vel * 0.8 - i * 0.8 - k * 0.7; rot(`fin${k}_${i}`, 0, 0, sin(ph) * amp * 0.6 * (0.5 + i * 0.4)); }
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
    mov('root', 0, b * 0.05, 0); rot('root', 0, sin(t * w * 0.5) * 0.4, 0); esc('root', 1 - b * 0.03, 1 + b * 0.06, 1 - b * 0.03);
    for (const L of ['L', 'R']) { pata(L, true, -2.4 + s * 0.4, 0.4); pata(L, false, 0.4 - b * 0.4, 0.5); }
    branquias(t, 0.4, w * 3, 0.8); cola(t, 0.5, w * 3, 0.5, 1); rot('head', -0.15 + s * 0.08, 0, s * 0.1); rot('ring', 0, t * w * 5, 0);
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
