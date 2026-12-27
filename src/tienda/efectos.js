// EFECTOS COSMÉTICOS: recoloreado por shader, auras, estelas y coreografías. Nada de esto toca geometrías,
// esqueletos, colisiones ni estadísticas, y es independiente de los VFX de los poderes.
import * as THREE from 'three';

/* ---------- RECOLOREADO ---------- */
const relojes = { value: 0 };
export const avanzarReloj = (dt) => { relojes.value += dt; };

function uniformes(m) {
  if (m.userData.nx) return m.userData.nx;
  const U = { uNxMix: { value: 0 }, uNxA: { value: new THREE.Color() }, uNxB: { value: new THREE.Color() }, uNxC: { value: new THREE.Color() }, uNxBrillo: { value: 0 }, uNxBarrido: { value: 0 }, uNxIris: { value: 0 }, uNxMetal: { value: -1 }, uNxRugo: { value: -1 }, uNxT: relojes };
  Object.defineProperty(m.userData, 'nx', { value: U, enumerable: false, configurable: true });
  const antes = m.onBeforeCompile, clave = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    if (antes) antes.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = 'uniform float uNxMix, uNxBrillo, uNxBarrido, uNxIris, uNxMetal, uNxRugo, uNxT;\nuniform vec3 uNxA, uNxB, uNxC;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float l = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float k = pow(clamp(l, 0.0, 1.0), 0.55);
        vec3 g = k < 0.5 ? mix(uNxA, uNxB, k * 2.0) : mix(uNxB, uNxC, k * 2.0 - 1.0);
        vec3 iris = 0.5 + 0.5 * cos(6.2831 * (k * 0.9 + uNxT * 0.12 + vec3(0.0, 0.33, 0.67)));
        g = mix(g, iris * (0.35 + 0.65 * k), uNxIris * smoothstep(0.15, 0.75, k));
        diffuseColor.rgb = mix(diffuseColor.rgb, g, uNxMix);
      }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n      if (uNxMetal >= 0.0) metalnessFactor = uNxMetal;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n      if (uNxRugo >= 0.0) roughnessFactor = uNxRugo;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float borde = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.6);
        float onda = smoothstep(0.93, 1.0, sin(vViewPosition.y * 5.0 - uNxT * 2.2));
        totalEmissiveRadiance += uNxC * (borde * uNxBrillo + onda * uNxBarrido * 0.35);
      }`);
  };
  m.customProgramCacheKey = () => (clave ? clave.call(m) : '') + 'nx2';
  m.needsUpdate = true;
  return U;
}

// piel = null → aspecto original. Solo parchea materiales cuando hace falta.
export function pintar(mallas, piel) {
  for (const o of mallas) for (const m of [].concat(o.material || [])) {
    if (!m || !(m.isMeshStandardMaterial || m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) continue;
    if (!piel) { if (m.userData.nx) { const U = m.userData.nx; U.uNxMix.value = U.uNxBrillo.value = U.uNxBarrido.value = U.uNxIris.value = 0; U.uNxMetal.value = U.uNxRugo.value = -1; } continue; }
    const U = uniformes(m);
    U.uNxA.value.set(piel.a); U.uNxB.value.set(piel.b); U.uNxC.value.set(piel.c);
    U.uNxMix.value = piel.mezcla; U.uNxBrillo.value = piel.brillo * 0.55; U.uNxBarrido.value = piel.barrido * 0.6; U.uNxIris.value = piel.iris;
    U.uNxMetal.value = piel.metal ?? -1; U.uNxRugo.value = piel.rugo ?? -1;
  }
}
// piel del cuerpo del héroe: solo sus mallas con esqueleto (las armas van aparte)
export function cuerpo(model) {
  if (!model._nxCuerpo) { const l = []; model.root.traverse((o) => { if (o.isSkinnedMesh) l.push(o); }); model._nxCuerpo = l; }
  return model._nxCuerpo;
}
export function mallasDe(grupo) { const l = []; grupo.traverse((o) => { if (o.isMesh) l.push(o); }); return l; }

/* ---------- COREOGRAFÍAS (cuerpo entero: piernas, torso, brazos y cabeza) ----------
   Piernas, torso y cabeza son giros que se SUMAN a la pose del momento.
   Los brazos se dan por DIRECCIÓN [hacia fuera, arriba, delante] del brazo y del antebrazo: así salen igual en los ocho
   héroes y no se meten en el cuerpo ni en la cara (cada rig tiene otra postura de partida y sumar giros los cruzaba). */
const S = Math.sin, PI = Math.PI;
const suave = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const agachado = (k) => ({ thigh_L: [-0.55 * k, 0, 0], thigh_R: [-0.55 * k, 0, 0], shin_L: [1.0 * k, 0, 0], shin_R: [1.0 * k, 0, 0], foot_L: [-0.42 * k, 0, 0], foot_R: [-0.42 * k, 0, 0], spine: [0.22 * k, 0, 0] });
function mezclar(...partes) {
  const o = {};
  for (const p of partes) for (const k in p) { const v = p[k]; o[k] = o[k] ? o[k].map((a, i) => a + v[i]) : v.slice(); }
  return o;
}
// un brazo: varias posturas [peso, brazo, antebrazo] que se funden según su peso
function brazo(...capas) {
  const u = [0, 0, 0], f = [0, 0, 0]; let w = 0;
  for (const [p, a, b] of capas) { if (p <= 0) continue; w += p; for (let i = 0; i < 3; i++) { u[i] += a[i] * p; f[i] += b[i] * p; } }
  return w > 0 ? { w: Math.min(1, w), u: u.map((v) => v / w), f: f.map((v) => v / w) } : null;
}
const dos = (...capas) => ({ L: brazo(...capas), R: brazo(...capas) });
// la cola ondula: cada tramo va un poco por detrás del anterior
const cola = (fase, amp, alza) => Object.fromEntries([1, 2, 3, 4, 5].map((n) => ['tail_' + n, [alza * 0.5, amp * S(fase - n * 0.6), 0]]));
// posturas base
const ALTO = [[0.8, 0.6, 0.1], [0.4, 0.92, 0.12]], ABIERTO = [[1, -0.05, 0.1], [0.95, 0.12, 0.25]];
const CADERA = [[0.8, -0.6, -0.1], [0.12, -0.6, 0.55]], ATRAS = [[0.45, -0.75, -0.5], [0.4, -0.85, -0.2]];
const con = (p, b) => [p, b[0], b[1]];

export const CLIPS = {
  saludo: { dur: 4.4, f(k) { // respira, levanta la mano, saluda de lado a lado inclinando la cabeza y vuelve al reposo
    const t = k * 4.4, sube = suave(0.25, 1.05, t) * (1 - suave(3.45, 4.3, t)), toma = suave(0, 0.25, t) * (1 - suave(0.25, 0.7, t));
    const ola = suave(1.0, 1.35, t) * (1 - suave(3.0, 3.4, t)), w = S((t - 1) * PI * 2.3) * ola, w2 = S((t - 1) * PI * 2.3 - 0.7) * ola;
    const venia = suave(2.95, 3.25, t) * (1 - suave(3.45, 3.9, t)); // pequeña inclinación de despedida
    return { dy: 0.012 * S(t * PI * 2) * sube, yaw: -0.14 * sube,
      huesos: mezclar(agachado(0.1 * toma + 0.04 * sube), { spine: [0.05 * venia, -0.06 * sube, 0.05 * sube + 0.025 * w2], chest: [-0.07 * sube, 0.1 * sube, 0.03 * w2],
        neck: [0.05 * sube + 0.1 * venia, 0, -0.05 * sube], head: [0.07 * sube + 0.14 * venia, 0.16 * sube, -0.13 * sube - 0.04 * w2] }, cola(t * 2.6, 0.13 * sube, -0.05 * sube)),
      brazos: { R: brazo([sube, [0.72, -0.5 + 0.05 * w2, 0.48], [0.34 + 0.42 * w, 0.9, 0.26]]), L: brazo([sube, [0.5, -0.86, 0.06], [0.34, -0.9, 0.26]]) },
      manos: { R: { w: sube, palma: [0.3 * w2, 0, 1] } } };
  } },
  baile: { dur: 10, f(k) { // vaivén, ondas de brazos, paso lateral, giro, flotada sin gravedad y pose final
    const t = k * 10, tramo = (a, b, c = 0.35) => suave(a - c, a + c, t) * (1 - suave(b - c, b + c, t));
    const entra = suave(0, 0.7, t), sale = 1 - suave(9.3, 10, t), e = entra * sale;
    const ritmo = tramo(0.5, 3.4), paso = tramo(3.4, 4.6, 0.3), giro = tramo(4.6, 5.7, 0.3), flota = tramo(5.9, 7.6, 0.45), pose = tramo(8.0, 9.6, 0.3);
    const a = t * PI * 1.5, l = S(a), bote = Math.abs(S(a));
    const toma = tramo(5.6, 5.9, 0.2), cae = tramo(7.6, 7.95, 0.2), lento = t * PI * 0.9;
    // cada brazo dibuja un círculo, el izquierdo con medio compás de retraso
    const onda = (q) => [[0.82, -0.12 + 0.55 * S(q), 0.34 + 0.32 * Math.cos(q)], [0.5 + 0.34 * Math.cos(q - 1), 0.18 + 0.72 * S(q - 1), 0.56]];
    const flor = (q) => [[0.9, 0.12 + 0.28 * S(q), 0.28], [0.72, 0.5 + 0.38 * S(q - 1.2), 0.42]];
    const dy = 0.035 * bote * ritmo + 0.07 * Math.abs(S((t - 3.4) * PI * 1.65)) * paso + 0.1 * S(PI * suave(4.55, 5.75, t)) + flota * (0.24 + 0.04 * S(lento * 2)) - 0.03 * pose;
    return { dy, dx: 0.3 * S((t - 3.4) * PI / 1.2) * paso, yaw: PI * 2 * suave(4.5, 5.75, t) + 0.3 * S(a * 0.5) * ritmo + 0.3 * flota * S(lento) - 0.22 * pose,
      huesos: mezclar(agachado(0.22 * toma + 0.26 * cae + ritmo * (0.1 + 0.12 * bote) + 0.1 * e + 0.08 * paso), {
        spine: [-0.07 * flota, 0.22 * l * ritmo, 0.13 * l * ritmo + 0.09 * flota * S(lento) - 0.11 * pose],
        chest: [-0.08 * flota, -0.14 * l * ritmo + 0.08 * flota * S(lento - 1), 0.09 * S(a * 2) * ritmo - 0.06 * pose],
        neck: [0, 0.08 * l * ritmo, -0.05 * l * ritmo], head: [-0.16 * flota + 0.05 * bote * ritmo, 0.18 * S(a * 0.5) * ritmo + 0.15 * pose, -0.13 * l * ritmo + 0.1 * flota * S(lento) + 0.17 * pose],
        thigh_L: [-0.3 * Math.max(0, l) * ritmo - 0.6 * paso * Math.max(0, S((t - 3.4) * PI * 1.65)) - 0.62 * flota, 0, 0.06 * e + 0.1 * flota + 0.04 * pose],
        thigh_R: [-0.3 * Math.max(0, -l) * ritmo - 0.6 * paso * Math.max(0, -S((t - 3.4) * PI * 1.65)) + 0.18 * flota - 0.2 * pose, 0, -0.06 * e - 0.1 * flota - 0.2 * pose],
        shin_L: [0.3 * Math.max(0, l) * ritmo + 0.95 * flota, 0, 0], shin_R: [0.3 * Math.max(0, -l) * ritmo + 0.4 * flota + 0.18 * pose, 0, 0],
      }, cola(a, 0.2 * (ritmo + paso) + 0.07 * flota, -0.16 * flota - 0.08 * pose)),
      brazos: {
        L: brazo([ritmo * e, ...onda(a * 0.8 + PI)], [paso, ...flor(a + PI)], [giro, ...ABIERTO], [flota, ...flor(lento + 2)], [pose, ...CADERA]),
        R: brazo([ritmo * e, ...onda(a * 0.8)], [paso, ...flor(a)], [giro, [0.45, 0.88, 0.14], [0.12, 0.99, 0.1]], [flota, ...flor(lento)], [pose, [0.78, 0.5, 0.36], [0.42, 0.86, 0.28]]),
      },
      manos: { L: { w: e * 0.85, palma: [-0.35 * S(a * 0.8 + PI), 0.25, 1] }, R: { w: e * 0.85, palma: [-0.35 * S(a * 0.8), 0.25, 1] } } };
  } },
  salto: { dur: 2.2, f(k) {
    const carga = suave(0, 0.22, k) * (1 - suave(0.22, 0.34, k)), aire = suave(0.24, 0.34, k) * (1 - suave(0.7, 0.8, k)), caida = suave(0.72, 0.82, k) * (1 - suave(0.86, 1, k));
    const h = k > 0.26 && k < 0.78 ? S(((k - 0.26) / 0.52) * PI) : 0;
    return { dy: h * 0.35, yaw: suave(0.28, 0.76, k) * PI * 2, huesos: mezclar(agachado(carga + caida * 0.8), { thigh_L: [-0.7 * aire, 0, 0], shin_L: [1.2 * aire, 0, 0], thigh_R: [0.25 * aire, 0, 0], shin_R: [0.5 * aire, 0, 0], head: [-0.2 * aire, 0, 0] }),
      brazos: dos(con(carga, ATRAS), con(aire, ALTO), con(caida * 0.7, ABIERTO)) };
  } },
  triunfo: { dur: 3, f(k) {
    const e = suave(0.08, 0.22, k) * (1 - suave(0.86, 1, k)), carga = suave(0, 0.08, k) * (1 - suave(0.08, 0.2, k)), salto = Math.abs(S(k * PI * 5)) * e;
    return { dy: salto * 0.18, huesos: mezclar(agachado(carga + (1 - Math.abs(S(k * PI * 5))) * 0.3 * e), { chest: [-0.14 * e, 0, 0], head: [-0.22 * e, 0, 0] }),
      brazos: dos(con(e, ALTO), [salto * 0.3, [0.95, 0.3, 0.2], [0.7, 0.7, 0.2]]) };
  } },
  reverencia: { dur: 2.8, f(k) {
    const e = suave(0.1, 0.38, k) * (1 - suave(0.66, 0.9, k));
    return { dy: -0.04 * e, huesos: { spine: [0.42 * e, 0, 0], chest: [0.22 * e, 0, 0], head: [0.15 * e, 0, 0], thigh_L: [-0.35 * e, 0, 0], shin_L: [0.4 * e, 0, 0], thigh_R: [0.3 * e, 0, -0.08 * e], shin_R: [0.15 * e, 0, 0] },
      brazos: { R: brazo([e, [0.55, -0.6, 0.6], [-0.3, 0.15, 0.95]]), L: brazo([e, [0.85, -0.45, -0.25], [0.9, -0.35, -0.2]]) } };
  } },
  // poses de exhibición: una distinta por héroe (las de arriba las usan los gestos)
  jaguar: { dur: 3.6, f(k) { // acecha agazapado, salta al frente y ruge
    const acecho = suave(0, 0.2, k) * (1 - suave(0.34, 0.42, k)), rugido = suave(0.4, 0.5, k) * (1 - suave(0.84, 1, k)), t = S(k * PI * 26) * rugido;
    const zarpas = [acecho, [0.6, -0.55, 0.65], [0.3, -0.15, 1]], ruge = [rugido, [0.9, -0.2, 0.2], [0.6, 0.7 + 0.08 * t, 0.45]];
    return { dy: -0.2 * acecho + 0.22 * S(Math.min(1, Math.max(0, (k - 0.36) / 0.14)) * PI), huesos: mezclar(agachado(1.1 * acecho + 0.35 * rugido),
      { spine: [0.3 * acecho - 0.1 * rugido, 0.2 * S(k * PI * 8) * acecho, 0], head: [-0.25 * acecho - 0.4 * rugido, 0.03 * t, 0], chest: [-0.2 * rugido, 0, 0] }),
      brazos: dos(zarpas, ruge) };
  } },
  invierno: { dur: 3.4, f(k) { // pirueta sobre hielo y pose con una pierna atrás
    const giro = suave(0.08, 0.55, k), e = suave(0.05, 0.2, k) * (1 - suave(0.86, 1, k)), pose = suave(0.55, 0.66, k) * (1 - suave(0.86, 1, k)), g = Math.max(0, e - pose);
    return { dy: 0.1 * S(giro * PI), yaw: giro * PI * 4, huesos: { thigh_R: [0.85 * pose + 0.3 * e, 0, -0.1 * e], shin_R: [0.5 * pose + 0.6 * e * (1 - pose), 0, 0], spine: [0.12 * pose, 0, 0.1 * pose], head: [-0.2 * pose, 0.25 * pose, -0.12 * pose] },
      brazos: { L: brazo(con(g, ABIERTO), [pose, [0.9, 0.4, -0.3], [0.85, 0.5, -0.3]]), R: brazo(con(g, ABIERTO), [pose, [0.65, -0.35, 0.7], [0.25, 0.35, 0.9]]) } };
  } },
  titan: { dur: 3.8, f(k) { // dos pisotones y golpes en el pecho
    const p1 = suave(0.02, 0.16, k) * (1 - suave(0.16, 0.22, k)), p2 = suave(0.22, 0.34, k) * (1 - suave(0.34, 0.4, k)), e = suave(0.42, 0.5, k) * (1 - suave(0.86, 1, k)), g = Math.max(0, S(k * PI * 22)) * e, g2 = Math.max(0, -S(k * PI * 22)) * e;
    const puno = (v) => [e, [0.85, -0.35, 0.4], [0.3 - 0.45 * v, 0.25, 0.9]];
    return { dy: -0.08 * e, huesos: mezclar(agachado(0.45 * e), { thigh_L: [-1.1 * p1, 0, 0.1 * p1], shin_L: [1.3 * p1, 0, 0], thigh_R: [-1.1 * p2, 0, -0.1 * p2], shin_R: [1.3 * p2, 0, 0], chest: [-0.2 * e, 0.12 * (g - g2), 0], head: [-0.3 * e, 0, 0] }),
      brazos: { L: brazo(puno(g), [p1 + p2, [0.8, -0.5, 0.15], [0.6, -0.4, 0.6]]), R: brazo(puno(g2), [p1 + p2, [0.8, -0.5, 0.15], [0.6, -0.4, 0.6]]) } };
  } },
  vuelo: { dur: 4.2, f(k) { // toma impulso, se eleva batiendo los brazos y planea
    const carga = suave(0, 0.14, k) * (1 - suave(0.14, 0.24, k)), aire = suave(0.16, 0.34, k) * (1 - suave(0.8, 0.94, k)), bat = S(k * PI * 14) * aire * (1 - suave(0.55, 0.62, k));
    return { dy: 0.2 * aire + 0.03 * bat - 0.1 * carga, yaw: 0.5 * S(k * PI * 2) * aire, huesos: mezclar(agachado(carga), { chest: [-0.2 * aire, 0, 0], head: [-0.22 * aire, 0, 0], thigh_L: [-0.3 * aire, 0, 0], shin_L: [0.7 * aire, 0, 0], thigh_R: [0.2 * aire, 0, 0], shin_R: [0.35 * aire, 0, 0] }),
      brazos: dos(con(carga, ATRAS), [aire, [1, 0.1 + 0.4 * bat, -0.1], [1, 0.15 + 0.55 * bat, -0.05]]) };
  } },
  lince: { dur: 3.6, f(k) { // se estira como un felino, zarpazo y reverencia
    const estira = suave(0, 0.18, k) * (1 - suave(0.28, 0.38, k)), z1 = suave(0.38, 0.46, k) * (1 - suave(0.46, 0.56, k)), z2 = suave(0.54, 0.62, k) * (1 - suave(0.62, 0.72, k)), r = suave(0.72, 0.8, k) * (1 - suave(0.9, 1, k));
    const zarpazo = [[0.55, -0.05, 0.85], [0.25, -0.1, 1]], listo = [[0.75, -0.55, 0.25], [0.45, 0.2, 0.85]], saluda = [[0.85, -0.35, 0.2], [0.75, 0.1, 0.6]];
    return { dy: -0.06 * (z1 + z2), huesos: mezclar(agachado(0.5 * (z1 + z2)), { spine: [-0.28 * estira + 0.45 * r, 0.35 * (z1 - z2), 0], head: [-0.2 * estira + 0.2 * r, -0.2 * (z1 - z2), 0.15 * estira], thigh_R: [0.3 * r, 0, 0] }),
      brazos: { L: brazo(con(estira, ALTO), con(z2, zarpazo), con(z1, listo), con(r, saluda)), R: brazo(con(estira, ALTO), con(z1, zarpazo), con(z2, listo), con(r, saluda)) } };
  } },
  zambullida: { dur: 3.8, f(k) { // nada en el aire y sale con un salto en barril
    const n = suave(0, 0.1, k) * (1 - suave(0.5, 0.6, k)), a = k * PI * 12, salto = k > 0.6 && k < 0.82 ? S(((k - 0.6) / 0.22) * PI) : 0, fin = suave(0.8, 0.86, k) * (1 - suave(0.92, 1, k));
    const brazada = (v) => [n, [0.6, 0.65 * v, 0.65], [0.35, 0.65 * v, 0.9]];
    return { dy: 0.04 * S(a) * n + 0.22 * salto, yaw: suave(0.6, 0.82, k) * PI * 2, huesos: mezclar(agachado(fin * 0.6), { spine: [0.25 * n, 0.25 * S(a * 0.5) * n, 0], head: [-0.3 * n, 0, 0.1 * S(a * 0.5) * n], thigh_L: [0.3 * S(a) * n, 0, 0], thigh_R: [-0.3 * S(a) * n, 0, 0], shin_L: [0.3 * n + 0.8 * salto, 0, 0], shin_R: [0.3 * n + 0.8 * salto, 0, 0] }),
      brazos: { L: brazo(brazada(S(a)), con(salto, ALTO), con(fin, ABIERTO)), R: brazo(brazada(-S(a)), con(salto, ALTO), con(fin, ABIERTO)) } };
  } },
  fenec: { dur: 4, f(k) { // danza de las dunas: cadera, manos en alto y media vuelta
    const e = suave(0, 0.12, k) * (1 - suave(0.88, 1, k)), a = k * PI * 7, l = S(a) * e;
    const duna = (v) => [e, [0.92, 0.3 + 0.2 * v, 0.1], [0.35 + 0.25 * S(a + 1), 0.95, 0.15]];
    return { dy: (Math.abs(S(a)) * 0.05 - 0.05) * e, yaw: suave(0.3, 0.5, k) * PI * 2 + 0.35 * S(a * 0.5) * e, huesos: mezclar(agachado(0.2 * e), { spine: [0, 0.18 * l, 0.2 * l], chest: [0, -0.1 * l, -0.14 * l], head: [0, 0, -0.18 * l], thigh_L: [-0.35 * Math.max(0, l), 0, 0.12 * e], shin_L: [0.4 * Math.max(0, l), 0, 0] }),
      brazos: { L: brazo(duna(S(a))), R: brazo(duna(-S(a))) } };
  } },
  estelar: { dur: 4.4, f(k) { // ascensión lenta, brazos abiertos y aterrizaje de rodilla
    const sube = suave(0.08, 0.42, k) * (1 - suave(0.66, 0.78, k)), rod = suave(0.76, 0.82, k) * (1 - suave(0.9, 1, k));
    const abre = [sube, [0.92, -0.2, 0.2], [0.8, 0.35, 0.4]];
    return { dy: 0.22 * sube + 0.02 * S(k * PI * 8) * sube - 0.22 * rod, huesos: mezclar(agachado(rod), { chest: [-0.25 * sube, 0, 0], head: [-0.3 * sube + 0.3 * rod, 0, 0], thigh_L: [-0.5 * sube, 0, 0], shin_L: [0.9 * sube, 0, 0], thigh_R: [0.15 * sube, 0, 0], shin_R: [0.25 * sube, 0, 0] }),
      brazos: { L: brazo(abre, [rod, [0.85, -0.45, -0.2], [0.8, -0.5, 0]]), R: brazo(abre, [rod, [0.55, -0.65, 0.55], [0.2, -0.55, 0.8]]) } };
  } },
  guerrero: { dur: 3, f(k) {
    const e = suave(0.08, 0.3, k) * (1 - suave(0.8, 1, k)), golpe = suave(0.3, 0.4, k) * (1 - suave(0.6, 0.8, k));
    return { dy: -0.14 * e, yaw: -0.35 * e, huesos: { thigh_L: [-0.95 * e, 0, 0.15 * e], shin_L: [1.05 * e, 0, 0], thigh_R: [0.45 * e, 0, -0.2 * e], shin_R: [0.4 * e, 0, 0],
      spine: [0.16 * e, 0.25 * e, 0], chest: [-0.2 * golpe, 0, 0], head: [-0.3 * golpe - 0.05 * e, -0.25 * e, 0] },
      brazos: { L: brazo([Math.max(0, e - golpe), [0.5, -0.1, 0.85], [0.3, 0.05, 0.95]], [golpe, [0.9, 0.25, 0.35], [0.8, 0.45, 0.4]]),
        R: brazo([Math.max(0, e - golpe), [0.85, -0.2, -0.45], [0.4, 0.55, 0.6]], [golpe, [0.85, 0.35, -0.35], [0.55, 0.8, 0.2]]) } };
  } },
  heroica: { dur: 3.2, f(k) {
    const rodilla = suave(0, 0.2, k) * (1 - suave(0.3, 0.5, k)), alto = suave(0.34, 0.52, k) * (1 - suave(0.85, 1, k));
    return { dy: -0.22 * rodilla + 0.08 * alto + S(k * PI * 6) * 0.015 * alto, huesos: mezclar(agachado(rodilla * 1.15), { chest: [-0.18 * alto, 0, 0], head: [0.2 * rodilla - 0.28 * alto, 0, 0], thigh_R: [-0.35 * alto, 0, 0], shin_R: [0.55 * alto, 0, 0] }),
      brazos: { R: brazo(con(alto, ALTO), [rodilla, [0.75, -0.6, 0.25], [0.35, -0.4, 0.85]]), L: brazo(con(alto, CADERA), [rodilla, [0.8, -0.55, 0.15], [0.55, -0.45, 0.6]]) } };
  } },
};

// lleva un hueso a apuntar (desde él hasta su hijo) en la dirección pedida, mezclado con la que ya tenía
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _qp = new THREE.Quaternion();
function apuntar(hueso, hijo, destino, peso) {
  hueso.updateWorldMatrix(true, true);
  _d.subVectors(hijo.getWorldPosition(_b), hueso.getWorldPosition(_a)).normalize();
  const meta = _b.copy(_d).lerp(destino, peso).normalize();
  _q.setFromUnitVectors(_d, meta).multiply(hueso.getWorldQuaternion(_qw));
  hueso.quaternion.copy(hueso.parent.getWorldQuaternion(_qp).invert().multiply(_q));
  hueso.updateWorldMatrix(false, true);
}

// En la postura de enlace (brazos caídos) las palmas miran al cuerpo: con eso se sabe cuál es la cara de la palma
// de cada héroe y se rota el antebrazo sobre su propio eje hasta orientarla. No se añade ni se cambia ninguna pieza.
function palmaLocal(model, s, lado) {
  const c = (model._nxPalma ||= {});
  if (c[s] === undefined) {
    c[s] = null;
    for (const o of cuerpo(model)) {
      const i = o.skeleton.bones.indexOf(model.bones['hand_' + s]);
      if (i < 0) continue;
      c[s] = new THREE.Vector3(-lado, 0, 0).transformDirection(o.bindMatrixInverse).transformDirection(o.skeleton.boneInverses[i]);
      break;
    }
  }
  return c[s];
}
function girarPalma(model, s, lado, antebrazo, mano, destino, peso) {
  const local = palmaLocal(model, s, lado);
  if (!local) return;
  antebrazo.updateWorldMatrix(true, true);
  const eje = mano.getWorldPosition(_b).sub(antebrazo.getWorldPosition(_a)).normalize();
  const hay = local.clone().applyQuaternion(mano.getWorldQuaternion(_qw)).projectOnPlane(eje).normalize();
  const meta = destino.clone().projectOnPlane(eje).normalize();
  const ang = Math.atan2(_d.crossVectors(hay, meta).dot(eje), hay.dot(meta));
  _q.setFromAxisAngle(eje, ang * peso).multiply(antebrazo.getWorldQuaternion(_qw));
  antebrazo.quaternion.copy(antebrazo.parent.getWorldQuaternion(_qp).invert().multiply(_q));
  antebrazo.updateWorldMatrix(false, true);
}

// aplica una coreografía encima de la animación del fotograma y permite deshacerlo exactamente
export class Coreografia {
  constructor() { this.guardado = []; this.clip = null; this.t = 0; this.model = null; }
  iniciar(model, clip) { this.restaurar(); this.model = model; this.clip = CLIPS[clip] || null; this.t = 0; }
  parar() { this.restaurar(); this.clip = null; }
  get activa() { return !!this.clip; }
  restaurar() {
    for (let i = this.guardado.length - 1; i >= 0; i--) this.guardado[i][0].quaternion.copy(this.guardado[i][1]);
    this.guardado.length = 0;
    if (this.raiz) { const [r, y, ry, x, z] = this.raiz; r.position.x -= x; r.position.z -= z; r.position.y = y; r.rotation.y = ry; this.raiz = null; }
  }
  aplicar(dt, repetir = false) {
    if (!this.clip || !this.model) return;
    this.t += dt;
    let k = this.t / this.clip.dur;
    if (k >= 1) { if (!repetir) { this.clip = null; return; } this.t = 0; k = 0; }
    const p = this.clip.f(k), B = this.model.bones || {}, e = new THREE.Euler(), q = new THREE.Quaternion();
    for (const n in p.huesos) { const b = B[n]; if (!b) continue; const v = p.huesos[n]; this.guardado.push([b, b.quaternion.clone()]); b.quaternion.premultiply(q.setFromEuler(e.set(v[0], v[1], v[2]))); }
    const r = this.model.root;
    // paso lateral: a la derecha o izquierda del héroe
    const x = (p.dx || 0) * Math.cos(r.rotation.y), z = -(p.dx || 0) * Math.sin(r.rotation.y);
    this.raiz = [r, r.position.y, r.rotation.y, x, z];
    r.position.x += x; r.position.z += z; r.position.y += p.dy || 0; r.rotation.y += p.yaw || 0;
    this.brazos(p, B, r);
    // las colas se apartan también de la postura del gesto (se deshace junto con ella)
    if (this.model.colas) this.model.colas.separar(dt, 'gesto', (b) => this.guardado.push([b, b.quaternion.clone()]));
  }
  brazos(p, B, r) {
    if (!p.brazos) return;
    r.updateWorldMatrix(true, true);
    const giro = r.getWorldQuaternion(new THREE.Quaternion());
    // el torso se inclina y gira: los brazos le acompañan
    const sp = p.huesos.spine || [0, 0, 0], ch = p.huesos.chest || [0, 0, 0];
    const torso = new THREE.Euler(sp[0] + ch[0], sp[1] + ch[1], sp[2] + ch[2]), t = new THREE.Vector3();
    for (const s of ['L', 'R']) {
      const a = p.brazos[s], u = B['upper_arm_' + s], f = B['forearm_' + s], m = B['hand_' + s];
      if (!a || !u || !f || !m) continue;
      // hacia qué lado queda «fuera» en este héroe
      const lado = Math.sign(r.worldToLocal(u.getWorldPosition(t)).x) || (s === 'L' ? 1 : -1);
      for (const [hueso, hijo, d] of [[u, f, a.u], [f, m, a.f]]) {
        this.guardado.push([hueso, hueso.quaternion.clone()]);
        apuntar(hueso, hijo, t.set(d[0] * lado, d[1], d[2]).normalize().applyEuler(torso).applyQuaternion(giro), a.w);
      }
      // muñeca: se gira el antebrazo del propio héroe para que la palma de SU mano mire hacia donde pide el gesto
      const mano = p.manos?.[s];
      if (mano && mano.w > 0) girarPalma(this.model, s, lado, f, m, t.set(mano.palma[0] * lado, mano.palma[1], mano.palma[2]).normalize().applyEuler(torso).applyQuaternion(giro), Math.min(1, mano.w));
    }
  }
}
