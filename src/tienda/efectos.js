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
   Cada una devuelve giros que se SUMAN a la pose del momento. L/R: brazo estirado hacia arriba = z -2.6 / +2.6. */
const S = Math.sin, PI = Math.PI;
const suave = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const agachado = (k) => ({ thigh_L: [-0.55 * k, 0, 0], thigh_R: [-0.55 * k, 0, 0], shin_L: [1.0 * k, 0, 0], shin_R: [1.0 * k, 0, 0], foot_L: [-0.42 * k, 0, 0], foot_R: [-0.42 * k, 0, 0], spine: [0.22 * k, 0, 0] });
function mezclar(...partes) {
  const o = {};
  for (const p of partes) for (const k in p) { const v = p[k]; o[k] = o[k] ? o[k].map((a, i) => a + v[i]) : v.slice(); }
  return o;
}
export const CLIPS = {
  saludo: { dur: 2.6, f(k) {
    const e = suave(0, 0.18, k) * (1 - suave(0.82, 1, k)), w = S(k * PI * 9) * e;
    return { dy: Math.abs(S(k * PI * 4)) * 0.06 * e, huesos: mezclar(agachado(0.12 * e * Math.abs(S(k * PI * 4))),
      { upper_arm_R: [-0.3 * e, 0, 2.3 * e], forearm_R: [-0.5 * e, 0, 0.45 * w], upper_arm_L: [0, 0, -0.35 * e], spine: [0, 0, 0.08 * e], head: [0, 0.15 * w, -0.12 * e] }) };
  } },
  baile: { dur: 4.2, f(k) {
    const e = suave(0, 0.12, k) * (1 - suave(0.88, 1, k)), a = k * PI * 8, l = S(a) * e, r = S(a + PI) * e;
    return { dy: Math.abs(S(a)) * 0.09 * e, yaw: S(a * 0.5) * 0.45 * e, huesos: mezclar(agachado(0.18 * e + 0.14 * Math.abs(l)), {
      upper_arm_L: [-0.6 * e, 0, (-1.2 - 0.9 * l) * e], upper_arm_R: [-0.6 * e, 0, (1.2 + 0.9 * r) * e], forearm_L: [-0.9 * e, 0, 0], forearm_R: [-0.9 * e, 0, 0],
      spine: [0, 0.22 * l, 0.14 * l], chest: [0, -0.12 * l, 0], head: [0, 0, -0.14 * l], thigh_L: [-0.3 * Math.max(0, l), 0, 0.1 * e], thigh_R: [-0.3 * Math.max(0, r), 0, -0.1 * e] }) };
  } },
  salto: { dur: 2.2, f(k) {
    const carga = suave(0, 0.22, k) * (1 - suave(0.22, 0.34, k)), aire = suave(0.24, 0.34, k) * (1 - suave(0.7, 0.8, k)), caida = suave(0.72, 0.82, k) * (1 - suave(0.86, 1, k));
    const h = k > 0.26 && k < 0.78 ? S(((k - 0.26) / 0.52) * PI) : 0;
    return { dy: h * 0.85, yaw: suave(0.28, 0.76, k) * PI * 2, huesos: mezclar(agachado(carga + caida * 0.8), {
      upper_arm_L: [0.5 * carga, 0, -2.5 * aire - 0.4 * caida], upper_arm_R: [0.5 * carga, 0, 2.5 * aire + 0.4 * caida],
      thigh_L: [-0.7 * aire, 0, 0], shin_L: [1.2 * aire, 0, 0], thigh_R: [0.25 * aire, 0, 0], shin_R: [0.5 * aire, 0, 0], head: [-0.2 * aire, 0, 0] }) };
  } },
  triunfo: { dur: 3, f(k) {
    const e = suave(0.08, 0.22, k) * (1 - suave(0.86, 1, k)), carga = suave(0, 0.08, k) * (1 - suave(0.08, 0.2, k)), salto = Math.abs(S(k * PI * 5)) * e;
    return { dy: salto * 0.28, huesos: mezclar(agachado(carga + (1 - Math.abs(S(k * PI * 5))) * 0.3 * e), {
      upper_arm_L: [-0.2 * e, 0, -2.55 * e], upper_arm_R: [-0.2 * e, 0, 2.55 * e], forearm_L: [-0.3 * salto, 0, 0], forearm_R: [-0.3 * salto, 0, 0], chest: [-0.14 * e, 0, 0], head: [-0.22 * e, 0, 0] }) };
  } },
  reverencia: { dur: 2.8, f(k) {
    const e = suave(0.1, 0.38, k) * (1 - suave(0.66, 0.9, k));
    return { dy: -0.04 * e, huesos: { spine: [0.5 * e, 0, 0], chest: [0.28 * e, 0, 0], head: [0.2 * e, 0, 0], upper_arm_R: [-0.9 * e, 0, -0.35 * e], forearm_R: [-1.1 * e, 0, 0],
      upper_arm_L: [0.35 * e, 0, -1.0 * e], thigh_L: [-0.35 * e, 0, 0], shin_L: [0.4 * e, 0, 0], thigh_R: [0.3 * e, 0, -0.08 * e], shin_R: [0.15 * e, 0, 0] } };
  } },
  // poses de exhibición: una distinta por héroe (las de arriba las usan los gestos)
  jaguar: { dur: 3.6, f(k) { // acecha agazapado, salta al frente y ruge
    const acecho = suave(0, 0.2, k) * (1 - suave(0.34, 0.42, k)), rugido = suave(0.4, 0.5, k) * (1 - suave(0.84, 1, k)), t = S(k * PI * 26) * rugido;
    return { dy: -0.2 * acecho + 0.45 * S(Math.min(1, Math.max(0, (k - 0.36) / 0.14)) * PI), huesos: mezclar(agachado(1.1 * acecho + 0.35 * rugido),
      { spine: [0.35 * acecho - 0.1 * rugido, 0.2 * S(k * PI * 8) * acecho, 0], head: [-0.25 * acecho - 0.45 * rugido, 0.03 * t, 0], chest: [-0.2 * rugido, 0, 0],
        upper_arm_L: [-0.9 * acecho - 0.5 * rugido, 0, -0.35 * acecho - 1.15 * rugido], upper_arm_R: [-0.5 * acecho - 0.5 * rugido, 0, 0.35 * acecho + 1.15 * rugido], forearm_L: [-0.9 * acecho - 1.1 * rugido, 0, 0.05 * t], forearm_R: [-0.9 * acecho - 1.1 * rugido, 0, -0.05 * t] }) };
  } },
  invierno: { dur: 3.4, f(k) { // pirueta sobre hielo y pose con una pierna atrás
    const giro = suave(0.08, 0.55, k), e = suave(0.05, 0.2, k) * (1 - suave(0.86, 1, k)), pose = suave(0.55, 0.66, k) * (1 - suave(0.86, 1, k));
    return { dy: 0.18 * S(giro * PI), yaw: giro * PI * 4, huesos: { upper_arm_L: [0, 0, -1.5 * e - 0.5 * pose], upper_arm_R: [-0.6 * pose, 0, 1.2 * e], forearm_R: [-1.2 * pose, 0, 0],
      thigh_R: [0.85 * pose + 0.3 * e, 0, -0.1 * e], shin_R: [0.5 * pose + 0.6 * e * (1 - pose), 0, 0], spine: [0.12 * pose, 0, 0.1 * pose], head: [-0.2 * pose, 0.25 * pose, -0.12 * pose] } };
  } },
  titan: { dur: 3.8, f(k) { // dos pisotones y golpes en el pecho
    const p1 = suave(0.02, 0.16, k) * (1 - suave(0.16, 0.22, k)), p2 = suave(0.22, 0.34, k) * (1 - suave(0.34, 0.4, k)), e = suave(0.42, 0.5, k) * (1 - suave(0.86, 1, k)), g = Math.max(0, S(k * PI * 22)) * e, g2 = Math.max(0, -S(k * PI * 22)) * e;
    return { dy: -0.08 * e, huesos: mezclar(agachado(0.45 * e), { thigh_L: [-1.1 * p1, 0, 0.1 * p1], shin_L: [1.3 * p1, 0, 0], thigh_R: [-1.1 * p2, 0, -0.1 * p2], shin_R: [1.3 * p2, 0, 0], chest: [-0.22 * e, 0.12 * (g - g2), 0], head: [-0.35 * e, 0, 0],
      upper_arm_L: [-0.5 * e - 0.45 * g, 0, -0.75 * e + 0.35 * g], upper_arm_R: [-0.5 * e - 0.45 * g2, 0, 0.75 * e - 0.35 * g2], forearm_L: [-1.5 * e - 0.4 * g, 0, 0], forearm_R: [-1.5 * e - 0.4 * g2, 0, 0] }) };
  } },
  vuelo: { dur: 4.2, f(k) { // toma impulso, se eleva batiendo los brazos y planea
    const carga = suave(0, 0.14, k) * (1 - suave(0.14, 0.24, k)), aire = suave(0.16, 0.34, k) * (1 - suave(0.8, 0.94, k)), bat = S(k * PI * 14) * aire * (1 - suave(0.55, 0.62, k));
    return { dy: 0.38 * aire + 0.05 * bat - 0.1 * carga, yaw: 0.5 * S(k * PI * 2) * aire, huesos: mezclar(agachado(carga), { upper_arm_L: [0.2 * aire, 0, -1.55 * aire - 0.6 * bat], upper_arm_R: [0.2 * aire, 0, 1.55 * aire + 0.6 * bat], forearm_L: [0, 0, -0.35 * bat], forearm_R: [0, 0, 0.35 * bat],
      chest: [-0.2 * aire, 0, 0], head: [-0.22 * aire, 0, 0], thigh_L: [-0.3 * aire, 0, 0], shin_L: [0.7 * aire, 0, 0], thigh_R: [0.2 * aire, 0, 0], shin_R: [0.35 * aire, 0, 0] }) };
  } },
  lince: { dur: 3.6, f(k) { // se estira como un felino, zarpazo y reverencia
    const estira = suave(0, 0.18, k) * (1 - suave(0.28, 0.38, k)), z1 = suave(0.38, 0.46, k) * (1 - suave(0.46, 0.56, k)), z2 = suave(0.54, 0.62, k) * (1 - suave(0.62, 0.72, k)), r = suave(0.72, 0.8, k) * (1 - suave(0.9, 1, k));
    return { dy: -0.06 * (z1 + z2), huesos: mezclar(agachado(0.5 * (z1 + z2)), { spine: [-0.28 * estira + 0.5 * r, 0.35 * (z1 - z2), 0], head: [-0.2 * estira + 0.2 * r, -0.2 * (z1 - z2), 0.15 * estira],
      upper_arm_L: [-0.2 * estira - 1.5 * z2, 0, -2.4 * estira - 0.6 * r], upper_arm_R: [-0.2 * estira - 1.5 * z1, 0, 2.4 * estira + 0.4 * r], forearm_L: [-0.6 * z2 - 0.9 * r, 0, 0], forearm_R: [-0.6 * z1 - 0.9 * r, 0, 0], thigh_R: [0.3 * r, 0, 0] }) };
  } },
  zambullida: { dur: 3.8, f(k) { // nada en el aire y sale con un salto en barril
    const n = suave(0, 0.1, k) * (1 - suave(0.5, 0.6, k)), a = k * PI * 12, salto = k > 0.6 && k < 0.82 ? S(((k - 0.6) / 0.22) * PI) : 0, fin = suave(0.8, 0.86, k) * (1 - suave(0.92, 1, k));
    return { dy: 0.05 * S(a) * n + 0.38 * salto, yaw: suave(0.6, 0.82, k) * PI * 2, huesos: mezclar(agachado(fin * 0.6), { spine: [0.3 * n, 0.25 * S(a * 0.5) * n, 0], head: [-0.3 * n, 0, 0.1 * S(a * 0.5) * n],
      upper_arm_L: [(-1.2 - S(a) * 1.0) * n, 0, -0.6 * n - 2.4 * salto - 0.9 * fin], upper_arm_R: [(-1.2 + S(a) * 1.0) * n, 0, 0.6 * n + 2.4 * salto + 0.9 * fin], thigh_L: [0.3 * S(a) * n, 0, 0], thigh_R: [-0.3 * S(a) * n, 0, 0], shin_L: [0.3 * n + 0.8 * salto, 0, 0], shin_R: [0.3 * n + 0.8 * salto, 0, 0] }) };
  } },
  fenec: { dur: 4, f(k) { // danza de las dunas: cadera, manos en alto y media vuelta
    const e = suave(0, 0.12, k) * (1 - suave(0.88, 1, k)), a = k * PI * 7, l = S(a) * e;
    return { dy: (Math.abs(S(a)) * 0.05 - 0.05) * e, yaw: suave(0.3, 0.5, k) * PI * 2 + 0.35 * S(a * 0.5) * e, huesos: mezclar(agachado(0.2 * e), { spine: [0, 0.18 * l, 0.24 * l], chest: [0, -0.1 * l, -0.18 * l], head: [0, 0, -0.2 * l],
      upper_arm_L: [-0.3 * e, 0, (-1.9 - 0.45 * S(a)) * e], upper_arm_R: [-0.3 * e, 0, (1.9 - 0.45 * S(a)) * e], forearm_L: [-0.5 * e, 0, (-0.6 + 0.5 * S(a + 1)) * e], forearm_R: [-0.5 * e, 0, (0.6 + 0.5 * S(a + 1)) * e], thigh_L: [-0.35 * Math.max(0, l), 0, 0.12 * e], shin_L: [0.4 * Math.max(0, l), 0, 0] }) };
  } },
  estelar: { dur: 4.4, f(k) { // ascensión lenta, brazos abiertos y aterrizaje de rodilla
    const sube = suave(0.08, 0.42, k) * (1 - suave(0.66, 0.78, k)), rod = suave(0.76, 0.82, k) * (1 - suave(0.9, 1, k));
    return { dy: 0.42 * sube + 0.03 * S(k * PI * 8) * sube - 0.22 * rod, huesos: mezclar(agachado(rod), { upper_arm_L: [-0.3 * sube, 0, -1.25 * sube], upper_arm_R: [-0.3 * sube - 0.9 * rod, 0, 1.25 * sube], forearm_L: [-0.5 * sube, 0, -0.5 * sube], forearm_R: [-0.5 * sube - 0.6 * rod, 0, 0.5 * sube],
      chest: [-0.3 * sube, 0, 0], head: [-0.35 * sube + 0.3 * rod, 0, 0], thigh_L: [-0.5 * sube, 0, 0], shin_L: [0.9 * sube, 0, 0], thigh_R: [0.15 * sube, 0, 0], shin_R: [0.25 * sube, 0, 0] }) };
  } },
  guerrero: { dur: 3, f(k) {
    const e = suave(0.08, 0.3, k) * (1 - suave(0.8, 1, k)), golpe = suave(0.3, 0.4, k) * (1 - suave(0.6, 0.8, k));
    return { dy: -0.14 * e, yaw: -0.35 * e, huesos: { thigh_L: [-0.95 * e, 0, 0.15 * e], shin_L: [1.05 * e, 0, 0], thigh_R: [0.45 * e, 0, -0.2 * e], shin_R: [0.4 * e, 0, 0],
      spine: [0.16 * e, 0.25 * e, 0], chest: [-0.2 * golpe, 0, 0], head: [-0.3 * golpe - 0.05 * e, -0.25 * e, 0],
      upper_arm_L: [-1.35 * e, 0, -0.35 * e - 0.6 * golpe], forearm_L: [-0.4 * e, 0, 0], upper_arm_R: [0.55 * e, 0, 0.7 * e + 0.8 * golpe], forearm_R: [-1.2 * e, 0, 0] } };
  } },
  heroica: { dur: 3.2, f(k) {
    const rodilla = suave(0, 0.2, k) * (1 - suave(0.3, 0.5, k)), alto = suave(0.34, 0.52, k) * (1 - suave(0.85, 1, k));
    return { dy: -0.22 * rodilla + 0.12 * alto + S(k * PI * 6) * 0.02 * alto, huesos: mezclar(agachado(rodilla * 1.15), {
      upper_arm_R: [-0.15 * alto, 0, 2.7 * alto], upper_arm_L: [-0.5 * rodilla, 0, -0.55 * alto], forearm_L: [-1.3 * alto, 0, 0], chest: [-0.18 * alto, 0, 0], head: [0.2 * rodilla - 0.28 * alto, 0, 0], thigh_R: [-0.35 * alto, 0, 0], shin_R: [0.55 * alto, 0, 0] }) };
  } },
};

// aplica una coreografía encima de la animación del fotograma y permite deshacerlo exactamente
export class Coreografia {
  constructor() { this.guardado = []; this.clip = null; this.t = 0; this.model = null; }
  iniciar(model, clip) { this.restaurar(); this.model = model; this.clip = CLIPS[clip] || null; this.t = 0; }
  parar() { this.restaurar(); this.clip = null; }
  get activa() { return !!this.clip; }
  restaurar() {
    for (const [o, q] of this.guardado) o.quaternion.copy(q);
    this.guardado.length = 0;
    if (this.raiz) { const [r, y, ry] = this.raiz; r.position.y = y; r.rotation.y = ry; this.raiz = null; }
  }
  aplicar(dt, repetir = false) {
    if (!this.clip || !this.model) return;
    this.t += dt;
    let k = this.t / this.clip.dur;
    if (k >= 1) { if (!repetir) { this.clip = null; return; } this.t = 0; k = 0; }
    const p = this.clip.f(k), B = this.model.bones || {}, e = new THREE.Euler(), q = new THREE.Quaternion();
    for (const n in p.huesos) { const b = B[n]; if (!b) continue; const v = p.huesos[n]; this.guardado.push([b, b.quaternion.clone()]); b.quaternion.premultiply(q.setFromEuler(e.set(v[0], v[1], v[2]))); }
    const r = this.model.root;
    this.raiz = [r, r.position.y, r.rotation.y];
    r.position.y += p.dy || 0; r.rotation.y += p.yaw || 0;
  }
}
