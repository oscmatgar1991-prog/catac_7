// Animaciones del KRAKEN OFICIAL (bípedo alado con tentáculos) y del GRIFO (cuadrúpedo alado).
// Mismo convenio que tools/make_boss_anims.mjs: huesos sin rotación de reposo, mira a +Z, izquierda = +X.
//   giro X+ : inclina hacia delante (columna) / echa atrás una pata
//   giro Z+ : sube el ala izquierda (la derecha usa Z−)
//   giro Y+ : lleva hacia atrás el ala izquierda
// DRAGÓN (Long): usa las poses del Grifo sin alas; no anda, nada por el aire (idle/walk/run de vuelo ondulante).
// Uso: node make_jefes_h40_anims.mjs ENTRADA.glb SALIDA.glb kraken|grifo|dragon
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [, , input, output, kind] = process.argv;
const D = kind === 'dragon';
const G = kind === 'grifo' || D;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const root = doc.getRoot();
const buffer = root.listBuffers()[0];
const bones = {};
for (const n of root.listNodes()) bones[n.getName()] = n;
const FPS = 30, TAU = Math.PI * 2, S = Math.sin, C = Math.cos;
const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

function quat(x, y, z) {
  const c1 = C(x / 2), c2 = C(y / 2), c3 = C(z / 2), s1 = S(x / 2), s2 = S(y / 2), s3 = S(z / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
}
// Todos los clips llevan pista para TODOS los huesos: así las transiciones (fundidos) no dejan poses a medias.
const NAMES = Object.keys(bones).filter((n) => /^(root|spine|chest|neck|head$|clavicle|upper_arm|forearm|hand_[LR]$|thigh|shin|foot|toe_[LR]$|wing_[LR]_\d|tail(_[lr])?_\d|barba[LR]?_\d)/.test(n));
function makeClip(name, duration, pose) {
  const frames = Math.round(duration * FPS);
  const times = new Float32Array(frames + 1), rot = {}, rootPos = new Float32Array((frames + 1) * 3);
  const base = bones.root.getTranslation();
  for (const b of NAMES) rot[b] = new Float32Array((frames + 1) * 4);
  for (let f = 0; f <= frames; f++) {
    const t = f / frames;
    times[f] = f / FPS;
    const p = pose(t);
    for (const b of NAMES) { const e = p.bones[b] || [0, 0, 0]; rot[b].set(quat(e[0] || 0, e[1] || 0, e[2] || 0), f * 4); }
    rootPos.set([base[0] + (p.dx || 0), base[1] + (p.dy || 0), base[2] + (p.dz || 0)], f * 3);
  }
  const anim = doc.createAnimation(name);
  const inp = doc.createAccessor(name + '_t').setArray(times).setType('SCALAR').setBuffer(buffer);
  for (const [b, arr] of Object.entries(rot)) {
    const out = doc.createAccessor(`${name}_${b}_r`).setArray(arr).setType('VEC4').setBuffer(buffer);
    const smp = doc.createAnimationSampler().setInput(inp).setOutput(out).setInterpolation('LINEAR');
    anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(bones[b]).setTargetPath('rotation').setSampler(smp));
  }
  const outP = doc.createAccessor(name + '_root_p').setArray(rootPos).setType('VEC3').setBuffer(buffer);
  const sp = doc.createAnimationSampler().setInput(inp).setOutput(outP).setInterpolation('LINEAR');
  anim.addSampler(sp).addChannel(doc.createAnimationChannel().setTargetNode(bones.root).setTargetPath('translation').setSampler(sp));
}

/* ---------- piezas reutilizables ---------- */
const add = (...list) => { const o = {}; for (const src of list) for (const [b, e] of Object.entries(src)) { const c = o[b] || [0, 0, 0]; o[b] = [c[0] + (e[0] || 0), c[1] + (e[1] || 0), c[2] + (e[2] || 0)]; } return o; };
// alas: up = subir (+) / bajar (−), back = plegar hacia atrás, flap = amplitud de aleteo, ph = fase (radianes)
function wings({ up = 0, back = 0, flap = 0, ph = 0, tip = 0 }) {
  const o = {};
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    o[`wing_${s}_1`] = [0, k * back * 0.55, k * (up * 0.55 + flap * S(ph))];
    o[`wing_${s}_2`] = [0, k * back * 0.3, k * (up * 0.3 + flap * 0.6 * S(ph - 0.7))];
    o[`wing_${s}_3`] = [0, k * back * 0.15, k * (up * 0.15 + flap * 0.45 * S(ph - 1.4) + tip * 0.5)];
    o[`wing_${s}_4`] = [0, 0, k * (flap * 0.3 * S(ph - 2.1) + tip * 0.5)];
  }
  return o;
}
// cadena flexible (cola o tentáculo): onda que avanza hacia la punta
function chain(prefix, n, { t, amp, speed = 1, phase = 0, lift = 0, side = 0, xamp = 0.5 }) {
  const o = {};
  for (let i = 1; i <= n; i++) {
    const w = S(t * TAU * speed - i * 0.9 + phase), g = 0.55 + i / n;
    o[`${prefix}_${i}`] = [lift / n + S(t * TAU * speed - i * 0.9 + phase + 1.3) * amp * xamp * g / n * 3, w * amp * g / n * 3, side / n];
  }
  return o;
}
// tentáculos del Kraken: dos colas traseras y tres de la cara, cada uno a su ritmo
function tentacles(t, { amp = 1, speed = 1, lift = 0, beard = 0, lash = 0 } = {}) {
  return add(
    chain('tail_l', 3, { t, amp: 0.45 * amp, speed, phase: 0, lift: -lift, side: lash, xamp: 0.7 }),
    chain('tail_r', 3, { t, amp: 0.45 * amp, speed, phase: 2.4, lift: -lift, side: -lash, xamp: 0.7 }),
    chain('barba', 3, { t, amp: 0.18 * amp, speed, phase: 1.0, lift: -beard, xamp: 0.9 }),
    chain('barbaL', 3, { t, amp: 0.22 * amp, speed, phase: 3.1, lift: -beard * 0.8, side: beard * 0.5, xamp: 0.8 }),
    chain('barbaR', 3, { t, amp: 0.22 * amp, speed, phase: 4.6, lift: -beard * 0.8, side: -beard * 0.5, xamp: 0.8 }),
  );
}
const gtail = (t, amp = 1, speed = 1, lift = 0) => chain('tail', 6, { t, amp: 0.3 * amp, speed, lift, xamp: 0.25 });
const appendage = (t, o = {}) => (G ? gtail(t, o.amp ?? 1, o.speed ?? 1, o.lift ?? 0) : tentacles(t, o));

// patas: brazo = pata delantera (grifo) o brazo (kraken)
const legs = (th, sh, ft, side) => ({ [`thigh_${side}`]: [th, 0, 0], [`shin_${side}`]: [sh, 0, 0], [`foot_${side}`]: [ft, 0, 0] });
const arm = (up, fore, hand, side, spread = 0) => ({ [`upper_arm_${side}`]: [up, 0, (side === 'L' ? 1 : -1) * spread], [`forearm_${side}`]: [fore, 0, 0], [`hand_${side}`]: [hand, 0, 0] });

function gait(t, k) {
  const a = t * TAU, o = [];
  for (const [side, off] of [['L', 0], ['R', Math.PI]]) {
    const s = S(a + off), lift = Math.max(0, C(a + off));
    o.push(legs(-s * 0.38 * k, lift * 0.55 * k, -lift * 0.25 * k + s * 0.12 * k, side));
    if (G) { const sf = S(a + off + Math.PI), lf = Math.max(0, C(a + off + Math.PI)); o.push(arm(-sf * 0.34 * k, -lf * 0.55 * k, lf * 0.4 * k, side)); } // trote diagonal
    else o.push(arm(s * 0.3 * k, -0.18 - lift * 0.15 * k, 0, side, 0.04));
  }
  return add(...o);
}

/* ---------- clips comunes ---------- */
makeClip('idle', 3.2, (t) => {
  const a = t * TAU;
  return { dy: S(a) * 0.007, bones: add(
    { spine: [S(a) * 0.025, 0, 0], chest: [S(a + 0.6) * 0.035, S(a) * 0.04, 0], neck: [S(a * 2) * 0.04, S(a) * 0.08, 0], head: [S(a * 2 + 1) * 0.05, S(a) * 0.14, 0] },
    G ? wings({ up: 0.05, flap: 0.07, ph: a }) : add(wings({ flap: 0.09, ph: a }), arm(S(a) * 0.06, -0.12 - S(a) * 0.04, 0, 'L', 0.03), arm(S(a + 1) * 0.06, -0.12 - S(a + 1) * 0.04, 0, 'R', 0.03)),
    appendage(t, {}),
  ) };
});
const move = (name, dur, k) => makeClip(name, dur, (t) => {
  const a = t * TAU;
  return { dy: Math.abs(S(a)) * 0.014 * k, bones: add(
    gait(t, k),
    { spine: [0.03 * k + S(a * 2) * 0.025 * k, S(a) * 0.05, 0], chest: [-S(a * 2) * 0.02 * k, -S(a) * 0.05, 0], neck: [S(a * 2) * 0.04 * k, 0, 0], head: [-S(a * 2) * 0.05 * k, 0, 0] },
    wings(G ? { up: k > 1.3 ? 0.35 : 0.05, flap: k > 1.3 ? 0.28 : 0.06, ph: a * 2 } : { back: 0.15 * k, flap: 0.12, ph: a * 2 }),
    appendage(t, { amp: 0.7 + 0.3 * k, speed: 2 }),
  ) };
});
// el dragón no pisa: patas recogidas que reman despacio, cuello que ondula y cola serpenteante
const swim = (name, dur, k) => makeClip(name, dur, (t) => {
  const a = t * TAU;
  return { dy: S(a) * 0.022, bones: add(
    { root: [0.04 * k + S(a) * 0.04, S(a) * 0.05, 0], spine: [S(a - 0.8) * 0.06, S(a - 0.8) * 0.06, 0], chest: [S(a - 1.6) * 0.05, -S(a - 1.6) * 0.05, 0], neck: [S(a - 2.4) * 0.09 + 0.05 * k, S(a * 1) * 0.08, 0], head: [-S(a - 2.4) * 0.08, -S(a) * 0.06, 0] },
    arm(-0.32 + S(a) * 0.12, -0.5 - S(a - 0.6) * 0.1, 0.4, 'L'), arm(-0.32 + S(a + 1.6) * 0.12, -0.5 - S(a + 1) * 0.1, 0.4, 'R'),
    legs(0.35 + S(a + 3) * 0.1, 0.3, 0.2, 'L'), legs(0.35 + S(a + 4.6) * 0.1, 0.3, 0.2, 'R'),
    gtail(t, 1.25 + 0.3 * k, 1, -0.1),
  ) };
});
if (D) { swim('walk', 1.4, 0.9); swim('run', 0.85, 1.5); }
else { move('walk', 1.35, 0.9); move('run', 0.8, 1.55); }

// EMBESTIDA: cabeza baja y cuerpo lanzado
makeClip('charge', 0.64, (t) => {
  const a = t * TAU;
  if (G) return { dy: S(a) * 0.012, bones: add(
    { root: [0.12, 0, 0], neck: [0.2, 0, 0], head: [-0.15, 0, 0] },
    arm(-0.75, -0.5, 0.7, 'L'), arm(-0.75, -0.5, 0.7, 'R'), legs(0.65, 0.35, 0.4, 'L'), legs(0.65, 0.35, 0.4, 'R'),
    wings({ up: 0.45, flap: 0.5, ph: a, back: 0.35 }), gtail(t, 0.6, 2, -0.3),
  ) };
  return { dy: Math.abs(S(a)) * 0.02, bones: add(
    gait(t, 1.5), { spine: [0.28, S(a) * 0.08, 0], chest: [0.14, 0, 0], neck: [0.05, 0, 0], head: [-0.2, 0, 0] },
    arm(0.5, -0.5, 0, 'L', 0.1), arm(0.5, -0.5, 0, 'R', 0.1),
    wings({ back: 0.55, up: -0.1, flap: 0.12, ph: a }), tentacles(t, { amp: 1.3, speed: 2, lift: 0.5, beard: -0.5 }),
  ) };
});

// ATAQUE: carga (0-40 %) → golpe (40-55 %) → recupera
makeClip('attack', 1.15, (t) => {
  const up = sm(0, 0.4, t) * (1 - sm(0.4, 0.52, t)), down = sm(0.4, 0.52, t) * (1 - sm(0.64, 1, t));
  if (G) return { dy: 0.05 * up - 0.02 * down, bones: add(
    { root: [-0.42 * up + 0.1 * down, 0, 0], spine: [-0.08 * up + 0.08 * down, 0, 0], neck: [-0.15 * up + 0.3 * down, 0, 0], head: [-0.15 * up + 0.35 * down, 0, 0] },
    arm(-0.85 * up - 0.45 * down, -0.7 * up, 0.5 * up - 0.3 * down, 'L', 0.18 * up), arm(-0.7 * up - 0.55 * down, -0.6 * up, 0.5 * up - 0.3 * down, 'R', 0.18 * up),
    legs(0.42 * up, 0.1 * up, -0.1 * up, 'L'), legs(0.42 * up, 0.1 * up, -0.1 * up, 'R'),
    wings({ up: 0.85 * up - 0.45 * down, back: -0.15 * up }), gtail(t, 1.2, 1, 0.4 * up),
  ) };
  return { dy: -0.035 * down, bones: add(
    { spine: [-0.22 * up + 0.34 * down, 0, 0], chest: [-0.14 * up + 0.16 * down, 0, 0], head: [-0.2 * up + 0.12 * down, 0, 0] },
    arm(-1.05 * up - 0.6 * down, -0.45 * up - 0.15 * down, -0.2 * down, 'L', 0.14 * up), arm(-1.05 * up - 0.6 * down, -0.45 * up - 0.15 * down, -0.2 * down, 'R', 0.14 * up),
    legs(-0.2 * down, 0.3 * down, 0, 'L'), legs(0.15 * down, 0.18 * down, 0, 'R'),
    wings({ up: 0.4 * up - 0.35 * down, back: -0.2 * up + 0.2 * down }), tentacles(t, { amp: 1.2, lift: 0.9 * up - 0.4 * down, beard: 0.9 * up, lash: 0.8 * down - 0.4 * up }),
  ) };
});

makeClip('hit', 0.5, (t) => {
  const k = S(Math.min(1, t * 1.5) * Math.PI) * (1 - sm(0.65, 1, t));
  return { dz: -0.025 * k, bones: add(
    { spine: [-0.16 * k, 0.08 * k, 0], chest: [-0.12 * k, 0, 0], neck: [-0.22 * k, 0, 0], head: [-0.28 * k, 0.18 * k, 0] },
    G ? add(wings({ up: 0.4 * k }), arm(-0.25 * k, -0.2 * k, 0, 'L')) : add(wings({ up: 0.3 * k, back: -0.2 * k }), arm(-0.45 * k, -0.6 * k, 0, 'L', 0.3 * k), arm(-0.45 * k, -0.6 * k, 0, 'R', 0.3 * k)),
    appendage(t, { amp: 1 + k, speed: 2 }),
  ) };
});

makeClip('guard', 1.2, (t) => {
  const a = t * TAU, b = S(a) * 0.03;
  if (G) return { dy: -0.015, bones: add(
    { neck: [0.3 + b, 0, 0], head: [0.15, 0, 0] },
    wings({ up: -0.1, back: -0.75 }), arm(-0.15, 0.12, 0, 'L', 0.06), arm(-0.15, 0.12, 0, 'R', 0.06), gtail(t, 0.4, 1),
  ) };
  return { dy: -0.03, bones: add(
    { spine: [0.2 + b, 0, 0], chest: [0.1, 0, 0], neck: [0.12, 0, 0], head: [0.2, 0, 0] },
    arm(-0.7, -0.8, 0, 'L', -0.12), arm(-0.7, -0.8, 0, 'R', -0.12), legs(-0.3, 0.55, -0.22, 'L'), legs(-0.3, 0.55, -0.22, 'R'),
    wings({ back: -0.7, up: -0.15 }), tentacles(t, { amp: 0.5, lift: 0.4 }),
  ) };
});

makeClip('stagger', 1.3, (t) => {
  const k = sm(0, 0.14, t) * (1 - sm(0.58, 1, t)), w = S(t * TAU * 2.2) * (1 - sm(0.2, 0.9, t));
  return { dz: -0.04 * k, dy: -0.025 * k, bones: add(
    { spine: [-0.3 * k, 0.14 * w, 0.1 * w], chest: [-0.18 * k, 0, 0], neck: [-0.3 * k, 0, 0], head: [-0.4 * k, 0.28 * w, 0] },
    wings({ up: -0.35 * k, flap: 0.25 * k, ph: t * TAU * 3 }),
    G ? add(arm(-0.35 * k, -0.4 * k, 0, 'L'), legs(0.25 * k, 0.2 * k, 0, 'R')) : add(arm(-0.3 * k, -0.45 * k, 0, 'L', 0.3 * k), arm(-0.3 * k, -0.45 * k, 0, 'R', 0.3 * k), legs(0.3 * k, 0.25 * k, 0, 'L'), legs(-0.35 * k, 0.6 * k, 0, 'R')),
    appendage(t, { amp: 1 + 1.2 * k, speed: 2 }),
  ) };
});

makeClip('death', 2.1, (t) => {
  const s = sm(0, 0.3, t) * (1 - sm(0.3, 0.48, t)), f = sm(0.28, 0.86, t), still = 1 - sm(0.6, 1, t);
  if (G) return { dy: -0.15 * f, bones: add(
    { root: [-0.18 * s + 0.06 * f, 0, 0.22 * f], neck: [-0.35 * s + 0.55 * f, 0.15 * f, 0.15 * f], head: [-0.3 * s + 0.3 * f, 0.25 * f, 0] },
    arm(-0.85 * f, -0.15 * f, 0.9 * f, 'L', 0.2 * f), arm(-0.85 * f, -0.15 * f, 0.9 * f, 'R', 0.2 * f),
    legs(-0.55 * f, 1.0 * f, -0.5 * f, 'L'), legs(-0.55 * f, 1.0 * f, -0.5 * f, 'R'),
    wings({ up: 0.6 * s - 0.75 * f, back: 0.25 * f }), gtail(t, still, 2, -0.2 * f),
  ) };
  return { dy: -0.2 * f, bones: add(
    { spine: [-0.25 * s + 0.55 * f, 0.18 * s, 0], chest: [0.3 * f, 0, 0], neck: [0.25 * f, 0, 0], head: [-0.35 * s + 0.35 * f, 0.15 * f, 0] },
    arm(-0.7 * s + 0.1 * f, -0.3 * f, 0, 'L', 0.15 * f), arm(-0.7 * s + 0.1 * f, -0.3 * f, 0, 'R', 0.15 * f),
    legs(-1.0 * f, 1.7 * f, -0.6 * f, 'L'), legs(-0.9 * f, 1.6 * f, -0.6 * f, 'R'),
    wings({ up: 0.4 * s - 0.6 * f, back: 0.4 * f }), tentacles(t, { amp: still, speed: 2, lift: -0.5 * f, beard: -0.2 * f }),
  ) };
});

// RUGIDO / VICTORIA (presentación, enfurecimiento y celebración)
makeClip('cele', 1.8, (t) => {
  const a = t * TAU, k = 0.85 + 0.15 * S(a * 2), shake = S(a * 7) * 0.035;
  if (G) return { dy: 0.012 * k, bones: add(
    { root: [-0.12 * k, 0, 0], neck: [-0.3 * k, shake, 0], head: [-0.35 * k + shake, shake, 0] },
    wings({ up: 0.95 * k, flap: 0.2, ph: a * 2, back: -0.2 }), arm(0.1 * k, 0, 0, 'L', 0.05), arm(0.1 * k, 0, 0, 'R', 0.05), gtail(t, 1.3, 2, 0.5),
  ) };
  return { dy: 0, bones: add(
    { spine: [-0.14 * k, 0, 0], chest: [-0.12 * k, 0, 0], neck: [-0.15, shake, 0], head: [-0.4 * k + shake, shake, 0] },
    arm(-0.9 + S(a * 3) * 0.12, -0.45, 0, 'L', 0.22), arm(-0.9 + S(a * 3 + Math.PI) * 0.12, -0.45, 0, 'R', 0.22),
    wings({ up: 0.45 * k, flap: 0.2, ph: a * 2, back: -0.35 }), tentacles(t, { amp: 1.5, speed: 2, lift: 0.6, beard: 1.0 }),
  ) };
});

if (kind === 'grifo') {
  // VUELO (bucle): aletea con las patas recogidas
  makeClip('fly', 0.9, (t) => {
    const a = t * TAU;
    return { dy: -S(a) * 0.025, bones: add(
      { root: [0.06, 0, 0], neck: [0.08 + S(a) * 0.05, 0, 0], head: [-0.08, 0, 0] },
      arm(-0.55, -0.75, 0.6, 'L'), arm(-0.55, -0.75, 0.6, 'R'), legs(0.55, 0.4, 0.3, 'L'), legs(0.55, 0.4, 0.3, 'R'),
      wings({ up: 0.3, flap: 0.75, ph: a }), gtail(t, 0.9, 1, -0.2),
    ) };
  });
  // DESPEGUE (una vez): se agacha, salta y abre las alas
  makeClip('takeoff', 0.55, (t) => {
    const c = sm(0, 0.35, t) * (1 - sm(0.35, 0.65, t)), j = sm(0.35, 1, t);
    return { dy: -0.05 * c, bones: add(
      { neck: [0.2 * c - 0.1 * j, 0, 0] },
      arm(0.25 * c - 0.55 * j, -0.5 * c - 0.75 * j, 0.6 * j, 'L'), arm(0.25 * c - 0.55 * j, -0.5 * c - 0.75 * j, 0.6 * j, 'R'),
      legs(-0.4 * c + 0.55 * j, 0.7 * c + 0.4 * j, -0.3 * c + 0.3 * j, 'L'), legs(-0.4 * c + 0.55 * j, 0.7 * c + 0.4 * j, -0.3 * c + 0.3 * j, 'R'),
      wings({ up: 0.9 * c + 0.3 * j, flap: -0.6 * S(j * Math.PI) }), gtail(t, 0.6, 1, -0.2 * j),
    ) };
  });
  // ATERRIZAJE (una vez): frena con las alas, estira las patas y amortigua
  makeClip('land', 0.7, (t) => {
    const br = 1 - sm(0.25, 0.75, t), c = sm(0.2, 0.45, t) * (1 - sm(0.45, 1, t));
    return { dy: -0.055 * c, bones: add(
      { root: [-0.2 * br, 0, 0], neck: [0.15 * c, 0, 0] },
      arm(-0.4 * br + 0.15 * c, -0.45 * br - 0.45 * c, 0.3 * br, 'L'), arm(-0.4 * br + 0.15 * c, -0.45 * br - 0.45 * c, 0.3 * br, 'R'),
      legs(0.3 * br - 0.35 * c, 0.2 * br + 0.6 * c, -0.25 * c, 'L'), legs(0.3 * br - 0.35 * c, 0.2 * br + 0.6 * c, -0.25 * c, 'R'),
      wings({ up: 0.85 * br, back: -0.25 * br, flap: 0.35 * br, ph: t * TAU * 3 }), gtail(t, 0.7, 1, 0.3 * br),
    ) };
  });
}
// GIRO EN EL SITIO (bucle, uno por lado)
for (const [name, dir] of [['turn_l', 1], ['turn_r', -1]]) makeClip(name, 0.95, (t) => {
  return { dy: Math.abs(S(t * TAU)) * 0.008, bones: add(
    gait(t, 0.5), { spine: [0, 0.08 * dir, 0], chest: [0, 0.12 * dir, 0], neck: [0, 0.22 * dir, 0], head: [0, 0.2 * dir, 0] },
    wings({ flap: 0.08, ph: t * TAU }), appendage(t, { amp: 1.1, speed: 1 }),
  ) };
});

await io.write(output, doc);
console.log('animaciones:', root.listAnimations().map((x) => x.getName()).join(', '));
