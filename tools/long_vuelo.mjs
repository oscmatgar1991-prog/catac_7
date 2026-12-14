// LONG (DRAGON_FANTASY) como DRAGÓN VOLADOR: patas recogidas en todas las animaciones y vuelo serpenteante.
// No toca malla, pesos, texturas ni esqueleto. Poderes (attack, charge): cuerpo, cuello, cabeza, cola y mandíbula quedan
// EXACTAMENTE como estaban; sólo las patas pasan a la postura de vuelo (en attack las delanteras conservan el zarpazo).
// Uso: node long_vuelo.mjs ENTRADA.glb SALIDA.glb (la entrada es el long.glb original)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [, , input, output] = process.argv;
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input), root = doc.getRoot(), buffer = root.listBuffers()[0];
const bones = {};
for (const n of root.listNodes()) bones[n.getName()] = n;
const TAU = Math.PI * 2, S = Math.sin, C = Math.cos;
const quat = (x = 0, y = 0, z = 0) => {
  const c1 = C(x / 2), c2 = C(y / 2), c3 = C(z / 2), s1 = S(x / 2), s2 = S(y / 2), s3 = S(z / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
};
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const part = (q, k) => { const o = [q[0] * k, q[1] * k, q[2] * k, 1 - k + q[3] * k], l = Math.hypot(...o); return o.map((v) => v / l); };

// POSTURA DE VUELO: delanteras plegadas contra el pecho, traseras estiradas hacia atrás y recogidas bajo el cuerpo
const TUCK = {
  upper_arm: [0.62, 0, 0.06], forearm: [-1.5, 0, 0], hand: [0.95, 0, 0],
  thigh: [0.95, 0, 0.05], shin: [0.35, 0, 0], foot: [0.55, 0, 0], toe: [0.45, 0, 0],
};
const LEG = /^(upper_arm|forearm|hand|thigh|shin|foot|toe)_([LR])$/;
// vaivén suave de las patas con el aire (delanteras y traseras desfasadas, cada lado a su ritmo)
function legs(t, amp = 1, cycles = 1) {
  const o = {};
  for (const name of Object.keys(bones)) {
    const m = name.match(LEG); if (!m) continue;
    const [, b, s] = m, k = s === 'L' ? 1 : -1, front = /arm|hand/.test(b), a = t * TAU * cycles + (s === 'L' ? 0 : 1.7) + (front ? 0 : 2.6);
    const lag = /forearm|shin/.test(b) ? 0.9 : /hand|foot|toe/.test(b) ? 1.8 : 0, sway = S(a - lag) * 0.09 * amp;
    const base = TUCK[b];
    o[name] = [base[0] + sway, 0, k * base[2]];
  }
  return o;
}

const clips = Object.fromEntries(root.listAnimations().map((a) => [a.getName(), a]));
const duration = (anim) => Math.max(...anim.listSamplers().map((s) => s.getInput().getMax([])[0]));
function channel(anim, node, path = 'rotation') { return anim.listChannels().find((c) => c.getTargetNode() === node && c.getTargetPath() === path); }
function write(anim, name, times, values, path = 'rotation') {
  const node = bones[name], old = channel(anim, node, path);
  const inp = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer);
  const out = doc.createAccessor().setType(path === 'rotation' ? 'VEC4' : 'VEC3').setArray(values).setBuffer(buffer);
  const smp = doc.createAnimationSampler().setInput(inp).setOutput(out).setInterpolation('LINEAR');
  anim.addSampler(smp);
  if (old) old.setSampler(smp); else anim.addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(smp));
}
// valor de la pista original en el instante t (interpolado)
function reader(anim, name) {
  const c = channel(anim, bones[name]); if (!c) return null;
  const s = c.getSampler(), i = s.getInput(), o = s.getOutput(), n = i.getCount();
  return (t) => { let k = 0; while (k < n - 1 && i.getScalar(k + 1) < t) k++; return o.getElement(k, []); };
}
const frames = (T) => { const n = Math.max(8, Math.round(T * 30)); return new Float32Array(n + 1).map((_, i) => (i / n) * T); };
function pose(name, fn, keepTracks = false) {
  const anim = clips[name], T = duration(anim), times = frames(T);
  const poses = [...times].map((t) => fn(t / T, t));
  for (const b of Object.keys(poses[0])) write(anim, b, times, new Float32Array(poses.flatMap((p) => quat(...p[b]))));
  return anim;
}

/* VUELO: onda que recorre columna, cuello y cola; la cabeza la compensa para mirar al frente */
const has = (n) => !!bones[n];
function fly(t, k, lean = 0, bank = 0, turn = 0, stretch = 0.3, cycles = 1) {
  const a = t * TAU * cycles, o = {};
  o.root = [lean + S(a) * 0.05 * k, S(a + 0.6) * 0.05 * k, bank + S(a * 1 + 1.3) * 0.045 * k];
  o.spine = [S(a - 0.9) * 0.08 * k, S(a - 0.9) * 0.07 * k + turn * 0.1, bank * 0.2];
  o.chest = [S(a - 1.7) * 0.08 * k, S(a - 1.7) * 0.07 * k + turn * 0.16, 0];
  o.neck = [-S(a - 2.4) * 0.07 * k - lean * 0.45, -S(a - 2.0) * 0.05 * k + turn * 0.24, -bank * 0.35];
  o.head = [-S(a - 3.0) * 0.05 * k - lean * 0.45, -S(a - 2.4) * 0.06 * k + turn * 0.28, -bank * 0.45];
  for (let i = 1; i <= 8; i++) if (has(`tail_${i}`)) o[`tail_${i}`] = [S(a - i * 0.85 + 2.4) * (0.07 + i * 0.016) * k - (i === 1 ? lean * 0.5 : 0), S(a - i * 0.85) * (0.09 + i * 0.022) * k - turn * 0.1, 0];
  o.neck[0] += stretch; o.head[0] -= stretch * 0.85; o.chest[0] += stretch * 0.25; if (o.tail_1) o.tail_1[0] += stretch * 0.3;   // cuello estirado: vuelo, no sentado
  if (has('jaw')) o.jaw = [0.05 + Math.max(0, S(a)) * 0.04, 0, 0];
  return o;
}
function lift(name, amp, cycles = 1) {   // el cuerpo sube y baja con la onda
  const anim = clips[name], T = duration(anim), times = frames(T), base = bones.root.getTranslation();
  write(anim, 'root', times, new Float32Array([...times].flatMap((t) => [base[0], base[1] + S(t / T * TAU * cycles - 0.6) * amp, base[2]])), 'translation');
}
pose('idle', (t) => ({ ...fly(t, 0.8, 0.08, 0, 0, 0.28), ...legs(t, 0.9) })); lift('idle', 0.022);
pose('walk', (t) => ({ ...fly(t, 1.0, 0.18, 0, 0, 0.45), ...legs(t, 1.0) })); lift('walk', 0.025);
pose('run', (t) => ({ ...fly(t, 1.2, 0.26, 0, 0, 0.58), ...legs(t, 1.2) })); lift('run', 0.022);
for (const [name, dir] of [['turn_l', 1], ['turn_r', -1]]) { pose(name, (t) => ({ ...fly(t, 0.7, 0.06, -0.32 * dir, dir), ...legs(t, 0.8) })); lift(name, 0.012); }

// PODERES: sólo las patas
pose('charge', (t) => legs(t, 0.6));
{ const anim = clips.attack, rd = {};
  for (const b of Object.keys(bones)) if (/^(upper_arm|forearm|hand)_/.test(b)) rd[b] = reader(anim, b);
  pose('attack', (t, secs) => { const o = legs(t, 0.3); return o; });
  // zarpazo: la postura de vuelo más buena parte del gesto original de las delanteras
  const T = duration(anim), times = frames(T);
  for (const [b, r] of Object.entries(rd)) if (r) { const tuck = TUCK[b.match(LEG)[1]], k = b.endsWith('_L') ? 1 : -1;
    write(anim, b, times, new Float32Array([...times].flatMap((t) => qmul(quat(tuck[0], 0, k * tuck[2]), part(r(t), 0.65))))); } }
for (const name of ['hit', 'guard', 'stagger', 'death', 'cele']) if (clips[name]) pose(name, (t) => legs(t, name === 'death' ? 0 : 0.6));

await io.write(output, doc);
console.log('clips', Object.keys(clips).join(','));
