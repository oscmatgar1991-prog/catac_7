// EFECTOS COSMÉTICOS: recoloreado por shader, auras, estelas y coreografías. Nada de esto toca geometrías,
// esqueletos, colisiones ni estadísticas, y es independiente de los VFX de los poderes.
import * as THREE from 'three';

/* ---------- RECOLOREADO ---------- */
const relojes = { value: 0 };
export const avanzarReloj = (dt) => { relojes.value += dt; };

function uniformes(m) {
  if (m.userData.nx) return m.userData.nx;
  const U = { uNxMix: { value: 0 }, uNxA: { value: new THREE.Color() }, uNxB: { value: new THREE.Color() }, uNxC: { value: new THREE.Color() }, uNxBrillo: { value: 0 }, uNxBarrido: { value: 0 }, uNxIris: { value: 0 }, uNxT: relojes };
  Object.defineProperty(m.userData, 'nx', { value: U, enumerable: false, configurable: true });
  const antes = m.onBeforeCompile, clave = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    if (antes) antes.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = 'uniform float uNxMix, uNxBrillo, uNxBarrido, uNxIris, uNxT;\nuniform vec3 uNxA, uNxB, uNxC;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float l = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float k = pow(clamp(l, 0.0, 1.0), 0.55);
        vec3 g = k < 0.5 ? mix(uNxA, uNxB, k * 2.0) : mix(uNxB, uNxC, k * 2.0 - 1.0);
        vec3 iris = 0.5 + 0.5 * cos(6.2831 * (k * 0.9 + uNxT * 0.12 + vec3(0.0, 0.33, 0.67)));
        g = mix(g, iris * (0.35 + 0.65 * k), uNxIris * smoothstep(0.15, 0.75, k));
        diffuseColor.rgb = mix(diffuseColor.rgb, g, uNxMix);
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float borde = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.6);
        float onda = smoothstep(0.93, 1.0, sin(vViewPosition.y * 5.0 - uNxT * 2.2));
        totalEmissiveRadiance += uNxC * (borde * uNxBrillo + onda * uNxBarrido * 0.35);
      }`);
  };
  m.customProgramCacheKey = () => (clave ? clave.call(m) : '') + 'nx1';
  m.needsUpdate = true;
  return U;
}

// piel = null → aspecto original. Solo parchea materiales cuando hace falta.
export function pintar(mallas, piel) {
  for (const o of mallas) for (const m of [].concat(o.material || [])) {
    if (!m || !(m.isMeshStandardMaterial || m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) continue;
    if (!piel) { if (m.userData.nx) { const U = m.userData.nx; U.uNxMix.value = U.uNxBrillo.value = U.uNxBarrido.value = U.uNxIris.value = 0; } continue; }
    const U = uniformes(m);
    U.uNxA.value.set(piel.a); U.uNxB.value.set(piel.b); U.uNxC.value.set(piel.c);
    U.uNxMix.value = piel.mezcla; U.uNxBrillo.value = piel.brillo * 0.55; U.uNxBarrido.value = piel.barrido * 0.6; U.uNxIris.value = piel.iris;
  }
}
// piel del cuerpo del héroe: solo sus mallas con esqueleto (las armas van aparte)
export function cuerpo(model) {
  if (!model._nxCuerpo) { const l = []; model.root.traverse((o) => { if (o.isSkinnedMesh) l.push(o); }); model._nxCuerpo = l; }
  return model._nxCuerpo;
}
export function mallasDe(grupo) { const l = []; grupo.traverse((o) => { if (o.isMesh) l.push(o); }); return l; }

/* ---------- AURAS Y ESTELAS ---------- */
let punto = null;
function texturaPunto() {
  if (punto) return punto;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.75)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return (punto = new THREE.CanvasTexture(c));
}
const sprite = (color) => new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaPunto(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));

export class Aura {
  constructor(fx) {
    this.fx = fx; this.g = new THREE.Group(); this.t = 0;
    const n = { orbita: 10, ascenso: 26, espiral: 30, corona: 18, galaxia: 46 }[fx.tipo] || 20;
    this.p = Array.from({ length: n }, (_, i) => { const s = sprite(i % 3 ? fx.color : fx.color2); this.g.add(s); return s; });
    const aro = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 48), new THREE.MeshBasicMaterial({ color: fx.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    aro.rotation.x = -Math.PI / 2; aro.position.y = 0.05; this.aro = aro; this.g.add(aro);
  }
  update(dt, pos, alto = 1.8) {
    this.t += dt;
    const t = this.t, n = this.p.length;
    this.g.position.copy(pos);
    this.aro.scale.setScalar(1 + 0.08 * Math.sin(t * 3));
    this.p.forEach((s, i) => {
      const k = i / n;
      let x, y, z, e = 0.13;
      switch (this.fx.tipo) {
        case 'orbita': { const a = t * 1.6 + k * Math.PI * 2; x = Math.cos(a) * 0.85; z = Math.sin(a) * 0.85; y = alto * 0.5 + Math.sin(a * 2 + i) * 0.35; e = i % 3 ? 0.14 : 0.24; break; }
        case 'ascenso': { const v = (t * 0.45 + k * 7.3) % 1, a = i * 2.4; x = Math.cos(a) * (0.35 + (i % 5) * 0.11); z = Math.sin(a) * (0.35 + (i % 5) * 0.11); y = v * alto * 1.1; e = 0.16 * (1 - v) + 0.03; break; }
        case 'espiral': { const v = (t * 0.28 + k) % 1, a = v * Math.PI * 6 + (i % 2) * Math.PI; x = Math.cos(a) * 0.75 * (1 - v * 0.4); z = Math.sin(a) * 0.75 * (1 - v * 0.4); y = v * alto * 1.15; e = 0.15 * Math.sin(v * Math.PI) + 0.02; break; }
        case 'corona': { const a = t * 0.9 + k * Math.PI * 2; x = Math.cos(a) * 0.42; z = Math.sin(a) * 0.42; y = alto * 1.13 + Math.sin(t * 2 + i) * 0.03; e = i % 3 ? 0.14 : 0.27; break; }
        default: { const br = i % 2 ? Math.PI : 0, r = 0.25 + k * 0.85, a = br + r * 3.2 + t * 1.1; x = Math.cos(a) * r; z = Math.sin(a) * r; y = alto * 0.45 + Math.sin(a) * r * 0.35 + Math.sin(t + i) * 0.05; e = 0.07 + (i % 7 === 0 ? 0.14 : 0.03); }
      }
      s.position.set(x, y, z); s.scale.setScalar(e * 0.62);
    });
  }
  dispose() { this.g.removeFromParent(); this.p.forEach((s) => s.material.dispose()); this.aro.geometry.dispose(); this.aro.material.dispose(); }
}

export class Estela {
  constructor(fx) {
    this.fx = fx; this.g = new THREE.Group(); this.i = 0; this.acc = 0; this.hue = 0;
    this.p = Array.from({ length: 56 }, () => { const s = sprite(fx.color); s.visible = false; s.userData = { vida: 0, dur: 1, v: new THREE.Vector3(), e: 0.2 }; this.g.add(s); return s; });
  }
  update(dt, pos, velocidad, alto = 1.8) {
    const { tipo, color, color2 } = this.fx;
    if (velocidad > 2.2) {
      this.acc += dt * 40;
      while (this.acc >= 1) {
        this.acc -= 1;
        const s = this.p[this.i++ % this.p.length], u = s.userData;
        s.visible = true;
        s.position.set(pos.x + (Math.random() - 0.5) * 0.35, pos.y + 0.25 + Math.random() * alto * (tipo === 'cometa' || tipo === 'arcoiris' ? 0.45 : 0.3), pos.z + (Math.random() - 0.5) * 0.35);
        u.dur = u.vida = tipo === 'cometa' || tipo === 'arcoiris' ? 0.75 : 0.95;
        u.e = tipo === 'cometa' || tipo === 'arcoiris' ? 0.32 : 0.15 + Math.random() * 0.1;
        u.v.set((Math.random() - 0.5) * 0.6, tipo === 'hojas' ? -0.15 : 0.35 * Math.random(), (Math.random() - 0.5) * 0.6);
        if (tipo === 'arcoiris') s.material.color.setHSL((this.hue += 0.045) % 1, 0.95, 0.6);
        else s.material.color.set(Math.random() < 0.3 ? color2 : color);
      }
    }
    for (const s of this.p) {
      const u = s.userData;
      if (!s.visible) continue;
      u.vida -= dt;
      if (u.vida <= 0) { s.visible = false; continue; }
      const k = u.vida / u.dur;
      s.position.addScaledVector(u.v, dt);
      if (tipo === 'hojas') s.position.x += Math.sin(u.vida * 9) * dt * 0.7;
      s.material.opacity = k; s.scale.setScalar(u.e * (0.35 + 0.65 * k));
    }
  }
  dispose() { this.g.removeFromParent(); this.p.forEach((s) => s.material.dispose()); }
}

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
