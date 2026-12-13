/* ======================================================================
   ANIMACIONES DE LOS RESCATABLES QUE VENÍAN SIN ESQUELETO O SIN ANIMACIONES
   Sus copias *_anim.glb llevan huesos (tools/rig_geo.mjs + tools/rigspecs/rescate) sin rotación de reposo,
   mirando a +Z y con su izquierda en +X. Aquí se mueven: reposo, caminar, correr, pedir ayuda, miedo,
   reacción al acercarse el héroe y alegría. Cada postura se persigue con suavidad (transiciones naturales).
   Giros: en X positivo, lo que cuelga se va hacia ATRÁS y lo que sube se inclina hacia DELANTE.
   ====================================================================== */
const sin = Math.sin, max = Math.max, abs = Math.abs;

export function makeRig(model, tipo) {
  const B = {};
  model.traverse((o) => { if (o.isBone && !B[o.name]) B[o.name] = o; });
  if (!B.root) return null;
  return { B, tipo, rootY: B.root.position.y, pose: {}, ph: 0 };
}

export function animateBones(p, mode, t, dt, speed, near, scared) {
  const R = p.bones, B = R.B, T = {}; // T: giro objetivo [x, y, z] de cada hueso
  const set = (n, x = 0, y = 0, z = 0) => { T[n] = [x, y, z]; };
  const t2 = t + p.ph;
  const act = mode === 'carried' ? (speed > 3.5 ? 'run' : speed > 0.6 ? 'walk' : 'idle') : mode === 'walk' ? (speed > 3.5 ? 'run' : 'walk') : mode === 'happy' ? 'happy' : mode === 'wave' ? (near ? 'react' : scared ? 'fear' : 'wave') : 'idle';
  const moving = act === 'walk' || act === 'run', run = act === 'run';
  R.ph += dt * (run ? 13 : 8.5); // fase de la zancada
  const g = R.ph;
  let bob = 0, hop = 0;

  // respiración y mirada (base común)
  set('spine', sin(t2 * 2.2) * 0.015);
  set('chest', sin(t2 * 2.2 + 0.6) * 0.025);
  set('neck', 0, sin(t2 * 0.7) * 0.15);
  set('head', sin(t2 * 1.3) * 0.05, sin(t2 * 0.7 + 0.5) * 0.22, sin(t2 * 0.9) * 0.05);

  if (R.tipo === 'persona' || R.tipo === 'persona_falda') {
    const falda = R.tipo === 'persona_falda';
    const bajo = falda ? 0 : 1.2; // el espeleólogo viene con los brazos en cruz: se bajan
    const brazo = (s, lift = 0, swing = 0, codo = 0, abrir = 0) => { // lift: cuánto se levanta desde el reposo
      const k = s === 'L' ? 1 : -1;
      set(`upper_arm_${s}`, swing, 0, k * (-bajo + lift + abrir));
      set(`forearm_${s}`, 0, -k * codo, k * (falda ? 0 : lift > 0.8 ? 0.5 : 0));
    };
    const pierna = (s, muslo, rodilla) => {
      set(`thigh_${s}`, muslo * (falda ? 0.25 : 1));
      set(`shin_${s}`, rodilla);
      set(`foot_${s}`, -(muslo * (falda ? 0.25 : 1) + rodilla) * 0.6);
    };
    brazo('L', 0, sin(t2 * 1.6) * 0.04, 0.15); brazo('R', 0, -sin(t2 * 1.6) * 0.04, 0.15);
    pierna('L', 0, 0); pierna('R', 0, 0);
    if (moving) {
      const a = run ? 0.8 : 0.48;
      for (const [s, f] of [['L', 0], ['R', Math.PI]]) {
        pierna(s, -sin(g + f) * a, max(0, sin(g + f + 1.7)) * (run ? 1.3 : 0.8));
        brazo(s, 0, sin(g + f) * (falda ? 0.12 : run ? 0.9 : 0.5), run && !falda ? 1.3 : 0.3);
      }
      bob = abs(sin(g)) * (run ? 0.035 : 0.018);
      set('spine', run ? 0.22 : 0.06, sin(g) * 0.06);
      set('head', run ? -0.15 : 0);
    } else if (act === 'wave' || act === 'react') { // pide ayuda agitando el brazo; si el héroe se acerca, con más ganas y mirándolo
      const v = act === 'react' ? 13 : 8;
      if (falda) { brazo('L', 0.45 + sin(t2 * v) * 0.15); brazo('R', 0.45 + sin(t2 * v) * 0.15); }
      else { brazo('R', 2.15, 0, 0.3 + sin(t2 * v) * 0.55); if (act === 'react') brazo('L', 2.15, 0, 0.3 - sin(t2 * v) * 0.55); }
      set('head', act === 'react' ? -0.14 : -0.06, act === 'react' ? 0 : sin(t2 * 1.8) * 0.35, sin(t2 * 3) * 0.08);
      set('spine', 0.02, 0, sin(t2 * 3) * 0.04);
      if (act === 'react') { bob = max(0, sin(t2 * 7)) * 0.025; }
    } else if (act === 'fear') { // encogido, temblando y mirando a los lados
      set('spine', 0.3, 0, sin(t2 * 31) * 0.015); set('chest', 0.14, sin(t2 * 27) * 0.015);
      set('head', 0.05, sin(t2 * 2.6) * 0.6, sin(t2 * 29) * 0.02);
      if (!falda) { brazo('L', 0.25, -0.7, 1.5); brazo('R', 0.25, -0.7, 1.5); }
      pierna('L', -0.3, 0.55); pierna('R', -0.18, 0.4);
      bob = -0.035;
    } else if (act === 'happy') {
      const j = abs(sin(t2 * 5.5));
      if (falda) { brazo('L', 0.5 + sin(t2 * 11) * 0.12); brazo('R', 0.5 + sin(t2 * 11) * 0.12); }
      else { brazo('L', 2.4 + sin(t2 * 11) * 0.25, 0, 0.2); brazo('R', 2.4 - sin(t2 * 11) * 0.25, 0, 0.2); }
      pierna('L', -(1 - j) * 0.35, (1 - j) * 0.7); pierna('R', -(1 - j) * 0.35, (1 - j) * 0.7);
      set('head', -0.18, 0, sin(t2 * 5.5) * 0.12);
      hop = j * 0.08;
    }
  } else {
    // CUADRÚPEDOS: de pie ('cuadrupedo') o sentados ('sentado')
    const sent = R.tipo === 'sentado';
    const mano = (s, hombro, codo) => { set(`upper_arm_${s}`, hombro); set(`forearm_${s}`, codo); set(`hand_${s}`, -(hombro + codo) * 0.5); };
    const pata = (s, muslo, corva) => { set(`thigh_${s}`, muslo); set(`shin_${s}`, corva); set(`foot_${s}`, -(muslo + corva) * 0.5); };
    const cola = (amp, vel, sube = 0) => { for (let i = 1; i <= 4; i++) set(`tail_${i}`, sube, sin(t2 * vel - i * 0.7) * amp); };
    mano('L', 0, 0); mano('R', 0, 0); pata('L', 0, 0); pata('R', 0, 0);
    cola(0.12, 2.2);
    if (moving) {
      const a = run ? 0.65 : 0.4;
      if (sent) { // sentado: avanza a saltitos, las dos manos a la vez y las patas empujando
        for (const s of ['L', 'R']) { mano(s, -sin(g) * a * 0.8, max(0, sin(g + 1.6)) * 0.9); pata(s, sin(g) * 0.3, -max(0, sin(g)) * 0.25); }
        hop = abs(sin(g * 0.5)) * (run ? 0.12 : 0.07);
      } else { // paso en diagonal al caminar; galope (delanteras juntas, traseras juntas) al correr
        for (const [s, f] of [['L', 0], ['R', run ? 0.5 : Math.PI]]) {
          mano(s, -sin(g + f) * a, max(0, sin(g + f + 1.7)) * (run ? 1.2 : 0.75));
          const q = g + f + (run ? Math.PI * 0.8 : Math.PI);
          pata(s, -sin(q) * a, max(0, sin(q + 1.7)) * (run ? 0.9 : 0.5));
        }
        bob = abs(sin(g)) * (run ? 0.045 : 0.015);
      }
      set('spine', run ? sin(g) * 0.1 : 0.02);
      set('neck', (run ? 0.12 : 0) - sin(g * 2) * 0.05);
      set('head', sin(g * 2) * 0.05);
      cola(run ? 0.3 : 0.25, run ? 14 : 9, run ? 0.2 : 0);
    } else if (act === 'wave' || act === 'react') { // levanta una pata para llamar, mira alrededor y mueve la cola
      const r = act === 'react', alza = r ? 1 : max(0, sin(t2 * 1.4)) ** 2;
      mano('L', -0.9 * alza, (0.9 + sin(t2 * (r ? 12 : 8)) * 0.45) * alza);
      set('neck', r ? -0.2 : -0.08, r ? 0 : sin(t2 * 1.5) * 0.4);
      set('head', (r ? -0.18 : -0.05) + sin(t2 * 5) * 0.08, r ? 0 : sin(t2 * 1.5 + 0.6) * 0.3, sin(t2 * 2.3) * 0.14);
      cola(r ? 0.55 : 0.3, r ? 15 : 9);
      if (r) hop = max(0, sin(t2 * 6)) * 0.05;
    } else if (act === 'fear') { // cabeza gacha, temblando, cola baja
      set('neck', 0.28, sin(t2 * 2.4) * 0.35); set('head', 0.14, sin(t2 * 2.4 + 0.8) * 0.3, sin(t2 * 30) * 0.035);
      set('spine', 0.04, 0, sin(t2 * 33) * 0.018);
      mano('L', -0.1, 0.3); mano('R', -0.1, 0.3);
      cola(0.05, 25, -0.3);
      bob = sent ? -0.015 : -0.035;
    } else if (act === 'happy') {
      const j = abs(sin(t2 * 6));
      mano('L', -j * 0.8, j * 0.9); mano('R', -j * 0.8, j * 0.9);
      pata('L', j * 0.25, -j * 0.2); pata('R', j * 0.25, -j * 0.2);
      set('head', -0.15, sin(t2 * 3) * 0.2, sin(t2 * 6) * 0.15);
      cola(0.6, 17, 0.15);
      hop = j * 0.11;
    }
  }

  const k = Math.min(1, dt * 12);
  for (const n in T) {
    const b = B[n];
    if (!b) continue;
    const q = R.pose[n] || (R.pose[n] = [0, 0, 0]), v = T[n];
    for (let i = 0; i < 3; i++) q[i] += (v[i] - q[i]) * k;
    b.rotation.set(q[0], q[1], q[2]);
  }
  R.bob = (R.bob || 0) + (bob - (R.bob || 0)) * k;
  B.root.position.y = R.rootY + R.bob;
  p.inner.position.y = hop;
  p.inner.rotation.set(0, p.inner.rotation.y * 0.9, 0);
  p.inner.scale.set(1, 1, 1);
}
