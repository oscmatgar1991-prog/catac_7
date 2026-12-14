// Animaciones del DRAGÓN LONG (DRAGON_LONG, H4.1): cuerpo serpentino flotante con cuatro garras. Los nombres de clip son
// los que usa src/bosses.js. Uso: node anim_long.mjs ENTRADA.glb SALIDA.glb (esqueleto de tools/rigspecs/jefes_h41/dragon_long.json)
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

function quat(x, y, z) {
  const c1 = C(x / 2), c2 = C(y / 2), c3 = C(z / 2), s1 = S(x / 2), s2 = S(y / 2), s3 = S(z / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
}
function makeClip(name, duration, pose) {
  const frames = Math.round(duration * FPS);
  const times = new Float32Array(frames + 1), rot = {}, pos = new Float32Array((frames + 1) * 3);
  const base = bones.root.getTranslation();
  for (let f = 0; f <= frames; f++) {
    const p = pose(f / frames);
    times[f] = f / FPS;
    for (const [b, e] of Object.entries(p.bones)) {
      if (!bones[b]) throw new Error('falta el hueso ' + b);
      if (!rot[b]) { rot[b] = new Float32Array((frames + 1) * 4); for (let i = 0; i <= frames; i++) rot[b][i * 4 + 3] = 1; }
      rot[b].set(quat(e[0] || 0, e[1] || 0, e[2] || 0), f * 4);
    }
    pos.set([base[0] + (p.dx || 0), base[1] + (p.dy || 0), base[2] + (p.dz || 0)], f * 3);
  }
  const anim = doc.createAnimation(name);
  const inp = doc.createAccessor(name + '_t').setArray(times).setType('SCALAR').setBuffer(buffer);
  const add = (node, path, arr, type) => {
    const out = doc.createAccessor(`${name}_${node.getName()}_${path}`).setArray(arr).setType(type).setBuffer(buffer);
    const smp = doc.createAnimationSampler().setInput(inp).setOutput(out).setInterpolation('LINEAR');
    anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(smp));
  };
  for (const [b, arr] of Object.entries(rot)) add(bones[b], 'rotation', arr, 'VEC4');
  add(bones.root, 'translation', pos, 'VEC3');
}

const BODY = ['spine', 'body2', 'body3', 'body4', 'body5', 'chest'], NECK = ['neck', 'neck2', 'neck3'], TAIL = ['tail_1', 'tail_2', 'tail_3', 'tail_4'];
const LEGS = ['upper_arm', 'forearm', 'hand', 'thigh', 'shin', 'foot'];

// ONDA SERPENTINA: viaja de la cabeza a la punta de la cola, de lado a lado y un poco arriba y abajo.
// La cabeza contrarresta el giro acumulado para que la mirada quede estable.
function swim(a, k) {
  const o = {};
  let yaw = 0, pit = 0;
  BODY.forEach((b, i) => { const y = S(a - i * 0.95) * 0.085 * k, x = S(a * 1 - i * 0.95 + 1.6) * 0.05 * k; o[b] = [x, y, 0]; yaw += y; pit += x; });
  NECK.forEach((b, i) => { const y = S(a + (i + 1) * 0.8) * 0.045 * k, x = S(a + (i + 1) * 0.8 + 1.6) * 0.03 * k; o[b] = [x, y, 0]; yaw += y; pit += x; });
  o.head = [-pit * 0.85, -yaw * 0.85, 0];
  TAIL.forEach((b, i) => { o[b] = [S(a - 6 - i * 0.9 + 1.6) * 0.07 * k, S(a - 6 - i * 0.9) * (0.16 + i * 0.04) * k, 0]; });
  o.root = [0, -S(a) * 0.04 * k, S(a) * 0.035 * k];
  return o;
}
// garras: reman en el aire, alternando diagonales
function paddle(a, k) {
  const o = {};
  for (const [s, ph] of [['L', 0], ['R', Math.PI]]) {
    const f = S(a + ph), r = S(a + ph + Math.PI);
    o[`upper_arm_${s}`] = [f * 0.3 * k, 0, 0]; o[`forearm_${s}`] = [Math.max(0, S(a + ph + 1.3)) * 0.35 * k, 0, 0]; o[`hand_${s}`] = [-f * 0.2 * k, 0, 0];
    o[`thigh_${s}`] = [r * 0.3 * k, 0, 0]; o[`shin_${s}`] = [Math.max(0, S(a + ph + 4.4)) * 0.35 * k, 0, 0]; o[`foot_${s}`] = [-r * 0.2 * k, 0, 0];
  }
  return o;
}
const add = (o, extra) => { for (const [b, e] of Object.entries(extra)) { const c = o[b] || [0, 0, 0]; o[b] = [c[0] + (e[0] || 0), c[1] + (e[1] || 0), c[2] + (e[2] || 0)]; } return o; };
const claws = (up, forearm = 0, z = 0) => ({ upper_arm_L: [up, 0, -z], upper_arm_R: [up, 0, z], forearm_L: [forearm, 0, 0], forearm_R: [forearm, 0, 0] });
// cuello: reparte un cabeceo (+ baja la cabeza)
const neck = (x, head, jaw = 0, y = 0) => ({ neck: [x, y, 0], neck2: [x, y, 0], neck3: [x * 0.6, y, 0], head: [head, y, 0], jaw: [jaw, 0, 0] });

makeClip('idle', 3.2, (t) => { const a = t * TAU; return { dy: S(a) * 0.012, bones: add(add(swim(a, 0.45), paddle(a, 0.35)), neck(S(a * 2) * 0.02, S(a * 2 + 1) * 0.03, 0.06 + S(a * 2) * 0.05)) }; });
for (const [name, dur, k, lunge] of [['walk', 1.6, 0.85, 0], ['run', 1.0, 1.15, 0.04], ['charge', 0.75, 1.0, 0.11]]) {
  makeClip(name, dur, (t) => { const a = t * TAU; return { dy: S(a * 2) * 0.01, bones: add(add(swim(a, k), paddle(a, k)), add(neck(lunge, -lunge * 1.6, lunge * 2.2), lunge > 0.1 ? claws(-0.35, -0.2) : {})) }; });
}
for (const [name, dir] of [['turn_l', 1], ['turn_r', -1]]) {
  makeClip(name, 0.9, (t) => { const a = t * TAU; const o = add(swim(a, 0.55), paddle(a, 0.6));
    return { bones: add(o, add(neck(0, 0, 0.05, 0.14 * dir), { body4: [0, 0.07 * dir, 0], body5: [0, 0.07 * dir, 0], tail_1: [0, -0.18 * dir, 0], tail_2: [0, -0.14 * dir, 0] })) }; });
}
// ATAQUE: se echa atrás y abre las fauces (0-40 %), lanza cabeza y garras (40-55 %) y recupera
makeClip('attack', 1.15, (t) => {
  const up = sm(0, 0.38, t) * (1 - sm(0.4, 0.52, t)), down = sm(0.4, 0.52, t) * (1 - sm(0.66, 1, t));
  return { dy: 0.04 * up - 0.02 * down, dz: -0.04 * up + 0.07 * down, bones: add(swim(t * TAU, 0.3), add(neck(-0.16 * up + 0.15 * down, -0.1 * up - 0.1 * down, 0.55 * up + 0.4 * down * (1 - sm(0.52, 0.62, t))),
    add(claws(-0.9 * up + 0.45 * down, -0.35 * up, 0.25 * up), { chest: [-0.14 * up + 0.12 * down, 0, 0], body5: [-0.1 * up + 0.08 * down, 0, 0] }))) };
});
makeClip('hit', 0.5, (t) => {
  const k = S(Math.min(1, t * 1.5) * Math.PI) * (1 - sm(0.65, 1, t));
  return { dz: -0.03 * k, bones: add(add(swim(t * TAU, 0.25), neck(-0.14 * k, -0.12 * k, 0.4 * k, 0.07 * k)), claws(-0.3 * k, -0.3 * k, 0.3 * k)) };
});
makeClip('guard', 1.3, (t) => { const a = t * TAU; return { dy: -0.02 + S(a) * 0.004, bones: add(add(swim(a, 0.18), neck(0.2, 0.12, 0.02)), claws(-0.5, -0.6, -0.25)) }; });
makeClip('stagger', 1.3, (t) => {
  const k = sm(0, 0.12, t) * (1 - sm(0.55, 1, t)), w = S(t * TAU * 2.2) * (1 - sm(0.2, 0.9, t));
  return { dy: -0.02 * k, dz: -0.05 * k, bones: add(add(swim(t * TAU * 2, 0.4), neck(-0.14 * k, -0.15 * k, 0.45 * k, 0.12 * w)), add(claws(-0.55 * k, -0.2 * k, 0.45 * k), { root: [-0.1 * k, 0, 0.18 * w] })) };
});
// DERROTA: la cabeza cae y el cuerpo se queda flácido, ladeado
makeClip('death', 1.8, (t) => {
  const f = sm(0.15, 0.9, t), s = sm(0, 0.2, t) * (1 - sm(0.2, 0.45, t));
  return { dy: -0.07 * f, bones: add(add(swim(t * TAU, 0.5 * (1 - f)), neck(-0.14 * s + 0.3 * f, 0.25 * f, 0.5 * f, 0.1 * f)), add(claws(0.55 * f, -0.3 * f), { root: [0, 0, 0.45 * f], body2: [0.18 * f, 0, 0], thigh_L: [0.5 * f, 0, 0], thigh_R: [0.4 * f, 0, 0], tail_2: [-0.25 * f, 0, 0], tail_3: [-0.3 * f, 0, 0] })) };
});
// VICTORIA / RUGIDO: cabeza arriba, fauces abiertas y garras en alto
makeClip('cele', 1.8, (t) => { const a = t * TAU, k = 0.8 + 0.2 * S(a * 2); return { dy: 0.03 + S(a) * 0.012, bones: add(add(swim(a, 0.8), neck(-0.1 * k, -0.14 * k, 0.5 * k + S(a * 6) * 0.04)), claws(-0.75 * k, -0.4 * k, 0.3)) }; });

await io.write(output, doc);
console.log('animaciones:', root.listAnimations().map((x) => x.getName()).join(', '));
