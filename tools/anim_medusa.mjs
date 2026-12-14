// Animaciones de MEDUSA H4.2 (cola desenrollada y manos libres, tools/medusa_serpiente.mjs): la cola serpentea apoyada en el
// suelo con una onda que sube desde la punta; brazos independientes, manos que se abren y arañan, cintas que se mecen.
// El hueso raíz (pelvis) no se inclina nunca: la cola cuelga de él y atravesaría el suelo. Uso: node anim_medusa.mjs ENTRADA SALIDA
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [, , input, output] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const root = doc.getRoot(), buffer = root.listBuffers()[0];
const bones = {};
for (const n of root.listNodes()) bones[n.getName()] = n;
const FPS = 30, TAU = Math.PI * 2, S = Math.sin, C = Math.cos;
const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const NT = 16;

const quat = (x = 0, y = 0, z = 0) => {
  const c1 = C(x / 2), c2 = C(y / 2), c3 = C(z / 2), s1 = S(x / 2), s2 = S(y / 2), s3 = S(z / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
};
// los dedos se doblan alrededor de su propio eje (perpendicular al dedo y a la palma)
const nor = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const AXIS = {};
for (const s of ['L', 'R']) {
  const d = nor(bones[`dedos_${s}_1`].getTranslation()), up = [0, 1, 0.25], k = up[0] * d[0] + up[1] * d[1] + up[2] * d[2], n = nor(up.map((v, i) => v - d[i] * k));
  AXIS[s] = nor([d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]]);
}
const around = (axis, a) => [...axis.map((v) => v * S(a / 2)), C(a / 2)];

function makeClip(name, duration, pose) {
  const frames = Math.round(duration * FPS);
  const times = new Float32Array(frames + 1), rot = {}, pos = new Float32Array((frames + 1) * 3);
  const base = bones.root.getTranslation();
  for (let f = 0; f <= frames; f++) {
    const p = pose(f / frames);
    times[f] = f / FPS;
    const q = {};
    for (const [b, e] of Object.entries(p.bones)) q[b] = quat(e[0], e[1], e[2]);
    for (const s of ['L', 'R']) { const c = p.curl?.[s] ?? 0.15; q[`dedos_${s}_1`] = around(AXIS[s], c); q[`dedos_${s}_2`] = around(AXIS[s], c * 1.2); q[`pulgar_${s}`] = around(AXIS[s], c * 0.6); }
    for (const [b, v] of Object.entries(q)) {
      if (!bones[b]) throw new Error('falta el hueso ' + b);
      (rot[b] = rot[b] || new Float32Array((frames + 1) * 4)).set(v, f * 4);
    }
    pos.set([base[0], base[1] + (p.dy || 0), base[2] + (p.dz || 0)], f * 3);
  }
  const anim = doc.createAnimation(name);
  const inp = doc.createAccessor(name + '_t').setArray(times).setType('SCALAR').setBuffer(buffer);
  const track = (node, path, arr, type) => {
    const out = doc.createAccessor(`${name}_${node.getName()}_${path}`).setArray(arr).setType(type).setBuffer(buffer);
    const smp = doc.createAnimationSampler().setInput(inp).setOutput(out).setInterpolation('LINEAR');
    anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(smp));
  };
  for (const [b, arr] of Object.entries(rot)) track(bones[b], 'rotation', arr, 'VEC4');
  track(bones.root, 'translation', pos, 'VEC3');
}

// COLA: la onda viaja de la punta hacia la pelvis (la fase crece hacia la punta) y sólo gira en el plano del suelo
function tail(a, amp, bend = 0) {
  const o = {};
  for (let k = 1; k <= NT; k++) {
    const u = Math.max(0, (k - 4) / (NT - 4));
    o[`tail_${k}`] = [0, k < 4 ? 0 : (S(a + k * 0.52) * (0.04 + 0.11 * u) * amp + bend * u * 0.16), 0];
  }
  return o;
}
function ribbons(a, sway, trail = 0) {
  const o = {};
  for (const [s, k] of [['L', 1], ['R', -1]]) for (let i = 1; i <= 4; i++) o[`cinta_${s}_${i}`] = [trail * (0.4 + i * 0.15) + S(a - i * 0.8 + (k > 0 ? 0 : 1.7)) * sway * 0.5, 0, k * (S(a - i * 0.9 + (k > 0 ? 0.5 : 2.4)) * sway)];
  return o;
}
// BRAZOS: lift sube el brazo, fwd lo lleva al frente, bend flexiona el codo, inn lo cruza hacia el centro
function arm(s, { lift = 0, fwd = 0, bend = 0, elbow = 0, inn = 0, wrist = 0, twist = 0 } = {}) {
  const k = s === 'L' ? 1 : -1;
  return { [`upper_arm_${s}`]: [-fwd, -k * inn * 0.6, k * lift], [`forearm_${s}`]: [-bend, -k * inn, k * elbow], [`hand_${s}`]: [-wrist, k * twist, 0] };
}
// postura natural: codos abajo y manos relajadas (el modelo los trae levantados sosteniendo los orbes)
const REST = { lift: -0.3, elbow: -0.42, inn: 0.1, wrist: 0.15 };
const arms = (l = {}, r = {}) => ({ ...arm('L', { ...REST, ...l }), ...arm('R', { ...REST, ...r }) });
const torso = (x = 0, y = 0, z = 0, hx = 0, hy = 0) => ({ spine: [x * 0.4, y * 0.4, z * 0.4], chest: [x * 0.6, y * 0.6, z * 0.6], neck: [hx * 0.5, hy * 0.5, 0], head: [hx * 0.5, hy * 0.5, 0] });

makeClip('idle', 3.4, (t) => {
  const a = t * TAU;
  return { dy: S(a) * 0.003, curl: { L: 0.2 + S(a) * 0.12, R: 0.2 + S(a * 2 + 1.4) * 0.14 }, bones: {
    ...tail(a, 0.45), ...ribbons(a, 0.07), ...torso(S(a) * 0.02, S(a) * 0.06, S(a + 1) * 0.02, S(a * 2) * 0.03, S(a + 0.8) * 0.14),
    ...arms({ lift: -0.3 + S(a) * 0.09, fwd: S(a + 0.6) * 0.1, elbow: -0.42 + S(a + 1.2) * 0.14, twist: S(a) * 0.2 }, { lift: -0.33 + S(a + 2.1) * 0.08, fwd: S(a * 2 + 2) * 0.07, elbow: -0.38 + S(a + 3.4) * 0.16, twist: S(a + 2) * 0.22 }) } };
});
// deslizamiento: el torso va erguido y los brazos se balancean a contrapié
for (const [name, dur, amp, lean, swing, trail] of [['walk', 1.6, 1, 0.05, 0.28, 0.14], ['run', 1.05, 1.25, 0.12, 0.45, 0.3], ['charge', 0.75, 1.3, 0.24, 0.12, 0.45]]) {
  makeClip(name, dur, (t) => {
    const a = t * TAU, back = name === 'charge' ? -0.55 : 0;
    return { dy: S(a * 2) * 0.003, curl: { L: name === 'charge' ? 0.6 : 0.22 + S(a) * 0.1, R: name === 'charge' ? 0.6 : 0.22 - S(a) * 0.1 }, bones: {
      ...tail(a, amp), ...ribbons(a, 0.09, trail), ...torso(lean, S(a) * 0.09, 0, -lean * 0.6, -S(a) * 0.07),
      ...arms({ fwd: back + S(a) * swing, bend: 0.18 + Math.max(0, S(a)) * swing * 0.8, lift: -0.3 + S(a + 1) * 0.06 }, { fwd: back - S(a) * swing, bend: 0.18 + Math.max(0, -S(a)) * swing * 0.8, lift: -0.3 - S(a + 1) * 0.06 }) } };
  });
}
for (const [name, dir] of [['turn_l', 1], ['turn_r', -1]]) {
  makeClip(name, 0.9, (t) => {
    const a = t * TAU;
    return { curl: { L: 0.25, R: 0.25 }, bones: { ...tail(a, 0.6, -dir), ...ribbons(a, 0.12, 0.08), ...torso(0.03, 0.3 * dir, -0.05 * dir, 0, 0.32 * dir),
      ...arms({ lift: -0.3 + (dir > 0 ? 0.3 : -0.05), fwd: S(a) * 0.15 }, { lift: -0.3 + (dir < 0 ? 0.3 : -0.05), fwd: -S(a) * 0.15 }) } };
  });
}
// ATAQUE: alza las garras, araña con la derecha y remata con la izquierda
makeClip('attack', 1.25, (t) => {
  const up = sm(0, 0.32, t) * (1 - sm(0.34, 0.46, t)), r = sm(0.34, 0.46, t) * (1 - sm(0.6, 0.95, t)), upL = sm(0.05, 0.36, t) * (1 - sm(0.5, 0.62, t)), l = sm(0.5, 0.62, t) * (1 - sm(0.74, 1, t));
  return { dz: 0.02 * (r + l), curl: { L: 0.1 + 0.9 * l, R: 0.1 + 0.9 * r }, bones: { ...tail(t * TAU, 0.35), ...ribbons(t * TAU, 0.14, 0.2 * (r + l)),
    ...torso(-0.14 * up + 0.26 * (r + l) * 0.8, -0.3 * up + 0.38 * r - 0.34 * l, 0, -0.1 * up, 0.2 * up - 0.18 * r + 0.16 * l),
    ...arms({ lift: -0.3 + 0.95 * upL + 0.15 * l, elbow: -0.42 + 0.5 * upL, fwd: -0.3 * upL + 1.05 * l, inn: 0.1 + 0.55 * l, bend: 0.5 * upL + 0.2 * l },
      { lift: -0.3 + 1.0 * up + 0.15 * r, elbow: -0.42 + 0.55 * up, fwd: -0.3 * up + 1.1 * r, inn: 0.1 + 0.6 * r, bend: 0.55 * up + 0.2 * r }) } };
});
makeClip('hit', 0.5, (t) => {
  const k = S(Math.min(1, t * 1.5) * Math.PI) * (1 - sm(0.65, 1, t));
  return { dz: -0.02 * k, curl: { L: 0.2 + 0.5 * k, R: 0.2 + 0.4 * k }, bones: { ...tail(t * TAU, 0.3), ...ribbons(t * TAU, 0.2 * k, -0.2 * k), ...torso(-0.22 * k, 0.12 * k, 0.07 * k, -0.2 * k, 0.15 * k),
    ...arms({ lift: -0.3 + 0.45 * k, fwd: 0.25 * k, bend: 0.5 * k }, { lift: -0.3 + 0.3 * k, fwd: 0.4 * k, bend: 0.6 * k }) } };
});
makeClip('guard', 1.4, (t) => {
  const a = t * TAU;
  return { curl: { L: 0.75, R: 0.75 }, bones: { ...tail(a, 0.3), ...ribbons(a, 0.05), ...torso(0.14 + S(a) * 0.015, 0, 0, 0.12, 0),
    ...arms({ lift: -0.1, fwd: 0.7, inn: 0.75, bend: 0.75, elbow: -0.1 }, { lift: -0.05, fwd: 0.62, inn: 0.7, bend: 0.85, elbow: -0.1 }) } };
});
makeClip('stagger', 1.3, (t) => {
  const k = sm(0, 0.12, t) * (1 - sm(0.55, 1, t)), w = S(t * TAU * 2.2) * (1 - sm(0.2, 0.9, t));
  return { dz: -0.04 * k, curl: { L: 0.1, R: 0.1 }, bones: { ...tail(t * TAU * 2, 0.5), ...ribbons(t * TAU * 2, 0.22 * k, -0.25 * k), ...torso(-0.3 * k, 0.2 * w, 0.16 * w, -0.25 * k, 0.2 * w),
    ...arms({ lift: -0.3 + 0.7 * k, fwd: -0.2 * k + 0.2 * w }, { lift: -0.3 + 0.55 * k, fwd: 0.3 * k - 0.2 * w }) } };
});
makeClip('death', 1.8, (t) => {
  const f = sm(0.2, 0.9, t), s = sm(0, 0.2, t) * (1 - sm(0.2, 0.45, t));
  return { curl: { L: 0.45 * f, R: 0.35 * f }, bones: { ...tail(t * TAU, 0.7 * (1 - f), 0.6 * f), ...ribbons(t * TAU, 0.1 * (1 - f)), ...torso(-0.25 * s + 0.95 * f, 0.2 * f, 0.3 * f, -0.3 * s + 0.55 * f, 0.25 * f),
    ...arms({ lift: -0.3 - 0.45 * f + 0.6 * s, fwd: 0.5 * f, bend: 0.1 * f, elbow: -0.42 - 0.2 * f }, { lift: -0.3 - 0.5 * f + 0.45 * s, fwd: 0.35 * f, elbow: -0.42 - 0.15 * f }) } };
});
makeClip('cele', 1.8, (t) => {
  const a = t * TAU, k = 0.85 + 0.15 * S(a * 2);
  return { curl: { L: 0.3 + 0.25 * S(a * 3), R: 0.3 + 0.25 * S(a * 3 + 2) }, bones: { ...tail(a, 0.8), ...ribbons(a, 0.14), ...torso(-0.14 * k, S(a) * 0.1, 0, -0.28 * k, S(a) * 0.12),
    ...arms({ lift: -0.3 + 1.0 * k + S(a) * 0.1, elbow: -0.1, fwd: 0.15 }, { lift: -0.3 + 0.85 * k + S(a + 2) * 0.12, elbow: -0.15, fwd: 0.3 }) } };
});

await io.write(output, doc);
console.log('animaciones:', root.listAnimations().map((x) => x.getName()).join(', '));
